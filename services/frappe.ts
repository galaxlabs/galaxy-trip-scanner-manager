import { clearAllScanDrafts } from "./scanDraft";
// services/frappe.ts
// ✅ Vite frontend -> calls Vercel proxy (/api/frappe)
// ✅ No direct calls to tmsb.celtcoksa.com from browser (avoids CORS)

import { sanitizePassengerPayload } from "./documentType.js";
import type { TripInvoice } from "../types";
import { cacheCurrentUser, cacheDoc, cacheList, getCachedCurrentUser, getCachedDoc, getCachedList, getOfflineQueueItems, getQueuedTrips, getQueuedInspections, getSyncedTripName, isLocalTripName, isOfflineSaveCandidate, rememberSyncedTrip, removeOfflineQueueItem } from "./offlineQueue";
import { matchesInspectionFilters } from "./inspection.js";

const CREATE_TRIP_INVOICE_METHOD =
  "tms.transport_management_system.doctype.trip_invoice.trip_invoice.create_trip_invoice_from_trip";
const MARK_TRIP_INVOICE_READY_METHOD =
  "tms.transport_management_system.doctype.trip_invoice.trip_invoice.mark_trip_invoice_ready";
const MARK_KASHF_SENT_METHOD =
  "tms.transport_management_system.doctype.trip_invoice.trip_invoice.mark_kashf_sent";
