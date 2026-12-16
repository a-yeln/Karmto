// เม้น AY 13/12/2026 (รอบ 12 "อ่านแก้เมิร์จ" — คำตอบในหน้าคำถาม):
// รายการต้นทุนซื้อทั้งหมด: ชื่อผู้ขายขึ้นก่อน, ปุ่มจ่ายแล้วมีไอคอนวันที่จ่าย, หมวดรายจ่ายมีอิโมจิ (น้ำแข็ง 🧊 / ค่าส่ง 🛵)
// หัวการ์ด 📅 สรุปรวมรายปี = คลื่นทะเล+ฟอง, ⚠️ สาขาที่ต้องติดตามด่วน = ขอบเรืองแสงเต้น
// หน้าตาอย่างเดียว — ต้องไม่มีการเขียนข้อมูล และค่าหมวดที่เก็บไม่เปลี่ยน
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({
      orders: { '01': { p1: 3 } },
      purchases: [{ id: 'pu1', productId: 'p1', seller: 'มนต์', qty: 5, price: 200, extra: 0, sellableQty: 5, paid: false }],
      purchaseGroupPayment: {},
      expenses: [
        { id: 'e1', category: 'น้ำแข็ง', seller: 'พี่พัฒน์', note: '', amount: 120, paid: true, paidDate: '2026-12-06' },
        { id: 'e2', category: 'ค่าส่ง/ลาล่า', seller: '', note: '', amount: 90, paid: false },
      ],
    }),
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 360, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });

  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForSelector('#allExpenseList .delayrow.aex', { timeout: 10000 });
  const rows = await page.evaluate(() => [...document.querySelectorAll('#allExpenseList .delayrow.aex')].map(r => {
    const mid = r.querySelector('.aex-mid'); const btn = r.querySelector('.paytoggle');
    return { first: mid.firstElementChild.className, name: r.querySelector('.allexp-name').textContent, lbl: r.querySelector('.aex-label').textContent,
      pcal: btn.querySelector('.aex-pcal') ? btn.querySelector('.aex-pcal').textContent : null, btn: btn.textContent.trim(), h: Math.round(r.getBoundingClientRect().height) };
  }));
  const ice = rows.find(r => r.name === 'พี่พัฒน์'), lala = rows.find(r => /🛵/.test(r.lbl));
  check('ชื่อผู้ขายขึ้นก่อนทุกแถว', rows.length >= 3 && rows.every(r => r.first === 'allexp-name'), rows);
  check('หมวดน้ำแข็งมี 🧊 / ค่าส่งมี 🛵', ice && /^🧊 น้ำแข็ง/.test(ice.lbl) && lala && /ค่าส่ง\/ลาล่า/.test(lala.lbl), { ice, lala });
  check('ปุ่มจ่ายแล้วมีไอคอนวันที่จ่าย (6 DEC)', ice && ice.pcal === '6DEC' && /จ่ายแล้ว$/.test(ice.btn), ice);
  check('ปุ่มค้างจ่ายไม่มีไอคอน', lala && lala.pcal === null && /ค้าง/.test(lala.btn), lala);
  check('แถวยังเตี้ย ≤ 56px', rows.every(r => r.h <= 56), rows.map(r => r.h));
  check('ค่าหมวดที่เก็บไม่เปลี่ยน', await page.evaluate(() => window.__store['day:2026-12-07'].expenses.map(e => e.category).join('|')) === 'น้ำแข็ง|ค่าส่ง/ลาล่า');
  await page.screenshot({ path: '/tmp/round12-purchase-360.png' });

  await page.evaluate(async () => { await switchTab('dashboard'); });
  const fx = await page.evaluate(() => {
    const w = document.querySelector('.yr-card > h3'), g = [...document.querySelectorAll('.card > h3')].find(h => /สาขาที่ต้องติดตามด่วน/.test(h.textContent));
    return { wave: w && w.classList.contains('h3-fx-wave') && getComputedStyle(w, '::after').animationName, glow: g && g.classList.contains('h3-fx-glow') && getComputedStyle(g).animationName };
  });
  check('หัวการ์ดรายปี = คลื่นทะเล, ติดตามด่วน = เรืองแสง', /^h3Wave/.test(fx.wave) && fx.glow === 'h3Glow_', fx);

  check('ทั้งหมดนี้ไม่เขียนข้อมูล', await page.evaluate(() => window.__writes.filter(w => !/^(dayRevs|actlog:|activityLog)/.test(w.key)).length) === 0);
  await finish(browser);
})();
