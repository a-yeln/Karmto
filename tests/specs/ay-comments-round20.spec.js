const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ 20 (21/12/2026) เม้นหน้า 04: ปุ่ม 💾 ไม่ล้น • คอลัมน์สินค้าแคบ (อิโมจิอย่างเดียว) • แถบต้นทุนซื้อรวมแบบใหม่ + ชิปจ่ายแล้ว/รอจ่าย/จากล็อต
// ยอดรวมต้องเท่าผลรวมเดิม และชิปรวมกันได้เท่ายอดรวม • หน้าตาอย่างเดียว ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-16';
  const store = { rawLots: [], ['day:' + T]: mkDay({
    orders: { '01': { p1: 5 } },
    purchases: [
      { id: 'a', productId: 'p1', seller: 'มนต์', qty: 8, price: 100, sellableQty: 8, paid: true },
      { id: 'b', productId: 'p5', seller: 'มนต์', qty: 4, price: 148, sellableQty: 4, paid: false },
      { id: 'c', productId: 'p3', seller: 'พี่พัฒน์', qty: 2, price: 126, extra: 10, sellableQty: 2, paid: false },
    ] }) };
  const page = await openApp(browser, { store, date: T, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('purchase'); });
  await page.waitForTimeout(2000);
  const r = await page.evaluate(() => {
    const tot = document.querySelector('#purchaseList .pt-total.ptt2');
    const num = s => Number(String(s).replace(/[^\d.-]/g, ''));
    const chips = tot ? [...tot.querySelectorAll('.ptt-chip')].map(c => [c.className, num(c.querySelector('b').textContent)]) : [];
    const expect = (dayData.purchases || []).reduce((s, e) => s + purchaseCostTotal(e), 0);
    const th = document.querySelector('#purchaseList table th');
    const bt = document.getElementById('addPurchaseBtn');
    return { has: !!tot, total: tot ? num(tot.querySelector('.pt-total-v').textContent) : null, expect, chips,
      c1: th ? th.getBoundingClientRect().width : 0, lbHidden: th ? getComputedStyle(th.querySelector('.pt-seller-lb')).display === 'none' : false,
      btOv: getComputedStyle(bt).overflow, btSw: bt.scrollWidth, btW: bt.clientWidth };
  });
  check('มีแถบต้นทุนซื้อรวมแบบใหม่', r.has, r);
  check('ยอดรวมเท่าผลรวมต้นทุนเดิม', r.total === r.expect, r);
  check('ชิปจ่ายแล้ว + รอจ่าย รวมกันเท่ายอดรวม', r.chips.reduce((s, c) => s + c[1], 0) === r.total, r.chips);
  check('ชิปจ่ายแล้ว 800', r.chips.some(c => /ok/.test(c[0]) && c[1] === 800), r.chips);
  check('คอลัมน์สินค้าแคบ (≤48px) ซ่อนป้ายดูผู้ขาย', r.c1 <= 48 && r.lbHidden, r);
  check('ปุ่ม 💾 ตัดข้อความไม่ให้ล้น', r.btOv === 'hidden', r);
  const w = await page.evaluate(() => (window.__writes || []).filter(x => !/^actlog:/.test(x.key)).length);
  check('ไม่มีการเขียนข้อมูล', w === 0, w);
  await finish(browser);
})();
