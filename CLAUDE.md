# Karmto (ก้ามโต) — คู่มือสำหรับ Claude

เว็บแอปสั่งอาหารทะเลรายวัน ออกบิลสาขา ต้นทุนซื้อ สต๊อก/ล็อต เคลม และค่า Brand fee ของทวีโชคหมูกะทะ
ไฟล์แอปมีไฟล์เดียวคือ `index.html` deploy จาก `main` ขึ้น GitHub Pages (https://a-yeln.github.io/Karmto/)
ข้อมูลจริงเก็บใน Google Apps Script (Sheets) — โค้ดฝั่งนั้นที่อยู่ใน repo มีแค่ `backend/*.gs` บางไฟล์ (Code.gs หลักไม่อยู่ใน repo)

## กฎเหล็ก (ห้ามฝ่าฝืนไม่ว่ากรณีใด)
- **อย่ามากระทบต้นทุนจริง อย่ามามั่ว** — ตัวเลขต้นทุน/บิล/สต๊อกต้องตรงของจริงเสมอ
- **ห้ามเอาจำนวนเบิกเข้ามาในรายการต้นทุนเองเด็ดขาดถ้าเจ้าของไม่ยืนยัน** — รอบเบิกล็อตใหม่ต้องเริ่มที่ `costedQty: 0`
  แล้วให้ผู้ใช้กด "✅ ตัด" เองในการ์ดตัดต้นทุนสต็อกล็อต ระบบห้ามตัดต้นทุนอัตโนมัติ
- เขียนข้อมูลแบบ patch ทีละรายการเท่านั้น (`writeDayArrayOp_`, `writeRootArrayOp_`, `writeDayFieldPath_`, `storage.patchOps`)
  ห้ามโหลดทั้งก้อนแล้ว `set` ทับ — หลายเครื่องใช้พร้อมกัน (iPhone / Android / แท็บเล็ต / คอม)
- ของที่แตะเงิน (ลบรายการจ่ายแล้ว, แก้บิลที่จ่ายแล้ว, แก้รอบเบิกที่ตัดต้นทุน/เคลมแล้ว) ห้ามแก้เงียบๆ — ให้บล็อกแล้วบอกให้ไปแก้ที่หน้าปกติ
  หรือถามยืนยันพร้อมโชว์ค่าเก่า/ใหม่

## วิธีทำงานกับเจ้าของ
- ตอบเป็นภาษาไทย สั้น ตรง บอกผลจริง (ผ่าน/ไม่ผ่าน/ยังไม่ได้ลองกับข้อมูลจริง)
- **เสนอและเพิ่มสิ่งที่ควรมีได้เลยไม่ต้องรอสั่ง** อันไหนไม่โอเคเจ้าของจะบอกเอง — แต่ถ้าเสี่ยงกับเงิน/ข้อมูลจริง ให้ถามก่อน
- **แนะนำทางที่ดีกว่าเสมอโดยไม่ต้องรอถาม** — รวมถึง **บอกให้ขึ้นเซสชันใหม่** เมื่อแชทยาวจนเริ่มถูกย่อความ (compact)
  หรือเปลี่ยนหัวข้องานใหญ่ พร้อมสรุปข้อความเปิดเซสชันใหม่ให้
- ถ้าคำสั่งกำกวม (เช่น "จัดไป" / "ทำ" ที่อาจหมายถึงหลายเรื่อง) ให้ทวนสั้นๆ ว่าจะทำอะไรก่อนลงมือ
- งานแต่ละรอบ: ทำ → เทส → commit → PR → squash merge เอง (เจ้าของอนุญาตไว้แล้ว) บน branch ที่เซสชันกำหนด

## ก่อน commit ทุกครั้ง
1. `git fetch origin main && git merge origin/main --no-edit`
2. เพิ่ม `APP_BUILD` ใน `index.html` (รูปแบบ `'YYYY-MM-DD.N'`) — มือถือใช้ค่านี้เช็คว่ามีเวอร์ชันใหม่แล้วรีโหลดเอง
3. เช็ค syntax ของ inline scripts: `node tests/check-syntax.js`
4. รันเทสครบทุก spec ให้ผ่าน
5. ห้ามใส่ชื่อ/ID โมเดลใน commit หรือ PR
6. **เขียนสถานะร่างของเซสชันตัวเองทุกครั้งก่อน commit** ที่ `.claude/status/<ชื่อกิ่ง>.md` (วันที่, commit/PR ล่าสุด, `APP_BUILD`, สิ่งที่ทำเสร็จ, งานค้าง Claude/AY) — เจ้าของสั่ง
   **และอัปเดตอีกรอบหลังเปิด PR ก่อนกด merge** (เลข PR + "merged" + ผลเทส/guard จริง แล้ว push เข้า PR เดียวกัน) → หลัง merge เช็คว่าไฟล์ใน main ตรงของจริง
   ถ้าไม่ตรง (merge ไม่ผ่าน/ผลเปลี่ยน) เปิด PR สถานะแก้ทันที — ห้ามปล่อยไฟล์สถานะค้าง "กำลังเปิด PR" (เคยพลาดที่ #187 ต้องตามแก้ #188)
   **ห้ามแก้บรรทัดหัวของ `STATUS.md` ในงานปกติ** (หลายเซสชันทำพร้อมกัน แล้วชนกันที่บรรทัดนั้น) — ให้เซสชันที่ AY สั่งรวมสถานะ หรือตอนจบงานใหญ่ เป็นคนรวมไฟล์ใน `.claude/status/` เข้า `STATUS.md` แล้วลบไฟล์ของกิ่งที่ merge แล้ว (รายละเอียด: `.claude/status/README.md`)

## ทีม Agent (`.claude/agents/karmto-*.md`) + สกิล (`.claude/skills/karmto-*`)
18 ตัว (ผังฝ่าย/เจ้าของสกิล/สกิลของแต่ละตัวอยู่ใน `.claude/agents/ORG.md`): `ay-proxy` (ตัวแทน AY, โหมดเงา) • `manager` (วางแผน/แจกงาน/ตัดสิน/สรุป) • `designer` • `plan-reviewer` (รีเช็คก่อนเขียนจริง) •
`builder` • `gs-backend` • `bug-hunter` • `test-writer` • `ui-checker` • `money-guard` • `security-guard` (ความปลอดภัยสูงสุด) • `release` •
`accountant` (บัญชี/กระทบยอด/P&L/cashflow/หนี้, อ่านอย่างเดียว) • `data-auditor` (กรอกครบ + ตัดต้นทุนล็อตย้อนหลัง, อ่านอย่างเดียว) •
`perf-guard` (ความเร็ว/จำนวนคำขอ/ขนาดคีย์, อ่านอย่างเดียว)
+ หัวหน้าฝ่าย 3 ตัว: `head-build` (designer, builder, gs-backend) • `head-quality` (plan-reviewer, test-writer, bug-hunter, ui-checker, perf-guard, release) •
`head-money` (money-guard, accountant, data-auditor) — `security-guard` เป็นหัวหน้าฝ่ายความปลอดภัยเอง
— หัวหน้าฝ่ายเขียนใบสั่งงาน/รีวิวงานลูกทีม/เสนอ diff แก้สกิล (อ่านอย่างเดียว) **กลับคำ "ไม่ผ่าน" ของ money-guard/security-guard ไม่ได้**
— ตัวรองที่ยังไม่สร้างอยู่ใน `.claude/agents/RESERVE.md`
- ด่านกันพลาด: เริ่มรอบงานให้คัดลอก `.claude/gates/TEMPLATE.md` เป็น `.claude/gates/current.md` (ไม่ขึ้น git) manager เทียบทีละแถวตอนจบรอบ แถวว่าง = ส่งกลับ
  และรัน `node tools/check-skills.js` ตรวจสกิลเพี้ยน (ERROR ต้องแก้ก่อนเริ่มงานใหม่)
- สกิล 17 ตัว (agent โหลดอัตโนมัติผ่าน frontmatter `skills:`): `karmto-iron-rules` • `karmto-ay-way` • `karmto-codebase-map` • `karmto-testing` •
  `karmto-ui-style` • `karmto-money-review` • `karmto-security-audit` • `karmto-reconcile` • `karmto-lot-costing` • `karmto-apps-script` • `karmto-release-checklist` •
  `karmto-order-ocr` (อ่านรูปออเดอร์) • `karmto-fix-workflow` (ลำดับงานแก้บั๊ก/เพิ่มฟีเจอร์) • `karmto-domain-glossary` (ศัพท์สาขา/แยกส่ง/ค้างโอน/ล็อต) •
  `karmto-messages` (ข้อความส่ง LINE/ทวงโอน) • `karmto-stock-form` (ฟอร์มจดสต๊อก + ซิงค์) •
  `karmto-storage-data-model` (โครง storage/คีย์/แพทเทิร์นกันข้อมูลเก่า) — แบบแผนหน้าจอ (PeriPage/เมนู/ปุ่มเรียง/ข้อความไทย) อยู่ใน `karmto-ui-style`
  — สคริปต์ตรวจล้นจอทุกธีม/แคปจอ/วัด OCR อยู่ใน `.claude/skills/karmto-testing/scripts/`
  — เมื่อโค้ดเปลี่ยนมาก (เช่น บรรทัดใน codebase-map เลื่อน) หรือ AY ติ๊ก ❌ ให้อัปเดตสกิลที่เกี่ยวข้อง นี่คือวิธี "เทรน" ทีม
- ลำดับงานมาตรฐาน: manager → designer → ay-proxy → builder (แผนแก้) → plan-reviewer → builder (ลงมือ, +gs-backend) → test-writer →
  bug-hunter (ถ้าเทสแดง) → ui-checker → money-guard → security-guard → release → manager สรุป → Claude หลัก commit/PR/squash merge
- **money-guard หรือ security-guard ไม่ผ่าน = ห้าม merge**; subagent เรียก subagent ต่อไม่ได้ — Claude หลักเป็นคนแจกงานตามใบสั่งงานของ manager
- ตัวแทน AY อ่าน `.claude/ay-proxy/profile.md` และบันทึกความเห็นใน `.claude/ay-proxy/decisions.md` ให้ AY ติ๊ก ✅/❌ — ยังไม่มีสิทธิ์ตัดสินจริง
- **รางเร็ว** (งานไม่แตะเงิน/ข้อมูล เช่น หน้าตา ข้อความ ป้ายแจ้ง): builder → test-writer → money-guard + security-guard (รันคู่กัน) → release
  **รางเต็ม** (แตะเงิน ต้นทุน บิล สต๊อก ล็อต หรือโครงข้อมูล): เดินครบตามลำดับมาตรฐานข้างบน + perf-guard เมื่อแก้การโหลดข้อมูล
- test-writer + money-guard + security-guard + release ต้องมีเสมอเมื่อแตะ index.html หรือ backend
- ตัวช่วยอัตโนมัติ: `.github/workflows/tests.yml` รันเทสทุก PR; `.claude/hooks/pre-commit-check.sh` บล็อก commit ถ้า syntax พังหรือลืมเพิ่ม `APP_BUILD`

## เทส
- Playwright specs ใน `tests/specs/*.spec.js` ใช้ `tests/helpers.js` (mock `window.storage` ในหน่วยความจำ: `window.__store`, `window.__writes`)
  และ `tests/sandbox.js` (บล็อก backend จริงเสมอ — ห้ามให้เทสแตะข้อมูลจริง)
- รันทั้งชุด: `cd tests && NODE_PATH=/opt/node22/lib/node_modules node run-all.js` (เปิดเซิร์ฟเวอร์ให้เอง)
- รันทีละไฟล์: เปิด `cd /home/user/Karmto && python3 -m http.server 8765 &` ก่อน แล้ว
  `cd tests && NODE_PATH=/opt/node22/lib/node_modules PW_CHROMIUM_PATH=/opt/pw-browsers/chromium node specs/X.spec.js`
  (เซิร์ฟเวอร์มักโดนปิดเมื่อเครื่องว่าง — ถ้าเจอ ERR_CONNECTION_REFUSED ให้เปิดใหม่)
- เทสที่อิง "วันนี้" ต้องตรึงนาฬิกา: `await page.clock.setFixedTime(new Date('YYYY-MM-DDT10:00:00+07:00'))`
- ฟีเจอร์ใหม่ต้องมี spec ใหม่เสมอ และเช็คหน้าตาด้วย screenshot บนจอมือถือ (420px) อย่างน้อย 1 ธีม

## โครงสร้างสำคัญใน index.html
- `window.storage` (get/set/list/delete/patchField/patchOps) → Apps Script; ถูกห่อด้วย `wrapStorageForDayRevs_` ซึ่งทำ:
  ป้าย `dayRevs` ต่อวัน (ซิงค์ข้ามเครื่อง), เตือนขนาดคีย์ใกล้ 50,000 ตัวอักษร, ล็อกปิดเดือน (`closedMonths`),
  คิวบันทึกออฟไลน์ (`karmto_offline_queue`), แคชรายชื่อคีย์ 60 วินาที
- ข้อมูลรายวัน `day:YYYY-MM-DD` (orders, purchases, expenses, leftoverOut/leftoverSince, billingPaid, billExtra ...)
- คีย์รวม: `rawLots` (ล็อต + draws: qtyUsed/sellableQty/costedQty/claimedQty), `lotProductBills`, `lotTransportBills`,
  `wasteRecords` (reason 'waste'|'claim', lotClaimAllocations), `settings`, `actlog:YYYY-MM-DD`, `rchkm:*`/`rchk:*`, `productImage:*`, `lineInbox:YYYY-MM-DD` (สลิป), `lineOrders:YYYY-MM-DD` (ร่างออเดอร์ ไม่สำรอง), `slipPayers`
- **ล็อตแยกช่องตามเดือน** (`makeLotStore_`, อยู่ใต้ตัวห่อ storage): โค้ดทั้งแอปยังใช้คีย์ `rawLots` คีย์เดียว (เสมือน = รวมทุกช่อง) ของจริงคือ `rawLots` (ก้อนเดิม ไม่ย้าย ไม่ลบ) + `rawLots:YYYY-MM` ตามเดือนที่ซื้อ
  + `rawLotMonths` (รายชื่อช่อง) + `rawLotsTxn` (กันเขียนข้ามเดือนค้างครึ่งทาง) — ห้ามอ่าน/เขียน `rawLots:*` ตรงๆ ในหน้าแอป; ช่องไหนอ่านหาย = throw ห้ามคืนล็อตไม่ครบ; ในเทสใช้ `window.__allLots()`
- สินค้า `PRODUCTS` p1–p7 มี `shop` (monk=มนต์, mahkard=ม๊ะก๊าด, phat=พัฒน์); หอยนางรม (p7) ซื้อเป็น กก. ขายเป็นกระปุก
- ธีม: `data-theme` (mermaid/sea/neon, ไม่มี = macaron), `data-tmode` (full/color), `data-bill` — เช็คทุกธีมเมื่อแก้ UI
- ถ้าเพิ่มคีย์ใหม่ที่ต้องสำรอง ให้เพิ่มใน `BACKUP_EXTRA_ROOT_KEYS` / `BACKUP_PREFIXES` และ `backend/BackupTrigger.gs`

## ทำไปแล้ว (ไม่ต้องทำซ้ำ)
ธีม Mermaid/Sea/Neon • หน้า Notifications • ฟอร์มจดสต๊อก + ซิงค์ทีละวัน/ปิดงวด • ล็อกปิดเดือน • คิวบันทึกออฟไลน์ •
รหัสเข้าใช้ระบบ (`backend/AuthGuard.gs`) • คาดการณ์ยอดสั่ง 🔮 • กำไรแยกสินค้า/สาขาใน P&L • เตือนราคาซื้อพุ่ง •
ชื่อเครื่องในรายการกิจกรรม • ปุ่ม 📋 ดึงยอดออเดอร์ + รันสินค้าถัดไปในการ์ดซื้อ • อ่านรูปออเดอร์ (OCR ไทยล้วน + ขยายภาพ) •
🧭 ศูนย์บัญชาการ "วันนี้" บนแดชบอร์ด • เตือนกำไรหดตอนกรอกซื้อ •
เช็คลิสต์ขั้น 2 = "สั่งของ" (ติ๊กเมื่อคัดลอกข้อความสั่งม๊ะก๊าด) • ป้าย "✓ บันทึกแล้ว" เด้งตรงปุ่มเมื่อเขียนสำเร็จ (`karmto-saved`) •
หัวจอแน่น + ปุ่มหัวจออยู่บรรทัดเดียว • เทสอัตโนมัติบน GitHub Actions •
แถบล่างมือถือ 4 ช่อง + ⚡ (`#mNav`, ธีม Sea/Mermaid/Neon ซ่อนเมนูของตัวเองบนมือถือ) • ⚡ ค้นหา/สั่งงาน (`cmdKItems_`, Ctrl+K) •
ตารางสาขาแตะครั้งเดียวในหน้าออเดอร์ (`renderBranchGrid_`, `openBranchForm_`) •
แถบอายุค้างรับ 0–3/4–7/เกิน 7 วัน บนศูนย์บัญชาการ (`buildReceivableAging_`) • กราฟขั้นบันไดกำไรใน P&L (`buildProfitWaterfall_`) •
ถังล็อต + ปุ่มกดค้าง 1 วินาทีในการ์ดตัดต้นทุนสต็อกล็อต (`lotTankStats_`, `wireLotHold_` — `confirmLotSettle_` ไม่เปลี่ยน) •
การ์ดจับคู่ยอดโอนกับบิลแบบพิมพ์ยอดเองในแท็บบิล (`computeSlipMatches_`, `confirmSlipMatch_` — ยอดไม่ตรงเป๊ะติ๊กจ่ายจากการ์ดนี้ไม่ได้) •
สีตัวอักษร `--success-ink`/`--danger-ink` (ใช้กับตัวหนังสือบนธีมสว่าง; `--success`/`--danger` ใช้กับพื้น/เส้น) • แผงยืนยันจับคู่อยู่ใต้บิลที่เลือก •
บอท LINE เงียบ `backend/LineBot.gs` (คิว + OCR Drive → `lineInbox:YYYY-MM-DD`) + แถบชิป "สลิปจาก LINE" ในการ์ดจับคู่ (`loadSlipInbox_`, `pickSlipInbox_` แค่เติมยอด) •
ทางรับรูปจากภายนอก `?a=intake` ใน `backend/LineBot.gs` (`lineIntake_`; ใช้เมื่อบอทเราเข้ากลุ่มไม่ได้ — ผู้ส่ง = เซิร์ฟเวอร์บอทของลูกค้า `docs/line-relay-for-it.md` หรือคอม AY `tools/line-watcher/`) •
ร่างออเดอร์จาก LINE ในหน้าออเดอร์ (`lineOrders:YYYY-MM-DD`, `loadLineOrderDrafts_`, แตะ = เติมฟอร์มเท่านั้น) •
จำผู้โอน↔สาขา (`slipPayers`, `rememberSlipPayer_` จดหลัง AY กดยืนยันติ๊กจ่ายเท่านั้น; `slipPayerHints_` แค่ติดป้ายบนปุ่มบิล) •
ป้าย "ไม่มีสินค้า" (`day.noStock` = {all:{pid}, branch:{code:{pid}}}, ค่าสาขาชนะทั้งวัน): ออเดอร์ไม่เปลี่ยน แต่เงินทุกจุดไม่นับ —
`branchBillAmount(row, iso, d, code)` ต้องส่ง d+code เสมอ, `computeFeeTotals(orders, d)`; การ์ด 📦 ในแท็บบิล + ปุ่มในบิลสาขา (`toggleNoStock_` บล็อกบิลที่จ่ายแล้ว) •
ส่งขาดบางส่วน (`day.shortQty` = {code:{pid:n}}; `deliveredQty_`/`billRow_` = สั่ง−ขาด; ช่องในบิลที่เปิด → `setShortQty_`; ใบบิลมีบรรทัด "ส่งขาด" ฿0) • หมวดรายจ่าย "ค่าส่ง/ลาล่า" •
ค้างส่ง (บิลเต็ม) + ส่งชดเชย: คีย์รายเดือน `backorders:YYYY-MM` (เดือนของ fromIso, สำรองผ่าน BACKUP_PREFIXES); บิล/fee ไม่เปลี่ยน;
`shippedTotals_(d, iso)` = จำนวนออกจากร้านจริง (หัก noStock/shortQty/ค้างส่ง + บวกส่งชดเชย) ใช้กับสต๊อก/ของเหลือ/ล็อต/ซื้อ; `computeTotals` ใช้กับสั่งของ/ใบจัด/คาดการณ์เท่านั้น
ส่วนลดทั่วไป (ทุกสินค้า ทุกสาขา — ไม่จำกัดกุ้งตัดปาก/แยกส่งแล้ว; อยู่ในกลุ่มพับ "🏷️ ส่วนลด" ใต้บิลสาขา; `unitDiscountBarHtml_(code, typeOverride)`): (1) ส่วนลดต่อหน่วย ฿/หน่วย `day.unitDiscount[code][pid]` (`unitDiscountAmountFor_`/`unitDiscountTotal_`, `setUnitDiscount_`) (2) ราคาขายพิเศษต่อหน่วย `day.unitPrice[code][pid]` (`unitPriceOf_`/`sellPriceFor_(d, code, pid, iso)`, `setUnitPrice_`; วันนั้นวันเดียว ใช้แทนราคากลางของสาขานั้น ไม่แตะ `priceHistory`; เพดาน 2 เท่าราคาปกติ) (3) **ลดทั้งบิล** `day.billDiscount[code] = {type:'baht'|'pct', value}` (`billDiscountOf_` ตัวอ่านทนค่าเสีย, `billGrossAfterUnit_`, `billDiscountAmountFor_` = ฿: min(ค่า, ฐาน) / %: ปัด(ฐาน×%/100) ปัดบาทเต็ม ไม่เกินฐาน ไม่ติดลบ ฐาน = หลังส่วนลดต่อหน่วย ก่อน billExtra; `setBillDiscount_`; % ใช้กับลดทั้งบิลเท่านั้น; สลับ ฿↔% ล้างช่อง ไม่แปลค่าเดิมเป็นหน่วยใหม่). `branchBillAmount` (ส่ง d+code) = gross − ลดทั้งบิล ใช้ทุกจุด (ค้างโอน/สลิป/ข้อความ/P&L) — ห้ามคิดซ้ำที่ใบบิล; ยอดบิลทุกจุดต้องใช้ `sellPriceFor_` ไม่ใช่ `priceOnDate` ตรงๆ เมื่อรู้ d+code. ใบบิล `computeReceiptData`: แถวสินค้าบรรทัดเดียว (ราคาเดิมขีดฆ่า → ราคาหลังลด, ยอดหลังลดต่อหน่วย) + `discLines` ใต้ตารางเหนือผลรวมย่อย (ส่วนลดต่อหน่วยโชว์ `(-50)` สีจาง = แสดงอย่างเดียวไม่หักซ้ำ; ลดทั้งบิลหักจริง); ข้อความคัดลอกเรียงแบบเดียวกัน (helpers `receiptItemText_`/`receiptDiscText_`/`receiptDiscHtml_`). P&L แยกสินค้า: ส่วนลดทั้งบิลแบ่งตามสัดส่วนรายได้ (สินค้า+อื่นๆ) ปัดเศษให้สินค้าตัวสุดท้ายรับ; ส่วนที่ตก "อื่นๆ" ไม่เข้า prod. ไม่กระทบ Brand fee (ไม่เปลี่ยนเลย)/สต๊อก/ต้นทุน/จำนวนรายเดือน; บิลจ่ายแล้ว/เดือนปิดบล็อก; `renderNoStockCard_` ไม่นับส่วนลดเป็นยอดตัด • หมายเหตุเลือกกรอก = ช่อง "หมายเหตุบิล" เดิม (`billNote`) — แผงส่วนลดไม่มีช่องหมายเหตุเอง • **รายละเอียดสินค้า** `day.itemNote[code][pid]` (ข้อความสั้น ≤40 ตัว ขึ้นเป็นวงเล็บเล็ก `กุ้งตัดปาก (ไซส์รอง)` ต่อท้ายชื่อในแถวสินค้าหลักของใบบิล; `itemNoteOf_`/`cleanItemNote_`/`setItemNote_`, ช่อง `data-nsnote`; escapeHtml เสมอ; ไม่กระทบยอดเงิน) • **รายละเอียดส่วนลดทั้งบิล** `day.billDiscNote[code]` (≤40 ตัว, `billDiscNoteOf_`/`setBillDiscNote_`, ช่อง `data-bdnote`) ขึ้นต่อท้ายคำว่าส่วนลดในใบ/รูป/ข้อความ/บิลรวม เมื่อมีส่วนลดทั้งบิลเท่านั้น; แยกช่องจาก `billDiscount` ไม่กระทบยอด • ช่องกรอกใต้ใบบิลเป็น 3 กลุ่มพับได้ เปิดทีละกลุ่ม (`rcGroupsHtml_`: note หมายเหตุ / ship ของไม่ครบ `shipIssueHtml_` / disc ส่วนลด `unitDiscountBarHtml_`; ปุ่มกลุ่มโชว์สรุป `rcGroupSummary_`; เทสใช้ `openRcGroup`) • ใบบิลบนจอย่อพอดีกรอบเอง ไม่ต้องเลื่อนขวา (`fitReceipts_`, คลาส `rfit`; เฉพาะ `@media screen`; รูป/พิมพ์ขนาดเต็มเดิม — `snapOpts_` ถอด `rfit` ในสำเนา) • ข้อจำกัดที่รู้: ตัวประมาณกำไรตอนซื้อ/เตือนกำไรหด (`priceOnDate` ราคากลาง) ไม่สะท้อนราคาพิเศษ/ส่วนลด (ไม่ใช่ยอดบิล); `billDiscount[code]`/`itemNote[code]` ค้างได้ถ้าลบออเดอร์แล้วสร้างใหม่ใน code เดิม (เสี่ยงต่ำ — ยกเลิกได้ที่แผง) •
การ์ด 💸 รายจ่ายกิจการ + "+ เพิ่มรายจ่าย" ในฟอร์มจดสต๊อก (`sfExpCardHtml_`/`sfExpSave_`; บันทึกทันทีทีละรายการ ไม่ผ่านซิงค์; ตัวตรวจกลาง `buildExpenseEntry_` ใช้ร่วมกับ `addExpense`) •
🔥 เบิกก้อน (ย้อนหลัง) เหนือการ์ด 🧮 (`bulkDrawPlan_` อ่านอย่างเดียว → `saveBulkDraw_`; ข้อความ `2026-12-10 | ปู=3หิ้ว>16 | นางรม=6หลอด+8หลอด>237`, หลัง `>` = ทำได้, นางรมบังคับใส่; FIFO, `costedQty:0`, `source:'bulk-draw'`; เขียน `rawLots` คำขอเดียวใต้ `lotSettleLock`; บล็อกถ้า `rawLots` จะเกิน 49,000 ตัวอักษร) •
🧾 ลงบิลซื้อสดเป็นก้อน (ย้อนหลัง) เหนือการ์ด 📥 (`billImportPlan_` อ่านอย่างเดียว → `saveBillImport_`; ข้อความ `2026-12-02 | ผู้ขาย=มนต์ | กุ้งแช่=10@100>12 | หมึก=3@50 | นางรม=2@100+20>30 | รวม=1370` (เลขสมมติ) = จำนวน@ราคา+ค่าใช้จ่ายเพิ่ม>ทำได้, บังคับ `รวม=`; รหัสตายตัว `pubi-<วัน>-<สินค้า>` ส่งซ้ำไม่เบิ้ล; บิลผู้ขายที่จ่ายแล้ววันนั้น = บล็อก; ลง `day.purchases` รูปเดียวกับ `addPurchase` paid:false, 1 วัน = 1 patchOps; สินค้าที่วันนั้นมีซื้อสดแล้วไม่ว่าผู้ขายไหน = ข้าม (รายการ `fromLot` ไม่นับ); อ่านวันสดก่อนเขียนเสมอ อ่านไม่ได้ = ไม่ให้บันทึก; ไม่เติมของเหลือ/ไม่แตะล็อต) •
🔗 บิลรวมสาขา ปกติ+แยกส่ง (`pairBillCodes_`, `computePairReceiptData_`; แสดงผลอย่างเดียวบนออเดอร์ 2 รหัสเดิม ยอด = ผลบวกบิลเดิม 2 ใบ, Fee ไม่เปลี่ยน; ใบ/รูป/ข้อความโชว์แค่จำนวนรวม ห้ามมี "10 + 5" หรือรหัสแยกส่ง — AY สั่ง 29/12; `day.billMerge[รหัสหลัก]` = ติ๊ก "ส่งใบเดียว" มีผลแค่บันทึกรูปทุกใบ) + ตารางจำนวนสินค้ารายวัน/เดือน/ปีของสาขา (`branchQtyRows_`) •
ปฏิทินหัวจอแบบใหม่ (`renderCalPopup`, `renderCalFoot_`, `calPickIso_`): แตะ = เลือก, แตะซ้ำ/"เปิดวันนั้น" = ไป, ยืนยันครบที่แถบล่าง (ไม่มีปุ่มในช่องวัน), ✓ ใต้เลข = มีครบ 3 อย่าง, พื้นเขียว = AY ยืนยันเอง •
🚚 ชื่อรถ/คนส่งในวงเล็บหลังผู้รับค่าขนส่ง (`lotTransportBills[].payeeNote` + สำเนาในล็อต `transPayeeNote`; อ่านผ่าน `lotCarrierOf_(bill, lots)` เท่านั้น — บิลเก่าไม่มีช่องนี้ = อ่านข้อความหน้า "• ส่วนค่าขนส่ง" ในหมายเหตุล็อต แสดงอย่างเดียว ไม่เขียน; ค่าว่าง `''` = ตั้งใจไม่ใส่ ห้ามหยิบหมายเหตุมาแทน); ชิปชื่อที่เคยใช้ `renderLotCarrierChips_`; นำเข้าเป็นก้อนใช้ `ชื่อรถ=`; `note` ของบิลขนส่ง = หมายเหตุทั่วไป (💬) คนละช่อง •
📦 การ์ดเพิ่มล็อตใหม่แบบรถขนของ (AY เลือก 31/12): แตะรูปสินค้า = เพิ่มแถว (`addLotTile_`, กรอกแล้วแตะซ้ำ = แถวใหม่ ซื้อ 2 ราคา), แป้นตัวเลขในการ์ด (`lotPadKey_`, ช่อง `data-lotpad` ใช้ `inputmode=none`), ภาพบนรถ `renderLotScene_` (แสดงอย่างเดียว), สรุป 3 บรรทัด; ราคาที่ระบบเติมเอง = `row.auto` เปลี่ยนผู้ขายแล้วหาใหม่; แถวกรอกไม่ครบ = บล็อก;
➕ สินค้าอื่น (นอก 7 ตัว; ปุ่มโชว์แค่ 🦀🐚🦪➕ ตัวอื่นอยู่ใน ➕ `renderLotTiles_` — AY สั่ง; ชื่อร้าน `lotSellerNote` เติมชื่อล่าสุดของผู้ขายนั้นให้เอง `autofillLotSellerNote_`) = แถว `customName` → `saveLotOthers_` ลง `day.purchases` ของวันที่ซื้อ รูปเดียวกับ `addCustomPurchase` (นับต้นทุนวันซื้อ ไม่เป็นล็อต ไม่เข้าบิลล็อต, รหัสคงที่ต่อแถวกันเบิ้ล); ค่าขนส่งแบ่งเข้าเฉพาะล็อต, มีแต่สินค้าอื่น+ค่าขนส่ง = บล็อก;
บันทึกล็อตพลาดกลางทาง = จำ `billId` เดิม (`lotPendingBill_`, localStorage `karmto_lot_pending`) กดซ้ำเติมเฉพาะส่วนที่ขาด (`lotBillOnServer_`), ล็อตจริงไม่ตรงกับฟอร์ม = หยุดแล้วถาม; `saveLotBillCore_` ห้ามลบ "ทำความสะอาด" เอง •
🔢 ฟอร์มออเดอร์แผงตัวเลข 1C+ (AY เลือก 31/12): ช่องจริงยังเป็น `.prodinput` ในไทล์ `.op-t` (`inputmode=none`), แป้น `orderPadKey_` พิมพ์ลงตัวที่เหลืองอยู่ (`orderPadPid_`), ‹ › เลื่อนทีละสาขา; หมายเหตุ `orderNotes_` พักในฟอร์ม → `saveOrderNotes_` เขียนช่องเดิม `itemNote`/`billNote`/`billNoteShowOnBill` หลังออเดอร์สำเร็จ เฉพาะช่องที่เปลี่ยน (บิลจ่ายแล้ว/ออฟไลน์ = เตือนในการ์ด) • ไอคอน: การ์ตูน `.ki-*` (สินค้า/เมนู/หัวการ์ด แปลงจากอิโมจิเอง) + เส้นส้ม `<i class="li li-ชื่อ">` บนปุ่ม — งานใหม่ห้ามใช้อิโมจิดิบบนปุ่ม •
🚚 เปิดแยกส่งจากหน้าออเดอร์ (AY สั่ง 31/12): แตะ "แยกส่ง" ของสาขาที่ยังไม่มี T คู่ = `openSepPair_` อ่าน settings สด → เพิ่มแถว `<รหัส>T` แถวเดียวด้วย patchOps (`sepNewRow_`: separate+rare+ข้อมูลบิลจากสาขาหลัก) แล้วสลับฟอร์มให้; สร้างเฉพาะตอนแตะ, แถว T ที่มีแต่ไม่ติ๊กแยกส่ง = ไม่ติ๊กให้, แก้ค้างในหน้าตั้งค่าไม่หาย (`syncBranchSettingsCard_`) •
📋 ฟอร์มจดสต๊อกแบบแถบสัปดาห์ + ไทม์ไลน์ 5 ขั้น (AY เลือก 2A+2B 31/12; `sfWeekHtml_`, `SF_STEPS`, `sfRefreshSteps_` แสดงผลอย่างเดียว; `sfDraft.noWaste` = เช็คแล้วไม่มีของเสีย ไม่เข้าแผนซิงค์; รายละเอียดในสกิล karmto-stock-form)
🛒 หน้าซื้อแบบ 3A+3B (AY เลือก 31/12): `#purchHub` = หัวสรุป 3 ช่อง (`purchHubDraw_` ใช้ค่าจากตัววาดการ์ดเดิม โหลดไม่ครบ = ไม่โชว์เลข) + ทางลัด 8 ปุ่ม; การ์ดทุกใบมี `data-ph`, `purchHubSet_('all'|'buy'|'bill'|'exp'|'settle'|'addlot'|'lots'|'tools'|'sum'|'t-lot'|'t-bill'|'t-draw'|'t-retro')` แค่ซ่อน/โชว์ (`.ph-off`) ไม่เขียนข้อมูล; การ์ดย้อนหลัง 4 ใบซ่อนใน 'all' เปิดจากลิ้นชัก "ลงย้อนหลัง" (เทสต้องเรียก `purchHubSet_('t-...')` ก่อนกรอก); โค้ดที่พาไปการ์ดในหน้านี้ต้องเรียก `purchHubShowFor_(el)` ก่อนเลื่อน

🎁 สินค้าสมนาคุณในออเดอร์ (AY สั่ง 1/1/2027): เก็บในแถวออเดอร์ `row.free = {pid: จำนวน}` + สินค้าอื่นฟรี `row.custom[] {price:0, free:true}` + ข้อความในบิลแก้ได้ต่อออเดอร์ `row.freeLabel` (ว่าง = `FREE_WORD_` "สมนาคุณ"; `freeWord_(row)`, escape เสมอ); กล่อง `#orderFreeBox` ในเมนูเพิ่มเติม (`renderOrderFree_`, พักใน `orderFree_` เขียนพร้อม `saveRow`); ทุกสูตรเงิน/ส่วนลด/Brand fee อ่านแค่ `row[pid]` = ไม่กระทบ; `computeTotals`/`shippedTotals_`/ใบจัด/ข้อความผู้ขาย/ต้นทุนต่อหน่วยใน `computePLBreakdown_` นับรวม (`freeQtyOf_`, `freeSentQty_`; คาดการณ์ใช้ `computeTotals(o, true)` ไม่นับ); ไม่ตัดต้นทุนล็อตให้เอง; รายการ 0 บาทเดิมที่ไม่มี `free` ไม่แตะ

## ค้างฝั่งเจ้าของ
- ตั้ง `KARMTO_KEY` ใน Apps Script ตามขั้นตอนหัวไฟล์ `backend/AuthGuard.gs` (ยังไม่ตั้ง = ระบบใช้ได้เหมือนเดิม = **repo นี้สาธารณะ ใครมีลิงก์ `/exec` ก็อ่าน/เขียนข้อมูลได้** ด่วนที่สุด)
- งานความปลอดภัยฝั่งเจ้าของที่เหลือ (Google 2 ขั้นตอน/แชร์ Sheet-โฟลเดอร์สำรอง/กฎป้องกัน branch `main` บน GitHub/Secret scanning/ตรวจว่าสำรองรายวันรันอยู่) — เช็คลิสต์ใน `.claude/agents/karmto-security-guard.md`
- วางโค้ด `backend/BackupTrigger.gs` ฉบับใหม่ใน Apps Script เอง (เจ้าของสั่ง: **ห้ามลบไฟล์สำรองเด็ดขาด** — โค้ดใหม่ไม่ลบอะไร เตือนเมื่อ Drive ใช้เกิน 80%) • ถ้าเคยวางฉบับเก่า (ลบเกิน 30 วัน) ให้เช็คถังขยะ Drive ว่ามีไฟล์ `karmto-backup-*` ค้างกู้คืนได้ไหม
- **สำรองรายวันยังไม่มีล็อตเดือนใหม่จนกว่าจะวาง `backend/BackupTrigger.gs` ฉบับที่มี `'rawLots:'`** (และ `InputGuard.gs` ถ้าติดตั้งอยู่) — ระหว่างนี้ปุ่มส่งออกข้อมูลในแอปมีล็อตครบทุกเดือน
- ติดตั้งบอท LINE ตามขั้นตอนหัวไฟล์ `backend/LineBot.gs` (ต้องมี LINE OA + Messaging API channel; ยังไม่ติดตั้ง = แถบสลิปไม่โชว์)
- กลุ่ม LINE สาขา (55 คน) มีบอทของบริษัทลูกค้าอยู่แล้ว บอทเราเข้าไม่ได้ และ AY ต้องการอัตโนมัติในกลุ่มเดิม → รอ 2 อย่าง:
  (ก) AY ส่ง `docs/line-relay-for-it.md` ขอไอทีลูกค้าส่งสำเนารูปมา (ข) AY ลง LINE บนคอม Asus แล้วรัน `tools/line-watcher/check-line.bat` ส่งผลกลับ
  — ทางรับรูป/โปรแกรมเฝ้ายังไม่ได้ลองกับ LINE/Windows จริง

## แผนถัดไป (AY ยืนยันก่อนเริ่มแต่ละตัว)
1. ✅ เช็คลิสต์ "กรอกครบวันนี้" + วันย้อนหลังที่ขาด (บนศูนย์บัญชาการ 🧭)
2. 🧮 ผู้ช่วยตัดต้นทุนล็อตย้อนหลัง — แสดงรอบที่ยังไม่ตัด/ตัวเลขชวนสงสัย ให้ AY กด ✅ ตัด เอง
3. 💰 บัญชีในแอป: กระทบยอดโอน, P&L สัปดาห์/ปี, cashflow, หนี้
4. 🎬 อินโฟกราฟิกเคลื่อนไหว (สมจริง ไม่ใช่ตัวอักษรขยับ) อธิบายฟอร์มแทนข้อความยาว
5. 🤖 AI ที่ปรึกษาในแอป (ต้องมี LLM key ผ่าน Apps Script — ถาม AY เรื่อง key/ค่าใช้จ่าย)
6. 💬 บอท LINE ฝังในกลุ่มแบบเงียบ (Messaging API → `backend/LineBot.gs` web app แยก) — ไม่ตอบ/ไม่ส่งอะไรในกลุ่ม; ปกติกลุ่มส่งแต่รูป
   - รูปสลิป → อ่านยอด/วันที่/ผู้โอน (OCR) ลง `lineInbox:YYYY-MM-DD` ให้ AY จับคู่กระทบยอดกับบิลในแอปเอง — ไม่เช็ค QR, ไม่ใช้บริการตรวจสลิปเสียเงิน ✅ ทำแล้ว (รอติดตั้ง/ลองกับสลิปจริง)
   - รูปออเดอร์ → อ่านแล้วร่างไว้ในหน้าออเดอร์ (ใช้ตัวอ่านรูปออเดอร์เดิม) ให้ AY กดยืนยันเอง — ห้ามบันทึกเอง
   - รูปบิล → ข้าม ไม่เก็บ (AY ส่งบิลจากแอปเองอยู่แล้ว)
   - มีคนพิมพ์ข้อความในกลุ่ม → แจ้ง AY ทันทีทางแชทส่วนตัว + หน้า Notifications
   - ไม่ตัดยอดจ่าย/บันทึกเงินเอง; ถาม AY เรื่องงบ LINE OA (โควตา push) ก่อนเริ่ม
- ตัดออกแล้ว (AY ว่าไม่จำเป็น): จัดอันดับสาขา • เฝ้าราคาผู้ขาย • แนะนำจำนวนซื้อ
