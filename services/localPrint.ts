import type { Trip } from "../types";
import { formatSaudiDate, formatSaudiDateTime } from "./time";

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatDate(value?: string) {
  if (!value) return "";
  return formatSaudiDate(value);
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

function tripPrintHtml(trip: Trip) {
  const passengers = trip.passengers || [];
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
    .notice { margin: 14px 0; padding: 10px 12px; border: 1px solid #fde68a; border-radius: 14px; color: #92400e; background: #fffbeb; font-size: 10px; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { padding: 9px 7px; color: white; background: #111827; font-size: 8px; letter-spacing: .1em; text-align: left; text-transform: uppercase; }
    td { padding: 9px 7px; border: 1px solid #e5e7eb; font-size: 10px; font-weight: 700; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .center { text-align: center; }
    .empty { padding: 20px; color: #6b7280; text-align: center; }
    .footer { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 28px; }
    .signature { padding-top: 34px; border-top: 1px solid #111827; color: #6b7280; font-size: 10px; font-weight: 800; text-align: center; }
    @media print {
      body { background: white; }
      .toolbar { display: none; }
      .sheet { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
      .route, .field, .notice { break-inside: avoid; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; page-break-after: auto; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button onclick="window.print()">Print Manifest</button>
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
          <p class="subtitle">Frontend-generated operation copy | Saudi time zone</p>
        </div>
      </div>
      <div>
        <div class="badge">${escapeHtml(trip.trip_status || "Scheduled")}</div>
        <div class="meta">Generated: ${escapeHtml(generatedAt)}</div>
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
        ${field("Departure Date", formatDate(trip.departure || trip.creation))}
        ${field("Driver", trip.driver)}
        ${field("Vehicle", trip.assigned_vehicle || trip.no_plate || trip.reg_no)}
        ${field("Route", trip.trip_route || trip.route)}
        ${field("Distance", trip.distance ? `${trip.distance} KM` : "")}
        ${field("Duration", trip.duration_minutes ? `${trip.duration_minutes} min` : "")}
        ${field("Trip Value", trip.trip_value)}
        ${field("Passengers", passengers.length)}
      </div>
      <div class="notice">This print was generated fully from frontend IndexedDB/screen data. It remains available if Frappe print service is down.</div>
    </section>

    <section>
      <h2 class="section-title">Passenger Manifest</h2>
      <table>
        <thead><tr><th>#</th><th>Passenger Name</th><th>Doc Type</th><th>ID / Document</th><th>Nationality</th><th>Mobile</th><th>Notes</th></tr></thead>
        <tbody>${passengerRows(trip)}</tbody>
      </table>
    </section>

    <footer class="footer">
      <div class="signature">Driver Signature</div>
      <div class="signature">Operations Approval</div>
    </footer>
  </main>
</body>
</html>`;
}

export async function printLocalTrip(trip: Trip) {
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.setAttribute("aria-hidden", "true");
  document.body.appendChild(frame);

  const doc = frame.contentDocument || frame.contentWindow?.document;
  if (!doc || !frame.contentWindow) {
    frame.remove();
    throw new Error("Print window is not available");
  }

  doc.open();
  doc.write(tripPrintHtml(trip));
  doc.close();
  doc.title = trip.name || "Trip Sheet";

  await new Promise<void>((resolve) => {
    if (doc.readyState === "complete") return resolve();
    frame.addEventListener("load", () => resolve(), { once: true });
    window.setTimeout(resolve, 800);
  });

  const previousTitle = document.title;
  document.title = trip.name || "Trip Sheet";
  const cleanup = () => {
    document.title = previousTitle;
    window.setTimeout(() => frame.remove(), 500);
  };

  frame.contentWindow.addEventListener("afterprint", cleanup, { once: true });
  frame.contentWindow.focus();
  frame.contentWindow.print();
  window.setTimeout(cleanup, 3000);
}
