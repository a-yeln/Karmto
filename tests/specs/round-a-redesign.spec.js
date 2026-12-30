const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ A (2/12): หัวจอ + แถบหัวข้อลัดทุกหน้า + Dashboard (การ์ด 6 ใบ/กำไร/ยอดขาย/เทรนด์/สาขาด่วน 1 บรรทัด) + กำไร-ขาดทุน
// (กราฟรายวันไม่มีปี, ไอคอนปฏิทินตัวย่อวันอังกฤษ, ตารางบรรทัดเดียว, ข้อความเดือนที่เลือกคนละสี) + Orders (กริด 6 ต่อแถว, ฟอร์มกระชับ)
// + ข้อความส่ง (พี่พัฒน์ขึ้นบรรทัดใหม่, ปุ่มรวม/ไม่รวมแยกส่งโชว์เฉพาะวันที่มีแยกส่ง) — ทุกอย่างเป็นการแสดงผล ต้องไม่มีการเขียนข้อมูล
const T = '2026-11-20';
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const CODES = ['00', '01', '02', '03', '04', '05', '06', '08', '09', '10', '11', '12', '13', '14'];
function buildStore(withSep) {
  const store = { rawLots: [] };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let back = 0; back <= 40; back++) {
    const iso = addDays(T, -back); const orders = {}, paid = {};
    CODES.forEach(c => { if (rnd() < 0.3) return; orders[c] = { p1: 1 + Math.floor(rnd() * 4), p3: 1 + Math.floor(rnd() * 3) }; if (rnd() < (back > 3 ? 0.97 : 0.4)) paid[c] = { paid: true, paidDate: addDays(iso, 1), transferAmount: 1000, billedAmount: 1000 }; });
    if (withSep && back === 0) orders['13S'] = { p1: 2 };
    store['day:' + iso] = mkDay({ orders, billingPaid: paid, purchases: [{ id: 'pu' + back, productId: 'p1', seller: 'มนต์', qty: 10, price: 150, extra: 0, sellableQty: 10, note: '', paid: back >= 2 }], expenses: [{ id: 'e' + back, category: 'น้ำแข็ง', seller: '', note: '', amount: 150, paid: true }], leftoverOut: back ? { p1: 1 } : {} });
  }
  return store;
}

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const open = async (store, vp = { width: 420, height: 900 }) => {
    const page = await openApp(browser, { store, date: T, viewport: vp });
    await page.route(/fonts\./, r => r.abort());
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    await page.evaluate(() => { try { localStorage.removeItem('karmto_debtMsgSep'); } catch (e) {} });
    return page;
  };
  const wCount = page => page.evaluate(() => (window.__writes || []).length);

  // ===== ข้อความส่ง =====
  {
    const page = await open(buildStore(false));
    await page.evaluate(async () => { await switchTab('order'); await renderMessages(); });
    const m = await page.evaluate(() => {
      const blk = tag => [...document.querySelectorAll('.msgblock')].find(e => e.querySelector('.tag.' + tag));
      const ph = blk('phat').querySelector('.msgtext').textContent.split('\n');
      return { ph, seg: !!blk('debt').querySelector('.msg-seg') };
    });
    check('Phat message: blank line after the date line, then ORDER line (Enter after date)', /^🚩พี่พัฒน์ /.test(m.ph[0]) && m.ph[1] === '' && /^ORDER /.test(m.ph[2]), m.ph);
    check('Debt message: no รวม/ไม่รวมแยกส่ง control on a day without separate branches', m.seg === false, m);
    await page.close();
  }
  {
    const page = await open(buildStore(true));
    await page.evaluate(async () => { const b = settings.branches.find(x => x.code === '13S'); if (b) b.separate = true; await switchTab('order'); msgSel_ = 'debt'; await renderMessages(); if (getComputedStyle(document.getElementById('msgCardBody')).display === 'none') document.getElementById('msgCardToggle').click(); document.querySelectorAll('[data-msgblocktoggle]').forEach(e => e.click()); });
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => { const seg = document.querySelector('.msg-seg'); if (!seg) return null; const bs = [...seg.querySelectorAll('button')]; const r = seg.getBoundingClientRect(); return { n: bs.length, txt: bs.map(b => b.textContent.replace(/\s+/g, ' ').trim()), on: bs.map(b => b.classList.contains('on')), badge: !!seg.querySelector('.ms-n'), h: Math.round(r.height), w: Math.round(r.width), minBtn: Math.min(...bs.map(b => b.getBoundingClientRect().height)) }; });
    check('Debt message: control shown on a day WITH separate branch — 2 buttons, +N badge, tap targets >= 38px', s && s.n === 2 && s.on[0] && !s.on[1] && s.badge && s.minBtn >= 38, s);
    await page.evaluate(() => { document.querySelector('[data-debtsep="0"]').click(); });
    await page.waitForTimeout(300);
    const t = await page.evaluate(() => [...document.querySelectorAll('.msgblock')].find(e => e.querySelector('.tag.debt')).querySelector('.msgtext').textContent);
    check('Debt message: "ไม่รวม" removes the separate block from the text', !/แยกส่ง/.test(t) && !/13S/.test(t), t);
    await page.close();
  }

  // ===== ไอคอนปฏิทิน (ตัวย่อวันอังกฤษ) =====
  {
    const page = await open(buildStore(false));
    const c = await page.evaluate(() => ({ sun: calIconHTML_('2026-11-22'), mon: calIconHTML_('2026-11-23'), wd: ['2026-11-22', '2026-11-23', '2026-11-28'].map(weekdayShortEN_), withDate: dateIconHTML_('2026-11-22') }));
    check('Calendar icon: top band = English weekday abbreviation (SUN/MON/SAT), big number = day, Sunday flagged', c.wd.join() === 'SUN,MON,SAT' && />SUN</.test(c.sun) && /sun/.test(c.sun) && />MON</.test(c.mon) && />22</.test(c.sun) && /22\/11\/2026/.test(c.withDate), c);
    await page.close();
  }

  // ===== Dashboard =====
  {
    const page = await open(buildStore(true));
    await page.evaluate(async () => { await switchTab('dashboard'); await new Promise(r => setTimeout(r, 2500)); });
    const d = await page.evaluate(() => {
      const ids = ['kpiBranchesSub', 'kpiCostSub', 'kpiFeeSub', 'kpiPaidSub', 'kpiPaySub', 'kpiUnpaidSub'];
      const kpi = [...document.querySelectorAll('.dwtile.kpi')];
      const r0 = kpi.map(k => Math.round(k.getBoundingClientRect().top));
      return {
        nKpi: kpi.length, subs: ids.map(i => document.getElementById(i).textContent.trim()), bars: ['kpiBranchesBar', 'kpiCostBar', 'kpiFeeBar', 'kpiPaidBar', 'kpiPayBar', 'kpiUnpaidBar'].map(i => document.getElementById(i).style.width),
        threePerRow: r0[0] === r0[1] && r0[1] === r0[2] && r0[3] === r0[4] && r0[4] === r0[5] && r0[3] > r0[0],
        spark: !!document.querySelector('#dashRevSpark polyline'), delta: !document.getElementById('dashRevDelta').hidden ? document.getElementById('dashRevDelta').textContent.trim() : '(hidden)',
        grad: getComputedStyle(document.getElementById('dashRevenueWide')).webkitTextFillColor,
        rows: [...document.querySelectorAll('#dashTopOutstanding tbody tr')].map(r => Math.round(r.getBoundingClientRect().height)),
        oldMcard: document.querySelectorAll('.dwtile-mcard-grid').length, mline: document.querySelectorAll('#dashTopOutstanding .dwtile-mline').length,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    check('Dashboard: 6 KPI tiles, 3 per row, each with sub-line + progress bar filled', d.nKpi === 6 && d.threePerRow && d.subs.every(s => s.length > 0 && s !== ' ') && d.bars.every(w => /%$/.test(w)), d);
    check('Dashboard: revenue tile has trend sparkline, "vs yesterday" chip and gradient number', d.spark && /จากเมื่อวาน|hidden/.test(d.delta) && /transparent|rgba\(0, 0, 0, 0\)/.test(d.grad), { spark: d.spark, delta: d.delta, grad: d.grad });
    check('Dashboard: outstanding branches = ONE line each on mobile (row height <= 56px, no old 3-line card)', d.mline > 0 && d.oldMcard === 0 && d.rows.every(h => h <= 56), d.rows);
    check('Dashboard: no horizontal overflow at 420px', !d.overflow, d.overflow);

    // กราฟกำไรรายวัน: ป้ายเดือนไม่มีปี + แตะแท่งแล้ววันที่เป็นไอคอนปฏิทิน
    await page.evaluate(() => { const hit = [...document.querySelectorAll('#profitDailyChart [data-pdi]')].pop(); hit.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    const p = await page.evaluate(() => ({ months: [...document.querySelectorAll('#profitDailyChart .pd-month')].map(t => t.textContent.trim()), info: document.getElementById('pdInfo').innerHTML, ic: document.querySelector('#pdInfo .calicon b') && document.querySelector('#pdInfo .calicon b').textContent }));
    check('Daily profit chart: month labels have no year; tapped date shows calendar icon with weekday abbreviation', p.months.length > 0 && p.months.every(m => /^[A-Z][a-z]{2}$/.test(m)) && /^(SUN|MON|TUE|WED|THU|FRI|SAT)$/.test(p.ic || ''), p);

    // P&L รายเดือน: ตารางบรรทัดเดียว + ไล่สีเส้นกราฟ
    await page.evaluate(async () => { const m = document.getElementById('plMonthInput'); m.value = '2026-11'; m.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 2000)); });
    const pl = await page.evaluate(() => ({
      rowH: [...document.querySelectorAll('#plSummary .pl-table tr')].map(r => Math.round(r.getBoundingClientRect().height)),
      ws: getComputedStyle(document.querySelector('#plSummary .pl-table td:not(.num)')).whiteSpace,
      lineStroke: (document.querySelector('#plSummary svg polyline.km-line') || {}).getAttribute ? document.querySelector('#plSummary svg polyline.km-line').getAttribute('stroke') : '',
      kpi: document.querySelectorAll('#plSummary .dash-metric.kpi').length, overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    check('P&L monthly: table labels one line (nowrap, every row <= 40px), gradient strokes, 4 KPI cards, no overflow', pl.ws === 'nowrap' && pl.rowH.every(h => h <= 40) && /url\(#pl/.test(pl.lineStroke) && pl.kpi === 4 && !pl.overflow, pl);

    // สรุปปี: ข้อความเดือนที่เลือกแยกสี
    await page.evaluate(async () => { const h = document.querySelector('.yr-card h3'); if (h && document.querySelector('.yr-card .card-body.collapsed')) h.click(); await new Promise(r => setTimeout(r, 2500)); const r = document.querySelector('.yr-card [data-monthidx="9"]'); if (r) r.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    const y = await page.evaluate(() => { const sp = [...document.querySelectorAll('.yr-sel > span')]; return { n: sp.length, bg: sp.map(s => getComputedStyle(s).backgroundColor), txt: sp.map(s => s.textContent.trim()) }; });
    check('Year summary: selected-month text = 3 separate coloured pills (month / profit / revenue), all different colours', y.n === 3 && new Set(y.bg).size === 3, y);
    check('Dashboard/P&L/year are display-only: no storage writes', (await wCount(page)) === 0, await wCount(page));
    await page.close();
  }

  // ===== แถบหัวข้อลัดทุกหน้า =====
  {
    const page = await open(buildStore(false));
    const res = {};
    for (const tab of ['dashboard', 'order', 'leftover', 'fee', 'billing', 'debts', 'personal', 'settings']) {
      await page.evaluate(async t => { await switchTab(t); await new Promise(r => setTimeout(r, 2200)); }, tab);
      res[tab] = await page.evaluate(t => { const bar = document.querySelector('#panel-' + t + ' > .psec-bar[data-gsec]'); return bar && !bar.hidden ? { n: bar.querySelectorAll('button').length, sticky: getComputedStyle(bar).position, labels: [...bar.querySelectorAll('button')].map(b => b.textContent).slice(0, 4) } : null; }, tab);
    }
    check('Section shortcut bar present (>= 3 chips, sticky) on dashboard/order/leftover/fee/billing/debts/personal/settings', Object.values(res).every(r => r && r.n >= 3 && r.sticky === 'sticky'), res);
    const purch = await page.evaluate(async () => { await switchTab('purchase'); await new Promise(r => setTimeout(r, 1500)); return { own: !!document.getElementById('purchSecBar'), generic: !!document.querySelector('#panel-purchase > .psec-bar[data-gsec]') }; });
    check('Purchase page keeps its own bar only (no duplicate generic bar)', purch.own && !purch.generic, purch);
    // แตะชิปกลางๆ ของหน้าสั่งของ → เลื่อนไปการ์ดนั้นใต้หัวตรึง ชิปติดสีเลือก; แตะชิปสุดท้าย (หน้าเลื่อนไม่ถึงบน) → ชิปยังติดสีเลือก
    const tap = await page.evaluate(async () => {
      await switchTab('order'); await new Promise(r => setTimeout(r, 2000));
      const bar = document.querySelector('#panel-order > .psec-bar[data-gsec]'); const btns = [...bar.querySelectorAll('button')];
      const mid = btns[2]; mid.click(); await new Promise(r => setTimeout(r, 1400));
      const card = bar._cards[2]; const wrap = document.getElementById('dwhStickyWrap').getBoundingClientRect();
      const out = { label: mid.textContent, on: mid.classList.contains('on'), cardTop: Math.round(card.getBoundingClientRect().top), wrapBottom: Math.round(wrap.bottom) };
      const last = btns[btns.length - 1]; last.click(); await new Promise(r => setTimeout(r, 1800));
      out.lastOn = last.classList.contains('on') && btns.filter(b => b.classList.contains('on')).length === 1;
      return out;
    });
    check('Tapping a chip scrolls its card just under the sticky header and highlights the chip (last chip stays highlighted at page end)', tap.on && tap.lastOn && tap.cardTop >= tap.wrapBottom - 2 && tap.cardTop < tap.wrapBottom + 140, tap);
    await page.close();
  }

  // ===== หัวจอ =====
  {
    const page = await open(buildStore(false));
    const h = await page.evaluate(async () => {
      await switchTab('billing'); await new Promise(r => setTimeout(r, 1200));
      const t = document.getElementById('dwhTitle'), add = document.getElementById('dwhAddExpenseBtn'), chip = document.getElementById('dwhTodayBtn');
      return { title: t.textContent, full: t.scrollWidth <= t.clientWidth + 1, addW: Math.round(add.getBoundingClientRect().width), chipW: Math.round(chip.getBoundingClientRect().width), addText: add.textContent.replace(/\s+/g, ' ').trim(), sub: getComputedStyle(document.querySelector('.dwh-titles p')).display };
    });
    check('Header at 420px: long page title shown in full (no ellipsis), side buttons compact, text kept in DOM', /Billing/.test(h.title) && h.full && h.addW <= 44 && h.chipW <= 48 && /เพิ่ม\s*รายจ่าย/.test(h.addText) && h.sub === 'none', h);
    await page.close();
  }

  // ===== Orders: กริดสาขา + ฟอร์มกระชับ =====
  {
    const page = await open(buildStore(false));
    const o = await page.evaluate(async () => {
      await switchTab('order'); await new Promise(r => setTimeout(r, 1500));
      const chips = [...document.querySelectorAll('#branchGrid .bgc-page.p1 .bg-chip')].map(c => c.getBoundingClientRect());
      const firstRow = chips.filter(r => Math.abs(r.top - chips[0].top) < 3).length;
      document.querySelector('#branchGrid [data-bgcode="02"]').click(); await new Promise(r => setTimeout(r, 600));
      const form = document.getElementById('orderFormCard').getBoundingClientRect();
      const inputs = [...document.querySelectorAll('#productInputs .prodinput')].map(i => Math.round(i.getBoundingClientRect().top));
      return { firstRow, minH: Math.round(Math.min(...chips.map(r => r.height))), minW: Math.round(Math.min(...chips.map(r => r.width))), gridH: Math.round(document.getElementById('branchGridCard').getBoundingClientRect().height), formH: Math.round(form.height), perRow: inputs.filter(t => Math.abs(t - inputs[0]) < 4).length, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    check('Branch grid: 6 chips per row on mobile, tap target >= 44px high', o.firstRow === 6 && o.minH >= 44 && o.minW >= 36, o);
    check('Order form card (numpad 1C+): 7 products in one row, whole card fits a phone screen (<= 610px), no overflow', o.perRow === 7 && o.formH <= 610 && !o.overflow, o);
    check('Orders page is display-only: no storage writes', (await wCount(page)) === 0, await wCount(page));
    await page.close();
  }

  // ===== ทุกธีม: ไม่ล้นจอ 420px =====
  {
    const page = await open(buildStore(true));
    const bad = [];
    for (const [th, mode] of [['', ''], ['mermaid', 'full'], ['sea', 'full'], ['neon', 'full'], ['sea', 'color']]) {
      await page.evaluate(([th, mode]) => { const r = document.documentElement; if (th) { r.setAttribute('data-theme', th); r.setAttribute('data-tmode', mode); } else { r.removeAttribute('data-theme'); r.setAttribute('data-tmode', 'full'); } }, [th, mode]);
      for (const tab of ['dashboard', 'order', 'billing']) {
        await page.evaluate(async t => { await switchTab(t); await new Promise(r => setTimeout(r, 1800)); }, tab);
        const ov = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        if (ov) bad.push((th || 'macaron') + '/' + mode + ':' + tab);
      }
    }
    check('No horizontal overflow at 420px on dashboard/order/billing in every theme', bad.length === 0, bad);
    await page.close();
  }

  await finish(browser);
})();
