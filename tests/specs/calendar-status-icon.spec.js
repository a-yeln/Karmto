const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ปฏิทิน: จุดแดง/เขียว/เหลือง = ซื้อ/ขาย/รายจ่าย, มีครบ 3 อย่าง = ✓ ใต้เลข,
// ไอคอนปฏิทินบนปุ่มแสดงเดือนย่อ 3 ตัวอักษร + เลขวันที่จริงวันนี้, รายการล่าสุดขึ้นวันที่
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const exp = { id: 'e1', category: 'ค่าแรง', amount: 700, seller: '' };
  const store = {
    'day:2026-10-10': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-a', productId: 'p1', qty: 5, price: 100 }], expenses: [exp] }),
    'day:2026-10-11': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-b', productId: 'p1', qty: 3, price: 100 }], expenses: [exp] }),
    'day:2026-10-12': mkDay({ expenses: [exp] }),
    'day:2026-10-13': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-c', productId: 'p1', qty: 5, price: 100 }] }),
  };
  const page = await openApp(browser, { store, date: '2026-10-12', viewport: { width: 1280, height: 900 } });
  await page.evaluate(() => { settings.calendarDotsEnabled = true; });
  await page.click('#calBtn');
  await page.waitForSelector('[data-caliso="2026-10-13"] .cal-dots', { timeout: 5000 });
  await page.waitForTimeout(300);
  const cell = iso => page.evaluate(iso => {
    const el = document.querySelector(`[data-caliso="${iso}"]`);
    const dot = el.querySelector('.cal-dots span');
    return {
      buy: !!el.querySelector('.dot-buy'), sell: !!el.querySelector('.dot-sell'), exp: !!el.querySelector('.dot-exp'), all3: !!el.querySelector('.cal-all'),
      tick: !!el.querySelector('.cal-tick, button'), done: el.classList.contains('cal-done'), dotW: dot ? dot.getBoundingClientRect().width : null,
    };
  }, iso);
  const c10 = await cell('2026-10-10'), c11 = await cell('2026-10-11'), c12 = await cell('2026-10-12'), c13 = await cell('2026-10-13');
  // แบบร่าง AY 04/12: มีครบ 3 อย่าง (ซื้อ/ขาย/รายจ่าย) = ✓ ใต้เลข · ไม่ครบ = จุดสี · ไม่มีปุ่มติ๊กในช่องวันแล้ว · ระบบไม่ตัดสินความครบให้ (พื้นเขียวเฉพาะ AY ยืนยันเอง)
  check('Buy + sell + expense present: ✓ under the number instead of dots, no button inside cell, no auto background', c10.all3 && !c10.buy && !c10.tick && !c10.done, c10);
  check('Presence only (purchase short of orders still counts as 3 kinds): ✓, not judged', c11.all3 && !c11.tick && !c11.done, c11);
  check('Expense only: yellow dot only', c12.exp && !c12.buy && !c12.sell && !c12.all3 && !c12.tick && !c12.done, c12);
  check('Buy + sell without expense: red + green dots, no ✓', c13.buy && c13.sell && !c13.exp && !c13.all3 && !c13.done, c13);
  check('Dots are small (< 5px)', c13.dotW > 0 && c13.dotW < 5, c13.dotW);

  const icon = await page.evaluate(() => ({ mon: document.getElementById('calIconMon').textContent, day: document.getElementById('calIconDay').textContent, iso: todayISO() }));
  const [iy, m, d] = icon.iso.split('-').map(Number);
  check('Header icon top band shows the 3-letter English MONTH of today (JAN, FEB …)', icon.mon === ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][m - 1], icon);
  check('Icon number is the real date today', icon.day === String(d), icon);

  await page.evaluate(() => { activityLogCache_ = [{ id: 'a1', ts: new Date(2026, 9, 5, 14, 7).getTime(), text: 'เพิ่มสาขา 99 ทดสอบ' }]; renderActivityFeed_(); });
  const feed = await page.evaluate(() => { const e = document.querySelector('#dashActivityFeed .dwtile-feed-time'); const day = document.querySelector('#dashActivityFeed .actfeed-day'); return e && { day: day && day.textContent, t: (e.querySelector('b.num')||{}).textContent, title: e.title }; });
  // รอบ 10: วันที่อยู่ที่ป้ายหัววัน (.actfeed-day) แล้ว — ชิปเวลาไม่มีไอคอนปฏิทินซ้ำ (ให้ข้อความอยู่บรรทัดเดียว)
  check('Latest-activity entry: day header 05/10/2026 + time 14:07 (full date in title)', feed && feed.day === '05/10/2026' && feed.t === '14:07' && feed.title === '05/10/2026 14:07', feed);

  const wd = await page.evaluate(() => ['2026-10-25','2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30','2026-10-31'].map(weekdayShortTH_));
  check('Weekday abbreviations Sun..Sat = อา จ อ พ พฤ ศ ส', JSON.stringify(wd) === JSON.stringify(['อา','จ','อ','พ','พฤ','ศ','ส']), wd);
  await page.evaluate(() => loadForDate('2026-10-26'));
  await page.waitForTimeout(600);
  const bar = await page.evaluate(() => ({ badge: document.getElementById('dwhWeekday').textContent, label: document.getElementById('dwhDateLabel').textContent }));
  check('Date bar badge shows the weekday of the selected date', bar.badge === 'จ' && bar.label === '26/10/2026 (จ)', bar);

  await finish(browser);
})();
