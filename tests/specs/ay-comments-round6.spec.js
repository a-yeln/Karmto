// เม้น AY รอบ 6 (07/12/2026): หัวข้อการ์ดเด่น + ข้อความที่ "จม" คมชัด + ปุ่มลบ/แก้ไขซ่อนจนกดแก้ไข + ย้ายการ์ดข้อความ
// หน้าตาอย่างเดียว: ไม่มีการเขียนข้อมูลจากการกดปุ่มโชว์/ซ่อน, ปุ่ม 📋 เติมยอดไม่ focus ช่อง (ไม่เด้งคีย์บอร์ด)
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({
      orders: { '01': { p1: 5, p4: 3 }, '02': { p2: 4 } },
      purchases: [{ id: 'pu1', productId: 'p1', qty: 5, price: 200, seller: 'มนต์' }, { id: 'pu2', productId: 'p2', qty: 4, price: 150, seller: 'ม๊ะก๊าด' }],
    }),
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 360, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });
  const writes = () => page.evaluate(() => window.__writes.filter(w => !/^(dayRevs|actlog:|activityLog)/.test(w.key)).length);

  // 1) หน้าออเดอร์: แถวสาขามีแค่ ✎ + 🏷️ — ✕ โผล่หลังกด ✎ ของแถวนั้นเท่านั้น
  await page.evaluate(async () => { await switchTab('order'); refreshOrderTab(); });
  await page.waitForSelector('#orderList [data-edit="01"]', { timeout: 8000 });
  const vis = sel => page.evaluate(s => { const e = document.querySelector(s); return !!(e && e.offsetParent); }, sel);
  check('แถวสาขา: เริ่มต้นไม่เห็น ✕ (เห็น ✎ + 🏷️)', !(await vis('#orderList [data-del="01"]')) && await vis('#orderList [data-edit="01"]') && await vis('#orderList [data-printticket="01"]'));
  await page.click('#orderList [data-edit="01"]');
  await page.waitForTimeout(200);
  check('กด ✎ แถว 01 → ✕ ของ 01 โผล่ แต่ 02 ยังซ่อน', await vis('#orderList [data-del="01"]') && !(await vis('#orderList [data-del="02"]')));
  check('กด ✎ ไม่เขียนข้อมูล', (await writes()) === 0, await writes());

  // 2) การ์ดข้อความอยู่ก่อนคาดการณ์ + ป้ายลัดสั้น "🔮 คาดการณ์"
  const order = await page.evaluate(() => { const m = document.getElementById('msgCardToggle').closest('.card'), f = document.getElementById('forecastCard');
    return { msgFirst: !!(m.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING), lbl: gsecLabelFor_('order', f) }; });
  check('💬 ข้อความ อยู่ก่อน 🔮 คาดการณ์', order.msgFirst, order);
  check('ป้ายลัดคาดการณ์สั้น "🔮 คาดการณ์"', order.lbl === '🔮 คาดการณ์', order.lbl);

  // 3) หัวข้อการ์ดเป็นแผ่นลอย (มีพื้น+เงา) ทุกธีม
  for (const th of ['', 'sea', 'neon', 'mermaid']) {
    const h = await page.evaluate(t => { if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
      const e = document.querySelector('#panel-order .card > h3'); const cs = getComputedStyle(e);
      return { shadow: cs.boxShadow !== 'none', radius: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundImage !== 'none' }; }, th);
    check(`หัวข้อการ์ดเป็นแผ่นลอย (${th || 'macaron'})`, h.shadow && h.radius >= 10 && h.bg, h);
  }
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

  // 4) หน้าซื้อ: ตารางบรรทัดเดียว + ปุ่ม ✎/✕ ซ่อนจนกด "✏️ แก้ไข"
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForSelector('#purchaseList [data-ptedit]', { timeout: 8000 });
  const tbl = () => page.evaluate(() => { const rows = [...document.querySelectorAll('#purchaseList table.purch-table tr')].slice(1);
    return { acts: [...document.querySelectorAll('#purchaseList [data-purchedit],#purchaseList [data-purchdel]')].some(b => b.offsetParent),
      oneLine: rows.every(r => r.getBoundingClientRect().height < 46), heights: rows.map(r => Math.round(r.getBoundingClientRect().height)),
      seller: rows[0].cells[0].textContent }; });
  const t0 = await tbl();
  check('ตารางซื้อ: เริ่มต้นไม่เห็นปุ่ม ✎/✕', !t0.acts, t0);
  check('ตารางซื้อ: บรรทัดเดียวต่อรายการ + ผู้ขายอยู่บรรทัดเดียวกับชื่อ', t0.oneLine && /มนต์|ม๊ะก๊าด/.test(t0.seller), t0);
  await page.click('#purchaseList [data-ptedit]');
  const t1 = await tbl();
  check('กด "✏️ แก้ไข" → เห็นปุ่ม ✎/✕', t1.acts, t1);
  await page.click('#purchaseList [data-ptedit]');
  check('กดอีกครั้ง ("✓ เสร็จ") → ซ่อนกลับ', !(await tbl()).acts);

  // 5) ปุ่ม 📋 เติมยอด: ใส่ตัวเลขเลย ไม่ focus ช่อง (ไม่เด้งคีย์บอร์ด)
  await page.evaluate(() => { const b = document.querySelector('#purchSecBuy h3.collapsible'); const body = document.querySelector('#purchSecBuy > .card-body');
    if (b && body && body.classList.contains('collapsed')) b.click(); document.getElementById('purchProduct').value = 'p1'; document.getElementById('purchProduct').dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.click('#purchFillOrderBtn');
  const fill = await page.evaluate(() => ({ v: document.getElementById('purchQty').value, focused: document.activeElement && document.activeElement.id }));
  check('📋 เติมยอดออเดอร์ 5 โดยไม่ focus ช่องจำนวน', fill.v === '5' && fill.focused !== 'purchQty', fill);

  // 6) 💡 ล็อตคืออะไร? อยู่ในหัวข้อการ์ดเพิ่มล็อต — กดแล้วกางการ์ด + เปิดอินโฟกราฟิก
  const li0 = await page.evaluate(() => ({ inH3: !!document.querySelector('#purchSecLot > h3 [data-lotinfo]'), open: document.getElementById('lotInfoBox').open }));
  check('💡 ล็อตคืออะไร? อยู่ข้างหัวข้อ (เริ่มปิด)', li0.inH3 && !li0.open, li0);
  await page.click('#purchSecLot [data-lotinfo]');
  const li1 = await page.evaluate(() => ({ open: document.getElementById('lotInfoBox').open, shown: !!document.querySelector('#lotInfoBox .lot-steps').offsetParent,
    collapsed: document.querySelector('#purchSecLot > .card-body').classList.contains('collapsed') }));
  check('กด 💡 → กางการ์ด + เห็นอินโฟกราฟิก', li1.open && li1.shown && !li1.collapsed, li1);

  // 7) แจ้งเตือนหน้าซื้อเป็นกล่องสีเข้ม ตัวขาว (ไม่จม)
  await page.evaluate(() => { const w = document.getElementById('purchaseFormGapWarning'); w.innerHTML = '<div class="alert-hot"><span class="ah-ic">⚠️</span><span>ทดสอบ</span></div>'; });
  const al = await page.evaluate(() => { const cs = getComputedStyle(document.querySelector('#purchaseFormGapWarning .alert-hot')); return { c: cs.color, bg: cs.backgroundImage }; });
  check('กล่องแจ้งเตือน: ตัวขาวบนพื้นไล่สีแดง', al.c === 'rgb(255, 255, 255)' && /gradient/.test(al.bg), al);

  // 8) ทั้งหมดนี้ไม่เขียนข้อมูล + ไม่ล้นจอ
  check('ทั้งรอบ (กดโชว์/ซ่อน/เติมยอด) ไม่เขียนข้อมูลเลย', (await writes()) === 0, await writes());
  check('หน้าซื้อไม่ล้นจอแนวนอน (360px)', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

  // 9) ฟอร์มจดสต๊อก: ตั้งแต่/ถึงวันที่ อยู่คู่กันบรรทัดเดียว
  await page.evaluate(async () => { await switchTab('stockform'); });
  await page.waitForSelector('#sfFromNew, #sfFrom', { timeout: 8000 });
  const sd = await page.evaluate(() => { const a = document.querySelector('#sfFromNew, #sfFrom'), b = document.querySelector('#sfToNew, #sfTo');
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return { sameRow: Math.abs(ra.top - rb.top) < 2, aw: Math.round(ra.width), over: document.documentElement.scrollWidth > innerWidth + 1 }; });
  check('จดสต๊อก: 2 ช่องวันที่คู่กัน ไม่ล้นจอ', sd.sameRow && sd.aw >= 140 && !sd.over, sd);

  await finish(browser);
})();
