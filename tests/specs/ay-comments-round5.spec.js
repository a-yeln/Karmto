// เม้น AY รอบ 5 (07/12/2026): แถบเลือกวันตัวเทียบแบบใหม่ + ทุกฟอร์ม "ปุ่มบันทึกเทาจนกว่าจะกรอก / บันทึกแล้วล็อกช่อง มี ✏️ แก้ไข มุมขวา"
// หน้าตาอย่างเดียว: ปุ่มเทาต้องกดแล้วไม่เขียนอะไรเลย, ล็อกหลังเขียนสำเร็จจริงเท่านั้น, ไม่ตัดบรรทัดบนจอ 360
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({ orders: { '01': { p4: 5 } }, leftoverOut: {} }),
    rawLots: [{ id: 'L1', productId: 'p4', buyDate: '2026-12-01', qtyTotal: 20, price: 100, draws: [] }],
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 360, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });
  const writes = () => page.evaluate(() => window.__writes.filter(w => !/^(dayRevs|actlog:|activityLog)/.test(w.key)).length);

  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForSelector('[data-dtool="cmp"]', { timeout: 8000 });
  await page.click('[data-dtool="cmp"]');
  await page.waitForSelector('#cmpCard .cn2 .cn-pill', { timeout: 10000 });

  // 1) แถบเลือกวันใหม่
  const nav = await page.evaluate(() => { const n = document.querySelector('#cmpCard .cn2'); return { arrows: n.querySelectorAll('.cn-arr').length, date: !!n.querySelector('.cn-pill #cmpDate'),
    today: !!n.querySelector('[data-cmptoday]'), txt: n.querySelector('.cn-pill').title, h: Math.round(n.getBoundingClientRect().height),
    over: document.documentElement.scrollWidth > innerWidth, wrap: [...n.querySelectorAll('b,small,button')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getClientRects().length > 1).length }; });
  check('แถบวัน: ลูกศร 2 ปุ่ม + เม็ดวันที่มีปฏิทินในตัว + บอก "วันนี้"', nav.arrows === 2 && nav.date && !nav.today && /07\/12\/2026/.test(nav.txt) && /Today/.test(nav.txt), nav);
  check('แถบวัน: บรรทัดเดียว ไม่ล้น/ไม่ตัดบรรทัด (360px)', nav.h < 70 && !nav.over && nav.wrap === 0, nav);
  await page.click('#cmpCard [data-cmpday="-1"]');
  await page.waitForFunction(() => /Yesterday/.test((document.querySelector('#cmpCard .cn-pill') || {}).title || ''), null, { timeout: 8000 });
  check('ย้อนวัน: ขึ้น "เมื่อวาน" + ปุ่ม "วันนี้"', await page.evaluate(() => !!document.querySelector('#cmpCard [data-cmptoday]')));
  const wrapY = await page.evaluate(() => [...document.querySelectorAll('#cmpCard .cn2 b, #cmpCard .cn2 small, #cmpCard .cn2 button')].filter(e => e.getClientRects().length > 1 || e.scrollWidth > e.clientWidth + 1).length);
  check('ย้อนวัน + ปุ่มวันนี้: ยังไม่ตัดบรรทัด', wrapY === 0, wrapY);
  await page.click('#cmpCard [data-cmptoday]');
  await page.waitForFunction(() => /Today/.test((document.querySelector('#cmpCard .cn-pill') || {}).title || '') && !document.querySelector('#cmpCard [data-cmptoday]'), null, { timeout: 8000 });
  check('กด "วันนี้" กลับวันนี้', true);

  // 2) ตัวเทียบ: ปุ่มบันทึกเทาจนกว่าจะใส่ "ทำเอง" — กดแล้วไม่เขียน
  await page.waitForSelector('#cmpCard [data-cmpsave="p4"]', { timeout: 8000 });
  await page.waitForTimeout(100);
  const s0 = await page.waitForFunction(() => document.querySelector('[data-cmpsave="p4"]').classList.contains('fg-off'), null, { timeout: 8000 }).then(() => true, () => false);
  check('ตัวเทียบ: ยังไม่กรอก = ปุ่มบันทึกเทา', s0);
  const w0 = await writes();
  await page.$eval('[data-cmpsave="p4"]', b => b.scrollIntoView({ block: 'center' }));
  await page.click('[data-cmpsave="p4"]', { force: true }); await page.waitForTimeout(300);
  check('ตัวเทียบ: กดปุ่มเทา = ไม่เขียนอะไร', (await writes()) === w0);
  await page.fill('[data-cmpself="p4"]', '2');
  check('ตัวเทียบ: ใส่ทำเองแล้วปุ่มพร้อมกด', await page.evaluate(() => !document.querySelector('[data-cmpsave="p4"]').classList.contains('fg-off')));

  // 3) จดเหลือ: เทา → กรอก → บันทึก → ล็อก + ✏️ แก้ไข → แก้ → บันทึกต่อได้
  await page.click('#cmpCard [data-cmpview="left"]');
  await page.waitForSelector('#cmpCard [data-clsave]', { timeout: 8000 });
  await page.waitForTimeout(100);
  check('จดเหลือ: ยังไม่กรอก = เทา', await page.waitForFunction(() => document.querySelector('[data-clsave]').classList.contains('fg-off'), null, { timeout: 8000 }).then(() => true, () => false));
  const w1 = await writes();
  // เลื่อนปุ่มมากลางจอก่อนกดแบบ force — ไม่งั้นพิกัดอาจตกที่ปุ่ม ⚡ แถบล่าง (เปิดหน้าค้นหาบังทั้งจอ)
  await page.$eval('[data-clsave]', b => b.scrollIntoView({ block: 'center' }));
  await page.click('[data-clsave]', { force: true }); await page.waitForTimeout(300);
  check('จดเหลือ: กดเทา = ไม่เขียน', (await writes()) === w1);
  await page.fill('[data-cleft="raw|p4"]', '7');
  check('จดเหลือ: กรอกแล้วปุ่มพร้อม', await page.evaluate(() => !document.querySelector('[data-clsave]').classList.contains('fg-off')));
  await page.click('[data-clsave]');
  await page.waitForFunction(() => { const w = document.querySelector('#cmpCard .cl-fgwrap'); return w && w.classList.contains('fg-locked'); }, null, { timeout: 8000 });
  const L = await page.evaluate(() => { const w = document.querySelector('#cmpCard .cl-fgwrap'), e = w.querySelector('.fg-edit'), r = e.getBoundingClientRect(), wr = w.getBoundingClientRect();
    return { dis: [...w.querySelectorAll('input')].every(i => i.disabled), saveShown: getComputedStyle(w.querySelector('[data-clsave]')).display !== 'none',
      edit: e.textContent.trim(), right: Math.round(wr.right - r.right), top: Math.round(r.top - wr.top), val: w.querySelector('[data-cleft="raw|p4"]').value }; });
  check('บันทึกแล้ว: ช่องล็อก + ปุ่มบันทึกหาย + ✏️ แก้ไข มุมขวาบน', L.dis && !L.saveShown && /แก้ไข/.test(L.edit) && L.right < 16 && L.top < 16 && L.val === '7', L);
  await page.click('#cmpCard .cl-fgwrap .fg-edit');
  const E = await page.evaluate(() => { const w = document.querySelector('#cmpCard .cl-fgwrap'); return { locked: w.classList.contains('fg-locked'), en: [...w.querySelectorAll('input')].every(i => !i.disabled), off: w.querySelector('[data-clsave]').classList.contains('fg-off') }; });
  check('กดแก้ไข: ปลดล็อก + ปุ่มบันทึกกลับมา (เทาจนกว่าจะแก้)', !E.locked && E.en && E.off, E);
  await page.fill('[data-cleft="raw|p4"]', '8');
  check('แก้ค่าแล้วปุ่มพร้อม', await page.evaluate(() => !document.querySelector('[data-clsave]').classList.contains('fg-off')));
  await page.click('[data-clsave]');
  await page.waitForFunction(T => { const d = window.__store['day:' + T]; const v = typeof d === 'string' ? JSON.parse(d) : d; return v.countLeft && v.countLeft.raw.p4 === 8; }, T, { timeout: 8000 });
  await page.waitForFunction(() => document.querySelector('#cmpCard .cl-fgwrap').classList.contains('fg-locked'), null, { timeout: 8000 });
  check('บันทึกรอบสอง: ค่าใหม่ 8 + ล็อกอีกครั้ง', true);
  await page.screenshot({ path: '/tmp/r5-cmp-360.png' }).catch(() => {});

  // 4) ฟอร์มเพิ่มรายการ (รายจ่ายหัวจอ — เปิดมามียอดแนะนำ = กรอกแล้ว): ลบยอดออก = เทา / ใส่ยอด = พร้อม
  await page.evaluate(() => document.getElementById('dwhAddExpenseBtn').click());
  await page.waitForSelector('#dashExpenseModalOverlay.show, #dashExpenseModalOverlay[style*="flex"]', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(200);
  await page.fill('#dashExpAmount', '');
  const x0 = await page.evaluate(() => document.getElementById('dashExpenseModalSave').classList.contains('fg-off'));
  await page.fill('#dashExpAmount', '50');
  const x1 = await page.evaluate(() => document.getElementById('dashExpenseModalSave').classList.contains('fg-off'));
  check('รายจ่ายหัวจอ: ว่าง = เทา / ใส่ยอด = พร้อม', x0 && !x1, { x0, x1 });
  await page.evaluate(() => { const o = document.getElementById('dashExpenseModalOverlay'); o.classList.remove('show'); o.style.display = 'none'; });

  // 4b) ออเดอร์ที่มีแต่ "+ อื่นๆ" (ไม่มีช่องสินค้าหลัก) ต้องกดบันทึกได้ (ด่านตรวจเงิน)
  const oc = await page.evaluate(async () => { await switchTab('order'); await new Promise(r => setTimeout(r, 400));
    document.querySelectorAll('#productInputs .prodinput').forEach(i => { i.value = ''; });
    customItemsStaged = []; fgRefresh_(document.getElementById('saveRowBtn').closest('[data-fg]'));
    const a = document.getElementById('saveRowBtn').classList.contains('fg-off');
    customItemsStaged = [{ name: 'น้ำแข็ง', qty: 1, price: 30 }]; fgRefresh_(document.getElementById('saveRowBtn').closest('[data-fg]'));
    const b = document.getElementById('saveRowBtn').classList.contains('fg-off'); customItemsStaged = []; return { a, b }; });
  check('ออเดอร์: ว่าง = เทา / มีแต่รายการอื่นๆ = กดได้', oc.a && !oc.b, oc);

  // 5) ฟอร์มที่ไม่ได้แตะไม่โดน: ทุกปุ่มที่ลงทะเบียนมีเจ้าของฟอร์ม + การตั้งค่าเริ่มแบบล็อก
  const reg = await page.evaluate(() => FG_STATIC_.map(([id]) => { const b = document.getElementById(id); return b && b.hasAttribute('data-fg-save') && !!b.closest('[data-fg]') ? '' : id; }).filter(Boolean));
  check('ทุกฟอร์มที่ลงทะเบียนเจอปุ่ม + ขอบเขตฟอร์ม', reg.length === 0, reg);
  await page.evaluate(async () => { await switchTab('settings'); });
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => { const sc = document.getElementById('saveBranchesBtn').closest('[data-fg]'); return { locked: sc.classList.contains('fg-locked'), edit: !!sc.querySelector('.fg-edit'), addDis: document.getElementById('addBranchBtn').disabled }; });
  check('ตั้งค่า (รายชื่อสาขา): เริ่มแบบล็อก + มี ✏️ แก้ไข + ปุ่มเพิ่มกดไม่ได้', st.locked && st.edit && st.addDis, st);

  // 6) ทั้งแอปไม่ตัดบรรทัดที่ปุ่มแก้ไข (360)
  const ew = await page.evaluate(() => [...document.querySelectorAll('.fg-edit')].filter(e => e.offsetParent && e.getClientRects().length > 1).length);
  check('ปุ่ม ✏️ แก้ไข ไม่ตัดบรรทัด', ew === 0, ew);
  await finish(browser);
})();
