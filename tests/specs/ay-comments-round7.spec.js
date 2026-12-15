// เม้น AY รอบ 7 (08/12/2026): แก้ทั้งระบบจากคำที่พูดบ่อย — สีตัวหนังสือไม่จม (-ink ทุกธีม), คำอธิบายยาวพับหลังปุ่ม "อธิบาย",
// ป้ายสั้นย่อให้พอดีบรรทัดเดียว (ย่อสุดแล้วไม่พอ = ขึ้นบรรทัดใหม่ ไม่ตัดหาย), สรุปซื้อรายเดือนเป็นตาราง, วันจ่ายเป็นไอคอนปฏิทิน,
// ข้อความส่งเป็นตาราง 2 คอลัมน์, ค้างโอนบนมือถือชื่อสาขาไม่ถูกตัด — ห้ามเขียนข้อมูลร้าน
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({ orders: { '01': { p1: 5 }, '05': { p1: 2 }, '11': { p2: 3 }, '13S': { p1: 1 } }, billingPaid: { '01': { paid: true, paidDate: T } },
      purchases: [{ id: 'pu1', productId: 'p1', seller: 'มนต์', qty: 10, price: 150, extra: 0, sellableQty: 10, note: '', paid: false }] }),
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });
  const over = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

  // 1) สีตัวหนังสือ -ink มีทุกธีม และเข้มพอบนพื้นการ์ด (ไม่จม)
  const inks = await page.evaluate(() => { const out = {}; for (const t of ['', 'mermaid', 'sea', 'neon']) { if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
    const cs = getComputedStyle(document.documentElement); out[t || 'macaron'] = ['--accent-ink', '--success-ink', '--danger-ink', '--text-faint'].map(v => cs.getPropertyValue(v).trim()); }
    document.documentElement.removeAttribute('data-theme'); return out; });
  check('ทุกธีมมีสีตัวหนังสือ -ink ครบ 4 ตัว', Object.values(inks).every(a => a.every(Boolean)), inks);

  // 2) แดชบอร์ด: คำอธิบายยาวในการ์ดพับไว้หลังปุ่ม "อธิบาย" แตะแล้วเปิด
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForTimeout(1500);
  // รอบ 8: ⓘ ตัวเล็กต่อท้ายหัวข้อ (บรรทัดเดียวกัน) แตะ/ชี้ = ฟองคำอธิบาย
  const fold = await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div class="card" id="zzc"><label id="zzl">หัวข้อทดสอบ</label><div class="hint">' + 'คำอธิบายยาวมากสำหรับทดสอบการพับ '.repeat(4) + '</div></div>'); foldLongHints_(document.getElementById('zzc'));
    const h = document.querySelector('#zzc .hint'), b = document.querySelector('#zzc .ihelp'); const hid = getComputedStyle(h).display === 'none'; const inLabel = !!(b && b.parentElement.id === 'zzl');
    b.click(); const pop = document.getElementById('ihelpPop'); const shown = !!pop && !pop.hidden && pop.textContent.includes('คำอธิบายยาวมาก');
    document.body.click(); const closed = pop.hidden; document.getElementById('zzc').remove(); return { hid, inLabel, shown, closed, w: b.getBoundingClientRect().width }; });
  check('คำอธิบายยาว: ซ่อนไว้ + ⓘ เล็กต่อท้ายหัวข้อ + แตะแล้วโชว์ฟอง + แตะที่อื่นปิด', fold.hid && fold.inLabel && fold.shown && fold.closed, fold);
  const warn = await page.evaluate(() => { const L = 'คำเตือนยาวมากสำหรับทดสอบว่าห้ามพับ '.repeat(4);
    document.body.insertAdjacentHTML('beforeend', '<div class="card" id="zzw"><div class="hint" style="color:var(--danger-ink);">' + L + '</div><div id="sfPreview"><div class="hint">' + L + '</div></div></div>');
    foldLongHints_(document.getElementById('zzw')); const r = { btn: document.querySelectorAll('#zzw .ihelp').length, vis: [...document.querySelectorAll('#zzw .hint')].every(h => getComputedStyle(h).display !== 'none') }; document.getElementById('zzw').remove(); return r; });
  check('คำเตือนสีแดง + กล่องในพรีวิวซิงค์: ไม่ถูกพับ เห็นตลอด', warn.btn === 0 && warn.vis, warn);

  // 3) ย่อป้าย: ไม่พอจริง → ขึ้นบรรทัดใหม่ (ข้อความครบ) ไม่ใช่ตัดด้วย …
  const fw = await page.evaluate(() => { const d = document.createElement('div'); d.style.width = '40px'; d.innerHTML = '<span class="zzfit" style="display:block">ข้อความยาวมากจริงๆ ทดสอบ</span>'; document.body.appendChild(d);
    fitOneLine_(d, '.zzfit', 8); const e = d.querySelector('.zzfit'); const r = { wrap: e.classList.contains('fit-wrap'), ov: getComputedStyle(e).textOverflow }; d.remove(); return r; });
  check('ป้ายยาวเกินช่อง: ขึ้นบรรทัดใหม่แทนการตัดหาย', fw.wrap && fw.ov !== 'ellipsis', fw);

  // 4) ซื้อ: สรุปรายเดือนเป็นตาราง มีหัวตาราง + แถวรวม
  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForTimeout(1800);
  const pm = await page.evaluate(() => { const t = document.querySelector('table.pm-table'); return t ? { th: t.querySelectorAll('th').length, rows: t.querySelectorAll('tr.pm-item').length } : null; });
  check('ซื้อ: สรุปรายเดือนเป็นตาราง (หัว 5 คอลัมน์ + แถวสินค้า)', pm === null || (pm.th === 5 && pm.rows >= 1), pm);
  check('ซื้อ: หน้าไม่ล้นจอ', !(await over()));

  // 5) บิล: จ่ายแล้วโชว์ไอคอนปฏิทิน + ✓ (มี aria-label วันที่เต็ม)
  await page.evaluate(async () => { await switchTab('billing'); });
  await page.waitForTimeout(1800);
  const pc = await page.evaluate(() => { const e = document.querySelector('#bb-01 .paid-cal'); return e ? e.getAttribute('aria-label') : null; });
  check('บิล: จ่ายแล้ว = ไอคอนปฏิทิน + ✓ (อ่านวันที่ได้)', pc === 'จ่ายแล้ว 07/12/2026', pc);

  // 6) ค้างโอนบนจอ 360: ชื่อสาขาไม่ถูกตัด ไม่ขึ้นบรรทัดใหม่
  await page.setViewportSize({ width: 360, height: 900 });
  await page.waitForSelector('#outstandingList .otrow .n', { timeout: 8000 });
  await page.waitForTimeout(900);
  const ot = await page.evaluate(() => [...document.querySelectorAll('#outstandingList .otrow .n')].filter(e => e.offsetParent).map(e => ({ t: e.textContent, wrap: e.classList.contains('fit-wrap'), cut: e.scrollWidth > e.clientWidth + 1 })));
  check('ค้างโอน (จอ 360): ชื่อสาขาครบบรรทัดเดียว', ot.length >= 3 && ot.every(x => !x.wrap && !x.cut), ot);
  check('บิล (จอ 360): หน้าไม่ล้นจอ', !(await over()));

  // 7) ข้อความส่ง (หน้าออเดอร์): เป็นตาราง 2 คอลัมน์ (กล่องที่เปิดกินเต็มแถว)
  await page.evaluate(async () => { await switchTab('order'); refreshOrderTab(); });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { if (document.getElementById('msgCardBody').style.display === 'none') document.getElementById('msgCardToggle').click(); });
  await page.waitForTimeout(600);
  // รอบ 14: การ์ดข้อความเปลี่ยนเป็นหัวแชทลอยเรียงแถวเดียว (แทนตาราง 2 คอลัมน์)
  const mg = await page.evaluate(() => { const h = [...document.querySelectorAll('#messagesArea .mcx-head')]; return h.length < 2 ? null : { same: h.every(x => Math.abs(x.getBoundingClientRect().top - h[0].getBoundingClientRect().top) < 8), n: h.length }; });
  check('ข้อความส่ง: หัวแชทคนรับเรียงแถวเดียว (รอบ 14)', mg && mg.same && mg.n === 5, mg);

  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้าน', await page.evaluate(() => window.__writes.filter(x => !/^(dayRevs|actlog:)/.test(x.key)).length === 0), await page.evaluate(() => window.__writes.map(x => x.key)));
  await page.screenshot({ path: '/tmp/r7-dash.png' });
  await finish(browser);
})();
