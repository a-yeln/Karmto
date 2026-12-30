const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ฟอร์มจดสต๊อก PR1 — แถวซื้อสด: ช่อง "ค่าใช้จ่ายเพิ่ม" + "หมายเหตุ" + ติ๊กจ่ายแล้ว/ค้างจ่ายระดับ (วัน+ผู้ขาย)
// เงื่อนไขเงิน: ติ๊กจ่ายต้องมีวันที่, เขียนผ่านตัวสร้างคำสั่งเดียวกับหน้าปกติ (purchaseGroupPaidOps_), ยกเลิกจ่าย/แก้ยอดที่จ่ายแล้วห้ามแก้เงียบ,
// ไม่ย้อนสถานะที่อีกเครื่องเพิ่งติ๊ก, ซิงค์ซ้ำ/เขียนล้มกลางทางแล้วไม่ซ้ำ, ย้อนกลับได้, ไม่แตะล็อต/ต้นทุน (costedQty)
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const d1 = '2026-10-10', d2 = '2026-10-11';
  const M = 'มนต์', enc = s => encodeURIComponent(s);
  const baseDay = (over) => mkDay(Object.assign({ purchases: [
    { id: 'pu1', productId: 'p1', qty: 4, price: 180, seller: M, paid: false },
    { id: 'pu2', productId: 'p2', qty: 2, price: 100, seller: M, paid: false },
  ] }, over || {}));

  async function start(store, from, to) {
    const page = await openApp(browser, { store, date: to, viewport: { width: 420, height: 1400 } });
    await page.evaluate(() => { localStorage.removeItem('karmto_stockform_draft'); sfStep = 'all'; window.__confirms = []; window.__ans = true; window.confirm = m => { window.__confirms.push(m); return window.__ans; }; return switchTab('stockform'); });
    await page.evaluate(([a, b]) => { document.getElementById('sfFromNew').value = a; document.getElementById('sfToNew').value = b; document.getElementById('sfStartBtn').click(); }, [from, to]);
    await page.waitForFunction(() => !!document.getElementById('sfStatus') && document.getElementById('sfStatus').textContent.length > 0, null, { timeout: 15000 });
    return page;
  }
  const clickSync = async (page) => {
    await page.evaluate(() => { document.getElementById('sfPreview').innerHTML = ''; document.getElementById('sfCheckBtn').click(); });
    await page.waitForFunction(() => { const t = document.getElementById('sfPreview').textContent; return t.length > 0 && !t.includes('กำลังตรวจ'); }, null, { timeout: 20000 });
    return page.evaluate(() => ({ text: document.getElementById('sfPreview').textContent, apply: !!document.getElementById('sfApplyBtn') }));
  };
  const apply = async (page) => {
    await page.evaluate(() => document.getElementById('sfApplyBtn').click());
    await page.waitForFunction(() => !document.getElementById('sfPreview').textContent.includes('กำลังซิงค์') && !document.querySelector('#sfPreview #sfApplyBtn'), null, { timeout: 20000 });
    await page.waitForTimeout(400);
  };
  const dataWrites = page => page.evaluate(() => window.__writes.filter(w => String(w.key).startsWith('day:') || ['rawLots', 'wasteRecords', 'lotProductBills', 'lotTransportBills'].includes(w.key)));
  const tickDone = (page, ...days) => page.evaluate(ds => { sfDraft.done = Object.fromEntries(ds.map(d => [d, true])); sfAfterEdit_(); }, days);
  const st = (page, d) => page.evaluate(d => { const x = window.__store['day:' + d]; return { g: x.purchaseGroupPayment, p: x.purchases.map(e => [e.id, !!e.paid, e.extra, e.note]) }; }, d);

  // ───────── 1) ช่องค่าใช้จ่ายเพิ่ม + หมายเหตุ ─────────
  {
    const page = await start({ ['day:' + d1]: baseDay() }, d1, d1);
    const ui = await page.evaluate(d => ({
      extra: !!document.querySelector(`[data-sff="${d}|p1|0|extra"]`), note: !!document.querySelector(`[data-sff="${d}|p1|0|note"]`),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1, payCard: !!document.getElementById('sfPayCard') && document.getElementById('sfPayCard').textContent.includes('จ่ายบิลผู้ขาย'),
    }), d1);
    check('Extra + note fields exist on a fresh-buy row, no horizontal overflow at 420px, pay card shown', ui.extra && ui.note && !ui.overflow && ui.payCard, ui);
    await page.screenshot({ path: process.env.SF_SHOT || '/tmp/sf-extra-pay.png', fullPage: true });
    await page.fill(`[data-sff="${d1}|p1|0|extra"]`, '50');
    await page.fill(`[data-sff="${d1}|p1|0|note"]`, 'ค่าน้ำแข็ง <b>x</b>');
    await tickDone(page, d1);
    const w0 = (await dataWrites(page)).length;
    const r1 = await clickSync(page);
    check('Preview shows extra/note change and writes nothing yet', r1.apply && r1.text.includes('ค่าใช้จ่ายเพิ่ม 0 → 50') && r1.text.includes('หมายเหตุ') && (await dataWrites(page)).length === w0, r1.text.slice(0, 260));
    await apply(page);
    const a1 = await st(page, d1);
    const pu1 = a1.p.find(x => x[0] === 'pu1');
    check('Extra + note written on the existing row; paid state untouched; other row untouched', pu1[2] === 50 && pu1[3] === 'ค่าน้ำแข็ง <b>x</b>' && pu1[1] === false && a1.p.find(x => x[0] === 'pu2')[2] === undefined, a1);
    const ww = await dataWrites(page);
    check('No lot/waste/bill writes and no payment ops when only extra/note changed', ww.every(w => w.key === 'day:' + d1 && w.op === 'patchOps' && !JSON.stringify(w.ops).includes('purchaseGroupPayment')), ww.map(w => w.key));
    const r2 = await clickSync(page);
    check('Re-sync without edits writes nothing', !r2.apply && (await dataWrites(page)).length === ww.length, r2.text.slice(0, 100));
    // เพิ่มรายการใหม่ + extra ติดลบ
    await page.evaluate(d => { sfCell(d, 'p2').fresh.push({ lineId: 'new1', seller: 'มนต์', qty: 3, price: 50, yield: '', extra: -10, note: '' }); sfAfterEdit_(); sfRenderBody_(); }, d1);
    const r3 = await clickSync(page);
    await apply(page);
    const nl = await page.evaluate(d => window.__store['day:' + d].purchases.find(e => e.id === 'new1'), d1);
    check('New row: negative extra accepted, cost total = qty×price+extra, paid:false explicit, default note', r3.apply && nl && nl.extra === -10 && nl.paid === false && nl.note === 'จากฟอร์มจดสต๊อก' && (nl.qty * nl.price + nl.extra) === 140, nl);
    // extra/note ใส่ไว้แต่ไม่มีจำนวน → error ชัด
    await page.evaluate(d => { sfCell(d, 'p3').fresh.push({ lineId: 'bad1', seller: 'มนต์', qty: '', price: '', yield: '', extra: 5, note: '' }); sfAfterEdit_(); }, d1);
    check('Extra without quantity is flagged', await page.evaluate(() => sfCompute_().errors.some(e => e.msg.includes('ยังไม่ใส่จำนวนซื้อ'))));
    await page.close();
  }

  // ───────── 2) ติ๊กจ่าย (วัน+ผู้ขาย) ผ่านตัวสร้างคำสั่งเดียวกับหน้าปกติ ─────────
  {
    const store = { ['day:' + d1]: baseDay({ purchases: [
      { id: 'pu1', productId: 'p1', qty: 4, price: 180, seller: M, paid: false },
      { id: 'pu2', productId: 'p2', qty: 2, price: 100, seller: M, paid: false },
      { id: 'ls1', productId: 'p4', qty: 1, price: 50, seller: M, paid: true, fromLot: true },
    ] }) };
    const page = await start(store, d1, d1);
    const known = await page.evaluate(d => ({ pay: sfDraft.days[d].pay, dis: document.querySelector('[data-sfpaychk]').disabled }), d1);
    check('Import records pay base (paid/lines count) per seller; checkbox enabled', known.pay.length === 1 && known.pay[0].base.ln === 3 && known.pay[0].base.lp === 1 && !known.dis, known.pay);
    await page.check(`[data-sfpaychk="${enc(M)}"]`);
    await page.fill(`[data-sfpaydate="${enc(M)}"]`, '2026-10-12');
    await tickDone(page, d1);
    const w0 = (await dataWrites(page)).length;
    const r1 = await clickSync(page);
    check('Preview shows pay with date + how many rows OUTSIDE the form flip', r1.apply && r1.text.includes('ติ๊กจ่ายบิล มนต์') && r1.text.includes('12/10/2026') && r1.text.includes('นอกฟอร์ม 1') && r1.text.includes('จากล็อต 1'), r1.text.slice(0, 400));
    check('Preview (check) wrote no data', (await dataWrites(page)).length === w0);
    await apply(page);
    const a = await st(page, d1);
    check('Group paid + paidDate + every row of the seller flagged paid', a.g[M].paid === true && a.g[M].paidDate === '2026-10-12' && a.p.every(x => x[1] === true), a);
    const sameOps = await page.evaluate(d => {
      const ws = window.__writes.filter(w => w.op === 'patchOps' && w.key === 'day:' + d && JSON.stringify(w.ops).includes('purchaseGroupPayment'));
      const exp = JSON.stringify(purchaseGroupPaidOps_('มนต์', true, '2026-10-12'));
      return ws.length === 1 && JSON.stringify(ws[0].ops).includes(exp.slice(1, -1));
    }, d1);
    check('Written ops are exactly purchaseGroupPaidOps_ (same as the normal page helper)', sameOps);
    const wBefore = (await dataWrites(page)).length;
    const r2 = await clickSync(page);
    check('Re-sync = nothing to write (no duplicates)', !r2.apply && (await dataWrites(page)).length === wBefore, r2.text.slice(0, 100));
    check('No lot costing touched by the pay sync', (await dataWrites(page)).every(w => w.key === 'day:' + d1));
    // ย้อนกลับ — คำยืนยันต้องบอกสถานะจ่ายที่จะกลับ
    await page.evaluate(async () => { await sfUndo_(); });
    await page.waitForTimeout(500);
    const u = await st(page, d1);
    const msg = await page.evaluate(() => window.__confirms.slice(-1)[0]);
    check('Undo confirm lists the seller whose payment reverts; store restored (lot row keeps its own paid flag)', msg.includes('บิลผู้ขาย มนต์') && msg.includes('รอจ่าย') && u.g[M].paid === false && u.g[M].paidDate === null && u.p.filter(x => x[1]).map(x => x[0]).join() === 'ls1', { msg, u });
    const afterUndo = await page.evaluate(d => ({ e: sfDraft.days[d].pay[0], chk: document.querySelector('[data-sfpaychk]').checked }), d1);
    check('After undo the draft shows unpaid (no leftover tick that would re-pay on next sync)', afterUndo.e.paid === false && afterUndo.e.base.paid === false, afterUndo);
    await page.close();
  }

  // ───────── 3) ไม่มีวันที่จ่าย → ซิงค์ไม่ได้ ─────────
  {
    const page = await start({ ['day:' + d1]: baseDay() }, d1, d1);
    await page.check(`[data-sfpaychk="${enc(M)}"]`);
    await page.fill(`[data-sfpaydate="${enc(M)}"]`, '');
    await tickDone(page, d1);
    const r = await clickSync(page);
    check('Paid tick without a date cannot sync', !r.apply && r.text.includes('วันที่จ่าย'), r.text.slice(0, 160));
    await page.evaluate(d => { sfPayFind_(d, 'มนต์').paidDate = '2026-02-31'; sfAfterEdit_(); }, d1);
    const r2 = await clickSync(page);
    check('Impossible date (31 Feb) rejected', !r2.apply && r2.text.includes('วันที่จ่าย'), r2.text.slice(0, 160));
    await page.close();
  }

  // ───────── 4) ยกเลิกจ่าย = ห้ามเงียบ (ยืนยันที่จุดติ๊ก + ตอนซิงค์ + เตือนแดงในตัวอย่าง) ─────────
  {
    const store = { ['day:' + d1]: baseDay({ purchases: [
      { id: 'pu1', productId: 'p1', qty: 4, price: 180, seller: M, paid: true },
      { id: 'pu2', productId: 'p2', qty: 2, price: 100, seller: M, paid: true },
    ], purchaseGroupPayment: { [M]: { paid: true, paidDate: '2026-10-09', extra: 0, note: '' } } }) };
    const page = await start(store, d1, d1);
    check('Paid in system → date input disabled (editing a paid date = money edit)', await page.evaluate(() => document.querySelector('[data-sfpaydate]').disabled));
    await page.evaluate(() => { window.__ans = false; });
    await page.uncheck(`[data-sfpaychk="${enc(M)}"]`, { force: true }).catch(() => {});
    const stay = await page.evaluate(d => ({ chk: document.querySelector('[data-sfpaychk]').checked, paid: sfDraft.days[d].pay[0].paid, msg: window.__confirms.slice(-1)[0] }), d1);
    check('Unticking a paid bill asks first (shows old → new); declining changes nothing', stay.chk === true && stay.paid === true && /ยกเลิกการจ่ายบิล/.test(stay.msg) && stay.msg.includes('09/10/2026'), stay);
    await page.evaluate(() => { window.__ans = true; });
    await page.uncheck(`[data-sfpaychk="${enc(M)}"]`);
    await tickDone(page, d1);
    const r = await clickSync(page);
    check('Preview marks the un-pay in a red warning block with amount', r.apply && r.text.includes('ยกเลิกการจ่าย (แตะเงิน)') && r.text.includes('จะเปลี่ยนจาก "จ่ายแล้ว" เป็น "รอจ่าย"'), r.text.slice(0, 400));
    // ปฏิเสธยืนยันตอนซิงค์ → ไม่เขียนอะไร
    const w0 = (await dataWrites(page)).length;
    await page.evaluate(() => { window.__ans = false; document.getElementById('sfApplyBtn').click(); });
    await page.waitForTimeout(700);
    const conf = await page.evaluate(() => window.__confirms.slice(-1)[0]);
    check('Second confirm at sync time; declining writes nothing', conf.includes('ยืนยันยกเลิกการจ่าย') && (await dataWrites(page)).length === w0, conf);
    await page.evaluate(() => { window.__ans = true; });
    await apply(page);
    const a = await st(page, d1);
    check('Accepted: group unpaid, date cleared, every row unpaid', a.g[M].paid === false && a.g[M].paidDate === null && a.p.every(x => !x[1]), a);
    await page.close();
  }

  // ───────── 5) อีกเครื่องเพิ่งติ๊กจ่าย → ฟอร์มที่ไม่ได้แตะการจ่ายต้องไม่ย้อนเป็นรอจ่าย / ฟอร์มสั่งแต่ระบบเปลี่ยน = error ─────────
  {
    const page = await start({ ['day:' + d1]: baseDay() }, d1, d1);
    // อีกเครื่องจ่ายบิลนี้หลังเราดึงข้อมูลมา
    await page.evaluate(d => { const x = window.__store['day:' + d]; x.purchaseGroupPayment = { 'มนต์': { paid: true, paidDate: '2026-10-11', extra: 0, note: '' } }; x.purchases.forEach(e => { e.paid = true; }); }, d1);
    await page.fill(`[data-sff="${d1}|p1|0|note"]`, 'แก้แค่หมายเหตุ');
    await tickDone(page, d1);
    const r = await clickSync(page);
    await apply(page);
    const a = await st(page, d1);
    check('Form that did not touch payment never reverts a payment made elsewhere', r.apply && a.g[M].paid === true && a.g[M].paidDate === '2026-10-11' && a.p.every(x => x[1]) && a.p.find(x => x[0] === 'pu1')[3] === 'แก้แค่หมายเหตุ', a);
    await page.close();

    const page2 = await start({ ['day:' + d1]: baseDay() }, d1, d1);
    await page2.check(`[data-sfpaychk="${enc(M)}"]`);
    await page2.fill(`[data-sfpaydate="${enc(M)}"]`, '2026-10-12');
    await page2.evaluate(d => { const x = window.__store['day:' + d]; x.purchaseGroupPayment = { 'มนต์': { paid: true, paidDate: '2026-10-11', extra: 0, note: '' } }; x.purchases.forEach(e => { e.paid = true; }); }, d1);
    await tickDone(page2, d1);
    const r2 = await clickSync(page2);
    check('Form pays but system was paid elsewhere on another date → blocked, ask to re-pull', !r2.apply && r2.text.includes('ถูกแก้ที่อื่น'), r2.text.slice(0, 200));
    // เขียนล้มกลางทางแล้วกดซิงค์ใหม่: ระบบเท่ากับที่ฟอร์มสั่งเป๊ะ = ถือว่าเสร็จแล้ว ไม่ error ไม่เขียนซ้ำ
    await page2.evaluate(d => { const x = window.__store['day:' + d]; x.purchaseGroupPayment = { 'มนต์': { paid: true, paidDate: '2026-10-12', extra: 0, note: '' } }; x.purchases.forEach(e => { e.paid = true; }); }, d1);
    const w0 = (await dataWrites(page2)).length;
    const r3 = await clickSync(page2);
    if (r3.apply) await apply(page2);
    check('System already equals the ticked state (retry after a half-written sync) → no error, no duplicate write', !r3.text.includes('ถูกแก้ที่อื่น') && (await dataWrites(page2)).slice(w0).every(w => !JSON.stringify(w.ops || '').includes('purchaseGroupPayment')), r3.text.slice(0, 160));
    await page2.close();
  }

  // ───────── 6) บิลที่จ่ายแล้ว: เพิ่ม/ย้าย/แก้ยอดไม่ได้ (ต้องเอาติ๊กจ่ายออกก่อน) ─────────
  {
    const paidStore = () => ({ ['day:' + d1]: baseDay({ purchases: [
      { id: 'pu1', productId: 'p1', qty: 4, price: 180, seller: M, paid: true },
      { id: 'pu2', productId: 'p2', qty: 2, price: 100, seller: 'ม๊ะก๊าด', paid: false },
    ], purchaseGroupPayment: { [M]: { paid: true, paidDate: '2026-10-09', extra: 0, note: '' } } }) });
    let page = await start(paidStore(), d1, d1);
    await page.evaluate(d => { sfCell(d, 'p1').fresh.push({ lineId: 'n9', seller: 'มนต์', qty: 1, price: 10, yield: '', extra: '', note: '' }); sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    let r = await clickSync(page);
    check('New row into a paid seller bill is blocked with the steps to follow', !r.apply && r.text.includes('จ่ายแล้ว') && r.text.includes('เอาติ๊ก'), r.text.slice(0, 220));
    await page.close();

    page = await start(paidStore(), d1, d1);
    await page.fill(`[data-sff="${d1}|p1|0|qty"]`, '5');
    await tickDone(page, d1);
    r = await clickSync(page);
    check('Changing qty of a paid row is blocked (money)', !r.apply && r.text.includes('จ่ายแล้ว'), r.text.slice(0, 200));
    await page.close();

    page = await start(paidStore(), d1, d1);
    await page.evaluate(d => { sfCell(d, 'p1').fresh[0].seller = 'ม๊ะก๊าด'; sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    r = await clickSync(page);
    check('Moving a paid row to another seller is blocked', !r.apply && r.text.includes('จ่ายแล้ว'), r.text.slice(0, 200));
    await page.close();

    page = await start(paidStore(), d1, d1);
    await page.evaluate(d => { sfCell(d, 'p1').fresh.push({ lineId: 'n9', seller: 'มนต์', qty: 1, price: 10, yield: '', extra: '', note: '' }); sfAfterEdit_(); }, d1);
    await page.uncheck(`[data-sfpaychk="${enc(M)}"]`);
    await tickDone(page, d1);
    r = await clickSync(page);
    check('Un-pay + add row in the same sync is allowed (after confirms)', r.apply && r.text.includes('ยกเลิกจ่ายบิล'), r.text.slice(0, 200));
    await apply(page);
    const a = await st(page, d1);
    check('…and the new row ends up consistent with the group (all unpaid)', a.g[M].paid === false && a.p.filter(x => ['pu1', 'n9'].includes(x[0])).every(x => !x[1]), a);
    await page.close();
  }

  // ───────── 6b) ย้ายผู้ขายพร้อมติ๊ก/ยกเลิกจ่ายในรอบเดียวกัน = บล็อก (ธงจ่ายของรายการต้องไม่เพี้ยนจากบิล) ─────────
  {
    const two = () => ({ ['day:' + d1]: baseDay({ purchases: [
      { id: 'pu1', productId: 'p1', qty: 4, price: 180, seller: M, paid: false },
      { id: 'pu2', productId: 'p2', qty: 2, price: 100, seller: 'ม๊ะก๊าด', paid: false },
    ] }) });
    let page = await start(two(), d1, d1);
    await page.evaluate(d => { sfCell(d, 'p1').fresh[0].seller = 'ม๊ะก๊าด'; sfAfterEdit_(); }, d1);
    await page.check(`[data-sfpaychk="${enc('ม๊ะก๊าด')}"]`);
    await page.fill(`[data-sfpaydate="${enc('ม๊ะก๊าด')}"]`, '2026-10-12');
    await tickDone(page, d1);
    let r = await clickSync(page);
    check('Move a row INTO a seller bill that is being paid in the same sync → blocked (sync in two rounds)', !r.apply && r.text.includes('ซิงค์แยกรอบ'), r.text.slice(0, 240));
    await page.close();

    page = await start({ ['day:' + d1]: baseDay({ purchases: [
      { id: 'pu1', productId: 'p1', qty: 4, price: 180, seller: M, paid: true },
      { id: 'pu3', productId: 'p3', qty: 1, price: 50, seller: M, paid: true },
      { id: 'pu2', productId: 'p2', qty: 2, price: 100, seller: 'ม๊ะก๊าด', paid: false },
    ], purchaseGroupPayment: { [M]: { paid: true, paidDate: '2026-10-09', extra: 0, note: '' } } }) }, d1, d1);
    await page.uncheck(`[data-sfpaychk="${enc(M)}"]`);
    await page.evaluate(d => { sfCell(d, 'p1').fresh[0].seller = 'ม๊ะก๊าด'; sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    r = await clickSync(page);
    check('Un-pay a bill AND move a row out of it in the same sync → blocked', !r.apply && r.text.includes('ซิงค์แยกรอบ'), r.text.slice(0, 240));
    await page.close();

    // ติ๊กจ่าย X แล้วเปลี่ยนผู้ขายของแถวจน X ไม่เหลือในฟอร์ม → การ์ดยังโชว์ X ให้เอาติ๊กออกได้
    page = await start({ ['day:' + d1]: baseDay() }, d1, d1);
    await page.check(`[data-sfpaychk="${enc(M)}"]`);
    await page.evaluate(d => { sfCell(d, 'p1').fresh[0].seller = 'ม๊ะก๊าด'; sfCell(d, 'p2').fresh[0].seller = 'ม๊ะก๊าด'; sfAfterEdit_(); sfRenderBody_(); }, d1);
    check('A pending pay tick stays visible (and removable) even when no row of that seller is left in the form', await page.evaluate(m => !!document.querySelector(`[data-sfpaychk="${encodeURIComponent(m)}"]`), M));
    await page.click(`[data-sfpaychk="${enc(M)}"]`);
    check('…unticking clears the pending intent', await page.evaluate(d => sfPayIntents_(d).length === 0, d1));
    await page.close();

    // ย้อนกลับ: สถานะจ่ายถูกแก้หลังซิงค์ → ไม่ย้อนวันนั้นเลย (ไม่แก้ยอดรายการของบิลที่จ่ายไปแล้วเงียบๆ)
    page = await start({ ['day:' + d1]: baseDay() }, d1, d1);
    await page.check(`[data-sfpaychk="${enc(M)}"]`);
    await page.fill(`[data-sfpaydate="${enc(M)}"]`, '2026-10-12');
    await page.fill(`[data-sff="${d1}|p1|0|extra"]`, '50');
    await tickDone(page, d1);
    await clickSync(page); await apply(page);
    await page.evaluate(d => { window.__store['day:' + d].purchaseGroupPayment['มนต์'].paidDate = '2026-10-13'; }, d1);
    await page.evaluate(async () => { await sfUndo_(); });
    await page.waitForTimeout(500);
    const ud = await page.evaluate(d => { const x = window.__store['day:' + d]; return { date: x.purchaseGroupPayment['มนต์'].paidDate, extra: x.purchases.find(e => e.id === 'pu1').extra, paid: x.purchases.every(e => e.paid) }; }, d1);
    check('Undo after the bill was changed elsewhere: whole day skipped (paid bill + row amounts untouched)', ud.date === '2026-10-13' && ud.extra === 50 && ud.paid, ud);
    await page.close();
  }

  // ───────── 7) ลายเซ็นวันเก่า + เรนเดอร์ไม่สร้างค่าลงร่าง ─────────
  {
    const page = await start({ ['day:' + d1]: baseDay() }, d1, d1);
    await tickDone(page, d1);
    await clickSync(page); await apply(page);
    const s = await page.evaluate(d => {
      const before = JSON.stringify(sfDraft);
      sfRenderBody_(); sfRefreshPayCard_();
      const same = before === JSON.stringify(sfDraft);
      const synced1 = sfIsSynced_(d);
      delete sfDraft.days[d].pay;               // ร่างเก่าก่อนมีฟีเจอร์นี้
      const synced2 = sfIsSynced_(d);
      sfDraft.days[d].pay = sfPayFromDay_(emptyDay()); // ดึงข้อมูลใหม่แล้วไม่มีสิ่งที่ผู้ใช้สั่ง
      const synced3 = sfIsSynced_(d);
      return { same, synced1, synced2, synced3 };
    }, d1);
    check('Rendering the day/pay card creates nothing in the draft', s.same);
    check('A synced day stays "synced" with/without pay data when the user did not touch payment', s.synced1 && s.synced2 && s.synced3, s);
    await page.evaluate(d => { delete sfDraft.days[d].pay; sfRenderBody_(); }, d1);
    const old = await page.evaluate(() => { const c = document.querySelector('[data-sfpaychk]'); return { dis: c.disabled, txt: document.getElementById('sfPayCard').textContent.includes('ยังไม่รู้สถานะ') }; });
    check('Old draft without pay data: card says status unknown and tick is disabled (no guessing)', old.dis && old.txt, old);
    await page.close();
  }

  // ───────── 8) ชื่อผู้ขายแปลกๆ ไม่พัง ไม่รันสคริปต์ ─────────
  {
    const weird = 'A|"<img src=x onerror=window.__xss=1>\'';
    const page = await start({ ['day:' + d1]: baseDay({ purchases: [
      { id: 'pw', productId: 'p1', qty: 2, price: 100, seller: weird, paid: false },
      { id: 'pp', productId: 'p2', qty: 1, price: 100, seller: '__proto__', paid: false },
    ] }) }, d1, d1);
    const ok = await page.evaluate(() => ({ xss: window.__xss === undefined && !document.querySelector('#sfPayCard img'), n: document.querySelectorAll('#sfPayCard [data-sfpaychk]').length }));
    check('Weird seller names are escaped in the pay card', ok.xss && ok.n === 2, ok);
    await page.check(`[data-sfpaychk="${enc(weird)}"]`);
    const e = await page.evaluate(d => sfDraft.days[d].pay.find(x => x.paid) , d1);
    check('Seller key round-trips through the attribute (| " < > \' safe)', e && e.seller === weird, e);
    await page.check(`[data-sfpaychk="${enc('__proto__')}"]`, { force: true }).catch(() => {});
    const proto = await page.evaluate(d => ({ chk: document.querySelector(`[data-sfpaychk="${encodeURIComponent('__proto__')}"]`).checked, polluted: ({}).paid !== undefined, n: sfDraft.days[d].pay.length }), d1);
    check('"__proto__" seller can never be ticked and nothing is polluted', !proto.chk && !proto.polluted && proto.n === 1, proto);
    await page.close();
  }

  // ───────── 9) เดือนปิดแล้ว ─────────
  {
    const page = await start({ ['day:' + d1]: baseDay(), closedMonths: { '2026-10': { at: '2026-11-01', dev: 'x' } } }, d1, d1);
    await page.check(`[data-sfpaychk="${enc(M)}"]`);
    await tickDone(page, d1);
    const w0 = (await dataWrites(page)).length;
    const r = await clickSync(page);
    check('Closed month: sync (incl. pay) is blocked and writes nothing', !r.apply && r.text.includes('ปิดแล้ว') && (await dataWrites(page)).length === w0, r.text.slice(0, 160));
    await page.close();
  }

  // ───────── 10) เขียนล้มกลางทาง (2 วัน) → กดซิงค์ใหม่ไม่ซ้ำ + ย้อนกลับได้ ─────────
  {
    const store = { ['day:' + d1]: baseDay(), ['day:' + d2]: mkDay({ purchases: [{ id: 'pu5', productId: 'p1', qty: 2, price: 100, seller: M, paid: false }] }) };
    const page = await start(store, d1, d2);
    for (const d of [d1, d2]) {
      await page.evaluate(d => { sfDay = d; sfRenderBody_(); }, d);
      await page.check(`[data-sfpaychk="${enc(M)}"]`);
      await page.fill(`[data-sfpaydate="${enc(M)}"]`, '2026-10-12');
    }
    await tickDone(page, d1, d2);
    await page.evaluate(d2 => { const orig = window.storage.patchOps.bind(window.storage); window.__orig = orig; window.storage.patchOps = async (k, o, r) => { if (k === 'day:' + d2) throw new Error('boom'); return orig(k, o, r); }; }, d2);
    await clickSync(page);
    await page.evaluate(() => document.getElementById('sfApplyBtn').click());
    await page.waitForFunction(() => document.getElementById('sfPreview').textContent.includes('ซิงค์ไม่ครบ'), null, { timeout: 20000 });
    const half = [await st(page, d1), await st(page, d2)];
    check('Half-written sync: day 1 paid, day 2 untouched, user told to retry/undo', half[0].g[M].paid === true && !half[1].g[M] && half[1].p.every(x => !x[1]), half);
    await page.evaluate(() => { window.storage.patchOps = window.__orig; });
    const r = await clickSync(page);
    check('Retry: day 1 is recognised as already done (no error), day 2 still to write', r.apply && !r.text.includes('ถูกแก้ที่อื่น'), r.text.slice(0, 240));
    await apply(page);
    const fin = [await st(page, d1), await st(page, d2)];
    const payWrites = (await dataWrites(page)).filter(w => w.key === 'day:' + d1 && JSON.stringify(w.ops).includes('purchaseGroupPayment')).length;
    check('After retry both days paid, day-1 payment written only once', fin[0].g[M].paid && fin[1].g[M].paid && fin[1].p.every(x => x[1]) && payWrites === 1, { fin, payWrites });
    // ไม่มีการเขียนล็อต/ของเสียเลยตลอดงาน
    check('No lot/waste/bill write anywhere in the pay flow', (await dataWrites(page)).every(w => String(w.key).startsWith('day:')));
    await page.close();
  }

  await finish(browser);
})();