export function isFrappeCheckEnabled(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

function isTimestampMismatch(error: unknown): boolean {
  const message = String((error as any)?.message || error || "");
  return message.includes("TimestampMismatchError") || message.includes("Document has been modified");
}

export class FrappeClient {
  static clearStoredSession(clearOffline = true) {
    localStorage.removeItem("frappe_user");
    localStorage.removeItem("frappe_portal_token");
    clearAllScanDrafts();
    if (clearOffline) localStorage.removeItem("frappe_offline_session_active");
  }

  static async fetch(method: string, params: any = {}, options: RequestInit = {}) {
  const reqMethod = (options.method || "GET").toUpperCase();

  // Same-origin proxy endpoint on Vercel
  const url = new URL("/api/frappe", window.location.origin);
  url.searchParams.set("method", method);

  const portalToken = localStorage.getItem("frappe_portal_token") || "";
  const mergedParams = { ...(params || {}) };
  if (portalToken && method !== "tms.api.auth.portal_login" && !method.startsWith("tms.api.portal_password.")) {
    mergedParams.portal_token = portalToken;
  }

  // GET params -> querystring
  if (reqMethod === "GET") {
    Object.keys(mergedParams).forEach((key) => {
      const v = mergedParams[key];
      if (v !== undefined && v !== null) {
        const val = typeof v === "object" ? JSON.stringify(v) : String(v);
        url.searchParams.append(key, val);
      }
    });
  }

  const headers: HeadersInit = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest",
    ...(options.headers || {}),
  };

  const fetchOptions: RequestInit = {
    ...options,
    method: reqMethod,
    headers,
  };

  // Inject per-user API credentials for user-level auth
  const creds = FrappeClient.getApiCredentials();
  // Non-GET: JSON body
  if (reqMethod !== "GET" && reqMethod !== "HEAD") {
    if (creds) {
      mergedParams._api_key = creds.api_key;
      mergedParams._api_secret = creds.api_secret;
    }
    if (!fetchOptions.body && Object.keys(mergedParams).length) {
      fetchOptions.body = JSON.stringify(mergedParams);
    }
  }

  const response = await fetch(url.toString(), fetchOptions);

  // ✅ ALWAYS read text first (Frappe 500 often returns HTML/text, not JSON)
  const rawText = await response.text();

  // Try parse JSON if possible
  let data: any = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    // Prefer frappe structured error
    let msg = data?.message || `HTTP ${response.status}`;

    if (data?._server_messages) {
      try {
        const msgs = JSON.parse(data._server_messages);
        msg = (msgs || [])
          .map((m: any) => {
            if (typeof m === "string") {
              try { return JSON.parse(m)?.message || m; } catch { return m; }
            }
            return m?.message || JSON.stringify(m);
          })
          .join(", ");
      } catch {
        msg = data._server_messages;
      }
    }

    if (data?.exc_type === "AuthenticationError" && String(msg).includes("Invalid username or password")) {
      msg = "Invalid username or password";
    }

    if (response.status === 401 && (String(msg).includes("Portal login required") || String(msg).includes("Invalid portal session") || String(rawText).includes("Portal login required") || String(rawText).includes("Invalid portal session"))) {
      FrappeClient.clearStoredSession();
      window.dispatchEvent(new CustomEvent("frappe-auth-expired"));
      throw new Error("Please login again");
    }

    // ✅ attach raw server response for debugging
    const debug = rawText?.slice(0, 4000); // limit size
    console.error("FRAPPE ERROR RAW:", debug);

    throw new Error(`${msg}\n\n---RAW RESPONSE---\n${debug}`);
  }

  return data;
}


  static async getCurrentUser() {
    const res = await this.fetch("tms.api.auth.get_current_user", {}, { method: "POST" });
    return res.message;
  }

  static async login(username: string, _password?: string) {
    const res = await this.fetch("tms.api.auth.portal_login", { username, password: _password }, { method: "POST" });
    const profile = res.message;
    if (!profile?.token) throw new Error("Login failed: missing portal token");
    localStorage.setItem("frappe_portal_token", profile.token);
    localStorage.setItem("frappe_user", JSON.stringify(profile));
    localStorage.setItem("frappe_offline_session_active", "1");
    await cacheCurrentUser(profile).catch(() => {});
    void this.primeOfflineCache();
    return profile;
  }

  /** "Forgot password": works without a login. */
  static async password(action: "check_mobile" | "send_link" | "check_link" | "set_password", args: Record<string, string>): Promise<{ status: string; name?: string }> {
    const response = await fetch(`/api/frappe?method=tms.api.portal_password.${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(args),
    });
    if (!response.ok) throw new Error("failed");
    return (await response.json()).message;
  }

  static async logout() {
    // Ends the login that links and prints carry; offline there is nothing to end
    await fetch("/api/frappe?method=portal_logout", { method: "POST" }).catch(() => {});
    FrappeClient.clearStoredSession(true);
  }

  static isLoggedIn(): boolean {
    return !!localStorage.getItem("frappe_user") && !!localStorage.getItem("frappe_portal_token");
  }

  static hasOfflineSession(): boolean {
    return localStorage.getItem("frappe_offline_session_active") === "1";
  }

  static async restoreOfflineSession() {
    if (!this.hasOfflineSession()) return null;
    const cached = await getCachedCurrentUser().catch(() => null);
    if (cached) return cached;
    try {
      return JSON.parse(localStorage.getItem("frappe_user") || "null");
    } catch {
      return null;
    }
  }

  static async primeOfflineCache() {
    if (!this.isLoggedIn()) return;
    await Promise.allSettled([
      this.getMyList("Trip", {}, ["name", "creation", "trip_status", "from_location", "to_location", "departure", "driver", "assigned_vehicle", "trip_route", "distance", "duration_minutes", "trip_value", "billing_mode", "trip_invoice", "trip_invoice_created"], 500),
      this.getMyList("Route", {}, ["name", "from_place_full", "to_place_full", "distance", "duration_minutes", "return_route", "route_value"], 500),
      this.getMyList("Staff", {}, ["name", "vehicle_assigned", "email", "driver", "company_name", "is_driver"], 500),
      this.getMyList("Trip Invoice", {}, ["name", "creation", "invoice_date", "trip", "status", "grand_total", "invoice_passenger_name", "invoice_passenger_mobile", "trip_route", "from_location", "to_location"], 500),
      this.getMyList("Vehicle Inspection Log", {}, ["name", "creation", "inspection_date", "driver", "vehicle", "modified"], 500),
      this.getList("Vehicle Inspection Checklist Item", { is_active: 1 }, ["name", "item", "category", "sort_order", "is_active"], 500),
      this.getPaymentStatus(),
    ]);
  }

  static getApiCredentials(): { api_key: string; api_secret: string } | null {
    return null;
  }

  static async getMyList(
    doctype: string,
    filters: any = {},
    fields: string[] = ["name"],
    limit_page_length: number = 50,
    order_by: string = "creation desc"
  ) {
    let userEmail = "";
    try {
      const stored = localStorage.getItem("frappe_user");
      if (stored) {
        const parsed = JSON.parse(stored);
        userEmail = parsed.email || parsed.username || "";
      }
    } catch {}
    const params = {
      doctype,
      filters: JSON.stringify(filters),
      fields: JSON.stringify(fields),
      limit_page_length,
      order_by,
      current_user_email: userEmail,
    };
    try {
      const res = await this.fetch("tms.api.auth.get_user_filtered_list", params, { method: "POST" });
      let rows = res.message || [];
      if (doctype === "Trip") {
        const queuedTrips = await getQueuedTrips().catch(() => []);
        rows = [...queuedTrips, ...rows.filter((row: any) => !queuedTrips.some((trip: any) => trip.name && trip.name === row.name))];
      }
      if (doctype === "Vehicle Inspection Log") {
        const queued = (await getQueuedInspections().catch(() => [])).filter((row) => matchesInspectionFilters(row, filters));
        rows = [...queued, ...rows.filter((row: any) => !queued.some((local) => local.name === row.name))];
      }
      await cacheList(doctype, params, rows).catch(() => {});
      return { ...res, message: rows };
    } catch (error) {
      if (!isOfflineSaveCandidate(error)) throw error;
      const cachedRows = await getCachedList(doctype, params).catch(() => []);
      const queued = doctype === "Trip" ? await getQueuedTrips().catch(() => [])
        : doctype === "Vehicle Inspection Log" ? await getQueuedInspections().catch(() => []) : [];
      const rows = [...queued, ...cachedRows.filter((row: any) => !queued.some((doc: any) => doc.name && doc.name === row.name))];
      return { message: doctype === "Vehicle Inspection Log" ? rows.filter((row) => matchesInspectionFilters(row, filters)) : rows, offline: true };
    }
  }

  static async getList(
    doctype: string,
    filters: any = {},
    fields: string[] = ["name"],
    limit_page_length: number = 50,
    order_by: string = "creation desc"
  ) {
    // Keep your Trip owner filter if needed
    let user: any = null;
    try {
      const userStr = localStorage.getItem("frappe_user");
      user = userStr ? JSON.parse(userStr) : null;
    } catch {
      // ignore
    }

    const finalFilters: any = Array.isArray(filters) ? [...filters] : { ...(filters || {}) };
    if (user && user.username && user.username !== "Administrator" && doctype === "Trip") {
      finalFilters.owner = user.username;
    }

    const params = {
      doctype,
      filters: JSON.stringify(finalFilters),
      fields: JSON.stringify(fields),
      limit_page_length,
      order_by,
    };
    try {
      const res = await this.fetch("frappe.client.get_list", params);
      await cacheList(doctype, params, res.message || []).catch(() => {});
      return res;
    } catch (error) {
      if (!isOfflineSaveCandidate(error)) throw error;
      return { message: await getCachedList(doctype, params).catch(() => []), offline: true };
    }
  }

  static async getDoc(doctype: string, name: string) {
    if (name.startsWith('LOCAL-INSPECTION-')) {
      const cached = await getCachedDoc(doctype, name);
      if (cached) return { message: cached, offline: true };
    }
    // Temporary offline trip: open the real server trip if it has synced, else the copy on this device.
    if (doctype === 'Trip' && isLocalTripName(name)) {
      const serverName = await getSyncedTripName(name);
      if (serverName) return this.getDoc(doctype, serverName);
      const cached = await getCachedDoc(doctype, name);
      if (cached) return { message: cached, offline: true };
    }
    try {
      const res = await this.fetch("frappe.client.get", { doctype, name });
      await cacheDoc(doctype, name, res.message).catch(() => {});
      return res;
    } catch (error) {
      if (!isOfflineSaveCandidate(error)) throw error;
      const cached = await getCachedDoc(doctype, name).catch(() => null);
      if (cached) return { message: cached, offline: true };
      throw error;
    }
  }

  static async saveDoc(doctype: string, doc: any) {
  // 1) clone
  const clean: any = { ...(doc || {}) };

  // A trip saved offline carries a temporary LOCAL-TRIP-* name that the server never has.
  // Use its real server name if it has synced; otherwise create it once and drop the queued copy
  // so the background sync does not create it a second time.
  let localTripName: string | null = null;
  if (doctype === "Trip" && isLocalTripName(clean.name)) {
    localTripName = clean.name;
    const serverName = await getSyncedTripName(clean.name);
    if (serverName) {
      clean.name = serverName;
      localTripName = null;
    } else {
      const stillQueued = (await getOfflineQueueItems().catch(() => [])).some((item) => item.id === clean.name);
      if (!stillQueued) {
        // Sent to the server earlier (before names were tracked); saving again would make a copy.
        throw new Error("This trip was already sent to the server. Please open it again from the Trips list.");
      }
      await removeOfflineQueueItem(clean.name).catch(() => {});
      delete clean.name;
    }
  }
  const isNew = !clean.name;

  // 2) remove internal/readonly fields (server will set these)
  const internalFields = [
    "owner", "creation", "modified", "modified_by",
    "docstatus", "idx",
    "__onload", "__last_sync_on",
    "_user_tags", "_comments", "_assign", "_liked_by",
    "amended_from"
  ];
  internalFields.forEach((f) => delete clean[f]);

  // ✅ IMPORTANT: Do NOT send base64 data URI into Attach Image field
  // Trip.qr_code is Attach Image, it expects file_url (not data:image/png;base64,...)
  if (typeof clean.qr_code === "string" && clean.qr_code.startsWith("data:image/")) {
    delete clean.qr_code;
  }

  // 3) clean child table rows (passengers)
  if (Array.isArray(clean.passengers)) {
    clean.passengers = clean.passengers.map((p: any) => {
      const row: any = { ...(p || {}) };

      delete row.expiry_date;

      // remove internal + parent linkage fields (Frappe will rebuild)
      [
        "name","owner","creation","modified","modified_by","docstatus","idx",
        "parent","parenttype","parentfield","__onload","__last_sync_on"
      ].forEach((f) => delete row[f]);

      const sanitizedRow = sanitizePassengerPayload(row);
      if (!sanitizedRow) return null;

      return {
        ...sanitizedRow,
        doctype: "Passengers",
      };
    }).filter(Boolean);
  }

  const saveOnce = async () => {
    const method = isNew ? "frappe.client.insert" : "frappe.client.save";
    let docToSave = { ...clean, doctype };

    if (!isNew && clean.name) {
      const latest = (await this.getDoc(doctype, clean.name)).message || {};
      docToSave = { ...latest, ...clean, doctype };
    }

    const payload = { doc: JSON.stringify(docToSave) };
      const res = await this.fetch(method, payload, { method: "POST" });
      if (res.message?.name) await cacheDoc(doctype, res.message.name, res.message).catch(() => {});
      if (localTripName && res.message?.name) await rememberSyncedTrip(localTripName, res.message.name).catch(() => {});
      return res.message;
  };

  try {
    return await saveOnce();
  } catch (err) {
    if (!isNew && isTimestampMismatch(err)) {
      return await saveOnce();
    }
    throw err;
  }
}

  static async createTripInvoiceFromTrip(
    tripName: string,
    invoiceMode: "Trip" | "Passenger" = "Trip",
    passengerRows?: string[]
  ) {
    const params: Record<string, any> = { trip_name: tripName, invoice_mode: invoiceMode };
    if (passengerRows?.length) params.passenger_rows = JSON.stringify(passengerRows);
    const res = await this.fetch(CREATE_TRIP_INVOICE_METHOD, params, { method: "POST" });
    return res.message;
  }

  static async getTripInvoice(name: string) {
    const res = await this.getDoc("Trip Invoice", name);
    return res.message;
  }

  static async markTripInvoiceReady(name: string) {
    const res = await this.fetch(MARK_TRIP_INVOICE_READY_METHOD, { trip_invoice: name }, { method: "POST" });
    return res.message;
  }

  static async markKashfSent(name: string) {
    const res = await this.fetch(MARK_KASHF_SENT_METHOD, { trip_invoice: name }, { method: "POST" });
    return res.message;
  }

  static async getPaymentStatus() {
    try {
      const res = await this.fetch("tms.api.subscription.get_payment_status", {}, { method: "POST" });
      await cacheDoc("Payment Status", "current", res.message).catch(() => {});
      return res.message;
    } catch (error) {
      if (!isOfflineSaveCandidate(error)) throw error;
      const cached = await getCachedDoc("Payment Status", "current").catch(() => null);
      if (cached) return { ...cached, offline: true, blocked: false, allowed: true };
      throw error;
    }
  }

  static async validatePortalSession() {
    const res = await this.fetch("tms.api.auth.validate_portal_session", {}, { method: "POST" });
    return res.message;
  }

  static async subscribeCurrentMonth(plan: "monthly" = "monthly") {
    const res = await this.fetch("tms.api.subscription.subscribe_current_month", { plan }, { method: "POST" });
    return res.message;
  }

  static async uploadPaymentReceipt(file: File, receiptNote: string = "") {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("File read failed"));
      reader.readAsDataURL(file);
    });
    const res = await this.fetch("tms.api.subscription.upload_payment_receipt", {
      file_name: file.name,
      file_data: base64Data,
      receipt_note: receiptNote,
    }, { method: "POST" });
    return res.message;
  }

  static async setSubscriptionBillingModel(billingModel: "advance" | "arrears") {
    const res = await this.fetch("tms.api.subscription.set_billing_model", {
      billing_model: billingModel,
    }, { method: "POST" });
    return res.message;
  }

  static async listPaymentReceipts(status: "Receipt Uploaded" | "Pending" | "Paid" | "Rejected" | "All" = "Receipt Uploaded") {
    const params = { status };
    try {
      const res = await this.fetch("tms.api.subscription.list_payment_receipts", params, { method: "POST" });
      await cacheList("Driver Subscription", params, res.message || []).catch(() => {});
      return res.message;
    } catch (error) {
      if (!isOfflineSaveCandidate(error)) throw error;
      return getCachedList("Driver Subscription", params).catch(() => []);
    }
  }

  static async setSubscriptionAmount(amount: number, monthlyCredits: number) {
    const res = await this.fetch("tms.api.subscription.set_subscription_amount", {
      amount,
      monthly_credits: monthlyCredits,
    }, { method: "POST" });
    return res.message;
  }

  static async adminUploadPaymentReceipt(subscription: string, file: File, receiptNote: string = "") {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("File read failed"));
      reader.readAsDataURL(file);
    });
    const res = await this.fetch("tms.api.subscription.admin_upload_payment_receipt", {
      subscription,
      file_name: file.name,
      file_data: base64Data,
      receipt_note: receiptNote,
    }, { method: "POST" });
    return res.message;
  }

  static async approvePaymentReceipt(subscription: string, amountPaid?: number, adminNote: string = "") {
    const res = await this.fetch("tms.api.subscription.approve_payment_receipt", {
      subscription,
      amount_paid: amountPaid,
      admin_note: adminNote,
    }, { method: "POST" });
    return res.message;
  }

  static async rejectPaymentReceipt(subscription: string, adminNote: string = "") {
    const res = await this.fetch("tms.api.subscription.reject_payment_receipt", {
      subscription,
      admin_note: adminNote,
    }, { method: "POST" });
    return res.message;
  }

  static async extractPaymentReceipt(subscription: string) {
    const res = await this.fetch("tms.api.subscription.extract_payment_receipt", {
      subscription,
    }, { method: "POST" });
    return res.message;
  }

  static async allocateSubscriptionPeriod(subscription: string, allocationMode: "arrears" | "advance" | "current") {
    const res = await this.fetch("tms.api.subscription.allocate_subscription_period", {
      subscription,
      allocation_mode: allocationMode,
    }, { method: "POST" });
    return res.message;
  }

  static getPrintUrl(doctype: string, name: string, format?: string) {
    const fmt = format || doctype;
    const url = new URL("/api/print", window.location.origin);
    url.searchParams.set("doctype", doctype);
    url.searchParams.set("name", name);
    url.searchParams.set("format", fmt);
    url.searchParams.set("no_letterhead", "0");
    return url.toString();
  }

  static async printDoc(doctype: string, name: string, format?: string) {
    const response = await fetch(this.getPrintUrl(doctype, name, format), {
      method: "GET",
      credentials: "same-origin",
    });

    if (!response.ok) {
      throw new Error(`Print failed: HTTP ${response.status}`);
    }

    const html = await response.text();
    if (doctype === "Trip" && !html.includes("عقد نقل ركاب بالحافلات")) {
      throw new Error("Trip print is missing the required agreement page");
    }
    const frame = document.createElement("iframe");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    frame.setAttribute("aria-hidden", "true");
    document.body.appendChild(frame);

    const printDoc = frame.contentDocument || frame.contentWindow?.document;
    if (!printDoc || !frame.contentWindow) {
      frame.remove();
      throw new Error("Print window is not available");
    }

    printDoc.open();
    printDoc.write(html);
    printDoc.close();
    printDoc.title = name;

    await new Promise<void>((resolve) => {
      const finish = () => resolve();
      if (printDoc.readyState === "complete") {
        finish();
        return;
      }
      frame.addEventListener("load", finish, { once: true });
      window.setTimeout(finish, 2000);
    });

    await Promise.all(
      Array.from(printDoc.images).map((image) => {
        if (image.complete && image.naturalWidth > 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
          window.setTimeout(() => resolve(), 3000);
        });
      })
    );

    if (printDoc.fonts?.ready) {
      await Promise.race([printDoc.fonts.ready, new Promise((resolve) => window.setTimeout(resolve, 2000))]);
    }

    const previousTitle = document.title;
    document.title = name;

    const cleanup = () => {
      document.title = previousTitle;
      window.setTimeout(() => frame.remove(), 500);
    };

    frame.contentWindow.addEventListener("afterprint", cleanup, { once: true });
    frame.contentWindow.focus();
    frame.contentWindow.print();
    window.setTimeout(cleanup, 3000);
  }
}
