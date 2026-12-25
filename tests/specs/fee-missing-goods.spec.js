const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// 25/12/2026 AY: วันที่ไม่มีสินค้า ตาราง Brand Fee ต้องโชว์จำนวนที่สั่งจริงขีดแดง + จำนวนจริงข้างๆ (ยอดรวมใช้จำนวนจริง)
// และรูปจำนวนสินค้ามีกล่อง "รายละเอียดประจำเดือน" บอกว่าตัดออกจากบิลแล้ว (เปิด/ปิดได้) — ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-11-20', store = { rawLots: [] };
  store['day:2026-11-10'] = mkDay({ orders: { '01': { p6: 4, p7: 10 }, '02': { p6: 3 } } });
  store['day:2026-11-16'] = mkDay({ orders: { '01': { p3: 2, p6: 4 }, '02': { p3: 5, p6: 3 }, '13S': { p6: 2 } } });
  store['day:2026-11-16'].noStock = { all: { p6: 1 }, branch: {} };
  store['day:2026-11-17'] = mkDay({ orders: { '01': { p1: 6, p3: 9 }, '02': { p1: 4 } } });
  store['day:2026-11-17'].noStock = { all: {}, branch: { '02': { p1: true } } }; store['day:2026-11-17'].shortQty = { '01': { p3: 2.5 } };
  store['day:2026-11-18'] = mkDay({ orders: { '13S': { p2: 3 }, '01': { p1: 1 } } }); store['day:2026-11-18'].noStock = { all: { p2: 1 }, branch: {} };
  const page = await openApp(browser, { store, date: T, viewport: { width: 360, height: 800 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('fee'); });
  await page.waitForSelector('#monthLedger table.fl2 tr.fee-total-row', { state: 'attached', timeout: 15000 });
  await page.evaluate(async () => { const m = document.getElementById('monthInput'); if (m.value !== '2026-11') { if (![...m.options].some(o => o.value === '2026-11')) m.add(new Option('2026-11', '2026-11')); m.value = '2026-11'; await renderMonthFee(); } });
  const t = await page.evaluate(() => {
    document.querySelectorAll('.card-body.collapsed').forEach(x => x.classList.remove('collapsed'));
    const rowOf = iso => [...document.querySelectorAll('#monthLedger tr')].find(r => r.querySelector(`[data-feens="${iso}"]`));
    const cut = (iso, i) => { const c = rowOf(iso).cells[i], s = c.querySelector('s'), b = c.querySelector('b'); return s ? s.textContent + '>' + b.textContent : c.textContent; };
    const s = rowOf('2026-11-16').cells[6].querySelector('s'), cs = getComputedStyle(s), sep = isFeeExempt('13S'), d = window.__store['day:2026-11-16'];
    return { c16: cut('2026-11-16', 6), p3: cut('2026-11-16', 3), a17: cut('2026-11-17', 1), b17: cut('2026-11-17', 3), sepRow: cut('2026-11-18', 2), sep,
      n: document.querySelectorAll('#monthLedger .fee-cut').length, line: cs.textDecorationLine, col: cs.color,
      tot: [...document.querySelectorAll('#monthLedger tr.fee-total-row td')].map(x => x.textContent),
      over: document.documentElement.scrollWidth - innerWidth, clip: [...document.querySelectorAll('#monthLedger .fee-cut')].filter(e => e.getBoundingClientRect().width > e.closest('td').getBoundingClientRect().width + .5).length,
      bill: PRODUCTS.map(p => p.id).includes('p6') && branchBillAmount({ p6: 4 }, '2026-11-16', typeof d === 'string' ? JSON.parse(d) : d, '01') };
  });
  check('ไม่มีสินค้าทุกสาขา: 7 ขีดแดง + 0', t.c16 === '7>0' && /line-through/.test(t.line), t);
  check('สินค้าที่ส่งครบไม่ขีด', t.p3 === '7', t.p3);
  check('บางสาขาไม่มีของ / ส่งขาด: สั่งขีดแดง + ส่งจริง', t.a17 === '10>6' && t.b17 === '9>6.5', t);
  check('สาขาแยกส่งไม่นับในตารางนี้ จึงไม่ขีด', t.sep && t.sepRow === '0' && t.n === 3, t);
  check('ยอดรวมใช้จำนวนที่ส่งจริง', t.tot[6] === '7' && t.tot[1] === '7' && t.tot[3] === '13.5', t.tot);
  check('บิลสาขาตัดสินค้าที่ไม่มีออกจริง (0 บาท)', t.bill === 0, t.bill);
  check('จอ 360 ไม่ล้น ตัวเลขไม่ล้นช่อง', t.over <= 0 && t.clip === 0, t);

  const im = await page.evaluate(async () => {
    const o = CanvasRenderingContext2D.prototype.fillText; let txt = []; CanvasRenderingContext2D.prototype.fillText = function (x, ...a) { txt.push(String(x)); return o.call(this, x, ...a); };
    const done = async () => { await new Promise(r => setTimeout(r, 60)); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await new Promise(r => setTimeout(r, 100)); const t = txt.join(''); txt = []; return t; };
    const btn = k => document.querySelector(`#feeImgSheet [data-fi=${k}]`), vis = k => btn(k).style.display !== 'none';
    feeImgOpen_(1); const a = await done(), showDt = vis('dt'); btn('dt').click(); const off = await done(); btn('dt').click(); await done();
    btn('h1').click(); const first = await done(); btn('h0').click(); await done(); btn('p5').click(); const noCherry = await done(); btn('p5').click(); await done();
    btn('t0').click(); const table = await done(), hideDt = !vis('dt'); feeImgClose_(); CanvasRenderingContext2D.prototype.fillText = o;
    return { a, off, first, noCherry, table, showDt, hideDt };
  });
  const H = 'รายละเอียดประจำเดือน', C = 'เนื้อหอยเชอรี่ ออเดอร์ 7 กก. ไม่มีสินค้า ไม่ได้จัดส่ง ตัดออกจากบิลแล้ว ไม่ได้คิดเงิน', sq = s => s.replace(/\s/g, '');
  check('รูปจำนวนสินค้ามีกล่องรายละเอียดตั้งแต่เปิด', im.a.includes(H) && sq(im.a).includes(sq(C)), im.a);
  check('บางสาขา: บอกจำนวน+สาขา+ที่คิดเงินจริง', sq(im.a).includes(sq('ออเดอร์ 10 กก. ไม่มีสินค้า 4 กก. (สาขา 02) ตัดออกจากบิลแล้ว คิดเงินเฉพาะที่ส่งจริง 6 กก.')) && sq(im.a).includes(sq('ส่งขาด 2.5 กก. (สาขา 01)')), im.a);
  check('ปุ่มปิดกล่องได้ / เลือกช่วงและสินค้าแล้วกล่องตาม', im.showDt && !im.off.includes(H) && !im.first.includes(H) && !sq(im.noCherry).includes('เชอรี่') && im.noCherry.includes(H), im);
  check('รูปตารางมี 7 และ 0 เหมือนในตาราง และไม่มีปุ่มกล่อง', im.hideDt && im.table.includes('70'), im.table);
  // ---- บันทึกรูป: Android/คอม ลงเครื่องตรงๆ + ปุ่มส่งต่อ • iPhone ผ่านหน้าแชร์ (เว็บเขียนแอปรูปภาพเองไม่ได้) ----
  const sv = await page.evaluate(async () => {
    const dl = [], sh = [], oc = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) dl.push(this.download); else oc.call(this); };
    const set = (k, v) => Object.defineProperty(navigator, k, { value: v, configurable: true }), wait = ms => new Promise(r => setTimeout(r, ms));
    set('canShare', () => true); set('share', async x => { sh.push(x.files[0].name); });
    const run = async ua => { dl.length = sh.length = 0; set('userAgent', ua); feeImgOpen_(0); await wait(60); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await wait(100);
      const im = document.getElementById('feeImgOut'); for (let i = 0; i < 20 && !im.naturalWidth; i++) await wait(50); const ratio = im.naturalHeight / im.naturalWidth;
      document.getElementById('feeImgSave').click(); await wait(200); const bar = document.querySelector('#imgSavedBar button'), o = { dl: dl.slice(), sh: sh.slice(), bar: !!bar, ratio }; if (bar) { bar.click(); await wait(50); o.after = sh.slice(); } feeImgClose_(); return o; };
    const and = await run('Mozilla/5.0 (Linux; Android 15; Mobile) Chrome/140'), ios = await run('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari');
    HTMLAnchorElement.prototype.click = oc; return { and, ios };
  });
  check('Android: บันทึกไฟล์ลงเครื่องเลย ไม่เด้งหน้าแชร์ + มีปุ่มส่งต่อ', sv.and.dl.length === 1 && sv.and.sh.length === 0 && sv.and.bar && sv.and.after.length === 1, sv);
  check('iPhone: เปิดหน้าแชร์ให้แตะบันทึกภาพ', sv.ios.sh.length === 1 && sv.ios.dl.length === 0 && !sv.ios.bar, sv);
  check('รูปตารางจำนวนไม่ผอมยาว', sv.and.ratio < 1.5, sv.and.ratio);
  const rk = await page.evaluate(async () => {
    const o = CanvasRenderingContext2D.prototype.fillText; let txt = []; CanvasRenderingContext2D.prototype.fillText = function (x, ...a) { txt.push(String(x)); return o.call(this, x, ...a); };
    const done = async () => { await new Promise(r => setTimeout(r, 60)); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await new Promise(r => setTimeout(r, 100)); const t = txt; txt = []; return t; };
    const keep = feeImgCtx_, one = keep.rows[0], tot = { p1: 0, p2: 0, p3: 2316, p4: 0, p5: 0, p6: 0, p7: 3815 };
    feeImgCtx_ = { monthVal: keep.monthVal, rows: [Object.assign({}, one, { hasOrders: true, totals: tot, miss: {}, note: '' })] };
    const first = t => t[t.indexOf('👑 อันดับ 1') - 1]; feeImgOpen_(1); const qty = first(await done()); document.querySelector('#feeImgSheet [data-fi=fee]').click(); const fee = first(await done());
    feeImgClose_(); feeImgCtx_ = keep; CanvasRenderingContext2D.prototype.fillText = o; return { qty, fee };
  });
  check('อันดับ 1 ในรูปตามเลขที่โชว์: จำนวน = นางรม, เปิดเงิน = ตัดปาก', rk.qty === 'นางรม' && rk.fee === 'ตัดปาก', rk);
  const wr = await page.evaluate(() => (window.__writes || []).filter(x => !/^actlog:/.test(x.key)).map(x => x.key));
  check('ไม่มีการเขียนข้อมูล', wr.length === 0, wr);

  // ---- 25/12 AY: หมายเหตุที่พิมพ์เอง (เช่น ยอดออฟฟิศเกิน 1 กก.) แตะวันที่ในตาราง → ขึ้นในกล่องของรูปจำนวนสินค้า ----
  const NOTE = 'กุ้งตัดปาก ยอดรวมออฟฟิศ 58 กก. รวมรายสาขาได้ 57 กก. เกิน 1 กก. แจ้งออฟฟิศแล้ว';
  const total0 = t.tot.join('|');
  await page.click('#monthLedger [data-feeday="2026-11-03"]');
  await page.fill('#dashNoteTextarea', NOTE);
  await page.evaluate(() => saveDashNote_());
  await page.waitForSelector('#monthLedger [data-monthfeenote="2026-11-03"]', { timeout: 15000 });
  const nt = await page.evaluate(async () => {
    const o = CanvasRenderingContext2D.prototype.fillText; let txt = []; CanvasRenderingContext2D.prototype.fillText = function (x, ...a) { txt.push(String(x)); return o.call(this, x, ...a); };
    const done = async () => { await new Promise(r => setTimeout(r, 60)); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await new Promise(r => setTimeout(r, 100)); const t = txt.join(''); txt = []; return t; };
    const btn = k => document.querySelector(`#feeImgSheet [data-fi=${k}]`);
    feeImgOpen_(1); const on = await done(); btn('nq').click(); const off = await done(); btn('nq').click(); await done(); btn('dt').click(); const only = await done(); btn('t0').click(); const tab0 = await done(), hid = btn('nq').style.display === 'none'; feeImgClose_();
    CanvasRenderingContext2D.prototype.fillText = o;
    const keys = (window.__writes || []).filter(x => !/^(actlog:|dayRevs$)/.test(x.key)).map(x => x.key + ':' + JSON.stringify(x.path || x.ops || ''));
    const tot = [...document.querySelectorAll('#monthLedger tr.fee-total-row td')].map(x => x.textContent).join('|');
    closedMonths_ = { '2026-11': { at: 1 } }; const n0 = window.__writes.length; openDayNoteModalFor_('2026-11-04', '', 'feeNote'); document.getElementById('dashNoteTextarea').value = 'x'; await saveDashNote_(); const locked = window.__writes.length === n0; closedMonths_ = {}; closeDashNoteModal_();
    return { on, off, only, tab0, hid, keys, tot, locked, over: document.documentElement.scrollWidth - innerWidth };
  });
  check('หมายเหตุวันที่ 3 ขึ้นในรูปตั้งแต่เปิด และเรียงก่อนวันที่ 16', sq(nt.on).includes(sq(NOTE)) && sq(nt.on).indexOf(sq(NOTE)) < sq(nt.on).indexOf(sq(C)), nt.on);
  check('ปุ่ม 📝 ปิดหมายเหตุได้ / ปิด 📋 เหลือแต่หมายเหตุ / รูปตารางไม่ใส่เอง', !sq(nt.off).includes('ออฟฟิศ') && sq(nt.off).includes(sq(C)) && sq(nt.only).includes(sq(NOTE)) && !sq(nt.only).includes(sq(C)) && !nt.tab0.includes('ออฟฟิศ') && nt.hid, nt);
  check('ใส่หมายเหตุ = เขียนช่องหมายเหตุวันนั้นที่เดียว ยอดรวมไม่เปลี่ยน', nt.keys.length === 1 && /2026-11-03/.test(nt.keys[0]) && nt.tot === total0 && nt.over <= 0, nt);
  const ph = await page.evaluate(() => {
    const top = e => e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2, same = (a, b) => Math.abs(top(a) - top(b)) < 6;
    const h = document.getElementById('feeImgOpenBtn'), sel = document.getElementById('monthInput'), row = document.querySelector('[data-feens="2026-11-16"]').closest('tr'), cut = row.querySelector('.fee-cut');
    document.getElementById('feeAddNoteBtn').click(); const days = document.querySelectorAll('#feeImgSheet [data-feenoteday]').length, marked = !!document.querySelector('#feeImgSheet [data-feenoteday="2026-11-03"].on');
    document.querySelector('#feeImgSheet [data-feenoteday="2026-11-05"]').click(); const ov = document.getElementById('dashNoteModalOverlay').style.display, d = document.getElementById('dashNoteModalDate').textContent; closeDashNoteModal_();
    const nb = document.getElementById('feeAddNoteBtn'); return { head: same(h, sel) && same(h, nb) && h.previousElementSibling === nb && nb.getBoundingClientRect().right <= h.getBoundingClientRect().left + 1, icon: same(row.querySelector('.dateic'), row.querySelector('.fee-ns-btn')), cut: same(cut.querySelector('s'), cut.querySelector('b')), days, marked, ov, d };
  });
  check('มือถือ: หัวตาราง + 📷 บรรทัดเดียว, 📦 ข้างวันที่, 7 กับ 0 บรรทัดเดียวกัน', ph.head && ph.icon && ph.cut, ph);
  check('ปุ่ม 📝 เพิ่มหมายเหตุ → เลือกวัน → กล่องพิมพ์ของวันนั้น', ph.days === 20 && ph.marked && ph.ov === 'flex' && /05\/11\/2026/.test(ph.d), ph);
  check('เดือนที่ปิดแล้วไม่เขียน', nt.locked, nt.locked);
  await finish(browser);
})();
