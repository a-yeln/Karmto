const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ 26 (31/12/2026) เม้น AY: แถบหัวข้อลัด "ลดช่องว่างบรรทัด" • ช่องหอยนางรมในเหลือรับเข้า "ทำไมร่วง" (ชื่อยาวโดนย่อตัวเล็ก)
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-16';
  const store = { rawLots: [], ['day:' + T]: mkDay({ orders: { '01': { p1: 5 } } }) };
  const page = await openApp(browser, { store, date: T, viewport: { width: 1068, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('dashboard'); });
  await page.waitForTimeout(1200);
  const d = await page.evaluate(() => {
    const n = document.querySelector('#panel-dashboard > .psec-bar[data-gsec]'); const cs = n && getComputedStyle(n);
    return { h: n && n.getBoundingClientRect().height, pt: cs && parseFloat(cs.paddingTop), mb: cs && parseFloat(cs.marginBottom) };
  });
  check('แถบหัวข้อลัดชิดขึ้น (pad บน ≤4 กันป้ายแดง, ระยะล่าง ≤2, สูง ≤34)', d.pt <= 4 && d.mb <= 2 && d.h <= 34, d);
  await page.evaluate(async () => { await switchTab('leftover'); });
  await page.waitForTimeout(1200);
  const l = await page.evaluate(() => [...document.querySelectorAll('#leftoverInView .ltile-name')].map(e => ({ t: e.textContent, fs: parseFloat(getComputedStyle(e).fontSize) })));
  const fs = l.map(x => x.fs);
  check('ชื่อในช่องเหลือรับเข้าตัวเท่ากันทุกช่อง (ไม่มีช่องโดนย่อ)', l.length === 7 && Math.max(...fs) - Math.min(...fs) < 0.6, l);
  check('ชื่อสั้น หอยนางรม/หอยเชอรี่', l.some(x => x.t === 'หอยนางรม') && l.some(x => x.t === 'หอยเชอรี่'), l.map(x => x.t));
  const w = await page.evaluate(() => (window.__writes || []).filter(x => !/^actlog:/.test(x.key)).length);
  check('ไม่มีการเขียนข้อมูล', w === 0, w);
  await finish(browser);
})();
