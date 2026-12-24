const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ 18 (21/12/2026) AY "อ่านแก้เมิร์จ" — หน้าถามรอบ 17 ยังไม่เลือก ใช้ตัวที่แนะนำ:
// 1E หัวการ์ดกำไรรายวันทะเลเคลื่อนไหว (ปลา+ฟอง+คลื่น) • 3A ✓ ขั้นที่เสร็จ = ลูกแก้วฟ้า 3D • ลูกศรเลื่อนวัน (ทำเอง/ซื้อ) เป็นแถบฟ้าตั้งแต่รอบ 25
// + เม้นหน้าถามรอบ 13 ตาราง: ตารางต้นทุนซื้อใช้อิโมจิแทนชื่อสินค้า บรรทัดเดียว
// หน้าตาอย่างเดียว — ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-16';
  const store = { rawLots: [] };
  for (let i = 0; i < 10; i++) {
    const iso = new Date(Date.UTC(2026, 11, 16) - i * 86400000).toISOString().slice(0, 10);
    store['day:' + iso] = mkDay({
      orders: { '01': { p1: 5, p2: 3 }, '02': { p1: 3, p3: 2 } },
      purchases: [{ id: 'a' + i, productId: 'p1', seller: 'มนต์', qty: 8, price: 100, sellableQty: 8, paid: true },
                  { id: 'b' + i, productId: 'p5', seller: 'มนต์', qty: 4, price: 148, sellableQty: 4, paid: false }],
    });
  }
  const page = await openApp(browser, { store, date: T, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('dashboard'); });
  await page.waitForTimeout(2500);

  const r = await page.evaluate(() => {
    const h = document.querySelector('.pd-card > h3');
    const done = document.querySelector('#wfJourney .wf-step.done .wf-dot');
    return { hbg: getComputedStyle(h).backgroundImage, fish: !!h.querySelector('.pd-sea .pd-fish'), bubs: h.querySelectorAll('.pd-sea .pd-bub').length,
      wave: getComputedStyle(document.getElementById('pdInfo'), '::after').backgroundImage,
      title: h.querySelector('.h3-t').textContent, doneBg: done ? getComputedStyle(done).backgroundImage : 'none' };
  });
  check('1E หัวการ์ดพื้นฟ้าเข้ม (2B78C2 ตั้งแต่ #227 เพิ่มคอนทราสต์) + ปลา + ฟอง 3', /43, 120, 194/.test(r.hbg) && r.fish && r.bubs === 3, r);
  check('1E คลื่นที่ขอบล่างแถวกำไรสุทธิ', /svg/.test(r.wave), r.wave.slice(0, 40));
  check('หัวข้อยังเป็น 📊 กำไรรายวัน', r.title === '📊 กำไรรายวัน', r.title);
  check('3A ✓ ขั้นที่เสร็จเป็นลูกแก้วฟ้า (radial)', /radial-gradient/.test(r.doneBg), r.doneBg);

  await page.evaluate(() => { const c = document.getElementById('cmpCard'); if (c) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(800);
  const a = await page.evaluate(() => { const b = document.querySelector('.cmp-toprow .cn-arr'); return b ? { c: getComputedStyle(b.closest('.cmp-nav')).backgroundColor, h: b.offsetHeight } : null; });
  check('ลูกศรเลื่อนวันอยู่ในแถบฟ้า สูงเท่ากล่องวันที่ (เม้น AY รอบ 25 เปลี่ยนจากเหลือง)', !!a && a.c === 'rgb(220, 235, 255)' && a.h <= 26, a);

  await page.evaluate(async () => { await switchTab('purchase'); });
  await page.waitForTimeout(1500);
  const t = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#purchaseList table.purch-table tr')].slice(1);
    return rows.map(tr => { const td = tr.querySelector('td'); const em = td.querySelector('.pt-em');
      return { em: em && em.textContent, lbl: em && em.getAttribute('aria-label'), txt: td.textContent, h: Math.round(tr.getBoundingClientRect().height) }; });
  });
  check('ตารางต้นทุนซื้อ: อิโมจิแทนชื่อ (ชื่อเต็มอยู่ใน aria-label)', t.length === 2 && t.every(x => x.em && x.lbl && !x.txt.includes(x.lbl)), t);
  check('ตารางต้นทุนซื้อ: แต่ละแถวบรรทัดเดียว (สูง ≤ 48px)', t.every(x => x.h <= 48), t.map(x => x.h));

  const w = await page.evaluate(() => window.__writes.filter(x => !/^actlog:/.test(x.key)).map(x => x.op + ':' + x.key));
  check('ไม่เขียนข้อมูล', w.length === 0, w);
  await finish(browser);
})();
