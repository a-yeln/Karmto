// เม้น AY 13/12/2026 (รอบ 13 แดชบอร์ด "อ่านแก้เมิร์จ" — หน้าจำลองแดชบอร์ด):
// 🧭 วันนี้ = ชิปบนแถบหัวข้อ (ซ่อนจนกด) มีเลขแดงงานค้าง, ชิปเครื่องมือขึ้นก่อนหัวข้ออื่น, ไม่มีปุ่ม ✕
// "ยอดขายประมาณการ" → "ยอดขายวันนี้", การ์ดทำเอง/ซื้อ: แท็บ+วันที่อยู่แถวบน (ไม่มี ✕), ของเหลือ: เลขใหญ่ = ที่จดเอง
// หัวการ์ดกำไรรายวัน = แถบไล่สีมีลูกเล่น + แถบข้อมูลวันล่าสุด, วงแหวนรายปี = น้ำขึ้นลง
// หน้าตาอย่างเดียว — ต้องไม่มีการเขียนข้อมูล
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = { ['day:' + T]: mkDay({ orders: { '01': { p1: 3 } }, leftoverOut: { p1: 2, p2: 1 }, countLeft: { raw: {}, stock: { p1: 1.5 } } }) };
  const page = await openApp(browser, { date: T, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForSelector('.psec-bar .dtool-chip[data-dtool=today]', { timeout: 10000 });

  const a = await page.evaluate(() => {
    const bar = document.querySelector('.psec-bar'); const first = bar.firstElementChild;
    const cmd = document.getElementById('cmdCenter');
    return { first: first && first.getAttribute('data-dtool'), chips: [...bar.querySelectorAll('.dtool-chip')].map(c => c.getAttribute('data-dtool')).join(','),
      x: bar.querySelectorAll('.dtool-x').length, cmdShown: getComputedStyle(cmd).display !== 'none',
      lbl: [...document.querySelectorAll('.dm-label')].map(l => l.textContent).join('|') };
  });
  check('ชิป 🧭/ทำเอง-ซื้อ/ของเหลือ ขึ้นก่อนหัวข้ออื่น', a.first === 'today' && a.chips === 'today,cmp,left', a);
  check('ไม่มีปุ่ม ✕ บนชิป', a.x === 0, a);
  check('🧭 ซ่อนจนกด', a.cmdShown === false, a);
  check('ป้าย "ยอดขายวันนี้" ไม่มีคำว่าประมาณการ', /ยอดขายวันนี้/.test(a.lbl) && !/ประมาณการ/.test(a.lbl), a.lbl);

  await page.click('.psec-bar .dtool-chip[data-dtool=today]'); await page.waitForTimeout(500);
  check('กด 🧭 แล้วการ์ดโผล่', await page.evaluate(() => getComputedStyle(document.getElementById('cmdCenter')).display !== 'none'));

  await page.click('.psec-bar .dtool-chip[data-dtool=cmp]'); await page.waitForTimeout(1200);
  const c = await page.evaluate(() => {
    const el = document.getElementById('cmpCard');
    return { shown: getComputedStyle(el).display !== 'none', x: el.querySelectorAll('[data-cmpclose]').length,
      top: !!el.querySelector('.cmp-toprow .calmini'), cmd: getComputedStyle(document.getElementById('cmdCenter')).display !== 'none' };
  });
  check('ทำเอง/ซื้อ: โผล่ ไม่มี ✕ วันที่อยู่แถวบน', c.shown && c.x === 0 && c.top, c);
  check('เปิดเครื่องมือทีละอัน (🧭 ปิดเอง)', c.cmd === false, c);

  await page.click('.psec-bar .dtool-chip[data-dtool=left]'); await page.waitForTimeout(1500);
  const l = await page.evaluate(() => {
    const el = document.getElementById('dashLeftCard');
    return { x: el.querySelectorAll('[data-dlclose]').length, none: el.querySelectorAll('.dl-tile .dl-none').length, txt: el.textContent,
      big: [...el.querySelectorAll('.dl-col.cooked .dl-tile')].map(t => (t.querySelector('b.num,b.dl-none') || {}).textContent).join('|') };
  });
  check('ของเหลือ: ไม่มี ✕, เลขใหญ่ = ที่จดเอง, ยังไม่จด = "ยังไม่จด"', l.x === 0 && l.big === '1.5|ยังไม่จด' && /ที่จดเอง/.test(l.txt), { x: l.x, big: l.big });

  const p = await page.evaluate(() => {
    const h = document.querySelector('h3.h3-fx-pd'); const ring = document.querySelector('.yr-ring');
    return { pd: !!h && getComputedStyle(h, '::after').animationName, ring: ring ? ring.classList.contains('yr-water') : 'none' };
  });
  check('หัวกำไรรายวันมีลูกเล่น', p.pd === 'pdShine_', p);
  check('วงแหวนรายปีเป็นแบบน้ำ (ถ้ามีการ์ด)', p.ring === true || p.ring === 'none', p);
  await page.screenshot({ path: '/tmp/round13-dash-390.png' });

  check('ทั้งหมดนี้ไม่เขียนข้อมูล', await page.evaluate(() => window.__writes.filter(w => !/^(dayRevs|actlog:|activityLog)/.test(w.key)).length) === 0);
  await finish(browser);
})();
