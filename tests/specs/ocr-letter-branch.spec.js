const { launch, openApp, makeChecker } = require('../helpers');

// ร้านรหัสตัวอักษร (ST = ร้านส้มตำมหาชน, 18/12/2026) หัวรูปไม่มี "สาขา N" — ต้องหาสาขาจากชื่อร้านในบรรทัดหัวได้
// และสาขาเลขเดิม (สาขา N / ธง / 13S) ต้องเหมือนเดิม
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: {}, date: '2026-12-18', viewport: { width: 600, height: 600 } });
  const r = await page.evaluate(() => {
    settings.branches.push({ code: 'ST', area: 'ร้านส้มตำมหาชน' });
    const pr = t => { const x = parseOcrText(t); const b = findBranchFromOcr(x.branchCode, x.branchArea, x.headLines); const row = {}; x.items.forEach(it => { const p = matchProductFromOcrName(it.name); if (p) row[p] = it.qty; }); return { b: b ? b.code : null, row }; };
    const out = {
      exact: pr(`🏪 ร้านส้มตำมหาชน\nBm9 ปูจืด (กก.)                          2 กก.`),
      junk: pr(`ซ๊” ร้านส้มตำมหาชน\n\n8ทา9 ปูจิด (กก.)                         2 กก.`),
      misread: pr(`ซ๊” ร้านสัมตํามหาซน\n8ทา9 ปูจิด (กก.)                         2 กก.`),
      noShop: pr(`ซ๊” ร้านอะไรไม่รู้\n8ทา9 ปูจิด (กก.)                         2 กก.`),
      num: pr(`ซ๊” สาขา 13 ประชาชื่น\n8ทา9 ปูจิด (กก.)                         1 กก.`),
      flag: pr(`ซั ธง หลักสี่\n8ทา9 ปูจิด (กก.)                         1 กก.`),
      // ไม่มีคำว่าสาขา (OCR อ่านหาย) — ชื่อยาวกว่าต้องชนะ ไม่ใช่เสมอแล้วหาไม่เจอ
      longer: pr(`ซ๊” ประชาอุทิศคู่สร้าง\n8ทา9 ปูจิด (กก.)                         1 กก.`),
    };
    // ชื่อร้านที่ไม่ได้ตั้งไว้ = ไม่เดาสาขาให้
    settings.branches = settings.branches.filter(b => b.code !== 'ST');
    out.unset = pr(`🏪 ร้านส้มตำมหาชน\nBm9 ปูจืด (กก.)                          2 กก.`);
    return out;
  });
  check('Header "ร้านส้มตำมหาชน" → ST, ปูจืด 2', r.exact.b === 'ST' && r.exact.row.p4 === 2, r.exact);
  check('Junk emoji read before the shop name → still ST', r.junk.b === 'ST' && r.junk.row.p4 === 2, r.junk);
  check('Slightly misread shop name → still ST', r.misread.b === 'ST', r.misread);
  check('Unknown shop name → no branch guessed', r.noShop.b === null, r.noShop);
  check('Numeric "สาขา 13" unchanged', r.num.b === '13', r.num);
  check('"ธง" → 00 unchanged', r.flag.b === '00', r.flag);
  check('Longer exact name wins (21 ประชาอุทิศคู่สร้าง, not 01)', r.longer.b === '21', r.longer);
  check('Shop not set up in Settings → no guess', r.unset.b === null, r.unset);

  // ทางเติมฟอร์มจริง: อ่านได้แล้วเลือกสาขา ST + เติมปูจืด 2 ในฟอร์ม (ยังไม่บันทึก)
  const ui = await page.evaluate(() => {
    settings.branches.push({ code: 'ST', area: 'ร้านส้มตำมหาชน' });
    renderBranchSelect();
    const st = document.createElement('div');
    const writesBefore = (window.__writes || []).length;
    const ok = fillOrderFormFromParsed_(parseOcrText(`🏪 ร้านส้มตำมหาชน\nBm9 ปูจืด (กก.)                          2 กก.`), st, false);
    const inp = document.querySelector('.prodinput[data-pid="p4"]');
    return { ok, sel: document.getElementById('branchSelect').value, p4: inp ? inp.value : null, msg: st.textContent, wrote: (window.__writes || []).length - writesBefore };
  });
  const fee = await page.evaluate(() => ({ exempt: isFeeExempt('ST'), p4: computeFeeTotals({ ST: { p4: 2 } }).p4 }));
  check('ST (not แยกส่ง) still counts for Brand fee', fee.exempt === false && Number(fee.p4) === 2, fee);
  check('Form: picks ST and fills ปูจืด 2 without saving', ui.ok === true && ui.sel === 'ST' && ui.p4 === '2' && ui.wrote === 0, ui);
  check('Form status says the shop name without "สาขา"', !/สาขา ST/.test(ui.msg) && /ร้านส้มตำมหาชน/.test(ui.msg), ui.msg);
  const names = await page.evaluate(() => { const b = branchByCode('ST'); const n = branchByCode('13'); return { st: branchDisplayName(b), stBill: branchBillLabel(b), stAddr: branchAutoAddr(b), n13: branchDisplayName(n), n13Addr: branchAutoAddr(n) }; });
  check('Letter-code shop shows only its name everywhere', names.st === 'ร้านส้มตำมหาชน' && names.stBill === 'ร้านส้มตำมหาชน' && names.stAddr === 'ร้านส้มตำมหาชน', names);
  check('Numeric branch names unchanged', names.n13 === 'สาขา 13 ประชาชื่น' && /ทวีโชคหมูกะทะสาขา 13/.test(names.n13Addr), names);

  // ปุ่มล้าง: สาขาที่บันทึกไว้แล้ว กดล้าง → ช่องว่างจริง และไม่เขียนข้อมูล
  const clr = await page.evaluate(() => {
    dayData.orders['ST'] = { p4: 2 };
    const sel = document.getElementById('branchSelect'); sel.value = 'ST'; renderProductInputs();
    const before = document.querySelector('.prodinput[data-pid="p4"]').value;
    const w0 = (window.__writes || []).length;
    const c0 = window.confirm; window.confirm = () => true; document.getElementById('clearRowBtn').click(); window.confirm = c0;
    return { before, after: document.querySelector('.prodinput[data-pid="p4"]').value, wrote: (window.__writes || []).length - w0, saved: dayData.orders['ST'].p4 };
  });
  check('Clear button empties the boxes of a saved branch, writes nothing', clr.before === '2' && clr.after === '' && clr.wrote === 0 && clr.saved === 2, clr);
  await finish(browser);
})();
