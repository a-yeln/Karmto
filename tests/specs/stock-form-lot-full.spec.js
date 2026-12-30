const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ฟอร์มจดสต๊อก PR3 — ซื้อล็อตครบ: ค่าขนส่งต่อล็อต (= lot.extra เข้าต้นทุน/กก. + บิลขนส่ง 1 ใบ ติ๊กจ่ายได้), หมายเหตุผู้ขาย/ล็อต
// กติกา: ลงมือเฉพาะที่ผู้ใช้สั่งเปลี่ยน • บิลขนส่งเขียนก่อน rawLots (ลบเขียนหลัง) • จ่ายแล้ว/เบิกแล้ว/ระบบถูกแก้ที่อื่น = error
// • ย้อนกลับไม่ทับบิลที่ถูกแก้/ติ๊กจ่ายหลังซิงค์ • ร่างเก่า (ไม่มี transBase) ไม่แตะค่าขนส่ง • รอบเบิกใหม่ costedQty 0 เสมอ
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const d1 = '2026-10-10', d2 = '2026-10-11';
  const day = () => mkDay({}); // ไม่มีออเดอร์ (ส่งสาขา 0) — ล็อตที่ไม่ได้เบิกไม่ทำให้คงเหลือติดลบ
  const LA = (o) => Object.assign({ id: 'LA', productId: 'p4', seller: 'ตลาดเอ', sellerNote: 'เดิม', buyDate: d1, qtyTotal: 10, pricePerKg: 200, extra: 100, note: 'ล็อตเอ', billId: 'LA', draws: [] }, o || {});
  const pbill = (o) => Object.assign({ id: 'lpLA', billId: 'LA', seller: 'ตลาดเอ', sellerNote: 'เดิม', buyDate: d1, amount: 2000, productLabel: 'x', paid: false, paidDate: null }, o || {});
  const tbill = (o) => Object.assign({ id: 'lt1', billId: 'LA', payee: 'คนขับเอ', amount: 100, buyDate: d1, productLabel: 'x', note: 'โน้ตหน้าล็อต', paid: false, paidDate: null }, o || {});

  async function start(store, from, to) {
    const page = await openApp(browser, { store, date: to, viewport: { width: 420, height: 1400 } });
    await page.evaluate(() => { window.__confirms = []; window.__ans = true; window.confirm = m => { window.__confirms.push(m); return window.__ans; }; window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(m); return o(m); }; });
    await page.evaluate(() => { localStorage.removeItem('karmto_stockform_draft'); sfStep = 'all'; return switchTab('stockform'); });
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
  const undo = async (page) => { await page.evaluate(async () => { await sfUndo_(); }); await page.waitForTimeout(400); };
  const dataWrites = page => page.evaluate(() => window.__writes.map(w => String(w.key).startsWith('rawLots:') ? Object.assign({}, w, { key: 'rawLots' }) : w).filter(w => String(w.key).startsWith('day:') || ['rawLots', 'wasteRecords', 'lotProductBills', 'lotTransportBills'].includes(w.key)));
  const tickDone = (page, ...days) => page.evaluate(ds => { sfDraft.done = Object.fromEntries(ds.map(d => [d, true])); sfAfterEdit_(); }, days);
  const store = (page, k) => page.evaluate(k => JSON.parse(JSON.stringify(k === 'rawLots' ? window.__allLots() : window.__store[k] || null)), k);
  const lotLine = (page, d, i) => page.evaluate(([d, i]) => JSON.parse(JSON.stringify(sfCell(d, 'p4').lots[i] || null)), [d, i || 0]);
  const setLine = (page, d, i, o) => page.evaluate(([d, i, o]) => { Object.assign(sfCell(d, 'p4').lots[i], o); sfAfterEdit_(); }, [d, i, o]);
  const extStore = (page, fn, arg) => page.evaluate(([src, arg]) => { (new Function('s', 'a', src))(window.__store, arg); rawLotsCache_ = null; lotTransportBillsCache_ = null; lotProductBillsCache_ = null; }, [fn, arg]);
  const allSafe = ws => ws.filter(w => ['rawLots', 'lotTransportBills', 'lotProductBills'].includes(w.key)).every(w => w.op === 'patchOps') &&
    ws.filter(w => w.key === 'rawLots').every(w => (w.ops || []).every(o => { const n = o.nested || {}; if ((n.set && 'costedQty' in n.set) || (o.set && 'costedQty' in o.set)) return false; if (n.push) return n.push.costedQty === 0; return true; }));

  // ───────── 1) ล็อตใหม่ + ค่าขนส่ง 300 ติ๊กจ่าย + เบิกในซิงค์เดียวกัน ─────────
  {
    const page = await start({ ['day:' + d1]: day(), rawLots: [], lotProductBills: [], lotTransportBills: [] }, d1, d1);
    await page.evaluate(d => { const c = sfCell(d, 'p4'); c.lots.push({ lineId: 'sfl1', seller: 'ตลาดเอ', qty: '', price: '' }); sfAfterEdit_(); sfRenderBody_(); }, d1);
    await page.fill(`[data-sfl="${d1}|p4|0|qty"]`, '10');
    await page.fill(`[data-sfl="${d1}|p4|0|price"]`, '200');
    await page.fill(`[data-sfl="${d1}|p4|0|trans"]`, '300');
    await page.selectOption(`[data-sfl="${d1}|p4|0|transPayee"]`, { index: 1 });
    await page.check(`[data-sfltpay="${d1}|p4|0"]`);
    await page.fill(`[data-sfl="${d1}|p4|0|sellerNote"]`, 'ส่งเช้า <b>');
    const ui = await page.evaluate(d => ({ overflow: document.documentElement.scrollWidth > window.innerWidth + 1, date: document.querySelector(`[data-sfltdate="${d}|p4|0"]`).value, per: document.querySelector('.sf-lot').textContent.includes('ต้นทุน/กก. รวมค่าขนส่ง') }), d1);
    const payee = (await lotLine(page, d1)).transPayee;
    check('Lot row shows transport/payee/paid/date + per-kg hint; paid tick fills a date; no overflow at 420px', !ui.overflow && ui.per && /^\d{4}-\d\d-\d\d$/.test(ui.date) && !!payee, ui);
    await page.screenshot({ path: process.env.SF_SHOT || '/tmp/sf-lot-full.png', fullPage: true });
    const themes = await page.evaluate(async () => { const out = {}; for (const th of ['mermaid', 'sea', 'neon']) for (const m of ['full', 'color']) { document.documentElement.setAttribute('data-theme', th); document.documentElement.setAttribute('data-tmode', m); sfRenderBody_(); await new Promise(r => setTimeout(r, 50)); out[th + '/' + m] = document.documentElement.scrollWidth > window.innerWidth + 1; } document.documentElement.removeAttribute('data-theme'); document.documentElement.removeAttribute('data-tmode'); sfRenderBody_(); return out; });
    check('Lot row fits 420px in every theme/mode (no horizontal overflow)', Object.values(themes).every(v => !v), themes);
    await page.evaluate(d => { const ln = sfCell(d, 'p4').lots[0]; ln.transPaidDate = d; sfCell(d, 'p4').draws = [sfNewDrawRow_({ lotId: 'sfl-sfl1', kg: 4, yield: 4 })]; sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    const w0 = (await dataWrites(page)).length;
    const r = await clickSync(page);
    check('Preview shows transport into lot cost, per-kg 200 → 230, paid tick; nothing written yet',
      r.apply && r.text.includes('ค่าขนส่งในต้นทุนล็อต') && r.text.includes('230') && r.text.includes('✅ ติ๊กจ่ายค่าขนส่ง') && (await dataWrites(page)).length === w0, r.text.slice(0, 500));
    await apply(page);
    const lots = await store(page, 'rawLots'), tb = await store(page, 'lotTransportBills'), pb = await store(page, 'lotProductBills');
    const lot = lots.find(l => l.id === 'sfl-sfl1');
    check('Lot created with extra 300 and seller note', lot && lot.extra === 300 && lot.sellerNote === 'ส่งเช้า <b>', lot);
    check('Transport bill ltsf-<billId> 300, payee, paid with date + paidAmount 300', tb.length === 1 && tb[0].id === 'ltsf-sfl-sfl1' && tb[0].billId === 'sfl-sfl1' && tb[0].amount === 300 && tb[0].payee === payee && tb[0].paid === true && tb[0].paidDate === d1 && tb[0].paidAmount === 300, tb);
    check('Product bill excludes transport (2000) and carries the seller note', pb.length === 1 && pb[0].amount === 2000 && pb[0].sellerNote === 'ส่งเช้า <b>', pb);
    const dr = lot.draws[0];
    check('Draw in same sync costs 4 × 230 = 920 incl. transport, costedQty 0', dr && dr.totalCost === 920 && dr.costedQty === 0, dr);
    const ws = (await dataWrites(page)).slice(w0);
    const iT = ws.findIndex(w => w.key === 'lotTransportBills'), iR = ws.findIndex(w => w.key === 'rawLots');
    check('Transport bill written BEFORE rawLots; all writes patch-only; nothing sets costedQty', iT >= 0 && iR > iT && allSafe(ws), ws.map(w => w.key));
    const ln = await lotLine(page, d1);
    check('After sync the row has a base equal to the system and the day is 🔄 synced', ln.transBase && ln.transBase.amount === 300 && ln.transBase.paid === true && await page.evaluate(d => sfIsSynced_(d), d1), ln.transBase);
    const r2 = await clickSync(page);
    check('Re-sync writes nothing', !r2.apply && (await dataWrites(page)).length === w0 + ws.length, r2.text.slice(0, 120));
    const n = (await dataWrites(page)).length;
    await undo(page);
    const conf = await page.evaluate(() => window.__confirms.slice(-1)[0] || '');
    const uw = (await dataWrites(page)).slice(n);
    check('Undo confirm lists the transport pay status that will revert', conf.includes('🚚') && conf.includes('บิลค่าขนส่ง'), conf.slice(0, 300));
    check('Undo removes lot + transport bill; transport undone AFTER rawLots', (await store(page, 'rawLots')).length === 0 && (await store(page, 'lotTransportBills')).length === 0 &&
      uw.findIndex(w => w.key === 'rawLots') < uw.map(w => w.key).lastIndexOf('lotTransportBills'), uw.map(w => w.key));
    await page.close();
  }

  // ───────── 2) ย้อนกลับถูกปฏิเสธทั้งรอบ ถ้าบิลขนส่งถูกติ๊กจ่ายหลังซิงค์ ─────────
  {
    const page = await start({ ['day:' + d1]: day(), rawLots: [], lotProductBills: [], lotTransportBills: [] }, d1, d1);
    await page.evaluate(d => { sfCell(d, 'p4').lots.push({ lineId: 'sfl2', seller: 'ตลาดบี', qty: 5, price: 100, trans: 200, transPayee: 'คนขับ', transPaid: false, transPaidDate: '' }); sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    await clickSync(page); await apply(page);
    await extStore(page, "s.lotTransportBills[0].paid = true; s.lotTransportBills[0].paidDate = '2026-10-12';");
    const n = (await dataWrites(page)).length;
    await undo(page);
    const t = await page.evaluate(() => window.__toasts.slice(-1)[0] || '');
    check('Undo refused (no writes at all) when the transport bill was paid after sync', (await dataWrites(page)).length === n && t.includes('ย้อนกลับไม่ได้') && (await store(page, 'rawLots')).length === 1, t);
    // ลบล็อตที่ฟอร์มสร้าง (หลังซิงค์) — แต่บิลขนส่งจ่ายแล้ว → error
    await page.evaluate(() => { window.__ans = true; });
    await page.click(`[data-sfdel="l|${d1}|p4|0"]`);
    const rm = await clickSync(page);
    check('Deleting a form lot whose transport bill is paid → error', !rm.apply && rm.text.includes('บิลค่าขนส่งจ่ายแล้ว'), rm.text.slice(0, 200));
    await extStore(page, "s.lotTransportBills[0].paid = false; s.lotTransportBills[0].paidDate = null;");
    const rm2 = await clickSync(page);
    const n2 = (await dataWrites(page)).length;
    await apply(page);
    const ws = (await dataWrites(page)).slice(n2);
    check('Deleting a form-created lot (no lotId in the row) removes lot + its unpaid transport bill; transport removed AFTER rawLots',
      rm2.apply && (await store(page, 'rawLots')).length === 0 && (await store(page, 'lotTransportBills')).length === 0 && ws.findIndex(w => w.key === 'rawLots') < ws.findIndex(w => w.key === 'lotTransportBills'), ws.map(w => w.key));
    await undo(page);
    check('Undo brings lot and transport bill back', (await store(page, 'rawLots')).length === 1 && (await store(page, 'lotTransportBills')).length === 1);
    await page.close();
  }

  // ───────── 3) ล็อตเดิม + บิลขนส่ง: ดึงข้อมูล, แก้ยอด, ข้อมูลเก่า, หมายเหตุ ─────────
  {
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA()], lotProductBills: [pbill()], lotTransportBills: [tbill()] }, d1, d1);
    const ln = await lotLine(page, d1);
    check('Import fills transport (100, payee, unpaid) + notes with bases', ln.trans === 100 && ln.transPayee === 'คนขับเอ' && !ln.transPaid && ln.transBase.billId === 'lt1' && ln.transBase.extra === 100 && ln.sellerNote === 'เดิม' && ln.noteBase.note === 'ล็อตเอ', ln);
    await tickDone(page, d1);
    const r0 = await clickSync(page);
    check('Import then sync without edits → no lot/transport writes', !(r0.text.includes('ค่าขนส่ง')) , r0.text.slice(0, 200));
    if (r0.apply) await apply(page);
    await setLine(page, d1, 0, { trans: '150', sellerNote: 'ใหม่' });
    const r = await clickSync(page);
    check('Preview: lot cost 100 → 150, bill 100 → 150, per-kg 210 → 215, seller note change', r.apply && r.text.includes('100.00 → ฿150') || (r.apply && r.text.includes('215') && r.text.includes('หมายเหตุผู้ขาย')), r.text.slice(0, 500));
    const n = (await dataWrites(page)).length;
    await apply(page);
    const lot = (await store(page, 'rawLots'))[0], tb = (await store(page, 'lotTransportBills'))[0], pb = (await store(page, 'lotProductBills'))[0];
    check('Lot extra 150, bill amount 150 (same id, set not push), bill note untouched, lot note untouched', lot.extra === 150 && tb.id === 'lt1' && tb.amount === 150 && tb.note === 'โน้ตหน้าล็อต' && lot.note === 'ล็อตเอ', { lot, tb });
    check('Seller note set on lot and product bill', lot.sellerNote === 'ใหม่' && pb.sellerNote === 'ใหม่', { lot: lot.sellerNote, pb: pb.sellerNote });
    const tw = (await dataWrites(page)).slice(n).filter(w => w.key === 'lotTransportBills');
    check('Transport edit is a set op (no push/remove)', tw.length === 1 && tw[0].ops.every(o => o.set && !o.push && !o.remove), tw);
    // ข้อมูลเก่า: มีคนแก้บิลขนส่งที่หน้าล็อตหลังดึง แล้วฟอร์มแก้ค่าขนส่ง
    await extStore(page, "s.lotTransportBills[0].amount = 170;");
    await setLine(page, d1, 0, { trans: '180' });
    const st = await clickSync(page);
    check('Transport changed elsewhere after import → stale error, no write', !st.apply && st.text.includes('ถูกแก้ที่อื่น'), st.text.slice(0, 200));
    // ฟอร์มไม่ได้แตะค่าขนส่ง แต่ระบบถูกติ๊กจ่ายที่หน้าล็อต → ฟอร์มต้องไม่ยกเลิกจ่าย
    await extStore(page, "s.lotTransportBills[0].amount = 150; s.lotTransportBills[0].paid = true; s.lotTransportBills[0].paidDate = '2026-10-11';");
    await setLine(page, d1, 0, { trans: 150 });
    await page.evaluate(d => { sfCell(d, 'p4').waste = '1'; sfAfterEdit_(); }, d1);
    const nn = (await dataWrites(page)).length;
    const np = await clickSync(page);
    if (np.apply) await apply(page);
    const tb2 = (await store(page, 'lotTransportBills'))[0];
    check('Unticked form + bill paid elsewhere → form does NOT unpay (no transport write)', tb2.paid === true && !(await dataWrites(page)).slice(nn).some(w => w.key === 'lotTransportBills'), np.text.slice(0, 200));
    await page.close();
  }

  // ───────── 4) บิลขนส่งจ่ายแล้ว: แก้ยอด = error, เอาติ๊กออก = ยืนยันแล้วยกเลิกจ่าย ─────────
  {
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA()], lotProductBills: [pbill()], lotTransportBills: [tbill({ paid: true, paidDate: '2026-10-11', paidAmount: 100 })] }, d1, d1);
    const dis = await page.evaluate(d => document.querySelector(`[data-sfl="${d}|p4|0|trans"]`).disabled && document.querySelector(`[data-sfl="${d}|p4|0|transPayee"]`).disabled, d1);
    check('Paid transport bill → amount/payee inputs disabled', dis);
    await tickDone(page, d1);
    await setLine(page, d1, 0, { trans: '120' });
    const e = await clickSync(page);
    check('Changing a paid transport bill amount → error', !e.apply && e.text.includes('จ่ายแล้ว'), e.text.slice(0, 200));
    await setLine(page, d1, 0, { trans: 100 });
    await page.uncheck(`[data-sfltpay="${d1}|p4|0"]`);
    const u = await clickSync(page);
    check('Untick → preview "↩️ ยกเลิกจ่ายค่าขนส่ง"', u.apply && u.text.includes('ยกเลิกจ่ายค่าขนส่ง'), u.text.slice(0, 300));
    await page.evaluate(() => { window.__ans = false; });
    const c0 = (await dataWrites(page)).length;
    await page.evaluate(() => document.getElementById('sfApplyBtn').click());
    await page.waitForTimeout(500);
    const cm = await page.evaluate(() => window.__confirms.slice(-1)[0] || '');
    check('Unpay asks for confirmation showing amount + old paid date; cancel = no write', cm.includes('บิลค่าขนส่ง') && cm.includes('100') && cm.includes('11/10/2026') && (await dataWrites(page)).length === c0, cm);
    await page.evaluate(() => { window.__ans = true; });
    await clickSync(page); await apply(page);
    const tb = (await store(page, 'lotTransportBills'))[0];
    check('Unpay writes {paid:false, paidDate:null, paidAmount:null} like the lot page', tb.paid === false && tb.paidDate === null && tb.paidAmount === null, tb);
    await undo(page);
    const tb2 = (await store(page, 'lotTransportBills'))[0];
    check('Undo restores paid + date + paidAmount', tb2.paid === true && tb2.paidDate === '2026-10-11' && tb2.paidAmount === 100, tb2);
    await page.close();
  }

  // ───────── 5) ร่างเก่า / เบิกแล้ว / บิลหลายล็อต / ค่าที่กรอกผิด ─────────
  {
    const drawn = LA({ draws: [{ id: 'dX', date: d1, qtyUsed: 2, sellableQty: 2, totalCost: 420, costedQty: 0 }] });
    const page = await start({ ['day:' + d1]: day(), rawLots: [drawn], lotProductBills: [pbill()], lotTransportBills: [tbill()] }, d1, d1);
    await tickDone(page, d1);
    check('Drawn lot → transport amount input disabled', await page.evaluate(d => document.querySelector(`[data-sfl="${d}|p4|0|trans"]`).disabled, d1));
    await setLine(page, d1, 0, { trans: '130' });
    const a = await clickSync(page);
    check('Drawn lot: changing transport → error', !a.apply && a.text.includes('ถูกเบิกไปแล้ว'), a.text.slice(0, 200));
    await setLine(page, d1, 0, { trans: 100, qty: '12' });
    const b = await clickSync(page);
    check('Drawn lot with extra>0: changing kg → error (per-kg cost would change)', !b.apply && b.text.includes('เปลี่ยนจำนวนกก.'), b.text.slice(0, 200));
    // ร่างเก่า: ไม่มี transBase/noteBase → ไม่แตะค่าขนส่ง/หมายเหตุ ไม่ error
    await page.evaluate(d => { const l = sfCell(d, 'p4').lots[0]; l.qty = 10; ['transBase', 'noteBase', 'trans', 'transPayee', 'transPaid', 'transPaidDate', 'sellerNote', 'note', 'multiLot'].forEach(k => delete l[k]); sfCell(d, 'p4').waste = '1'; sfAfterEdit_(); sfRenderBody_(); }, d1);
    check('Old-draft row: transport shown read-only with a "re-import" hint', await page.evaluate(() => document.querySelector('.sf-lot').textContent.includes('ดึงข้อมูลเดิมจากระบบใหม่')));
    const n = (await dataWrites(page)).length;
    const c = await clickSync(page);
    if (c.apply) await apply(page);
    check('Old-draft row: no transport/notes write and no error', c.apply && !(await dataWrites(page)).slice(n).some(w => w.key === 'lotTransportBills' || w.key === 'lotProductBills') && (await store(page, 'lotTransportBills'))[0].amount === 100, c.text.slice(0, 200));
    await page.close();
  }
  {
    const L1 = LA({ billId: 'B1', extra: 60 }), L2 = LA({ id: 'LA2', productId: 'p4', qtyTotal: 5, billId: 'B1', extra: 40 });
    const page = await start({ ['day:' + d1]: day(), rawLots: [L1, L2], lotProductBills: [pbill({ billId: 'B1', amount: 3000 })], lotTransportBills: [tbill({ billId: 'B1' })] }, d1, d1);
    const ln = await lotLine(page, d1);
    const txt = await page.evaluate(() => document.querySelector('.sf-lot').textContent);
    check('Multi-lot bill → row is shared, read-only transport text, seller note locked', ln.transShared && ln.multiLot && txt.includes('หลายล็อต') && await page.evaluate(d => document.querySelector(`[data-sfl="${d}|p4|0|sellerNote"]`).disabled, d1), txt.slice(0, 200));
    await tickDone(page, d1);
    await setLine(page, d1, 0, { trans: '999' });
    const n = (await dataWrites(page)).length;
    const r = await clickSync(page);
    if (r.apply) await apply(page);
    check('Shared row ignores typed transport (no transport write)', !(await dataWrites(page)).slice(n).some(w => w.key === 'lotTransportBills'), r.text.slice(0, 200));
    await setLine(page, d1, 0, { transPaid: true, transPaidDate: '', trans: '' });
    await setLine(page, d1, 1, { trans: '-5' });
    const v = await clickSync(page);
    check('Validation: negative transport / paid tick without amount → errors', !v.apply && v.text.includes('ค่าขนส่งติดลบไม่ได้') && v.text.includes('ต้องมียอดค่าขนส่ง'), v.text.slice(0, 300));
    await page.close();
  }

  // ───────── 6) 2 วัน: แก้ค่าขนส่งวันที่ 2 แล้ววันที่ 1 ยังซิงค์แล้ว ─────────
  {
    const L2d = LA({ id: 'LD', buyDate: d2, billId: 'LD', extra: 0 });
    const page = await start({ ['day:' + d1]: day(), ['day:' + d2]: day(), rawLots: [L2d], lotProductBills: [pbill({ id: 'lpLD', billId: 'LD', buyDate: d2 })], lotTransportBills: [] }, d1, d2);
    await tickDone(page, d1, d2);
    const r0 = await clickSync(page); if (r0.apply) await apply(page);
    const s1 = await page.evaluate(([a, b]) => [sfIsSynced_(a), sfIsSynced_(b)], [d1, d2]);
    await setLine(page, d2, 0, { trans: '80', transPayee: 'รถรับจ้าง' });
    const r = await clickSync(page); await apply(page);
    const s2 = await page.evaluate(([a, b]) => [sfIsSynced_(a), sfIsSynced_(b)], [d1, d2]);
    const tb = await store(page, 'lotTransportBills');
    check('Day 2 transport added (bill 80, lot extra 80); day 1 stays 🔄 synced', s1[0] && s2[0] && s2[1] && tb.length === 1 && tb[0].amount === 80 && tb[0].payee === 'รถรับจ้าง' && (await store(page, 'rawLots'))[0].extra === 80, { s1, s2, tb, t: r.text.slice(0, 200) });
    // วันในเดือนที่ปิด → ไม่เขียน
    await page.evaluate(() => { window.__store.closedMonths = {'2026-10': true}; });
    await setLine(page, d2, 0, { trans: '90' });
    const n = (await dataWrites(page)).length;
    const cm = await clickSync(page);
    check('Closed month → error, no transport write', !cm.apply && cm.text.includes('ปิดแล้ว') && (await dataWrites(page)).length === n, cm.text.slice(0, 150));
    await page.close();
  }

  // ───────── 7) ซิงค์ล้มกลางทาง: กดซิงค์ใหม่ = ทำต่อ, ย้อนกลับได้, ไม่มีบิลค้าง ─────────
  const failOn = (page, pred) => page.evaluate(src => { const orig = window.__origP || window.storage.patchOps.bind(window.storage); window.__origP = orig; const f = new Function('k', 'o', src); window.storage.patchOps = async (k, o, r) => { if (f(k, o)) throw new Error('boom'); return orig(k, o, r); }; }, pred);
  const unfail = page => page.evaluate(() => { if (window.__origP) window.storage.patchOps = window.__origP; });
  {
    // ก) ล็อตใหม่ + ค่าขนส่งติ๊กจ่าย: บิลเขียนแล้ว แต่ rawLots ล้ม
    const page = await start({ ['day:' + d1]: day(), rawLots: [], lotProductBills: [], lotTransportBills: [] }, d1, d1);
    await page.evaluate(d => { sfCell(d, 'p4').lots.push({ lineId: 'sfl7', seller: 'ตลาดซี', qty: 10, price: 100, trans: 300, transPayee: 'คนขับ', transPaid: true, transPaidDate: d }); sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    await clickSync(page);
    await failOn(page, "return k === 'rawLots';");
    await apply(page);
    const mid = { tb: await store(page, 'lotTransportBills'), lots: await store(page, 'rawLots') };
    const uMid = await page.evaluate(() => JSON.parse(localStorage.getItem(SF_UNDO_LS) || 'null'));
    check('Half-written A: undo record marked partial with the bill step', uMid && uMid.partial === true && uMid.steps.length === 1 && uMid.steps[0].key === 'lotTransportBills', uMid);
    check('Half-written A: transport bill written (paid), lot not', mid.tb.length === 1 && mid.tb[0].paid === true && mid.lots.length === 0, mid);
    await unfail(page);
    const n = (await dataWrites(page)).length;
    const r = await clickSync(page);
    check('Retry A continues (no stale/"already exists" error)', r.apply && !r.text.includes('ถูกแก้ที่อื่น') && !r.text.includes('ไม่ตรงกับฟอร์ม'), r.text.slice(0, 300));
    await apply(page);
    const ws = (await dataWrites(page)).slice(n);
    const tb = await store(page, 'lotTransportBills'), lot = (await store(page, 'rawLots'))[0];
    const uEnd = await page.evaluate(() => JSON.parse(localStorage.getItem(SF_UNDO_LS) || 'null'));
    check('Retry A: undo record chained (old bill step first) and no longer partial', uEnd && !uEnd.partial && uEnd.steps[0].key === 'lotTransportBills' && uEnd.steps.some(x => x.key === 'rawLots'), uEnd && uEnd.steps.map(x => x.key));
    check('Retry A: lot created with extra 300, no second transport bill/no transport write', tb.length === 1 && lot && lot.extra === 300 && !ws.some(w => w.key === 'lotTransportBills'), { tb, lot, ws: ws.map(w => w.key) });
    await undo(page);
    check('Undo after retry removes lot and bill', (await store(page, 'rawLots')).length === 0 && (await store(page, 'lotTransportBills')).length === 0);
    await page.close();
  }
  {
    // ก2) ซิงค์ล้มกลางทางแล้วไปซิงค์วันอื่น (ไม่ครอบวันที่ค้าง) = บล็อก ไม่ต่อบันทึกเก่าที่ไม่เกี่ยว; ปุ่มย้อนกลับยังใช้ได้
    const page = await start({ ['day:' + d1]: day(), ['day:' + d2]: day(), rawLots: [], lotProductBills: [], lotTransportBills: [] }, d1, d2);
    await page.evaluate(d => { sfCell(d, 'p4').lots.push({ lineId: 'sfl8', seller: 'ตลาดซี', qty: 10, price: 100, trans: 300, transPayee: 'คนขับ' }); sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    await clickSync(page);
    await failOn(page, "return k === 'rawLots';");
    await apply(page);
    await unfail(page);
    await page.evaluate(async d => { document.getElementById('sfFrom').value = d; document.getElementById('sfTo').value = d; await sfChangeRange_(); }, d2);
    await page.waitForTimeout(500);
    await page.evaluate(d => { sfCell(d, 'p4').lots.push({ lineId: 'sfl9', seller: 'ตลาดบี', qty: 5, price: 80 }); sfAfterEdit_(); }, d2);
    await tickDone(page, d2);
    const n = (await dataWrites(page)).length;
    const r = await clickSync(page);
    check('Other-day sync after a half-written sync is blocked (no apply, mentions ค้างครึ่งทาง)', !r.apply && r.text.includes('ค้างครึ่งทาง') && (await dataWrites(page)).length === n, r.text.slice(0, 300));
    await page.evaluate(() => renderStockForm_());
    await page.waitForTimeout(300);
    check('Undo button visible for the half-written record', await page.evaluate(() => { const b = document.getElementById('sfUndoBtn'); return !!b && b.style.display !== 'none'; }));
    await undo(page);
    check('Undo removes the half-written transport bill', (await store(page, 'lotTransportBills')).length === 0);
    await page.close();
  }
  for (const mode of ['retry', 'undo']) {
    // ข) ล็อตเดิมล้างค่าขนส่งเป็น 0: rawLots (extra 0) เขียนแล้ว แต่ขั้นลบบิลล้ม
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA()], lotProductBills: [pbill()], lotTransportBills: [tbill()] }, d1, d1);
    await tickDone(page, d1);
    await setLine(page, d1, 0, { trans: '' });
    await clickSync(page);
    await failOn(page, "return k === 'lotTransportBills';");
    await apply(page);
    const mid = { tb: await store(page, 'lotTransportBills'), extra: (await store(page, 'rawLots'))[0].extra };
    check(`Half-written B (${mode}): extra 0 written, bill still there`, mid.tb.length === 1 && mid.extra === 0, mid);
    await unfail(page);
    if (mode === 'retry') {
      const r = await clickSync(page);
      check('Retry B continues: only removes the bill', r.apply && !r.text.includes('ถูกแก้ที่อื่น') && r.text.includes('ลบ'), r.text.slice(0, 300));
      await apply(page);
      check('Retry B: bill removed, extra 0', (await store(page, 'lotTransportBills')).length === 0 && (await store(page, 'rawLots'))[0].extra === 0);
    } else {
      const n = (await dataWrites(page)).length;
      await undo(page);
      const t = await page.evaluate(() => window.__toasts.slice(-1)[0] || '');
      check('Undo after half-written B is NOT refused; extra back to 100, bill untouched', !t.includes('ย้อนกลับไม่ได้') && (await store(page, 'rawLots'))[0].extra === 100 && (await store(page, 'lotTransportBills')).length === 1 && (await dataWrites(page)).length > n, t);
    }
    await page.close();
  }
  {
    // ค) ลบล็อตเดิม (บิลหน้าล็อต billId ≠ id) แล้วขั้นลบบิลล้ม → ซิงค์ใหม่ลบบิลค้างให้
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA({ billId: 'bill9' })], lotProductBills: [pbill({ billId: 'bill9' })], lotTransportBills: [tbill({ billId: 'bill9' })] }, d1, d1);
    await tickDone(page, d1);
    await page.click(`[data-sfdel="l|${d1}|p4|0"]`);
    await clickSync(page);
    await failOn(page, "return k === 'lotTransportBills';");
    await apply(page);
    check('Half-written C: lot removed, transport bill left', (await store(page, 'rawLots')).length === 0 && (await store(page, 'lotTransportBills')).length === 1);
    await unfail(page);
    const r = await clickSync(page);
    check('Retry C removes the orphan transport bill', r.apply && r.text.includes('ลบบิลค่าขนส่งค้าง'), r.text.slice(0, 300));
    await apply(page);
    check('Retry C: no orphan bill left', (await store(page, 'lotTransportBills')).length === 0);
    await page.close();
  }

  await finish(browser);
})();
