# Session: Offline Login And Subscription Settings

Occurred: Unknown; first recorded message timestamp unavailable
Recorded: 2026-10-31 15:48 +0500
Transcript coverage: partial visible conversation
State: current
Previous record: none

## User Messages
### Unknown
backend again gon can you check again ??? offline login also not working

set login session  to  work  offline  with indexed db  all user profile  and  complete models migrate to indxed db

### Unknown
ااس کو بہتر کریں
جہاں 40 پینڈنگ دیو آرہا ہے اس کو ختم کردیں اس کی 100 کردیں یا بیک اینڈ سے تبدیل کاآپشن رکھ دیں

کوئی مہینہ 31 ککوئی 28 کا توڈیو تاریخ ہر مہینہ کی 1 پہلی تاریخ ہو

### Unknown
یہی مطلوب ہین 
ابھی کنسول چلانے کاٹیم نہیں ہے

## Assistant Messages
### Unknown
Backend اس وقت reachable ہے اور diagnostics کے تمام checks online ہیں۔ VPS config میں رقم پہلے ہی `100` اور due day `1` ہے؛ `40 Pending Due` غالباً existing subscription records یا frontend display data سے آرہا ہے، اس لیے اب میں اسی source کو درست کر رہا ہوں اور offline login کو network failure پر session delete کرنے سے روک رہا ہوں۔

### Unknown
اصل data مل گیا: پانچ October pending records میں `amount_due = 40` ہے، جبکہ server setting `100` ہے۔ Due dates پہلے ہی مہینے کی پہلی تاریخ (`...-01`) پر ہیں؛ میں pending records کو `100` کر رہا ہوں اور admin کے لیے future amount setting بھی شامل کر رہا ہوں تاکہ دوبارہ mismatch نہ ہو۔

### Unknown
Backend verification کامیاب ہے: monthly price `100`، تمام pending records `100`، due dates پہلی تاریخ، اور Frappe ping `200` ہے۔ اب verified frontend build کو production پر deploy کر رہا ہوں۔
