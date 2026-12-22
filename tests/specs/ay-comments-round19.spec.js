const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ 19 (21/12/2026) เม้นหน้า 01 "ลดระยะห่างบรรทัด" ที่แถบหัวข้อลัด (nav.psec-bar) — แถบ/ปุ่มเตี้ยลงทุกหน้า
// ป้ายแดงมุมปุ่ม "วันนี้" ต้องยังเห็นครบ (ไม่โดนตัด) • หน้าตาอย่างเดียว ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-16';
  const store = { rawLots: [], ['day:' + T]: mkDay({ orders: { '01': { p1: 5 } } }) };
  const page = await openApp(browser, { store, date: T, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('dashboard'); });
  await page.waitForTimeout(2000);
  const r = await page.evaluate(() => {
    const n = document.querySelector('#panel-dashboard > .psec-bar[data-gsec]');
    if (!n || n.hidden) return null;
    const b = n.querySelector('button'); const nb = n.getBoundingClientRect();
    const red = n.querySelector('.dtool-red'); const rb = red && red.getBoundingClientRect();
    const tops = new Set([...n.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().top)));
    return { h: nb.height, bh: b.getBoundingClientRect().height, rows: tops.size, redIn: !rb || rb.top >= nb.top - 0.5 };
  });
  check('แถบหัวข้อลัดมีบนแดชบอร์ด', !!r, r);
  if (r) {
    check('แถบเตี้ยลง (≤46px)', r.h <= 46, r);
    check('ปุ่มสูงไม่เกิน 34px (รอบ 22 เหลือ 28)', Math.round(r.bh) <= 34, r);
    check('ปุ่มเรียงแถวเดียว', r.rows === 1, r);
    check('ป้ายแดงไม่โดนตัดขอบบน', r.redIn, r);
  }
  const w = await page.evaluate(() => (window.__writes || []).filter(x => !/^actlog:/.test(x.key)).length);
  check('ไม่มีการเขียนข้อมูล', w === 0, w);
  await finish(browser);
})();
