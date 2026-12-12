// เม้น AY 12/12/2026 (รอบ 11 "อ่านแก้เมิร์จ" + คำตอบในหน้าคำถาม):
// ป้ายรหัสสาขา = ส้มเดียวกับปุ่ม "+เพิ่มรายจ่าย", แถบกรอง 3 ช่องแบบ iPhone (เม็ดขาวเลื่อน),
// รายการต้นทุนซื้อทั้งหมดกระชับ (ไอคอนวันที่เดิม แถวเตี้ย ป้ายสินค้าเป็นอิโมจิ), P&L เทียบเดือนก่อนอยู่บรรทัดใต้หัวข้อ
// หน้าตาอย่างเดียว — ต้องไม่มีการเขียนข้อมูล
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({
      orders: { '01': { p1: 3 }, '05': { p4: 2 } },
      purchases: [
        { id: 'pu1', productId: 'p7', seller: 'มนต์', qty: 10, price: 160, extra: 0, sellableQty: 30, paid: false },
        { id: 'pu2', productId: 'p1', seller: 'มนต์', qty: 5, price: 200, extra: 0, sellableQty: 5, paid: false },
        { id: 'pu3', productId: 'p4', seller: 'ม๊ะก๊าด', qty: 2, price: 300, extra: 0, sellableQty: 2, paid: false },
      ],
    }),
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 360, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });

  // (1) ป้ายรหัสสาขา: ส้ม ตัวเข้ม
  const chip = await page.evaluate(() => { const s = document.createElement('div'); s.className = 'branchbill'; s.innerHTML = '<div class="left"><span class="code bb-code">05</span></div>'; document.body.appendChild(s);
    const c = getComputedStyle(s.querySelector('.bb-code')); const r = { bg: c.backgroundImage, col: c.color }; s.remove(); return r; });
  check('ป้ายรหัสสาขา = ส้ม (#F08A3E) ตัวเข้ม', /240, 138, 62/.test(chip.bg) && chip.col === 'rgb(42, 20, 5)', chip);

  // (2) รายการต้นทุนซื้อ: แถวเตี้ย + อิโมจิ + ไอคอนวันที่เดิม
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForSelector('#allExpenseList .delayrow.aex', { timeout: 10000 });
  const rows = await page.evaluate(() => [...document.querySelectorAll('#allExpenseList .delayrow.aex')].map(r => ({ h: Math.round(r.getBoundingClientRect().height), cal: !!r.querySelector('.aex-cal b'),
    name: r.querySelector('.allexp-name').textContent, lbl: r.querySelector('.aex-label').textContent, title: r.querySelector('.aex-label').title })));
  const mon = rows.find(r => r.name === 'มนต์'), mak = rows.find(r => r.name === 'ม๊ะก๊าด');
  check('รายการต้นทุนซื้อ: ทุกแถวสูงไม่เกิน 56px และมีไอคอนวันที่', rows.length >= 2 && rows.every(r => r.h <= 56 && r.cal), rows);
  check('ป้ายสินค้า: หลายอย่าง = อิโมจิเรียง (ชื่อเต็มใน title), อย่างเดียว = อิโมจิ+ชื่อ', mon && /^\S+$/.test(mon.lbl) && /ซื้อของ:/.test(mon.title) && mak && /\s?\S+\s*\S/.test(mak.lbl) && mak.lbl.length > 2, { mon, mak });

  // (3) แถบกรองแบบ iPhone: เม็ดขาวเลื่อนตามตัวที่เลือก
  const seg = await page.evaluate(async () => { const s = document.querySelector('.aex-seg'); const before = getComputedStyle(s, '::before');
    const r0 = { bg: getComputedStyle(s).backgroundColor, thumb: before.backgroundColor, tx0: before.transform };
    s.querySelector('[data-expfilter="paid"]').click(); await new Promise(r => setTimeout(r, 450));
    r0.tx2 = getComputedStyle(s, '::before').transform; s.querySelector('[data-expfilter="all"]').click(); return r0; });
  check('แถบกรอง: พื้นเทาอ่อน เม็ดขาว เลื่อนไปช่องที่ 3', seg.bg === 'rgb(230, 230, 235)' && seg.thumb === 'rgb(255, 255, 255)' && seg.tx0 === 'none' && /matrix/.test(seg.tx2), seg);

  check('ทั้งหมดนี้ไม่เขียนข้อมูล', await page.evaluate(() => window.__writes.filter(w => !/^(dayRevs|actlog:|activityLog)/.test(w.key)).length) === 0);
  await page.screenshot({ path: '/tmp/round11-purchase-360.png' });
  await finish(browser);
})();
