import dns from "node:dns/promises";
import tls from "node:tls";

const TARGET_HOST = "tms.galaxylabs.online";
const TARGET_URL = process.env.FRAPPE_BASE_URL || `https://${TARGET_HOST}`;
const EXPECTED_IP = process.env.FRAPPE_EXPECTED_IP || "168.231.78.48";

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function runCheck(id, label, fn) {
  const startedAt = Date.now();
  try {
    const result = await fn();
    return {
      id,
      label,
      status: result?.ok === false ? "warning" : "online",
      latency_ms: Date.now() - startedAt,
      ...result,
    };
  } catch (error) {
    return {
      id,
      label,
      status: "offline",
      ok: false,
      latency_ms: Date.now() - startedAt,
      message: String(error?.message || error),
    };
  }
}

async function checkDns() {
  const records = await withTimeout(dns.resolve4(TARGET_HOST), 5000, "DNS lookup");
  const matchesExpectedIp = records.includes(EXPECTED_IP);
  return {
    ok: matchesExpectedIp,
    message: matchesExpectedIp ? `DNS points to ${EXPECTED_IP}` : `DNS does not point to expected IP ${EXPECTED_IP}`,
    details: { host: TARGET_HOST, records, expected_ip: EXPECTED_IP },
  };
}

async function checkSsl(simulate) {
  const certificate = await withTimeout(new Promise((resolve, reject) => {
    const socket = tls.connect({ host: TARGET_HOST, port: 443, servername: TARGET_HOST, rejectUnauthorized: false }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(cert);
    });
    socket.setTimeout(7000, () => {
      socket.destroy(new Error("SSL connection timed out"));
    });
    socket.on("error", reject);
  }), 8000, "SSL check");

  const validTo = certificate?.valid_to ? new Date(certificate.valid_to) : null;
  const daysLeft = validTo ? Math.floor((validTo.getTime() - Date.now()) / 86400000) : null;
  if (simulate === "ssl-expired") {
    return {
      ok: false,
      simulated: true,
      message: "SIMULATION: SSL certificate is expired",
      details: {
        subject: certificate?.subject,
        issuer: certificate?.issuer,
        valid_from: certificate?.valid_from,
        valid_to: "SIMULATED EXPIRED",
        days_left: -1,
        actual_days_left: daysLeft,
      },
    };
  }
  const ok = Boolean(validTo && daysLeft !== null && daysLeft > 14);
  return {
    ok,
    message: validTo ? `SSL expires in ${daysLeft} days` : "No certificate date found",
    details: {
      subject: certificate?.subject,
      issuer: certificate?.issuer,
      valid_from: certificate?.valid_from,
      valid_to: certificate?.valid_to,
      days_left: daysLeft,
    },
  };
}

async function checkHttp() {
  const response = await withTimeout(fetch(TARGET_URL, { method: "GET", redirect: "manual" }), 10000, "HTTPS connection");
  return {
    ok: response.status < 500,
    message: `HTTP ${response.status}`,
    details: { url: TARGET_URL, status: response.status, content_type: response.headers.get("content-type") },
  };
}

async function checkFrappePing() {
  const response = await withTimeout(fetch(`${TARGET_URL}/api/method/ping`, { headers: { Accept: "application/json" } }), 10000, "Frappe ping");
  const text = await response.text();
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch {}
  return {
    ok: response.ok && payload?.message === "pong",
    message: response.ok ? `Frappe ${payload?.message || "responded"}` : `HTTP ${response.status}`,
    details: { status: response.status, response: payload || text.slice(0, 300) },
  };
}

async function checkAuthProxy(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const protocol = req.headers["x-forwarded-proto"] || "https";
  const base = host ? `${protocol}://${host}` : "";
  if (!base) return { ok: false, message: "Missing request host header" };

  const response = await withTimeout(fetch(`${base}/api/health`, { headers: { Accept: "application/json" } }), 10000, "Proxy health");
  const payload = await response.json().catch(() => null);
  return {
    ok: response.ok && payload?.ok,
    message: response.ok && payload?.ok ? "Vercel proxy can reach Frappe" : `Proxy health HTTP ${response.status}`,
    details: payload,
  };
}

async function checkPrintProxy(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const protocol = req.headers["x-forwarded-proto"] || "https";
  const base = host ? `${protocol}://${host}` : "";
  if (!base) return { ok: false, message: "Missing request host header" };

  const url = new URL(`${base}/api/print`);
  const response = await withTimeout(fetch(url.toString(), { headers: { Accept: "application/json" } }), 10000, "Print proxy");
  return {
    ok: response.status === 400,
    message: response.status === 400 ? "Print proxy is alive" : `Unexpected HTTP ${response.status}`,
    details: { status: response.status },
  };
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }

  if ((req.method || "GET").toUpperCase() !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const simulate = String(req.query?.simulate || "");

  const checks = await Promise.all([
    runCheck("dns", "DNS A Record", checkDns),
    runCheck("ssl", "SSL Certificate", () => checkSsl(simulate)),
    runCheck("http", "HTTPS Connection", checkHttp),
    runCheck("frappe", "Frappe Ping", checkFrappePing),
    runCheck("proxy", "App Proxy Health", () => checkAuthProxy(req)),
    runCheck("print", "Print Proxy", () => checkPrintProxy(req)),
  ]);

  const hasOffline = checks.some((check) => check.status === "offline");
  const hasWarning = checks.some((check) => check.status === "warning");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  return res.status(hasOffline ? 503 : 200).json({
    ok: !hasOffline && !hasWarning,
    status: hasOffline ? "offline" : hasWarning ? "warning" : "online",
    checked_at: new Date().toISOString(),
    simulation: simulate || null,
    target: { host: TARGET_HOST, url: TARGET_URL, expected_ip: EXPECTED_IP },
    checks,
  });
}
