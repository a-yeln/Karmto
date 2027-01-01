const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// สินค้าสมนาคุณ: กรอกแค่จำนวน → บิลมีบรรทัด 0 บาท, ยอดเงิน/Fee ไม่เปลี่ยน, ยอดสั่งของ/สต๊อก/ต้นทุนต่อหน่วยนับรวม
const T = '2027-01-01', SHOT = process.env.SHOT_DIR;
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const errs = [], dlg = [];
  const page = await openApp(browser, { viewport: { width: 390, height: 844 }, date: T, store: {
    rawLots: [], 'day:2027-01-02': mkDay({}),
    ['day:' + T]: mkDay({
      orders: { '03': { p3: 2, custom: [{ name: 'คอหมึก', qty: 1, price: 0 }] }, '16': { p3: 10 }, '16T': { p3: 5, free: { p3: 2 } }, '04': { free: { p1: 3 } } },
      unitPrice: { '02': { p3: 300 } }, unitDiscount: { '02': { p3: 5 } },
      purchases: [{ id: 'a', productId: 'p3', qty: 39, sellableQty: 39, price: 100, seller: 'ม๊ะก๊าด', paid: false }],
    }),
  } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => { dlg.push(d.message()); d.accept(); });
  await page.evaluate(async () => {
    window.__noAfterSaveFlow = true;
    if (!branchByCode('16T')) settings.branches.push({ code: '16T', area: '', label: 'สาขา 16(แยกส่ง)', separate: true, rare: true });
    renderBranchSelect(); await switchTab('order'); openBranchForm_('02'); window.__writes = [];
  });
  await stripBanner(page);
  const shot = async (sel, n) => { if (SHOT) await (await page.$(sel)).screenshot({ path: path.join(SHOT, n + '.png') }); };
  const saved = () => page.waitForFunction(() => document.getElementById('orderFormCard').dataset.save.match(/^(saved|done)$/), null, { timeout: 8000 });
  const row = c => page.evaluate(c => JSON.parse(JSON.stringify(window.__store['day:' + currentDate].orders[c] || {})), c);

  await page.fill('.prodinput[data-pid="p3"]', '10');
  await page.click('#orderMoreBtn'); await page.click('#orderFreeBtn');
  await page.fill('[data-freepid="p3"]', '10');
  await page.fill('#freeOtherName', 'คอหมึก <b>');
  await page.click('[data-freedone]');
  check('กรอกชื่อแต่ไม่มีจำนวน: กล่องไม่พับ ข้อมูลไม่หาย', await page.isVisible('#freeOtherName') && await page.inputValue('#freeOtherName') === 'คอหมึก <b>');
  await page.click('#saveRowBtn'); await page.waitForTimeout(200);
  check('พิมพ์ค้างไว้ = บันทึกไม่ได้ (ไม่หายเงียบ)', (await page.evaluate(() => window.__writes.length)) === 0);
  await page.fill('#freeOtherQty', '10'); await page.fill('#orderFreeLabel', 'สนับสนุน <i>ปีใหม่ 2027');
  const ui = await page.evaluate(() => ({ ov: document.documentElement.scrollWidth <= innerWidth, cut: [...document.querySelectorAll('#orderFreeBox *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && e.tagName !== 'INPUT' && e.tagName !== 'KI-T').length, badge: document.querySelector('[data-optile="p3"]').dataset.free }));
  check('กล่องไม่ล้นจอ 390 และไทล์มีป้าย +10', ui.ov && ui.cut === 0 && ui.badge === '10', ui);
  await shot('#orderFormCard', 'free-form');
  await page.click('[data-freedone]');
  check('พับแล้วโชว์สรุป (escape ชื่อ) ไม่ปนกับสินค้าอื่นที่ขาย', /สนับสนุน <i>ปีใหม่ 2027: .*ตัดปาก 10 · 📦 คอหมึก <b> 10/.test(await page.textContent('#orderFreeBox')) && !(await page.textContent('#customItemsSection')).trim(), await page.textContent('#orderFreeBox'));
  await shot('#orderFormCard', 'free-form-closed');
  await page.click('#saveRowBtn'); await saved();
  const o = await row('02');
  const w = await page.evaluate(() => window.__writes.filter(x => /^day:/.test(x.key)).map(x => [x.op, (x.path || []).join('.')]));
  check('เขียนแถวออเดอร์ครั้งเดียวแบบ patch', JSON.stringify(w) === '[["patchField","orders.02"]]', w);
  check('เก็บแยกจากจำนวนขาย', o.p3 === 10 && o.free.p3 === 10 && Object.keys(o.free).length === 1 && o.custom.length === 1 && o.custom[0].free === true && o.custom[0].price === 0 && o.custom[0].qty === 10 && o.freeLabel === 'สนับสนุน <i>ปีใหม่ 2027', o);

  const m = await page.evaluate(async iso => {
    const d = dayData, r = computeReceiptData('02', iso, d), pr = computePairReceiptData_(['16', '16T'], iso, d), old = computeReceiptData('03', iso, d), P = priceOnDate('p3', iso);
    const ns = JSON.parse(JSON.stringify(d)); ns.noStock = { all: { p3: true }, branch: {} };
    const pl = await computePLBreakdown_(iso.slice(0, 7));
    await renderMessages();
    return { P, bill: branchBillAmount(d.orders['02'], iso, d, '02'), total: r.total, items: r.items.map(i => [i.p ? i.p.id : i.name, i.qty, i.amount, !!i.free]), disc: r.discLines.map(x => x.amount), text: receiptCopyText_(r, iso, 0),
      pair: pr.items.map(i => [i.p.id, i.qty, i.amount, !!i.free]), pairTotal: pr.total, pairText: receiptCopyText_(pr, iso, 0), old: old.items.map(i => [i.p ? i.p.id : i.name, i.qty, i.amount, !!i.free]), oldText: old.items.map(receiptItemText_),
      fee: computeFeeTotals(d.orders, d), tot: computeTotals(d.orders), paid: computeTotals(d.orders, true), ship: shippedTotals_(d, iso), nsShip: shippedTotals_(ns, iso), nsBill: computeReceiptData('02', iso, ns),
      pl: pl.prod.p3, plBr: pl.branches, sumBills: Object.keys(d.orders).reduce((s, c) => s + branchBillAmount(d.orders[c], iso, d, c), 0), has04: orderRowHasOrder_(d.orders['04']), bill04: branchBillAmount(d.orders['04'], iso, d, '04'),
      ticket: buildOrderTicketHTML('02', iso, d.orders['02']), msg: document.getElementById('messagesArea').textContent, eqL: orderRowsEqual_({ free: { p3: 1 }, freeLabel: 'ก' }, { free: { p3: 1 } }), eqL2: orderRowsEqual_({ free: { p3: 1 }, freeLabel: 'สมนาคุณ' }, { free: { p3: 1 } }), eq: orderRowsEqual_({ p3: 1, free: { p3: 1 } }, { p3: 1 }), html: buildReceiptCardHTML('02', iso, d) };
  }, T);
  check('ยอดบิล 10 กก. × 300 − 50 = 2,950 ของสมนาคุณไม่กระทบเงินและส่วนลด', m.bill === 2950 && m.total === 2950 && m.disc.join() === '50', m);
  check('บิล: บรรทัดสมนาคุณแยก 0 บาท ต่อจากบรรทัดขาย', JSON.stringify(m.items) === JSON.stringify([['p3', 10, 2950, false], ['p3', 10, 0, true], ['คอหมึก <b>', 10, 0, true]]), m.items);
  check('ข้อความคัดลอก + HTML (escape)', m.text.includes('กุ้งตัดปาก (สนับสนุน <i>ปีใหม่ 2027) = 0') && m.text.includes('คอหมึก <b> (สนับสนุน <i>ปีใหม่ 2027) = 0') && !m.html.includes('<i>ปีใหม่') && m.html.includes('สนับสนุน &lt;i&gt;ปีใหม่ 2027') && m.pairText.includes('(สมนาคุณ) = 0') && m.html.includes('คอหมึก &lt;b&gt;') && !m.html.includes('คอหมึก <b>'), m.text);
  check('บิลรวม 16+16T: ขายรวม 15 บรรทัดเดียว + สมนาคุณ 2 บรรทัดแยก', JSON.stringify(m.pair) === JSON.stringify([['p3', 15, 15 * m.P, false], ['p3', 2, 0, true]]) && m.pairTotal === 15 * m.P, m.pair);
  check('รายการ 0 บาทเดิมใน "สินค้าอื่น" เหมือนเดิมทุกอย่าง', JSON.stringify(m.old[1]) === JSON.stringify(['คอหมึก', 1, 0, false]) && m.oldText[1] === '1  คอหมึก  0 x 1 = 0', m.old);
  check('Brand fee ไม่นับ (02+03+16 = 22)', m.fee.p3 === 22 && m.fee.p1 === 0, m.fee);
  check('ยอดสั่งของ/ของออกจากร้านนับรวม (27 ขาย + 12 สมนาคุณ)', m.tot.p3 === 39 && m.paid.p3 === 27 && m.ship.p3 === 39 && m.ship.p1 === 3, [m.tot.p3, m.paid.p3, m.ship]);
  check('ไม่มีสินค้า = ของสมนาคุณไม่ถูกนับว่าส่ง และบิลบอกไม่มีสินค้า', m.nsShip.p3 === 0 && m.nsBill.items.filter(i => i.p).every(i => i.noStock) && m.nsBill.total === 0, m.nsShip);
  check('ข้อความม๊ะก๊าด: 02 = 20, 16T = 7, รวม 39', /02 : 20/.test(m.msg) && /16T : 7/.test(m.msg) && /รวมทั้งหมด 39 กก/.test(m.msg), m.msg.slice(0, 900));
  const b02 = m.plBr.find(b => b.code === '02');
  check('กำไร: ต้นทุน 3,900/39 = 100 ต่อ กก. สาขา 02 รับต้นทุน 20 กก.', m.pl.qty === 39 && m.pl.cost === 3900 && b02.rev === 2950 && Math.abs(b02.gross - 950) < 0.01, [m.pl, b02]);
  check('กำไร: ยอดขายรวมไม่เปลี่ยน + ต้นทุนแบ่งสาขารวมเท่าต้นทุนซื้อ', Math.abs(m.plBr.reduce((s, b) => s + b.rev, 0) - m.sumBills) < 0.01 && Math.abs(m.plBr.reduce((s, b) => s + b.rev - b.gross, 0) - 3900) < 0.01);
  check('สาขาที่มีแต่ของสมนาคุณ = มีออเดอร์ ยอด 0', m.has04 && m.bill04 === 0);
  check('ใบจัดของโชว์จำนวนรวมที่ต้องจัด', />20<span class="oti-unit">กก/.test(m.ticket));
  check('แก้เฉพาะข้อความ = ออเดอร์เปลี่ยน', m.eqL === false && m.eqL2 === true);
  check('แก้เฉพาะจำนวนสมนาคุณ = ถือว่าออเดอร์เปลี่ยน', m.eq === false);

  // แก้ไข: ค่าเดิมกลับมา ไม่ค้างเป็น "ยังไม่บันทึก", สลับแยกส่งแล้วกลับ ค่าที่พิมพ์ไม่หาย, บิลจ่ายแล้วถามก่อน
  await page.click('[data-ossedit]');
  check('เปิดแก้ไข: จำนวนกลับมาครบ ไม่ขึ้นยังไม่บันทึก', await page.evaluate(() => orderFree_.p3 === 10 && /2027/.test(orderFree_.label) && customItemsStaged.length === 1 && !orderFormDirty_()));
  await page.evaluate(() => openBranchForm_('16')); await page.click('#orderMoreBtn'); await page.click('#orderFreeBtn'); await page.fill('[data-freepid="p1"]', '1.5');
  check('พิมพ์แล้วขึ้นยังไม่บันทึก', await page.evaluate(() => orderFormDirty_()));
  await page.click('[data-sepside="sep"]'); const sep = await page.evaluate(() => JSON.stringify(orderFreeClean_()));
  await page.click('[data-sepside="main"]'); const back = await page.evaluate(() => JSON.stringify(orderFreeClean_()));
  check('สลับ 16 ↔ 16T: แต่ละฝั่งเป็นของตัวเอง', sep === '{"p3":2}' && back === '{"p1":1.5}', { sep, back });
  await page.evaluate(() => { window.__store['day:' + currentDate].billingPaid = { '16': { paidDate: currentDate } }; });
  await page.click('#saveRowBtn'); await saved();
  check('บิลจ่ายแล้ว: ถามยืนยันพร้อมรายการ ยอดเท่าเดิม', dlg.some(t => /จ่ายแล้ว/.test(t) && /สมนาคุณ/.test(t)) && (await row('16')).free.p1 === 1.5, dlg);

  await page.evaluate(async () => { await switchTab('billing'); }); await page.waitForSelector('#bb-02 [data-viewbill]');
  await page.click('#bb-02 [data-viewbill]');
  check('บนใบบิลจริงมี 2 บรรทัดสมนาคุณ', (await page.$$('#receiptcard-02 .r-free')).length === 2);
  await shot('#receiptcard-02', 'free-bill');
  for (const w of [360, 430, 768]) for (const th of ['', 'mermaid', 'sea', 'neon']) {
    await page.setViewportSize({ width: w, height: 844 });
    const r = await page.evaluate(async th => {
      if (th) document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
      await switchTab('order'); openBranchForm_('02'); orderFreeOpen_ = true; renderOrderFree_(); await new Promise(r => setTimeout(r, 250));
      return { ov: document.documentElement.scrollWidth <= innerWidth, cut: [...document.querySelectorAll('#orderFreeBox *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && e.tagName !== 'INPUT' && e.tagName !== 'KI-T').map(e => e.className) };
    }, th);
    check(`กล่องสมนาคุณไม่ล้น ${w}px ${th || 'macaron'}`, r.ov && !r.cut.length, r);
    if (w === 430) await shot('#orderFormCard', 'free-theme-' + (th || 'macaron'));
  }
  // กำไรโดยประมาณหน้าซื้อ: สมนาคุณ = รายได้ 0 ต้นทุนยังอยู่
  const est = await page.evaluate(async iso => {
    const k = 'day:' + iso, keep = JSON.stringify(window.__store[k]), P = priceOnDate('p3', iso), out = { P };
    const run = async (orders, purchases, extra) => { window.__store[k] = Object.assign(JSON.parse(keep), { orders, purchases, noStock: undefined }, extra || {}); await loadDay(iso); return computePurchaseMonth(iso.slice(0, 7)); };
    const buy = [{ id: 'a', productId: 'p3', qty: 30, sellableQty: 30, price: 100 }], neck = pr => [{ id: 'n', customName: 'คอหมึก', qty: 10, price: 50, customSellPrice: pr }];
    const fr = q => ({ '02': { p3: 10, free: { p3: q } } }), fo = { '02': { custom: [{ name: 'คอหมึก ', qty: 4, price: 0, free: true }] } };
    out.none = (await run({ '02': { p3: 10 } }, buy)).grandProfit;
    const a = await run(fr(10), buy); out.ten = a.grandProfit; out.row = a.byProduct.p3.profit; out.cost = a.grandTotal; out.sold = a.byProduct.p3.soldProfit;
    out.over = (await run(fr(50), buy)).grandProfit;
    out.noBuy = (await run(fr(10), [])).grandProfit;
    out.ns = (await run(fr(10), buy, { noStock: { all: { p3: true }, branch: {} } })).grandProfit;
    out.neckSell = (await run(fo, neck(80))).grandProfit; out.neckNo = (await run(fo, neck(null))).grandProfit;
    const odd = await run({ '02': { custom: ['__proto__', 'constructor'].map(name => ({ name, qty: 1, price: 0, free: true })) } }, ['__proto__', 'constructor'].map((customName, i) => ({ id: 'o' + i, customName, qty: 2, price: 50 })));
    out.odd = odd.grandProfit; out.clean = ({}).qty === undefined;
    const P7 = priceOnDate('p7', iso), y = await run({ '02': { p7: 5, free: { p7: 4 } } }, [{ id: 'y', productId: 'p7', qty: 2, sellableQty: 30, price: 150 }]);
    out.oyster = y.grandProfit === 26 * P7 - 300;
    const real = priceOnDate; priceOnDate = (pid, d) => d.endsWith('-01') ? 300 : 350; // ราคาขายเปลี่ยนกลางเดือน ให้หมด = ขาดทุนเท่าทุนพอดี
    const k2 = 'day:' + iso.slice(0, 8) + '02'; window.__store[k2] = Object.assign(JSON.parse(keep), { orders: fr(30), purchases: [] });
    try { await loadDay(iso.slice(0, 8) + '02'); out.mid = (await run({}, buy)).grandProfit; } finally { priceOnDate = real; window.__store[k2] = { orders: {}, purchases: [] }; await loadDay(iso.slice(0, 8) + '02'); }
    window.__store[k] = JSON.parse(keep); await loadDay(iso); return out;
  }, T);
  const base = 30 * (est.P - 100);
  check('กำไรโดยประมาณ: ให้ 10 กก. = หักรายได้ 10 กก. ต้นทุนเท่าเดิม', est.none === base && est.ten === base - 10 * est.P && est.row === est.ten && est.cost === 3000 && est.sold === base, est);
  check('กำไรโดยประมาณ: หักไม่เกินที่ซื้อ / ไม่มีซื้อ = 0 / ไม่มีสินค้า = ไม่หัก', est.over === -3000 && est.noBuy === 0 && est.ns === base, est);
  check('กำไรโดยประมาณ: คอหมึกสมนาคุณ (มี/ไม่มีราคาขาย)', est.neckSell === 300 - 320 && est.neckNo === -200, est);
  check('กำไรโดยประมาณ: ชื่อแปลกไม่ทำระบบเพี้ยน, หอยนางรมคิดเป็นกระปุก, ราคาเปลี่ยนกลางเดือน', est.odd === -100 && est.clean && est.oyster && est.mid === -3000, est);
  check('ไม่มี error บนหน้า', errs.length === 0, errs);
  await finish(browser);
})();
