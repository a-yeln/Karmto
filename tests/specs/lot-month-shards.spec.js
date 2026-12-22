const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ล็อตแยกช่องเก็บตามเดือน: ทั้งแอปยังเห็น 'rawLots' ก้อนเดียว แต่ของจริงแยก rawLots (ก้อนเดิม) + rawLots:YYYY-MM
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const D = '2026-12-10';
  const draw = (id, date, q, over) => Object.assign({ id, date, qtyUsed: q, sellableQty: q, note: '', totalCost: q * 100, costedQty: 0, claimedQty: 0 }, over);
  const lot = (id, buyDate, qty, draws, pid = 'p4') => ({ id, billId: 'b' + id, productId: pid, seller: 'ก', buyDate, qtyTotal: qty, pricePerKg: 100, extra: 0, note: '', draws: draws || [] });
  const open = store => openApp(browser, { store: Object.assign({ ['day:' + D]: mkDay({}) }, store), date: D });
  // เครื่องที่สองจำลอง = ตัวห่อใหม่บน storage เดิม (ไม่มีอะไรค้างในหน่วยความจำ)
  const legacy = [lot('nov', '2026-11-28', 20, [draw('d1', '2026-11-30', 5)])];

  // ---- 1. ล็อตเดิมไม่ขยับ, ล็อตใหม่ลงช่องเดือน ----
  let page = await open({ rawLots: legacy });
  let r = await page.evaluate(async l => {
    await writeRootArrayOp_('rawLots', l.map(push => ({ push })), a => { rawLotsCache_ = a; });
    rawLotsCache_ = null;
    return { ids: (await loadRawLots()).map(x => x.id), store: window.__store };
  }, [lot('sep', '2026-09-03', 10), lot('oct', '2026-10-05', 10)]);
  check('Existing lots stay untouched in the old key', JSON.stringify(r.store.rawLots) === JSON.stringify(legacy));
  check('New lots go to the month they were bought', r.store['rawLots:2026-09'][0].id === 'sep' && r.store['rawLots:2026-10'][0].id === 'oct');
  check('App sees every lot as one list', JSON.stringify(r.ids) === '["nov","sep","oct"]', r.ids);
  check('Cross-month journal is cleared after success', JSON.stringify(r.store.rawLotsTxn) === '{}', r.store.rawLotsTxn);

  // ---- 2. ซื้อ ก.ย. เบิก ธ.ค. / แก้วันซื้อ: อยู่ช่องเดิม ----
  r = await page.evaluate(async d => {
    await writeRootArrayOp_('rawLots', { matchField: 'id', matchValue: 'sep', nested: { field: 'draws', push: d } }, a => { rawLotsCache_ = a; });
    const arr = await writeRootArrayOp_('rawLots', { matchField: 'id', matchValue: 'oct', set: { buyDate: '2026-11-02' } }, a => { rawLotsCache_ = a; });
    return { rem: lotRemaining(arr.find(l => l.id === 'sep')), sep: window.__store['rawLots:2026-09'][0].draws, oct: window.__store['rawLots:2026-10'], nov: window.__store['rawLots:2026-11'] };
  }, draw('dx', D, 4));
  check('A September lot drawn in December stays in September with right remaining', r.rem === 6 && r.sep[0].id === 'dx' && r.sep[0].costedQty === 0, r);
  check('Editing the buy date does not move or duplicate the lot', r.oct[0].buyDate === '2026-11-02' && !r.nov);

  // ---- 3. ลบล็อต/ลบทั้งบิล ----
  r = await page.evaluate(async () => {
    const arr = await writeRootArrayOp_('rawLots', [{ remove: { matchField: 'billId', matchValue: 'boct', matchAll: true } }, { remove: { matchField: 'id', matchValue: 'boct' } }], a => { rawLotsCache_ = a; });
    return { ids: arr.map(l => l.id), oct: window.__store['rawLots:2026-10'] };
  });
  check('Deleting a bill removes only its lots', JSON.stringify(r.ids) === '["nov","sep"]' && r.oct.length === 0, r);
  await page.close();

  // ---- 4. ตัดต้นทุนข้ามเดือนผ่านฟังก์ชันจริง (FIFO เก่าก่อน) ----
  const cross = () => ({
    rawLots: [lot('nov', '2026-11-28', 20, [draw('a', '2026-11-30', 5)])],
    'rawLots:2026-12': [lot('dec', '2026-12-05', 20, [draw('b', '2026-12-06', 5)])],
    rawLotMonths: { '2026-12': 1 },
  });
  const costed = `(()=>({a:window.__store.rawLots[0].draws[0].costedQty, b:window.__store['rawLots:2026-12'][0].draws[0].costedQty, n:(window.__store['day:${D}'].purchases||[]).reduce((s,p)=>s+p.sellableQty,0), txn:Object.keys(window.__store.rawLotsTxn||{}).length}))()`;
  // fail(n, mode): ให้การเขียนครั้งที่ n.. ของช่องนั้นพัง; mode 'late' = เขียนเข้าจริงแต่ตอบเป็น error
  const breakShard = (pg, key, times, mode) => pg.evaluate(({ key, times, mode }) => {
    const base = Object.getPrototypeOf(window.storage), orig = base.patchOps.bind(base); let n = 0;
    base.patchOps = async (k, ops, arr) => {
      const bad = k === key && n < times && (mode !== 'clear' || ops.some(o => o.deleteKey));
      if (!bad) return orig(k, ops, arr);
      n++; if (mode === 'late') await orig(k, ops, arr);
      throw new Error('Network error: 500');
    };
  }, { key, times, mode });

  page = await open(cross());
  r = await page.evaluate(async () => (await confirmLotSettle_('p4', { qty: 7 })).ok);
  let c = await page.evaluate(costed);
  check('Settling 7 across two months takes the oldest first (5 + 2)', r && c.a === 5 && c.b === 2 && c.n === 7 && c.txn === 0, c);
  await page.close();

  page = await open(cross()); await breakShard(page, 'rawLots:2026-12', 99);
  r = await page.evaluate(async () => (await confirmLotSettle_('p4', { qty: 7 })).ok);
  c = await page.evaluate(costed);
  check('Second month fails: nothing is kept, no cost entry', !r && c.a === 0 && c.b === 0 && c.n === 0 && c.txn === 0, c);
  await page.close();

  page = await open(cross()); await breakShard(page, 'rawLots:2026-12', 99, 'late');
  r = await page.evaluate(async () => (await confirmLotSettle_('p4', { qty: 7 })).ok);
  c = await page.evaluate(costed);
  check('Reply lost but both months written: counted as success once', r && c.a === 5 && c.b === 2 && c.n === 7, c);
  await page.close();

  page = await open(cross()); await breakShard(page, 'rawLotsTxn', 99, 'clear');
  r = await page.evaluate(async () => (await confirmLotSettle_('p4', { qty: 7 })).ok);
  c = await page.evaluate(costed);
  check('Journal cannot be cleared: still success, not undone', r && c.a === 5 && c.b === 2 && c.n === 7 && c.txn === 1, c);
  c = await page.evaluate(async () => { rawLotsCache_ = null; const l = await loadRawLots(); return l.map(x => x.draws[0].costedQty); }).catch(() => 'err');
  check('Reading again keeps the settled cost', JSON.stringify(c) === '[5,2]', c);
  await page.close();

  page = await open(cross()); await breakShard(page, 'rawLotsTxn', 99);
  r = await page.evaluate(async () => (await confirmLotSettle_('p4', { qty: 7 })).ok);
  c = await page.evaluate(costed);
  check('Journal cannot be written: no month is touched', !r && c.a === 0 && c.b === 0 && c.n === 0, c);
  await page.close();

  // ---- 5. เครื่องอื่นปิดแอปกลางทาง ----
  const half = age => { const s = cross(); s.rawLots[0].draws[0].costedQty = 5;
    s.rawLotsTxn = { t1: { dev: 'x', sess: 'other', ts: Date.now() - age, items: [{ t: 'f', k: 'rawLots', l: 'nov', d: 'a', b: { costedQty: 0 }, a: { costedQty: 5 } }, { t: 'f', k: 'rawLots:2026-12', l: 'dec', d: 'b', b: { costedQty: 0 }, a: { costedQty: 2 } }] } }; return s; };
  page = await open(half(10 * 60000));
  r = await page.evaluate(async () => (await loadRawLots()).map(l => l.draws[0].costedQty));
  c = await page.evaluate(costed);
  check('A half-written settle left by a dead device is undone on read', JSON.stringify(r) === '[0,0]' && c.a === 0 && c.txn === 0, { r, c });
  await page.close();
  page = await open(half(5000));
  r = await page.evaluate(async () => (await confirmLotSettle_('p4', { qty: 3 })).ok);
  c = await page.evaluate(costed);
  check('While another device is mid-write, settling here is refused', !r && c.a === 5 && c.b === 0 && c.n === 0 && c.txn === 1, c);
  await page.close();
  // costedQty ที่ไม่เคยมี (รอบเบิกเก่า = ตัดครบแล้ว) ย้อนแล้วต้องไม่มีเหมือนเดิม ไม่ใช่ 0/null
  { const s = half(10 * 60000); s.rawLotsTxn.t1.items[0].b = {}; page = await open(s); }
  r = await page.evaluate(async () => { const d = (await loadRawLots())[0].draws[0]; return ['costedQty' in d, drawPendingQty_(d), d.id]; });
  check('Undo restores "no costedQty field", not zero', JSON.stringify(r) === '[false,0,"a"]', r);
  await page.close();

  // ---- 6. อ่านไม่ครบ = error ห้ามคืนล็อตบางส่วน ----
  for (const [name, hide] of [['a month', 'rawLots:2026-12'], ['the old key', 'rawLots']]) {
    page = await open(cross());
    r = await page.evaluate(async hide => {
      const orig = window.bulkGetStorageImpl; window.bulkGetStorageImpl = async k => { const v = await orig(k); v[hide] = null; return v; };
      rawLotsCache_ = null;
      try { return (await loadRawLots()).length; } catch (e) { return e.message.indexOf('Key not found') === 0 ? 'notfound' : 'error'; }
    }, hide);
    check(`Reading ${name} comes back empty: error, never a partial list`, r === 'error', r);
    await page.close();
  }
  { const s = cross(); delete s.rawLotMonths; s['rawLots:2025-03'] = [lot('old', '2025-03-01', 1)]; page = await open(s); }
  r = await page.evaluate(async () => ({ n: (await loadRawLots()).length, idx: Object.keys(window.__store.rawLotMonths).sort() }));
  check('A lost month index is rebuilt from the real keys, old months included', r.n === 3 && JSON.stringify(r.idx) === '["2025-03","2026-12"]', r);
  await page.close();
  { const s = cross(); s.wasteRecords = []; s.rawLotsTxn = { bad: { sess: 'x', ts: 1, items: [{ t: 'del', k: 'wasteRecords', l: 'z', o: { id: 'z' } }, { t: 'f', k: 'rawLots', l: 'nov' }] } }; page = await open(s); }
  r = await page.evaluate(async () => { const n = (await loadRawLots()).length; await writeRootArrayOp_('rawLots', { matchField: 'id', matchValue: 'dec', set: { note: 'ok' } }, () => {}); return [n, window.__store.wasteRecords.length, window.__store['rawLots:2026-12'][0].note]; });
  check('A malformed journal touches nothing and does not block writes', JSON.stringify(r) === '[2,0,"ok"]', r);
  await page.close();
  page = await open({});
  check('Brand-new shop with no lots reads as empty', (await page.evaluate(async () => (await loadRawLots()).length)) === 0);
  await page.close();

  // ---- 7. 4 เดือนรวมเกิน 50,000 ตัวอักษร / เดือนเดียวเต็ม ----
  page = await open({ rawLots: legacy });
  r = await page.evaluate(async mk => {
    const out = {};
    for (const m of ['09', '10', '11', '12']) {
      const lots = Array.from({ length: 40 }, (_, i) => ({ id: `m${m}-${i}`, billId: `b${m}-${i}`, productId: 'p4', buyDate: `2026-${m}-0${1 + i % 5}`, qtyTotal: 20, pricePerKg: 100, extra: 0, note: 'x'.repeat(450), draws: [] }));
      await writeRootArrayOp_('rawLots', lots.map(push => ({ push })), a => { rawLotsCache_ = a; });
    }
    rawLotsCache_ = null; const all = await loadRawLots();
    out.total = JSON.stringify(all).length; out.n = all.length;
    out.max = Math.max(...Object.keys(window.__store).filter(k => k.startsWith('rawLots')).map(k => JSON.stringify(window.__store[k]).length));
    out.warn = Object.keys(storageSizeWarnings_);
    const before = JSON.stringify(window.__store['rawLots:2026-12']);
    try { await writeRootArrayOp_('rawLots', Array.from({ length: 60 }, (_, i) => ({ push: { id: 'z' + i, buyDate: '2026-12-09', note: 'y'.repeat(450), draws: [] } })), () => {}); out.full = 'written'; }
    catch (e) { out.full = !!e.lotShardFull; }
    out.same = before === JSON.stringify(window.__store['rawLots:2026-12']);
    return out;
  });
  check('Four months together exceed one cell yet all are kept', r.total > 80000 && r.n === 161 && r.max < 42000 && r.warn.length === 0, r);
  check('A month that would overflow is refused before writing', r.full === true && r.same, r.full);
  await page.close();

  // ---- 8. ปิดเดือน + ออฟไลน์ ----
  page = await open({ rawLots: legacy, closedMonths: { '2026-10': { at: 'x', dev: 'y' } } });
  r = await page.evaluate(async l => {
    await loadClosedMonths_(); const out = {};
    try { await writeRootArrayOp_('rawLots', { push: l[0] }, () => {}); out.closed = 'written'; } catch (e) { out.closed = e.monthLocked; }
    await loadRawLots();
    window.__forceOffline = true;
    await writeRootArrayOp_('rawLots', { push: l[1] }, a => { rawLotsCache_ = a; });
    out.offline = window.__store['rawLots:2026-12'] === undefined;
    window.__forceOffline = false; await flushOfflineQueue_(); await flushOfflineQueue_();
    out.after = (window.__store['rawLots:2026-12'] || []).map(x => x.id);
    return out;
  }, [lot('o', '2026-10-05', 1), lot('off', '2026-12-08', 1)]);
  check('Closed month still refuses new lots', r.closed === '2026-10' , r);
  check('A lot saved offline lands in its month once', r.offline && JSON.stringify(r.after) === '["off"]', r);
  await page.close();

  page = await open({ rawLots: legacy });
  r = await page.evaluate(async () => {
    window.alert = m => { window.__al = m; }; await loadRawLots(); await loadLotProductBills();
    lotProductBillsCache_ = []; window.__forceOffline = true;
    await writeRootArrayOp_('rawLots', { push: { id: 'big', billId: 'BB', buyDate: '2026-12-08', note: 'x'.repeat(50000), draws: [] } }, a => { rawLotsCache_ = a; });
    await writeRootArrayOp_('lotProductBills', { push: { id: 'lpBB', billId: 'BB', amount: 900 } }, a => { lotProductBillsCache_ = a; });
    await writeRootArrayOp_('lotProductBills', { push: { id: 'lpCC', billId: 'CC', amount: 5 } }, a => { lotProductBillsCache_ = a; });
    window.__forceOffline = false; await flushOfflineQueue_(); await flushOfflineQueue_();
    return { bills: window.__store.lotProductBills.map(b => b.id), parked: readOfflineParked_().length, q: readOfflineQueue_().length, al: !!window.__al, badge: document.getElementById('offlineQueueBadge').textContent };
  });
  check('Offline lot that cannot fit is parked with its bill; the rest is sent', JSON.stringify(r.bills) === '["lpCC"]' && r.parked === 2 && r.q === 0 && r.al && r.badge.includes('พักไว้ 2'), r);
  await page.close();

  // ---- 9. สำรอง/กู้คืน ----
  const restore = (pg, payload) => pg.evaluate(async p => { window.__asked = []; window.confirm = m => { window.__asked.push(m); return !p.__no; }; await importAllData({ text: async () => JSON.stringify(p) }); rawLotsCache_ = null; return { ids: (await loadRawLots()).map(l => l.id).sort(), asked: window.__asked.join(), toast: document.getElementById('toast').textContent, store: window.__store }; }, payload);
  const c0 = cross();
  page = await open(c0);
  r = await page.evaluate(async () => {
    let blob = null; const o = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return o(b); };
    await exportAllData(); const p = JSON.parse(await blob.text()); return { ids: p.rawLots.map(l => l.id), extra: Object.keys(p).filter(k => k.startsWith('rawLots:')) };
  });
  check('App backup file holds every month in rawLots', JSON.stringify(r) === '{"ids":["nov","dec"],"extra":[]}', r);
  r = await page.evaluate(async () => {
    let made = false; URL.createObjectURL = () => { made = true; return 'x'; };
    const orig = window.bulkGetStorageImpl; window.bulkGetStorageImpl = async k => { const v = await orig(k); if ('rawLots:2026-12' in v) v['rawLots:2026-12'] = null; return v; };
    await exportAllData(); window.bulkGetStorageImpl = orig; return made;
  });
  check('Backup with an unreadable month is not produced', r === false);
  r = await restore(page, { rawLots: [] });
  check('A file with an empty lot list does not wipe existing lots', JSON.stringify(r.ids) === '["dec","nov"]' && r.toast.includes('คง 2 ล็อต') && r.asked.includes('Dec 2026: 1 ล็อต'), r);
  r = await restore(page, { rawLots: c0.rawLots, 'rawLots:2026-10': [lot('oct', '2026-10-05', 3)] });
  check('Daily-backup file (old key + months) restores its lots and keeps the December lot it lacks', JSON.stringify(r.ids) === '["dec","nov","oct"]' && r.store['rawLots:2026-12'].length === 1 && r.store['rawLots:2026-10'].length === 1, r.ids);
  r = await page.evaluate(() => JSON.stringify(window.__store));
  { const before = r; await restore(page, { __no: true, rawLots: c0.rawLots, debts: [{ id: 'zz' }] }); r = before === await page.evaluate(() => JSON.stringify(window.__store)); }
  check('Old daily file without the new months: pressing cancel changes nothing', r);
  await page.close();
  page = await open({});
  r = await restore(page, { rawLots: [c0.rawLots[0], c0['rawLots:2026-12'][0]] });
  check('Restoring into an empty system splits by month', JSON.stringify(r.ids) === '["dec","nov"]' && r.store['rawLots:2026-11'].length === 1 && r.store['rawLots:2026-12'].length === 1 && !r.store.rawLots, r.ids);
  await page.close();

  // บิลที่จ่ายแล้ว + เคลมของล็อตที่คงไว้ ต้องไม่ถูกไฟล์เก่าย้อน
  const paidStore = () => { const s = cross(); const d = s['rawLots:2026-12'][0]; d.billId = 'bdec'; d.draws = [draw('dd', '2026-12-16', 10, { costedQty: 8, claimedQty: 2 })];
    s.lotProductBills = [{ id: 'pN', billId: 'bnov', amount: 1, paid: true }, { id: 'pD', billId: 'bdec', amount: 2000, paid: true, paidDate: '2026-12-15' }];
    s.lotTransportBills = [{ id: 'tD', billId: 'bdec', amount: 200, payee: 'ข', paid: true, paidDate: '2026-12-15' }];
    s.wasteRecords = [{ id: 'w1', date: '2026-12-16', productId: 'p4', qty: 2, reason: 'claim', lotClaimAllocations: [{ lotId: 'dec', drawId: 'dd', qty: 2 }] }]; return s; };
  const oldFile = { rawLots: c0.rawLots, lotProductBills: [{ id: 'pN', billId: 'bnov', amount: 1, paid: false }, { id: 'pD', billId: 'bdec', amount: 2000, paid: false }], lotTransportBills: [], wasteRecords: [], debts: [{ id: 'zz' }] };
  page = await open(paidStore());
  r = await restore(page, oldFile);
  r = await page.evaluate(async asked => { await ensureLotBillRecords(await loadRawLots()); const s = window.__store; return { p: s.lotProductBills.filter(b => b.id !== 'pN').map(b => [b.id, b.paid]), n: s.lotProductBills.find(b => b.id === 'pN').paid, t: s.lotTransportBills.filter(b => b.billId === 'bdec').map(b => [b.id, b.paid, b.payee]), w: s.wasteRecords.map(w => w.id), asked }; }, r.asked);
  check('Old file: a kept lot keeps its paid bills and claim; other bills follow the file', JSON.stringify([r.p, r.n, r.t, r.w]) === '[[["pD",true]],false,[["tD",true,"ข"]],["w1"]]' && r.asked.includes('2 ใบ') && r.asked.includes('เคลม 1'), r);
  await page.close();
  page = await open(paidStore());
  r = await page.evaluate(async f => { const before = JSON.stringify([window.__store.lotProductBills, window.__store.rawLots, window.__store.debts]);
    window.confirm = () => { window.__store['rawLots:2026-12'][0].draws[0].costedQty = 5; return true; };
    await importAllData({ text: async () => JSON.stringify(f) });
    return [before === JSON.stringify([window.__store.lotProductBills, window.__store.rawLots, window.__store.debts]), window.__store['rawLots:2026-12'][0].draws[0].costedQty, document.getElementById('toast').textContent]; }, oldFile);
  check('Another device edits a lot while the question is open: nothing is imported', r[0] && r[1] === 5 && r[2].includes('อีกเครื่อง'), r);
  await page.close();
  page = await open({});
  { const many = (pre, n) => Array.from({ length: n }, (_, i) => Object.assign(lot(pre + i, '2026-12-05', 5), { note: 'x'.repeat(1000) }));
    r = await restore(page, { rawLots: many('a', 25), 'rawLots:2026-12': many('b', 25) }); }
  check('Restoring one month larger than a cell keeps every lot', r.ids.length === 50 && Object.keys(r.store).filter(k => /^rawLots($|:)/.test(k)).every(k => JSON.stringify(r.store[k]).length <= 49500), [r.ids.length, r.toast]);
  await page.close();
  { const s = cross(); s.rawLotsTxn = { fut: { sess: 'x', ts: 1e15, items: [] } }; page = await open(s); }
  r = await page.evaluate(async () => { await loadRawLots(); await writeRootArrayOp_('rawLots', { matchField: 'id', matchValue: 'dec', set: { note: 'ok' } }, () => {}); return window.__store['rawLots:2026-12'][0].note; });
  check('A journal dated far in the future does not lock lots forever', r === 'ok', r);
  await page.close();

  // เครื่องที่เคยเห็นล็อตแล้วระบบถูกล้าง → ยังกู้คืนได้
  page = await open(cross());
  r = await page.evaluate(async () => { await loadRawLots(); Object.keys(window.__store).filter(k => k.startsWith('rawLot')).forEach(k => delete window.__store[k]); rawLotsCache_ = null; return (await loadRawLots()).length; });
  check('A wiped system reads as empty on a phone that saw lots before', r === 0, r);
  r = await restore(page, { rawLots: c0['rawLots:2026-12'] });
  check('…and can be restored from that phone', JSON.stringify(r.ids) === '["dec"]', r);
  await page.close();

  // ---- 10. แอปเวอร์ชันเก่าเขียนก้อนเดิมตรงๆ ----
  page = await open(cross());
  r = await page.evaluate(async l => { window.__store.rawLots.push(l[0], l[1]); rawLotsCache_ = null; return (await loadRawLots()).map(x => [x.id, x.qtyTotal]); }, [lot('oldapp', '2026-12-09', 7), lot('dec', '2026-12-05', 99)]);
  check('A lot added by an old app version is seen; a duplicate id is not counted twice', JSON.stringify(r) === '[["nov",20],["oldapp",7],["dec",20]]', r);
  await page.close();

  await finish(browser);
})();
