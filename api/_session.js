// api/_session.js
// Who is calling the portal API, and what that person may ask for.
// The API talks to Frappe with one service key (an administrator), so every check on the person must happen here.

const COOKIE = "portal_session";
const COOKIE_AGE = 60 * 60 * 24 * 7; // as long as the portal token itself
const CACHE_MS = 60 * 1000;
const cache = new Map();

export const PORTAL_METHODS = new Set([
  "frappe.client.get",
  "frappe.client.get_list",
  "frappe.client.insert",
  "frappe.client.save",
  "tms.api.admin_report.driver_summary",
  "tms.api.auth.get_current_user",
  "tms.api.auth.get_user_filtered_list",
  "tms.api.auth.portal_login",
  "tms.api.auth.validate_portal_session",
  "tms.api.driver_expense.my_expenses",
  "tms.api.driver_expense.scan_expense",
  "tms.api.driver_expense.submit_expense",
  "tms.api.expense_admin.list_expenses",
  "tms.api.expense_admin.set_expense_status",
  "tms.api.portal_password.check_link",
  "tms.api.portal_password.check_mobile",
  "tms.api.portal_password.send_link",
  "tms.api.portal_password.set_password",
  "tms.api.staff_onboarding.create_staff_from_scan",
  "tms.api.staff_onboarding.create_vehicle_from_scan",
  "tms.api.staff_onboarding.scan_documents",
  "tms.api.staff_onboarding.scan_options",
  "tms.api.subscription.admin_upload_payment_receipt",
  "tms.api.subscription.allocate_subscription_period",
  "tms.api.subscription.approve_payment_receipt",
  "tms.api.subscription.extract_payment_receipt",
  "tms.api.subscription.get_payment_status",
  "tms.api.subscription.list_payment_receipts",
  "tms.api.subscription.reject_payment_receipt",
  "tms.api.subscription.set_billing_model",
  "tms.api.subscription.set_subscription_amount",
  "tms.api.subscription.subscribe_current_month",
  "tms.api.subscription.upload_payment_receipt",
  "tms.api.trip_management.auto_complete_past_trips",
  "tms.api.trip_management.has_incomplete_past_trips",
  "tms.transport_management_system.doctype.trip_invoice.trip_invoice.create_trip_invoice_from_trip",
  "tms.transport_management_system.doctype.trip_invoice.trip_invoice.mark_kashf_sent",
  "tms.transport_management_system.doctype.trip_invoice.trip_invoice.mark_trip_invoice_ready",
]);

// What the screens of a driver read, write and print. An administrator is not limited.
const DRIVER_READ = new Set(["Trip", "Trip Invoice", "Staff", "Vehicle", "Vehicle Inspection Log"]);
const DRIVER_LIST = new Set(["Vehicle Inspection Checklist Item"]); // his own records come from get_user_filtered_list
const DRIVER_WRITE = new Set(["Trip", "Trip Invoice", "Vehicle Inspection Log"]);
export const DRIVER_PRINT = new Set(["Trip", "Trip Invoice", "Vehicle Inspection Log"]);

export function isAdmin(session) {
  const roles = Array.isArray(session?.roles) ? session.roles : [];
  return session?.user === "Administrator" || roles.includes("Administrator") || roles.includes("System Manager");
}

/** "Forgot password" works before the login: the arguments each method may get. Everything else is dropped. */
export const PASSWORD_METHODS = new Map([
  ["tms.api.portal_password.check_mobile", ["mobile"]],
  ["tms.api.portal_password.send_link", ["mobile", "lang"]],
  ["tms.api.portal_password.check_link", ["key"]],
  ["tms.api.portal_password.set_password", ["key", "new_password"]],
]);

/** Reason why this person may not call the method with these arguments, or null. */
export function refusal(session, method, args) {
  if (!PORTAL_METHODS.has(method)) return "This method is not available in the portal";
  if (isAdmin(session)) return null;
  let allowed = null;
  let doctype = args.doctype;
  if (method === "frappe.client.get") {
    allowed = DRIVER_READ;
  } else if (method === "frappe.client.get_list") {
    allowed = DRIVER_LIST;
  } else if (method === "frappe.client.insert" || method === "frappe.client.save") {
    allowed = DRIVER_WRITE;
    let doc = args.doc;
    try {
      if (typeof doc === "string") doc = JSON.parse(doc);
    } catch {
      doc = null;
    }
    doctype = doc?.doctype;
  }
  return !allowed || (typeof doctype === "string" && allowed.has(doctype)) ? null : "You have no permission for these records";
}

function cookieToken(req) {
  for (const part of String(req.headers?.cookie || "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === COOKIE) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim());
      } catch {
        return "";
      }
    }
  }
  return "";
}

/** Lets links, images and prints, which cannot send a header, carry the login. Never accepted for /api/frappe. */
export function rememberSession(req, res, token) {
  if (cookieToken(req) !== token) {
    res.setHeader("Set-Cookie", `${COOKIE}=${encodeURIComponent(token)}; Path=/api; Max-Age=${COOKIE_AGE}; HttpOnly; Secure; SameSite=Lax`);
  }
}

export function forgetSession(req, res) {
  cache.delete(cookieToken(req));
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
}

/** The verified person behind a portal token, or null. Throws when Frappe cannot be reached. */
export async function verifyToken(token, fresh = false) {
  if (!token || typeof token !== "string") return null;
  const known = cache.get(token);
  if (!fresh && known && known.until > Date.now()) return known.session;
  const auth = `token ${process.env.FRAPPE_API_KEY}:${process.env.FRAPPE_API_SECRET}`;
  const base = process.env.FRAPPE_BASE_URL || "https://tmsb.celtcoksa.com";
  const answer = await fetch(`${base}/api/method/tms.api.auth.validate_portal_session`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: auth, "X-Frappe-Authorization": auth },
    body: JSON.stringify({ portal_token: token }),
  });
  if (answer.status >= 500) throw new Error(`Session check failed: HTTP ${answer.status}`);
  const session = answer.ok ? (await answer.json().catch(() => null))?.message : null;
  cache.delete(token);
  if (!session?.user) return null;
  if (cache.size > 500) cache.clear();
  cache.set(token, { session, until: Date.now() + CACHE_MS });
  return session;
}

/** For the routes other than /api/frappe. Answers 401 itself and returns null when nobody is logged in. */
export async function requireSession(req, res) {
  let session = null;
  try {
    session = await verifyToken(req.headers?.["x-portal-token"] || cookieToken(req));
  } catch {
    res.status(502).json({ error: "Could not check the login. Please try again." });
    return null;
  }
  if (!session) res.status(401).json({ error: "Portal login required" });
  return session;
}
