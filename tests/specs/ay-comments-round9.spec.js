// เม้น AY 10/12/2026 (รอบ 9 "อ่านแก้เมิร์จ"): วงเล็บเล็กจาง + ตัวเลขสำคัญเด่น (ทั้งระบบ), ⓘ แบบเดียว, ปุ่มลบซ่อนหลัง ✏️ แก้ไข,
// ตารางต้นทุนซื้อ (ผู้ขายซ่อน/กป./ต้นทุนต่อหน่วยขาย/บรรทัดรวมเด่น), ใบเสร็จ (อิโมจิ/คำอ่านยอดชิดซ้าย), ไม่มีสินค้า (การ์ดใหม่),
// ใบจัด PeriPage (รูปพื้นขาวทึบ+ขอบขาว, สาขา 00 KARMTO อยู่ในกรอบ), ข้อความส่งกางไว้, ปุ่มวันที่แบบปฏิทินยาว — ห้ามเขียนข้อมูลร้าน
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({
      orders: { '00': { p2: 4 }, '19': { p1: 3, p7: 9 }, '23': { p4: 2 } },
      purchases: [
        { id: 'pu1', productId: 'p7', seller: 'มนต์', qty: 10, price: 160, extra: 0, sellableQty: 30, paid: false },
        { id: 'pu2', productId: 'p1', seller: 'ม๊ะก๊าด', qty: 5, price: 200, extra: 0, sellableQty: 5, paid: false },
      ],
    }),
    rawLots: [{ id: 'lotA', productId: 'p4', seller: 'ตลาด', buyDate: '2026-12-01', qtyTotal: 5, pricePerKg: 150, extra: 0, note: '', billId: 'billA', draws: [] }],
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });

  // (1) วงเล็บ/ตัวเลขเด่น
  const em = await page.evaluate(() => { const p = document.querySelector('.panel.active');
    p.insertAdjacentHTML('beforeend', '<div class="card" id="zz9"><h3>หัวข้อ (คำอธิบายในวงเล็บ)</h3><div class="info-callout">ปูจืด รอบเบิก 07/12/2026 ขาดไป 4 กก. รวม ฿5,060 (ตรวจก่อน)</div></div>');
    emphText_(document.getElementById('zz9')); emphText_(document.getElementById('zz9'));
    const c = document.getElementById('zz9'); const r = { parenH3: c.querySelectorAll('h3 .paren').length, parenCall: c.querySelectorAll('.info-callout .paren').length,
      nums: [...c.querySelectorAll('.em-num')].map(x => x.textContent), small: parseFloat(getComputedStyle(c.querySelector('h3 .paren')).fontSize) < parseFloat(getComputedStyle(c.querySelector('h3')).fontSize),
      text: c.querySelector('.info-callout').textContent };
    c.remove(); return r; });
  check('วงเล็บ = ตัวเล็กกว่า, ตัวเลข/ยอด/วันที่ในกล่องแจ้งเตือน = เด่น (ห่อครั้งเดียว ข้อความไม่เปลี่ยน)', em.parenH3 === 1 && em.parenCall === 1 && em.small
    && em.nums.join('|') === '07/12/2026|4 กก.|฿5,060' && em.text === 'ปูจืด รอบเบิก 07/12/2026 ขาดไป 4 กก. รวม ฿5,060 (ตรวจก่อน)', em);
  const fold = await page.evaluate(() => { const p = document.querySelector('.panel.active');
    p.insertAdjacentHTML('beforeend', '<div class="card" id="zzm"><h3>ห</h3><div class="hint">' + 'ยังมีบิลค้างจ่ายจากวันอื่นอีก 2 รายการ รวม ฿6,960 ไปที่วันที่ซื้อของบิลนั้นเพื่อจ่ายค่ะ '.repeat(2) + '</div></div>');
    foldLongHints_(document.getElementById('zzm')); const r = document.querySelector('#zzm .hint').classList.contains('hint-fold'); document.getElementById('zzm').remove(); return r; });
  check('กล่องที่มียอดเงิน (ข้อมูลจริง) ไม่ถูกพับเข้า ⓘ', fold === false, fold);

  // (2) ⓘ แบบเดียว: ไม่มีพื้นหลัง
  const ic = await page.evaluate(() => { const s = document.createElement('span'); s.className = 'ihelp'; s.textContent = 'i'; document.body.appendChild(s); const cs = getComputedStyle(s); const r = { bg: cs.backgroundColor, w: cs.width }; s.remove(); return r; });
  check('ⓘ ทั้งแอป: เล็ก 14px ไม่มีพื้นหลัง', ic.w === '14px' && /rgba\(0, 0, 0, 0\)|transparent/.test(ic.bg), ic);

  // (3) ซื้อ: ตารางต้นทุนซื้อ
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForTimeout(1200);
  const pt = await page.evaluate(() => { const w = document.getElementById('purchaseList'); const sel = w.querySelector('.pt-seller');
    return { sellerHidden: sel && getComputedStyle(sel).display === 'none', kp: /กป\./.test(w.textContent), cpu: w.querySelectorAll('.pt-cpu').length, total: !!w.querySelector('.pt-total .pt-total-v') }; });
  check('ตารางต้นทุนซื้อ: ผู้ขายซ่อนไว้, นางรม = กป., ต้นทุน/หน่วยขายต่อท้าย, บรรทัดรวมเด่น', pt.sellerHidden && pt.kp && pt.cpu === 2 && pt.total, pt);
  await page.click('#purchaseList [data-ptseller]');
  await page.waitForTimeout(200);
  check('แตะหัว "ผู้ขาย" = โชว์ผู้ขาย', await page.evaluate(() => getComputedStyle(document.querySelector('#purchaseList .pt-seller')).display !== 'none'));
  const pg = await page.evaluate(() => { const w = document.getElementById('purchaseGroups'); return { chips: w.querySelectorAll('.pg-it').length, nofold: [...w.querySelectorAll('.pg-items')].every(x => !x.classList.contains('hint-fold')) }; });
  check('สรุปบิลผู้ขาย: สินค้าเป็นชิปอิโมจิ ไม่ถูกพับ', pg.chips >= 2 && pg.nofold, pg);

  // (4) ล็อต: ปุ่มลบซ่อนจนกด ✏️ แก้ไข ของบิล
  await page.evaluate(async () => { lotItemFoldOpenIds.add('lotA'); await renderLotList(); });
  await page.waitForTimeout(300);
  const vis = () => page.evaluate(() => ['[data-lotbilldel="billA"]', '[data-lotdel="lotA"]'].map(s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }));
  const before = await vis();
  await page.evaluate(() => document.querySelector('[data-lotbilledit="billA"]').click());
  const after = await vis();
  check('บิลล็อต: 🗑 ลบบิล/✕ ซ่อน → กด ✏️ แก้ไข แล้วค่อยโชว์', before.every(v => !v) && after.every(v => v), { before, after });

  // (5) บิล: ใบเสร็จ + ไม่มีสินค้า
  await page.evaluate(async () => { await switchTab('billing'); });
  await page.waitForTimeout(1200);
  const rc = await page.evaluate(async () => { await toggleReceipt('23'); const r = document.getElementById('receiptcard-23');
    return { emoji: /🦀/.test(r.querySelector('table').textContent), signrow: !!r.querySelector('.r-signrow .bahttext') && !!r.querySelector('.r-signrow .sign'), note1line: getComputedStyle(document.querySelector('#receipt-23 .rc-note')).flexWrap === 'nowrap' }; });
  check('ใบเสร็จ: มีอิโมจิสินค้า, คำอ่านยอดเงินบรรทัดเดียวกับผู้รับเงิน, หมายเหตุ+ลงในบิลบรรทัดเดียว', rc.emoji && rc.signrow && rc.note1line, rc);
  const ns = await page.evaluate(() => { const c = document.querySelectorAll('#noStockCard .nostock-chip.nsx'); return { n: c.length, orb: document.querySelectorAll('#noStockCard .nsx-orb').length }; });
  check('ไม่มีสินค้า: การ์ดสินค้าแบบใหม่ (วงอิโมจิ) ยังกดได้', ns.n >= 1 && ns.orb === ns.n, ns);

  // (6) ใบจัด PeriPage: สาขา 00 KARMTO อยู่ในกรอบชื่อร้าน + รูปพิมพ์พื้นขาวทึบมีขอบขาว
  const tk = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = buildOrderTicketHTML('00', currentDate, { p2: 4 });
    const r = { inBlock: !!d.querySelector('.orderticket-00block .orderticket-topline .orderticket-kicker') };
    const c = document.createElement('canvas'); c.width = 100; c.height = 50; const f = printFlat_(c); const px = f.getContext('2d').getImageData(0, 0, 1, 1).data;
    r.w = f.width; r.corner = [...px].join(','); return r; });
  check('ใบจัดสาขา 00: KARMTO+วันที่อยู่ในกรอบชื่อร้าน; รูปพิมพ์ = พื้นขาวทึบ + ขอบขาว', tk.inBlock && tk.w > 100 && tk.corner === '255,255,255,255', tk);

  // (7) ข้อความส่ง: กางไว้ ไม่มีลูกศรโชว์
  await page.evaluate(async () => { await switchTab('order'); });
  await page.waitForTimeout(1200);
  const mc = await page.evaluate(() => ({ open: getComputedStyle(document.getElementById('msgCardBody')).display !== 'none',
    chev: [...document.querySelectorAll('#messagesArea [id^="msgblockchevron-"], #msgCardChevron')].filter(e => e.offsetParent !== null && e.textContent.trim()).length }));
  check('💬 ข้อความส่ง: กางไว้เป็นค่าเริ่มต้น, ไม่มีปุ่มลูกศร', mc.open && mc.chev === 0, mc);

  // (8) ปุ่มวันที่แบบปฏิทินยาว
  const cw = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = calWideHTML_('2026-12-06'); return { head: d.querySelector('.calwide > b').textContent, date: d.querySelector('.calwide > i').textContent, sun: d.querySelector('.calwide').classList.contains('sun') }; });
  check('ปุ่มวันที่: แถบแดงบอกวัน + กล่องวันที่', cw.head === 'วันอาทิตย์' && cw.date === '06/12/2026' && cw.sun, cw);

  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้าน', await page.evaluate(() => window.__writes.filter(x => !/^(dayRevs|actlog:|lotProductBills$)/.test(x.key)).length === 0),
    await page.evaluate(() => window.__writes.map(x => x.key)));
  await finish(browser);
})();
