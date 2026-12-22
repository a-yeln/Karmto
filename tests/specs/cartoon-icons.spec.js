const { launch, openApp, makeChecker } = require('../helpers');

// ไอคอนการ์ตูน (AY เลือก 22/12): สินค้าทุกจุด + เมนู/หัวการ์ด แทนอิโมจิตอนแสดงผลเท่านั้น
// ข้อความที่คัดลอก/ส่ง LINE (<pre>) และใบจัด PeriPage ต้องยังเป็นอิโมจิ ไม่แตะข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { viewport: { width: 420, height: 900 } });
  await page.waitForTimeout(600);
  const writesBefore = await page.evaluate(() => (window.__writes || []).length);

  const nav = await page.evaluate(() => ({
    mnav: [...document.querySelectorAll('#mNav .mnav-ic')].map(e => e.querySelector('.ki') ? e.querySelector('.ki').className : e.textContent),
    tabs: [...document.querySelectorAll('.dash-wide-nav .dwn-ic')].filter(e => e.querySelector('.ki')).length,
  }));
  check('Phone bottom bar uses cartoon icons', nav.mnav.filter(c => /ki-/.test(c)).length >= 4, nav.mnav);
  check('Side menu uses cartoon icons for all 11 pages', nav.tabs >= 11, nav.tabs);

  // สินค้าในปุ่มทั่วไป (ไม่ใช่หัวข้อ) ก็เปลี่ยน แต่ไอคอนอื่นในปุ่มยังเป็นอิโมจิ (รอบ 2 เส้นส้ม)
  const r = await page.evaluate(async () => {
    const box = document.createElement('div');
    box.innerHTML = '<button id="kt1">🦐 กุ้งแช่ ✏️ แก้ไข 🛒</button><h3 id="kt2">🛒 ซื้อ 🏷️ fee</h3><pre id="kt3">🦐 3 กก.</pre><div class="orderticket"><span id="kt4">🦀 ปู</span></div><select id="kt5"><option>🦐 กุ้ง</option></select>';
    document.body.appendChild(box);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const g = id => document.getElementById(id);
    return {
      btnKi: [...g('kt1').querySelectorAll('.ki')].map(i => i.className),
      btnText: g('kt1').textContent,
      h3Ki: [...g('kt2').querySelectorAll('.ki')].map(i => i.className),
      pre: g('kt3').textContent, preKi: g('kt3').querySelectorAll('.ki').length,
      ticketKi: g('kt4').querySelectorAll('.ki').length,
      opt: g('kt5').options[0].text,
      label: g('kt1').querySelector('.ki').getAttribute('aria-label'),
    };
  });
  check('Product emoji in a button becomes the shrimp cartoon', r.btnKi.length === 1 && /ki-shrimp/.test(r.btnKi[0]), r);
  check('Non-product emoji in a button stays emoji (round 2 = orange line)', /✏️/.test(r.btnText) && /🛒/.test(r.btnText), r.btnText);
  check('Heading gets cartoon for menu emoji incl. variation selector (🏷️)', r.h3Ki.length === 2 && /ki-cart/.test(r.h3Ki[0]) && /ki-bank/.test(r.h3Ki[1]), r.h3Ki);
  check('Copy text in <pre> keeps the emoji', r.pre === '🦐 3 กก.' && r.preKi === 0, r);
  check('PeriPage ticket keeps the emoji', r.ticketKi === 0, r);
  check('Select options keep the emoji', r.opt === '🦐 กุ้ง', r.opt);
  check('Cartoon keeps the emoji as its accessible label', r.label === '🦐', r.label);

  // หน้ารวม: ไม่มี error และไม่มีการเขียนข้อมูลเพิ่มจากการแสดงไอคอน
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  for (const t of ['order', 'purchase', 'billing', 'leftover', 'settings', 'dashboard']) {
    await page.evaluate(t => switchTab(t), t); await page.waitForTimeout(400);
  }
  const writesAfter = await page.evaluate(() => (window.__writes || []).length);
  check('No page errors while switching pages', errs.length === 0, errs);
  check('Icons never write data', writesAfter === writesBefore, { writesBefore, writesAfter });
  await page.screenshot({ path: '/tmp/cartoon-icons-420.png' });
  await finish(browser);
})();
