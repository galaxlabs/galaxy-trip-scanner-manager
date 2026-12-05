import type { Trip } from "../types";
import { dateToSaudiKey, formatSaudiDate, formatSaudiDateTime } from "./time";
import { renderTripAgreement } from "./tripAgreement.js";
import { cacheDoc, getCachedCurrentUser, getCachedDoc } from "./offlineQueue";
import { FrappeClient } from "./frappe";
import { tripPrintDetails, vehicleTypeLabel } from "./tripPrintDetails.js";

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function field(label: string, value: unknown) {
  return `<div class="field"><div class="field-label">${escapeHtml(label)}</div><div class="field-value">${escapeHtml(value || "-")}</div></div>`;
}

function passengerRows(trip: Trip) {
  const passengers = trip.passengers || [];
  if (!passengers.length) {
    return `<tr><td colspan="7" class="empty">No passenger records available in local cache.</td></tr>`;
  }

  return passengers.map((p, index) => `<tr>
    <td class="center">${index + 1}</td>
    <td>${escapeHtml(p.passenger_name)}</td>
    <td>${escapeHtml(p.document_type || "ID")}</td>
    <td>${escapeHtml(p.id_no || p.document_number)}</td>
    <td>${escapeHtml(p.nationality)}</td>
    <td>${escapeHtml(p.mobile_no || p.contact_no)}</td>
    <td>${escapeHtml(p.notes)}</td>
  </tr>`).join("");
}

