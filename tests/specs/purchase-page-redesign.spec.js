const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// หน้า Purchases: แถบหัวข้อลัด (ซื้อ/ล็อต/รายจ่าย/บิล/สรุป), ฟอร์มซื้อกระชับพอดีจอ, เอาคำอธิบายออก,
// ฟอร์มรายจ่าย 2 คอลัมน์, รายการต้นทุนทั้งหมดแบบการ์ด, สรุปรายเดือนแบบแท่งไล่สี — ตัวเลข/สูตรเดิมไม่เปลี่ยน (แค่หน้าตา)
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-11-07';
  const store = { rawLots: [], ['day:' + T]: mkDay({
    purchases: [{ id: 'a', productId: 'p1', qty: 5, price: 100, sellableQty: 5, paid: false }, { id: 'b', productId: 'p2', qty: 3, price: 190, sellableQty: 3, paid: true }],
    expenses: [{ id: 'e1', category: 'ค่าแรง', amount: 700, seller: 'พี่พัฒน์/ตลาด', note: 'น้ำแข็ง', paid: false }],
  }) };
  const page = await openApp(browser, { store, date: T, viewport: { width: 420, height: 844 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { await switchTab('purchase'); window.__writes = []; });
  await page.waitForTimeout(600);

  await page.evaluate(() => setCardFoldByH3('บันทึกต้นทุนซื้อวันนี้', false)); // วันนี้มีรายการแล้ว การ์ดพับเองอัตโนมัติ — กางก่อนวัดขนาด
  await page.waitForTimeout(500);
  const bar = await page.evaluate(() => [...document.querySelectorAll('#purchSecBar [data-psec]')].map(b => [b.dataset.psec, !!document.getElementById(b.dataset.psec)]));
  check('Top pill bar has 6 main sections, each pointing to an existing card', bar.length === 6 && bar.every(x => x[1]), bar);
  const card = await page.evaluate(() => { const c = document.getElementById('purchSecBuy').getBoundingClientRect(); return { h: Math.round(c.height), w: Math.round(c.width) }; });
  check('Buy form card is compact (fits one 844px screen)', card.h < 640, card);
  const rows = await page.evaluate(() => { const t = id => Math.round(document.getElementById(id).getBoundingClientRect().top); return { prod: t('purchProduct'), seller: t('purchSeller'), qty: t('purchQty'), price: t('purchPrice'), extra: t('purchExtra'), sell: t('purchSellable') }; });
  // รอบ 7 (AY: ชื่อสินค้าหาย) — สินค้าเต็มแถว ผู้ขายแถวถัดไป
  check('Product tiles row, seller below; qty + price + extra + sellable share one row (รอบ 15 แบบ D)', rows.qty === rows.price && rows.price === rows.extra && rows.sell === rows.qty && rows.seller < rows.qty, rows);
  const txt = await page.evaluate(() => document.getElementById('panel-purchase').textContent);
  check('Descriptions removed (oyster note, "ซื้อวันต่อวัน" hint, expense subhint/footer)', !txt.includes('หอยนางรมซื้อเป็น กก.') && !txt.includes('ซื้อวันต่อวัน (ม๊ะก๊าด') && !txt.includes('ไม่ใช่การซื้อสินค้า') && !txt.includes('ดูและเปลี่ยนสถานะจ่าย/รอจ่ายได้ที่การ์ด'));

  // แถบลัด → เลื่อนไปการ์ดที่เลือก + ไฮไลต์ปุ่ม
  await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(400); // แถบลัดเล็กโผล่เมื่อเลื่อนผ่านทางลัดใหญ่
  await page.click('#purchSecBar [data-psec="purchSecExp"]');
  await page.waitForTimeout(900);
  const jump = await page.evaluate(() => ({ top: Math.round(document.getElementById('purchSecExp').getBoundingClientRect().top), on: document.querySelector('#purchSecBar .on').dataset.psec }));
  check('Tapping a pill scrolls that card to the top and highlights the pill', jump.top < 220 && jump.top > -10 && jump.on === 'purchSecExp', jump);

  const ex = await page.evaluate(() => { const t = id => Math.round(document.getElementById(id).getBoundingClientRect().top); return { cat: t('expCategory'), payee: t('expPayee'), note: t('expNote'), amt: t('expAmount'), btn: !!document.getElementById('addExpenseBtn') }; });
  check('Expense form: category + payee on one row, detail + amount on one row', ex.cat === ex.payee && ex.note === ex.amt && ex.btn, ex);

  // รายการต้นทุนทั้งหมด: การ์ดแถว + ปุ่มสลับสถานะเดิม (data-allexppay) ยังอยู่
  await page.evaluate(async () => { await renderAllExpenseList(); });
  const list = await page.evaluate(() => ({ rows: document.querySelectorAll('#allExpenseList .aex').length, cal: document.querySelectorAll('#allExpenseList .aex-cal').length, pay: document.querySelectorAll('#allExpenseList [data-allexppay]').length, sum: !!document.querySelector('#allExpenseList .aex-sum'), bad: document.querySelectorAll('#allExpenseList .aex').length ? [...document.querySelectorAll('#allExpenseList .aex')].map(e => e.className) : [] }));
  check('All-purchases list renders card rows with date badge, summary chips and the original pay toggle', list.rows >= 2 && list.cal === list.rows && list.pay === list.rows && list.sum, list);

  // สรุปรายเดือน: ตัวเลขตรงกับ computePurchaseMonth
  const m = await page.evaluate(async () => {
    document.getElementById('purMonthInput').value = '2026-11';
    await renderPurchMonthSummary();
    const r = await computePurchaseMonth('2026-11');
    return { items: document.querySelectorAll('#purMonthSummary .pm-item').length, hero: document.querySelector('#purMonthSummary .pm-hero-c b').textContent, expect: money(r.grandTotal), n: Object.keys(r.byProduct).length, bars: document.querySelectorAll('#purMonthSummary .pm-bar i').length, insight: !!document.querySelector('#purMonthSummary .pm-insight') };
  });
  check('Monthly summary: one gradient bar card per product, total equals computePurchaseMonth, insight line present', m.items === m.n && m.bars === m.n && m.hero === m.expect && m.insight, m);
  const w = await page.evaluate(() => window.__writes.length);
  check('Redesign writes nothing', w === 0, w);
  check('No horizontal overflow at 420px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await finish(browser);
})();
