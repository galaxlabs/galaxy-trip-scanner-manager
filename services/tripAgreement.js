// Agreement wording mirrors Frappe's "Trip" print format (not "Trip Print Optimized").
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderTripAgreement(trip, company = {}, date = "") {
  const firstPassenger = trip.passengers?.[0]?.passenger_name || "____________";
  return `<section class="sheet agreement-page" dir="rtl" lang="ar">
    <div class="topline"></div>
    <header class="agreement-header">
      <p class="eyebrow">Trip Agreement | اتفاقية الرحلة</p>
      <h2>${escapeHtml(company.arabic || company.name || "____________")}</h2>
      <p dir="ltr">${escapeHtml(company.name || "")}</p>
      <p>رقم الرحلة: <bdi>${escapeHtml(trip.name || "مسودة")}</bdi></p>
    </header>
    <div class="agreement-content">
      <p><strong>التاريخ الهجري:</strong> ${escapeHtml(trip.hijri_date || "____________")} هـ</p>
      <p><strong>الميلادي:</strong> <bdi>${escapeHtml(date || "____________")}</bdi> م</p>
      <h2 class="agreement-title">عقد نقل ركاب بالحافلات</h2>
      <p>تم إبرام هذا العقد بين:</p>
      <p><strong>الطرف الأول :</strong> ${escapeHtml(company.arabic || company.name || "____________")}</p>
      <p><strong>الطرف الثاني :</strong> ${escapeHtml(firstPassenger)}</p>
      <h3>بناءً على:</h3>
      <p>المادة (39) من اللائحة المنظمة لنشاط النقل البري للركاب وتوجيه الحافلات.</p>
      <p>المادة (1) من المادة (39) التي تنص على وجوب إبرام الناقل لعقد نقل مع الأطراف التجارية الأخرى.</p>
      <h3>اتفق الطرفان على ما يلي:</h3>
      <p><strong>موضوع العقد :</strong></p>
      <ul><li>يتعهد الطرف الأول بتنفيذ عملية نقل للطرف الثاني، مع مراقبة وتوجيه الركاب من الموقع المحدد مسبقًا، وتوصيلهم إلى الوجهة المحددة في هذا العقد.</li></ul>
      <div class="agreement-route">
        <p><strong>نقطة الانطلاق :</strong> ${escapeHtml(trip.from_location || "____________")}</p>
        <p><strong>نقطة الوصول :</strong> ${escapeHtml(trip.to_location || "____________")}</p>
      </div>
      <h3>سياسة الإلغاء والاستبدال :</h3>
      <p>في حال كان التعاقد بين شخصين أو لأسباب أخرى تتعلق بالحجوزات أو الأنظمة، تخضع سياسة الإلغاء والاستبدال للأحكام نظام وزارة التجارة السعودية. وفي حالة إلغاء الحجز قبل موعد الرحلة بأكثر من 24 ساعة، يتم استرداد المبلغ بالكامل.</p>
    </div>
    <footer class="agreement-footer">
      الهاتف: <bdi>${escapeHtml(company.phone || "-")}</bdi> | رقم التسجيل: <bdi>${escapeHtml(company.registration || "-")}</bdi>
    </footer>
  </section>`;
}
