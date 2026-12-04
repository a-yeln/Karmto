const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ปฏิทิน: ยืนยันครบที่แถบล่าง (ไม่มีปุ่มติ๊กในช่องวันแล้ว) → การ์ด "วันนี้รายละเอียดครบถ้วนแล้วใช่ไหม?" → ยืนยัน = พื้นเขียวทั้งช่อง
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
  await page.waitForSelector('[data-caliso="2026-10-10"] .cal-all', { timeout: 5000 });
  check('No tick button inside day cells any more', (await page.evaluate(() => document.querySelectorAll('#calGrid .cal-tick, #calGrid button').length)) === 0);

  // แตะวัน = เลือก → แถบล่างเป็นวันนั้น
  await page.click('[data-caliso="2026-10-10"]');
  const foot = await page.evaluate(() => ({ date: document.querySelector('.cal-foot-date').textContent, chips: [...document.querySelectorAll('.cal-chip')].map(c => c.textContent.trim()), btn: document.querySelector('[data-calfoot="confirm"]').textContent.trim(), dis: document.querySelector('[data-calfoot="confirm"]').disabled }));
  check('Footer shows "10 ต.ค." with ✓ซื้อ ✓ขาย ✓รายจ่าย and enabled "✅ ยืนยันครบ"', foot.date === '10 ต.ค.' && foot.chips.join('|') === '✓ ซื้อ|✓ ขาย|✓ รายจ่าย' && foot.btn === '✅ ยืนยันครบ' && !foot.dis, foot);

  await page.click('[data-calfoot="confirm"]');
  await page.waitForSelector('#dayConfirmOverlay .dcf-card', { state: 'visible' });
  const modal = await page.evaluate(() => ({
    title: document.getElementById('dcfTitle').textContent, date: document.querySelector('.dcf-date').textContent,
    chips: [...document.querySelectorAll('.dcf-chip')].map(c => c.textContent.trim()), calOpen: document.getElementById('calPopup').style.display !== 'none',
    day: currentDate, hasGo: !!document.querySelector('[data-dcf="ok"]'),
  }));
  check('Footer confirm opens the confirm card (asks first), calendar stays open, day unchanged', /ครบถ้วนแล้วใช่ไหม/.test(modal.title) && modal.hasGo && modal.calOpen && modal.day === '2026-10-12', modal);
  check('Card shows date and 3 summary chips (buy/orders/expense)', /10\/10\/2026/.test(modal.date) && modal.chips.length === 3 && modal.chips[0].includes('ซื้อ 1') && modal.chips[2].includes('รายจ่าย 1'), modal);
  check('No write before pressing confirm', (await page.evaluate(() => window.__writes.length)) === 0);

  await page.click('[data-dcf="cancel"]');
  check('"ยังก่อน" closes the card and writes nothing', (await page.evaluate(() => document.getElementById('dayConfirmOverlay').style.display === 'none' && window.__writes.length === 0)));

  await page.click('[data-calfoot="confirm"]');
  await page.click('[data-dcf="ok"]');
  await page.waitForSelector('[data-caliso="2026-10-10"].cal-done', { timeout: 5000 });
  const w = await page.evaluate(() => window.__writes.slice());
  const stored = await page.evaluate(() => window.__store['day:2026-10-10']);
  check('Confirm writes exactly one patchField day:2026-10-10 ["dayConfirmed"] (no set, no other keys)', w.filter(x => x.key === 'day:2026-10-10').length === 1 && w[0].op === 'patchField' && w[0].path.join('/') === 'dayConfirmed' && !w.some(x => x.op === 'set') && !w.some(x => x.key !== 'day:2026-10-10' && !String(x.key).startsWith('actlog:')), w);
  check('Stored day keeps orders/purchases/expenses untouched and gains dayConfirmed {at,by}', stored.purchases.length === 1 && stored.expenses.length === 1 && stored.orders['01'].p1 === 5 && typeof stored.dayConfirmed.at === 'number' && !!stored.dayConfirmed.by, stored.dayConfirmed);
  const st = await page.evaluate(() => ({ other: document.querySelector('[data-caliso="2026-10-11"]').classList.contains('cal-done'), btn: document.querySelector('[data-calfoot="confirm"]').textContent.trim(), sel: document.querySelector('[data-caliso="2026-10-10"]').classList.contains('cal-selected'), calOpen: document.getElementById('calPopup').style.display !== 'none' }));
  check('Other days unaffected; footer now "✅ ยืนยันแล้ว"; selection kept; calendar still open', !st.other && st.btn === '✅ ยืนยันแล้ว' && st.sel && st.calOpen, st);

  // ยืนยันแล้ว → กดแถบล่าง → ยกเลิกได้ (ถามก่อน)
  await page.click('[data-calfoot="confirm"]');
  const t2 = await page.evaluate(() => ({ title: document.getElementById('dcfTitle').textContent, undo: !!document.querySelector('[data-dcf="undo"]') }));
  check('Confirmed day shows "ยืนยันครบแล้ว" with undo button', /ยืนยันครบแล้ว/.test(t2.title) && t2.undo, t2);
  await page.click('[data-dcf="undo"]');
  await page.waitForFunction(() => !document.querySelector('[data-caliso="2026-10-10"].cal-done'), null, { timeout: 5000 });
  const after = await page.evaluate(() => window.__store['day:2026-10-10']);
  check('Undo removes only dayConfirmed key (deleteKey), data intact', after.dayConfirmed === undefined && after.purchases.length === 1 && after.orders['01'].p1 === 5, after.dayConfirmed);

  // วันว่าง (ไม่มีข้อมูล) → ปุ่มยืนยันกดไม่ได้
  await page.click('[data-caliso="2026-10-20"]');
  await page.waitForFunction(() => !/กำลังโหลด/.test(document.getElementById('calFoot').textContent), null, { timeout: 5000 });
  check('Empty day: confirm button disabled', await page.evaluate(() => document.querySelector('[data-calfoot="confirm"]').disabled));

  check('No horizontal overflow at 420px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await finish(browser);
})();
