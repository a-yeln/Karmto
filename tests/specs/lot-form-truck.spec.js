const path = require('path');
const fs = require('fs');
const { launch, openApp, makeChecker, mkDay } = require('../helpers');

// 📦 การ์ดเพิ่มล็อตใหม่ แบบรถขนของ: แตะรูปสินค้า, แป้นตัวเลข, สรุป 3 บรรทัด, ➕ สินค้าอื่น (ลงต้นทุนซื้อของวันที่ซื้อ ไม่ใช่ล็อต)
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const T = '2026-12-28', S = 'ตลาดทะเลไทย📦';
const old = (id, pid, price, seller) => ({ sellerNote: seller === 'มนต์' ? '' : 'เจ้ซี', id, billId: id, productId: pid, seller, buyDate: '2026-12-20', qtyTotal: 1, pricePerKg: price, extra: 0, note: '', draws: [] });
(async () => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const { check, finish } = makeChecker();
  const browser = await launch();
  const page = await openApp(browser, { viewport: { width: 420, height: 900 } });
  await page.clock.install({ time: new Date(T + 'T10:00:00+07:00') });
  await page.evaluate(async ([T, S, lots]) => {
    window.__store['day:' + T] = { orders: { '01': { custom: [{ name: 'หัวกระสุน', price: 200, qty: 3 }] } } };
    window.__store.rawLots = lots; rawLotsCache_ = null; lotProductBillsCache_ = null; lotTransportBillsCache_ = null;
    settings.purchaseSellers = [S, 'มนต์', 'ขนส่ง🛻']; settings.lastLotSeller = S;
    await loadForDate(T); await switchTab('purchase'); setCardFoldByH3('เพิ่มล็อตใหม่', false);
  }, [T, S, [old('a', 'p7', 180, S), old('b', 'p7', 220, 'มนต์'), old('c', 'p4', 130, S)]]);
  await page.clock.runFor(900);
  const card = page.locator('#purchSecLot');
  const key = async s => { for (const k of s) await page.click(`#lotPad [data-lotkey="${k}"]`); };
  const nx = () => page.click('#lotPad [data-lotkey=next]');
  const st = () => page.evaluate(() => ({ rows: lotFormRows, sum: [...document.querySelectorAll('#lotFormTotal b')].map(x => x.textContent), off: document.getElementById('addLotBtn').classList.contains('fg-off') }));

  check('1 starts empty, pad hidden, save grey', await page.evaluate(() => !lotFormRows.length && !document.getElementById('lotPad').offsetParent && document.getElementById('addLotBtn').classList.contains('fg-off')));
  check('1 four buttons only; + opens the other 4 products and อื่นๆ', await page.evaluate(() => { const n = () => document.querySelectorAll('#lotTiles button').length, a = n(); document.getElementById('lotMoreBtn').click(); const b = n(); document.getElementById('lotMoreBtn').click(); return a === 4 && b === 9 && n() === 4; }));
  check('1 shop name visible and prefilled from the last bill of this seller', (await page.locator('#lotSellerNote').isVisible()) && (await page.inputValue('#lotSellerNote')) === 'เจ้ซี');
  // แตะรูป → แถวใหม่ ราคาล่าสุดเติมเอง แป้นขึ้น
  await page.click('[data-lottile=p7]'); await page.clock.runFor(100);
  await key('20'); let s = await st();
  check('2 tile + pad: 20 × 180 (last price) = 3,600, save enabled', s.rows[0].qty === '20' && s.rows[0].price === '180' && s.sum[0] === '฿3,600' && !s.off, s);
  await nx(); await key('1'); await page.click('#lotPad [data-lotkey=clear]'); await key('17.5');
  check('3 next/clear/decimal: price 17.5', (await st()).rows[0].price === '17.5');
  await page.click('#lotPad [data-lotkey=clear]'); await key('180');
  await page.click('[data-lottile=p4]'); await page.clock.runFor(100); await key('10');
  // เปลี่ยนผู้ขาย: ราคาที่ระบบเติมเองต้องเปลี่ยนตาม ราคาที่พิมพ์เองต้องอยู่
  await page.selectOption('#lotSeller', 'มนต์'); await page.clock.runFor(100); s = await st();
  check('4 seller change: typed 180 kept, auto 130 cleared (มนต์ has no crab price)', s.rows[0].price === '180' && s.rows[1].price === '' && (await page.inputValue('#lotSellerNote')) === '', s.rows);
  await page.selectOption('#lotSeller', S); await page.clock.runFor(100);
  check('4 back to old seller: 130 again', (await st()).rows[1].price === '130');
  // ช่องขาด = ไม่บันทึกเงียบๆ
  await page.click('#lotMoreBtn'); await page.click('[data-lototheradd]'); await page.fill('.lf-name', 'หัวกระสุน'); 
  const n5 = await page.evaluate(async () => { const n = window.__writes.length; await addLot(); return window.__writes.length - n; });
  check('5 incomplete other row blocks saving, nothing written', n5 === 0 && /หัวกระสุน/.test(await page.textContent('#toast')));
  check('5 name suggestions from today orders', await page.evaluate(() => [...document.querySelectorAll('#lotOtherNames option')].some(o => o.value === 'หัวกระสุน')));
  await page.locator('.lf-o [data-lotrowqty]').click(); await key('5'); await nx(); await key('120'); await nx(); await key('300');
  await page.selectOption('#lotTransportPayee', 'ขนส่ง🛻'); await page.fill('#lotTransportPayeeNote', 'พี่เอ');
  s = await st();
  check('6 three-line summary 5,500 / 300 / 5,800', JSON.stringify(s.sum) === JSON.stringify(['฿5,500', '฿300', '฿5,800']), s.sum);
  await page.locator('#lotTransportTotal').click(); await page.clock.runFor(500);
  await card.screenshot({ path: path.join(SHOT_DIR, 'lot-form-420-pad.png') });
  await page.fill('#lotNote', 'ทดสอบ');

  // บันทึก: ล็อต 2 + บิลเงิน 4,900 (ไม่รวมสินค้าอื่น) + ขนส่ง 300 + ต้นทุนซื้อสินค้าอื่น 1 รายการของวันที่ซื้อ
  const save = page.evaluate(() => addLot()); await page.clock.runFor(1500); await save; await page.clock.runFor(300);
  const w = await page.evaluate(T => ({ lots: window.__allLots().slice(3), lp: window.__store.lotProductBills.slice(-1)[0], lt: window.__store.lotTransportBills.slice(-1)[0], pu: window.__store['day:' + T].purchases, sets: window.__writes.filter(x => x.op === 'set' && /rawL|lotP|lotT|^day:/.test(x.key)), rows: lotFormRows.length, ship: document.getElementById('lotTransportTotal').value }), T);
  check('7 lots: 2, draws empty, transport split 200/100', w.lots.length === 2 && w.lots.every(l => l.draws.length === 0 && l.sellerNote === 'เจ้ซี') && w.lots[0].extra === 200 && w.lots[1].extra === 100, w.lots);
  check('7 supplier lot bill 4,900 without the other item, transport bill 300', w.lp.amount === 4900 && w.lt.amount === 300 && w.lt.payeeNote === 'พี่เอ' && !w.lp.paid, w);
  const e = (w.pu || [])[0] || {};
  check('7 other item = one unpaid custom purchase on buy date', w.pu.length === 1 && e.customName === 'หัวกระสุน' && e.qty === 5 && e.price === 120 && e.extra === 0 && e.sellableQty === 5 && e.paid === false && e.seller === S, w.pu);
  check('7 patch writes only, form cleared', w.sets.length === 0 && w.rows === 0 && w.ship === '', w.sets);

  // สินค้าอื่นบันทึกพลาดหลังล็อตลงแล้ว → กดซ้ำไม่ได้ล็อตเบิ้ล และรหัสเดิมไม่เบิ้ล
  const retry = await page.evaluate(async T => {
    const n0 = window.__allLots().length, real = window.storage.patchOps;
    lotFormRows = [{ rid: 501, productId: 'p4', qty: '2', price: '100' }, { rid: 502, customName: '<b>x</b>', qty: '1', price: '50', key: 'pu-fixed' }];
    window.storage.patchOps = function (k) { if (k.startsWith('day:')) return Promise.reject(new Error('net')); return real.apply(this, arguments); };
    await addLot(); const left = lotFormRows.map(r => r.rid), n1 = window.__allLots().length, inj = document.querySelectorAll('#lotItemRows b b').length;
    window.storage.patchOps = real; document.getElementById('lotTruck').style.display = 'none';
    const sel = document.getElementById('lotSeller'), dt = document.getElementById('lotBuyDate'), s0 = sel.value;
    await saveLotOthers_({ seller: s0, buyDate: T, rows: lotFormRows, note: '' }); // จำลองครั้งแรกถึงเซิร์ฟเวอร์แล้วแต่เครื่องไม่รู้
    window.__store['day:' + T].purchases.find(p => p.id === 'pu-fixed').paid = true; // มีคนติ๊กจ่ายไประหว่างนั้น
    dt.value = '2026-12-27'; await addLot(); const dateBack = dt.value === T && !window.__store['day:2026-12-27'];
    await addLot(); const still = window.__store['day:' + T].purchases.find(p => p.id === 'pu-fixed').paid;
    return { dateBack, still, cleared: lotFormRows.length, n0, n1, n2: window.__allLots().length, left, inj, pu: window.__store['day:' + T].purchases.filter(p => p.id === 'pu-fixed').length };
  }, T);
  check('8 failure after lots: only other row left; retry no double lot / no double item', retry.n1 === retry.n0 + 1 && retry.n2 === retry.n1 && JSON.stringify(retry.left) === '[502]' && retry.pu === 1 && retry.inj === 0 && retry.dateBack && retry.still === true && retry.cleared === 0, retry);
  const edited = await page.evaluate(async T => {
    const real = window.storage.patchOps; document.getElementById('lotSeller').value = 'มนต์';
    lotFormRows = [{ rid: 801, customName: 'แก้เลข', qty: '5', price: '120', key: 'pu-edit' }]; renderLotItemRows();
    window.storage.patchOps = async function () { await real.apply(this, arguments); throw new Error('timeout'); }; // ถึงเซิร์ฟเวอร์แล้วแต่ตอบ error
    await addLot(); window.storage.patchOps = real; const kept = lotFormRows.length; lotFormRows[0].qty = '6'; await addLot();
    return { kept, pu: window.__store['day:' + T].purchases.filter(p => p.id === 'pu-edit').map(p => p.qty) };
  }, T);
  check('8 timeout then edited 5→6 and retried: one row, new value', edited.kept === 1 && JSON.stringify(edited.pu) === '[6]', edited);
  const paid = await page.evaluate(async T => {
    window.__store['day:' + T].purchaseGroupPayment = { 'มนต์': { paid: true } }; document.getElementById('lotSeller').value = 'มนต์';
    lotFormRows = [{ rid: 701, productId: 'p4', qty: '2', price: '100' }, { rid: 702, customName: 'หัวกระสุน', qty: '1', price: '50', key: 'pu-paid' }];
    const c = window.__writes.length; await addLot(); const r = { w: window.__writes.length - c, rows: lotFormRows.length, toast: document.getElementById('toast').textContent };
    lotFormRows = []; return r;
  }, T);
  check('8 paid supplier bill: nothing written (lot too), rows kept, told why', paid.w === 0 && paid.rows === 2 && /จ่ายแล้ว/.test(paid.toast), paid);
  const onlyOther = await page.evaluate(async () => { const c = window.__writes.length; lotFormRows = [{ rid: 601, customName: 'ย', qty: '1', price: '5', key: 'k' }]; document.getElementById('lotTransportTotal').value = '100'; await addLot(); const r = window.__writes.length === c && lotFormRows.length === 1; lotFormRows = []; document.getElementById('lotTransportTotal').value = ''; return r; });
  check('9 transport without any lot is blocked, not lost', onlyOther);

  // คีย์บอร์ดคอมพิมพ์ในช่องได้ + ตัวอักษรถูกตัด
  await page.evaluate(() => { document.getElementById('lotTruck').style.display = ''; renderLotItemRows(); setCardFoldByH3('เพิ่มล็อตใหม่', false); });
  await page.fill('#lotSellerNote', 'ร้านใหม่'); await page.evaluate(() => renderLotForm()); await page.clock.runFor(100);
  check('10 typed shop name survives re-render', (await page.inputValue('#lotSellerNote')) === 'ร้านใหม่');
  await page.click('[data-lottile=p7]'); await page.keyboard.type('1a2'); await page.clock.runFor(100);
  check('10 physical keyboard works, letters dropped', (await st()).rows[0].qty === '12');
  await page.click('[data-lottile=p7]'); await page.keyboard.type('3'); await page.click('#lotMoreBtn'); await page.click('[data-lototheradd]');
  await page.fill('.lf-name', 'แมงกะพรุนหัวกระสุน'); await page.locator('.lf-o [data-lotrowqty]').click(); await key('100.5'); await nx(); await key('1250');
  check('11 same product twice = 2 rows (2 prices)', (await st()).rows.length === 3);

  await page.click('#lotMoreBtn');
  for (const w of [360, 390, 420, 768, 1280]) for (const th of ['', 'sea', 'mermaid', 'neon']) {
    await page.setViewportSize({ width: w, height: 1000 });
    const o = await page.evaluate(th => {
      if (th) document.documentElement.setAttribute('data-theme', th); else document.documentElement.removeAttribute('data-theme');
      const bad = [...document.querySelectorAll('#lotForm, #lotForm *')].filter(e => e.offsetParent && !e.closest('.lf-scene,svg,.carrier-chips') && !e.matches('input,select,.ki-t') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.id || e.className || e.tagName);
      return { bad, h: document.querySelector('.lf-row').offsetHeight };
    }, th);
    check(`12 fits ${w}px ${th || 'macaron'}`, !o.bad.length && o.h <= 56, o);
    if (w === 420 || (w === 1280 && !th) || (w === 360 && !th) || (w === 768 && !th)) { await page.clock.runFor(500); await page.setViewportSize({ width: w, height: 1500 }); await card.screenshot({ path: path.join(SHOT_DIR, `lot-form-${w}-${th || 'macaron'}.png`) }); }
  }
  await finish(browser);
})();
