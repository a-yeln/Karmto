const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// 16/12 AY "ทำหน้าตาคอมแยกกับมือถือ ช่องยาวสุดไม่มีประโยชน์" → แบบ C: จอคอม ฟอร์มกรอกซ้าย รายการขวา
// จอคอม: การ์ดฟอร์มอยู่ .dk-l / ที่เหลือ .dk-r, ช่องกรอกไม่เกิน 420px, ปุ่มไม่เกิน 440px, ตั้งค่า 2 คอลัมน์เท่ากัน
// คอลัมน์เริ่มที่ 820px (แท็บเล็ตขึ้นไป) • ย่อจอ: ไม่มี .dk-cols และการ์ดกลับลำดับเดิมทุกใบ • แค่ย้ายตำแหน่ง ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: { 'day:2026-12-16': mkDay({}) }, date: '2026-12-16', viewport: { width: 1440, height: 900 } });
  const order = tab => page.evaluate(t => [...document.querySelectorAll('#panel-' + t + ' .card')].filter(c => !c.parentElement.closest('.card')).map(c => c.id || (c.querySelector('h3,[data-card-head]') || {}).textContent || '').join('|'), tab);

  await page.evaluate(() => switchTab('purchase')); await page.waitForTimeout(400);
  const w0 = await page.evaluate(() => window.__writes.length);
  const r = await page.evaluate(() => {
    const L = document.querySelector('#panel-purchase .dk-l'), R = document.querySelector('#panel-purchase .dk-r');
    return { hasCols: !!L && !!R, buyLeft: !!(L && L.querySelector('#purchSecBuy')), expLeft: !!(L && L.querySelector('#purchSecExp')),
      tableRight: !!(R && R.querySelector('#purchSecMonth') && R.querySelector('#purchSecBill')), navOutside: !document.querySelector('#purchSecBar').closest('.dk-cols'),
      lw: L ? Math.round(L.getBoundingClientRect().width) : 0, rw: R ? Math.round(R.getBoundingClientRect().width) : 0 };
  });
  check('Desktop purchase: forms in left column, tables right, section bar stays on top', r.hasCols && r.buyLeft && r.expLeft && r.tableRight && r.navOutside, r);
  check('Desktop purchase: left column ≤ 420px, right column wider', r.lw > 300 && r.lw <= 420 && r.rw > r.lw, r);

  for (const [tab, sel] of [['personal', '.psn-form'], ['debts', '.dbt-form-card'], ['billing', '#slipMatchCard']]) {
    await page.evaluate(t => switchTab(t), tab); await page.waitForTimeout(300);
    const ok = await page.evaluate(s => !!document.querySelector('.panel.active .dk-l ' + s), sel);
    check(`Desktop ${tab}: ${sel} in left column`, ok, sel);
  }

  await page.evaluate(() => switchTab('settings')); await page.waitForTimeout(300);
  const st = await page.evaluate(() => { const w = document.querySelector('#panel-settings .dk-cols'); const L = w && w.querySelector('.dk-l'), R = w && w.querySelector('.dk-r');
    return { even: !!w && w.classList.contains('dk-even'), l: L ? L.children.length : 0, r: R ? R.children.length : 0,
      lw: L ? Math.round(L.getBoundingClientRect().width) : 0, rw: R ? Math.round(R.getBoundingClientRect().width) : 0 }; });
  check('Desktop settings: two equal columns', st.even && st.l > 0 && Math.abs(st.l - st.r) <= 1 && Math.abs(st.lw - st.rw) <= 2, st);

  // ทุกหน้า: กางทุกการ์ดแล้ว ไม่มีช่องกรอก > 421px หรือปุ่ม .btn > 441px
  const wide = [];
  for (const tab of ['dashboard', 'order', 'stockform', 'purchase', 'leftover', 'billing', 'fee', 'debts', 'personal', 'noti', 'settings']) {
    await page.evaluate(t => switchTab(t), tab); await page.waitForTimeout(250);
    wide.push(...await page.evaluate(t => {
      document.querySelectorAll('.panel.active .cf-folded').forEach(c => c.classList.remove('cf-folded'));
      document.querySelectorAll('.panel.active .card-body.collapsed').forEach(c => c.classList.remove('collapsed'));
      const out = [];
      document.querySelectorAll('.panel.active input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]), .panel.active select, .panel.active textarea').forEach(el => { const w = el.getBoundingClientRect().width; if (w > 421) out.push(t + ':' + (el.id || el.placeholder) + ':' + Math.round(w)); });
      document.querySelectorAll('.panel.active .btn').forEach(el => { const w = el.getBoundingClientRect().width; if (w > 441) out.push(t + ':' + (el.id || el.textContent.trim().slice(0, 20)) + ':' + Math.round(w)); });
      return out; }, tab));
  }
  check('Desktop all 11 pages: no field > 420px, no button > 440px', wide.length === 0, wide.slice(0, 10));

  const desk = await order('purchase');
  await page.setViewportSize({ width: 430, height: 900 }); await page.waitForTimeout(300);
  const mob = await page.evaluate(() => ({ cols: document.querySelectorAll('.dk-cols').length,
    ids: [...document.querySelectorAll('#panel-purchase > *')].map(c => c.id || c.className).join('|') }));
  check('Phone width: column wrappers removed', mob.cols === 0, mob.cols);
  // 25/12 AY "จอแท็บเล็ตการ์ดกว้างยืดเต็มจอ": แท็บเล็ต ≥820px ต้องแบ่งคอลัมน์ด้วย — ต่ำกว่านั้นคอลัมน์เดียว
  await page.setViewportSize({ width: 1100, height: 900 }); await page.waitForTimeout(300);
  const small = await page.evaluate(() => ({ cols: !!document.querySelector('#panel-purchase .dk-l #purchSecBuy'), ov: document.documentElement.scrollWidth <= innerWidth }));
  check('Tablet 1100px: two columns, no sideways scroll', small.cols && small.ov, small);
  await page.setViewportSize({ width: 780, height: 900 }); await page.waitForTimeout(300);
  check('780px: one column (no wrappers)', await page.evaluate(() => document.querySelectorAll('.dk-cols').length === 0), '');
  const back = await page.evaluate(() => { const want = ['purchHub', 'purchSecBar', 'purchSecBuy', 'purchSecList', 'purchSecBill', 'purchSecExp', 'purchSecLot', 'lotSettleCards', 'purchSecLotList', 'pendingStockValueCard', 'purchSecTools', 'purchSecLotImport', 'purchSecBillImport', 'purchSecBulkDraw', 'lotRetroCard', 'purchSecMonth'];
    const ids = [...document.querySelectorAll('#panel-purchase > [id]')].map(c => c.id); return JSON.stringify(ids) === JSON.stringify(want); });
  check('Phone width: purchase cards back in original order', back, mob.ids);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(300);
  check('Back to desktop: same columns again', (await order('purchase')) === desk && await page.evaluate(() => !!document.querySelector('#panel-purchase .dk-l #purchSecBuy')), '');
  check('Layout switch writes no data', (await page.evaluate(() => window.__writes.length)) === w0, '');
  await finish(browser);
})();
