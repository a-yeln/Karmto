const path = require('path');
const fs = require('fs');
const { launch, openApp, makeChecker } = require('../helpers');

// 🧾 ลงบิลซื้อสดเป็นก้อน: ดูก่อน → กดบันทึกเอง; รูปเดียวกับ addPurchase (paid:false), ไม่ลงซ้ำของเดิม, ไม่แตะล็อต/ของเหลือ
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const T = '2026-12-30';
const GOOD = [
  '# เลขสมมติทั้งหมด',
  '2026-12-02 | ผู้ขาย=ร้าน ก | กุ้งตัดปาก=40@100 | รวม=4000',
  '2/12/2569 | ผู้ขาย=ร้าน ข | กุ้งแช่=10@100>12 | กุ้งดอง=4@100>5 | หมึก=3@50 | นางรม=2@100+20>30 | รวม=1,770 | หมายเหตุ=ทดสอบ <b>x</b>',
  '2026-12-04 | ผู้ขาย=ร้าน ก | กุ้งตัดปาก=30@110 | รวม=3300',
].join('\n');
const LOT = { id: 'L1', productId: 'p7', seller: 'ตลาด', buyDate: '2026-12-01', qtyTotal: 20, pricePerKg: 180, extra: 0, note: '', draws: [], billId: 'L1' };

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const open = async (store, viewport = { width: 420, height: 1400 }) => {
    const page = await openApp(browser, { store, date: T, viewport });
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    await page.evaluate(async () => {
      settings.purchaseSellers = ['ร้าน ก', 'ร้าน ข', 'ร้าน ค', 'อื่นๆ'];
      await switchTab('purchase');
      const h = document.querySelector('#purchSecBillImport > h3');
      window.__startFolded = h.nextElementSibling.classList.contains('collapsed');
      purchHubSet_('t-bill', { noScroll: true });
      window.__writes.length = 0;
    });
    await page.waitForTimeout(300);
    return page;
  };
  const preview = async (page, text) => { await page.fill('#billImportText', text); await page.click('#billImportPreviewBtn'); await page.waitForTimeout(300); };
  const state = page => page.evaluate(() => {
    const b = document.getElementById('billImportSaveBtn'), n = s => document.querySelectorAll(`[data-billimp="${s}"]`).length;
    return { shown: b.style.display !== 'none', disabled: b.disabled, btn: b.textContent, ok: n('ok'), dup: n('dup'), err: n('err'),
      text: document.getElementById('billImportPreview').innerText, writes: window.__writes.filter(w => !w.key.startsWith('actlog')).length };
  });
  const save = async page => { await page.click('#billImportSaveBtn'); await page.waitForFunction(() => !billImportInFlight_, null, { timeout: 10000 }); await page.waitForTimeout(200); };
  const pu = (page, iso) => page.evaluate(iso => (window.__store['day:' + iso] || {}).purchases || [], iso);

  // 1) ดูก่อนไม่เขียน → บันทึก 3 บิล รูปข้อมูลเหมือนฟอร์มซื้อ
  {
    const page = await open({ rawLots: [LOT], 'day:2026-12-02': { orders: { '12': { p1: 2 } }, purchases: [], expenses: [{ id: 'e1', category: 'น้ำแข็ง', amount: 80 }], leftoverOut: { p1: 1 } } });
    check('1 folded by default', await page.evaluate(() => window.__startFolded));
    await preview(page, GOOD);
    let s = await state(page);
    check('1 preview: 3 bills ready ฿9,070, no writes', s.ok === 3 && s.err === 0 && s.shown && !s.disabled && s.btn.includes('9,070') && s.writes === 0, s);
    check('1 note is escaped', await page.evaluate(() => !document.querySelector('#billImportPreview .subhint b') && document.getElementById('billImportPreview').innerText.includes('<b>x</b>')));
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    await (await page.$('#purchSecBillImport')).screenshot({ path: path.join(SHOT_DIR, 'purchase-bulk-import-420.png') });
    await save(page);
    const d2 = await pu(page, '2026-12-02'), d4 = await pu(page, '2026-12-04');
    const oy = d2.find(e => e.productId === 'p7'), mon = d2.filter(e => e.seller === 'ร้าน ข');
    check('1 saved 5 + 1 rows, all unpaid, unique ids', d2.length === 5 && d4.length === 1 && [...d2, ...d4].every(e => e.paid === false) && new Set([...d2, ...d4].map(e => e.id)).size === 6, d2);
    check('1 oyster 2kg ×100 +20 → 30 jars', oy.qty === 2 && oy.price === 100 && oy.extra === 20 && oy.sellableQty === 30, oy);
    check('1 ร้าน ข rows share one billId, single-row bill has none, no yield = null', new Set(mon.map(e => e.billId)).size === 1 && !!mon[0].billId && !d4[0].billId && d4[0].sellableQty === null, { mon, d4 });
    check('1 totals 5,770 and 3,300', await page.evaluate(() => [2, 4].map(n => window.__store[`day:2026-12-0${n}`].purchases.reduce((a, e) => a + purchaseCostTotal(e), 0)).join() === '5770,3300'));
    const r = await page.evaluate(() => ({ d: window.__store['day:2026-12-02'], lots: JSON.stringify(window.__store.rawLots), w: window.__writes.filter(w => !w.key.startsWith('actlog')).map(w => w.op + ' ' + w.key), t: document.getElementById('billImportText').value }));
    check('1 orders/expenses/leftover/lots untouched', r.d.orders['12'].p1 === 2 && r.d.expenses.length === 1 && r.d.leftoverOut.p1 === 1 && r.lots === JSON.stringify([LOT]), r.d);
    check('1 one patchOps per day, nothing else, box cleared', r.w.sort().join() === 'patchOps day:2026-12-02,patchOps day:2026-12-04' && r.t === '', r.w);

    // 2) วางซ้ำ → ข้ามหมด
    await preview(page, GOOD);
    s = await state(page);
    check('2 re-paste: all skipped, no save button', s.dup === 3 && s.ok === 0 && !s.shown, s);
    await page.close();
  }

  // 3) วันที่ลงไว้บางส่วน/ผู้ขายชื่ออื่น → ลงเฉพาะที่ขาด; รายการจากล็อตไม่นับว่าซ้ำ
  {
    const old = [{ id: 'a', productId: 'p1', seller: 'ร้าน ข', qty: 10, price: 100, extra: 0, sellableQty: 12, note: '', paid: false },
      { id: 'b', productId: 'p3', seller: 'ร้าน ค', qty: 40, price: 100, extra: 0, sellableQty: null, note: '', paid: false },
      { id: 'c', productId: 'p7', seller: 'ล็อต', qty: 1, price: 100, extra: 0, sellableQty: 15, note: '', paid: true, fromLot: true, lotSettle: true }];
    const page = await open({ 'day:2026-12-02': { orders: {}, purchases: old, expenses: [] } });
    await preview(page, GOOD);
    const s = await state(page);
    check('3 ตัดปาก from another seller = skipped, ร้าน ข adds only missing rows', s.dup === 1 && s.ok === 2 && s.text.includes('ร้าน ค') && s.btn.includes('4,070') && s.text.includes('ต้นทุนจากล็อต'), s);
    await save(page);
    const d2 = await pu(page, '2026-12-02');
    check('3 old rows unchanged, added p2/p5/p7 only', JSON.stringify(d2.slice(0, 3)) === JSON.stringify(old) && d2.slice(3).map(e => e.productId).join() === 'p2,p5,p7', d2);
    await page.close();
  }

  // 4) ผิด = ล็อกปุ่มทั้งก้อน
  {
    const page = await open({});
    await page.evaluate(() => { window.__store.closedMonths = { '2026-11': true }; });
    const bad = ['2026-12-02 | ผู้ขาย=ร้าน ข | หมึก=4@50 | รวม=999', '2026-12-03 | ผู้ขาย=ใครไม่รู้ | หมึก=4@50 | รวม=200', '2026-12-05 | ผู้ขาย=ร้าน ข | นางรม=2@100 | รวม=200',
      '2026-12-31 | ผู้ขาย=ร้าน ข | หมึก=1@50 | รวม=50', '2026-11-30 | ผู้ขาย=ร้าน ข | หมึก=1@50 | รวม=50', '2026-13-40 | ผู้ขาย=ร้าน ข | หมึก=1@50', '2026-12-06 | ผู้ขาย=ร้าน ข | ปลาทู=1@50', '2026-12-07 | หมึก=1@50 | รวม=50',
      '2026-12-04 | ผู้ขาย=ร้าน ก | กุ้งตัดปาก=30@110 | รวม=3300', '2026-12-04 | ผู้ขาย=ร้าน ข | กุ้งตัดปาก=1@100 | รวม=100'];
    await preview(page, bad.join('\n'));
    const s = await state(page);
    check('4 wrong total / seller / no jar count / future / closed / date / product / no seller / repeated: 9 errors, save locked', s.err === 9 && s.ok === 1 && s.disabled, s);
    check('4 nothing written', s.writes === 0);
    await preview(page, ['2026-12-08 | ผู้ขาย=ร้าน ข | หมึก=4@50', '2026-12-09 | ผู้ขาย=ร้าน ข | หมึก=1,5@50 | รวม=750', '2025-12-09 | ผู้ขาย=ร้าน ข | หมึก=1@50 | รวม=50'].join('\n'));
    const s2 = await state(page);
    check('4 missing รวม= and "1,5" are errors; last year only warns', s2.err === 2 && s2.ok === 1 && s2.disabled && s2.text.includes('เก่ากว่า 6 เดือน'), s2);
    await preview(page, Array(101).fill(bad[8]).join('\n'));
    check('4 over 100 lines: locked', (await state(page)).text.includes('ไม่เกิน 100'));
    await page.evaluate(() => { window.__store.closedMonths = { '2026-12': true }; });
    await preview(page, bad[8]);
    check('4 month just closed on another device: blocked', (await state(page)).err === 1);
    await page.evaluate(() => { delete window.__store.closedMonths; });
    await preview(page, bad[8]);
    await page.fill('#billImportText', bad[8] + ' ');
    check('4 editing text hides save', !(await state(page)).shown);
    await page.close();
  }

  // 5) อีกเครื่องลงไปก่อนหลังกดดู → ไม่บันทึก โชว์ผลใหม่; อ่านวันไม่ได้/ออฟไลน์ → ไม่ให้บันทึก
  {
    const page = await open({ 'day:2026-12-04': { orders: {}, purchases: [], expenses: [] } });
    await preview(page, GOOD);
    await page.evaluate(() => window.__store['day:2026-12-04'].purchases.push({ id: 'z', productId: 'p3', seller: 'ร้าน ก', qty: 30, price: 110, extra: 0, sellableQty: null, note: '', paid: false }));
    await save(page);
    let s = await state(page);
    check('5 changed on another device: nothing written, new preview 2 ready + 1 skipped', s.writes === 0 && s.ok === 2 && s.dup === 1 && s.shown && !s.disabled, s);
    await page.evaluate(() => { window.__bg = window.bulkGetStorageImpl; window.bulkGetStorageImpl = async () => { throw new Error('net'); }; });
    await preview(page, GOOD); s = await state(page);
    check('5 cannot read days: no save button', !s.shown && s.ok === 0 && s.text.includes('เช็ครายการเดิมไม่ได้'), s);
    await page.evaluate(() => { window.bulkGetStorageImpl = window.__bg; window.__forceOffline = true; });
    await preview(page, GOOD); s = await state(page);
    check('5 offline: no save button', !s.shown && s.ok === 0, s);
    await page.close();
  }

  // 6) เน็ตสะดุดกลางทาง: วันแรกเข้าแล้ว วันที่สองพัง → ดูใหม่เหลือเฉพาะที่ขาด; ตอบกลับหายแต่เขียนเข้า = ไม่ซ้ำ
  {
    const page = await open({});
    await preview(page, GOOD);
    await page.evaluate(() => { window.__po = window.storage.patchOps; window.storage.patchOps = async (k, ...a) => { if (k === 'day:2026-12-04') throw new Error('net'); const r = await window.__po(k, ...a); if (k === 'day:2026-12-02') throw new Error('late'); return r; }; });
    await save(page);
    check('6 lost reply on day 1 still counted once; day 2 not written', (await pu(page, '2026-12-02')).length === 5 && (await pu(page, '2026-12-04')).length === 0);
    let s = await state(page);
    check('6 says 2/3 saved, text kept', s.text.includes('2/3') && !s.shown && (await page.inputValue('#billImportText')) === GOOD, s);
    await page.evaluate(() => { window.storage.patchOps = window.__po; });
    await preview(page, GOOD); s = await state(page);
    check('6 preview again: only the missing bill left', s.ok === 1 && s.dup === 2, s);
    await save(page);
    check('6 finished: 5 + 1 rows, no doubles', (await pu(page, '2026-12-02')).length === 5 && (await pu(page, '2026-12-04')).length === 1);
    await page.close();
  }

  // 6.1) คำขอแรกถึงช้า (หลังผู้ใช้กดใหม่จนเสร็จ) → ยังแถวเดียว
  {
    const page = await open({}); const one = GOOD.split('\n')[3];
    await page.evaluate(() => { window.__po = window.storage.patchOps; window.__late = []; window.storage.patchOps = async (k, ...a) => { if (k.startsWith('day:')) { window.__late.push([k, ...a]); throw new Error('timeout'); } return window.__po(k, ...a); }; });
    await preview(page, one); await save(page);
    check('6.1 timed out: nothing in yet', (await pu(page, '2026-12-04')).length === 0);
    await page.evaluate(() => { window.storage.patchOps = window.__po; });
    await preview(page, one); await save(page);
    await page.evaluate(async () => { for (const a of window.__late) await window.__po(...a); });
    check('6.1 late first request lands after the second: still 1 row', (await pu(page, '2026-12-04')).length === 1);
    await page.close();
  }
  // 6.2) อีกเครื่องลงสินค้าเดียวกันแทรกหลังเช็คสดก่อนเขียน → ถอนเฉพาะของเรา บอกผู้ใช้; ถอนไม่สำเร็จ = บอกให้ไปลบ
  for (const failUndo of [false, true]) {
    const page = await open({});
    await preview(page, GOOD);
    await page.evaluate(failUndo => { window.__po = window.storage.patchOps; let n = 0; window.storage.patchOps = async (k, ops, ...a) => {
      if (k === 'day:2026-12-04') { n++;
        if (n === 1) { const d = window.__store[k] = window.__store[k] || { orders: {} }; (d.purchases = d.purchases || []).push({ id: 'other', productId: 'p3', seller: 'ร้าน ค', qty: 30, price: 110, extra: 0, sellableQty: null, note: '', paid: false }); }
        else if (failUndo) throw new Error('net'); }
      return window.__po(k, ops, ...a); }; }, failUndo);
    await save(page);
    const d4 = await pu(page, '2026-12-04'), s = await state(page), txt = await page.inputValue('#billImportText');
    if (failUndo) check('6.2 undo failed: tells which day to clean', d4.length === 2 && s.text.includes('ออกให้ไม่สำเร็จ') && s.text.includes('กุ้งตัดปาก') && s.text.includes('04/12/2026'), s);
    else check('6.2 other device wins, ours withdrawn, user told, text kept', d4.length === 1 && d4[0].id === 'other' && s.text.includes('ไม่ได้ลง 04/12/2026') && s.text.includes('5,770') && txt === GOOD, { d4, s });
    await page.close();
  }
  // 6.2ข) เข้าแล้วแต่คำตอบหาย และอีกเครื่องกดจ่ายไปแล้ว → คงแถวที่จ่ายแล้ว ไม่ทับกลับเป็นรอจ่าย
  {
    const page = await open({});
    await preview(page, GOOD.split('\n')[3]);
    await page.evaluate(() => { window.__po = window.storage.patchOps; let n = 0; window.storage.patchOps = async (k, ops, ...a) => { if (!k.startsWith('day:')) return window.__po(k, ops, ...a); n++; window.__n = n; const r = await window.__po(k, JSON.parse(JSON.stringify(ops)), ...a);
      if (n === 1) { const d = window.__store[k]; d.purchases[0].paid = true; d.purchaseGroupPayment = { 'ร้าน ก': { paid: true, paidDate: '2026-12-30', extra: 0 } }; throw new Error('late'); } return r; }; });
    await save(page);
    const d4 = await pu(page, '2026-12-04');
    check('6.2b landed then paid elsewhere: row kept and still paid, not resent', d4.length === 1 && d4[0].paid === true && await page.evaluate(() => window.__n) === 1, d4);
    await page.close();
  }
  // 6.2ค) อีกเครื่องจ่ายบิลก่อนรายการเราเข้า แล้วคำตอบหาย → ถอนของเรา บอกผู้ใช้; เข้าแล้วจ่ายแล้วแต่มีแถวซ้ำ → ไม่ถอน แต่เตือน; อ่านซ้ำไม่ได้ → หยุด ไม่ส่งซ้ำ
  for (const how of ['paidBefore', 'paidTwin', 'unreadable']) {
    const row = { id: 'a', productId: 'p5', seller: 'ร้าน ก', qty: 2, price: 50, extra: 0, sellableQty: null, note: '', paid: false };
    const page = await open({ 'day:2026-12-04': { orders: {}, purchases: [row], expenses: [], purchaseGroupPayment: {} } });
    await preview(page, GOOD.split('\n')[3]);
    await page.evaluate(how => { window.__po = window.storage.patchOps; window.__n = 0; window.storage.patchOps = async (k, ops, ...a) => { if (!k.startsWith('day:')) return window.__po(k, ops, ...a); const n = ++window.__n; const clean = JSON.parse(JSON.stringify(ops));
      const pay = () => { const d = window.__store[k]; d.purchases.forEach(e => { e.paid = true; }); d.purchaseGroupPayment = { 'ร้าน ก': { paid: true, paidDate: '2026-12-30', extra: 0 } }; };
      if (n === 1 && how === 'paidBefore') pay();
      const r = await window.__po(k, clean, ...a);
      if (n === 1 && how === 'paidTwin') { window.__store[k].purchases.push({ id: 'other', productId: 'p3', seller: 'ร้าน ก', qty: 30, price: 110, extra: 0, sellableQty: null, note: '', paid: true }); pay(); }
      if (n === 1 && how === 'unreadable') window.bulkGetStorageImpl = async () => { throw new Error('net'); };
      if (n === 1) throw new Error('late'); return r; }; }, how);
    await save(page);
    const d4 = await pu(page, '2026-12-04'), s = await state(page), n = await page.evaluate(() => window.__n), ours = d4.find(e => e.id === 'pubi-2026-12-04-p3');
    if (how === 'paidBefore') check('6.2c paid before ours landed: ours withdrawn and user told', d4.length === 1 && d4[0].id === 'a' && d4[0].paid === true && s.text.includes('ไม่ได้ลง 04/12/2026') && !s.text.includes('✓'), { d4, s });
    if (how === 'paidTwin') check('6.2c our paid row has a twin: kept, warned', d4.length === 3 && ours.paid === true && n === 1 && s.text.includes('มีรายการซ้ำที่จ่ายแล้ว 04/12/2026'), { d4, s });
    if (how === 'unreadable') check('6.2c cannot re-read: stops, not resent, text kept', n === 1 && d4.length === 2 && s.text.includes('0/1') && (await page.inputValue('#billImportText')) !== '', { n, d4, s });
    await page.close();
  }
  // 6.3) บิลผู้ขายจ่ายแล้ว → เพิ่มไม่ได้ (ธงกลุ่ม หรือรายการติ๊กจ่าย); ของครบแล้ว = ข้ามตามปกติ; แถวเดิมถูกแก้เป็นสินค้าอื่น = ห้ามทับ
  for (const how of ['group', 'row']) {
    const row = { id: 'a', productId: 'p1', seller: 'ร้าน ข', qty: 10, price: 100, extra: 0, sellableQty: 12, note: '', paid: how === 'row' };
    const page = await open({ 'day:2026-12-02': { orders: {}, purchases: [row], expenses: [], purchaseGroupPayment: how === 'group' ? { 'ร้าน ข': { paid: true, paidDate: '2026-12-03', extra: 0 } } : {} } });
    await preview(page, GOOD.split('\n')[2]);
    let s = await state(page);
    check(`6.3 paid bill (${how}): blocked`, s.err === 1 && !s.shown && s.text.includes('จ่ายแล้ว') && s.text.includes('1,000'), s);
    await preview(page, '2026-12-02 | ผู้ขาย=ร้าน ข | กุ้งแช่=10@100>12 | รวม=1000');
    s = await state(page);
    check(`6.3 paid bill (${how}) already complete: skipped, no error`, s.dup === 1 && s.err === 0, s);
    await page.close();
  }
  {
    const page = await open({ 'day:2026-12-04': { orders: {}, purchases: [{ id: 'pubi-2026-12-04-p3', productId: 'p5', seller: 'ร้าน ก', qty: 1, price: 50, extra: 0, sellableQty: null, note: '', paid: false }], expenses: [] } });
    await preview(page, GOOD.split('\n')[3]);
    check('6.3 our old row changed to another product: blocked', (await state(page)).err === 1);
    await page.close();
  }

  // 7) หน้าตา: ไม่ล้นจอทุกธีม มือถือ/แท็บเล็ต/คอม
  for (const w of [360, 420, 1068, 1440]) {
    const page = await open({}, { width: w, height: 1200 });
    await preview(page, GOOD + '\n2026-12-05 | ผู้ขาย=ร้าน ข | หมึก=4@50 | รวม=1');
    for (const th of ['', 'mermaid', 'sea', 'neon']) {
      await page.evaluate(t => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }, th);
      const o = await page.evaluate(() => { const c = document.getElementById('purchSecBillImport'), r = c.getBoundingClientRect();
        return { page: document.documentElement.scrollWidth - innerWidth, out: [...c.querySelectorAll('*')].filter(e => { const x = e.getBoundingClientRect(); return x.width && (x.right > r.right + 1 || x.left < r.left - 1); }).length }; });
      check(`7 ${w}px ${th || 'macaron'} no overflow`, o.page <= 0 && o.out === 0, o);
      if (w === 420) await (await page.$('#purchSecBillImport')).screenshot({ path: path.join(SHOT_DIR, `purchase-bulk-import-420-${th || 'macaron'}.png`) });
    }
    await page.close();
  }
  await finish(browser);
})();
