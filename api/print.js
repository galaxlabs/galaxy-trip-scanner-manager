import { DRIVER_PRINT, isAdmin, requireSession } from "./_session.js";

// api/print.js
// Authenticated print proxy for Frappe printview HTML

function toFileProxyUrl(rawValue, baseUrl) {
  if (!rawValue) return rawValue;
  const value = String(rawValue).trim();

  if (
    value.startsWith("data:") ||
    value.startsWith("blob:") ||
    value.startsWith("javascript:") ||
    value.startsWith("#")
  ) {
    return value;
  }

  if (value.startsWith("/files/") || value.startsWith("/private/files/")) {
    return `/api/file?path=${encodeURIComponent(value)}`;
  }

  if (value.startsWith("/assets/") || value.startsWith("/website_script.js")) {
    return new URL(value, baseUrl).toString();
  }

  try {
    const parsed = new URL(value, baseUrl);
    const base = new URL(baseUrl);
    if (
      parsed.origin === base.origin &&
      (parsed.pathname.startsWith("/files/") || parsed.pathname.startsWith("/private/files/"))
    ) {
      return `/api/file?url=${encodeURIComponent(parsed.toString())}`;
    }
  } catch {
    // leave untouched if URL parsing fails
  }

  return value;
}

function rewriteAssetLinks(html, baseUrl) {
  return html.replace(/(src|href)=["']([^"']+)["']/gi, (match, attr, value) => {
    const rewritten = toFileProxyUrl(value, baseUrl);
    if (rewritten === value) return match;
    return `${attr}="${rewritten}"`;
  });
}

export function injectPrintCleanupCss(html) {
  const css = `
    <style>
      .action-banner,
      .print-hide,
      [href*="download_pdf"],
      [onclick*="window.print"] {
        display: none !important;
      }
      #tms-print-toolbar { display: flex !important; position: sticky; top: 0; z-index: 9999; gap: 12px; justify-content: center; padding: 12px; background: #172033; }
      #tms-print-toolbar button { display: inline-block !important; border: 0; border-radius: 8px; background: #2563eb; color: white; padding: 12px 24px; font: bold 16px Arial,sans-serif; cursor: pointer; }
      @media screen and (max-width: 700px) {
        .print-format { width: 100% !important; min-width: 0 !important; padding: 12px !important; }
        .inspection-print { width: 100%; overflow-x: auto; }
      }
      @media print {
        #tms-print-toolbar, #tms-print-toolbar button,
        .action-banner,
        .print-hide,
        [href*="download_pdf"],
        [onclick*="window.print"] {
          display: none !important;
        }
        body {
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
      }
    </style>`;

  const toolbar = `<div id="tms-print-toolbar"><button type="button" onclick="window.print()">Print / طباعة / پرنٹ</button></div>`;
  const styled = html.includes("</head>") ? html.replace("</head>", `${css}\n</head>`) : `${css}${html}`;
  return /<body\b[^>]*>/i.test(styled)
    ? styled.replace(/<body\b[^>]*>/i, (body) => `${body}${toolbar}`)
    : `${toolbar}${styled}`;
}

function isTripInvoiceReceiptFormat(format) {
  return ["Kashf", "Trip Invoice POS"].includes(String(format || "").trim());
}

async function getFrappeDoc(baseUrl, token, doctype, name) {
  const url = new URL(`${baseUrl}/api/method/frappe.client.get`);
  url.searchParams.set("doctype", doctype);
  url.searchParams.set("name", name);

  const frappeRes = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: token,
      "X-Frappe-Authorization": token,
      "X-Requested-With": "XMLHttpRequest",
    },
  });

  const raw = await frappeRes.text();
  let payload = {};
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    payload = {};
  }

  if (!frappeRes.ok) {
    const err = new Error(payload?.message || `Frappe get failed: HTTP ${frappeRes.status}`);
    err.status = frappeRes.status;
    throw err;
  }

  return payload.message || payload.data || {};
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Frappe-Authorization, X-Requested-With"
    );
    return res.status(204).end();
  }

  if ((req.method || "GET").toUpperCase() !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const session = await requireSession(req, res);
  if (!session) return;

  try {
    const BASE_URL = process.env.FRAPPE_BASE_URL || "https://tmsb.celtcoksa.com";
    const API_KEY = process.env.FRAPPE_API_KEY;
    const API_SECRET = process.env.FRAPPE_API_SECRET;

    if (!API_KEY || !API_SECRET) {
      return res.status(500).json({
        error: "Missing env vars on Vercel",
        missing: {
          FRAPPE_API_KEY: !API_KEY,
          FRAPPE_API_SECRET: !API_SECRET,
          FRAPPE_BASE_URL: !process.env.FRAPPE_BASE_URL,
        },
      });
    }

    const { doctype, name, format, no_letterhead = "0", lang } = req.query || {};
    if (!doctype || !name) {
      return res.status(400).json({ error: "Missing doctype or name query param" });
    }

    const normalizedDoctype = String(doctype);
    const normalizedName = String(name);
    if (!isAdmin(session) && !DRIVER_PRINT.has(normalizedDoctype)) {
      return res.status(403).json({ error: "You have no permission to print this document" });
    }
    const normalizedFormat = String(format || doctype);
    const url = new URL(`${BASE_URL}/printview`);
    url.searchParams.set("doctype", normalizedDoctype);
    url.searchParams.set("name", normalizedName);
    url.searchParams.set("format", normalizedFormat);
    url.searchParams.set("no_letterhead", String(no_letterhead));
    if (lang) url.searchParams.set("_lang", String(lang));

    const token = `token ${API_KEY}:${API_SECRET}`;
    if (isTripInvoiceReceiptFormat(normalizedFormat)) {
      if (normalizedDoctype !== "Trip Invoice") {
        return res.status(403).json({
          error: "Kashf/POS print is allowed only for Trip Invoice documents.",
        });
      }

      const invoice = await getFrappeDoc(BASE_URL, token, "Trip Invoice", normalizedName);
      const readyStatuses = new Set(["Ready", "Sales Invoice Created"]);
      if (!readyStatuses.has(String(invoice.status || "")) || !invoice.kashf_ready || Number(invoice.grand_total || 0) <= 0) {
        return res.status(403).json({
          error: "Save Trip Invoice and mark it Ready before printing Kashf/POS.",
        });
      }
    }

    const frappeRes = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Authorization: token,
        "X-Frappe-Authorization": token,
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    const html = await frappeRes.text();
    const patchedHtml = injectPrintCleanupCss(rewriteAssetLinks(html, BASE_URL));

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Frappe-Authorization, X-Requested-With"
    );
    res.status(frappeRes.status);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.send(patchedHtml);
  } catch (e) {
    return res.status(500).json({
      error: "Print proxy crashed",
      details: String(e?.message || e),
    });
  }
}
