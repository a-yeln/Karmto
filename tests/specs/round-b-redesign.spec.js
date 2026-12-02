const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ B (2/12): หัวจอบรรทัดเดียว • หน้าซื้อ (การ์ดรายการ/ปุ่มบิล-อื่นๆ/ฟอร์มล็อต/ของขาด/เดือนสรุป/น้ำแข็ง 1–5) • หน้าบิล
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

  // ===== หัวจอ: ชื่อหน้า + วันที่ + ปุ่ม + อยู่บรรทัดเดียว =====
  {
    const page = await open();
    const res = {};
    for (const tab of ['dashboard', 'billing', 'leftover', 'purchase']) {
      await go(page, tab, 1200);
      await page.evaluate(() => updateWeekdayBadge_(currentDate));
      res[tab] = await page.evaluate(() => {
        const r = s => document.querySelector(s).getBoundingClientRect();
        const t = r('.dwh-titles h2'), n = r('.dwh-datenav'), a = r('#dwhAddExpenseBtn'), c = r('#dwhTodayBtn'), h = r('.dash-wide-header');
        return { title: document.getElementById('dwhTitle').textContent.trim(), titleW: Math.round(t.width), sameRow: [n.top, a.top, c.top].every(v => Math.abs(v - t.top) < 30), order: t.left < n.left && n.left < a.left, h: Math.round(h.height), dateInput: getComputedStyle(document.getElementById('dwhDateInput')).display, overflow: document.documentElement.scrollWidth > innerWidth, dateLine: document.getElementById('dwhDateLabel').textContent.trim() };
      });
    }
    check('Header: title / date nav / + / chip share one row on every page at 420px (date nav sits between title and add-expense)', Object.values(res).every(x => x.sameRow && x.order && x.h <= 52), res);
    check('Header: full page title still readable (>=100px) and no horizontal overflow', Object.values(res).every(x => x.titleW >= 100 && !x.overflow), res);
    check('Header: full date still shown under the title on mobile', /20\/11\/2026/.test(res.billing.dateLine), res.billing.dateLine);
    await page.close();
  }

  // ===== หน้าซื้อ =====
  {
    const page = await open();
    await go(page, 'purchase');
    const p = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#purchaseList .pcard')];
      const note = document.querySelector('#purchaseList details.pl-note');
      return {
        n: cards.length, table: !!document.querySelector('#purchaseList table'), noteOpen: note ? note.open : null,
        noteTxt: note ? note.textContent.includes('หมายเหตุทดสอบ') : false, total: (document.querySelector('#purchaseList .pcard-total .feebig') || {}).textContent,
        costs: cards.map(c => c.querySelector('.pc-cost').textContent.trim()), btns: cards.map(c => [!!c.querySelector('[data-purchedit]'), !!c.querySelector('[data-purchdel]')]),
        overflow: document.documentElement.scrollWidth > innerWidth,
        hintGone: !/เช็คว่าที่เพิ่งกรอกไปถูกต้อง/.test(document.getElementById('purchaseList').closest('.card').textContent),
      };
    });
    check('Purchase list: one card per entry (no wide table), edit/delete buttons kept, notes folded closed', p.n === 2 && !p.table && p.noteOpen === false && p.noteTxt && p.btns.every(b => b[0] && b[1]), p);
    check('Purchase list: money numbers unchanged (฿1,520 = 10×150+20, ฿1,000, total ฿2,520), explanation text removed', p.costs[0] === '฿1,520' && p.costs[1] === '฿1,000' && p.total === '฿2,520' && p.hintGone, p);
    check('Purchase list: no horizontal overflow at 420px', !p.overflow, p.overflow);

    // ปุ่ม เพิ่มในบิล / อื่นๆ + ช่องหมายเหตุเต็มแถว
    await page.evaluate(() => { const h = document.querySelector('#purchSecBuy h3'); if (document.querySelector('#purchSecBuy .card-body.collapsed, #purchSecBuy.collapsed')) h.click(); });
    const b = await page.evaluate(() => {
      const st = document.getElementById('purchAddToStageBtn').getBoundingClientRect(), cu = document.getElementById('customPurchToggleBtn').getBoundingClientRect(), nf = document.getElementById('purchNote').getBoundingClientRect();
      return { sameRow: Math.abs(st.top - cu.top) < 4, noteFull: nf.width > 300, icons: document.querySelectorAll('#purchSecBuy .ptb-ic').length, txt: document.getElementById('purchAddToStageBtn').textContent.replace(/\s+/g, ' ').trim(), h: Math.round(st.height) };
    });
    check('Bill-helper buttons redesigned: two icon tiles side by side (>=38px tall), note field full width', b.sameRow && b.noteFull && b.icons === 2 && /เพิ่มในบิล/.test(b.txt) && b.h >= 38, b);

    // ฟอร์มล็อต: เปิดแล้วแถวสินค้า = ช่องเดียวบรรทัดเดียว, ไม่ยาว
    const lot = await page.evaluate(async () => {
      const card = document.getElementById('purchSecLot');
      const h = card.querySelector('h3'); if (card.querySelector('.card-body.collapsed') || card.classList.contains('collapsed') || card.querySelector('.lot-row2').offsetParent === null) h.click();
      await new Promise(r => setTimeout(r, 400));
      const it = document.querySelector('#lotItemRows .lot-item'); const kids = [...it.querySelectorAll('select,input,button')].filter(x => x.offsetParent !== null).map(x => Math.round(x.getBoundingClientRect().top));
      return { oneRow: new Set(kids).size === 1, nKids: kids.length, h: Math.round(card.getBoundingClientRect().height), ids: ['lotSeller', 'lotBuyDate', 'lotSellerNote', 'lotTransportTotal', 'lotTransportPayee', 'lotNote', 'addLotBtn', 'addLotItemRowBtn'].every(i => document.getElementById(i)), info: !!card.querySelector('details.lot-info') };
    });
    check('Lot form: product/qty/price on ONE row, all original ids kept, form <= 560px tall, long hint folded into ⓘ', lot.oneRow && lot.nKids >= 3 && lot.ids && lot.h <= 560 && lot.info, lot);
    await page.evaluate(() => document.getElementById('addLotItemRowBtn').click());
    const lot2 = await page.evaluate(() => ({ rows: document.querySelectorAll('#lotItemRows .lot-item').length, dels: document.querySelectorAll('#lotItemRows [data-lotrowdel]').length }));
    check('Lot form: adding a product adds one compact row with a delete button each', lot2.rows === 2 && lot2.dels === 2, lot2);

    // ของขาด: กระชับ
    const sf = await page.evaluate(async () => {
      const card = document.querySelector('.short-form'); const h = card.querySelector('h3'); if (card.querySelector('.lot-row2').offsetParent === null) h.click();
      await new Promise(r => setTimeout(r, 400));
      const r3 = [...card.querySelectorAll('.lot-row3 input')].map(i => Math.round(i.getBoundingClientRect().top));
      return { h: Math.round(card.getBoundingClientRect().height), three: new Set(r3).size === 1 && r3.length === 3, ids: ['shortfallSeller', 'shortfallBranch', 'shortfallProduct', 'shortfallOrdered', 'shortfallReceived', 'shortfallValue', 'shortfallNote', 'addShortfallBtn'].every(i => document.getElementById(i)) };
    });
    check('Shortfall form: ordered/received/value on one row, ids kept, form <= 520px tall', sf.three && sf.ids && sf.h <= 520, sf);

    // เดือนสรุปต้นทุน: ดรอปดาวน์อังกฤษบรรทัดเดียวกับหัวข้อ
    const m = await page.evaluate(async () => {
      const sel = document.getElementById('purMonthInput'); const h = sel.closest('h3').getBoundingClientRect(), s = sel.getBoundingClientRect();
      const first = sel.options[0].textContent; const before = sel.value;
      sel.value = '2026-10'; sel.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 700));
      return { tag: sel.tagName, inH3: sel.closest('h3') !== null, sameLine: s.top >= h.top - 2 && s.bottom <= h.bottom + 2, eng: /^[A-Z][a-z]{2} \d{4}$/.test(first), before, after: sel.value, summary: document.getElementById('purMonthSummary').textContent.trim().length > 0 };
    });
    check('Monthly cost summary: month select is an English short-month dropdown on the heading line and still drives the summary', m.tag === 'SELECT' && m.inH3 && m.sameLine && m.eng && m.after === '2026-10' && m.summary, m);

    // น้ำแข็ง: ปุ่ม ▾ เลือก 1–5 พิมพ์เองได้ ยอดคำนวณเดิม ×40
    const ice = await page.evaluate(async () => {
      const cat = document.getElementById('expCategory'), note = document.getElementById('expNote'), amt = document.getElementById('expAmount');
      const btn = document.querySelector('#purchSecExp .ice-pick-btn'); const before = btn.hidden;
      cat.value = 'น้ำแข็ง'; cat.dispatchEvent(new Event('change'));
      const shown = !btn.hidden, label = note.closest('.field').querySelector('label').textContent.trim();
      btn.click(); const menu = document.querySelector('#purchSecExp .ice-pick-menu'); const opts = [...menu.querySelectorAll('button')].map(x => x.textContent);
      const open = !menu.hidden; menu.querySelector('[data-ice="3"]').click();
      const v3 = { note: note.value, amt: amt.value, closed: menu.hidden };
      note.value = '7'; note.dispatchEvent(new Event('input', { bubbles: true })); const v7 = amt.value;
      cat.value = 'ค่าแรง'; cat.dispatchEvent(new Event('change'));
      return { before, shown, label, opts, open, v3, v7, hiddenAgain: btn.hidden, labelBack: note.closest('.field').querySelector('label').textContent.trim() };
    });
    check('Ice expense: only for category น้ำแข็ง — ▾ menu 1–5, pick 3 → note 3 / ฿120 (×40), typing 7 → ฿280, hides again for other categories', ice.before === true && ice.shown && /จำนวน/.test(ice.label) && ice.opts.join() === '1,2,3,4,5' && ice.open && ice.v3.note === '3' && Number(ice.v3.amt) === 120 && ice.v3.closed && Number(ice.v7) === 280 && ice.hiddenAgain && ice.labelBack === 'รายละเอียด', ice);
    check('Purchases page redesign is display-only: no storage writes', (await wCount(page)) === 0, await wCount(page));
    await page.close();
  }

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
