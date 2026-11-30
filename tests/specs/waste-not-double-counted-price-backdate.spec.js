const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ผลตรวจบั๊ก 2026-11-30 ข้อ 1–2
// 1) กำไรสุทธิไม่หักของเสีย/เคลมซ้ำ (ต้นทุนอยู่ใน COGS แล้ว) และมูลค่าของเสียคิดที่ราคาทุน ไม่ใช่ราคาขาย
// 2) เพิ่ม/ลบราคาขายย้อนวันที่: กระทบเดือนที่ปิด = บล็อก, กระทบบิลจ่ายแล้ว = ถามยืนยันพร้อมยอดเก่า→ใหม่ (ยกเลิก = ไม่เขียน)
const T = '2026-11-07';

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const store = {
    ['day:' + T]: mkDay({ orders: { '01': { p1: 9 } }, purchases: [{ id: 'a', productId: 'p1', qty: 10, price: 180 }], billingPaid: { '01': { paid: true, paidDate: T } } }),
    ['day:2026-10-15']: mkDay({ orders: { '01': { p1: 2 } } }),
    wasteRecords: [{ id: 'w1', productId: 'p1', qty: 1, date: T, estCostPerKg: 275, estCost: 275, reason: 'waste' }],
    rawLots: [],
    closedMonths: {},
  };
  const page = await openApp(browser, { store, date: T });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  const errs = []; page.on('pageerror', e => errs.push(e.message));

  const r1 = await page.evaluate(async () => {
    const m = await computeMonthFinancials('2026-11');
    const lot = { id: 'L1', productId: 'p6', qtyTotal: 10, pricePerKg: 100 };
    // ตัวอย่าง money-guard: totalCost 1,000 ขายได้ 10 → ตัด 8 (100/หน่วย) แล้วทิ้ง 2 → หาย 200
    const leakA = lotClaimCostLeak_({ id: 'D1', sellableQty: 10, costedQty: 8, claimedQty: 0, totalCost: 1000 }, lot, 2);
    // ตัด 5 แล้วเคลม 2 → ต้นทุน/หน่วย 125, ตัดต่อ 3 = 375 → COGS 875 หาย 125
    const leakB = lotClaimCostLeak_({ id: 'D2', sellableQty: 10, costedQty: 5, claimedQty: 0, totalCost: 1000 }, lot, 2);
    // ยังไม่ตัดเลย → ไม่หาย (ต้นทุนทั้งหมดจะเข้า COGS ตอนตัดของที่เหลือ)
    const leakC = lotClaimCostLeak_({ id: 'D3', sellableQty: 10, costedQty: 0, claimedQty: 0, totalCost: 1000 }, lot, 2);
    const rec = wasteCostOfRecord_({ qty: 2, lotCostLeak: 200, lotClaimAllocations: [{ lotId: 'L1', drawId: 'D1', qty: 2 }] }, []);
    return { net: m.netProfit, waste: m.wasteTotal, gross: m.grossProfit, fee: m.feeTotal, exp: m.expenseTotal, leakA, leakB, leakC, rec };
  });
  check('1) ของเสียจากของซื้อสดไม่หักซ้ำ (ต้นทุนอยู่ใน COGS แล้ว)', r1.waste === 0, r1);
  check('1) ตัวอย่างจริง: ขาย 9 กก. ซื้อ 10 กก.×180 เสีย 1 → กำไร 630 (เดิม 355)', r1.net === 9 * 275 - 1800 - 45, r1);
  check('1) ล็อต: ตัด 8 ทิ้ง 2 → หัก 200 (ส่วนที่ไม่เข้า COGS)', r1.leakA === 200, r1);
  check('1) ล็อต: ตัด 5 เคลม 2 → หัก 125', r1.leakB === 125, r1);
  check('1) ล็อต: ยังไม่ตัดเลย → หัก 0', r1.leakC === 0, r1);
  check('1) รายการที่จด lotCostLeak ไว้ใช้ค่านั้น', r1.rec === 200, r1);

  // เคลมผ่านหน้าจอจริง (ปุ่มบันทึกของเสีย) → จด lotCostLeak ไว้ในรายการ
  const live = await page.evaluate(async () => {
    const lot2 = {id:'lot2', productId:'p6', buyDate:'2026-09-19', seller:'x', qtyTotal:5, pricePerKg:100,
      draws:[{id:'draw2', date:'2026-09-21', qtyUsed:5, sellableQty:10, totalCost:1000, costedQty:6}]};
    window.__store['rawLots'] = [lot2]; rawLotsCache_ = [lot2];
    window.__store['wasteRecords'] = []; wasteRecordsCache_ = [];
    const iso = '2026-09-25'; currentDate = iso;
    dayData = normalizeDay_({ orders: {}, leftoverOut: {p6: 4} }); dayCache_[iso] = dayData; window.__store['day:'+iso] = JSON.parse(JSON.stringify(dayData));
    await switchTab('leftover'); wasteEditPid = 'p6'; await renderLeftover(); await new Promise(r=>setTimeout(r,200));
    const q = document.getElementById('wasteQty-p6'); if(!q) return {formFound:false};
    q.value = '2'; document.querySelector('[data-wastesave="p6"]').click();
    await new Promise(r=>setTimeout(r,400));
    const rec = window.__store['wasteRecords'][0];
    return {formFound:true, leak: rec && rec.lotCostLeak, claimed: window.__store['rawLots'][0].draws[0].claimedQty};
  });
  // ตัด 6 ที่ 100 แล้วทิ้ง 2 จากของค้าง 4 → ต้นทุน/หน่วยกลายเป็น 125 → หาย 6×25 = 150
  check('1) เคลมผ่านหน้าจอจริงจด lotCostLeak = 150', live.formFound && live.leak === 150 && live.claimed === 2, live);

  // ---- 2) price backdate ----
  const r2 = await page.evaluate(async (T) => {
    await loadSettings().catch(() => {});
    window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
    const writesBefore = () => window.__writes.filter(w => w.key === 'settings').length;
    const res = {};
    await switchTab('settings');
    const set = (date, price) => { document.getElementById('priceProductSelect').value = 'p1'; document.getElementById('newPriceDate').value = date; document.getElementById('newPriceValue').value = String(price); };
    // (a) ปฏิเสธการยืนยัน → ไม่เขียน
    let asked = '';
    window.confirm = msg => { asked = msg; return false; };
    let w0 = writesBefore();
    set('2026-11-01', 300); await addPriceHistory();
    res.askedPaid = /จ่ายแล้ว/.test(asked) && /2,475/.test(asked) && /2,700/.test(asked);
    res.noWriteOnCancel = writesBefore() === w0;
    res.priceUnchanged = priceOnDate('p1', T) === 275;
    // (b) วันที่อนาคต ไม่กระทบบิล → ไม่ถาม บันทึกได้
    asked = ''; window.confirm = msg => { asked = msg; return true; };
    set('2026-12-01', 290); await addPriceHistory();
    res.futureNoAsk = asked === '' && priceOnDate('p1', '2026-12-02') === 290;
    // (c) เดือนปิดแล้ว → บล็อก
    window.__store.closedMonths = { '2026-10': { at: 'x', dev: 'y' } }; await loadClosedMonths_();
    w0 = writesBefore(); asked = '';
    set('2026-10-01', 310); await addPriceHistory();
    res.closedBlocked = writesBefore() === w0 && window.__toasts.some(t => /ปิดแล้ว/.test(t)) && priceOnDate('p1', '2026-10-15') !== 310;
    // (d) ยืนยัน → บันทึก
    window.__store.closedMonths = {}; await loadClosedMonths_();
    window.confirm = () => true;
    set('2026-11-01', 300); await addPriceHistory();
    res.savedOnConfirm = priceOnDate('p1', T) === 300;
    return res;
  }, T);
  check('2) กระทบบิลจ่ายแล้ว → ถามยืนยันพร้อมยอดเก่า ฿2,475 → ใหม่ ฿2,700', r2.askedPaid, r2);
  check('2) กดยกเลิก → ไม่เขียน settings ราคายังเดิม', r2.noWriteOnCancel && r2.priceUnchanged, r2);
  check('2) ราคาวันอนาคตไม่กระทบบิล → ไม่ถาม บันทึกได้', r2.futureNoAsk, r2);
  check('2) ย้อนเข้าเดือนที่ปิดแล้ว → บล็อก', r2.closedBlocked, r2);
  check('2) กดยืนยัน → บันทึกราคาใหม่', r2.savedOnConfirm, r2);
  check('ไม่มี error ในหน้า', errs.length === 0, errs);
  await finish(browser);
})();
