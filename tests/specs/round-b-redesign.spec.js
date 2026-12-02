const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ B (2/12) ส่วนที่เหลือหลัง #172 (ซื้อ/หัวจอ/น้ำแข็ง อยู่ใน comments-1202-purchases-roundA-fixes): หน้าบิล
// (การ์ดสรุป/ไม่มีสินค้า/ชุดควบคุมต้องตามโอน/เลขสาขาในกรอบเข้ม) • Brand fee 2 การ์ดคู่ • ของเหลือไทล์ + ไอคอนวันที่
// ทุกอย่างเป็นการแสดงผล/ตัวช่วยกรอก — ตัวเลขเงินเท่าเดิม ต้องไม่มีการเขียนข้อมูลจนกว่าจะกดบันทึกเอง
const T = '2026-11-20';
const CODES = ['00', '01', '02', '03', '04', '05', '06', '08'];
function buildStore() {
  const store = { rawLots: [] };
  const orders = {}; CODES.forEach((c, i) => { orders[c] = { p1: 2 + (i % 3), p3: 1 + (i % 2) }; });
  store['day:' + T] = mkDay({
    orders, billingPaid: { '01': { paid: true, paidDate: T, transferAmount: 1000, billedAmount: 1000 } },
    purchases: [
      { id: 'pu1', productId: 'p1', seller: 'มนต์', qty: 10, price: 150, extra: 20, sellableQty: 10, note: 'หมายเหตุทดสอบ ซื้อที่พี่ฝน', paid: false },
      { id: 'pu2', productId: 'p3', seller: 'ม๊ะก๊าด', qty: 5, price: 200, extra: 0, sellableQty: 5, note: '', paid: true },
    ],
    expenses: [{ id: 'e1', category: 'น้ำแข็ง', seller: '', note: '3', amount: 120, paid: true }],
  });
  return store;
}

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const open = async (vp = { width: 420, height: 900 }) => {
    const page = await openApp(browser, { store: buildStore(), date: T, viewport: vp });
    await page.route(/fonts\./, r => r.abort());
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    return page;
  };
  const wCount = page => page.evaluate(() => (window.__writes || []).length);
  const go = (page, tab, ms = 1800) => page.evaluate(async ([t, ms]) => { await switchTab(t); await new Promise(r => setTimeout(r, ms)); }, [tab, ms]);

  // ===== หน้าบิล =====
  {
    const page = await open();
    await go(page, 'billing', 2200);
    const b = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('#billingSummaryGrid .dash-metric.kpi')];
      const codes = [...document.querySelectorAll('#billingList .branchbill .bb-code')];
      const names = [...document.querySelectorAll('#billingList .branchbill .left .n')].map(x => x.textContent.trim());
      const ns = document.querySelector('#noStockCard .nostock-card');
      const seg = document.querySelectorAll('.out-seg .tab').length;
      return {
        nTiles: tiles.length, labels: tiles.map(t => t.querySelector('.dm-label').textContent.trim()), subs: tiles.map(t => t.querySelector('.kpi-sub').textContent.trim()),
        codeTxt: codes.slice(0, 3).map(c => c.textContent.trim()), codeBg: codes[0] && getComputedStyle(codes[0]).backgroundImage, namesNoSakha: names.every(n => !/^สาขา/.test(n)),
        ns: !!ns, nsChips: document.querySelectorAll('#noStockCard [data-nsall]').length, nsHeadTxt: ns ? ns.querySelector('.ns-head').textContent.replace(/\s+/g, ' ').trim() : '',
        seg, ids: ['outstandingBranchFilter', 'outstandingSortToggle', 'outstandingDateSortToggle', 'outSepOrderToggle', 'recheckModeToggle', 'outstandingLineMsgBtn', 'outstandingMonthInput', 'outstandingMonthToInput'].every(i => document.getElementById(i)),
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    check('Billing summary: 4 KPI tiles with sub-lines (paid today shows 1 บิล)', b.nTiles === 4 && /โอนเข้า/.test(b.labels[0]) && b.subs[0] === '1 บิล' && b.subs.every(s => s.length > 0), b);
    check('Bill rows: branch number in dark box, name without "สาขา" prefix', b.codeTxt.length === 3 && b.codeTxt[0] === '00' && /gradient/.test(b.codeBg || '') && b.namesNoSakha, b);
    check('No-stock card: header block + product chips grid, still tappable chips (data-nsall)', b.ns && b.nsChips >= 2 && /ไม่มีสินค้าวันนี้/.test(b.nsHeadTxt), b);
    check('Outstanding controls: segmented status/type filters, every original control id kept; no overflow', b.seg === 6 && b.ids && !b.overflow, b);
    check('Billing page redesign is display-only: no storage writes', (await wCount(page)) === 0, await wCount(page));
    await page.close();
  }

  // ===== Brand fee + ของเหลือ =====
  {
    const page = await open();
    await go(page, 'fee', 2000);
    const f = await page.evaluate(() => {
      const hero = document.querySelector('.fee-hero-total');
      const parts = [...document.querySelectorAll('.fee-part')].map(x => Math.round(x.getBoundingClientRect().top));
      return { sep: /แยกส่ง/.test(hero.textContent), note: document.getElementById('feeHeroNote').textContent.trim(), pair: parts.length === 2 && parts[0] === parts[1], total: document.getElementById('feeToday').textContent.trim(), ledgerIc: document.querySelectorAll('#monthLedger .dateic .calicon').length };
    });
    check('Brand fee: hero card no longer mentions separate-delivery, shows branch count + average; 2 part cards side by side', !f.sep && /สาขา/.test(f.note) && f.pair, f);
    await page.evaluate(async () => { const h = document.querySelector('.fee-month-card h3'); if (document.querySelector('.fee-month-card .card-body.collapsed')) h.click(); await new Promise(r => setTimeout(r, 1500)); });
    const led = await page.evaluate(() => document.querySelectorAll('#monthLedger .dateic .calicon').length);
    check('Monthly fee table: each date cell uses the calendar-icon date', led >= 20, led);
    await go(page, 'leftover', 2000);
    const l = await page.evaluate(() => ({
      inH: document.querySelectorAll('#leftoverInHeader .calicon').length, outH: document.querySelectorAll('#leftoverOutHeader .calicon').length, flag: document.querySelectorAll('#leftoverActiveDate .calicon').length,
      tiles: document.querySelectorAll('#leftoverOutForm .lo-item').length, inputs: document.querySelectorAll('#leftoverOutForm [data-lpid]').length,
      twoCol: (() => { const t = [...document.querySelectorAll('#leftoverOutForm .lo-item')].map(x => Math.round(x.getBoundingClientRect().top)); return t[0] === t[1] && t[2] > t[0]; })(),
      btns: ['saveLeftoverBtn', 'noLeftoverBtn', 'clearLeftoverBtn'].every(i => document.getElementById(i)), overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    check('Leftover: date headers use calendar icons, product inputs in 2-column pastel tiles, all buttons kept, no overflow', l.inH === 2 && l.outH === 2 && l.flag === 1 && l.tiles === l.inputs && l.tiles >= 6 && l.twoCol && l.btns && !l.overflow, l);
    check('Fee/Leftover redesign is display-only: no storage writes', (await wCount(page)) === 0, await wCount(page));
    await page.close();
  }

  await finish(browser);
})();
