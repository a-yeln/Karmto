const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ C (2/12): การ์ดต้นทุนซื้อทั้งหมด (ตัวกรอง+สรุปคู่ค้า) • หนี้ • ส่วนตัว • ตั้งค่า (สาขา/ข้อมูลบิลแยกโทร-Line/อายุเก็บ/ตารางราคา) • Notifications
// แสดงผลอย่างเดียว — ตรวจว่าเปิดหน้าต่างๆ แล้วไม่มีการเขียนข้อมูล และของที่ต้องเก็บค่าเดิม (sellerContact) ไม่หาย
const T = '2026-11-20';
const DEBTS = [
  { id: 'd1', creditor: 'CardX', type: 'บัตรเครดิต', owner: 'ก้ามโต', interestRate: 18, dueDate: '2026-11-25', principalStart: 100000, payments: [{ id: 'p1', date: '2026-11-01', amount: 6000, interest: 1000 }] },
  { id: 'd2', creditor: 'ยืมเพื่อน', type: 'อื่นๆ', owner: 'AY', interestRate: 0, principalStart: 50000, payments: [] },
];

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const store = { rawLots: [], debts: DEBTS };
  store['day:' + T] = mkDay({ purchases: [{ id: 'pu1', productId: 'p1', seller: 'มนต์', qty: 10, price: 150, extra: 0, sellableQty: 10, note: '', paid: false }], personalExpense: [{ id: 'pe1', person: 'AY', category: 'ค่าอาหาร', amount: 300 }], personalIncome: [{ id: 'pi1', person: 'AY', category: 'เงินเดือน', amount: 1000 }] });
  const page = await openApp(browser, { store, date: T, viewport: { width: 420, height: 900 } });
  await page.route(/fonts\./, r => r.abort());
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  const writes = () => page.evaluate(() => (window.__writes || []).length);
  const w0 = await writes();

  // ===== Purchases: การ์ดต้นทุนซื้อทั้งหมด =====
  await page.evaluate(async () => { await switchTab('purchase'); await new Promise(r => setTimeout(r, 400)); });
  const p1 = await page.evaluate(async () => {
    const sel = document.getElementById('expSellerFilter');
    const seg = document.querySelectorAll('.aex-seg [data-expfilter]').length;
    const sameRow = Math.abs(sel.getBoundingClientRect().top - document.querySelector('.aex-seg').getBoundingClientRect().top) < 24;
    sel.value = 'มนต์'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    return { seg, sameRow, tiles: document.querySelectorAll('#expSellerTotal .aex-st').length, bar: !!document.querySelector('#expSellerTotal .aex-bar'), overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  check('Purchases card: 3 status chips + seller select on one row', p1.seg === 3 && p1.sameRow, p1);
  check('Purchases card: seller summary shows 4 tiles + paid bar when a seller is picked', p1.tiles === 4 && p1.bar, p1);
  check('Purchases card: no horizontal overflow at 420px', !p1.overflowX, p1);

  // ===== Debts =====
  const d = await page.evaluate(async () => {
    await switchTab('debts'); await renderDebts(); await new Promise(r => setTimeout(r, 300));
    const q = s => document.querySelector(s);
    const remainTxt = q('#debtPrincipalRemain').textContent;
    const hint = q('#debtRemainHint'); const hid0 = hint.hidden; q('#debtRemainInfoBtn').click(); const hid1 = hint.hidden;
    const save = q('[data-addpayment="d1"]');
    return { remainTxt, owners: document.querySelectorAll('#debtOwnerTotals .dbt-own').length, adv: document.querySelectorAll('#debtAdvisor .dbt-adv').length, items: document.querySelectorAll('#debtList .dbt-item').length,
      saveInRow: !!(save && save.closest('.dbt-pay2') && save.closest('.dbt-pay2').querySelector('[data-interestinput="d1"]')), saveIconOnly: save && save.textContent.trim() === '💾', hid0, hid1,
      prog: q('#debtProgFill').style.width, intAll: q('#debtInterestPaidAll').textContent, overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  check('Debts: remaining = 100000-5000 + 50000 = ฿145,000', /145,000/.test(d.remainTxt), d);
  check('Debts: owner tiles / advisor rows / list items rendered', d.owners >= 2 && d.adv === 2 && d.items === 2, d);
  check('Debts: save button is icon-only and sits beside the interest field', d.saveInRow && d.saveIconOnly, d);
  check('Debts: ⓘ toggles the remaining-hint', d.hid0 === true && d.hid1 === false, d);
  check('Debts: progress 3% and interest paid ฿1,000', d.prog === '3%' && /1,000/.test(d.intAll), d);
  check('Debts: no horizontal overflow at 420px', !d.overflowX, d);
  const wBeforePay = await writes();
  await page.evaluate(() => { document.querySelector('[data-paymentinput="d2"]').value = '2000'; document.querySelector('[data-addpayment="d2"]').click(); });
  await page.waitForTimeout(700);
  const pay = await page.evaluate(() => { const v = window.__store['debts']; const arr = typeof v === 'string' ? JSON.parse(v) : v; return (arr.find(x => x.id === 'd2').payments || []).length; });
  check('Debts: the icon save button still records the payment (1 payment on d2)', pay === 1, pay);
  check('Debts: rendering made no writes before the payment click', wBeforePay === w0, { w0, wBeforePay });

  // ===== XSS: ชื่อที่ผู้ใช้พิมพ์ต้องไม่กลายเป็น element =====
  const xss = await page.evaluate(async () => {
    const bad = '<img src=x onerror=window.__xss=1>';
    const v = window.__store['debts']; const arr = typeof v === 'string' ? JSON.parse(v) : v;
    window.__store['debts'] = arr.concat([{ id: 'dx', creditor: bad, type: bad, owner: 'AY', interestRate: 1, principalStart: 1000, payments: [] }]);
    debtsCache_ = null; await renderDebts();
    settings.branches[0].area = bad; settings.branches[0].label = bad; renderBranchSettings();
    await new Promise(r => setTimeout(r, 200));
    return { img: document.querySelectorAll('#debtList img, #debtAdvisor img, #branchSettings img, #branchExemptSummary img').length, fired: !!window.__xss };
  });
  check('XSS: creditor/type/branch names with <img onerror> create no element and run no script', xss.img === 0 && !xss.fired, xss);

  // ===== Personal =====
  const ps = await page.evaluate(async () => {
    await switchTab('personal'); await new Promise(r => setTimeout(r, 200));
    const sel = document.getElementById('personalMonthInput'); sel.value = '2026-11'; await renderPersonalMonthSummary();
    const el = document.getElementById('personalMonthSummary');
    return { isSel: sel.tagName === 'SELECT', hero: !!el.querySelector('.psn-hero'), v: (el.querySelector('.psn-hero-v') || {}).textContent, cats: el.querySelectorAll('.psn-cat').length, noIU: !el.querySelector('i,u'), overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  check('Personal: month is an English dropdown, hero shows net (1000 รับ − 300 จ่าย − 2000 ชำระหนี้ที่เพิ่งกด) = -฿1,300', ps.isSel && ps.hero && /1,300/.test(ps.v) && /^-/.test(ps.v), ps);
  check('Personal: 2 category bars (ค่าอาหาร + ชำระหนี้ จากปุ่มบันทึกจ่าย), no <i>/<u> tags', ps.cats === 2 && ps.noIU, ps);
  check('Personal: no horizontal overflow at 420px', !ps.overflowX, ps);

  // ===== Settings: ข้อมูลออกบิล โทร/Line =====
  const bi = await page.evaluate(async () => {
    await switchTab('settings'); await new Promise(r => setTimeout(r, 300));
    document.querySelectorAll('.card-body.collapsed').forEach(e => e.classList.remove('collapsed'));
    const ph = document.getElementById('biSellerPhone'), ln = document.getElementById('biSellerLine');
    const before = settings.billInfo.sellerContact;
    const loaded = { phone: ph.value, line: ln.value };
    await saveBillInfo();
    const afterUnchanged = settings.billInfo.sellerContact;
    ph.value = '081-111-2222'; await saveBillInfo();
    return { before, loaded, afterUnchanged, afterEdit: settings.billInfo.sellerContact, phone: settings.billInfo.sellerPhone, line: settings.billInfo.sellerLine };
  });
  check('Bill info: default contact splits into phone + Line', /92-697-9469/.test(bi.loaded.phone) && bi.loaded.line === 'Karmto', bi);
  check('Bill info: saving without touching the 2 fields keeps the old sellerContact byte-for-byte', bi.afterUnchanged === bi.before, bi);
  check('Bill info: editing phone rebuilds sellerContact "โทร. … Line : …" and stores both new fields', bi.afterEdit === 'โทร. 081-111-2222   Line : Karmto' && bi.phone === '081-111-2222' && bi.line === 'Karmto', bi);

  // ===== Settings: สาขา / อายุเก็บ / ตารางราคา =====
  const st = await page.evaluate(async () => {
    document.querySelectorAll('.card-body.collapsed').forEach(e => e.classList.remove('collapsed'));
    const tiles = document.querySelectorAll('#branchExemptSummary .bst-tile').length;
    const cards = document.querySelectorAll('#branchSettings details.bst-card').length;
    const t = document.querySelector('#branchExemptSummary .bst-tile[data-bjump="3"]'); const dt = document.querySelector('#branchSettings details[data-bcard="3"]');
    const was = dt.open; t.click();
    const inputsOk = document.querySelectorAll('#branchSettings [data-bcode]').length === cards && document.querySelectorAll('#branchSettings [data-bbilltax]').length === cards;
    const shelf = document.querySelectorAll('#shelfLifeSettings .lrow').length;
    const pm = document.querySelectorAll('#priceMatrix table.pmx').length; const allCols = document.querySelectorAll('#priceMatrix thead th').length;
    document.querySelector('#priceMatrixChips [data-pmx="p1"]').click(); const oneCols = document.querySelectorAll('#priceMatrix thead th').length;
    document.getElementById('priceMatrixFlip').click(); const flipped = !!document.querySelector('#priceMatrix tbody th.pmx-p');
    const a = document.getElementById('themeModeSelect').getBoundingClientRect(), bb = document.getElementById('billThemeSelect').getBoundingClientRect(); const sameRow = a.width > 0 && Math.abs(a.top - bb.top) < 8;
    return { tiles, cards, was, now: dt.open, inputsOk, shelf, pm, allCols, oneCols, flipped, sameRow, overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  check('Branches: one jump-tile + one card per branch; tapping a tile opens that branch card', st.tiles === st.cards && st.tiles > 5 && st.was === false && st.now === true, st);
  check('Branches: every branch still has its input fields in the DOM (saveBranches reads them by index)', st.inputsOk, st);
  check('Shelf life: 7 compact rows', st.shelf === 7, st);
  check('Price matrix: all products = date col + 7 product cols; filter to 1 product = 2 cols (incl. a now-row so products without history still show); flip puts products in rows', st.pm === 1 && st.allCols === 8 && st.oneCols === 2 && st.flipped, st);
  check('Settings: theme-mode and bill-theme selects share one row', st.sameRow, st);
  check('Settings: no horizontal overflow at 420px', !st.overflowX, st);

  // ===== Notifications =====
  const nt = await page.evaluate(async () => {
    await switchTab('noti'); await new Promise(r => setTimeout(r, 500));
    const card = document.getElementById('dataGapsCard'); const cs = getComputedStyle(document.querySelector('.noti-card .delayrow') || document.body);
    return { gapRows: document.querySelectorAll('#dataGapsList .delayrow').length, borderLeft: cs.borderLeftWidth, overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  check('Notifications: gap rows are bordered cards (left accent), no overflow', (nt.gapRows === 0 || parseFloat(nt.borderLeft) >= 4) && !nt.overflowX, nt);

  // ===== ทั้งหมดนี้ต้องไม่เขียนข้อมูลเอง (ยกเว้นการกดบันทึกที่ทดสอบเอง: จ่ายหนี้ 1 + ข้อมูลบิล 2 + activity log) =====
  const keys = await page.evaluate(() => (window.__writes || []).map(w => (w && (w.key || w.k)) || JSON.stringify(w).slice(0, 40)));
  const odd = keys.filter(k => !/^(debts|settings|actlog:|day:|dayRevs)/.test(String(k)) );
  check('No unexpected storage keys written during rendering/tests', odd.length === 0, odd);
  await page.close();
  await finish(browser);
})();
