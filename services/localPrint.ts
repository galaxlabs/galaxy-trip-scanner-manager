import type { Trip } from "../types";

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
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString();
}

function tripPrintHtml(trip: Trip) {
  const passengers = trip.passengers || [];
  const title = trip.name || "Trip Sheet";
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; color: #0f172a; font-family: Arial, Helvetica, sans-serif; background: #fff; }
    .sheet { max-width: 860px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 18px; overflow: hidden; }
    .header { display: flex; justify-content: space-between; gap: 16px; padding: 22px 24px; color: white; background: linear-gradient(135deg, #0f172a, #1d4ed8); }
    .eyebrow { margin: 0 0 6px; font-size: 11px; font-weight: 800; letter-spacing: .18em; text-transform: uppercase; opacity: .78; }
    h1 { margin: 0; font-size: 26px; letter-spacing: -.03em; }
    .status { align-self: flex-start; padding: 8px 12px; border: 1px solid rgba(255,255,255,.35); border-radius: 999px; font-size: 12px; font-weight: 800; }
    .section { padding: 20px 24px; border-top: 1px solid #e2e8f0; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
    .box { padding: 12px; border: 1px solid #e2e8f0; border-radius: 14px; background: #f8fafc; min-height: 66px; }
    .label { margin: 0 0 4px; color: #64748b; font-size: 10px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    .value { margin: 0; font-size: 14px; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 12px; }
    th { color: #475569; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; background: #f8fafc; }
    .muted { color: #64748b; font-size: 12px; }
    .offline { margin-top: 12px; padding: 10px 12px; border-radius: 12px; color: #92400e; background: #fffbeb; font-size: 12px; font-weight: 700; }
    @media print { body { padding: 0; } .sheet { border-radius: 0; border: 0; } }
  </style>
</head>
<body>
  <main class="sheet">
    <div class="header">
      <div>
        <p class="eyebrow">Local Frontend Print</p>
        <h1>${escapeHtml(title)}</h1>
      </div>
      <div class="status">${escapeHtml(trip.trip_status || "Scheduled")}</div>
    </div>
    <section class="section">
      <div class="grid">
        <div class="box"><p class="label">Date</p><p class="value">${escapeHtml(formatDate(trip.departure || trip.creation))}</p></div>
        <div class="box"><p class="label">Driver</p><p class="value">${escapeHtml(trip.driver)}</p></div>
        <div class="box"><p class="label">Vehicle</p><p class="value">${escapeHtml(trip.assigned_vehicle || trip.no_plate || trip.reg_no)}</p></div>
        <div class="box"><p class="label">From</p><p class="value">${escapeHtml(trip.from_location)}</p></div>
        <div class="box"><p class="label">To</p><p class="value">${escapeHtml(trip.to_location)}</p></div>
        <div class="box"><p class="label">Route</p><p class="value">${escapeHtml(trip.trip_route || trip.route)}</p></div>
        <div class="box"><p class="label">Distance</p><p class="value">${escapeHtml(trip.distance ? `${trip.distance} KM` : "")}</p></div>
        <div class="box"><p class="label">Duration</p><p class="value">${escapeHtml(trip.duration_minutes ? `${trip.duration_minutes} min` : "")}</p></div>
        <div class="box"><p class="label">Trip Value</p><p class="value">${escapeHtml(trip.trip_value || "")}</p></div>
      </div>
      <div class="offline">Generated from frontend data because backend print service was not available.</div>
    </section>
    <section class="section">
      <p class="label">Passengers</p>
      ${passengers.length ? `<table><thead><tr><th>#</th><th>Name</th><th>ID / Document</th><th>Mobile</th><th>Nationality</th></tr></thead><tbody>${passengers.map((p, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(p.passenger_name)}</td><td>${escapeHtml(p.id_no || p.document_number)}</td><td>${escapeHtml(p.mobile_no || p.contact_no)}</td><td>${escapeHtml(p.nationality)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">Passenger details are not available in local cache for this view.</p>`}
    </section>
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
