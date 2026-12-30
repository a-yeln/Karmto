# claude/project-thread-4a2wdz
อัปเดต: 2026-12-22 · PR #234 (เปิดอยู่ รอ AY ดูภาพก่อน merge) · APP_BUILD = '2026-12-22.5'
## ทำเสร็จ
- ไอคอนการ์ตูน รอบ 1 (AY เลือก "การ์ตูน + เส้นส้ม" 22/12): ตัดจากรูปชุดไอคอนที่ AY ส่งมา 43 ตัว (webp 72px ฝังใน `#kiStyle`)
- ตัวแทนอิโมจิตอนแสดงผล (สคริปต์ท้ายไฟล์, `kiDecorate_`, MutationObserver): สินค้า 7 ตัวทุกจุด; อิโมจิเมนู/หัวการ์ด เฉพาะใน `.tab/.dwn-ic/.mnav-ic/.psec-bar/h1-h4/[data-card-head]/...`
- ไม่แตะ: `<pre>` (ข้อความคัดลอก/LINE), `.orderticket` (PeriPage), select/option, textarea, svg — ไม่เขียนข้อมูล
- spec ใหม่ `tests/specs/cartoon-icons.spec.js`
## ค้าง Claude
- รอบ 2: ปุ่ม/ช่องกรอกใช้ไอคอนเส้นส้ม (SVG) — ตัวที่ยังเป็นอิโมจิ: ✏️ 🗑️ 📅 ⏳ 💡 ฯลฯ
- โลโก้/ตัวการ์ตูนประจำร้าน (KARMTO) ยังไม่ได้ใส่หน้าเปิดแอป
## ค้าง AY
- ดูไอคอนบนเครื่องจริง (iPhone/แท็บเล็ต)
- เทสหลัง merge main (ec8cb09): 127 ไฟล์ผ่าน (63 ในรอบเต็ม + 64 รันซ้ำเพราะเซิร์ฟเวอร์เทสดับกลางทาง); money-guard ผ่าน, security-guard ผ่าน
