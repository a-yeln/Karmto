// เม้น AY 8/12: จอแท็บเล็ต (481–767px) คำ "เพิ่มรายจ่าย" ล้นออกนอกปุ่ม + ไปโผล่ข้าง 🦐 — ต้องเหลือวงกลม + ในปุ่มเดียว ไม่ล้น
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-08';
  for (const th of ['', 'neon', 'mermaid']) for (const W of [360, 600, 700, 767]) {
    const p = await openApp(browser, { date: T, store: { ['day:' + T]: mkDay({}) }, viewport: { width: W, height: 700 } });
    if (th) await p.evaluate(t => { document.documentElement.setAttribute('data-theme', t); document.documentElement.setAttribute('data-tmode', 'full'); }, th);
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const bt = document.getElementById('dwhAddExpenseBtn'), r = bt.getBoundingClientRect(), pl = bt.querySelector('.dwh-plus').getBoundingClientRect();
      return { w: Math.round(r.width), fit: bt.scrollWidth <= bt.clientWidth + 1, plusIn: pl.width > 8 && pl.left >= r.left - 1 && pl.right <= r.right + 1, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
    check(`ปุ่ม +เพิ่มรายจ่าย เป็นวงกลม + อยู่ในปุ่ม ไม่มีคำล้น (${th || 'macaron'} ${W}px)`, r.w <= 42 && r.fit && r.plusIn && !r.over, r);
    await p.close();
  }
  await finish(browser);
})();
