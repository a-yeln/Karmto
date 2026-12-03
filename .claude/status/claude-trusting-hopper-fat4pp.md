# claude/trusting-hopper-fat4pp
อัปเดต: 2026-12-03 · PR #178 (draft) · APP_BUILD = '2026-12-03.5'
## ทำเสร็จ
- ตัวเทียบ "ทำเอง vs ซื้อ" ทางเลือก A: แยก `uses` ออกจาก `compareLots` ไปคีย์รายเดือน `compareUses:YYYY-MM` (id `cu-<วัน>-<ล็อต>`)
- โหลดเฉพาะเดือนที่จำเป็น (รอบเบิกแรก → เดือนของวันที่ดู + เดือน/ปีที่เปิดในแท็บสรุป) ด้วย bulkGet ครั้งเดียว; FIFO ข้ามเดือนได้
- เพิ่ม `compareUses:` ใน `BACKUP_PREFIXES` และ `backend/BackupTrigger.gs`; แก้ spec `make-vs-buy-compare` + กลุ่ม 6 (ข้ามเดือน/โหลดตามต้องการ/ลบรอบเบิก-ล็อต/ปิดเดือน/ออฟไลน์)
## ค้าง Claude
- ปิดรอบ: squash merge (money-guard + security-guard ผ่านแล้ว; แก้ข้อสังเกตต่ำ 2 ข้อใน .5)
## ค้าง AY
- วางโค้ด `backend/BackupTrigger.gs` ฉบับใหม่ใน Apps Script (เพิ่ม prefix `compareUses:`) ไม่งั้นข้อมูลนี้ไม่เข้าไฟล์สำรองรายวัน (สำรองจากปุ่มในแอปครอบแล้ว)
- ถ้าเคยกด "💾 บันทึกใช้" ไว้ก่อน build นี้ รายการเก่าที่ฝังใน `compareLots` จะไม่ถูกนับ — แจ้งถ้ามี
