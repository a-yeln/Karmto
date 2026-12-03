# ตัวเทียบ "ทำเอง vs ซื้อ" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (รันเองในเซสชันเดียว) — ขั้นตอนใช้ `- [ ]`

**Goal:** การ์ดบนแดชบอร์ดที่เทียบกำไรเมื่อ "ซื้อสด" กับ "ทำเองจากล็อตจำลอง" ของ ปูจืด/นางรม/เชอรี่ พร้อมจำยอดล็อตข้ามวันและสรุปรายเดือน/ปี

**Architecture:** ฟังก์ชันคำนวณล้วน (ไม่แตะ DOM/storage) + คีย์รวมใหม่ `compareLots` (รูปเดียวกับ `rawLots` เพื่อใช้ `lotRemainingAsOf`/`drawCostPerUnit_` ซ้ำ) เขียนด้วย `writeRootArrayOp_` แบบ patch เท่านั้น + การ์ด `#cmpCard` วาดจาก `renderDashboard` (อ่านอย่างเดียวกับของจริง)

**Tech Stack:** index.html ไฟล์เดียว, Playwright specs (`tests/helpers.js`), `backend/BackupTrigger.gs`

**Spec:** `docs/superpowers/specs/2026-12-02-make-vs-buy-compare-design.md`

## Global Constraints
- ห้ามแตะ `rawLots`, `day:*`.purchases, `costedQty`, `claimedQty`, P&L เดิม — ตัวเทียบเขียนได้เฉพาะ `compareLots` และ `settings.cmpBuy`
- เขียนแบบ patch ทีละรายการ (`writeRootArrayOp_`, `writeSettingsFieldPath_`) ห้าม `set` ทั้งก้อน
- ข้อความไทย สั้น ตรง; ทุกตัวเลขที่ไม่มีที่มาให้แสดง "—" ห้ามเดา
- ป้าย: "ตัวเลขลองคิด ไม่กระทบต้นทุน/บิล/สต๊อกจริง"
- สินค้า: `CMP_PIDS=['p4','p6','p7']`; นางรม (p7) จำนวนทำได้เป็นจำนวนเต็มกระปุก
- ราคาเชอรี่เริ่มต้น พี่พัฒน์ ฿140 / มนต์ ฿150
- เพิ่ม `APP_BUILD` รูปแบบ `'YYYY-MM-DD.N'`; คีย์ใหม่ต้องอยู่ใน `BACKUP_EXTRA_ROOT_KEYS` ทั้ง index.html และ BackupTrigger.gs

## Review Focus
- กดบันทึกใช้ซ้ำวันเดิม/กดรัว → ต้องแทนที่ ไม่หักซ้ำ (Task 2, 3)
- กรอกรอบเบิกข้ามลำดับวัน/ย้อนวันก่อนวันสร้างล็อต → ยอดเหลือถูกตาม `date<=` (Task 1)
- ออเดอร์ 0 / ไม่มีล็อต / ราคาซื้อว่าง → "—" ไม่ใช่ 0 หรือ NaN (Task 1, 3)
- ใช้ทำเองเกินของที่ทำได้คงเหลือ → เตือน ไม่นับส่วนที่ขาด (Task 1, 3)
- ข้อความ note จากผู้ใช้ใส่ `<script>` → escape (Task 3)
- ออฟไลน์ → บล็อกการเขียนพร้อมข้อความ ไม่พังเงียบ (Task 2)

## File Structure
- Modify `index.html`: ที่ก้อนโค้ดใหม่ต่อท้ายส่วน "ศูนย์บัญชาการ" (ก่อน `// ---- 📉 แจ้งเตือนกำไรหด`), div `#cmpCard` ใต้ `#cmdCenter`, CSS `.cmp-*`, `applySettingsDefaults_`, `BACKUP_EXTRA_ROOT_KEYS`, `renderDashboard`, `APP_BUILD`
- Modify `backend/BackupTrigger.gs`: เพิ่ม `'compareLots'`
- Create `tests/specs/make-vs-buy-compare.spec.js`
- Create `.claude/status/` อัปเดตไฟล์ของกิ่ง

