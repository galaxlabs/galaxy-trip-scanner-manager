# galaxy-trip-scanner-manager -- Status

## Overview
[define]

## Completed
- 2026-10-31: Initialized
- 2026-10-31: Added cached offline-session continuation and IndexedDB snapshots for operational Frappe models.
- 2026-10-31: Normalized pending subscription dues to SAR 100 and verified due dates use day 1.
- 2026-10-31: Added administrator control for the monthly subscription amount and deployed frontend/backend changes.
- 2026-10-31: Fixed calendar-day credit depletion, set the company plan to SAR 100 with 100 monthly credits, reset unpaid wallets, and deployed the plan controls.
- 2026-10-31: Fixed inspection auto-prefill for nested Staff profiles, loaded the 16 active checklist items, added offline inspection sync, and deployed production.
- 2026-10-31: Redesigned the live Vehicle Inspection print format, verified a one-page PDF, and retained the prior format as a disabled backup.
- 2026-10-31: Changed unpaid subscription enforcement to block immediately on the first day of the month and normalized grace dates to due dates.
- 2026-11-01: Added a mandatory separate Arabic agreement page to local Trip print using the existing Frappe Trip wording. Online print verified HTTP 200 with two page sections and agreement; added missing-agreement guard. Two targeted tests, TypeScript and production build passed. Production deployment dpl_4GPCp1gi9XZBjCNFxp6RY2iqDD4K Ready on tms.celtcoksa.com. Browser print-preview confirmation remains a user-device check.
- 2026-11-01 19:06: Restored frontend Trip layout as the default print path, loading full Trip data and displaying QR in the manifest header. Chrome A4 test with ten long passenger names rendered exactly two pages: manifest/QR then agreement. Inspection print toolbar verified visible at 390px viewport; driver signature area now prints the driver name. Backend auth.py inspection list filter changed from service-account owner to Staff driver and no longer falls back to an unfiltered inspection list on query errors; verified existing records are returned. Form opening/saving reuses the same date/driver/vehicle record and returns to list after save; pending offline inspections are included in lists. Existing duplicate records were preserved. Four targeted tests, TypeScript and build passed. Production dpl_APPF9stjzH6qwyEg77W4bGfjBWJv Ready. Backend backup auth.py.bak-20261101-inspection-list and disabled Print Format backup Vehicle Inspection Backup 20261101 retained. Actual-device mobile Print interaction remains a user verification step.
- 2026-11-01 19:18: Removed frontend-cache notice and Route identifier field from Trip print; business subtitle replaces technical subtitle. Added Residency No from Staff Documents, Vehicle Type from Vehicle make/model/plate, Registration No from Vehicle Documents (missing values shown as dash), and YYYY-MM-DD Date. Added browser-local Trip Print Details cache for offline reuse. Six targeted tests, typecheck/build and Chrome A4 two-page PDF with ten long passenger names passed. Production dpl_A9f5ujMBQQhUs6FaTEpT4Jc5vroh Ready.
- 2026-11-01 19:43: Trip print now shows raw Departure and Arrival date/time values and Co-Driver (dash if missing), removes Trip Value/Duration, and displays Distance in km. TypeScript and build passed; production dpl_F6vD5d9DpBTQ4W9GdSMDuBBDFPyQ Ready.
- 2026-11-13: Reviewed repo structure, trip print, inspection print and git state (read-only). Reference saved in E:\claude-memory\project-galaxy-trip-scanner-manager.md. No code changed. Pending: add an inspection page to the trip print (which app to be confirmed by the user).

## In Progress
- Production monitoring and offline workflow validation on user devices.

## Next
- Verify Continue Offline after one successful online login on the target mobile devices.

## Version History
### 2026-10-31 -- Init
- Created ref/ structure
