# claude-charming-feynman-ixmhdu
อัปเดต: 2026-12-02 · งานสกิล (ไม่แตะ index.html) · APP_BUILD ไม่เปลี่ยน
## ทำเสร็จ
- ตรวจสกิลซ้ำ/ไม่ใช้: สกิลในรีโป 17 ตัวทุกตัวมี agent โหลด ไม่มีตัวซ้ำกันเอง
- อัปเดตเลขบรรทัดใน `karmto-codebase-map` (66 จุด) + วันที่หัวไฟล์ → `node tools/check-skills.js` ERROR 0 / WARN 0 (เดิม WARN 68)
## ค้าง Claude
- ยังไม่ได้ลบสกิลซ้ำในบัญชี Claude (ลบจากเซสชันนี้ไม่ได้ ต้องให้ AY ทำในแอป)
## ค้าง AY
- ตอบว่าใช้สกิลชุดบัญชี (anthropic-skills:karmto-*) ในแชตนอกโปรเจกต์ไหม ก่อนลบ/ซิงค์ทับ 7 ตัวที่ซ้ำ: ay-way, iron-rules, lot-costing, money-review, order-ocr, reconcile, ui-style (money-review/order-ocr/ui-style ในบัญชีเก่ากว่า)
- ตัดสินใจ `karmto-system-rules` (บัญชี) ที่ยังบอกว่าเป็นระบบ Google Sheets (ล้าสมัย), `karmto-stock-form-sync` ซ้ำหัวข้อกับ `karmto-stock-form`, `taweechok-seafood-*` ยังใช้อยู่ไหม
- ปิดปลั๊กอินที่ไม่ใช้ในหน้า Settings ของแอป Claude
