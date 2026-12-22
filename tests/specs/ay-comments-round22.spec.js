const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ 22 (22/12/2026) เม้น AY: ตารางสาขาจอคอมแบ่ง 2 หน้าแบบมือถือ • ใบจัด "ไม้เอกหาย" (ประชาชื่น) • ใบ 00 กระชับเท่าสาขาอื่น •
// "(แยกส่ง)" ใหญ่ขึ้น • แถบหัวข้อลัดเล็กลง • การ์ดเทรนด์ Brand fee เล็กลง — หน้าตาอย่างเดียว ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-16';
  const store = { rawLots: [], ['day:' + T]: mkDay({ orders: { '00': { p1: 3 }, '01': { p1: 5 }, '13': { p2: 2 }, '13S': { p3: 1 } } }) };
  const page = await openApp(browser, { store, date: T, viewport: { width: 1280, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('order'); });
  await page.waitForTimeout(1500);
  const g = await page.evaluate(() => {
    const el = document.getElementById('branchGrid'); const pg = [...el.querySelectorAll('.bgc-page')];
    return { n: pg.length, ox: getComputedStyle(el).overflowX, sameRow: pg.length > 1 && Math.abs(pg[0].getBoundingClientRect().top - pg[1].getBoundingClientRect().top) < 2 };
  });
  check('จอคอม: ตารางสาขา 2 หน้าเรียงข้างกันแบบสไลด์ (เหมือนมือถือ)', g.n === 2 && g.ox === 'auto' && g.sameRow, g);
  const t = await page.evaluate(() => {
    const w = document.createElement('div'); w.style.cssText = 'position:absolute;left:0;top:0;';
    w.innerHTML = ['00', '13', '13S'].map(c => buildOrderTicketHTML(c, currentDate, dayData.orders[c], 'tk-' + c)).join('');
    document.body.appendChild(w); fitOneLine_(w, '.ot-fit', 10);
    const fits = [...w.querySelectorAll('.ot-fit')].map(e => { const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize); return { t: e.textContent, clip: parseFloat(cs.paddingTop) < fs * 0.15 }; });
    const hh = c => w.querySelector('#tk-' + c + ' .orderticket-head').getBoundingClientRect().height;
    const br = w.querySelector('#tk-13S .ot-br');
    return { fits, h00: hh('00'), h13: hh('13'), br: br && parseFloat(getComputedStyle(br).fontSize) };
  });
  check('ชื่อในหัวใบจัดเผื่อที่บนให้วรรณยุกต์ (กันไม้เอกหาย)', t.fits.every(f => !f.clip), t.fits);
  check('หัวใบ 00 สูงไม่เกินใบสาขาอื่น +4px', t.h00 <= t.h13 + 4, t);
  check('"(แยกส่ง)" ตัว 20px', t.br === 20, t.br);
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForTimeout(1500);
  const d = await page.evaluate(() => {
    const n = document.querySelector('#panel-dashboard > .psec-bar[data-gsec]'); const b = n && n.querySelector('button');
    const c = document.querySelector('#dashTrend .trendchart');
    return { nav: n && n.getBoundingClientRect().height, bh: b && b.getBoundingClientRect().height, ch: c && c.getBoundingClientRect().height };
  });
  check('แถบหัวข้อลัดเตี้ย ≤38px ปุ่ม 28px', d.nav <= 38 && Math.round(d.bh) === 28, d);
  check('กราฟเทรนด์ Fee เตี้ยลง (≤112px)', !d.ch || d.ch <= 112, d);
  const w = await page.evaluate(() => (window.__writes || []).filter(x => !/^actlog:/.test(x.key)).length);
  check('ไม่มีการเขียนข้อมูล', w === 0, w);
  await finish(browser);
})();
