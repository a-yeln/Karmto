const { launch, mkDay, openApp, makeChecker } = require('../helpers');
// 16/12 AY: ป้าย PeriPage 391px สั้นไป → ราว 450px (ตัวหนังสือเท่าเดิม แค่เพิ่มระยะแถว)
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: { 'day:2026-12-17': mkDay({}) }, date: '2026-12-17', viewport: { width: 420, height: 900 } });
  const h = await page.evaluate(async () => {
    const code = settings.branches.find(b => b.code !== '00').code;
    const w = await renderOffscreenOrderTicket(code, { p1: 2, p2: 1 }, '2026-12-17', 380);
    const v = w.querySelector('.orderticket').getBoundingClientRect().height; w.remove(); return v;
  });
  check('Ticket height about 450px', h >= 430 && h <= 475, h);
  await finish(browser);
})();
