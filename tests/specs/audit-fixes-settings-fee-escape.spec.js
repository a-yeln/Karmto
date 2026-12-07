const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ผลตรวจบั๊กทั้งระบบ 2026-11-30 (ข้อ 3–9):
// 3) เขียน settings ทีละฟิลด์แล้วค่าเริ่มต้นที่เติมในเครื่องต้องไม่หาย (หน้าซื้อ/ของเหลือไม่พัง) + ธงลาล่า/เจ้าของหนี้ถูกจดลงเซิร์ฟเวอร์
// 4) ยอด Brand fee ไม่มีเศษ float  5) หน้าตั้งค่าไม่ล้นจอ 360px  6) ปุ่มบันทึกตั้งค่าแจ้งเมื่อบันทึกไม่สำเร็จ
// 7) ชื่อผู้ขาย/หมวดส่วนตัวถูก escape  8) จำนวนออเดอร์ติดลบ = 0  9) สรุปส่วนตัวโหลดเฉพาะเดือนที่เลือก
const T = '2026-11-07';

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { date: T, viewport: { width: 360, height: 844 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  const errs = []; page.on('pageerror', e => errs.push(e.message));

  // ---- 3) settings defaults survive a single-field write ----
  const r3 = await page.evaluate(async () => {
    const base = JSON.parse(JSON.stringify(settings));
    delete base._debtOwnersReset; delete base._expCatLalamove; delete base.shelfLifeDays; delete base.purchaseSellers;
    base.expenseCategories = base.expenseCategories.filter(c => c !== 'ค่าส่ง/ลาล่า');
    window.__store.settings = base;
    await loadSettings();
    await writeSettingsFieldPath_(['billInfo'], settings.billInfo);
    const out = { shelf: !!settings.shelfLifeDays && !!settings.shelfLifeDays.p1, sellers: Array.isArray(settings.purchaseSellers) };
    try { renderPurchaseForm(); out.purchase = 'ok'; } catch (e) { out.purchase = String(e); }
    try { await renderLeftover(); out.leftover = 'ok'; } catch (e) { out.leftover = String(e); }
    // ลบหมวดลาล่าแล้วบันทึก → เปิดใหม่ต้องไม่เด้งกลับ
    await switchTab('settings');
    settings.expenseCategories = settings.expenseCategories.filter(c => c !== 'ค่าส่ง/ลาล่า');
    renderExpenseCategorySettings();
    await saveExpenseCategories();
    await loadSettings();
    out.lalamoveBack = settings.expenseCategories.includes('ค่าส่ง/ลาล่า');
    out.lalaFlag = window.__store.settings._expCatLalamove === true;
    // บันทึกเจ้าของหนี้แล้วเปิดใหม่ต้องไม่ถูกรีเซ็ต
    settings.debtOwners = ['ก้ามโต', 'AY', 'WJ', 'แม่'];
    renderDebtOwnerSettings();
    await saveDebtOwners();
    await loadSettings();
    out.owners = settings.debtOwners.join(',');
    return out;
  });
  check('3) หลังเขียนทีละฟิลด์ ค่าเริ่มต้นยังอยู่', r3.shelf && r3.sellers, r3);
  check('3) หน้าซื้อ/ของเหลือไม่พังหลังเขียน settings', r3.purchase === 'ok' && r3.leftover === 'ok', r3);
  check('3) ลบหมวด "ค่าส่ง/ลาล่า" แล้วไม่เด้งกลับ', !r3.lalamoveBack && r3.lalaFlag, r3);
  check('3) รายชื่อเจ้าของหนี้ที่บันทึกไม่ถูกรีเซ็ต', r3.owners === 'ก้ามโต,AY,WJ,แม่', r3);

  // ---- 4) fee float ----
  const r4 = await page.evaluate(async (T) => {
    window.__store['day:' + T] = { orders: { '01': { p1: 1.1, p2: 2.2 } }, leftoverOut: {}, leftoverSince: {}, billingPaid: {}, billExtra: {}, expenses: [], purchases: [] };
    dayData = normalizeDay_(JSON.parse(JSON.stringify(window.__store['day:' + T]))); dayCache_[T] = dayData; currentDate = T;
    await switchTab('fee'); await new Promise(r => setTimeout(r, 400));
    return { kg: document.getElementById('feeKg').textContent, tot: computeTotals(dayData.orders).p1 + computeTotals(dayData.orders).p2 };
  }, T);
  check('4) Brand fee โชว์ 3.3 กก. ไม่มีเศษ', r4.kg === '3.3 กก.', r4);

  // ---- 5) settings no overflow at 360 ----
  const sw = await page.evaluate(async () => { await switchTab('settings'); await new Promise(r => setTimeout(r, 600)); document.querySelectorAll('.card-body.collapsed').forEach(x => x.classList.remove('collapsed')); await new Promise(r => setTimeout(r, 150)); return document.documentElement.scrollWidth; });
  check('5) หน้าตั้งค่าไม่กว้างเกินจอ 360px', sw <= 360, sw);

  // ---- 6) settings save failure shows a toast ----
  const r6 = await page.evaluate(async () => {
    window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
    const orig = window.storage.patchField; window.storage.patchField = async () => { throw new Error('net'); };
    const __u = id => { const sc = document.getElementById(id).closest('[data-fg]'); const ed = sc && sc.querySelector('.fg-edit'); if(ed) ed.click(); const f = sc && sc.querySelector('input:not([type=hidden]):not([type=file])'); if(f){ f.value = f.type === 'number' ? String((Number(f.value)||0) + 1) : f.value + 'x'; f.dispatchEvent(new Event('input', {bubbles:true})); } }; __u('saveBillInfoBtn'); // ฟอร์มตั้งค่าเริ่มแบบล็อก (รอบ 5) — กดแก้ไข + แก้ 1 ช่องก่อน
    document.getElementById('saveBillInfoBtn').click();
    await new Promise(r => setTimeout(r, 300));
    window.storage.patchField = orig;
    return window.__toasts.join('|');
  });
  check('6) บันทึกตั้งค่าไม่สำเร็จ → มีข้อความแจ้ง', /ไม่สำเร็จ/.test(r6), r6);

  // ---- 7) escape seller / personal names ----
  const r7 = await page.evaluate(async (T) => {
    const bad = 'ร้าน"x<b>y</b>';
    window.__store['day:' + T] = { orders: {}, purchases: [{ id: 'a1', productId: 'p1', qty: 1, price: 100, seller: bad }], personalExpense: [{ id: 'pe1', person: '<i>P</i>', category: '<u>C</u>', amount: 50 }] };
    dayData = normalizeDay_(JSON.parse(JSON.stringify(window.__store['day:' + T]))); dayCache_[T] = dayData;
    await switchTab('purchase'); await new Promise(r => setTimeout(r, 600));
    const btn = [...document.querySelectorAll('[data-grouppay]')].find(b => b.getAttribute('data-grouppay') === bad);
    await switchTab('personal'); document.getElementById('personalMonthInput').value = T.slice(0, 7);
    await renderPersonalMonthSummary();
    const el = document.getElementById('personalMonthSummary');
    return { sellerAttrOk: !!btn, noTagsInPersonal: !el.querySelector('i,u'), noBold: !document.querySelector('[data-grouppay] b') };
  }, T);
  check('7) ชื่อผู้ขายมี " และ < ไม่ทำปุ่มเพี้ยน', r7.sellerAttrOk, r7);
  check('7) ชื่อคน/หมวดในสรุปส่วนตัวไม่ถูกตีความเป็น HTML', r7.noTagsInPersonal, r7);

  // ---- 8) negative order qty ----
  const r8 = await page.evaluate(async (T) => {
    window.__store['day:' + T] = { orders: {}, leftoverOut: {}, leftoverSince: {}, billingPaid: {}, billExtra: {}, expenses: [], purchases: [] };
    await loadForDate(T);
    const c = settings.branches[0].code;
    await switchTab('order');
    const sel = document.getElementById('branchSelect'); sel.value = c; sel.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('.prodinput[data-pid="p1"]').value = '-3';
    document.querySelector('.prodinput[data-pid="p2"]').value = '2';
    const ok = await saveRow();
    return { ok, row: (window.__store['day:' + T].orders || {})[c], toasts: (window.__toasts || []).slice(-2) };
  }, T);
  check('8) จำนวนติดลบถูกบันทึกเป็น 0', r8.row && r8.row.p1 === 0 && r8.row.p2 === 2, r8);

  // ---- 9) personal month lists only that month ----
  const r9 = await page.evaluate(async () => {
    const orig = window.storage.list; const seen = [];
    window.storage.list = async p => { seen.push(p); return orig.call(window.storage, p); };
    await computePersonalMonth('2026-11');
    window.storage.list = orig;
    return seen;
  });
  check('9) สรุปส่วนตัวดึงรายชื่อเฉพาะเดือนที่เลือก', r9.length && r9.every(p => p === 'day:2026-11'), r9);

  check('ไม่มี error ในหน้า', errs.length === 0, errs);
  await finish(browser);
})();
