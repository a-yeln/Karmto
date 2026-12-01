const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// หลังกด "บันทึกสาขานี้": ลงไปที่ลิสต์สาขาที่บันทึกแล้ว + ฟอร์มรันสาขาถัดไปที่ยังไม่บันทึกให้เอง + ปุ่ม ↑ ลอยกลับฟอร์ม
// ปุ่ม › ข้ามไปสาขาถัดไปได้โดยไม่ต้องเปิดดรอปดาวน์ — การเขียนข้อมูลยังเป็น patchField ['orders', code] รหัสเดียวเหมือนเดิม
const TODAY = '2026-11-20';
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: { rawLots: [], ['day:' + TODAY]: mkDay({ orders: {} }) }, date: TODAY, viewport: { width: 420, height: 700 } });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await page.clock.setSystemTime(new Date(TODAY + 'T10:00:00+07:00'));
  const dlg = { log: [] };
  page.on('dialog', async d => { dlg.log.push(d.message()); await d.dismiss(); });
  await page.evaluate(async () => { await switchTab('order'); window.__writes = []; });
  await page.waitForSelector('#orderFormCard');
  const sel = () => page.evaluate(() => document.getElementById('branchSelect').value);

  await page.evaluate(() => openBranchForm_('01'));
  await page.waitForTimeout(600);
  await page.fill('#productInputs .prodinput[data-pid="p1"]', '3');
  await page.evaluate(() => { window.__writes = []; });
  await page.click('#saveRowBtn');
  await page.waitForFunction(() => document.getElementById('branchSelect').value === '02', null, { timeout: 8000 });
  await page.waitForTimeout(900);
  const st = await page.evaluate(() => ({
    sel: document.getElementById('branchSelect').value, saved: JSON.parse(JSON.stringify(dayData.orders['01'] || null)), y: Math.round(scrollY),
    fab: document.getElementById('orderBackFab') && document.getElementById('orderBackFab').classList.contains('on'),
    rowFlash: !!document.querySelector('#orderList .orow'),
  }));
  check('After save, form moves to the next unrecorded branch (02) automatically', st.sel === '02', st);
  check('Saved order 01 is stored correctly (p1 = 3)', st.saved && st.saved.p1 === 3, st.saved);
  check('Page scrolled down to the saved-branch list', st.y > 100 && st.rowFlash, st);
  check('Floating ↑ button appears when the form is out of view', st.fab === true, st);
  const w = await page.evaluate(() => window.__writes.filter(x => String(x.key).startsWith('day:')));
  check('Only one day write: patchField orders/01 (no set, nothing else)', w.length === 1 && w[0].op === 'patchField' && w[0].path.join('/') === 'orders/01', w);

  await page.click('#orderBackFab');
  await page.waitForTimeout(900);
  const back = await page.evaluate(() => ({ top: Math.round(document.getElementById('orderFormCard').getBoundingClientRect().top), fab: document.getElementById('orderBackFab').classList.contains('on') }));
  check('Tapping ↑ scrolls back to the form card and hides the button', back.top < 200 && back.top > -50 && back.fab === false, back);

  // ปุ่ม › ข้ามสาขา (ไม่ต้องเปิดดรอปดาวน์)
  await page.click('#branchNextBtn');
  await page.waitForTimeout(400);
  check('› button jumps to the next unrecorded branch (03) without the dropdown', (await sel()) === '03', await sel());
  // มีตัวเลขพิมพ์ค้าง → ถามก่อนทิ้ง (กด ยกเลิก = อยู่เดิม)
  await page.fill('#productInputs .prodinput[data-pid="p2"]', '2');
  await page.click('#branchNextBtn');
  check('Typed-but-unsaved numbers → confirm dialog, dismiss keeps the branch', dlg.log.length === 1 && (await sel()) === '03', dlg.log);
  const noWrite = await page.evaluate(() => window.__writes.filter(x => String(x.key).startsWith('day:')).length);
  check('Skipping branches writes nothing', noWrite === 1, noWrite);

  // บันทึกแล้วมีคำเตือน/ร่างอีกฝั่ง → ไม่เลื่อน/ไม่ย้ายสาขาเอง (ปล่อยการ์ดเดิม) — เช็คแค่ว่าถ้าผู้ใช้เริ่มพิมพ์ใหม่ระหว่างรอ ไม่ถูกทิ้ง
  await page.evaluate(() => openBranchForm_('04'));
  await page.fill('#productInputs .prodinput[data-pid="p1"]', '1');
  await page.click('#saveRowBtn');
  await page.waitForFunction(() => dayData.orders['04'] && dayData.orders['04'].p1 === 1, null, { timeout: 5000 });
  await page.waitForFunction(() => document.getElementById('orderFormCard').dataset.save === 'saved', null, { timeout: 5000 }); // การ์ด "บันทึกแล้ว" ซ่อนช่องกรอก มีปุ่ม ✎ แก้ไข
  await page.click('[data-ossedit]'); // ผู้ใช้กดแก้ไขสาขาเดิมระหว่างรอ → ระบบต้องไม่ย้ายสาขาทิ้ง
  await page.waitForTimeout(3000);
  const keep = await page.evaluate(() => ({ sel: document.getElementById('branchSelect').value, p1: document.querySelector('#productInputs .prodinput[data-pid="p1"]').value }));
  check('If the user taps ✎ edit right after saving, the form stays on that branch (no auto switch)', keep.sel === '04' && keep.p1 === '1', keep);

  check('No horizontal overflow at 420px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await finish(browser);
})();
