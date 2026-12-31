const { launch, openApp, makeChecker } = require('../helpers');
// บันทึกล็อตพลาดกลางทาง (เน็ตหลุด) แล้วกดซ้ำ → ต้องไม่ได้ล็อต/บิลซ้ำ และส่วนที่ขาดต้องถูกเติม
const T = '2026-12-28';
(async () => {
  const { check, finish } = makeChecker();
  const browser = await launch();
  const page = await openApp(browser, { viewport: { width: 420, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async T => { await loadForDate(T); }, T);
  const run = (mode, key, arg = {}) => page.evaluate(async ({ T, mode, key, arg }) => {
    ['lotProductBills', 'lotTransportBills'].forEach(k => delete window.__store[k]);
    Object.keys(window.__store).filter(k => k.startsWith('rawLot')).forEach(k => delete window.__store[k]);
    localStorage.removeItem('karmto_lot_months'); Object.keys(localStorage).filter(k => /lot/i.test(k)).forEach(k => localStorage.removeItem(k));
    const old = { id: 'o-0', billId: 'o', productId: 'p7', seller: 'มนต์', buyDate: '2026-12-20', qtyTotal: 1, pricePerKg: 5, extra: 0, note: '', draws: [{ id: 'd', date: T, qtyUsed: 1, sellableQty: 1, costedQty: 1, claimedQty: 0 }] };
    window.__store.rawLots = [old];
    window.__store.lotProductBills = [{ id: 'lpo', billId: 'o', amount: 5, buyDate: '2026-12-20', paid: true }];
    rawLotsCache_ = null; lotProductBillsCache_ = null; lotTransportBillsCache_ = null; setLotPending_(null);
    await loadRawLots(); try { await loadLotProductBills(); } catch (e) {} 
    settings.purchaseSellers = ['มนต์', 'ขนส่ง🛻']; await switchTab('purchase'); renderLotForm();
    document.getElementById('lotTruck').style.display = 'none';
    const $ = id => document.getElementById(id);
    lotFormRows = [{ rid: 1, productId: 'p7', qty: '10', price: '100' }, { rid: 2, productId: 'p4', qty: '5', price: '40' }];
    $('lotSeller').value = 'มนต์'; $('lotBuyDate').value = T; $('lotTransportTotal').value = '300'; $('lotTransportPayee').value = 'ขนส่ง🛻'; $('lotTransportPayeeNote').value = 'พี่เอ'; renderLotItemRows();
    const real = window.storage.patchOps, realGet = window.storage.get;
    const hit = k => key === 'rawLots' ? k.startsWith('rawLots') && k !== 'rawLotsTxn' : k === key;
    window.storage.patchOps = async function (k) {
      if (!hit(k)) return real.apply(this, arguments);
      if (mode === 'late') await real.apply(this, arguments); // ถึงเซิร์ฟเวอร์แล้วแต่ตอบไม่กลับ
      if (mode === 'slow') held.push(() => real.apply(this, arguments)); // จะถึงเซิร์ฟเวอร์ทีหลัง
      throw new Error('net');
    };
    const held = []; if (arg.readFail) window.storage.get = async () => { throw new Error('net'); };
    const removes = () => window.__writes.filter(w => (w.ops || []).some(o => o.remove && o.remove.matchField === 'billId')).length, rm0 = removes();
    await addLot(); window.storage.get = realGet; const toast = $('toast').textContent, kept = lotFormRows.length;
    window.storage.patchOps = real;
    const mine = () => window.__allLots().filter(l => l.billId !== 'o'), mb = k => (window.__store[k] || []).filter(b => b.billId !== 'o');
    const half = [mine().length, mb('lotProductBills').length, mb('lotTransportBills').length];
    let dialogs = 0; window.confirm = () => { dialogs++; return arg.ok !== false; };
    if (arg.draw) { const id = mine()[0].id; await writeRootArrayOp_('rawLots', { matchField: 'id', matchValue: id, set: { draws: [{ id: 'dd', date: T, qtyUsed: 1, sellableQty: 1, costedQty: 0, claimedQty: 0 }] } }, a => { rawLotsCache_ = a; }); (window.__store.lotProductBills || []).forEach(b => b.paid = true); }
    if (arg.edit) { lotFormRows[0].qty = '12'; }
    let blocked = null;
    if (arg.noRead) { const n = window.__writes.length; window.storage.get = async () => { throw new Error('net'); }; await addLot(); window.storage.get = realGet; blocked = window.__writes.length - n; }
    if (arg.edit) { const n = window.__writes.length; await addLot(); blocked = { w: window.__writes.length - n, qty: (lotFormRows[0] || {}).qty, ship: $('lotTransportTotal').value }; if (arg.ok === false) return { dialogs, blocked, half }; }
    if (arg.reload) { lotPendingBill_ = JSON.parse(localStorage.getItem('karmto_lot_pending')); }
    if (lotFormRows.length) await addLot();
    for (const f of held) await f();
    const lots = mine();
    return { toast, kept, half, dialogs, blocked, left: lotFormRows.length, ids: new Set(lots.map(l => l.id)).size, lots, lp: mb('lotProductBills'), lt: mb('lotTransportBills'), old: JSON.stringify(window.__allLots().find(l => l.billId === 'o')) === JSON.stringify(old), pend: lotPendingBill_ || localStorage.getItem('karmto_lot_pending'), cleaned: removes() - rm0 };
  }, { T, mode, key, arg });
  const once = (r, qty = 10) => r.lots.length === 2 && r.ids === 2 && r.lp.length === 1 && r.lt.length === 1 && r.lots[0].qtyTotal === qty && r.lp[0].amount === qty * 100 + 200 && r.lt[0].amount === 300 && r.lt[0].payeeNote === 'พี่เอ' && r.left === 0 && r.old && !r.pend
    && new Set([...r.lots, ...r.lp, ...r.lt].map(x => x.billId)).size === 1;
  for (const key of ['rawLots', 'lotProductBills', 'lotTransportBills']) for (const mode of ['drop', 'late', 'slow']) {
    const r = await run(mode, key);
    check(`1 ${key} ${mode}: retry gives exactly 2 lots + 1 + 1 bill, old lot untouched`, once(r) && r.kept === 2 && r.dialogs === 0 && r.lots.every(l => !l.draws.length), r);
  }
  let r = await run('drop', 'lotTransportBills', { draw: true });
  check('2 drawn lot / paid bill before the retry are left as they are', once(r) && r.lots[0].draws.length === 1 && r.lp[0].paid === true, r);
  r = await run('drop', 'lotTransportBills', { noRead: true });
  check('3 cannot read server: nothing written, next retry completes', r.blocked === 0 && once(r), r);
  r = await run('drop', 'lotTransportBills', { edit: true });
  check('4 numbers changed after half save: asks, writes nothing, brings first bill back, then completes', r.dialogs === 1 && r.blocked.w === 0 && r.blocked.qty === '10' && r.blocked.ship === '300' && once(r), r);
  r = await run('drop', 'lotTransportBills', { edit: true, ok: false });
  check('4 cancel: nothing written, typed number kept', r.dialogs === 1 && r.blocked.w === 0 && r.blocked.qty === '12', r);
  r = await run('drop', 'rawLots', { edit: true });
  check('5 nothing reached server: edited numbers saved once without asking', r.half.join() === '0,0,0' && r.dialogs === 0 && once(r, 12), r);
  r = await run('drop', 'lotTransportBills', { readFail: true });
  check('6 step fails and fresh read fails too: nothing is deleted, retry completes', r.cleaned === 0 && r.half.join() === '2,1,0' && once(r), r);
  r = await run('drop', 'lotTransportBills', { reload: true });
  check('7 pending bill survives an app reload', once(r), r);
  r = await run('late', 'lotTransportBills', { edit: true });
  check('8 first bill already complete + different numbers: asks, OK saves a separate bill', r.dialogs === 1 && r.lots.length === 4 && r.ids === 4 && r.lp.length === 2 && r.lt.length === 2 && !r.pend, r);
  // แก้เลขหลังพลาด แล้วของเก่าเข้ามาทีหลัง (ระหว่างอ่าน / หลังคำขอใหม่พลาดอีก): ห้ามได้ล็อตเลขเก่าคู่บิลเลขใหม่
  for (const how of ['between reads', 'second try failed too']) {
    r = await page.evaluate(async ({ T, how }) => {
      const $ = id => document.getElementById(id), S = window.storage, real = S.patchOps, realGet = S.get;
      Object.keys(window.__store).filter(k => /^(rawLot|lotProductBills|lotTransportBills)/.test(k)).forEach(k => delete window.__store[k]);
      window.__store.rawLots = []; Object.keys(localStorage).filter(k => /lot/i.test(k)).forEach(k => localStorage.removeItem(k));
      rawLotsCache_ = lotProductBillsCache_ = lotTransportBillsCache_ = null; setLotPending_(null); await loadRawLots();
      lotFormRows = [{ rid: 1, productId: 'p7', qty: '10', price: '100' }]; $('lotSeller').value = 'มนต์'; $('lotBuyDate').value = T; $('lotTransportTotal').value = '100'; $('lotTransportPayee').value = 'ขนส่ง🛻'; renderLotItemRows();
      let late = null; const fail = async function () { const a = arguments; if (!late) late = () => real.apply(S, a); throw new Error('net'); };
      S.patchOps = fail; await addLot(); S.patchOps = real;
      lotFormRows[0].qty = '12'; let dialogs = 0; window.confirm = () => { dialogs++; return true; };
      if (how === 'between reads') { let n = 0; S.get = async function (k) { if (k === 'rawLots' && ++n === 2) await late(); return realGet.apply(S, arguments); }; }
      else { S.patchOps = async () => { throw new Error('net'); }; await addLot(); S.patchOps = real; await late(); }
      await addLot(); S.get = realGet; const stop = [dialogs, window.__allLots().length, (window.__store.lotProductBills || []).length];
      await addLot(); const back = lotFormRows.map(r => r.qty).join(); await addLot();
      return { late: !!late, stop, dialogs, back, qty: window.__allLots().map(l => l.qtyTotal), lp: window.__store.lotProductBills.map(b => b.amount), lt: window.__store.lotTransportBills.map(b => b.amount), left: lotFormRows.length, pend: lotPendingBill_ };
    }, { T, how });
    check(`9 old numbers land late (${how}): stops, asks, lot and bill agree`, r.stop.join() === '0,1,0' && r.dialogs === 1 && r.back === '10' && r.qty.join() === '10' && r.lp.join() === '1000' && r.lt.join() === '100' && !r.left && !r.pend, r);
  }
  // โหลดหน้าใหม่จริง: อ่านบิลค้างกลับ, รหัสผิดรูป = ไม่ใช้
  const boot = async v => { await page.evaluate(v => localStorage.setItem('karmto_lot_pending', v), v); await page.reload(); await page.waitForFunction(() => typeof addLot === 'function'); return page.evaluate(() => lotPendingBill_ && lotPendingBill_.billId); };
  check('10 real reload restores the pending bill', (await boot(JSON.stringify({ billId: 'bill1-a', sig: 'x', bill: { rows: [] } }))) === 'bill1-a');
  check('10 malformed billId is ignored', (await boot(JSON.stringify({ billId: '"><img>', sig: 'x', bill: { rows: [] } }))) === null);
  await finish(browser);
})();
