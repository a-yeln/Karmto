// เม้น AY รอบ 2 (06/12/2026): ปุ่ม +เพิ่มรายจ่าย, ลบการ์ดวันที่หน้าของเหลือ, ไอคอนวันที่หลายจุด, ป้ายรหัสสาขาค้างโอน,
// เอาปุ่มสลับแยกส่งในบิลรายวันออก, คอลัมน์ กก. เด่น, ออกแบบใหม่ (คาดการณ์/อ่านรูป/รายจ่าย/จดสต๊อก/ทำเอง vs ซื้อ) — หน้าตาอย่างเดียว ห้ามเขียนข้อมูล
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const today = '2026-12-06';
  const store = { ['day:' + today]: mkDay({ orders: { '01': { p1: 5 }, '02': { p3: 2 } } }), ['day:2026-12-05']: mkDay({ orders: { '01': { p1: 3 } } }) };
  const page = await openApp(browser, { date: today, store });
  await page.clock.setFixedTime(new Date(today + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });

  const btn = await page.evaluate(() => document.getElementById('dwhAddExpenseBtn').textContent.trim());
  check('ปุ่มหัวจอเขียน "+เพิ่มรายจ่าย" ติดกัน', btn === '+เพิ่มรายจ่าย', btn);

  // D1 (รอบ 4 ย้ายเป็นแท็บบนแถบหัวข้อ): การ์ดตัวเทียบซ่อนอยู่ก่อน
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForSelector('#panel-dashboard .psec-bar [data-dtool="cmp"]', { timeout: 8000 });
  const fab = await page.evaluate(() => ({ hidden: getComputedStyle(document.getElementById('cmpCard')).display === 'none', chip: !!document.querySelector('#panel-dashboard .psec-bar [data-dtool="cmp"]') }));
  check('D1: ทำเอง vs ซื้อ ซ่อนอยู่หลังแท็บ 🧮', fab.hidden && fab.chip, fab);

  // ของเหลือ
  await page.evaluate(async () => { await switchTab('leftover'); });
  await page.waitForTimeout(900);
  const lo = await page.evaluate(() => ({
    flag: !!document.querySelector('#panel-leftover .lo-dateflag'),
    nav: [...document.querySelectorAll('#panel-leftover > .psec-bar button')].map(b => b.textContent),
    lotIc: document.querySelectorAll('#leftoverLotStockHeader .calicon').length, lotTxt: /ณ วันที่/.test(document.getElementById('leftoverLotStockHeader').textContent),
    flow: !!document.querySelector('#leftoverOutHeader .lo-flow'), outIc: document.querySelectorAll('#leftoverOutHeader .calicon').length,
    over: document.documentElement.scrollWidth > innerWidth,
  }));
  check('ของเหลือ: ไม่มีการ์ดวันที่แล้ว', !lo.flag, lo);
  check('ของเหลือ: แถบหัวข้อลัดไม่มีคำถูกตัด (ไม่มี "เหลือรับเ")', lo.nav.length >= 3 && lo.nav.every(t => !/เหลือรับเ$/.test(t)) && lo.nav.includes('📥 รับเข้า'), lo.nav);
  check('ของเหลือ: หัวล็อตคงเหลือใช้ไอคอนวันที่ ไม่มีข้อความ "ณ วันที่"', lo.lotIc === 1 && !lo.lotTxt, lo);
  check('ของเหลือ: หัวของเหลือต้องเก็บ = แถบไหล 2 ไอคอน', lo.flow && lo.outIc === 2 && !lo.over, lo);

  // บิล
  await page.evaluate(async () => { await switchTab('billing'); });
  await page.waitForTimeout(1200);
  const bl = await page.evaluate(() => ({
    tog: !!document.getElementById('billSepOrderToggle'),
    how: document.querySelectorAll('#noStockCard .ns-step').length,
    code: [...document.querySelectorAll('#outstandingList .otrow .ocode')].map(x => x.textContent),
    ic: document.querySelectorAll('#outstandingList .otrow .odate .calicon').length,
  }));
  check('บิล: ไม่มีปุ่มสลับแยกส่งในบิลรายวัน', !bl.tog, bl);
  check('บิล: ป้ายไม่มีสินค้าเป็นขั้นสั้นๆ 2 ชิป', bl.how === 2, bl);
  check('บิล: แถวค้างโอนมีป้ายรหัสสาขา + ไอคอนวันที่', bl.code.length > 0 && bl.code.length === bl.ic && bl.code.includes('01'), bl);

  // คาดการณ์
  await page.evaluate(async () => { await switchTab('order'); await renderOrderForecast_(); });
  const fc = await page.evaluate(() => ({ tiles: document.querySelectorAll('#forecastBody .fc-tile').length, table: !!document.querySelector('#forecastBody table'), txt: document.getElementById('forecastBody').textContent }));
  check('D3: คาดการณ์เป็นไทล์ (หรือข้อความไม่มีข้อมูล) ไม่ใช่ตาราง', !fc.table && (fc.tiles > 0 || /ยังไม่มีข้อมูล/.test(fc.txt)), fc);
  const ocr = await page.evaluate(() => !!document.querySelector('.ocr-card .ocr-drop[for="orderImageInput"]'));
  check('D2: อ่านรูปเป็นกล่องวางรูปใหญ่ ผูกกับช่องเลือกไฟล์เดิม', ocr);

  // หน้าต่างรายจ่าย: ช่องจำนวนเงินอยู่บนสุด
  const ex = await page.evaluate(() => { const f = [...document.querySelectorAll('#dashExpenseModalOverlay input, #dashExpenseModalOverlay select')].map(x => x.id); return f; });
  check('D4: หน้าต่างรายจ่าย ช่องจำนวนเงินมาก่อน ไอดีเดิมครบ', ex[0] === 'dashExpAmount' && ['dashExpDate', 'dashExpCategory', 'dashExpPayee', 'dashExpNote'].every(i => ex.includes(i)), ex);

  // จดสต๊อก หน้าแรก: ปุ่มช่วงลัดแค่เติมช่อง
  await page.evaluate(async () => { sfDraft = null; await switchTab('stockform'); });
  await page.waitForTimeout(800);
  const sf0 = await page.evaluate(() => document.querySelectorAll('[data-sfq]').length);
  check('D5: มีปุ่มช่วงลัด 4 ปุ่ม', sf0 === 4, sf0);
  if (sf0) {
    await page.click('[data-sfq]:nth-child(3)');
    const v = await page.evaluate(() => [document.getElementById('sfFromNew').value, document.getElementById('sfToNew').value, !!document.getElementById('sfStartBtn')]);
    check('D5: "เดือนนี้" เติม 01/12 → วันนี้ (ยังไม่เริ่มกรอกเอง)', v[0] === '2026-12-01' && v[1] === today && v[2], v);
  }

  // Brand fee: คอลัมน์ กก. เด่น
  await page.evaluate(async () => { await switchTab('fee'); });
  await page.waitForTimeout(1200);
  await page.evaluate(async () => { const h = document.querySelector('.fee-month-card h3'); if (document.querySelector('.fee-month-card .card-body.collapsed')) h.click(); await new Promise(r => setTimeout(r, 1500)); });
  const fee = await page.evaluate(() => ({ kg: document.querySelectorAll('#monthLedger .fee-kg-col').length, dateTxt: /\d\d\/\d\d\/\d{4}/.test([...document.querySelectorAll('#monthLedger tr td:first-child')].slice(0, 3).map(t => t.textContent).join(' ')) }));
  check('Fee: คอลัมน์ กก. มีคลาสเด่น + ช่องวันที่เหลือแค่ไอคอน', fee.kg > 20 && !fee.dateTxt, fee);

  const w = await page.evaluate(() => window.__writes.filter(x => !/^actlog:/.test(x.key)).map(x => x.op + ':' + x.key));
  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้าน', w.length === 0, w);
  await page.screenshot({ path: __dirname + '/../test-results/ay-round2-fee.png' });
  await finish(browser);
})();
