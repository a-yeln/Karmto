const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ปฏิทิน: ติ๊กมุมช่อง → การ์ด "วันนี้รายละเอียดครบถ้วนแล้วใช่ไหม?" → ยืนยัน = พื้นหลังเต็มช่อง
// เขียนแค่ day.dayConfirmed (patchField/deleteKey ฟิลด์เดียว) ไม่แตะยอด/ต้นทุน/บิล/สต๊อก/ล็อต ระบบไม่ตัดสินความครบเอง
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const exp = { id: 'e1', category: 'ค่าแรง', amount: 700, seller: '' };
  const store = {
    rawLots: [],
    'day:2026-10-10': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-a', productId: 'p1', qty: 5, price: 100 }], expenses: [exp] }),
    'day:2026-10-11': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-b', productId: 'p1', qty: 3, price: 100 }] }),
  };
  const page = await openApp(browser, { store, date: '2026-10-12', viewport: { width: 420, height: 900 } });
  await page.evaluate(() => { settings.calendarDotsEnabled = true; window.__writes = []; });
  await page.click('#calBtn');
  await page.waitForSelector('[data-caliso="2026-10-10"] .cal-tick', { timeout: 5000 });
  const selectedBefore = await page.evaluate(() => currentDate);

  // กดติ๊ก → ไม่เปลี่ยนวัน ไม่ปิดปฏิทิน แต่เปิดการ์ดยืนยัน
  await page.click('[data-caliso="2026-10-10"] .cal-tick');
  await page.waitForSelector('#dayConfirmOverlay .dcf-card', { state: 'visible' });
  const modal = await page.evaluate(() => ({
    title: document.getElementById('dcfTitle').textContent, date: document.querySelector('.dcf-date').textContent,
    chips: [...document.querySelectorAll('.dcf-chip')].map(c => c.textContent.trim()), calOpen: document.getElementById('calPopup').style.display !== 'none',
    day: currentDate, hasGo: !!document.querySelector('[data-dcf="ok"]'),
  }));
  check('Tick opens designed confirm card with the question, not the date picker', /ครบถ้วนแล้วใช่ไหม/.test(modal.title) && modal.hasGo && modal.day === selectedBefore, modal);
  check('Card shows date and 3 summary chips (buy/orders/expense)', /10\/10\/2026/.test(modal.date) && modal.chips.length === 3 && modal.chips[0].includes('ซื้อ 1') && modal.chips[2].includes('รายจ่าย 1'), modal);
  check('No write before pressing confirm', (await page.evaluate(() => window.__writes.length)) === 0);

  // ยังก่อน = ไม่เขียนอะไร
  await page.click('[data-dcf="cancel"]');
  check('"ยังก่อน" closes the card and writes nothing', (await page.evaluate(() => document.getElementById('dayConfirmOverlay').style.display === 'none' && window.__writes.length === 0)));

  // ยืนยัน → เขียนฟิลด์เดียว + พื้นหลังเต็มช่อง
  await page.click('[data-caliso="2026-10-10"] .cal-tick');
  await page.click('[data-dcf="ok"]');
  await page.waitForSelector('[data-caliso="2026-10-10"].cal-done', { timeout: 5000 });
  const w = await page.evaluate(() => window.__writes.slice());
  const stored = await page.evaluate(() => window.__store['day:2026-10-10']);
  check('Confirm writes exactly one patchField day:2026-10-10 ["dayConfirmed"] (no set, no other keys)', w.filter(x => x.key === 'day:2026-10-10').length === 1 && w[0].op === 'patchField' && w[0].path.join('/') === 'dayConfirmed' && !w.some(x => x.op === 'set') && !w.some(x => x.key !== 'day:2026-10-10' && !String(x.key).startsWith('actlog:')), w);
  check('Stored day keeps orders/purchases/expenses untouched and gains dayConfirmed {at,by}', stored.purchases.length === 1 && stored.expenses.length === 1 && stored.orders['01'].p1 === 5 && typeof stored.dayConfirmed.at === 'number' && !!stored.dayConfirmed.by, stored.dayConfirmed);
  const other = await page.evaluate(() => document.querySelector('[data-caliso="2026-10-11"]').classList.contains('cal-done'));
  check('Other days unaffected (no background without own confirm)', !other);

  // เปิดวันที่ยืนยันแล้ว → ยกเลิกได้
  await page.click('[data-caliso="2026-10-10"] .cal-tick');
  const t2 = await page.evaluate(() => ({ title: document.getElementById('dcfTitle').textContent, undo: !!document.querySelector('[data-dcf="undo"]') }));
  check('Confirmed day shows "ยืนยันครบแล้ว" with undo button', /ยืนยันครบแล้ว/.test(t2.title) && t2.undo, t2);
  await page.click('[data-dcf="undo"]');
  await page.waitForFunction(() => !document.querySelector('[data-caliso="2026-10-10"].cal-done'), null, { timeout: 5000 });
  const after = await page.evaluate(() => window.__store['day:2026-10-10']);
  check('Undo removes only dayConfirmed key (deleteKey), data intact', after.dayConfirmed === undefined && after.purchases.length === 1 && after.orders['01'].p1 === 5, after.dayConfirmed);

  // ตัวหนังสือในช่องยังเลือกวันได้ปกติ + ไม่ล้นจอ 420
  const ov = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  check('No horizontal overflow at 420px', ov);
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/cal-confirm-closed.png' : '/tmp/cal-confirm-closed.png' });
  await page.click('[data-caliso="2026-10-10"] .cal-tick');
  await page.waitForTimeout(500);
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/cal-confirm-card.png' : '/tmp/cal-confirm-card.png' });

  await finish(browser);
})();
