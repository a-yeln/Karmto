// เม้น AY 10/12/2026 (รอบ 8): (1) จม/กลืน = สีอักษรกับพื้นใกล้กัน → ตัวหนังสือขาวบนพื้นไล่เฉดต้องตัดกัน ≥4.5 (2) ทุกการ์ดแตะหัวข้อ = พับ/กาง ไม่มีปุ่มลูกศร
// (3) คำอธิบายยาว = ⓘ เล็กต่อท้ายคำ ชี้/แตะแล้วโชว์ — ห้ามเขียนข้อมูลร้าน
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = { ['day:' + T]: mkDay({ orders: { '01': { p1: 5 }, '11': { p2: 3 } } }) };
  const page = await openApp(browser, { date: T, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });

  // (1) คอนทราสต์: สีอ่อนสุดของเฉดเข้มที่ใช้กับตัวหนังสือขาว ≥ 4.5
  const cr = await page.evaluate(() => { const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const r = h => 1.05 / (lum(h) + .05); const cs = getComputedStyle(document.documentElement); const out = {};
    for (const k of ['--gd-green', '--gd-orange', '--gd-coral', '--gd-teal', '--gd-blue', '--gd-violet', '--gd-berry', '--gd-mermaid']) { const hx = cs.getPropertyValue(k).match(/#[0-9A-Fa-f]{6}/g) || []; out[k] = Math.min(...hx.map(r)).toFixed(2); }
    return out; });
  check('เฉดเข้มทุกชุด: ขาวตัดกับสีอ่อนสุด ≥ 4.5', Object.values(cr).every(v => +v >= 4.5), cr);

  // (2) การ์ดพับ/กาง: แตะหัวข้อ (ไม่มีปุ่ม) — ลูกศรทุกแบบซ่อน
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForTimeout(1200);
  const chev = await page.evaluate(() => [...document.querySelectorAll('.panel .card h3.collapsible .chev, .panel .card [id$="Chevron"]')].filter(e => getComputedStyle(e).display !== 'none').length);
  check('ไม่มีปุ่มลูกศรพับ/กางโชว์', chev === 0, chev);
  const cf = await page.evaluate(async () => { const p = document.querySelector('.panel.active'); p.insertAdjacentHTML('beforeend', '<div class="card" id="zzf"><h3>หัวข้อทดสอบ</h3><div class="zzb">เนื้อหา</div></div>');
    const h = document.querySelector('#zzf > h3'), b = document.querySelector('#zzf .zzb'); h.click(); const hid = getComputedStyle(b).display === 'none' && getComputedStyle(h).display !== 'none';
    h.click(); const back = getComputedStyle(b).display !== 'none'; document.getElementById('zzf').remove(); return { hid, back }; });
  check('การ์ดทั่วไป: แตะหัวข้อ = พับ, แตะอีกครั้ง = กาง', cf.hid && cf.back, cf);
  const cl = await page.evaluate(() => { const h = document.querySelector('.panel.active .card > h3.collapsible'); if (!h) return null; const body = h.closest('.card').querySelector('.card-body'); const a = body.classList.contains('collapsed'); h.click(); const b = body.classList.contains('collapsed'); h.click(); return a !== b; });
  check('การ์ดที่พับได้อยู่แล้ว: แตะหัวข้อยังพับ/กางได้', cl === null || cl === true, cl);

  // (3) ⓘ ในหัวการ์ด: แตะ ⓘ ไม่พับการ์ด
  const ih = await page.evaluate(() => { const p = document.querySelector('.panel.active'); p.insertAdjacentHTML('beforeend', '<div class="card" id="zzi"><h3>หัวข้อ</h3><div class="hint">' + 'คำอธิบายยาวมากๆ สำหรับทดสอบ '.repeat(4) + '</div><div class="zzb">x</div></div>');
    foldLongHints_(document.getElementById('zzi')); const b = document.querySelector('#zzi h3 .ihelp'); b.click(); const r = { inH3: !!b, folded: document.getElementById('zzi').classList.contains('cf-folded'), pop: !document.getElementById('ihelpPop').hidden };
    document.body.click(); document.getElementById('zzi').remove(); return r; });
  check('ⓘ ต่อท้ายหัวข้อ: แตะแล้วโชว์ฟอง ไม่พับการ์ด', ih.inH3 && !ih.folded && ih.pop, ih);

  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้าน', await page.evaluate(() => window.__writes.filter(x => !/^(dayRevs|actlog:)/.test(x.key)).length === 0));
  await finish(browser);
})();
