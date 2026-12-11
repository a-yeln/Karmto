const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// 11/12 บั๊ก: fitOneLine_ ย่อทุกป้ายจนเล็กสุดแม้ข้อความสั้นพอดี — ต้องย่อเฉพาะที่ล้นจริง
// + หัวป้าย PeriPage: ชื่อสั้นตัวเต็ม ชื่อยาวย่อเฉพาะสาขานั้น บรรทัดเดียวไม่ล้น
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: { 'day:2026-12-07': mkDay({}) }, date: '2026-12-07', viewport: { width: 420, height: 900 } });
  const r = await page.evaluate(async () => {
    const d = document.createElement('div'); d.style.cssText = 'width:300px;font-size:20px';
    d.innerHTML = '<div class="a">สั้น</div><div class="b">ข้อความยาวมากๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆๆ</div>';
    document.body.appendChild(d);
    fitOneLine_(d, '.a, .b', 8);
    const a = parseFloat(getComputedStyle(d.querySelector('.a')).fontSize), b = parseFloat(getComputedStyle(d.querySelector('.b')).fontSize);
    d.remove();
    settings.branches.push({ code: '91', area: 'ร่มเกล้า' }, { code: '92', area: 'ลำลูกกาคลอง4ซอยยาวมากเลย' });
    const out = {};
    for (const c of ['91', '92']) {
      const w = await renderOffscreenOrderTicket(c, { p1: 1 }, '2026-12-07', 380);
      const nm = w.querySelector('.orderticket-name');
      out[c] = { fs: parseFloat(getComputedStyle(nm).fontSize), fits: nm.scrollWidth <= nm.clientWidth + 1 };
      w.remove();
    }
    return { a, b, out };
  });
  check('Short text keeps its size (not shrunk)', r.a === 20, r);
  check('Long text shrinks', r.b < 20, r);
  check('Short branch name keeps full size on ticket', r.out['91'].fs >= 26, r.out);
  check('Long branch name shrinks only itself and fits one line', r.out['92'].fs < r.out['91'].fs && r.out['92'].fits, r.out);
  await finish(browser);
})();