### Task 1: ฟังก์ชันคำนวณล้วน
**Files:** Modify `index.html` · Test `tests/specs/make-vs-buy-compare.spec.js` (กลุ่ม "คำนวณ")

**Interfaces — Produces:**
- `const CMP_KEY='compareLots', CMP_PIDS=['p4','p6','p7']`
- `cmpProductLots_(lots, pid): lot[]` — เฉพาะ `productId===pid` เรียงตาม `buyDate` แล้ว `id`
- `cmpLayers_(lots, pid, iso): {layers:[{lotId,drawId,date,remain,cpu}], avail:number, rawRemaining:number}` — ชั้นของที่ทำได้ = ทุก draw ที่ `date<=iso` (`remain=sellableQty` ลบจำนวนใช้ FIFO จาก `uses` ที่ `date<iso` ของสินค้านั้นทุกล็อตเรียงตามวันที่); `cpu=drawCostPerUnit_(draw, lot)`; `rawRemaining=Σ lotRemainingAsOf(lot, iso)`
- `cmpEvaluate_(lots, pid, iso, selfQty, buyPrice): {hasLot, rawRemaining, avail, take:[{lotId,drawId,qty,cpu}], covered, short, cost, avgCpu, buyCost, saving}` — `take` ตัดจาก `layers` FIFO; `covered=min(selfQty,avail)`; `short=selfQty-covered`; `avgCpu=cost/covered` หรือ null; `buyCost=covered*buyPrice`, `saving=buyCost-cost` เป็น null เมื่อ `buyPrice` ไม่ใช่ตัวเลข >0 หรือ `covered==0`
- `cmpMonthTotals_(lots, ym): {byPid:{pid:{saving,qty,days}}, total, days}` / `cmpYearTotals_(lots, y): {months:[12 เดือน เหมือน cmpMonthTotals_ หรือ null ถ้าไม่มี uses], total}` — จาก `uses[].saving` ตามเดือนของ `date`, `days` = จำนวนวันที่ไม่ซ้ำ

- [ ] **Step 1: เขียน spec กลุ่มคำนวณให้แดง** — ผ่าน `page.evaluate` เรียกฟังก์ชันตรง: (ก) ล็อต 20 กก. ฿100/กก. extra 200 → เบิก 10 กก. ทำได้ 40 → cpu=(10×110)/40=27.5; ใช้ 30 ซื้อ ฿30 → saving=30×(30−27.5)=75 (ข) เบิกสองรอบ FIFO ข้ามรอบ cpu ต่างกัน (ค) กรอกรอบเบิกวันที่ 5 หลังวันที่ 8 → `rawRemaining` ณ วันที่ 6 นับเฉพาะ `date<=6` (ง) ใช้เกินคงเหลือ → `short>0`, `saving` นับเฉพาะ covered (จ) ไม่มีล็อต → `hasLot=false`, `saving=null` (ฉ) `buyPrice=''` → `saving=null` (ช) `cmpMonthTotals_` นับ `days` ไม่ซ้ำ และเดือนที่ไม่มี uses คืน null ใน `cmpYearTotals_`
- [ ] **Step 2: รัน spec ยืนยันว่าแดง** — `cd tests && NODE_PATH=/opt/node22/lib/node_modules PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node specs/make-vs-buy-compare.spec.js` คาดว่า FAIL (ฟังก์ชันยังไม่มี)
- [ ] **Step 3: เขียนฟังก์ชันตาม Interfaces** ใช้ `lotRemainingAsOf`, `drawCostPerUnit_`, `lotCostPerKg` เดิม; ปัดทศนิยมด้วย `Math.round(x*100)/100`
- [ ] **Step 4: รัน spec ยืนยันว่าผ่าน**

### Task 2: เก็บข้อมูล + สำรอง + ตั้งค่า
**Files:** Modify `index.html`, `backend/BackupTrigger.gs` · Test spec กลุ่ม "เขียนข้อมูล"

