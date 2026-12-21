const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// 20–21/12 AY: "การ์ดทุกจุดให้พอดีสายตา แยกคอมแนวนอน/มือถือแนวตั้ง" — หน้าตาอย่างเดียว ไม่แตะยอดเงิน ห้ามเขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const today = '2026-10-20';
  const orders = {}; ['00','01','02','03','04','05'].forEach((c, i) => { orders[c] = { p1: 2 + i, p2: 1, p3: 1, p4: 1, p5: 1, p6: 1, p7: 5 }; });
  const store = { ['day:2026-10-19']: mkDay({ orders: { '01': { p1: 3 } } }), ['day:' + today]: mkDay({ orders }) };
  const page = await openApp(browser, { store, date: today, viewport: { width: 1280, height: 900 } });
  await page.clock.setFixedTime(new Date(today + 'T10:00:00+07:00'));
  await page.evaluate(async d => { await loadForDate(d); }, today);
  const w0 = await page.evaluate(() => (window.__writes || []).length);

  // คอม: ปุ่ม PeriPage อยู่หัวการ์ด, รายการสาขา 2 คอลัมน์, ปุ่มเล็กมุมบน, ชื่อสาขาไม่ถูกตัด
  await page.evaluate(async () => { await switchTab('order'); });
  await page.waitForTimeout(700);
  const o = await page.evaluate(() => {
    const b = document.getElementById('saveAllOrderTicketsBtn'); const list = document.getElementById('orderList');
    const row = list.querySelector('.orow'); const nm = row && row.querySelector('.nm'); const ib = row && row.querySelector('.acts .iconbtn');
    return { inHead: !!(b && b.closest('h3')), cols: getComputedStyle(list).gridTemplateColumns.split(' ').length,
      btnH: ib ? Math.round(ib.getBoundingClientRect().height) : 0, nameCut: nm ? nm.scrollWidth > nm.clientWidth + 1 : true };
  });
  check('คอม: ปุ่ม PeriPage ทั้งหมด อยู่หัวการ์ด', o.inHead, o);
  check('คอม: รายการสาขาที่บันทึกแล้ว 2 คอลัมน์', o.cols === 2, o);
  check('ปุ่ม ✎/🏷️ เล็ก (≤26px) และชื่อสาขาไม่ถูกตัด', o.btnH > 0 && o.btnH <= 26 && !o.nameCut, o);

  // แดชบอร์ด: ตัวเลขเหนือแท่ง Brand fee + คอมมีการ์ดข้างกราฟ
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForTimeout(900);
  const d = await page.evaluate(() => {
    const c = document.querySelector('.dash-wide-bento > .dwtile.chart'); const r = c.getBoundingClientRect();
    const bento = document.querySelector('.dash-wide-bento').getBoundingClientRect();
    return { tbv: document.querySelectorAll('#dashTrend .tbv').length, halfW: r.width < bento.width * 0.6 };
  });
  check('แดชบอร์ด: ตัวเลขเหนือแท่งครบ 14 แท่ง', d.tbv === 14, d);
  check('คอม: กราฟ Brand fee ไม่เต็มจอ มีการ์ดขึ้นข้าง', d.halfW, d);

  // Fee รายเดือน: วันที่ยังไม่ถึงซ่อน + แถบเดือน
  await page.evaluate(async () => { await switchTab('fee'); document.getElementById('monthInput').value = '2026-10'; await renderMonthFee(); });
  await page.waitForTimeout(800);
  const f = await page.evaluate(() => ({ fut: document.querySelectorAll('#monthLedger tr.fee-future').length,
    shown: [...document.querySelectorAll('#monthLedger tr.fee-future')].filter(t => t.offsetParent).length,
    prog: (document.querySelector('.fee-mprog') || {}).textContent || '' }));
  check('Fee: วันที่ยังไม่ถึง (21–31 ต.ค.) ซ่อน 11 แถว', f.fut === 11 && f.shown === 0, f);
  check('Fee: แถบ "ผ่านไป 20/31 วัน"', /20\/31/.test(f.prog), f);

  // มือถือ: บิล = ไม่มีสินค้า 7 วงกลมแถวเดียวไม่มีชื่อ, ป้ายสรุปไม่มีใบห้อย
  await page.setViewportSize({ width: 430, height: 932 });
  await page.evaluate(async () => { await switchTab('billing'); });
  await page.waitForTimeout(1200);
  const b = await page.evaluate(() => {
    const chips = [...document.querySelectorAll('#noStockCard .nostock-chip.nsx')];
    const tops = new Set(chips.map(c => Math.round(c.getBoundingClientRect().top)));
    const names = chips.filter(c => { const n = c.querySelector('.nsx-n'); return n && n.offsetParent; }).length;
    const g = document.getElementById('billingSummaryGrid'); const ms = [...g.children]; const hero = ms[3];
    return { n: chips.length, rows: tops.size, names, heroFull: hero && Math.abs(hero.getBoundingClientRect().width - g.getBoundingClientRect().width) < 4 };
  });
  check('มือถือ: ไม่มีสินค้า = วงกลม 7 อัน แถวเดียว ไม่มีชื่อ', b.n === 7 && b.rows === 1 && b.names === 0, b);
  check('มือถือ: ยอดค้างโอนรวมใบเด่นเต็มแถว (ไม่มีใบห้อย)', b.heroFull, b);

  // มือถือ: ตารางต้นทุนซื้อพอดีจอ ไม่ต้องเลื่อนข้าง
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForTimeout(1200);
  const pt = await page.evaluate(() => { const s = document.querySelector('#purchaseList .scrollx'); return s ? { sw: s.scrollWidth, cw: s.clientWidth } : null; });
  check('มือถือ: ตารางต้นทุนซื้อวันนี้ไม่ล้นข้าง', !pt || pt.sw <= pt.cw + 2, pt);

  check('ไม่มีการเขียนข้อมูลจากการแค่เปิดดู', await page.evaluate(n => (window.__writes || []).length === n, w0));
  await finish(browser);
})();
