---
name: karmto-codebase-map
description: แผนที่ฟังก์ชันหลักใน index.html ของ Karmto แยกตามหน้า (storage, ออเดอร์, ซื้อ, บิล, ล็อต, P&L, แดชบอร์ด, สำรอง, ธีม) — ใช้ก่อนออกแบบ/แก้/รีวิวโค้ด เพื่อหาของเดิมมาใช้ซ้ำ
---
# แผนที่ index.html (บรรทัดโดยประมาณ ±5, ณ 2026-12-02 — ยืนยันด้วย Grep ก่อนอ้างเสมอ)

## Storage
- `window.storage` get/set/delete/list/patchField/patchOps ~L42-105 → Apps Script (`SHEET_API_URL` L24, `apiKey_()` L27)
- day cache ใน localStorage ~L2643-2672, `pushDayRev_` L3598; ล็อกเดือน `isMonthClosed_`/`monthLockBlocks_` ~L3627-2736
- ออฟไลน์คิว `queueOfflineWrite_` L3731, `flushOfflineQueue_` L3750; `wrapStorageForDayRevs_` L3781
- `loadDay` L3858, `loadDaysBulk` L3882, `saveDay` L3913, `emptyDay` L3350
- เขียนเฉพาะจุด: `writeBillingPaid_` L3925, `writeDayArrayOp_` L3995, `writeDayFieldPath_` L4006, `writeRootArrayOp_` L4016

## ออเดอร์
`renderOrderList` L4512, `saveRow` L4879, ตั๋วออเดอร์ `buildOrderTicketHTML` L5046, `renderMessages` L5704
OCR รูปออเดอร์ (Tesseract): `getOcrWorker_` L5358, `parseOrderImage` L5391, `parseOcrText` L5436, `readOrderImage(s)` L3919/L4046

## ซื้อ
`renderPurchaseForm` L10799, `computeNeededQtyToday` L13100, `addPurchase` L13343, `renderPurchaseList` L13701,
เตือนกำไรหด `purchaseMarginCheck_` L15509, ราคาพุ่ง `computePriceSpikes_` L15549

## บิลสาขา / ค้างจ่าย / รีเช็ค / หนี้
`renderBillingList` L6973, จ่ายแล้ว `toggleBranchBillPaidQuick` L15314, รีเช็ค `writeBillingRecheckMark_` L9214,
ค้างจ่าย `renderOutstanding` L9764, หนี้ `loadDebts`/`renderDebts` L14049/L14081

## ล็อต / ตัดต้นทุน / เคลม
`loadRawLots` L10903, `drawPendingQty_` L10994 (= sellable − costed − claimed), `allocateClaimToDrawsFIFO_` L11050,
การ์ดตัด `computeLotSettleRows_` L11123 / `renderLotSettleCards_` L11185 / `confirmLotSettle_` L11422 (มี lock + rollback), ถังล็อต `lotTankStats_` L11029 + ปุ่มกดค้าง `wireLotHold_` L11347, จับคู่ยอดโอน `confirmSlipMatch_` L6878, จำผู้โอน↔สาขา `slipPayerHints_`/`rememberSlipPayer_` L6787 (คีย์ `slipPayers`, จดหลัง AY ยืนยันเท่านั้น แค่ติดป้าย), ร่างออเดอร์จาก LINE `loadLineOrderDrafts_` L5553 / `applyLineOrderDraft_` L5610 (คีย์ `lineOrders:วัน`, เติมฟอร์มผ่าน `fillOrderFormFromParsed_` ไม่บันทึก),
เคลม/ทิ้ง ใน `renderLeftover` (push wasteRecords ~L4583), ตรวจ `computeLotCostedQtyAudit_` L15068, `computeDayGaps_` L14936

## P&L / Brand fee
`computeMonthFinancialsCore_` L8454, `computeRangeFinancials` L8569, `renderMonthPL` L8657, แยกสินค้า `computePLBreakdown_` L8730,
รายปี `computeYearFinancials` L8795; Brand fee `isFeeExempt` L3361, `computeFee` L4170

## แดชบอร์ด / แจ้งเตือน
`renderDashboard` L15769, ศูนย์บัญชาการ `computeTodayCommand_` L15353, คาดการณ์ `computeOrderForecast_` L5234,
แจ้งเตือน `renderActivityFeed_` L4088 + `renderDataGaps` L15569

## สำรอง / ธีม / อัปเดต
`BACKUP_EXTRA_ROOT_KEYS` L10393, `BACKUP_PREFIXES` L10395, `exportAllData` L10396, `importAllData` L10463
`applyTheme_` L16382, `switchTab` L16183, `APP_BUILD` L16623, `checkForAppUpdate_` L16631
