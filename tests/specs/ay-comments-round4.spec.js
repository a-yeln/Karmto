// เม้น AY รอบ 4 (07/12/2026): แท็บ 🧮/📦 ข้าง "🧭 วันนี้", การ์ดของเหลือ (ดูอย่างเดียว), ปิดยอดค้างรับได้, สลับหน้าเริ่มบนสุด,
// ป้าย PeriPage (2 บรรทัดเท่ากัน/ไม่ตัดบรรทัด/รหัสกึ่งกลาง/พื้นขาวตอนพิมพ์), ตารางต้นทุนซื้อ, หัวจอเท่ากัน, ไม่ตัดบรรทัดทั้งแอป — ห้ามเขียนข้อมูล
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({ orders: { '01': { p1: 5 }, '05': { p1: 2 }, '11': { p2: 3 }, '13S': { p1: 1 } }, leftoverOut: { p1: 2 },
      purchases: [{ id: 'pu1', productId: 'p1', seller: 'มนต์', qty: 10, price: 150, extra: 0, sellableQty: 10, note: '', paid: false }] }),
    rawLots: [{ id: 'L1', productId: 'p4', buyDate: '2026-12-01', qtyTotal: 20, price: 100, draws: [] }],
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; localStorage.removeItem('karmto_cmd_recv_hide'); });
  const over = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

  // แดชบอร์ด: แท็บเครื่องมืออยู่ถัดจาก "🧭 วันนี้"
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForSelector('#panel-dashboard .psec-bar [data-dtool="left"]', { timeout: 8000 });
  const bar = await page.evaluate(() => [...document.querySelectorAll('#panel-dashboard .psec-bar button')].slice(0, 3).map(b => b.getAttribute('data-dtool') || b.textContent.trim()));
  check('แดชบอร์ด: แถบหัวข้อ = 🧭 วันนี้ → 🧮 ทำเอง/ซื้อ → 📦 ของเหลือ', bar[0] === 'today' && bar[1] === 'cmp' && bar[2] === 'left', bar);
  check('แดชบอร์ด: ไม่มีปุ่มลอย 🧮 แล้ว', await page.evaluate(() => !document.getElementById('cmpFab')));
  await page.click('[data-dtool="left"]');
  await page.waitForSelector('#dashLeftCard .dl-cols', { timeout: 8000 });
  const dl = await page.evaluate(() => ({ open: document.getElementById('dashLeftCard').classList.contains('open'), cmpOpen: document.getElementById('cmpCard').classList.contains('open'),
    raw: document.querySelector('#dashLeftCard .dl-col.raw').textContent.replace(/\s+/g, ' '), cooked: document.querySelector('#dashLeftCard .dl-col.cooked').textContent.replace(/\s+/g, ' '),
    x: document.querySelectorAll('[data-dtool="left"] .dtool-x').length }));
  check('ของเหลือ: เหลือดิบ = ล็อตปูจืด 20 กก. / เหลือ = กุ้งแช่ 2', dl.open && !dl.cmpOpen && /ปูจืด.*ระบบ\s*20/.test(dl.raw) && /กุ้งแช่.*ระบบ\s*2/.test(dl.cooked), dl);
  check('ของเหลือ: ไม่มีกากบาท (รอบ 13 — แตะชิปซ้ำ = ปิด)', dl.x === 0, dl.x);
  await page.click('[data-dtool="cmp"]');
  await page.waitForTimeout(400);
  const sw = await page.evaluate(() => [document.getElementById('cmpCard').classList.contains('open'), document.getElementById('dashLeftCard').classList.contains('open')]);
  check('สลับแท็บ: เปิดได้ทีละใบ', sw[0] && !sw[1], sw);
  await page.click('[data-dtool="cmp"]');
  await page.waitForTimeout(300);
  check('แตะแท็บที่เปิดอยู่ = ปิด', await page.evaluate(() => !document.getElementById('cmpCard').classList.contains('open')));

  // ยอดค้างรับกดปิด/เปิดได้ (จำในเครื่อง ไม่เขียนข้อมูลร้าน)
  await page.evaluate(() => { if (!document.getElementById('cmdCenter').classList.contains('open')) dashToolOpen_('today'); });
  await page.waitForSelector('#cmdCenter [data-recvtoggle]', { timeout: 8000 });
  await page.click('#cmdCenter [data-recvtoggle]');
  await page.waitForFunction(() => { const b = document.querySelector('#cmdCenter [data-recvtoggle]'); return b && b.classList.contains('off'); }, null, { timeout: 8000 });
  const rv = await page.evaluate(() => ({ ls: localStorage.getItem('karmto_cmd_recv_hide'), aging: !!document.querySelector('#cmdCenter .age-wrap') }));
  check('ค้างรับ: กดปิดแล้วแถบอายุหาย + จำในเครื่อง', rv.ls === '1' && !rv.aging, rv);
  await page.click('#cmdCenter [data-recvtoggle]');
  await page.waitForFunction(() => { const b = document.querySelector('#cmdCenter [data-recvtoggle]'); return b && !b.classList.contains('off'); }, null, { timeout: 8000 });

  // หัวจอ: ทุกช่องสูงเท่ากัน + ชื่อหน้าไม่ตัดคำ (จอ 360)
  await page.setViewportSize({ width: 360, height: 900 });
  await page.evaluate(async () => { await switchTab('stockform'); });
  await page.waitForTimeout(500);
  const hd = await page.evaluate(() => { const h = id => Math.round(document.getElementById(id).getBoundingClientRect().height); const t = document.getElementById('dwhTitle');
    return { hs: [h('dashMenuBtn'), h('dwhAddExpenseBtn'), h('dwhTodayBtn'), Math.round(document.querySelector('.dwh-datenav').getBoundingClientRect().height)], cut: t.scrollWidth > t.clientWidth + 1, lines: Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight || 20)) }; });
  check('หัวจอ: ช่องสูงเท่ากันหมด', new Set(hd.hs).size === 1, hd);
  check('หัวจอ: ชื่อหน้า "Stock Form" ไม่ถูกตัด/ไม่ขึ้นบรรทัดใหม่', !hd.cut && hd.lines <= 1, hd);
  await page.setViewportSize({ width: 390, height: 900 });

  // สลับหน้าใหม่เริ่มบนสุด
  await page.evaluate(async () => { await switchTab('dashboard'); window.scrollTo(0, 1200); });
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForTimeout(400);
  check('สลับหน้าใหม่เริ่มที่บนสุด', await page.evaluate(() => scrollY) === 0);

  // ซื้อ: ตารางจริง หัวตารางโชว์ คอลัมน์สินค้าตรึงซ้าย
  const tb = await page.evaluate(() => { const th = document.querySelector('#purchaseList table.purch-table th'); const td = document.querySelector('#purchaseList table.purch-table tr:nth-child(2) td'); return { th: th && getComputedStyle(th).display, sticky: td && getComputedStyle(td).position }; });
  check('ซื้อ: ตารางจริง มีหัวตาราง + คอลัมน์สินค้าตรึงซ้าย', tb.th === 'table-cell' && tb.sticky === 'sticky', tb);
  check('ซื้อ: หน้าไม่ล้นจอ', !(await over()));

  // ออเดอร์: ป้าย PeriPage
  await page.evaluate(async () => { await switchTab('order'); refreshOrderTab(); });
  await page.waitForTimeout(600);
  const tk = async code => { await page.evaluate(c => document.querySelector(`[data-printticket="${c}"]`).click(), code); await page.waitForTimeout(300);
    return page.evaluate(() => { const box = document.querySelector('.oticket-prev'); const nh = box.querySelector('.orderticket-numhead'); const code = nh.querySelector('.orderticket-code');
      const nr = nh.getBoundingClientRect(), cr = code.getBoundingClientRect(); const fits = [...nh.querySelectorAll('.ot-fit')].map(e => ({ t: e.textContent, ok: e.scrollWidth <= e.clientWidth + 1 }));
      return { lines: fits.map(f => f.t), ok: fits.every(f => f.ok), center: Math.abs((cr.left + cr.right) / 2 - (nr.left + nr.right) / 2) }; }); };
  const t11 = await tk('11'); const t13 = await tk('13S');
  check('ป้าย: สาขาปกติ 2 บรรทัด สาขา/ชื่อ ไม่ล้น', t11.lines.join('|') === 'สาขา|ลำลูกกาคลอง4' && t11.ok, t11);
  check('ป้าย: 13S เป็น 2 บรรทัดแบบเดียวกัน (สาขา 13 / (แยกส่ง))', t13.lines.join('|') === 'สาขา 13|(แยกส่ง)' && t13.ok, t13);
  check('ป้าย: รหัสสาขาอยู่กึ่งกลางหัวป้าย', t11.center < 3, t11.center);
  check('ป้าย: รูปที่ส่งไปพิมพ์ใช้พื้นขาวทึบ (ไม่โปร่งใส = ไม่เป็นมุมดำ)', await page.evaluate(() => PRINT_BG_ === '#ffffff'));
  const ex = await page.evaluate(() => { const n = [...document.querySelectorAll('#orderList .orow .name')].find(x => x.querySelector('.ex-tag')); const r = n.getBoundingClientRect(); return n ? Math.round(r.height) : 99; });
  check('ออเดอร์: แถวสาขาแยกส่งบรรทัดเดียว', ex <= 26, ex);

  // ทั้งแอป: ป้ายสั้นไม่ตัดบรรทัด (จอ 360)
  await page.setViewportSize({ width: 360, height: 900 });
  const wraps = [];
  for (const tab of ['dashboard', 'order', 'purchase', 'leftover', 'billing', 'fee', 'settings']) {
    await page.evaluate(async x => { await switchTab(x); }, tab);
    await page.waitForTimeout(2100);
    wraps.push(...await page.evaluate(() => { const out = []; const w = document.createTreeWalker(document.querySelector('.panel.active'), NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.length < 2 || t.length > 30) continue; const el = n.parentElement; if (!el.offsetParent || el.closest('[hidden],.hint,p,textarea,option,.lot-truck,.dl-foot')) continue;
        // ข้อความยาวที่ถูกแบ่งเพราะไอคอนการ์ตูนสินค้า (.ki) ไม่ใช่ป้ายสั้น — ข้าม (รอบไอคอน 22/12)
        const pv = n.previousSibling; if (pv && pv.classList && pv.classList.contains('ki') && (el.textContent || '').trim().length > 30) continue;
        const rg = document.createRange(); rg.selectNodeContents(n); const tops = new Set([...rg.getClientRects()].filter(x => x.width > 1).map(x => Math.round(x.top / 3))); if (tops.size > 1) out.push(t); }
      return out; }));
  }
  check('ทั้งแอป (จอ 360): ป้าย/หัวข้อสั้นไม่ตัดบรรทัด', wraps.length === 0, wraps.slice(0, 10));
  check('ทั้งแอป: หน้าไม่ล้นจอ', !(await over()));

  const w = await page.evaluate(() => window.__writes.filter(x => !/^actlog:/.test(x.key)).map(x => x.op + ':' + x.key));
  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้าน', w.length === 0, w);
  await finish(browser);
})();
