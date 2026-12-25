const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// 25/12 AY "ทำไมจอแท็บเล็ตเป็นการ์ดกว้างยืดเต็มจออีกแล้ว" (Xiaomi Pad 8) + "เกือบทุกหน้า"
// สาเหตุ: แบ่งคอลัมน์เฉพาะจอ ≥1200px → แท็บเล็ตได้หน้ามือถือยืด • ตอนนี้ ≥820px แบ่งคอลัมน์ทุกหน้า
// กันกลับมาเป็นอีก: ทุกหน้า ทุกขนาดแท็บเล็ต ห้ามมีการ์ดกว้างเกิน 72% ของพื้นที่เนื้อหา, ห้ามล้นจอ, ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const TABS = ['dashboard', 'order', 'purchase', 'stockform', 'leftover', 'billing', 'fee', 'debts', 'personal', 'noti', 'settings'];
  await Promise.all([[854, 1366], [1068, 1600], [1600, 1068]].map(async ([w, h]) => {
    const page = await openApp(browser, { store: { 'day:2026-12-25': mkDay({}) }, date: '2026-12-25', viewport: { width: w, height: h } });
    const w0 = await page.evaluate(() => window.__writes.length);
    const bad = [];
    for (const tab of TABS) {
      await page.evaluate(t => switchTab(t), tab); await page.waitForTimeout(300);
      bad.push(...await page.evaluate(t => {
        const out = [], main = document.querySelector('.panel.active').getBoundingClientRect().width;
        if (document.documentElement.scrollWidth > innerWidth) out.push(t + ': ล้นจอ ' + document.documentElement.scrollWidth);
        document.querySelectorAll('.panel.active .card').forEach(c => {
          if (c.parentElement.closest('.card')) return;
          const r = c.getBoundingClientRect(); if (!r.width || !r.height) return;
          const name = c.id || (c.querySelector('h3') || c).textContent.trim().slice(0, 20);
          if (r.width > Math.max(600, main * .72)) out.push(t + ': ยืด ' + name + ' ' + Math.round(r.width) + '/' + Math.round(main));
        });
        return out; }, tab));
    }
    check(`${w}x${h}: ทั้ง 11 หน้าไม่มีการ์ดยืดเต็มจอ ไม่ล้นจอ`, bad.length === 0, bad);
    check(`${w}x${h}: เปลี่ยนหน้า/จัดคอลัมน์ไม่เขียนข้อมูล`, (await page.evaluate(() => window.__writes.length)) === w0, '');
    if (w === 1068) {
      const nav = () => page.evaluate(() => Math.round(document.querySelector('.dash-wide-nav').getBoundingClientRect().width));
      const n0 = await nav(); await page.evaluate(() => toggleSidebarCollapse()); await page.waitForTimeout(400); const n1 = await nav();
      check('แท็บเล็ต: เมนูข้างเริ่มเป็นไอคอน กดแล้วกางได้', n0 <= 80 && n1 > 180, [n0, n1]);
      await page.evaluate(() => switchTab('billing')); await page.waitForTimeout(200);
      check('บิล: ตามโอนอยู่ซ้าย บิลรายสาขาอยู่ขวา', await page.evaluate(() => !!document.querySelector('#panel-billing .dk-l #outstandingList') && !!document.querySelector('#panel-billing .dk-r #billingList')), '');
    }
    await page.close();
  }));
  await finish(browser);
})();
