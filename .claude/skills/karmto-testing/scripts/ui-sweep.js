// ตัวตรวจ "ทั้งแอป" ตามคำที่ AY บ่นซ้ำบ่อยที่สุด (ดู karmto-ui-style หัวข้อ "กฎทั้งระบบจากคำที่ AY พูดบ่อย"):
//   [ขาด]  ข้อความโดนตัด … / ล้นกรอบ / โดนกล่องแม่ตัดทิ้ง (ตัดบรรทัด/ข้อความหาย/ล้น/วรรณยุกต์หาย)
//   [จม]   ตัวหนังสือสีจมกับพื้น (คอนทราสต์ < 4.5:1 ตัวเล็ก, < 3:1 ตัวใหญ่) (จม/กลืน/ไม่เด่น)
// ใช้กับหน้าตัวอย่าง 11 หน้า (ข้อมูลปลอมครบ) — สร้างก่อน: node tools/build-preview.js /tmp/mk/base.html && node <build-modules.js> /tmp/mk/base.html /tmp/mk/
// แล้วเปิด: (cd /tmp/mk && python3 -m http.server 8799 &)  →  node ui-sweep.js [กว้าง,กว้าง] [ธีม,ธีม] [หน้า,หน้า]
// ตัวอย่าง: node ui-sweep.js 360,390,430,768 macaron,mermaid,sea,neon   (ค่าเริ่มต้น)  — ผลที่ต้องการ: CLEAN
const { chromium } = require(process.env.PW_PATH || 'playwright');
const widths = (process.argv[2] || '360,390,430,768').split(',').map(Number);
const themes = (process.argv[3] || 'macaron,mermaid,sea,neon').split(',');
const pages = (process.argv[4] || '01-dashboard,02-order,03-stockform,04-purchase,05-leftover,06-billing,07-fee,08-debts,09-personal,10-noti,11-settings').split(',');
const BASE = process.env.SWEEP_BASE || 'http://localhost:8799/';
(async () => {
  const b = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  const found = new Map();
  for (const w of widths) for (const pg of pages) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } });
    await p.goto(BASE + pg + '.html'); await p.waitForTimeout(2200);
    for (const th of themes) {
      const r = await p.evaluate(async (th) => {
        if (!document.getElementById('swNoTr')) document.head.insertAdjacentHTML('beforeend', '<style id="swNoTr">*,*::before,*::after{transition:none!important}</style>'); // สลับธีมแล้ววัดทันที — ไม่ให้สีที่กำลังเปลี่ยน (transition) หลอก
        if (th === 'macaron') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', th);
        document.querySelectorAll('.card-body.collapsed,.collapsed').forEach(x => x.classList.remove('collapsed'));
        try { fitAllOneLine_(); } catch (e) {}
        await new Promise(r => setTimeout(r, 450));
        const out = [];
        const parse = c => { const cs = c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); if (cs) return { r: cs[1] * 255, g: cs[2] * 255, b: cs[3] * 255, a: cs[4] !== undefined ? +cs[4] : 1 }; const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1].split(',').map(s => parseFloat(s)); return { r: a[0], g: a[1], b: a[2], a: a.length > 3 ? a[3] : 1 }; };
        const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
        const mix = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
        // พื้นหลังจริงใต้ตัวหนังสือ: ไล่ขึ้นไปจนเจอพื้นทึบ — พื้นไล่เฉด (gradient) เอาทุกสีในเฉดมาเช็ค (ใช้สีที่แย่ที่สุด) ไม่ข้ามแล้ว (AY: จม = สีอักษรใกล้สีพื้น)
        const bgsOf = el => { const layers = []; let e = el; while (e && e.nodeType === 1) { const cs = getComputedStyle(e); const c = parse(cs.backgroundColor);
            // หลายชั้น: ชั้นบนสุด (ตัวแรก) ทับชั้นล่าง (เทคนิคขอบไล่เฉด) — ใช้แค่ชั้นแรก ถ้าชั้นแรกทึบ; พื้นแบบตัวอักษรไล่เฉด (clip:text) ไม่ใช่พื้น
            const firstLayer = s0 => { let d = 0; for (let i = 0; i < s0.length; i++) { const ch = s0[i]; if (ch === '(') d++; else if (ch === ')') d--; else if (ch === ',' && d === 0) return s0.slice(0, i); } return s0; };
            const layerStops = s0 => (s0.match(/(rgba?|color)\([^)]+\)/g) || []).map(parse).filter(Boolean);
            let gi = null; if (e !== el || cs.webkitBackgroundClip !== 'text') if (cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient/.test(cs.backgroundImage)) { const f1 = layerStops(firstLayer(cs.backgroundImage)); gi = f1.length && f1.every(x => x.a >= .99) ? f1 : layerStops(cs.backgroundImage); }
            if (e === el && cs.webkitBackgroundClip === 'text') { e = e.parentElement; continue; }
            if (gi && gi.length) { layers.push({ stops: gi, under: c }); if (gi.every(x => x.a >= .99)) break; }
            else if (c && c.a > 0) { layers.push({ stops: [c] }); if (c.a >= .99) break; }
            e = e.parentElement; }
          let bases = [{ r: 255, g: 255, b: 255, a: 1 }];
          for (let i = layers.length - 1; i >= 0; i--) { const L = layers[i]; const nb = []; for (const b0 of bases) { const b1 = L.under && L.under.a > 0 ? mix(L.under, b0) : b0; for (const st of L.stops) nb.push(mix(st, b1)); } bases = nb.slice(0, 24); }
          return bases; };
        const effOpacity = el => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
        const name = e => (e.id ? '#' + e.id : (e.closest('[id]') ? e.closest('[id]').id + '>' : '') + e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
        const panel = document.querySelector('.panel.active') || document.body;
        const roots = [panel, document.getElementById('dwhStickyWrap')].filter(Boolean);
        for (const root of roots) for (const e of root.querySelectorAll('*')) {
          const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
          if (!own) continue;
          const rc = e.getBoundingClientRect(); if (rc.width < 2 || rc.height < 2) continue;
          const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || effOpacity(e) < .2) continue;
          if (e.closest('.scrollx,[data-sweep-skip],svg,canvas,option,select,textarea,input,.sr-only,[aria-hidden="true"]')) continue;
          if (e.closest('button:disabled,[aria-disabled="true"],.fg-off,[data-fg-off]')) continue; // ปุ่มที่ยังกดไม่ได้ (เทาจนกว่าจะกรอก) ไม่ต้องผ่านคอนทราสต์
          const emojiOnly = !/[\p{L}\p{N}]/u.test(own);
          const txt = own.slice(0, 28);
          // [ขาด] ellipsis / ล้นกล่องตัวเอง
          if ((cs.textOverflow === 'ellipsis' || cs.overflow === 'hidden' || cs.overflowX === 'hidden') && e.scrollWidth > e.clientWidth + 1) out.push(['ขาด', name(e), txt]);
          else { // โดนกล่องแม่ที่ overflow:hidden ตัดทิ้ง
            let a = e.parentElement; while (a && a !== document.body) { const as = getComputedStyle(a); if (/(hidden|clip|auto|scroll)/.test(as.overflowX + as.overflow)) { if (/(auto|scroll)/.test(as.overflowX)) break; const ar = a.getBoundingClientRect(); if (rc.right > ar.right + 2 || rc.left < ar.left - 2) out.push(['ขาด', name(e), txt + ' (กล่องแม่ ' + name(a) + ' ตัด)']); break; } a = a.parentElement; }
            let inScroller = false; for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) { if (/(auto|scroll)/.test(getComputedStyle(q).overflowX)) { inScroller = true; break; } }
            if (rc.right > innerWidth + 1 && !inScroller) out.push(['ขาด', name(e), txt + ' (ล้นจอ)']);
          }
          // [จม]
          let fgs = [parse(cs.color)]; if (cs.webkitBackgroundClip === 'text' && /gradient/.test(cs.backgroundImage)) fgs = (cs.backgroundImage.match(/(rgba?|color)\([^)]+\)/g) || []).map(parse).filter(Boolean);
          const bgs = bgsOf(e); if (!fgs[0] || !bgs.length) continue;
          if (e.closest('.otrow.checked:not(.expanded)')) continue; // แถวรีเช็คแล้วจางตั้งใจ
          const op = effOpacity(e); let ratio = 99;
          for (const fg of fgs) for (const bg of bgs) { const f = mix({ ...fg, a: fg.a * Math.min(1, op) }, bg); const L1 = lum(f), L2 = lum(bg); ratio = Math.min(ratio, (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05)); }
          const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700);
          if (!emojiOnly && ratio < (big ? 3 : 4.5)) out.push(['จม', name(e), txt + ' (' + ratio.toFixed(2) + ')']);
        }
        return out;
      }, th);
      for (const [k, n, t] of r) { const key = k + ' ' + pg + ' ' + n; if (!found.has(key)) found.set(key, { k, pg, n, t, at: [] }); found.get(key).at.push(th + '@' + w); }
    }
    await p.close();
  }
  await b.close();
  if (!found.size) { console.log('CLEAN'); return; }
  const rows = [...found.values()].sort((a, b) => (a.k + a.pg).localeCompare(b.k + b.pg));
  for (const x of rows) console.log(`[${x.k}] ${x.pg} ${x.n} "${x.t}"  ${x.at.length > 6 ? x.at.length + ' จุด' : x.at.join(',')}`);
  console.log(`รวม ${rows.length} (ขาด ${rows.filter(x => x.k === 'ขาด').length} / จม ${rows.filter(x => x.k === 'จม').length})`);
})();
