// เม้น AY 14/12/2026 (รอบ 13 "อ่านแก้"): Brand Fee แยก 7 สินค้า = แบบ C2 แท่งพาสเทลไล่เฉดต่อกัน
// ตัวเลขชุดเดิม (จำนวน × 5 / หอยนางรม × 3) — แสดงผลอย่างเดียว ต้องไม่เขียนข้อมูล
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:2026-12-06']: mkDay({ orders: { '01': { p1: 10, p7: 20 }, '05': { p3: 4 } } }),
    ['day:' + T]: mkDay({ orders: { '01': { p1: 2, p6: 3 } } }),
  };
  const page = await openApp(browser, { date: T, freeze: true, store, viewport: { width: 360, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });
  await page.evaluate(async () => { await switchTab('fee'); });
  await page.waitForTimeout(1200);
  await page.evaluate(async () => { const h = document.querySelector('.fee-month-card h3'); if (document.querySelector('.fee-month-card .card-body.collapsed')) h.click(); await new Promise(r => setTimeout(r, 1500)); });
  await page.waitForSelector('#monthProductSummary .fpb', { timeout: 10000 });
  const r = await page.evaluate(() => {
    const box = document.querySelector('#monthProductSummary .fpb');
    const items = [...box.querySelectorAll('.fpt')].map(li => ({ n: li.querySelector('.n').textContent, v: li.querySelector('.v').textContent, zero: li.classList.contains('zero') }));
    return { bg: getComputedStyle(box.querySelector('.fpb-bar')).backgroundImage, ticks: box.querySelectorAll('.fpb-ticks span').length, items, head: box.querySelector('.fpb-t').textContent,
      over: [...box.querySelectorAll('.n,.v,.d,.fpb-t,.fpb-tot,.rk')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map(e => e.className + ':' + e.textContent.slice(0, 20)) };
  });
  check('แท่งเดียวไล่เฉด (linear-gradient)', /linear-gradient/.test(r.bg), r.bg);
  check('อิโมจิใต้แท่ง = สินค้าที่มียอด 4 ตัว', r.ticks === 4, r.ticks);
  check('กล่อง 7 สินค้า (รอบ 14 = G3) เรียงยอดมาก→น้อย', r.items.length === 7 && /กุ้งแช่/.test(r.items[0].n) && r.items[0].v.replace(/\D/g, '') === '60', r.items);
  check('หอยนางรม × 3 = ฿60', r.items.some(i => /นางรม/.test(i.n) && i.v.replace(/\D/g, '') === '60'), r.items);
  check('สินค้าไม่มียอดจางลง', r.items.filter(i => i.zero).length === 3, r.items);
  check('หัวข้อ "โอนให้บริษัท… (แยกตามสินค้า)" (รอบ 15)', /โอนให้บริษัททวีโชคสิ้นเดือน/.test(r.head) && /\(แยกตามสินค้า\)/.test(r.head), r.head);
  check('ไม่ล้นจอ 360px', r.over.length === 0, r.over);
  check('ไม่เขียนข้อมูล', await page.evaluate(() => window.__writes.filter(w => !/^(dayRevs|actlog:|activityLog)/.test(w.key)).length) === 0);
  await page.locator('#monthProductSummary').screenshot({ path: '/tmp/round13-fee-360.png' });
  await finish(browser);
})();
