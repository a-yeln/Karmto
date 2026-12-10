// AY 10/12/2026 "ตัวสะกดเพี้ยน": ป้ายแถบหัวข้อลัดเคยตัด 9 ตัวอักษรตรงๆ → คำไทยขาดกลางคำ ("ข้อความส่", "📂 หมวดรายจ่")
// ตอนนี้ตัดที่รอยต่อคำเท่านั้น + ป้ายเฉพาะสำหรับ 📂 ที่ซ้ำกันในตั้งค่า — หน้าตาอย่างเดียว ห้ามเขียนข้อมูล
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const today = '2026-12-10';
  const store = { ['day:' + today]: mkDay({ orders: { '01': { p1: 5 }, '02': { p3: 2 } } }) };
  const page = await openApp(browser, { date: today, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(today + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });
  const chips = tab => page.evaluate(async t => { await switchTab(t); await new Promise(r => setTimeout(r, 900));
    return [...document.querySelectorAll('#panel-' + t + ' > .psec-bar[data-gsec] button')].map(b => b.textContent.trim()); }, tab);
  const st = await chips('settings');
  check('ตั้งค่า: 📂 สามใบมีป้ายครบคำ', ['📂 หมวดรายจ่าย', '📂 ประเภทหนี้', '📂 หมวดส่วนตัว'].every(x => st.includes(x)), st);
  const od = await chips('order');
  check('ออเดอร์: ป้าย 💬 ข้อความ ไม่ขาดกลางคำ', od.includes('💬 ข้อความ') && !od.some(x => x === 'ข้อความส่'), od);
  const short = await page.evaluate(() => [gsecShort_('หมวดรายจ่ายกิจการ'), gsecShort_('รายการสั้น'), gsecShort_('ข้อความส่งสาขาทั้งหมด')]);
  check('ตัวย่อตัดที่รอยต่อคำ', short[0] === 'หมวดรายจ่าย' && short[1] === 'รายการสั้น' && !/ส่$/.test(short[2]), short);
  const w = await page.evaluate(() => window.__writes.filter(x => !/^actlog:/.test(x.key)).map(x => x.op + ':' + x.key));
  check('ไม่เขียนข้อมูลร้าน', w.length === 0, w);
  await page.evaluate(async () => { await switchTab('settings'); });
  await page.screenshot({ path: __dirname + '/../test-results/gsec-label-no-cut.png' });
  await finish(browser);
})();
