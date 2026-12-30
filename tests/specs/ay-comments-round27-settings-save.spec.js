const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ 27 (31/12/2026) AY: "หน้าตั้งค่า เวลาแก้ไขมันบันทึกอัตโนมัติ ให้มีปุ่มบันทึกเอง บางทีกรอกไม่เสร็จก็บันทึกแล้วโหลดใหม่"
// แก้: พิมพ์/ติ๊กในการ์ดตั้งค่า = ยังไม่เขียน, ขึ้นแถบ 💾 ยังไม่บันทึก, ซิงค์/สลับแท็บไม่วาดทับ, กดบันทึกแล้วค่อยเขียน
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-16';
  const store = { rawLots: [], ['day:' + T]: mkDay({ orders: { '01': { p1: 5 } } }) };
  const page = await openApp(browser, { store, date: T, viewport: { width: 420, height: 860 } });
  await page.evaluate(async () => { await switchTab('settings'); });
  await page.waitForTimeout(900);
  const sw = () => page.evaluate(() => (window.__writes || []).filter(x => x.key === 'settings').length);
  // ปลดล็อกการ์ดสาขา (✏️ แก้ไข) แล้วกางการ์ดสาขาแรก
  await page.evaluate(() => {
    document.querySelectorAll('#panel-settings .card-body.collapsed').forEach(x => x.classList.remove('collapsed'));
    const sc = document.getElementById('saveBranchesBtn').closest('[data-fg]');
    const ed = sc && sc.querySelector('[data-fg-edit]'); if (ed) ed.click();
    const dt = document.querySelector('#branchSettings details[data-bcard="0"]'); dt.open = true;
  });
  const before = await sw();
  const area0 = await page.evaluate(() => settings.branches[0].area);
  await page.fill('[data-barea="0"]', 'ทดสอบพิมพ์ค้าง');
  await page.click('[data-blabel="0"]'); // ออกจากช่อง (blur) — เดิมบันทึกทันที
  await page.check('[data-bsep="0"]');
  await page.waitForTimeout(400);
  check('พิมพ์ + ออกจากช่อง + ติ๊กแยกส่ง ยังไม่เขียน settings', (await sw()) === before, { before, now: await sw() });
  check('settings ในหน่วยความจำยังไม่เปลี่ยน (แยกส่งมีผลกับ fee ต้องรอบันทึก)', await page.evaluate(a => settings.branches[0].area === a && !settings.branches[0].separate, area0));
  const bar = await page.evaluate(() => { const b = document.getElementById('setSaveBar'); return b && { show: b.classList.contains('show'), t: b.textContent, r: b.getBoundingClientRect() }; });
  check('แถบ 💾 ยังไม่บันทึก ขึ้น พร้อมชื่อการ์ด', bar && bar.show && /รายชื่อสาขา/.test(bar.t), bar && bar.t);
  check('แถบอยู่ในจอ ไม่ล้น 420px และอยู่เหนือแถบล่างมือถือ', bar && bar.r.left >= 0 && bar.r.right <= 420 && bar.r.bottom <= 860 - 70, bar && bar.r);
  check('ระหว่างมีแก้ = userBusy_ (ซิงค์/รีโหลดเวอร์ชันใหม่ไม่วาดทับ)', await page.evaluate(() => { document.activeElement && document.activeElement.blur(); return userBusy_(); }));
  await page.evaluate(async () => { await switchTab('dashboard'); await switchTab('settings'); });
  await page.waitForTimeout(500);
  check('สลับแท็บไปกลับ ที่พิมพ์ค้างไม่หาย', (await page.inputValue('[data-barea="0"]')) === 'ทดสอบพิมพ์ค้าง' && await page.isChecked('[data-bsep="0"]'));
  await page.screenshot({ path: '/tmp/r27-settings-bar.png' });
  await page.click('#setSaveAllBtn');
  await page.waitForTimeout(600);
  check('กด 💾 บันทึก = เขียน settings', (await sw()) > before);
  check('ค่าที่บันทึกถูกต้อง', await page.evaluate(() => window.__store.settings.branches[0].area === 'ทดสอบพิมพ์ค้าง' && window.__store.settings.branches[0].separate === true));
  check('บันทึกแล้วแถบหาย', await page.evaluate(() => !document.getElementById('setSaveBar').classList.contains('show') && !userBusy_()));
  // การ์ดผู้ขาย: ลบแถว = มีแก้ → ปุ่มบันทึกของการ์ดเอง
  await page.evaluate(() => { const sc = document.getElementById('savePurchSellersBtn').closest('[data-fg]'); const ed = sc && sc.querySelector('[data-fg-edit]'); if (ed) ed.click(); });
  const n0 = await page.evaluate(() => document.querySelectorAll('[data-purchseller]').length);
  const b2 = await sw();
  await page.click('#purchSellerSettings [data-purchsellerdel="0"]');
  await page.waitForTimeout(300);
  check('ลบแถวผู้ขาย = ขึ้นแถบ ยังไม่เขียน', (await sw()) === b2 && await page.evaluate(() => document.getElementById('setSaveBar').classList.contains('show') && /ผู้ขาย/.test(document.getElementById('setSaveBar').textContent)));
  await page.click('#savePurchSellersBtn');
  await page.waitForTimeout(600);
  const st = await page.evaluate(n => ({ w: (window.__writes||[]).filter(x=>x.key==='settings').length, len: window.__store.settings.purchaseSellers.length, n, bar: document.getElementById('setSaveBar').classList.contains('show') }), n0);
  check('กดปุ่มบันทึกของการ์ด = เขียน + แถบหาย', st.w > b2 && st.len === n0 - 1 && !st.bar, st);
  await finish(browser);
})();
