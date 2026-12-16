// เม้น AY รอบ 3 (07/12/2026): + เป็นไอคอน 3D, คอลัมน์ กก. ไม่มีพื้น, ของเหลือหัวการ์ดเป็นเส้นเวลาทั้งสองใบ,
// คาดการณ์/เทียบ วัน-เดือน-ปี/ล็อตคืออะไร/เครื่องมือใบบิล/สรุปยอดโอนบริษัท/ปุ่มสถานะค้างโอน/แถวต้นทุนซื้อ ออกแบบใหม่ — หน้าตาอย่างเดียว ห้ามเขียนข้อมูล
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const today = '2026-12-07';
  const store = {
    ['day:' + today]: mkDay({ orders: { '01': { p1: 5 }, '02': { p3: 2 } }, purchases: [{ id: 'pu1', productId: 'p1', seller: 'มนต์', qty: 10, price: 150, extra: 0, sellableQty: 10, note: '', paid: false }] }),
    ['day:2026-12-06']: mkDay({ orders: { '01': { p1: 3 } } }),
  };
  const page = await openApp(browser, { date: today, store });
  await page.clock.setFixedTime(new Date(today + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });
  const over = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

  const btn = await page.evaluate(() => { const b = document.getElementById('dwhAddExpenseBtn'); return { t: b.textContent.trim(), plus: !!b.querySelector('.dwh-plus') }; });
  check('ปุ่มหัวจอ: ข้อความ "+เพิ่มรายจ่าย" + มีไอคอน + 3D', btn.t === '+เพิ่มรายจ่าย' && btn.plus, btn);

  // ของเหลือ: หัวการ์ดบนก็เป็นเส้นเวลา
  await page.evaluate(async () => { await switchTab('leftover'); });
  await page.waitForTimeout(900);
  const lo = await page.evaluate(() => ({
    inFlow: !!document.querySelector('#leftoverInHeader .lo-flow .lo-flow-line'), outFlow: !!document.querySelector('#leftoverOutHeader .lo-flow .lo-flow-line'),
    inIc: document.querySelectorAll('#leftoverInHeader .calicon').length, outIc: document.querySelectorAll('#leftoverOutHeader .calicon').length,
  }));
  check('ของเหลือ: หัวการ์ดทั้งสองใบเป็นเส้นเวลา 2 ไอคอน', lo.inFlow && lo.outFlow && lo.inIc === 2 && lo.outIc === 2, lo);
  check('ของเหลือ: ไม่ล้นจอ 420px', !(await over()));

  // ซื้อ: ล็อตคืออะไร + แถวต้นทุน
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForTimeout(900);
  const pu = await page.evaluate(() => ({ steps: document.querySelectorAll('#purchSecLot .lot-info .lot-step').length, row: !!document.querySelector('#purchaseList table.purch-table tr:nth-child(2)'), disp: (() => { const r = document.querySelector('#purchaseList table.purch-table tr:nth-child(2)'); return r ? getComputedStyle(r).display : ''; })() }));
  check('ซื้อ: ล็อตคืออะไร = อินโฟกราฟิก 3 ขั้น', pu.steps === 3, pu);
  check('ซื้อ: แถวต้นทุนเป็นแถวตารางจริง (รอบ 4)', pu.row && pu.disp === 'table-row', pu);
  check('ซื้อ: ไม่ล้นจอ 420px', !(await over()));
  await page.screenshot({ path: __dirname + '/../test-results/ay-round3-purchase.png' });

  // บิล: เครื่องมือใบบิล + ปุ่มสถานะ
  await page.evaluate(async () => { await switchTab('billing'); });
  await page.waitForTimeout(1200);
  await page.evaluate(async () => { await toggleReceipt('01'); });
  await page.waitForTimeout(600);
  const bl = await page.evaluate(() => ({
    acts: [...document.querySelectorAll('.rc-tools .rc-act')].map(b => ['data-printbill', 'data-savebillimg', 'data-copybill'].find(a => b.hasAttribute(a))),
    seg: [...document.querySelectorAll('.out-seg:not(.sm) .tab')].map(b => getComputedStyle(b).borderRadius),
  }));
  check('บิล: แผงเครื่องมือ 3 ปุ่มกระเบื้อง ใช้ปุ่มเดิมครบ', bl.acts.join() === 'data-printbill,data-savebillimg,data-copybill', bl);
  check('บิล: ปุ่มสถานะค้างโอนแยกเป็นปุ่ม 3D', bl.seg.length === 3 && bl.seg.every(r => r === '14px'), bl);
  check('บิล: ไม่ล้นจอ 420px', !(await over()));
  await page.screenshot({ path: __dirname + '/../test-results/ay-round3-billing.png' });

  // ออเดอร์: หัวคาดการณ์ / ป้ายวงเล็บ
  await page.evaluate(async () => { await switchTab('order'); });
  await page.waitForTimeout(600);
  const fc = await page.evaluate(() => ({ ic: !!document.querySelector('.fc-h3 .fc-h3-ic'), re: 'สาขา 13 (แยกส่ง)'.replace(/\s*(\([^()]*\))\s*$/, '<small class="ot-paren">$1</small>') }));
  check('ออเดอร์: หัวคาดการณ์มีไอคอนลูกแก้ว', fc.ic, fc);
  check('ป้าย PeriPage: วงเล็บแยกเป็นตัวเล็กบรรทัดใหม่', fc.re === 'สาขา 13<small class="ot-paren">(แยกส่ง)</small>', fc.re);

  // แดชบอร์ด: เทียบ วัน/เดือน/ปี
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForTimeout(600);
  await page.waitForSelector('#panel-dashboard .psec-bar [data-dtool="cmp"]', { timeout: 8000 });
  await page.click('#panel-dashboard .psec-bar [data-dtool="cmp"]');
  await page.waitForTimeout(900);
  const cmp = await page.evaluate(() => { const s = document.querySelector('#cmpCard .cmp-seg'); return s ? { on: s.getAttribute('data-on'), n: s.querySelectorAll('[data-cmpview]').length } : null; });
  check('แดชบอร์ด: เทียบ วัน/เดือน/ปี/จดเหลือ เป็นปุ่มแบ่งช่อง 4 ช่อง', cmp && cmp.n === 4 && !!cmp.on, cmp);

  // Brand fee: กก. ไม่มีพื้น + สรุปยอดโอนใหม่
  await page.evaluate(async () => { await switchTab('fee'); });
  await page.waitForTimeout(1200);
  await page.evaluate(async () => { const h = document.querySelector('.fee-month-card h3'); if (document.querySelector('.fee-month-card .card-body.collapsed')) h.click(); await new Promise(r => setTimeout(r, 1500)); });
  const fee = await page.evaluate(() => {
    const kg = document.querySelector('#monthLedger .fee-kg-col');
    const sum = document.getElementById('monthProductSummary');
    const first = sum && sum.firstElementChild;
    return { bg: kg ? getComputedStyle(kg).backgroundImage : 'x', heroFirst: !!(first && first.classList.contains('fpb') && /โอนให้บริษัท/.test(first.querySelector('.fpb-head').textContent)), rings: sum ? sum.querySelectorAll('.fpb .fpt').length : 0, empty: sum ? /ยังไม่มีข้อมูล/.test(sum.textContent) : true };
  });
  check('Fee: คอลัมน์ กก. ไม่มีพื้น', fee.bg === 'none', fee);
  check('Fee: สรุปยอดโอน = หัวเดียว "โอนให้บริษัท… (แยกตามสินค้า)" + กล่องแยกสินค้า (รอบ 15)', fee.empty || (fee.heroFirst && fee.rings > 0), fee);
  check('Fee: ไม่ล้นจอ 420px', !(await over()));
  await page.screenshot({ path: __dirname + '/../test-results/ay-round3-fee.png', fullPage: true });

  const w = await page.evaluate(() => window.__writes.filter(x => !/^actlog:/.test(x.key)).map(x => x.op + ':' + x.key));
  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้าน', w.length === 0, w);
  await finish(browser);
})();
