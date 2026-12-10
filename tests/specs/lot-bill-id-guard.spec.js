// กันโค้ดแปลกปลอมในรหัสบิลล็อต (AY 10/12/2026 รอบ 10): รหัส id/billId ของ rawLots/lotProductBills/lotTransportBills
// (1) แสดงผล: รหัสแปลกปลอมที่ค้างในระบบต้องไม่รันโค้ด/ไม่แทรก HTML + ขึ้นป้ายเตือน
// (2) เขียน: ตัวห่อ storage ปฏิเสธ push/set ที่มีรหัสนอก A-Z a-z 0-9 _ - (ไม่ยิงคำขอ) แต่ยังลบ (remove) ได้
// (3) ฝั่ง Apps Script (backend/InputGuard.gs) ใช้กฎเดียวกัน — ทดสอบด้วย node vm
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { launch, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const EVIL = 'x"><img src=x onerror="window.__pwned=1">';
  const store = {
    rawLots: [
      { id: 'lotOK', productId: 'p4', seller: 'ตลาด', buyDate: '2026-12-01', qtyTotal: 5, pricePerKg: 150, extra: 0, note: '', billId: 'bill1765000000000-abc123', draws: [] },
      { id: 'lotBad', productId: 'p5', seller: 'เจ้ตุ้ม', buyDate: '2026-12-02', qtyTotal: 4, pricePerKg: 110, extra: 0, note: '', billId: EVIL, draws: [] },
    ],
    lotProductBills: [
      { id: 'lpbill1765000000000-abc123', billId: 'bill1765000000000-abc123', seller: 'ตลาด', amount: 750, buyDate: '2026-12-01', productLabel: 'ปู', paid: false, paidDate: null },
      { id: 'lp' + EVIL, billId: EVIL, seller: 'เจ้ตุ้ม', amount: 440, buyDate: T, productLabel: 'เชอรี่', paid: false, paidDate: null },
    ],
    lotTransportBills: [
      { id: EVIL, billId: EVIL, payee: 'พี่เบียร์', amount: 200, buyDate: T, productLabel: 'เชอรี่', paid: false, paidDate: null },
    ],
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; window.__pwned = undefined; });

  // (1) แสดงผล
  await page.evaluate(async () => {
    lotItemFoldOpenIds.add('lotBad');
    await renderLotList();
    await renderLotTransportList();
    await renderLotProductBillList();
  });
  await page.waitForTimeout(300);
  const ui = await page.evaluate(() => ({
    pwned: window.__pwned,
    imgs: document.querySelectorAll('img[onerror], img[src="x"]').length,
    badge: document.querySelectorAll('#lotList .lb-badid').length,
    badCardAttr: [...document.querySelectorAll('#lotList [data-lotbill]')].map(e => e.getAttribute('data-lotbill')),
  }));
  check('รหัสบิลแปลกปลอมในระบบ: ไม่รันโค้ด ไม่แทรกรูป', ui.pwned === undefined && ui.imgs === 0, ui);
  check('ป้ายเตือน ⚠ ขึ้นเฉพาะบิลที่รหัสแปลก (1 ใบ)', ui.badge === 1, ui);
  check('data-attr เก็บรหัสเดิมครบ (ตัวจัดการปุ่มยังหาบิลเจอ)', ui.badCardAttr.includes(EVIL_ATTR()) && ui.badCardAttr.includes('bill1765000000000-abc123'), ui.badCardAttr);
  function EVIL_ATTR() { return EVIL; }
  check('ไม่มีการเขียนข้อมูลตอนแค่เปิดดู', (await page.evaluate(() => window.__writes.filter(w => /^(rawLots|lotProductBills|lotTransportBills)$/.test(w.key)).length)) === 0);

  // (2) เขียน
  const w = await page.evaluate(async (EVIL) => {
    window.__writes = [];
    const out = {};
    const tryIt = async (name, fn) => { try { await fn(); out[name] = 'ok'; } catch (e) { out[name] = e.badLotBillId ? 'blocked' : ('err:' + e.message); } };
    await tryIt('pushBadBill', () => window.storage.patchOps('rawLots', [{ arrayPath: [], push: { id: 'n1', billId: EVIL, draws: [] } }], true));
    await tryIt('pushBadId', () => window.storage.patchOps('lotProductBills', [{ arrayPath: [], push: { id: 'lp<script>', billId: 'b1' } }], true));
    await tryIt('pushBadDraw', () => window.storage.patchOps('rawLots', [{ arrayPath: [], push: { id: 'n2', billId: 'b2', draws: [{ id: 'd 1' }] } }], true));
    await tryIt('setFieldBad', () => window.storage.patchOps('lotTransportBills', [{ arrayPath: [], matchField: 'id', matchValue: 'x', set: { billId: "a'b" } }], true));
    await tryIt('setWholeBad', () => window.storage.set('lotTransportBills', JSON.stringify([{ id: 'ok1' }, { id: 'a b' }])));
    await tryIt('nestedDraw', () => window.storage.patchOps('rawLots', [{ arrayPath: [], matchField: 'id', matchValue: 'lotOK', nested: { field: 'draws', push: { id: 'd<x>', qtyUsed: 1 } } }], true));
    await tryIt('nested2', () => window.storage.patchOps('rawLots', [{ arrayPath: [], matchField: 'id', matchValue: 'lotOK', nested: { field: 'draws', matchField: 'id', matchValue: 'x', nested: { field: 'z', set: { billId: '"q' } } } }], true));
    await tryIt('pathObj', () => window.storage.patchOps('rawLots', [{ path: [0], value: { id: '<img>' } }], true));
    await tryIt('pathStr', () => window.storage.patchOps('rawLots', [{ path: [0, 'billId'], value: '<img>' }], true));
    await tryIt('fieldStr', () => window.storage.patchField('rawLots', [0, 'id'], '<img>'));
    const blockedWrites = window.__writes.length;
    await tryIt('pushGood', () => window.storage.patchOps('lotProductBills', [{ arrayPath: [], push: { id: 'lp' + uid('bill'), billId: uid('bill') } }], true));
    await tryIt('numericId', () => window.storage.patchOps('lotTransportBills', [{ arrayPath: [], push: { id: 12345, billId: 67890 } }], true));
    await tryIt('nestedGood', () => window.storage.patchOps('rawLots', [{ arrayPath: [], matchField: 'id', matchValue: 'lotOK', nested: { field: 'draws', push: { id: uid('drw'), qtyUsed: 1, costedQty: 0 } } }], true));
    await tryIt('removeBad', () => window.storage.patchOps('lotTransportBills', [{ arrayPath: [], remove: { matchField: 'id', matchValue: EVIL } }], true));
    await tryIt('otherKey', () => window.storage.patchOps('debts', [{ arrayPath: [], push: { id: 'a<b' } }], true));
    out.blockedWrites = blockedWrites;
    out.left = (window.__store.lotTransportBills || []).map(b => b.id);
    return out;
  }, EVIL);
  check('push/set ที่มีรหัสแปลกปลอม = ถูกปฏิเสธทุกแบบ และไม่ยิงคำขอเลย',
    ['pushBadBill', 'pushBadId', 'pushBadDraw', 'setFieldBad', 'setWholeBad', 'nestedDraw', 'nested2', 'pathObj', 'pathStr', 'fieldStr'].every(k => w[k] === 'blocked') && w.blockedWrites === 0, w);
  check('รหัสปกติ (uid / ตัวเลข) บันทึกได้ตามเดิม', w.pushGood === 'ok' && w.numericId === 'ok' && w.nestedGood === 'ok', w);
  check('ลบรายการรหัสแปลกปลอมออกได้ (remove ไม่ถูกบล็อก)', w.removeBad === 'ok' && !w.left.includes(EVIL), w);
  check('คีย์อื่นที่ไม่ใช่บิลล็อตไม่ถูกตัวกันนี้แตะ', w.otherKey === 'ok', w);

  // (3) Apps Script
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'backend', 'InputGuard.gs'), 'utf8');
  const ctx = { ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) }, JSON };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const C = b => ctx.karmtoCheckLotBillIds_(b);
  const gs = {
    pushBad: C({ action: 'patchOps', key: 'rawLots', ops: [{ push: { id: 'a', billId: EVIL } }] }),
    setBad: C({ action: 'set', key: 'lotProductBills', value: JSON.stringify([{ id: '<x>' }]) }),
    setObjBad: C({ action: 'set', key: 'lotTransportBills', value: [{ id: 'ok' }, { billId: 'a b' }] }),
    drawBad: C({ action: 'patchOps', key: 'rawLots', ops: [{ arrayPath: ['draws'], push: { id: 'd"1' } }] }),
    fieldSetBad: C({ action: 'patchOps', key: 'rawLots', ops: [{ matchField: 'id', matchValue: 'x', set: { billId: "a'" } }] }),
    bulkBad: C({ action: 'bulkSet', items: [{ key: 'day:2026-12-01', value: '{}' }, { key: 'rawLots', value: JSON.stringify([{ id: 'ok', billId: 'b<' }]) }] }),
    good: C({ action: 'patchOps', key: 'rawLots', ops: [{ push: { id: 'bill1765-abc-0', billId: 'bill1765-abc', draws: [{ id: 'dr1' }] } }] }),
    num: C({ action: 'patchOps', key: 'lotProductBills', ops: [{ push: { id: 5, billId: 7 } }] }),
    remove: C({ action: 'patchOps', key: 'rawLots', ops: [{ remove: { matchField: 'billId', matchValue: EVIL, matchAll: true } }] }),
    nestedBad: C({ action: 'patchOps', key: 'rawLots', ops: [{ matchField: 'id', matchValue: 'a', nested: { field: 'draws', push: { id: 'd<1' } } }] }),
    nestedDeep: C({ action: 'patchOps', key: 'rawLots', ops: [{ matchField: 'id', matchValue: 'a', nested: { field: 'draws', matchField: 'id', matchValue: 'b', nested: { field: 'c', set: { billId: 'x y' } } } }] }),
    pathObjBad: C({ action: 'patchOps', key: 'rawLots', ops: [{ path: [0], value: { id: '<img>' } }] }),
    pathStrBad: C({ action: 'patchOps', key: 'rawLots', ops: [{ path: [0, 'id'], value: '<img>' }] }),
    fieldStrBad: C({ action: 'patchField', key: 'lotProductBills', path: [1, 'billId'], value: '"><x' }),
    fieldJsonBad: C({ action: 'patchField', key: 'lotProductBills', path: [1], value: JSON.stringify({ id: 'a<' }) }),
    fieldGood: C({ action: 'patchField', key: 'rawLots', path: [0, 'note'], value: '<ข้อความอิสระ escape ตอนแสดง>' }),
    nestedGood: C({ action: 'patchOps', key: 'rawLots', ops: [{ matchField: 'id', matchValue: EVIL, nested: { field: 'draws', push: { id: 'drw1765-abc', costedQty: 0 } } }] }),
    other: C({ action: 'set', key: 'debts', value: JSON.stringify([{ id: '<x>' }]) }),
    junk: C('nope'),
  };
  check('Apps Script: ปฏิเสธรหัสแปลกปลอมทุกทาง (push/set/draws/field set/bulkSet)',
    ['pushBad', 'setBad', 'setObjBad', 'drawBad', 'fieldSetBad', 'bulkBad', 'nestedBad', 'nestedDeep', 'pathObjBad', 'pathStrBad', 'fieldStrBad', 'fieldJsonBad'].every(k => gs[k] !== null), gs);
  check('Apps Script: รหัสปกติ/ตัวเลข/คำสั่งลบ/คีย์อื่น ผ่าน', ['good', 'num', 'remove', 'other', 'junk', 'fieldGood', 'nestedGood'].every(k => gs[k] === null), gs);
  const denied = ctx.karmtoInputDenied_({ postData: { contents: JSON.stringify({ action: 'patchOps', key: 'rawLots', ops: [{ push: { id: 'a b' } }] }) } });
  const passed = ctx.karmtoInputDenied_({ postData: { contents: JSON.stringify({ action: 'get', key: 'rawLots' }) } });
  check('Apps Script: karmtoInputDenied_ ตอบ error bad_lot_bill_id / ผ่าน = null', denied && /bad_lot_bill_id/.test(denied.text) && passed === null, { denied, passed });
  await finish(browser);
})().catch(e => { console.error(e); process.exit(1); });
