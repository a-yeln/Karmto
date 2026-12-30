const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// เม้น 2/12 (กลุ่ม 1 = ต่อรอบ A, กลุ่ม 2 = หน้า Purchases) — ทั้งหมดเป็นการแสดงผล/จัดฟอร์ม ไม่เปลี่ยนสูตรเงิน:
//  หัวจอบรรทัดเดียว • คำอธิบายกำไรบรรทัดเดียว + แถบพาสเทลไล่สีไม่ตัดเส้น • พายไล่เฉด • "vs เดือนก่อน" ต่อท้ายหัวข้อ
//  ป้าย PeriPage ไม่ล้น • ข้อความม๊ะก๊าดไม่มีคำว่าแยกส่ง • เดือนสรุปต้นทุนบนบรรทัดหัวข้อ • ฟอร์มของขาด/ล็อตกระชับ
//  น้ำแข็ง: ช่องจำนวนถุง (1–5/พิมพ์เอง) • หมายเหตุใต้รายการซื้อพับไว้เสมอ • รายการซื้อเป็นการ์ด • ปุ่มช่วยบิล 2 ปุ่มใหม่
const T = '2026-11-20';
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const store = { rawLots: [] };
  for (let back = 0; back <= 25; back++) {
    const iso = addDays(T, -back);
    store['day:' + iso] = mkDay({
      orders: { '01': { p1: 3, p2: 2 }, '02': { p1: 2 }, '13S': { p1: 2, p3: 4 }, '21': { p1: 1, p3: 2 } },
      billingPaid: { '01': { paid: true, paidDate: addDays(iso, 1), transferAmount: 1000, billedAmount: 1000 } },
      purchases: back === 0 ? [{ id: 'pu1', productId: 'p1', seller: 'มนต์', qty: 10, price: 200, extra: 0, sellableQty: 10, note: '', paid: false }, { id: 'pu2', productId: 'p3', seller: 'ม๊ะก๊าด', qty: 5, price: 180, extra: 0, sellableQty: 5, note: 'หมายเหตุทดสอบ', paid: true }] : [],
      expenses: [{ id: 'e' + back, category: 'น้ำแข็ง', seller: '', note: '', amount: 150, paid: true }],
    });
  }
  const open = async () => {
    const page = await openApp(browser, { store, date: T, viewport: { width: 420, height: 900 } });
    await page.route(/fonts\./, r => r.abort());
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    return page;
  };
  const writes = page => page.evaluate(() => (window.__writes || []).length);

  // ===== หัวจอ: บรรทัดเดียว =====
  {
    const page = await open();
    const h = await page.evaluate(async () => {
      updateWeekdayBadge_(currentDate); await switchTab('dashboard'); await new Promise(r => setTimeout(r, 1200));
      const t = document.getElementById('dwhTitle').getBoundingClientRect(), d = document.querySelector('.dwh-datenav').getBoundingClientRect(), a = document.getElementById('dwhAddExpenseBtn').getBoundingClientRect(), s = document.getElementById('dwhDateShort');
      const wrap = document.getElementById('dwhStickyWrap').getBoundingClientRect(), hdr = document.querySelector('.dash-wide-header').getBoundingClientRect();
      const inp = document.getElementById('dwhDateInput');
      return { tTop: Math.round(t.top), dTop: Math.round(d.top), aTop: Math.round(a.top), titleBeforeDate: t.right <= d.left + 1, dateBeforeAdd: d.right <= a.left + 1, short: s.textContent, shortShown: getComputedStyle(s).display !== 'none', hdrH: Math.round(hdr.height), inputOpacity: getComputedStyle(inp).opacity, inputCovers: Math.abs(inp.getBoundingClientRect().width - s.getBoundingClientRect().width) < 6, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    check('Header (mobile): title • date • ➕ • 🦐 on ONE line (same top row, date between title and add-expense), short date dd/mm/yy shown', Math.abs(h.tTop - h.dTop) < 40 && h.titleBeforeDate && h.dateBeforeAdd && h.short === '20/11/26' && h.shortShown && h.hdrH <= 60 && !h.overflow, h);
    check('Header: native date input still there (transparent overlay on the short date → tap opens picker)', h.inputOpacity === '0' && h.inputCovers, h);

    // ===== Dashboard: คำอธิบายกำไรบรรทัดเดียว + แถบไล่สี =====
    await page.evaluate(async () => { await switchTab('dashboard'); await new Promise(r => setTimeout(r, 2500)); });
    const d = await page.evaluate(() => {
      const legs = [...document.querySelectorAll('#dashCostBreakdownWide .pf2-leg')];
      const bar = document.querySelector('#dashCostBreakdownWide .pf2-bar');
      // รอบ 7 (AY: ทำเป็นการ์ดคู่) — แต่ละรายการเป็นการ์ด 2×2 แล้ว: เช็คว่าข้อความไม่ล้น/ไม่ถูกตัดแทน "บรรทัดเดียว"
      const oneLine = legs.every(l => [...l.querySelectorAll('*')].every(c => c.scrollWidth <= c.clientWidth + 1 || getComputedStyle(c).display === 'inline'));
      return { n: legs.length, oneLine, rowH: legs.map(l => Math.round(l.getBoundingClientRect().height)), bg: bar.style.background || getComputedStyle(bar).backgroundImage, segs: bar.querySelectorAll('.pf2-seg').length, txt: legs[0].textContent.replace(/\s+/g, ' ').trim() };
    });
    check('Profit legend: 4 card pairs (round 7), text not cut, each card <= 64px', d.n === 4 && d.oneLine && d.rowH.every(h => h <= 64), d);
    check('Profit bar: one continuous pastel gradient (no per-segment cut lines), lighter pastel colours', /linear-gradient/.test(d.bg) && d.segs === 0 && /(156, 211, 243|9cd3f3)/i.test(d.bg), d.bg.slice(0, 160));

    // ===== P&L: vs เดือนก่อนต่อท้ายหัวข้อ + พายไล่เฉด + ฟอนต์ดรอปดาวน์ =====
    await page.evaluate(async () => { const m = document.getElementById('plMonthInput'); m.value = '2026-11'; m.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 2200)); });
    const pl = await page.evaluate(() => ({
      sub: document.getElementById('plVsPrev').textContent, inH3: !!document.querySelector('.pl-card h3 #plVsPrev'), oldHint: document.querySelector('#plSummary > .hint') && /เทียบกับเดือนก่อนหน้า/.test(document.querySelector('#plSummary > .hint').textContent),
      pie: [...document.querySelectorAll('#plSummary .km-donut path')].map(p => p.getAttribute('fill')), font: getComputedStyle(document.getElementById('plMonthInput')).fontFamily, yfont: getComputedStyle(document.getElementById('yearSummaryInput')).fontFamily,
    }));
    check('P&L: "vs Oct 2026" appended to the heading line; old separate hint line removed', pl.sub === '▲▼ เทียบกับ October 2026' && !pl.inH3 && !pl.oldHint, pl);
    check('P&L expense pie: every slice filled with a gradient (url(#…))', pl.pie.length >= 2 && pl.pie.every(f => /^url\(#pg\d+_\d+\)$/.test(f)), pl.pie);
    check('Month/year dropdowns use the chosen heading font (Noto Sans Thai first, AY 05/12/2026)', /^"?Noto Sans Thai/.test(pl.font) && /^"?Noto Sans Thai/.test(pl.yfont), { f: pl.font, y: pl.yfont });
    check('Display-only: no storage writes on dashboard/P&L', (await writes(page)) === 0, await writes(page));
    await page.close();
  }

  // ===== ป้าย PeriPage ไม่ล้น + ข้อความม๊ะก๊าด =====
  {
    const page = await open();
    await page.evaluate(() => { const b = settings.branches.find(x => x.code === '13S'); if (b) b.separate = true; });
    const res = await page.evaluate(async () => {
      await switchTab('order'); renderOrderList(); await new Promise(r => setTimeout(r, 700));
      const out = {};
      for (const c of ['21', '13S', '01', '02']) {
        const bt = document.querySelector('[data-printticket="' + c + '"]'); if (!bt) { out[c] = 'no-btn'; continue; }
        bt.click(); await new Promise(r => setTimeout(r, 400));
        const t = document.querySelector('.oticket-prev .orderticket'); if (!t) { out[c] = 'no-ticket'; continue; }
        const tr = t.getBoundingClientRect();
        out[c] = [...t.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > tr.right - 4 || r.left < tr.left + 4); }).length;
      }
      await renderMessages();
      const mk = [...document.querySelectorAll('.msgblock')].find(e => e.querySelector('.tag.mahkard')).querySelector('.msgtext').textContent;
      return { out, mk };
    });
    check('PeriPage ticket preview: nothing overflows the ticket frame for 21, 13S (long code), 01, 02', Object.values(res.out).every(v => v === 0), res.out);
    check('Mahkard message: the word "แยกส่ง" is gone (separate branch just listed last)', !/แยกส่ง/.test(res.mk) && /13S : 4/.test(res.mk), res.mk);
    await page.close();
  }

  // ===== Purchases =====
  {
    const page = await open();
    await page.evaluate(async () => { await switchTab('purchase'); renderPurchaseList(); await new Promise(r => setTimeout(r, 1200)); });
    const m = await page.evaluate(() => {
      const sel = document.getElementById('purMonthInput'), h3 = sel.closest('h3'), t = h3.querySelector('.h3-t').getBoundingClientRect(), s = sel.getBoundingClientRect();
      return { tag: sel.tagName, inH3: !!h3, sameLine: Math.abs((t.top + t.height / 2) - (s.top + s.height / 2)) < 14, label: sel.options[sel.selectedIndex].textContent, hasNov: [...sel.options].some(o => o.value === '2026-11') };
    });
    check('Monthly cost summary: month dropdown on the heading line, English label (e.g. "Dec 2026")', m.tag === 'SELECT' && m.sameLine && /^[A-Z][a-z]{2} \d{4}$/.test(m.label) && m.hasNov, m);

    const note = await page.evaluate(() => { const d = document.querySelector('#purchaseList details.pu-notes'); return { exists: !!d, open: d && d.open, hintsInside: d ? d.querySelectorAll('.hint').length : 0, hintsOutside: document.querySelectorAll('#purchaseList > .hint').length }; });
    check('Purchase list: notes/explanations folded inside a closed ⓘ details (none shown loose)', note.exists && note.open === false && note.hintsInside === 3 && note.hintsOutside === 0, note);

    const cards = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#purchaseList table.purch-table tr')].filter(r => r.querySelector('td'));
      const hdr = document.querySelector('#purchaseList table.purch-table tr'); const r0 = rows[0].getBoundingClientRect();
      const tds = [...rows[0].children].map(td => td.getBoundingClientRect());
      return { n: rows.length, headerHidden: getComputedStyle(hdr).display === 'none', rowDisplay: getComputedStyle(rows[0]).display, h: Math.round(r0.height), inside: tds.every(t => t.left >= r0.left - 1 && t.right <= r0.right + 1), overflow: document.documentElement.scrollWidth > innerWidth, badgeVsActions: tds[6].right <= tds[7].left + 2 };
    });
    // AY เม้นรอบ 4 ("อยากได้เป็นตาราง"): มือถือเป็นตารางจริง หัวตารางโชว์ เลื่อนขวาในกรอบได้ หน้าไม่ล้น
    check('Purchase list = real table on mobile (header shown, table rows, scrolls inside its box, no page overflow)', cards.n === 2 && !cards.headerHidden && cards.rowDisplay === 'table-row' && !cards.overflow, cards);

    const btn = await page.evaluate(() => ['purchAddToStageBtn', 'customPurchToggleBtn'].map(id => { const b = document.getElementById(id), r = b.getBoundingClientRect(); return { id, w: Math.round(r.width), h: Math.round(r.height), txt: b.textContent.replace(/\s+/g, ' ').trim(), ic: !!b.querySelector('.pt-ic') }; }));
    check('Helper buttons redesigned: icon over short label, tap target >= 44px, text "ในบิล" / "อื่นๆ" (รอบ 14 ย่อชื่อ)', btn.every(b => b.h >= 44 && b.w >= 52 && b.ic) && /ในบิล/.test(btn[0].txt) && /อื่นๆ/.test(btn[1].txt), btn);

    // ฟอร์มของขาด / ล็อต: เปิดการ์ด แล้ววัด
    const forms = await page.evaluate(async () => {
      const open = card => { const h = card.querySelector('h3.collapsible'); if (h && !h.classList.contains('open')) h.click(); };
      open(document.getElementById('purchSecLot'));
      document.querySelector('[data-lottile=p4]').click(); // การ์ดล็อตแบบใหม่เริ่มว่าง แตะรูปสินค้า = เพิ่มแถว
      const sf = [...document.querySelectorAll('#panel-purchase .card')].find(c => c.textContent.includes('ของขาด/มูลค่า')); open(sf);
      await new Promise(r => setTimeout(r, 500));
      const g = document.querySelector('.sf-grid').getBoundingClientRect();
      const first = document.querySelector('.lf-row'), rowKids = [...first.children].filter(c => c.getBoundingClientRect().height > 10).map(c => { const r = c.getBoundingClientRect(); return Math.round(r.top + r.height / 2); });
      return { sfH: Math.round(sf.getBoundingClientRect().height), lotH: Math.round(document.getElementById('purchSecLot').getBoundingClientRect().height), sfCols: getComputedStyle(document.querySelector('.sf-grid')).gridTemplateColumns.split(' ').length, lotRowOneLine: Math.max(...rowKids) - Math.min(...rowKids) <= 3, ids: ['shortfallSeller', 'shortfallBranch', 'shortfallProduct', 'shortfallOrdered', 'shortfallReceived', 'shortfallValue', 'shortfallNote', 'lotSeller', 'lotBuyDate', 'lotSellerNote', 'lotTransportTotal', 'lotTransportPayee', 'lotNote', 'addLotBtn', 'addShortfallBtn'].every(i => !!document.getElementById(i)), overflow: document.documentElement.scrollWidth > innerWidth };
    });
    check('Shortfall form: 2-column grid, <= 430px tall (was ~560); lot form: item row (product • qty • price • ✕) on one line, <= 900px with number pad open (แบบ A ที่ AY เลือก); all field ids kept', forms.sfCols === 2 && forms.sfH <= 430 && forms.lotRowOneLine && forms.lotH <= 900 && forms.ids && !forms.overflow, forms);

    // น้ำแข็ง: ช่องจำนวนถุง
    const ice = await page.evaluate(async () => {
      const cat = document.getElementById('expCategory'), out = {};
      cat.value = 'น้ำแข็ง'; cat.dispatchEvent(new Event('change'));
      out.shown = document.getElementById('expIceField').style.display !== 'none'; out.noteHidden = document.getElementById('expNoteField').style.display === 'none';
      out.chips = [...document.querySelectorAll('#expIceField .ice-chips button')].map(b => b.textContent);
      out.dl = [...document.querySelectorAll('#expIceOpts option')].map(o => o.value);
      document.querySelector('#expIceField [data-ice="3"]').click(); out.afterChip = { note: document.getElementById('expNote').value, amt: document.getElementById('expAmount').value, on: document.querySelector('#expIceField [data-ice="3"]').classList.contains('on') };
      const q = document.getElementById('expIceQty'); q.value = '12'; q.dispatchEvent(new Event('input', { bubbles: true })); out.typed = { note: document.getElementById('expNote').value, amt: document.getElementById('expAmount').value, chipOn: !!document.querySelector('#expIceField .ice-chips button.on') };
      q.value = '1e999'; q.dispatchEvent(new Event('input', { bubbles: true })); out.huge = document.getElementById('expNote').value;
      q.value = '1000'; q.dispatchEvent(new Event('input', { bubbles: true })); out.over = document.getElementById('expNote').value;
      cat.selectedIndex = 1; cat.dispatchEvent(new Event('change'));
      document.getElementById('expNote').value = 'ค่าถุง'; cat.selectedIndex = 0; cat.dispatchEvent(new Event('change')); out.staleNote = document.getElementById('expNote').value;
      cat.selectedIndex = 1; cat.dispatchEvent(new Event('change')); out.back = { iceHidden: document.getElementById('expIceField').style.display === 'none', noteShown: document.getElementById('expNoteField').style.display !== 'none', q: q.value };
      return out;
    });
    check('Ice: choosing หมวด "น้ำแข็ง" shows a quantity field (chips 1–5 + datalist 1–5, typing any number works) — fills the amount with the EXISTING ฿40/bag rule', ice.shown && ice.noteHidden && ice.chips.join() === '1,2,3,4,5' && ice.dl.join() === '1,2,3,4,5' && ice.afterChip.note === '3' && ice.afterChip.amt === '120' && ice.afterChip.on && ice.typed.note === '12' && ice.huge === '' && ice.over === '' && ice.staleNote === '' && ice.typed.amt === '480' && !ice.typed.chipOn && ice.back.iceHidden && ice.back.noteShown && ice.back.q === '', ice);
    check('Purchases page changes are display-only: no storage writes', (await writes(page)) === 0, await writes(page));
    await page.close();
  }

  // ===== ไม่ล้นจอทุกธีม (หัวจอบรรทัดเดียว + หน้า Purchases) =====
  {
    const page = await open();
    const bad = [];
    for (const [th, mode] of [['', ''], ['mermaid', 'full'], ['sea', 'full'], ['neon', 'full'], ['sea', 'color']]) {
      await page.evaluate(([th, mode]) => { const r = document.documentElement; if (th) { r.setAttribute('data-theme', th); r.setAttribute('data-tmode', mode); } else { r.removeAttribute('data-theme'); r.setAttribute('data-tmode', 'full'); } }, [th, mode]);
      for (const tab of ['purchase', 'dashboard', 'billing', 'noti']) {
        const o = await page.evaluate(async t => { updateWeekdayBadge_(currentDate); await switchTab(t); await new Promise(r => setTimeout(r, 1500)); const ti = document.getElementById('dwhTitle'); return { ov: document.documentElement.scrollWidth > innerWidth, hdr: Math.round(document.getElementById('dwhStickyWrap').getBoundingClientRect().height) }; }, tab);
        if (o.ov) bad.push((th || 'macaron') + '/' + mode + ':' + tab);
      }
    }
    check('No horizontal overflow at 420px with the one-line header on purchase/dashboard/billing/noti in every theme', bad.length === 0, bad);
    await page.close();
  }

  await finish(browser);
})();