export function tripPrintHtml(trip: Trip, profile: any = {}) {
  const passengers = trip.passengers || [];
  const company = {
    name: trip.compny || profile.company_data?.company_name || profile.staff?.company_name || profile.company || "",
    arabic: trip.compny_arabic || profile.company_data?.company_name_arabic || profile.company_data?.custom_company_name_arabic || "",
    phone: trip.phone || profile.company_data?.phone_no || "",
    registration: trip.compny_cr || trip.compny_reg || profile.company_data?.registration_details || "",
  };
  const title = trip.name || "Trip Sheet";
  const generatedAt = formatSaudiDateTime(new Date().toISOString(), "en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    @page { size: A4; margin: 10mm; }
    body { margin: 0; color: #111827; font-family: Arial, Helvetica, sans-serif; background: #e5e7eb; }
    .toolbar { position: sticky; top: 0; z-index: 3; display: flex; justify-content: center; gap: 10px; padding: 12px; background: #111827; }
    .toolbar button { border: 0; border-radius: 999px; padding: 10px 18px; color: white; background: #2563eb; font-weight: 800; cursor: pointer; }
    .toolbar .ghost { background: #374151; }
    .sheet { width: 210mm; min-height: 297mm; margin: 16px auto; padding: 12mm; background: white; box-shadow: 0 16px 40px rgba(15,23,42,.18); }
    .topline { height: 7px; border-radius: 999px; background: linear-gradient(90deg, #111827, #2563eb, #f59e0b); }
    .header { display: grid; grid-template-columns: 1fr auto; gap: 18px; align-items: start; margin-top: 18px; padding-bottom: 18px; border-bottom: 2px solid #111827; }
    .trip-qr { display: block; width: 22mm; height: 22mm; object-fit: contain; margin: 6px auto 0; }
    .brand { display: flex; gap: 14px; align-items: center; }
    .logo { width: 58px; height: 58px; border-radius: 18px; border: 1px solid #e5e7eb; object-fit: contain; padding: 8px; }
    .eyebrow { margin: 0 0 5px; color: #2563eb; font-size: 10px; font-weight: 900; letter-spacing: .2em; text-transform: uppercase; }
    h1 { margin: 0; color: #111827; font-size: 28px; letter-spacing: -.04em; line-height: 1; }
    .subtitle { margin: 8px 0 0; color: #6b7280; font-size: 12px; font-weight: 700; }
    .badge { display: inline-block; min-width: 120px; padding: 10px 14px; border-radius: 18px; color: white; background: #111827; text-align: center; font-size: 12px; font-weight: 900; text-transform: uppercase; }
    .meta { margin-top: 8px; color: #6b7280; font-size: 10px; font-weight: 700; text-align: right; }
    .route { display: grid; grid-template-columns: 1fr auto 1fr; gap: 16px; align-items: center; margin: 18px 0; padding: 18px; border-radius: 24px; background: #f8fafc; border: 1px solid #e5e7eb; }
    .route-label { margin: 0 0 6px; color: #6b7280; font-size: 10px; font-weight: 900; letter-spacing: .14em; text-transform: uppercase; }
    .route-value { margin: 0; color: #111827; font-size: 18px; font-weight: 900; }
    .arrow { width: 42px; height: 42px; display: flex; align-items: center; justify-content: center; border-radius: 50%; color: white; background: #2563eb; font-weight: 900; }
    .section-title { margin: 18px 0 10px; color: #111827; font-size: 12px; font-weight: 900; letter-spacing: .16em; text-transform: uppercase; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px; }
    .field { min-height: 58px; padding: 10px; border: 1px solid #e5e7eb; border-radius: 14px; background: #fff; }
    .field-label { color: #6b7280; font-size: 8px; font-weight: 900; letter-spacing: .13em; text-transform: uppercase; }
    .field-value { margin-top: 5px; color: #111827; font-size: 12px; font-weight: 900; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { padding: 9px 7px; color: white; background: #111827; font-size: 8px; letter-spacing: .1em; text-align: left; text-transform: uppercase; }
    td { padding: 9px 7px; border: 1px solid #e5e7eb; font-size: 10px; font-weight: 700; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .center { text-align: center; }
    .empty { padding: 20px; color: #6b7280; text-align: center; }
    .footer { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 28px; }
    .signature { padding-top: 34px; border-top: 1px solid #111827; color: #6b7280; font-size: 10px; font-weight: 800; text-align: center; }
    .agreement-header { text-align: center; border-bottom: 2px solid #111827; padding: 18px 0 12px; }
    .agreement-header h2 { margin: 8px 0; font-size: 20px; }
    .agreement-header p { margin: 6px 0; font-size: 12px; }
    .agreement-content { font-family: "Noto Naskh Arabic", Tahoma, Arial, sans-serif; text-align: right; font-size: 14px; line-height: 1.8; }
    .agreement-content p { margin: 9px 0; }
    .agreement-content h3 { font-size: 17px; margin: 16px 0 8px; }
    .agreement-title { text-align: center; color: #174b72; font-size: 23px; margin: 20px 0; }
    .agreement-route { border: 1px solid #dce5ea; background: #f8fafc; padding: 8px 16px; border-radius: 12px; }
    .agreement-footer { border-top: 1px solid #cbd5e1; padding-top: 12px; margin-top: 24px; text-align: center; font-size: 11px; }
    @media print {
      body { background: white; }
      .toolbar { display: none; }
      .sheet { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
      .header { margin-top: 10px; padding-bottom: 10px; }
      h1 { font-size: 23px; }
      .route { margin: 10px 0; padding: 12px; }
      .field { min-height: 46px; padding: 8px; }
      .section-title { margin: 12px 0 8px; }
      th, td { padding: 5px; font-size: 9px; overflow-wrap: anywhere; }
      table { table-layout: fixed; }
      th:first-child { width: 5%; }
      th:nth-child(2) { width: 25%; }
      .footer { margin-top: 16px; break-inside: avoid; }
      .signature { padding-top: 18px; }
      .route, .field { break-inside: avoid; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; page-break-after: auto; }
      .agreement-page { page-break-before: always; break-before: page; }
      .agreement-route, .agreement-header, .agreement-footer { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button onclick="window.print()">Print Trip + Agreement</button>
    <button class="ghost" onclick="window.close()">Close</button>
  </div>
  <main class="sheet">
    <div class="topline"></div>
    <header class="header">
      <div class="brand">
        <img class="logo" src="/logo.png" alt="CELTECH" />
        <div>
          <p class="eyebrow">CELTECH TMS Manifest</p>
          <h1>${escapeHtml(title)}</h1>
           <p class="subtitle">${escapeHtml(company.name || 'Trip Manifest | كشف الرحلة')}</p>
        </div>
      </div>
      <div>
        <div class="badge">${escapeHtml(trip.trip_status || "Scheduled")}</div>
        <div class="meta">Generated: ${escapeHtml(generatedAt)}</div>
        ${trip.qr_code ? `<img class="trip-qr" src="${escapeHtml(trip.qr_code.startsWith('/private/files/') || trip.qr_code.startsWith('/files/') ? `/api/file?path=${encodeURIComponent(trip.qr_code)}` : trip.qr_code)}" alt="Trip QR code">` : ''}
      </div>
    </header>

    <section class="route">
      <div><p class="route-label">From</p><p class="route-value">${escapeHtml(trip.from_location)}</p></div>
      <div class="arrow">→</div>
      <div><p class="route-label">To</p><p class="route-value">${escapeHtml(trip.to_location)}</p></div>
    </section>

    <section>
      <h2 class="section-title">Trip Details</h2>
      <div class="grid">
        ${field("Date", dateToSaudiKey(trip.date || trip.departure || trip.creation))}
        ${field("Driver", trip.driver)}
        ${field("Residency No", trip.id_no)}
        ${field("Vehicle Type", vehicleTypeLabel(trip))}
        ${field("Registration No", trip.reg_no)}
        ${field("Passengers", passengers.length)}
        ${field("Departure", trip.departure)}
        ${field("Arrival", trip.arrival)}
        ${field("Distance", trip.distance != null ? `${trip.distance} km` : "")}
        ${field("Co-Driver", trip.co_driver)}
      </div>
    </section>

    <section>
      <h2 class="section-title">Passenger Manifest</h2>
      <table>
        <thead><tr><th>#</th><th>Passenger Name</th><th>Doc Type</th><th>ID / Document</th><th>Nationality</th><th>Mobile</th><th>Notes</th></tr></thead>
        <tbody>${passengerRows(trip)}</tbody>
      </table>
    </section>

    <footer class="footer">
      <div class="signature">${escapeHtml(trip.driver || '-')}<br>Driver / السائق</div>
      <div class="signature">Operations Approval</div>
    </footer>
  </main>
  ${renderTripAgreement(trip, company, formatSaudiDate(trip.date || trip.departure || trip.creation, "en-GB"))}
</body>
</html>`;
}

export async function printLocalTrip(trip: Trip) {
  // Reserve the tab during the click so mobile browsers do not block it after async reads.
  const preview = window.open('', '_blank');
  if (!preview) throw new Error('Please allow pop-ups to open the trip print preview.');
  try {
  const cachedTrip = trip.name ? await getCachedDoc("Trip", trip.name).catch(() => null) : null;
  const cachedDetails = trip.name ? await getCachedDoc("Trip Print Details", trip.name).catch(() => null) : null;
  let printableTrip = { ...cachedTrip, ...cachedDetails, ...trip };
  if (trip.name && !trip.name.startsWith('LOCAL-TRIP-')) {
    const fullTrip = await FrappeClient.getDoc('Trip', trip.name);
    printableTrip = { ...printableTrip, ...fullTrip.message };
  }
  const [staffResult, vehicleResult] = await Promise.allSettled([
    printableTrip.driver ? FrappeClient.getDoc('Staff', printableTrip.driver) : Promise.resolve({ message: {} }),
    printableTrip.assigned_vehicle ? FrappeClient.getDoc('Vehicle', printableTrip.assigned_vehicle) : Promise.resolve({ message: {} }),
  ]);
  const details = tripPrintDetails(printableTrip,
    staffResult.status === 'fulfilled' ? staffResult.value.message : {},
    vehicleResult.status === 'fulfilled' ? vehicleResult.value.message : {});
  printableTrip = { ...printableTrip, ...details };
  if (trip.name) await cacheDoc('Trip Print Details', trip.name, details).catch(() => {});
  let profile = await getCachedCurrentUser().catch(() => null);
  if (!profile) {
    try { profile = JSON.parse(localStorage.getItem("frappe_user") || "{}"); } catch { profile = {}; }
  }
  const doc = preview.document;
  doc.open();
  doc.write(tripPrintHtml(printableTrip, profile));
  doc.close();
  doc.title = trip.name || "Trip Sheet";

  preview.focus();
  } catch (error) {
    preview.close();
    throw error;
  }
}
