# Session: Credit Wallet Fix

Occurred: Unknown; first visible message timestamp unavailable
Recorded: 2026-10-31 15:59 +0500
Transcript coverage: partial visible conversation
State: current
Previous record: `2026-10-31-1548-offline-login-subscription.md`

## User Messages
### Unknown
still credits 0 not working

### Unknown
Continue if you have next steps, or stop and ask for clarification if you are unsure how to proceed.

### Unknown
100 credits

## Assistant Messages
### Unknown
Root cause واضح ہے:

- Backend online ہے، offline نہیں۔
- API `402 Account suspended` دے رہی ہے۔
- موجودہ subscription `DSUB-2026-10-0847` میں:
  - `monthly_credits: 30`
  - `credits_used: 30`
  - `credit_balance: 0`
  - `status: Pending`
- اسی وجہ سے Trip/Staff/Route APIs block ہورہی ہیں۔
- Company-specific plan اب بھی `amount: 40` واپس دے رہا ہے، جبکہ subscription record `amount_due: 100` ہے۔

Fix شروع کرنے سے پہلے تصدیق کریں:

1. Company plan amount `40 → 100` کر دوں۔
2. موجودہ user کے credits reset کروں۔
3. کتنے credits چاہئیں: `30` یا `100`؟
4. Payment status `Pending` ہی رہے، مگر arrears model میں due date `1 November` تک app چلتی رہے۔

صرف `30 credits` یا `100 credits` لکھ دیں، پھر میں backend records اور blocking logic درست کروں گا۔
