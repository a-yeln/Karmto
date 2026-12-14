// 📝 จดเหลือ (แท็บที่ 4 ในตัวเทียบ 🧮 ทำเอง/ซื้อ): จดเหลือดิบ (ล็อต p4/p6/p7) + เหลือสต๊อก (7 สินค้า) ลง day.countLeft ทีละช่อง
// ห้ามแตะ leftoverOut / rawLots / compareLots / purchases; ลบช่อง = deleteKey; เดือนปิด = ไม่มีปุ่มบันทึก; การ์ด 📦 ใช้ชื่อ "เหลือสต๊อก"
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = {
    ['day:' + T]: mkDay({ orders: { '01': { p1: 5 } }, leftoverOut: { p1: 2 } }),
    ['day:2026-12-06']: mkDay({ countLeft: { raw: { p4: 3, p9: 1, p6: 'x' }, stock: { p1: -1, p2: 4 } } }),
    rawLots: [{ id: 'L1', productId: 'p4', buyDate: '2026-12-01', qtyTotal: 20, price: 100, draws: [] }],
  };
  const page = await openApp(browser, { date: T, store, viewport: { width: 390, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });

  // ตัวอ่านทนค่าเสีย
  const cl = await page.evaluate(() => cleanCountLeft_({ raw: { p4: 3, p9: 1, p6: 'x', p7: '' }, stock: { p1: -1, p2: 4, p7: 0 }, at: '<b>' }));
  check('cleanCountLeft_: ทิ้ง pid แปลก/ค่าเสีย/ติดลบ/ค่าว่าง เก็บ 0', JSON.stringify(cl) === JSON.stringify({ raw: { p4: 3 }, stock: { p2: 4, p7: 0 } }), cl);

  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForSelector('#panel-dashboard .psec-bar [data-dtool="cmp"]', { timeout: 8000 });
  await page.click('[data-dtool="cmp"]');
  await page.waitForSelector('#cmpCard [data-cmpview="left"]', { timeout: 10000 });
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#cmpCard [data-cmpview]')].map(b => b.textContent.trim()));
  check('ตัวเทียบมี 4 แท็บ: วัน เดือน ปี จดเหลือ', tabs.length === 4 && /จดเหลือ/.test(tabs[3]), tabs);
  await page.click('#cmpCard [data-cmpview="left"]');
  await page.waitForSelector('#cmpCard [data-clsave]', { timeout: 8000 });
  const f = await page.evaluate(() => ({ raw: [...document.querySelectorAll('[data-cleft^="raw|"]')].map(i => i.getAttribute('data-cleft')),
    stock: [...document.querySelectorAll('[data-cleft^="stock|"]')].length, on: document.querySelector('#cmpCard .cmp-seg').getAttribute('data-on'),
    over: document.documentElement.scrollWidth > innerWidth,
    wrap: [...document.querySelectorAll('#cmpCard .cl-sec h4, #cmpCard [data-cmpview], #cmpCard .cl-grid label span')].filter(e => e.scrollWidth > e.clientWidth + 1).length }));
  check('เหลือดิบ 3 ช่อง (ปูจืด/เชอรี่/นางรม) + เหลือสต๊อก 7 ช่อง', f.raw.join() === 'raw|p4,raw|p6,raw|p7' && f.stock === 7, f);
  check('แท็บจดเหลือไฮไลต์ + ไม่ล้นจอ/ไม่ตัดบรรทัด', f.on === 'left' && !f.over && f.wrap === 0, f);
  await page.screenshot({ path: '/tmp/count-left-390.png', fullPage: false, clip: await page.evaluate(() => { const r = document.getElementById('cmpCard').getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top + scrollY), width: 390, height: Math.min(900, r.height) }; }) }).catch(() => {});

  await page.fill('[data-cleft="raw|p4"]', '12.5');
  await page.fill('[data-cleft="stock|p7"]', '6');
  await page.fill('[data-cleft="stock|p1"]', '0');
  await page.click('[data-clsave]');
  await page.waitForFunction(T => { const d = window.__store['day:' + T]; const v = typeof d === 'string' ? JSON.parse(d) : d; return v && v.countLeft && v.countLeft.raw && v.countLeft.raw.p4 === 12.5; }, T, { timeout: 8000 });
  const st = await page.evaluate(T => { const d = window.__store['day:' + T]; return typeof d === 'string' ? JSON.parse(d) : d; }, T);
  check('บันทึก: ดิบปูจืด 12.5, สต๊อกนางรม 6, กุ้งแช่ 0', st.countLeft.raw.p4 === 12.5 && st.countLeft.stock.p7 === 6 && st.countLeft.stock.p1 === 0, st.countLeft);
  check('บันทึก: ของเหลือเดิม (leftoverOut) ไม่เปลี่ยน', JSON.stringify(st.leftoverOut) === JSON.stringify({ p1: 2 }), st.leftoverOut);
  const keys = await page.evaluate(() => [...new Set(window.__writes.map(w => w.key))]);
  check('เขียนแค่ day:วันนี้ (+ log/ป้ายวัน) ไม่แตะล็อต/ตัวเทียบ', !keys.some(k => /^(rawLots|compareLots|lotProductBills|wasteRecords|settings)/.test(k)) && keys.includes('day:' + T), keys);
  const ops = await page.evaluate(T => window.__writes.filter(w => w.key === 'day:' + T).map(w => w.method || w.m || w.op), T);
  check('เขียนแบบ patch ไม่ set ทับทั้งวัน', ops.length > 0 && !ops.includes('set'), ops);

  // ลบช่อง = deleteKey (รอบ 5: บันทึกแล้วล็อก ต้องกด ✏️ แก้ไขก่อน)
  await page.waitForSelector('#cmpCard .cl-fgwrap .fg-edit', { timeout: 8000 });
  await page.click('#cmpCard .cl-fgwrap .fg-edit');
  await page.fill('[data-cleft="stock|p7"]', '');
  await page.click('[data-clsave]');
  await page.waitForFunction(T => { const d = window.__store['day:' + T]; const v = typeof d === 'string' ? JSON.parse(d) : d; return !('p7' in v.countLeft.stock); }, T, { timeout: 8000 });
  check('ล้างช่องแล้วบันทึก = ลบค่านั้นออก', true);

  // ย้อนไปวันก่อน: โชว์ค่าที่จดไว้ (ทิ้งค่าเสีย)
  await page.click('#cmpCard [data-cmpday="-1"]');
  await page.waitForFunction(() => { const i = document.querySelector('[data-cleft="raw|p4"]'); return i && i.value === '3'; }, null, { timeout: 8000 });
  const prev = await page.evaluate(() => ({ p6: document.querySelector('[data-cleft="raw|p6"]').value, p2: document.querySelector('[data-cleft="stock|p2"]').value, p1: document.querySelector('[data-cleft="stock|p1"]').value }));
  check('วันก่อน: โชว์ค่าที่จดไว้ ค่าเสียเป็นช่องว่าง', prev.p6 === '' && prev.p2 === '4' && prev.p1 === '', prev);

  // เดือนปิด = ไม่มีปุ่มบันทึก
  await page.evaluate(() => { closedMonths_['2026-12'] = true; cmpPaint_(); });
  check('เดือนปิด: ไม่มีปุ่มบันทึก', await page.evaluate(() => !document.querySelector('[data-clsave]') && /ปิดแล้ว/.test(document.getElementById('cmpCard').textContent)));
  await page.evaluate(() => { delete closedMonths_['2026-12']; });

  // ↩️ เหมือนเมื่อวาน (อยู่วันที่ 06 → เติมจาก 05 ไม่มี; กลับมาวันที่ 07 → เติมจาก 06)
  await page.click('#cmpCard [data-cmpday="1"]');
  await page.waitForSelector('[data-clprev]', { timeout: 8000 });
  await page.waitForFunction(() => { const i = document.querySelector('[data-cleft="raw|p4"]'); return i && i.value === '12.5'; }, null, { timeout: 8000 });
  // รอให้การเขียนที่ค้างจากการบันทึกก่อนหน้า (เช่น ป้ายซิงค์ dayRevs) จบก่อนเริ่มนับ — เครื่องช้าเคยมาถึงตามหลังแล้วนับผิด (นาฬิกาถูกตรึง ใช้ performance.now)
  await page.waitForFunction(() => { const n = window.__writes.length; if (window.__wStable !== n) { window.__wStable = n; window.__wAt = performance.now(); return false; } return performance.now() - window.__wAt > 800; }, null, { timeout: 8000, polling: 100 });
  const w0 = await page.evaluate(() => window.__writes.length);
  // รอบ 5: วันที่จดแล้วเริ่มแบบล็อก ปุ่มเหมือนเมื่อวาน/ล้างช่องกดไม่ได้จนกว่าจะกด ✏️ แก้ไข
  check('วันที่จดแล้ว: ล็อก + ปุ่มเหมือนเมื่อวานกดไม่ได้', await page.evaluate(() => document.querySelector('#cmpCard .cl-fgwrap').classList.contains('fg-locked') && document.querySelector('[data-clprev]').disabled));
  await page.click('#cmpCard .cl-fgwrap .fg-edit');
  await page.click('[data-clprev]');
  await page.waitForFunction(() => document.querySelector('[data-cleft="raw|p4"]').value === '3', null, { timeout: 8000 });
  const fp = await page.evaluate(() => ({ p2: document.querySelector('[data-cleft="stock|p2"]').value, p1: document.querySelector('[data-cleft="stock|p1"]').value, w: window.__writes.length }));
  check('เหมือนเมื่อวาน: เติมฟอร์มจากวันก่อน (ไม่ทับช่องที่เมื่อวานว่าง) และยังไม่เขียน', fp.p2 === '4' && fp.p1 === '0' && fp.w === w0, fp);

  // ตารางย้อนหลัง 7 วัน
  await page.click('[data-clhist="7"]');
  await page.waitForSelector('#cmpCard .cl-tbl', { timeout: 8000 });
  const h = await page.evaluate(() => ({ tbls: document.querySelectorAll('#cmpCard .cl-tbl').length, txt: document.querySelector('#cmpCard .cl-hist').textContent.replace(/\s+/g, ' '), kept: document.querySelector('[data-cleft="raw|p4"]').value,
    over: document.documentElement.scrollWidth > innerWidth }));
  check('ย้อนหลัง 7 วัน: 2 ตาราง มีวัน 06/12 + แถวเฉลี่ย + ตัวเลขที่พิมพ์ค้างไม่หาย', h.tbls === 2 && /06\/12/.test(h.txt) && /เฉลี่ย/.test(h.txt) && h.kept === '3' && !h.over, h);
  await page.click('[data-clhist="0"]');

  // ป้ายส่วนต่างบนการ์ด 📦: ระบบล็อตปูจืด 20 vs จด 12.5 → ต่าง −7.5; สต๊อกกุ้งแช่ ระบบ 2 vs จด 0 → −2
  await page.click('[data-dtool="left"]');
  await page.waitForSelector('#dashLeftCard .dl-cols', { timeout: 8000 });
  const dl = await page.evaluate(() => ({ h: document.querySelector('#dashLeftCard .dl-col.cooked .dl-h').textContent, raw: document.querySelector('#dashLeftCard .dl-col.raw').textContent.replace(/\s+/g, ' '), ck: document.querySelector('#dashLeftCard .dl-col.cooked').textContent.replace(/\s+/g, ' ') }));
  check('การ์ด 📦: คอลัมน์ 2 ชื่อ "เหลือสต๊อก"', /เหลือสต๊อก/.test(dl.h), dl.h);
  check('การ์ด 📦: เลขใหญ่ = ที่จด + ระบบ/ส่วนต่าง (ปูจืด 12.5 ระบบ 20 −7.5, กุ้งแช่ 0 ระบบ 2 −2)', /ปูจืด ?12\.5 ?กก\. ?🖥️ ระบบ 20 · ต่าง −7\.5/.test(dl.raw) && /0 ?.*🖥️ ระบบ 2 · ต่าง −2/.test(dl.ck), dl);

  // 🧭 เช็คลิสต์ 8 ขั้น: ขั้น "จดเหลือ" ติ๊กแล้ว (วันนี้จดไว้) + แตะแล้วเปิดแท็บจดเหลือ
  await page.evaluate(async () => { await renderWorkflowJourney_(); });
  const wf = await page.evaluate(() => { const b = document.querySelector('#wfJourney [data-wfstep="cnt"]'); return { n: document.querySelectorAll('#wfJourney .wf-step').length, done: b && b.classList.contains('done'), sub: b && b.textContent }; });
  check('เช็คลิสต์: 8 ขั้น มี "จดเหลือ" ติ๊กแล้ว', wf.n === 8 && wf.done && /จดเหลือ/.test(wf.sub), wf);
  await page.evaluate(() => { dashToolOpen_(null); cmpState_.view = 'day'; });
  await page.click('#wfJourney [data-wfstep="cnt"]');
  await page.waitForSelector('#cmpCard.open [data-clsave]', { timeout: 8000, state: 'attached' });
  check('แตะขั้นจดเหลือ = เปิดตัวเทียบที่แท็บจดเหลือ', await page.evaluate(() => document.querySelector('#cmpCard .cmp-seg').getAttribute('data-on') === 'left'));

  await finish(browser);
})();