**Interfaces — Produces:**
- `loadCompareLots_(force?): Promise<lot[]>` — แคช `cmpLotsCache_`; ไม่มีคีย์ → `[]`
- `cmpGuard_(): boolean` — ออฟไลน์/คิวค้าง → `showToast('ต้องต่อเน็ตก่อน')` คืน false
- `cmpCreateLot_(pid, buyDate, qtyTotal, pricePerKg, extra, note): Promise<lot|null>` — push `{id:uid('cl-'), productId, buyDate, qtyTotal, pricePerKg, extra, note, draws:[], uses:[]}`; ตรวจ `qtyTotal>0, pricePerKg>=0, extra>=0`
- `cmpAddDraw_(lotId, date, qtyUsed, sellableQty)` — nested push `{id:uid('cd-'), date, qtyUsed, sellableQty, totalCost: qtyUsed×lotCostPerKg(lot)}`; p7 ต้อง `sellableQty` จำนวนเต็ม
- `cmpDeleteDraw_(lotId, drawId)` / `cmpDeleteLot_(lotId)` — ถามยืนยันโชว์ค่าเก่า; ลบล็อตได้เมื่อไม่มี draws/uses
- `cmpSaveUse_(pid, iso, selfQty, buyPrice): Promise<boolean>` — ops อาเรย์เดียวใต้ patchOps ครั้งเดียว: ทุกล็อตของสินค้า nested remove `uses` ที่ `date===iso` (matchAll) แล้ว nested push `{id:uid('cu-'),date:iso,qty,buyPrice,costPerUnit,saving}` ต่อล็อตที่ถูกตัด; `selfQty=0` = แค่ลบของวันนั้น; ธง `cmpBusy_` กันกดซ้อน
- `settings.cmpBuy` ค่าเริ่มต้น `{p6:{mode:'phat',phat:140,monk:150}}` ใน `applySettingsDefaults_`; `cmpSetP6_(mode, phat, monk)` → `writeSettingsFieldPath_(['cmpBuy'], {p6:{...}})`

- [ ] **Step 1: เขียน spec ให้แดง** — สร้างล็อต/เบิก/บันทึกใช้ผ่านฟังก์ชัน แล้วตรวจ `__store.compareLots`; กดบันทึกใช้วันเดียวกันสองครั้ง → `uses` ของวันนั้นมีชุดเดียว; `__writes` กรองตาม key มีแต่ `compareLots`/`settings`(patchField) และ **ไม่มี** `rawLots`, `day:*`; ออฟไลน์ (`window.__forceOffline=true`) → ไม่เขียน; ค่า `qtyTotal=0`/`NaN` ถูกปฏิเสธ; p7 `sellableQty=2.5` ถูกปฏิเสธ
- [ ] **Step 2: รันให้แดง**
- [ ] **Step 3: เขียนฟังก์ชันตาม Interfaces**; เพิ่ม `'compareLots'` ใน `BACKUP_EXTRA_ROOT_KEYS` (index.html) และ `BackupTrigger.gs`
- [ ] **Step 4: รัน spec + `node tools/check-skills.js` + spec `backup-export-import-full-coverage` ให้ผ่าน** (ถ้ารายการคีย์ใน spec เดิมต้องเพิ่ม `compareLots` ให้แก้ spec นั้นตามจริง)

### Task 3: การ์ดหน้าแดชบอร์ด
**Files:** Modify `index.html` (div `#cmpCard`, CSS, `renderCompareCard_`, `renderDashboard`) · Test spec กลุ่ม "การ์ด"

**Interfaces — Consumes:** Task 1–2 ทั้งหมด, `shippedTotals_`, `loadBackorders_`, `loadDay`, `loadDaysBulk`, `purchaseCostPerUnit`, `money`, `escapeHtml`
**Produces:** `cmpState_={iso,self:{},buy:{},panel:{},busy:false,view:'day'|'month'|'year',ym,year}`; `cmpDefaultBuy_(pid, iso): Promise<{price,iso,src}|null>` — p6 จาก `settings.cmpBuy.p6` (mode ที่เลือก); p4/p7 ราคา `purchaseCostPerUnit(e)` ของรายการซื้อล่าสุดที่ไม่ใช่ `fromLot`/`lotSettle` ใน 30 วันถึง `iso` โดยเลือกผู้ขายที่มีคำว่า "มนต์" ก่อน ถ้าไม่มีใช้ผู้ขายอื่น ไม่เจอ → null; `renderCompareCard_(): Promise<void>` (ใช้ลำดับ `seq` กันผลตีกัน)

