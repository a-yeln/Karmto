# claude/project-thread-kb7n8c (+ claude/view-mode-1797895563) — การ์ดพอดีสายตา + สลับหน้าจอ มือถือ/คอม

- วันที่: 2026-12-22 • APP_BUILD `2026-12-22.1` • PR #230 squash merged (ก่อนหน้า #227 merged)
- ทำเสร็จ: การ์ด "📐 หน้าจอเครื่องนี้" ในตั้งค่า + ⚡ "สลับหน้าจอ" — อัตโนมัติ/📱 มือถือ (430)/💻 คอม (1280)
  เก็บใน localStorage `karmto_view` (เครื่องนี้เท่านั้น ไม่เขียน storage). มือถือ/แท็บเล็ต = เปลี่ยน meta viewport;
  คอม/หน้าจำลองในกรอบ = เปิดแอปซ้อนในกรอบขนาดนั้น (iframe name=kmViewFrame, หน้าจำลองใช้ srcdoc)
- เทส: spec ใหม่ view-mode-switch ผ่าน; check-syntax ผ่าน
- ค้าง Claude: ข้อ 12 ของเหลือต้องเก็บ (หน้าตัวเลือกใหม่)
- ค้าง AY: ลองบน Xiaomi Pad 8 + Asus จริง • ตั้ง KARMTO_KEY
