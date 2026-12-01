#!/usr/bin/env node
// สร้าง "แบบร่าง" ให้ AY เม้นแก้หน้าตาบน claude.ai จาก index.html ปัจจุบัน — ข้อมูลตัวอย่างปลอมทั้งหมด ไม่เชื่อมระบบจริง
//   node tools/build-preview.js <out.html>      แล้วส่งไฟล์นั้นเข้า Artifact (ตั้งชื่อ title เดิม "Karmto — ระบบสั่งของรายวัน")
// ทำ 4 อย่างกับ index.html (ไฟล์จริงไม่ถูกแก้):
//   1) แทนที่บล็อกเชื่อม Apps Script หัวไฟล์ด้วย storage ในหน่วยความจำ + ข้อมูลตัวอย่าง (tools/preview/demo-storage.js)
//   2) เพิ่ม CSS เมนูข้างเลื่อนได้บนมือถือ (tools/preview/menu-scroll.css)
//   3) แบนเนอร์ 🧪 มุมซ้ายล่าง (tools/preview/banner.html)
//   4) ปุ่ม "แจ้งแก้"/หมุดคอมเมนต์ (tools/preview/pin-tool.html) ต่อท้ายก่อนปิด </body>
// ทุกขั้นเช็คจุดยึดด้วย assert — ถ้าโค้ดหัวไฟล์เปลี่ยนจนหาจุดไม่เจอจะหยุดพร้อมบอกว่าจุดไหน (ห้ามเดา)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = process.argv[2];
if (!out) { console.error('ใช้: node tools/build-preview.js <out.html>'); process.exit(2); }
const rd = f => fs.readFileSync(path.join(__dirname, 'preview', f), 'utf8');
let s = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
function must(cond, msg) { if (!cond) { console.error('หาจุดยึดไม่เจอ: ' + msg); process.exit(1); } }

// 1) storage: จาก "// ====…\n  // KARMTO — การเชื่อมต่อ Google Sheets" ถึง "return data.values || {};\n  };\n" (บล็อก bulkGet ตัวสุดท้าย)
const a = s.indexOf('  // ==================================================================\n  // KARMTO — การเชื่อมต่อ Google Sheets');
must(a > 0, 'หัวบล็อกเชื่อม Google Sheets');
const endMark = "    return data.values || {};\n  };\n";
const b0 = s.indexOf(endMark, a);
must(b0 > 0, 'ท้ายบล็อก bulkGetStorageImpl');
const b = b0 + endMark.length;
let demo = rd('demo-storage.js');
if (!demo.endsWith('\n')) demo += '\n';
s = s.slice(0, a) + demo + s.slice(b);
must(s.includes("window.dispatchEvent(new Event('firebaseReady'))"), 'firebaseReady หลังแทนบล็อก');

// 2) CSS เมนูเลื่อน: ก่อน </style> ตัวแรก
const st = s.indexOf('</style>\n</head>');
must(st > 0, '</style></head>');
s = s.slice(0, st) + '\n' + rd('menu-scroll.css').replace(/\n$/, '') + '\n' + s.slice(st);

// 3) แบนเนอร์: หลังแท็ก <body>
const bd = s.indexOf('<body>');
must(bd > 0, '<body>');
s = s.slice(0, bd + 6) + '\n' + rd('banner.html').replace(/\n$/, '') + s.slice(bd + 6);

// 4) หมุด/แจ้งแก้: ก่อน </body> ตัวสุดท้าย
const eb = s.lastIndexOf('</body>');
must(eb > 0, '</body>');
s = s.slice(0, eb) + rd('pin-tool.html').replace(/\n$/, '') + '\n' + s.slice(eb);

// กันพลาด: ต้องไม่มี URL Apps Script จริงหลุดเข้าแบบร่าง
must(!/script\.google\.com|googleusercontent\.com|AKfy[A-Za-z0-9_-]{20,}|SHEET_API_URL/.test(s), '(ผิดคาด) ยังมี URL/คีย์ Apps Script จริงในแบบร่าง');
// หมายเหตุ: ห้ามเอาไฟล์แบบร่างไปวางบน GitHub Pages ของ repo นี้ — ชิ้นส่วนข้อมูลปลอมเขียน localStorage 'karmto.apiKey' ทับรหัสจริงของเครื่อง (ใช้ได้เฉพาะใน artifact ของ claude.ai ที่คนละ origin)
fs.writeFileSync(out, s);
console.log('สร้างแล้ว', out, (s.length / 1024 / 1024).toFixed(2) + ' MB');
