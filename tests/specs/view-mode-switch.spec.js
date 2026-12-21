const { launch, openApp, makeChecker } = require('../helpers');

// AY 21/12 "ทำไมจำลองสลับเวอร์โทรศัพท์ไม่ได้" — เลือกหน้าจอ อัตโนมัติ/มือถือ/คอม (เก็บในเครื่อง ไม่เขียนข้อมูล)
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { viewport: { width: 1280, height: 900 } });
  const w0 = await page.evaluate(() => (window.__writes || []).length);
  await page.evaluate(async () => { await switchTab('settings'); });
  await page.waitForTimeout(400);
  check('การ์ด 📐 หน้าจอเครื่องนี้ มี 3 ปุ่ม', await page.evaluate(() => document.querySelectorAll('#viewModeCard [data-viewmode]').length === 3));
  check('เริ่มต้น = อัตโนมัติ', await page.evaluate(() => document.querySelector('[data-viewmode="auto"]').classList.contains('on')));

  // คอม (เบราว์เซอร์ไม่สนใจ meta viewport) → เปิดกรอบมือถือ 430 แทน
  await page.evaluate(() => openViewModePicker_());
  await page.waitForTimeout(600);
  await page.click('[data-viewmode="phone"]');
  await page.waitForSelector('#kmViewFrameWrap iframe', { timeout: 5000 });
  await page.waitForTimeout(3500);
  const fr = page.frame({ name: 'kmViewFrame' });
  const inner = fr ? await fr.evaluate(() => ({ w: window.innerWidth, nav: !!document.getElementById('mNav') && getComputedStyle(document.getElementById('mNav')).display !== 'none', nested: !!document.getElementById('kmViewFrameWrap') })) : null;
  check('กดมือถือบนคอม = กรอบจำลองกว้าง 430 แสดงแถบล่างมือถือ', inner && inner.w === 430 && inner.nav && !inner.nested, inner);
  check('จำค่าไว้ในเครื่อง', await page.evaluate(() => localStorage.getItem('karmto_view') === 'phone'));
  await page.click('#kmViewFrameWrap [data-vfmode="auto"]');
  await page.waitForTimeout(500);
  check('กด ✕ ปิด = กลับอัตโนมัติ กรอบหาย', await page.evaluate(() => !document.getElementById('kmViewFrameWrap') && !localStorage.getItem('karmto_view')));
  check('ไม่มีการเขียนข้อมูลจากการสลับหน้าจอ', await page.evaluate(n => (window.__writes || []).length === n, w0));

  // มือถือจริง (meta viewport ใช้ได้): เลือกคอม = หน้ากว้าง 1280 ไม่ต้องใช้กรอบ
  const ctx = await browser.newContext({ viewport: { width: 430, height: 900 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const m = await ctx.newPage();
  await m.goto('http://localhost:8765/index.html', { waitUntil: 'domcontentloaded' });
  await m.waitForFunction(() => typeof settings !== 'undefined' && settings && settings.branches, null, { timeout: 15000 });
  await m.evaluate(() => viewModeSet_('desk'));
  await m.waitForTimeout(900);
  const mw = await m.evaluate(() => ({ w: window.innerWidth, frame: !!document.getElementById('kmViewFrameWrap') }));
  check('มือถือเลือกคอม = กว้าง 1280 เปิดตรง ไม่ใช้กรอบ', mw.w === 1280 && !mw.frame, mw);
  await m.evaluate(() => viewModeSet_('auto'));
  await m.waitForTimeout(600);
  check('กลับอัตโนมัติ = กว้างเท่าจอ 430', await m.evaluate(() => window.innerWidth === 430));
  await ctx.close();
  await finish(browser);
})();
