const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// เม้น AY 16/12/2026 หน้าถามรอบ 16 (รอบ 17 "อ่านแก้เมิร์จ"):
// (1) แถว "กำไรสุทธิ" (#pdInfo) อยู่รวมกับหัวการ์ดกำไรรายวัน (พื้นไล่สีเดียวกัน ติดกับหัว) + ไอคอนวันที่ใหญ่เห็นชัด — แท่งกราฟไม่แตะ
// (2) กล่อง 4 ช่องใต้แท่ง: ไอคอนลอย + ไอคอนวันที่ (ดีสุด/แย่สุด) + กราฟจิ๋ว 7 แท่ง (เฉลี่ย) + จุด 30 วัน (ขาดทุน)
// (3) ป้ายวันที่ตัวเทียบทำเอง/ซื้อ = "WED 16/12/2026"
// หน้าตาอย่างเดียว — ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-11-30';
  const store = { rawLots: [] };
  for (let i = 0; i < 40; i++) {
    const iso = new Date(Date.UTC(2026, 10, 30) - i * 86400000).toISOString().slice(0, 10);
    store['day:' + iso] = mkDay({
      orders: { '01': { p1: 5 + i % 4, p2: 3 }, '02': { p1: 3, p3: 2 + i % 3 } },
      purchases: [{ id: 'a' + i, productId: 'p1', qty: 8, price: 100 + i, sellableQty: 8, paid: true }],
    });
  }
  const page = await openApp(browser, { store, date: T, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('dashboard'); });
  await page.waitForTimeout(2500);

  const r = await page.evaluate(() => {
    const h = document.querySelector('.pd-card > h3'), info = document.getElementById('pdInfo');
    const hr = h.getBoundingClientRect(), ir = info.getBoundingClientRect(), cs = getComputedStyle(info);
    const big = info.querySelector('.calicon.pdx-big');
    return { gap: Math.round(ir.top - hr.bottom), bg: cs.backgroundImage, big: big ? Math.round(big.getBoundingClientRect().width) : 0, wd: big && big.querySelector('b').textContent,
      tiles: document.querySelectorAll('#pdInsight .pdi').length, ics: document.querySelectorAll('#pdInsight .pdi-ic').length,
      dateIc: document.querySelectorAll('#pdInsight .pdi-x .calicon').length, spark: document.querySelectorAll('#pdInsight .pdi-spark rect').length,
      dots: document.querySelectorAll('#pdInsight .pdi-dots i').length, bars: document.querySelectorAll('#profitDailyChart rect, #profitDailyChart .pd-bar').length };
  });
  check('แถวกำไรสุทธิติดหัวการ์ด (ห่าง ≤2px) + พื้นไล่สีเดียวกับหัว', Math.abs(r.gap) <= 2 && /gradient/.test(r.bg), r);
  check('ไอคอนวันที่ใหญ่ ≥40px + ตัวย่อวันอังกฤษ 3 ตัว', r.big >= 40 && /^(SUN|MON|TUE|WED|THU|FRI|SAT)$/.test(r.wd), r);
  check('กล่อง 4 ช่อง: ไอคอน 4 + วันที่ 2 + กราฟจิ๋ว 7 + จุด 30', r.tiles === 4 && r.ics === 4 && r.dateIc === 2 && r.spark === 7 && r.dots === 30, r);
  check('กราฟแท่งยังอยู่', r.bars > 0, r.bars);

  const cm = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = calMiniRowHTML_('2026-12-16'); return d.textContent; });
  check('ป้ายวันที่ตัวเทียบ = WED 16/12/2026', /WED/.test(cm) && !/Wednesday/.test(cm) && /16\/12\/2026/.test(cm), cm);

  const w = await page.evaluate(() => window.__writes.filter(x => !/^actlog:/.test(x.key)).map(x => x.op + ':' + x.key));
  check('ไม่เขียนข้อมูล', w.length === 0, w);
  await finish(browser);
})();