- [ ] **Step 1: เขียน spec ให้แดง** — ตรึงนาฬิกา `2026-12-03T10:00:00+07:00`; seed วันที่มีออเดอร์นางรม 160 + ซื้อมนต์ล่าสุด + ล็อตจำลอง; ตรวจ: การ์ดมี 3 สินค้า, ป้าย "ไม่กระทบต้นทุน", ช่อง ซื้อ+ทำเอง รวม=ออเดอร์ (แก้ช่องหนึ่งอีกช่องตาม), ข้อความผลลัพธ์ "ทำเองประหยัด +฿…" ตรงสูตร, เบิกเกิน → ข้อความแดง "ต้องเบิกรอบใหม่", ไม่มีล็อต → "ยังไม่มีล็อต" และไม่มีตัวเลขบาท, note `<img src=x onerror=…>` ไม่ถูกรันและแสดงเป็นข้อความ, สวิตช์เชอรี่ 140↔150 เปลี่ยนผลและเขียน `settings` ผ่าน `patchField` เท่านั้น, ลูกศร ◀ ▶ เปลี่ยนวัน (ออเดอร์/ราคาเปลี่ยนตามวัน)
- [ ] **Step 2: รันให้แดง**
- [ ] **Step 3: เขียนการ์ด** — แถวต่อสินค้า (หัว, ช่องแบ่ง, ราคา, บรรทัดล็อต, ผลลัพธ์, ปุ่ม "บันทึกใช้วันนี้"), แผงสร้างล็อต/เบิกรอบใหม่, รายการรอบเบิก + ✕ ยืนยัน, ตั้ง CSS ใช้ตัวแปรธีมเดิม (`--success-ink`/`--danger-ink`) เช็คทุกธีม; `renderDashboard` เรียก `renderCompareCard_()` ต่อจาก `renderTodayCommand_()`
- [ ] **Step 4: รัน spec ให้ผ่าน**

### Task 4: ดูข้ามเดือน + รายปี
**Files:** Modify `index.html` · Test spec กลุ่ม "สรุป"
**Interfaces — Consumes:** `cmpMonthTotals_`, `cmpYearTotals_`, `cmpState_.view`

- [ ] **Step 1: เขียน spec ให้แดง** — seed `uses` หลายเดือน: เดือนนี้รวมถูก + ป้าย "นับ N วัน"; ◀ ไปเดือนก่อนเห็นตัวเลขเดือนนั้น; เดือนไม่มีบันทึกแสดง "—" ไม่ใช่ ฿0; รายปีมี 12 เดือน × สินค้า + แท่งกราฟ; ติดลบแสดงสีเตือน; แก้ราคาซื้อวันนี้แล้วไม่ทำให้ประวัติวันก่อนเปลี่ยน
- [ ] **Step 2: รันให้แดง**
- [ ] **Step 3: เขียนมุมมองเดือน/ปี** (ปุ่มสลับ วัน | เดือน | ปี ในการ์ด)
- [ ] **Step 4: รัน spec ให้ผ่าน**

### Task 5: เก็บงาน ตรวจ ปล่อย
**Files:** Modify `index.html` (`APP_BUILD`), `.claude/status/claude-peaceful-curie-vw2h3a.md`

- [ ] **Step 1:** `git fetch origin main && git merge origin/main --no-edit`; เพิ่ม `APP_BUILD`; `node tests/check-syntax.js`; `node tools/check-skills.js`
- [ ] **Step 2:** รันทั้งชุด `cd tests && NODE_PATH=/opt/node22/lib/node_modules node run-all.js` ต้องผ่านทั้งหมด; รัน `mobile-overflow-sweep.js` (ต้อง `NO OVERFLOW`) และแคป 420px ทุกธีมด้วย `theme-screenshots.js` แล้วดูภาพจริง
- [ ] **Step 3:** ตรวจ diff ด้วยตัวแทนตรวจเงินและความปลอดภัย (money-guard + security-guard) — ไม่ผ่าน = ไม่ merge
- [ ] **Step 4:** เขียนไฟล์สถานะกิ่ง → commit → push → เปิด PR แบบร่าง → CI เขียว → ปล่อยเป็น "พร้อม" → squash merge (เจ้าของอนุญาตไว้แล้ว)
