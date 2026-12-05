const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// ส่วนลดทั้งบิล (day.billDiscount[code] = {type:'baht'|'pct', value}) + แผง "➕ ส่วนลด" ทุกสินค้า ทุกสาขา
// ฐาน = ยอดบิลหลังส่วนลดต่อหน่วย ก่อน billExtra; ปัดบาทเต็ม ไม่เกินฐาน; ยอดเดียวกันทุกจุด (branchBillAmount/ใบบิล/P&L/สลิป/ค้างโอน)
const TODAY = '2026-11-16';
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const D = 'day:' + TODAY;
const seed = (over = {}) => ({
  [D]: mkDay(Object.assign({
    orders: {
      '13S': { p3: 5 },
      '21': { p3: 2.5, p1: 2 },
      '01': { custom: [{ name: 'ของอื่น', qty: 20, price: 100 }] },
      '23': { p7: 10 },
      '02': { p3: 4, p1: 3 },
      '25': { p3: 3, p1: 1, custom: [{ name: 'ของอื่น', qty: 1, price: 300 }] },
    },
  }, over)),
});

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: seed(), date: TODAY });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await page.evaluate(async () => {
    window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
    window.__acts = []; const la = window.logActivity_; window.logActivity_ = t => { window.__acts.push(String(t)); return la(t); };
    await switchTab('billing');
  });
  await stripBanner(page);
  const P = await page.evaluate(() => { const o = {}; PRODUCTS.forEach(p => o[p.id] = priceOnDate(p.id, currentDate)); return o; });
  const amt = c => page.evaluate(c => branchBillAmount(dayData.orders[c], currentDate, dayData, c), c);
  const set = (c, t, v) => page.evaluate(([c, t, v]) => setBillDiscount_(c, t, v, null), [c, t, v]);
  const wr = () => page.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-11-16').map(x => x.op + ' ' + JSON.stringify(x.path)));
  const clearW = () => page.evaluate(() => { window.__writes = []; window.__toasts = []; });
  const toasts = () => page.evaluate(() => window.__toasts.join('|'));
  const ordersBefore = await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders));
  const settingsBefore = await page.evaluate(() => JSON.stringify(window.__store.settings || null));
  const rcOf = c => page.evaluate(c => { const r = computeReceiptData(c); return { sub: r.subtotal, total: r.total, bda: r.billDiscAmt, items: r.items.map(i => (i.p ? i.p.id : i.name) + ':' + i.qty + ':' + i.amount), dl: r.discLines.map(l => l.kind + ':' + (l.p ? l.p.id : '') + ':' + l.amount + (l.capped ? ':cap' : '')) }; }, c);

  // ---- ข้อมูลเก่า (ไม่มีฟิลด์ billDiscount) ----
  const old = await page.evaluate(() => ({ has: typeof dayData.billDiscount === 'object', bd: billDiscountOf_(dayData, '13S'), a: billDiscountAmountFor_(dayData, '13S', dayData.orders['13S'], currentDate) }));
  check('ข้อมูลเก่าไม่มี billDiscount → normalizeDay_ เติม {} ยอดเดิม ไม่มีส่วนลด', old.has && old.bd === null && old.a === 0 && (await amt('13S')) === 5 * P.p3, old);
  check('เรียก branchBillAmount ไม่ส่ง d/code = ราคากลางเหมือนเดิม', await page.evaluate(() => branchBillAmount(dayData.orders['13S'], currentDate)) === 5 * P.p3);

  // ---- ตัวอ่านทนค่าเสีย ----
  const bad = await page.evaluate(() => {
    const mk = v => ({ orders: { X: { p3: 5 } }, billDiscount: { X: v }, shortQty: {}, noStock: { all: {}, branch: {} } });
    const f = v => billDiscountAmountFor_(mk(v), 'X', { p3: 5 }, currentDate);
    return [f({ type: 'foo', value: 10 }), f({ type: 'baht', value: -5 }), f({ type: 'baht', value: NaN }), f({ type: 'baht', value: '' }), f({ type: 'pct', value: 150 }), f(null), f('x'), f({ type: 'pct' }), f({ type: 'pct', value: 0 })];
  });
  check('ตัวอ่านทนค่าเสีย (type แปลก/ติดลบ/NaN/ว่าง/%>100/ไม่ใช่ object) → ไม่มีส่วนลด', bad.every(x => x === 0), bad);

  // ---- ลดเป็นบาท ----
  await clearW();
  check('฿100 บนสาขา 13S (กุ้ง 5 กก.) บันทึกได้', await set('13S', 'baht', '100') === true);
  check('เขียนแบบ patch ช่องเดียว billDiscount.13S (ไม่มี set ทั้งก้อน)', JSON.stringify(await wr()) === JSON.stringify(['patchField ["billDiscount","13S"]']), await wr());
  check('ค่าที่เก็บ = {type:"baht", value:100}', await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].billDiscount['13S'])) === '{"type":"baht","value":100}');
  check('ออเดอร์/ตั้งค่าไม่ถูกแตะ', (await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders))) === ordersBefore && (await page.evaluate(() => JSON.stringify(window.__store.settings || null))) === settingsBefore);
  check('ยอดบิล 13S = 5 × ราคา − 100', (await amt('13S')) === 5 * P.p3 - 100, await amt('13S'));
  const rc1 = await rcOf('13S');
  check('ใบบิล: แถวสินค้าเต็มราคา ไม่มีเลขติดลบในแถว; discLines = bill:100; subtotal = ยอดบิล', rc1.items.join() === 'p3:5:' + 5 * P.p3 && rc1.dl.join() === 'bill::100' && rc1.sub === 5 * P.p3 - 100 && rc1.sub === await amt('13S'), rc1);
  check('บันทึกกิจกรรมโชว์ค่าเก่า → ใหม่', (await page.evaluate(() => window.__acts)).some(t => /ส่วนลดทั้งบิล ไม่มี → ฿100 สาขา 13S/.test(t)), await page.evaluate(() => window.__acts));
  check('Brand fee/จำนวนไม่เปลี่ยน (13S แยกส่ง ไม่นับ; รวม p3 = ทุกสาขา)', await page.evaluate(() => computeFeeTotals(dayData.orders, dayData).p3) === 2.5 + 4 + 3 && await page.evaluate(() => shippedTotals_(dayData, currentDate).p3) === 5 + 2.5 + 4 + 3);

  // ---- ปฏิเสธ ไม่เขียน ----
  for (const [lbl, c, t, v, re] of [
    ['ติดลบ', '13S', 'baht', '-1', /ตัวเลข/], ['ไม่ใช่ตัวเลข', '13S', 'baht', 'abc', /ตัวเลข/], ['ทศนิยม 3 ตำแหน่ง', '13S', 'pct', '1.005', /ตัวเลข/],
    ['฿ ไม่ใช่จำนวนเต็ม', '13S', 'baht', '10.5', /จำนวนเต็ม/], ['฿ เกินยอดบิล', '13S', 'baht', String(5 * P.p3 + 1), /เกินยอดบิล/], ['% เกิน 100', '13S', 'pct', '100.5', /ไม่เกิน 100/],
    ['ชนิดไม่รู้จัก', '13S', 'usd', '5', null], ['สาขาไม่มีออเดอร์', '03', 'baht', '10', /ไม่มีออเดอร์/],
  ]) {
    await clearW();
    const ok = await set(c, t, v);
    const nw = (await wr()).length;
    check(`${lbl} (${t} "${v}") ถูกปฏิเสธ ไม่เขียน${re ? ' + มีข้อความ' : ''}`, ok === false && nw === 0 && (!re || re.test(await toasts())), await toasts());
  }
  check('ค่าเดิมยังอยู่ (฿100) หลังถูกปฏิเสธ', (await amt('13S')) === 5 * P.p3 - 100);

  // ---- เปลี่ยนเป็น % (ค่าเก่าถูกแทนที่ ไม่ตีความ 100 เป็น 100%) ----
  await clearW();
  check('เปลี่ยนเป็น 5% บนกุ้ง 5 กก. บันทึกได้', await set('13S', 'pct', '5') === true);
  const exp5 = Math.round(5 * P.p3 * 0.05);
  check('ยอดบิล = 5 × ราคา − ปัด(5%)', (await amt('13S')) === 5 * P.p3 - exp5, [await amt('13S'), exp5]);
  check('log: ฿100 → 5%', (await page.evaluate(() => window.__acts)).some(t => /ส่วนลดทั้งบิล ฿100 → 5% สาขา 13S/.test(t)));
  check('ใส่ค่าเดิมซ้ำ = ไม่เขียน', (await clearW(), await set('13S', 'pct', '5')) === true && (await wr()).length === 0);

  // ---- เคสตัวเลขตัวอย่าง: 290→280 ×5 = 1,400 ; 5% ของ 2,000 = 100 ----
  await clearW();
  check('ราคาพิเศษ 290 + ลด 10/กก. (13S) → แถว 290→280 × 5 = 1,400', await page.evaluate(async () => (await setUnitPrice_('13S', 'p3', '290', null)) && (await setUnitDiscount_('13S', 'p3', '10', null))) === true);
  const rcU = await rcOf('13S');
  check('ใบบิลแถวเดียว amount 1,400 ; ลดทั้งบิล 5% ของฐาน 1,400 = 70 → ยอด 1,330', rcU.items.join() === 'p3:5:1400' && rcU.bda === 70 && rcU.sub === 1330 && (await amt('13S')) === 1330, rcU);
  await page.evaluate(async () => { await setBillDiscount_('13S', 'pct', '', null); await setUnitDiscount_('13S', 'p3', '', null); await setUnitPrice_('13S', 'p3', '', null); });
  check('ยกเลิกทั้งหมดแล้ว กลับยอดเต็ม 5 × ราคา', (await amt('13S')) === 5 * P.p3);

  check('สาขา "อื่นๆ" ล้วน 01: 20×100=2,000 ลด 5% = 100 → 1,900', await set('01', 'pct', '5') === true && (await amt('01')) === 1900 && (await rcOf('01')).sub === 1900 && (await rcOf('01')).bda === 100);
  check('สาขา custom ล้วน 100% → ยอด 0 (ไม่ติดลบ) ใบบิลรวม 0', await set('01', 'pct', '100') === true && (await amt('01')) === 0 && (await rcOf('01')).sub === 0 && (await rcOf('01')).total === 0);
  check('สาขา custom ล้วน 0 = ยกเลิก → 2,000', await set('01', 'pct', '0') === true && (await amt('01')) === 2000 && (await page.evaluate(() => billDiscountOf_(dayData, '01'))) === null);
  check('สาขา custom ล้วน ฿500 ได้ (ฐาน 2,000)', await set('01', 'baht', '500') === true && (await amt('01')) === 1500);
  check('สาขา custom ล้วน ฿2,001 เกินฐาน → ปฏิเสธ', await set('01', 'baht', '2001') === false && (await amt('01')) === 1500);
  await set('01', 'baht', '');

  // ---- จำนวนทศนิยม + % หารไม่ลงตัว (21: p3 2.5 กก. + p1 2) ----
  const g21 = 2.5 * P.p3 + 2 * P.p1;
  check('21: ยอดก่อนลด = 2.5×p3 + 2×p1', Math.abs((await amt('21')) - g21) < 1e-9, [await amt('21'), g21]);
  check('21: ลด 7% (หารไม่ลงตัว) บันทึกได้', await set('21', 'pct', '7') === true);
  const e7 = Math.round(g21 * 7 / 100);
  const rc21 = await rcOf('21');
  check('21: ส่วนลด = ปัด(ฐาน×7%) เต็มบาท และยอดบิล = ฐาน − ส่วนลด', rc21.bda === e7 && Math.abs((await amt('21')) - (g21 - e7)) < 1e-9, [rc21.bda, e7, await amt('21')]);
  check('21: ผลรวมย่อยบนใบบิล ปัดเต็มบาทตรงกับยอดบิล (ฐานเป็นเศษ .5 ไม่ปัดซ้ำสองรอบ)', Math.abs(rc21.sub - (await amt('21'))) <= 0.5 + 1e-9, [rc21.sub, await amt('21')]);
  const e2 = await page.evaluate(async () => { await setBillDiscount_('21', 'pct', '2.5', null); return billDiscountAmountFor_(dayData, '21', dayData.orders['21'], currentDate); });
  check('21: 2.5% (ทศนิยม ≤2 ตำแหน่ง) = ปัด(ฐาน×2.5%)', e2 === Math.round(g21 * 2.5 / 100), [e2, g21 * 0.025]);
  await set('21', 'pct', '');

  // ---- ฐาน 687.5 (2.5 กก. × 275): ปัดอย่างไร ----
  await page.evaluate(async () => { await setUnitPrice_('21', 'p3', '275', null); });
  const fr = await page.evaluate(async () => { dayData.orders['21'] = { p3: 2.5 }; window.__store['day:2026-11-16'].orders['21'] = { p3: 2.5 }; await setBillDiscount_('21', 'pct', '5', null); const row = dayData.orders['21']; return { gross: billGrossAfterUnit_(dayData, '21', row, currentDate), disc: billDiscountAmountFor_(dayData, '21', row, currentDate), bill: branchBillAmount(row, currentDate, dayData, '21'), r: (() => { const r = computeReceiptData('21'); return { sub: r.subtotal, bda: r.billDiscAmt }; })() }; });
  check('ฐาน 687.5: 5% = 34.375 → ส่วนลด 34 (ปัดเต็มบาท), ยอดบิล 653.5, ใบบิลโชว์ผลรวมย่อย 654 (แถวปัดทีละบรรทัดเดิม) + ส่วนลด 34', fr.gross === 687.5 && fr.disc === 34 && fr.bill === 653.5 && fr.r.sub === 654 && fr.r.bda === 34, fr);
  await page.evaluate(async () => { await setBillDiscount_('21', 'pct', '', null); await setUnitPrice_('21', 'p3', '', null); dayData.orders['21'] = { p3: 2.5, p1: 2 }; window.__store['day:2026-11-16'].orders['21'] = { p3: 2.5, p1: 2 }; });

  // ---- ส่งขาด + ไม่มีสินค้า รวมกับลดทั้งบิล + การ์ดไม่มีสินค้า ----
  await page.evaluate(async () => { await setShortQty_('02', 'p3', '1', null); await toggleNoStock_('02', 'p1', null); });
  const g02 = 3 * P.p3;
  check('02: ส่งขาด p3 1 กก. + p1 ไม่มีสินค้า → ยอด = 3 × p3', (await amt('02')) === g02, await amt('02'));
  check('02: ลด 10% ใช้ฐานของที่ส่งจริง', await set('02', 'pct', '10') === true && (await amt('02')) === g02 - Math.round(g02 * 0.1), [await amt('02'), g02]);
  check('02: ฿ เกินฐานของที่ส่งจริง (ไม่ใช่ออเดอร์เต็ม) ถูกปฏิเสธ', await set('02', 'baht', String(g02 + 1)) === false);
  const cutTxt = () => page.evaluate(() => { renderNoStockCard_(); const t = (document.querySelector('[data-nostocksum]') || {}).textContent || ''; const m = t.match(/หักจากบิลรวม\s*(-?)฿([\d,]+)/); return m ? (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, '')) : null; });
  const cutNow = await cutTxt();
  const expCut = P.p3 + 3 * P.p1; // ส่งขาด 1 กก. p3 + p1 ไม่มีสินค้า 3 — ส่วนลดทั้งบิลของ 02 ห้ามเข้ามาในยอดตัด
  check('การ์ดไม่มีสินค้า: ยอด "หักจากบิลรวม" ไม่นับส่วนลดทั้งบิลเป็นยอดตัด', cutNow === expCut, [cutNow, expCut]);
  await set('02', 'pct', '');
  check('การ์ดไม่มีสินค้า: เอาส่วนลดออกแล้วยอดตัดเท่าเดิม', (await cutTxt()) === expCut);
  await page.evaluate(async () => { await setShortQty_('02', 'p3', '', null); await toggleNoStock_('02', 'p1', null); });

  // ---- ออเดอร์ถูกแก้ให้เล็กลงหลังตั้งส่วนลด ฿ → cap ไม่ติดลบ + มีป้ายจำกัด ----
  await page.evaluate(() => { dayData.orders['02'] = { p3: 4, p1: 3 }; });
  await set('02', 'baht', String(4 * P.p3));
  await page.evaluate(() => { dayData.orders['02'] = { p3: 1 }; window.__store['day:2026-11-16'].orders['02'] = { p3: 1 }; });
  const capRc = await rcOf('02');
  check('ออเดอร์เล็กลง: ส่วนลดถูกจำกัดเท่าฐาน ยอดบิล = 0 ไม่ติดลบ', (await amt('02')) === 0 && capRc.bda === P.p3 && capRc.sub === 0 && capRc.dl.join() === `bill::${P.p3}:cap`, [await amt('02'), capRc]);
  await page.evaluate(() => { document.getElementById('receipt-02') && (document.getElementById('receipt-02').innerHTML = ''); });
  await page.evaluate(() => toggleReceipt('02'));
  await page.waitForSelector('#receipt-02 [data-bdhint]', { timeout: 5000 });
  const hint02 = await page.evaluate(() => document.querySelector('#receipt-02 [data-bdhint]').textContent);
  const lbl02 = await page.evaluate(() => document.querySelector('#receipt-02 [data-billdisc]').textContent);
  check('มีป้ายบอกว่าถูกจำกัด (ในแผงและบนใบบิล)', /จำกัด/.test(hint02) && /จำกัด/.test(lbl02), [hint02, lbl02]);
  const tag02 = await page.evaluate(() => { const t = document.querySelector('#receipt-02 [data-billdisc] .disc-tag'); if(!t) return null; const c = getComputedStyle(t); return { txt: t.textContent, color: c.color, bw: c.borderTopWidth, bc: c.borderTopColor, r: parseFloat(c.borderTopLeftRadius) }; });
  check('คำว่า "ส่วนลด" บนใบบิล = ตัวอักษรแดง กรอบแดง มุมมน', !!tag02 && tag02.txt === 'ส่วนลด' && tag02.color === 'rgb(198, 40, 40)' && tag02.bc === 'rgb(198, 40, 40)' && parseFloat(tag02.bw) > 0 && tag02.r >= 8, tag02);
  await page.evaluate(() => { dayData.orders['02'] = { p3: 4, p1: 3 }; window.__store['day:2026-11-16'].orders['02'] = { p3: 4, p1: 3 }; });
  await set('02', 'baht', '');

  // ---- p7 หอยนางรม: ลด 2 บาท/กระปุก + ราคาพิเศษ ----
  check('p7: ราคาปกติ 27/กระปุก ยอดเดิม 10 กระปุก = 270', P.p7 === 27 && (await amt('23')) === 270, [P.p7, await amt('23')]);
  check('p7: ลด 2 บาท/กระปุก ได้ (ทุกสาขา/ทุกสินค้า) → 250', await page.evaluate(() => setUnitDiscount_('23', 'p7', '2', null)) === true && (await amt('23')) === 250);
  check('p7: ราคาพิเศษ 30 → 10 × (30 − 2) = 280', await page.evaluate(() => setUnitPrice_('23', 'p7', '30', null)) === true && (await amt('23')) === 280);
  const rc23 = await rcOf('23');
  check('p7: ใบบิลแถวเดียว 280 + ส่วนลด (-20) หน่วยกระปุก', rc23.items.join() === 'p7:10:280' && rc23.dl.join() === 'unit:p7:20', rc23);
  check('p7: ราคาพิเศษเกิน 2 เท่าของ 27 (55) ปฏิเสธ แต่ 54 ผ่าน', await page.evaluate(() => setUnitPrice_('23', 'p7', '55', null)) === false && await page.evaluate(() => setUnitPrice_('23', 'p7', '54', null)) === true);
  await page.evaluate(async () => { await setUnitDiscount_('23', 'p7', '', null); await setUnitPrice_('23', 'p7', '', null); });
  check('p7: ล้างค่าแล้วกลับ 270', (await amt('23')) === 270);
  await page.evaluate(() => { document.getElementById('receipt-23').innerHTML = ''; toggleReceipt('23'); });
  await page.click('#receipt-23 [data-discopen]');
  await page.waitForSelector('#receipt-23 [data-nsdisc="p7"]', { timeout: 5000 });
  const p7lbl = await page.evaluate(() => document.querySelector('#receipt-23 [data-discprod="p7"]').textContent);
  check('p7: ป้ายช่องใช้หน่วย "กระปุก" (ไม่ใช่ กก.)', /ลด ฿\/กระปุก/.test(p7lbl) && /ราคาขายพิเศษ ฿\/กระปุก/.test(p7lbl) && !/กก\./.test(p7lbl), p7lbl);

  // ---- สลิปยอดตรง + ค้างโอน ----
  await set('13S', 'baht', '100');
  const slip = await page.evaluate(async () => { slipMatchCands_ = null; const c = (await loadSlipCandidates_(true)).find(x => x.code === '13S').amt; const m = await computeSlipMatches_(c); return { c, exact: m.exact.map(x => x.code) }; });
  check('จับคู่สลิป: ยอดหลังลดทั้งบิล และยอดพิมพ์ตรงเป๊ะจับ 13S ได้', slip.c === 5 * P.p3 - 100 && slip.exact.includes('13S'), slip);
  const outTxt = await page.evaluate(async () => { await renderOutstanding(); const el = document.getElementById('outstandingList'); return el ? el.textContent : ''; });
  check('ค้างโอน: แถว 13S โชว์ยอดหลังลด (฿' + (5 * P.p3 - 100).toLocaleString('en-US') + ')', outTxt.includes('฿' + (5 * P.p3 - 100).toLocaleString('en-US')), outTxt.slice(0, 200));
  check('billExtra บวกทับได้ (−5): ยอด = ยอดหลังลด − 5', await page.evaluate(async () => { dayData = await writeDayFieldPath_(currentDate, ['billExtra', '13S'], -5); return branchBillAmount(dayData.orders['13S'], currentDate, dayData, '13S') + Number(dayData.billExtra['13S']); }) === 5 * P.p3 - 105);
  check('billExtra ไม่ถูกนับเป็นฐานของ % (ฐาน 5 กก. ไม่เปลี่ยน)', await set('13S', 'pct', '10') === true && (await page.evaluate(() => billDiscountAmountFor_(dayData, '13S', dayData.orders['13S'], currentDate))) === Math.round(5 * P.p3 * 0.1));
  await page.evaluate(async () => { dayData = await writeDayFieldPath_(currentDate, ['billExtra', '13S'], 0); });
  await set('13S', 'baht', '');

  // ---- P&L: Σ prod[].rev + (custom − ส่วนลดที่ตกกับ custom) = Σ ยอดบิล ----
  await set('25', 'pct', '7');
  await set('02', 'pct', '3'); await set('13S', 'baht', '50'); await set('21', 'pct', '5'); await set('01', 'pct', '7'); await set('23', 'baht', '15');
  const pl = await page.evaluate(async () => {
    const r = await computePLBreakdown_('2026-11');
    const sumProd = PRODUCTS.reduce((s, p) => s + r.prod[p.id].rev, 0);
    const sumBr = r.branches.reduce((s, b) => s + b.rev, 0);
    const bills = Object.entries(dayData.orders).reduce((s, [c, row]) => s + branchBillAmount(row, currentDate, dayData, c), 0);
    const custom25 = 300, g25 = 3 * priceOnDate('p3', currentDate) + priceOnDate('p1', currentDate) + custom25;
    const d25 = billDiscountAmountFor_(dayData, '25', dayData.orders['25'], currentDate);
    return { sumProd, sumBr, bills, custom: r.custom, d25, g25, b25: (r.branches.find(b => b.code === '25') || {}).rev };
  });
  check('P&L: รายได้สาขา 25 = ยอดบิล (หักส่วนลดทั้งบิล)', Math.abs(pl.b25 - (pl.g25 - pl.d25)) < 1e-9, pl);
  check('P&L: Σ รายได้สาขา = Σ ยอดบิลทุกสาขา', Math.abs(pl.sumBr - pl.bills) < 1e-9, pl);
  check('P&L: Σ prod[].rev + custom(รวม) − ส่วนลดที่ตกกับ custom = Σ ยอดบิล', Math.abs(pl.sumProd + pl.custom.gross - pl.custom.disc - pl.bills) < 1e-9, pl);
  check('P&L: สาขา 25 ส่วนลดตก custom ตามสัดส่วนรายได้ (ปัด) และไม่ตกเป็นลบ', pl.custom.disc >= 0 && pl.custom.disc <= pl.custom.gross, pl.custom);
  // ส่วนลดทั้งบิลของสาขา 25 แบ่งเข้าสินค้าตามสัดส่วน: ผลรวมที่หักจาก prod ของ 25 = ส่วนลดทั้งบิล − ส่วนที่ตก custom (เทียบกับกรณีไม่มีส่วนลด)
  const plNo = await page.evaluate(async () => { const keep = dayData.billDiscount; dayData.billDiscount = {}; window.__store['day:2026-11-16'].billDiscount = {}; dayCache_['2026-11-16'] = dayData; const r = await computePLBreakdown_('2026-11'); const s = PRODUCTS.reduce((a, p) => a + r.prod[p.id].rev, 0); dayData.billDiscount = keep; window.__store['day:2026-11-16'].billDiscount = keep; return s; });
  const totalBd = await page.evaluate(() => Object.keys(dayData.orders).reduce((s, c) => s + billDiscountAmountFor_(dayData, c, dayData.orders[c], currentDate), 0));
  check('P&L: ส่วนลดที่หักจากรายได้สินค้ารวม = ส่วนลดทั้งบิลรวม − ส่วนที่ตก custom (ผลรวมตรงเป๊ะ ไม่คลาดเศษ)', Math.abs((plNo - pl.sumProd) - (totalBd - pl.custom.disc)) < 1e-9, [plNo - pl.sumProd, totalBd, pl.custom.disc]);
  await page.evaluate(async () => { for (const c of ['25', '02', '13S', '21', '01', '23']) await setBillDiscount_(c, 'pct', '', null); });
  check('ล้างส่วนลดทั้งบิลทุกสาขาแล้ว ไม่เหลือใน billDiscountOf_', await page.evaluate(() => Object.keys(dayData.orders).every(c => billDiscountOf_(dayData, c) === null)));

  // ---- UI: ปุ่ม + แผง + สลับ ฿↔% ----
  await page.evaluate(() => { const h = document.getElementById('receipt-21'); if (h) h.innerHTML = ''; });
  await page.click('[data-viewbill="21"]');
  await page.waitForSelector('#receipt-21 [data-discopen="21"]', { timeout: 5000 });
  check('ปุ่ม "➕ ส่วนลด" โผล่ในบิลสาขาปกติ (21) และยังไม่มีช่องกรอก', (await page.locator('#receipt-21 [data-discopen]').count()) === 1 && (await page.locator('#receipt-21 [data-bdval]').count()) === 0 && /➕ ส่วนลด/.test(await page.locator('#receipt-21 [data-discopen]').textContent()));
  await clearW();
  await page.click('#receipt-21 [data-discopen="21"]');
  await page.waitForSelector('#receipt-21 [data-bdval]', { timeout: 5000 });
  check('เปิดแผง: ไม่เขียนข้อมูล', (await wr()).length === 0);
  check('แผงมีช่องต่อสินค้าที่ส่งจริงของ 21 (p1,p3) = ราคาขายพิเศษ + ลด ฿/หน่วย และช่องลดทั้งบิล', (await page.locator('#receipt-21 [data-nsprice]').count()) === 2 && (await page.locator('#receipt-21 [data-nsdisc]').count()) === 2 && (await page.locator('#receipt-21 [data-bdtype]').count()) === 2);
  check('ค่าเริ่มต้นตัวสลับ = ฿ และไม่มีช่องหมายเหตุท้ายบิลของแผงเอง (ใช้ช่องหมายเหตุบิลเดิม 1 ช่อง; มีแต่ช่องรายละเอียดสินค้า data-nsnote)', (await page.getAttribute('#receipt-21 [data-bdtype="baht"]', 'aria-pressed')) === 'true' && (await page.locator('#receipt-21 [data-billnote]').count()) === 1 && (await page.locator('#receipt-21 [data-discbar] input[type=text]:not([data-nsnote])').count()) === 0 && /หมายเหตุบิล/.test(await page.locator('#receipt-21 .disc-panel').textContent()));
  // กรอก ฿ ผ่านช่อง
  await page.fill('#receipt-21 [data-bdval]', '50');
  await page.dispatchEvent('#receipt-21 [data-bdval]', 'change');
  await page.waitForFunction(() => dayData.billDiscount['21'] && dayData.billDiscount['21'].value === 50 && !noStockBusy_, null, { timeout: 8000 });
  await page.waitForTimeout(500);
  await page.waitForSelector('#receipt-21 [data-bdval][data-bdcur="baht"]', { timeout: 5000 });
  check('กรอก ฿50 ผ่านช่อง: เก็บ {baht,50} ช่องแสดง 50 ปุ่ม ฿ ถูกกด + ป้ายสรุป', (await page.inputValue('#receipt-21 [data-bdval]')) === '50' && (await page.getAttribute('#receipt-21 [data-bdtype="baht"]', 'aria-pressed')) === 'true' && /บันทึกไว้/.test(await page.locator('#receipt-21 [data-bdhint]').first().textContent()));
  // สลับเป็น % : ช่องว่าง ไม่เขียน ไม่ตีความ 50 เป็น 50%
  await clearW();
  await page.click('#receipt-21 [data-bdtype="pct"]');
  check('สลับ ฿→%: ช่องว่าง, ปุ่ม % ถูกกด, ไม่เขียนข้อมูล, ค่าเดิมยังเป็น ฿50', (await page.inputValue('#receipt-21 [data-bdval]')) === '' && (await page.getAttribute('#receipt-21 [data-bdtype="pct"]', 'aria-pressed')) === 'true' && (await page.getAttribute('#receipt-21 [data-bdval]', 'data-bdcur')) === 'pct' && (await wr()).length === 0 && (await page.evaluate(() => JSON.stringify(dayData.billDiscount['21']))) === '{"type":"baht","value":50}');
  check('สลับแล้วมีข้อความ "ยังไม่บันทึก"', /ยังไม่บันทึก/.test(await page.locator('#receipt-21 [data-bdhint]').first().textContent()));
  await page.click('#receipt-21 [data-bdtype="baht"]');
  check('สลับกลับ ฿: ช่องสะท้อนค่าที่บันทึกไว้ (50)', (await page.inputValue('#receipt-21 [data-bdval]')) === '50' && (await wr()).length === 0);
  await page.click('#receipt-21 [data-bdtype="pct"]');
  await page.fill('#receipt-21 [data-bdval]', '7');
  await page.dispatchEvent('#receipt-21 [data-bdval]', 'change');
  await page.waitForFunction(() => dayData.billDiscount['21'] && dayData.billDiscount['21'].type === 'pct' && !noStockBusy_, null, { timeout: 8000 });
  await page.waitForTimeout(500);
  await page.waitForSelector('#receipt-21 [data-bdval][data-bdcur="pct"]', { timeout: 5000 });
  check('กรอก 7% ผ่านช่อง: เก็บ {pct,7} ช่อง 7 ปุ่ม % ถูกกด (สะท้อนชนิดที่ตั้งไว้)', (await page.inputValue('#receipt-21 [data-bdval]')) === '7' && (await page.getAttribute('#receipt-21 [data-bdtype="pct"]', 'aria-pressed')) === 'true' && (await page.evaluate(() => JSON.stringify(dayData.billDiscount['21']))) === '{"type":"pct","value":7}');
  // ใบบิล HTML + ข้อความคัดลอก: ใส่ส่วนลดต่อหน่วยด้วยให้ครบทุกบรรทัด
  await page.evaluate(async () => { await setUnitDiscount_('21', 'p3', '10', null); document.getElementById('receipt-21').innerHTML = ''; toggleReceipt('21'); });
  await page.waitForSelector('#receipt-21 [data-bdval]', { timeout: 5000 });
  const g21b = 2.5 * (P.p3 - 10) + 2 * P.p1;
  const bd21 = Math.round(g21b * 0.07);
  const html = await page.evaluate(() => {
    const rc = document.querySelector('#receipt-21 .receipt');
    const t = rc.querySelector('table'); const rows = [...t.querySelectorAll('tr')].slice(1).map(r => r.textContent);
    const lines = [...rc.querySelectorAll('.discline')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
    const sub = [...rc.querySelectorAll('.totline')].find(x => x.textContent.includes('ผลรวมย่อย'));
    const nodes = [...rc.querySelectorAll('table, .discline, .totline')];
    return { rows, lines, tableHasMinus: /-/.test(t.textContent), sub: sub.textContent.replace(/[^0-9]/g, ''), orderIdx: nodes.map(n => n.tagName === 'TABLE' ? 'T' : n.classList.contains('discline') ? 'D' : (n.textContent.includes('ผลรวมย่อย') ? 'S' : 'o')).join('') };
  });
  const dLine = `ส่วนลด กุ้งตัดปาก 10 บาท/กก. × 2.5(-${Math.round(2.5 * 10)})`;
  check('ใบบิล HTML: ไม่มีเลขติดลบในตาราง; บรรทัดต่อหน่วยเป็น (-25) วงเล็บ; บรรทัดลดทั้งบิล "ส่วนลด 7%" −X', !html.tableHasMinus && html.lines[0].replace(/\s/g, '') === dLine.replace(/\s/g, '') && html.lines[1].replace(/\s/g, '') === `ส่วนลด7%-${bd21}`, html);
  check('ใบบิล HTML: ลำดับ ตาราง → บรรทัดส่วนลด → ผลรวมย่อย', html.orderIdx.indexOf('T') < html.orderIdx.indexOf('D') && html.orderIdx.lastIndexOf('D') < html.orderIdx.indexOf('S'), html.orderIdx);
  check('ใบบิล HTML: ผลรวมย่อยบนการ์ด = Σ แถว − ส่วนลดทั้งบิล (ตรงกับ computeReceiptData)', Number(html.sub) === await page.evaluate(() => computeReceiptData('21').subtotal), html.sub);
  check('ใบบิล HTML: คอลัมน์ราคาของกุ้งโชว์ราคาเดิมขีดฆ่า + ราคาหลังลด', html.rows.some(r => r.includes(String(P.p3)) && r.includes(String(P.p3 - 10))), html.rows);
  await page.evaluate(() => { window.__clip = null; navigator.clipboard.writeText = async t => { window.__clip = t; }; });
  await page.click('[data-copybill="21"]');
  await page.waitForFunction(() => window.__clip, null, { timeout: 3000 });
  const clip = (await page.evaluate(() => window.__clip)).split('\n');
  const iU = clip.findIndex(l => l.includes('ส่วนลด กุ้งตัดปาก 10 บาท/กก. x 2.5 (-25)'));
  const iB = clip.findIndex(l => l === `ส่วนลด 7% -${bd21}`);
  const iS = clip.findIndex(l => l.startsWith('ผลรวมย่อย'));
  check('ข้อความคัดลอก: บรรทัดส่วนลดต่อหน่วย (-25) ก่อน ส่วนลด 7% −X ก่อน ผลรวมย่อย', iU > 0 && iB > iU && iS > iB, clip.filter(l => /ส่วนลด|ผลรวม/.test(l)));
  const sumClip = Number(clip[iS].replace(/[^0-9]/g, ''));
  check('ข้อความคัดลอก: ผลรวมย่อย = ยอดบนการ์ดบิล', sumClip === Number(html.sub), [sumClip, html.sub]);
  check('ข้อความคัดลอก: แถวกุ้งโชว์ราคาเดิม→ราคาหลังลด', clip.some(l => l.includes(`${P.p3}→${P.p3 - 10} x 2.5`)), clip.filter(l => /กุ้ง/.test(l)));
  // ตัวคัดลอกในเช็คยอดรายสาขา (toggleBranchDetailReceipt) ใช้ข้อมูลเดียวกัน
  const bdText = await page.evaluate(async () => {
    let holder = document.getElementById('bdreceipt-21-2026-11-16'); const made = !holder; if (made) { holder = document.createElement('div'); holder.id = 'bdreceipt-21-2026-11-16'; document.body.appendChild(holder); }
    await toggleBranchDetailReceipt('2026-11-16', '21');
    let clip = null; navigator.clipboard.writeText = async t => { clip = t; };
    holder.querySelector('[data-bdcopybill]').click(); await new Promise(r => setTimeout(r, 200));
    const html = holder.querySelector('.discline') ? [...holder.querySelectorAll('.discline')].length : 0;
    if (made) holder.remove(); else holder.innerHTML = ''; return { clip, n: html, had: !made };
  });
  check('เช็คยอดรายสาขา (toggleBranchDetailReceipt): การ์ด+ข้อความคัดลอกมีบรรทัดส่วนลดเหมือนกัน', bdText.n === 2 && bdText.clip && bdText.clip.includes('ส่วนลด กุ้งตัดปาก 10 บาท/กก. x 2.5 (-25)') && bdText.clip.includes(`ส่วนลด 7% -${bd21}`), bdText);
  await page.evaluate(() => { document.querySelectorAll('#mNav').forEach(n => n.style.display = 'none'); });
  await page.locator('#bb-21').screenshot({ path: path.join(SHOT_DIR, 'bill-discount-panel.png') }).catch(() => {});
  check('ไม่ล้นจอ 420px', await page.evaluate(() => document.documentElement.scrollWidth <= 420), await page.evaluate(() => document.documentElement.scrollWidth));
  const ovf = await page.evaluate(() => { const bar = document.querySelector('#receipt-21 .disc-panel'); const r = bar.getBoundingClientRect(); const bad = [...bar.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1); }).map(e => e.tagName + '.' + e.className); return { w: Math.round(r.width), bad }; });
  check('แผงส่วนลด: ไม่มีองค์ประกอบล้นกรอบ', ovf.bad.length === 0, ovf);
  const tap = await page.evaluate(() => [...document.querySelectorAll('#receipt-21 [data-bdtype]')].map(b => Math.round(b.getBoundingClientRect().height)));
  check('ปุ่มสลับ ฿/% สูง ≥ 44px', tap.every(h => h >= 44), tap);

  // ---- ลดทั้งบิลทำงานเมื่อมีค่า % ค้าง ปิด/เปิดบิลใหม่ = โชว์ช่องเลย ----
  await page.evaluate(() => { document.getElementById('receipt-21').innerHTML = ''; toggleReceipt('21'); });
  await page.waitForSelector('#receipt-21 [data-bdval]', { timeout: 5000 });
  check('มีส่วนลดค้างอยู่ → โชว์ช่องเลย (ไม่ซ่อนหลังปุ่ม)', (await page.locator('#receipt-21 [data-discopen]').count()) === 0);

  // ---- ด่านบล็อก ----
  // เดือนปิด
  await page.evaluate(() => { closedMonths_ = { '2026-11': true }; window.__writes = []; window.__toasts = []; });
  const okM = await set('13S', 'baht', '10');
  check('เดือนปิดแล้ว → บล็อก ไม่เขียน', okM === false && (await wr()).length === 0 && /ปิดแล้ว/.test(await toasts()), await toasts());
  await page.evaluate(() => { closedMonths_ = {}; });
  // ออฟไลน์
  await page.evaluate(() => { window.__forceOffline = true; window.__writes = []; window.__toasts = []; });
  const okO = await set('13S', 'baht', '10');
  check('ออฟไลน์ → บล็อก ไม่เขียน', okO === false && (await wr()).length === 0 && /ต่อเน็ต/.test(await toasts()), await toasts());
  await page.evaluate(() => { window.__forceOffline = false; });
  // อีกเครื่องติ๊กจ่ายระหว่างเขียน → ย้อนค่า
  await page.evaluate(() => {
    const orig = window.storage.patchField.bind(window.storage);
    window.__origPF = orig;
    window.storage.patchField = async (k, p, v) => {
      const r = await orig(k, p, v);
      if (k === 'day:2026-11-16' && p[0] === 'billDiscount' && v && v.value > 0) {
        window.__store[k].billingPaid = { '13S': { paid: true, paidDate: '2026-11-16' } };
        return { key: k, value: JSON.stringify(window.__store[k]), shared: false };
      }
      return r;
    };
  });
  const okR = await set('13S', 'baht', '10');
  const stored = await page.evaluate(() => (window.__store['day:2026-11-16'].billDiscount || {})['13S']);
  check('เพิ่งถูกติ๊กจ่ายระหว่างเขียน → ย้อนค่า + คืน false (ไม่เหลือส่วนลด)', okR === false && (!stored || !stored.value) && /เพิ่งถูกติ๊กจ่าย/.test(await toasts()), stored);
  await page.close();

  // ---- บิลจ่ายแล้วบล็อก ----
  const page2 = await openApp(browser, { store: seed({ billingPaid: { '13S': { paid: true, paidDate: TODAY } } }), date: TODAY });
  await page2.evaluate(async () => { window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); }; await switchTab('billing'); window.__writes = []; });
  const ok2 = await page2.evaluate(() => setBillDiscount_('13S', 'pct', '5', null));
  const r2 = await page2.evaluate(() => ({ w: window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length, t: window.__toasts.join('|') }));
  check('บิลที่ติ๊กจ่ายแล้ว → บล็อก ไม่เขียน + บอกให้ยกเลิกติ๊กจ่ายก่อน', ok2 === false && r2.w === 0 && /ติ๊กจ่ายแล้ว/.test(r2.t) && /ยกเลิกติ๊กจ่าย/.test(r2.t), r2);
  const ok2b = await page2.evaluate(() => setBillDiscount_('13S', 'pct', '', null));
  check('บิลจ่ายแล้ว: ยกเลิก/แก้ผ่านด่านเดียวกัน (ไม่มีค่าเดิม = ไม่เปลี่ยน ไม่เขียน)', ok2b === true && (await page2.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length)) === 0);
  await page2.close();

  // ---- ข้อมูลที่มีส่วนลดค้างแล้วบิลจ่ายแล้ว: ห้ามแก้ค่า ----
  const page3 = await openApp(browser, { store: seed({ billingPaid: { '13S': { paid: true, paidDate: TODAY } }, billDiscount: { '13S': { type: 'pct', value: 5 } } }), date: TODAY });
  await page3.evaluate(async () => { window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); }; await switchTab('billing'); window.__writes = []; });
  const ok3 = await page3.evaluate(() => setBillDiscount_('13S', 'pct', '', null));
  const r3 = await page3.evaluate(() => ({ w: window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length, v: JSON.stringify(window.__store['day:2026-11-16'].billDiscount['13S']) }));
  check('บิลจ่ายแล้วที่มีส่วนลดค้าง: ยกเลิกถูกบล็อก ค่าเดิมยังอยู่', ok3 === false && r3.w === 0 && r3.v === '{"type":"pct","value":5}', r3);
  await page3.close();
  await finish(browser);
})();
