import test from "node:test";
import assert from "node:assert/strict";
import { renderTripAgreement } from "../services/tripAgreement.js";

test("prints the Frappe Trip agreement including parties, route and cancellation terms", () => {
  const html = renderTripAgreement({
    name: "TRIP-123", passengers: [{ passenger_name: "Passenger One" }],
    from_location: "Makkah", to_location: "Madinah",
  }, { name: "Transport Company", arabic: "شركة النقل" }, "01/11/2026");
  for (const required of ["agreement-page", 'dir="rtl"', "عقد نقل ركاب بالحافلات", "المادة (39)",
    "Passenger One", "شركة النقل", "Makkah", "Madinah", "24 ساعة", "يتم استرداد المبلغ بالكامل", "TRIP-123", "01/11/2026"]) {
    assert.ok(html.includes(required), `Missing agreement content: ${required}`);
  }
  assert.ok(!html.includes("50%"), "Do not substitute terms from a different print format");
});

test("escapes dynamic agreement values and retains a page for trips with no passengers", () => {
  const html = renderTripAgreement({ from_location: '<script>alert("x")</script>' });
  assert.ok(html.includes("agreement-page"));
  assert.ok(html.includes("____________"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});
