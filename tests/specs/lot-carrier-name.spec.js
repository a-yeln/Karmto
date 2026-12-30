const path = require('path');
const fs = require('fs');
const { launch, openApp, makeChecker } = require('../helpers');

// 🚚 ชื่อรถ/คนส่งของบิลขนส่ง ขึ้นในวงเล็บหลัง "จ่ายให้": ฟอร์มล็อต / นำเข้าเป็นก้อน / แก้บิล / บิลเก่าอ่านจากหมายเหตุล็อต (ไม่เขียนข้อมูล)
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const T = '2026-12-28';
const KP = 'รถเอ(พี่บี)🍻';
const lot = (bid, i, d, note, more) => Object.assign({ id: `${bid}-${i}`, billId: bid, productId: ['p4', 'p7'][i], seller: 'ตลาดทะเลไทย📦', sellerNote: 'เจ้ซี', buyDate: d, qtyTotal: 10, pricePerKg: 130, extra: 100, note, draws: [] }, more);
const tb = (bid, d, more) => Object.assign({ id: 'lt' + bid, billId: bid, payee: 'ขนส่ง🛻', amount: 200, buyDate: d, productLabel: '🦀ปู', paid: false, paidDate: null }, more);
const tail = ' • ส่วนค่าขนส่ง ฿100 (จ่ายแยกให้ ขนส่ง🛻)';
const lots = [
  lot('billA', 0, T, KP + tail), lot('billA', 1, T, KP + tail),
  lot('billB', 0, '2026-12-26', 'Lalamoveกระบะ' + tail), lot('billB', 1, '2026-12-26', 'Lalamoveกระบะ' + tail),
  lot('billC', 0, '2026-12-20', 'ของสวยมาก'), // ไม่มีส่วนค่าขนส่ง = หมายเหตุทั่วไป ห้ามขึ้นเป็นชื่อรถ
  lot('billD', 0, '2026-12-19', 'ของแช่แข็ง' + tail, { transPayeeNote: '' }), // บิลใหม่ที่ไม่ได้ใส่ชื่อรถ
  lot('billE', 0, '2026-12-13', 'รถเอ(พี่บี)🍺' + tail)
];
const store = () => ({
  rawLots: JSON.parse(JSON.stringify(lots)),
  lotProductBills: ['billA', 'billB', 'billC', 'billD', 'billE'].map(b => ({ id: 'lp' + b, billId: b, seller: 'ตลาดทะเลไทย📦', sellerNote: 'เจ้ซี', amount: 1300, buyDate: lots.find(l => l.billId === b).buyDate, productLabel: '🦀ปู', paid: false, paidDate: null })),
  lotTransportBills: [tb('billA', T), tb('billB', '2026-12-26', { amount: 599 }), tb('billC', '2026-12-20'), tb('billD', '2026-12-19', { payeeNote: '' }), tb('billE', '2026-12-13', { payee: 'พี่พัฒน์', note: 'เที่ยวพิเศษ' })]
});

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: store(), date: T, viewport: { width: 420, height: 1400 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => {
    settings.purchaseSellers = ['พี่พัฒน์', 'ตลาดทะเลไทย📦', 'ขนส่ง🛻'];
    rawLotsCache_ = null; lotProductBillsCache_ = null; lotTransportBillsCache_ = null;
    window.__writes.length = 0;
    await switchTab('purchase');
    allExpenseRowsCache_ = null; await renderAllExpenseList();
  });
  await page.waitForTimeout(500);

  // 1) บิลเก่า: ชื่อขึ้นเองทุกที่ โดยไม่เขียนข้อมูล
  const old = await page.evaluate(() => ({
    row: document.querySelector('#lotTransportList .n').textContent,
    exp: [...document.querySelectorAll('#allExpenseList .aex')].filter(x => x.textContent.includes('ค่าขนส่งล็อต')).map(x => x.querySelector('.allexp-name').textContent),
    writes: window.__writes.filter(w => /ot/.test(w.key) && w.key !== 'settings').length
  }));
  check('1 old bill shows carrier in brackets', old.row === `ขนส่ง🛻 (${KP})`, old.row);
  check('1 all-expense list: per-bill name; general note / blank new bill stay without name',
    JSON.stringify(old.exp) === JSON.stringify([`ขนส่ง🛻 (${KP})`, 'ขนส่ง🛻 (Lalamoveกระบะ)', 'ขนส่ง🛻', 'ขนส่ง🛻', 'พี่พัฒน์ (รถเอ(พี่บี)🍺)']), old.exp);
  check('1 display only: no lot/bill writes', old.writes === 0, old.writes);
  fs.mkdirSync(SHOT_DIR, { recursive: true });

  // 2) ฟอร์มล็อต: ชิปชื่อที่เคยใช้ (ชื่อเดียวกันต่างอีโมจิ = ชิปเดียว, เลือกผู้รับ = เฉพาะผู้รับนั้น) แตะ = เติมช่องเท่านั้น
  const chips = () => page.evaluate(() => [...document.querySelectorAll('#lotCarrierChips button')].map(b => b.textContent));
  check('2 chips deduped, newest first', JSON.stringify(await chips()) === JSON.stringify(['🚚 ' + KP, '🚚 Lalamoveกระบะ']), await chips());
  await page.evaluate(() => { const s = document.getElementById('lotTransportPayee'); s.value = 'พี่พัฒน์'; s.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(150);
  check('2 chips follow payee', JSON.stringify(await chips()) === JSON.stringify(['🚚 รถเอ(พี่บี)🍺']), await chips());
  await page.evaluate(() => {
    const s = document.getElementById('lotTransportPayee'); s.value = 'ขนส่ง🛻'; s.dispatchEvent(new Event('change'));
    setCardFoldByH3('เพิ่มล็อตใหม่', false);
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => { document.querySelectorAll('#lotCarrierChips button')[1].click(); document.getElementById('lotTransportTotal').value = '333'; });
  check('2 tap chip fills the field only', (await page.inputValue('#lotTransportPayeeNote')) === 'Lalamoveกระบะ' && (await page.evaluate(() => window.__writes.filter(w => /otT|rawL/.test(w.key)).length)) === 0);
  await (await page.$('#purchSecLot')).screenshot({ path: path.join(SHOT_DIR, 'lot-carrier-form-420.png') });
  // เปลี่ยนวัน/วาดฟอร์มใหม่ ชื่อที่พิมพ์ค้างต้องไม่หาย
  await page.evaluate(() => renderLotForm());
  check('2 re-render keeps typed carrier', (await page.inputValue('#lotTransportPayeeNote')) === 'Lalamoveกระบะ');
  await page.evaluate(async () => {
    document.getElementById('lotSeller').value = 'ตลาดทะเลไทย📦';
    document.getElementById('lotTransportPayee').value = 'ขนส่ง🛻';
    document.getElementById('lotNote').value = 'ปูตัวใหญ่';
    lotFormRows = [{ rid: 91, productId: 'p4', qty: '10', price: '130' }, { rid: 92, productId: 'p6', qty: '20', price: '110' }];
    await addLot();
  });
  await page.waitForTimeout(300);
  const nw = await page.evaluate(() => {
    const t = window.__store.lotTransportBills.slice(-1)[0], ls = window.__allLots().filter(l => l.billId === t.billId);
    return { t, ls, field: document.getElementById('lotTransportPayeeNote').value, rows: [...document.querySelectorAll('#lotTransportList .n')].map(x => x.textContent) };
  });
  check('2 saved bill: payeeNote + amount/payee unchanged, unpaid', nw.t.payeeNote === 'Lalamoveกระบะ' && nw.t.amount === 333 && nw.t.payee === 'ขนส่ง🛻' && nw.t.paid === false, nw.t);
  check('2 lots: extra 111+222, draws [], own note kept', nw.ls.length === 2 && nw.ls[0].extra === 111 && nw.ls[1].extra === 222 && nw.ls.every(l => l.draws.length === 0 && l.note.startsWith('ปูตัวใหญ่ • ส่วนค่าขนส่ง') && l.transPayeeNote === 'Lalamoveกระบะ'), nw.ls);
  check('2 shown in brackets, field cleared', nw.rows.includes('ขนส่ง🛻 (Lalamoveกระบะ)') && nw.field === '', nw);

  // 3) บิลขนส่งหายแล้วระบบสร้างใหม่ → ชื่อรถกลับมาด้วย (ไม่หยิบหมายเหตุทั่วไป)
  const mk = await page.evaluate(ls => ({
    named: lotBillMissingOps_(ls.map(l => ({ ...l, id: 'o' + l.id, billId: 'old1' })), [], []).transportOps[0].push,
    blank: lotBillMissingOps_(ls.map(l => ({ ...l, billId: 'old2', transPayeeNote: '' })), [], []).transportOps[0].push,
    legacy: lotBillMissingOps_([{ id: 'x', billId: 'old3', buyDate: '2026-12-01', extra: 50, note: 'รถเอ • ส่วนค่าขนส่ง ฿50', productId: 'p4' }], [], []).transportOps[0].push
  }), nw.ls);
  check('3 recreated bill keeps carrier / blank stays blank / legacy bill shape unchanged', mk.named.payeeNote === 'Lalamoveกระบะ' && mk.named.amount === 333 && mk.blank.payeeNote === '' && !('payeeNote' in mk.legacy), mk);

  await page.evaluate(() => { settings.purchaseSellers = ['พี่พัฒน์', 'ตลาดทะเลไทย📦']; }); // ผู้รับ "ขนส่ง🛻" ถูกลบออกจากตั้งค่า — แก้บิลแล้วชื่อผู้รับต้องไม่หาย
  // 4) แก้บิลเก่า: ช่องเติมชื่อที่เห็นอยู่ให้, แก้/ลบได้จริง, ยอดไม่เปลี่ยน, ล็อตไม่ถูกแตะ
  const lotsBefore = await page.evaluate(() => JSON.stringify(window.__allLots()));
  await page.evaluate(() => document.querySelector('[data-lottransedit="ltbillA"]').click());
  await page.waitForTimeout(150);
  check('4 edit box prefilled', (await page.inputValue('#lottranscarrier-ltbillA')) === KP);
  // ล็อตโหลดไม่ได้ (ช่องว่าง) แล้วกดบันทึก → ห้ามเขียนชื่อว่างทับ
  await page.evaluate(() => { document.getElementById('lottranscarrier-ltbillA').value = ''; document.getElementById('lottranscarrier-ltbillA').setAttribute('data-shown', ''); document.querySelector('[data-lottransfieldsave="ltbillA"]').click(); });
  await page.waitForTimeout(300);
  check('4 unchanged box writes no payeeNote, old name still shown', await page.evaluate(() => !('payeeNote' in window.__store.lotTransportBills.find(b => b.id === 'ltbillA')) && [...document.querySelectorAll('#lotTransportList .n')].some(x => x.textContent.includes('รถเอ(พี่บี)🍻'))));
  await page.evaluate(() => document.querySelector('[data-lottransedit="ltbillA"]').click());
  await page.waitForTimeout(150);
  await page.fill('#lottranscarrier-ltbillA', '<b>รถใหม่</b>');
  await page.evaluate(() => document.querySelector('[data-lottransfieldsave="ltbillA"]').click());
  await page.waitForTimeout(300);
  const ed = await page.evaluate(() => ({ b: window.__store.lotTransportBills.find(b => b.id === 'ltbillA'), rows: [...document.querySelectorAll('#lotTransportList .n')].map(x => x.textContent), inj: document.querySelectorAll('#lotTransportList .n b').length }));
  check('4 edited name shown as text (escaped), amount same', ed.b.payeeNote === '<b>รถใหม่</b>' && ed.b.amount === 200 && ed.b.payee === 'ขนส่ง🛻' && ed.rows.includes('ขนส่ง🛻 (<b>รถใหม่</b>)') && ed.inj === 0, ed);
  await page.evaluate(() => document.querySelector('[data-lottransedit="ltbillA"]').click());
  await page.waitForTimeout(150);
  await page.fill('#lottranscarrier-ltbillA', '');
  await page.evaluate(() => document.querySelector('[data-lottransfieldsave="ltbillA"]').click());
  await page.waitForTimeout(300);
  const cl = await page.evaluate(() => [...document.querySelectorAll('#lotTransportList .n')].map(x => x.textContent));
  check('4 cleared name stays cleared (no fallback)', cl.includes('ขนส่ง🛻'), cl);
  check('4 lots untouched by bill edit', lotsBefore === await page.evaluate(() => JSON.stringify(window.__allLots())));

  // 5) นำเข้าเป็นก้อน: ชื่อรถ= ต่อบรรทัด และจากบรรทัด "ทุกบิล"
  await page.evaluate(() => { settings.purchaseSellers = ['พี่พัฒน์', 'ตลาดทะเลไทย📦', 'ขนส่ง🛻']; });
  await page.evaluate(() => setCardFoldByH3('นำเข้าบิลล็อตเป็นก้อน', false));
  await page.evaluate(() => purchHubSet_('t-lot', { noScroll: true }));
  await page.fill('#lotImportText', ['ทุกบิล | ผู้ขาย=ตลาดทะเลไทย | จ่ายให้=ขนส่ง | ชื่อรถ=รถเอ',
    '2026-12-01 | ปู=10@130 | ค่าส่ง=100 | รวม=1400',
    '2026-12-02 | ปู=10@130 | ค่าส่ง=100 | ชื่อรถ=Lalamove | หมายเหตุ=ของสวย | รวม=1400',
    '2026-12-03 | ปู=10@130 | รวม=1300',
    '2026-12-05 | ปู=10@130 | ชื่อรถ=ลืมค่าส่ง | รวม=1300'].join('\n'));
  await page.evaluate(() => previewLotImport_());
  await page.waitForTimeout(200);
  const pv = await page.evaluate(() => ({ t: document.getElementById('lotImportPreview').textContent, ok: document.querySelectorAll('[data-lotimp="ok"]').length, err: document.querySelectorAll('[data-lotimp="err"]').length }));
  check('5 preview shows names; name without ship fee flagged', pv.ok === 3 && pv.err === 1 && pv.t.includes('ขนส่ง🛻 (รถเอ)') && pv.t.includes('ขนส่ง🛻 (Lalamove)'), pv);
  await page.evaluate(() => saveLotImport_());
  await page.waitForTimeout(300);
  const im = await page.evaluate(() => window.__store.lotTransportBills.filter(b => b.buyDate < '2026-12-10').map(b => [b.buyDate, b.payee, b.payeeNote, b.amount]));
  check('5 imported bills carry names', JSON.stringify(im) === JSON.stringify([['2026-12-01', 'ขนส่ง🛻', 'รถเอ', 100], ['2026-12-02', 'ขนส่ง🛻', 'Lalamove', 100]]), im);
  check('5 no whole-array set', await page.evaluate(() => window.__writes.filter(w => w.op === 'set' && /^(rawLots|lot(Product|Transport)Bills)/.test(w.key)).length) === 0);

  // แคปจอรายการบิล + ล้นจอ (หน้าใหม่ ข้อมูลเดิม) ทุกธีม
  await page.evaluate(async st => {
    Object.assign(window.__store, st); rawLotsCache_ = null; lotTransportBillsCache_ = null; lotProductBillsCache_ = null;
    await renderLotTransportList(); allExpenseRowsCache_ = null; await renderAllExpenseList();
  }, store());
  for (const th of ['', 'sea', 'mermaid', 'neon']) {
    const over = await page.evaluate(t => {
      if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
      setCardFoldByH3('เพิ่มล็อตใหม่', false);
      return ['lotCarrierChips', 'lotTransportList', 'allExpenseList'].filter(i => { const e = document.getElementById(i); return e.scrollWidth > e.clientWidth + 1; });
    }, th);
    check(`6 no overflow (${th || 'macaron'}: chips, bill list, expense list)`, over.length === 0, over);
  }
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  for (const [sel, f] of [['#billSecLotTransport', 'bill'], ['#allExpenseList', 'expenses']]) {
    const el = await page.$(sel);
    if (el && await el.isVisible()) await el.screenshot({ path: path.join(SHOT_DIR, `lot-carrier-${f}-420.png`) });
  }
  await page.close();
  await finish(browser);
})();
