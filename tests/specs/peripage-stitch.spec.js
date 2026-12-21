const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// 12/12 AY: "PeriPage ทำให้บิลต่อกันเป็นใบเดียวได้มั้ย … แยกแค่ 2 ใบ" — ปุ่มบันทึกทุกภาพ PeriPage ได้ 2 รูป:
// ใบรวม ORDER 1 รูป + ป้ายทุกสาขาต่อกันเป็นรูปยาวรูปเดียว (เส้นประคั่น) — ไม่แตะข้อมูล
const TODAY = '2026-12-12';
const orders = {};
['01','02','03','05','07','08','09','10','11','12','13','13S','15'].forEach((c, i) => { orders[c] = { p1: 1 + i, p3: 2, p7: 5 }; });

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: { ['day:' + TODAY]: mkDay({ orders }) }, date: TODAY });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const r = await page.evaluate(async () => {
    window.__calls = 0;
    window.html2canvas = async () => { window.__calls++; const c = document.createElement('canvas'); c.width = 1140; c.height = 1400; return c; };
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => { window.__files = files; };
    const w0 = window.__writes.length;
    await saveAllOrderTicketsAsImages();
    const fs = [];
    for (const f of window.__files) { const bm = await createImageBitmap(f); fs.push({ name: f.name, w: bm.width, h: bm.height }); }
    return { fs, calls: window.__calls, writes: window.__writes.slice(w0).map(x => x.key + ' ' + JSON.stringify(x.path || '')) };
  });
  // 21/12 AY: "10 ต่อ 1" — 13 สาขา = รูปป้าย 10 + 3 (+ใบรวม = 3 รูป)
  check('ได้ 3 รูป (ใบรวม + ป้ายสาขารูปละ 10)', r.fs.length === 3, r.fs);
  check('รูปแรก = ใบรวม ORDER', /^order-00-total-2026-12-12\.png$/.test(r.fs[0].name), r.fs[0]);
  check('รูปที่ 2 = ป้ายสาขาใบ 1-10', /^order-01-branches-1-10-2026-12-12\.png$/.test(r.fs[1].name), r.fs[1]);
  check('รูปที่ 3 = ป้ายสาขาใบ 11-13', /^order-02-branches-11-13-2026-12-12\.png$/.test(r.fs[2].name), r.fs[2]);
  check('รูปที่ 3 สั้นกว่ารูปที่ 2 (3 ใบ vs 10 ใบ)', r.fs[2].h < r.fs[1].h / 2, r.fs);
  check('วาดป้ายครบ 13 สาขา + ใบรวม 1', r.calls === 14, r.calls);
  check('รูปป้าย 10 ใบต่อแนวตั้ง และไม่เกินเพดาน iPhone 16.7 ล้านพิกเซล', r.fs[1].h > r.fs[1].w * 8 && r.fs[1].w * r.fs[1].h <= 16777216, r.fs[1]);

  // ไม่กี่สาขา = ไม่ย่อ, สูงรวม = ป้าย + ช่องว่าง
  const s = await page.evaluate(() => {
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').fillStyle = '#000'; c.getContext('2d').fillRect(0, 0, w, h); return c; };
    const out = stitchTickets_([mk(1000, 1200), mk(1000, 1300)]);
    const px = out.getContext('2d').getImageData(10, 1200 + 5, 1, 1).data;
    return { w: out.width, h: out.height, gapWhite: px[0] === 255 && px[1] === 255 && px[2] === 255 };
  });
  check('2 ใบไม่ย่อ: กว้าง 1000 สูง 1200+1300+ช่องว่าง 40', s.w === 1000 && s.h === 2540, s);
  check('ช่องระหว่างป้ายเป็นพื้นขาว (ไม่โปร่งใส ไม่เป็นมุมดำตอนพิมพ์)', s.gapWhite, s);
  check('ไม่แตะออเดอร์/เงิน (เขียนแค่บันทึกกิจกรรม/ติ๊กขั้นงาน) + ไม่มี error', r.writes.every(w => /^actlog:|^dayRevs|\["workflow","peripageAt"\]/.test(w)) && errors.length === 0, { w: r.writes, errors });
  await finish(browser);
})();
