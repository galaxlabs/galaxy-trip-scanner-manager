import { forgetSession, isAdmin, PASSWORD_METHODS, PORTAL_METHODS, refusal, rememberSession, verifyToken } from "./_session.js";

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Frappe-Authorization, X-Requested-With, X-Portal-Token");
    return res.status(204).end();
  }

  try {
    const BASE_URL = process.env.FRAPPE_BASE_URL || "https://tmsb.celtcoksa.com";
    const API_KEY = process.env.FRAPPE_API_KEY;
    const API_SECRET = process.env.FRAPPE_API_SECRET;

    const { method: rawMethod, ...rawQuery } = req.query || {};
    const method = Array.isArray(rawMethod) ? rawMethod[0] : rawMethod;
    if (!method) {
      return res.status(400).json({ error: "Missing 'method' query param" });
    }
    const methodUpper = (req.method || "GET").toUpperCase();
    if (methodUpper !== "GET" && methodUpper !== "POST") {
      return res.status(405).json({ error: "Method not allowed" });
    }
    if (method === "portal_logout") {
      forgetSession(req, res);
      return res.status(200).json({ message: "ok" });
    }
    if (!PORTAL_METHODS.has(method)) {
      return res.status(403).json({ error: "This method is not available in the portal" });
    }
    const query = {};
    for (const [key, value] of Object.entries(rawQuery)) {
      if (value !== undefined && value !== null) query[key] = String(Array.isArray(value) ? value[0] : value);
    }

    const publicMethods = new Set([
      "tms.api.auth.portal_login",
      ...PASSWORD_METHODS.keys(),
    ]);
    const blockedAccountAllowedMethods = new Set([
      "tms.api.auth.validate_portal_session",
      "tms.api.subscription.get_payment_status",
      "tms.api.subscription.subscribe_current_month",
      "tms.api.subscription.upload_payment_receipt",
      "tms.api.subscription.admin_upload_payment_receipt",
      "tms.api.subscription.set_billing_model",
      "tms.api.subscription.set_subscription_amount",
      "tms.api.subscription.list_payment_receipts",
      "tms.api.subscription.approve_payment_receipt",
      "tms.api.subscription.reject_payment_receipt",
      "tms.api.subscription.extract_payment_receipt",
      "tms.api.subscription.allocate_subscription_period",
    ]);

    const headers = {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Requested-With": "XMLHttpRequest",
    };

    if (API_KEY && API_SECRET) {
      const token = `token ${API_KEY}:${API_SECRET}`;
      headers["Authorization"] = token;
      headers["X-Frappe-Authorization"] = token;
    }

    // GET sends its arguments in the address, POST in a JSON body; never both
    let args = query;
    if (methodUpper === "POST") {
      args = req.body ?? {};
      if (typeof args === "string") {
        try {
          args = JSON.parse(args || "{}");
        } catch {
          args = null;
        }
      }
      if (!args || typeof args !== "object" || Array.isArray(args)) {
        return res.status(400).json({ error: "Invalid JSON body" });
      }
      args = { ...args };
    }

    if (PASSWORD_METHODS.has(method)) {
      if (methodUpper !== "POST") return res.status(405).json({ error: "Method not allowed" }); // a number or a password never goes in an address
      const allowed = {};
      for (const key of PASSWORD_METHODS.get(method)) if (args[key] !== undefined) allowed[key] = String(args[key]).slice(0, 200);
      // The last address is the one our own web server wrote
      const address = String(req.headers["x-forwarded-for"] || "").split(",").pop().trim();
      args = { ...allowed, client_ip: address || "unknown" };
    }

    let verifiedSession = null;
    if (!publicMethods.has(method)) {
      const portalToken = req.headers["x-portal-token"] || query.portal_token || args.portal_token;
      if (!portalToken) {
        return res.status(401).json({ error: "Portal login required" });
      }

      verifiedSession = await verifyToken(portalToken, method === "tms.api.auth.validate_portal_session");
      if (!verifiedSession) {
        return res.status(401).json({ error: "Invalid portal session" });
      }
      rememberSession(req, res, portalToken);
      if (method === "tms.api.auth.validate_portal_session") {
        res.setHeader("Access-Control-Allow-Origin", "*");
        return res.status(200).json({ message: verifiedSession });
      }
      const payment = verifiedSession.subscription?.payment;
      if (!isAdmin(verifiedSession) && payment?.blocked && !blockedAccountAllowedMethods.has(method)) {
        return res.status(402).json({
          error: "Account suspended",
          payment,
        });
      }
      const reason = refusal(verifiedSession, method, args);
      if (reason) {
        return res.status(403).json({ error: reason });
      }

      // The person is always the one of the verified token, never the one named in the request
      for (const key of ["_api_key", "_api_secret", "portal_token", "current_user_email", "cmd"]) delete args[key];
      if (method.startsWith("tms.api.")) {
        if (method !== "tms.api.auth.get_current_user" && !method.startsWith("tms.api.subscription.")) {
          args.current_user_email = verifiedSession.user;
        }
        if (/^tms\.api\.(subscription|trip_management|auth\.get_user_filtered_list)/.test(method)) {
          args.portal_token = portalToken;
        }
      }
    }

    const url = new URL(`${BASE_URL}/api/method/${method}`);
    if (methodUpper === "GET") {
      for (const [key, value] of Object.entries(args)) url.searchParams.set(key, value);
    }

    const frappeRes = await fetch(url.toString(), {
      method: methodUpper,
      headers,
      body: methodUpper === "POST" ? JSON.stringify(args) : undefined,
    });

    const text = await frappeRes.text();
    if (method === "tms.api.auth.portal_login" && frappeRes.ok) {
      try {
        const token = JSON.parse(text)?.message?.token;
        if (token) rememberSession(req, res, token);
      } catch {}
    }

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Frappe-Authorization, X-Requested-With, X-Portal-Token");
    res.status(frappeRes.status);
    res.setHeader("Content-Type", frappeRes.headers.get("content-type") || "application/json");
    return res.send(text);
  } catch (e) {
    return res.status(500).json({
      error: "Proxy crashed",
      details: String(e?.message || e),
    });
  }
}
