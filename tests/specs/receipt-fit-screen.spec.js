const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// ใบบิลบนจอย่อพอดีกรอบ ไม่ต้องเลื่อนขวา — รูปที่บันทึก/พิมพ์ต้องเป็นขนาดเต็มเดิม และไม่เขียนข้อมูล
const T = '2026-12-28';
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { date: T, store: { ['day:' + T]: mkDay({ orders: { '16': { p1: 3, p3: 10, p7: 1500 }, '16T': { p3: 5 } }, billDiscount: { '16': { type: 'baht', value: 35 } } }) } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => {
    settings.branches = settings.branches.filter(b => b.code !== '16S');
    settings.branches.push({ code: '16T', area: '', label: 'สาขา 16(แยกส่ง)', separate: true, billName: '', billAddr: '', billTax: '' });
    await switchTab('billing'); window.__writes = [];
  });
  await stripBanner(page);
  await page.click('[data-viewbill="16"]');
  const m = sel => page.evaluate(sel => { const r = document.querySelector(sel), s = r.parentElement, b = r.getBoundingClientRect(), sb = s.getBoundingClientRect(); return { cw: s.clientWidth, sw: s.scrollWidth, fits: b.left >= sb.left - 1 && b.right <= sb.right + 1, out: [...r.querySelectorAll('*')].filter(e => { const x = e.getBoundingClientRect(); return x.width > 0 && x.right > b.right + 1; }).length }; }, sel);
  const bad = [];
  for (const w of [360, 412, 854, 1068, 1440, 390]) { // เปลี่ยนขนาดทั้งที่บิลเปิดค้าง = หมุนจอ
    await page.setViewportSize({ width: w, height: 1200 }); await page.waitForTimeout(150);
    const r = await m('#receiptcard-16'); if (r.sw > r.cw || !r.fits || r.out) bad.push([w, r]);
  }
  check('ใบบิลเห็นครบทั้งใบ ไม่ต้องเลื่อนขวา 360–1440 (รวมหมุนจอ)', bad.length === 0, bad);
  const ex = await page.evaluate(() => {
    const live = document.getElementById('receiptcard-16'); const c = live.cloneNode(true); c.id = 'x'; const doc = document.implementation.createHTMLDocument('x'); doc.body.appendChild(doc.importNode(c, true));
    snapOpts_(2, true).onclone(doc); const r = doc.querySelector('.receipt'); const cls = r.className; document.body.appendChild(document.importNode(r, true));
    const el = document.body.lastElementChild, cs = getComputedStyle(el), o = { live: live.classList.contains('rfit'), cls, w: el.offsetWidth, z: cs.zoom, pad: cs.paddingLeft }; el.remove(); return o; });
  check('รูปที่ส่งลูกค้า: ขนาดเต็ม 480 ไม่ติดค่าที่ย่อบนจอ', ex.live && !/rfit/.test(ex.cls) && ex.w === 480 && ex.z === '1' && ex.pad === '20px', ex);
  // AY 31/12 "ขอพื้นที่ท้ายบิลซักหน่อย": ใต้บรรทัดเลขบิลต้องมีที่ว่าง ทั้งบนจอและรูปที่ส่ง
  const tail = await page.evaluate(() => { const r = document.getElementById('receiptcard-16'), g = () => { const z = Number(getComputedStyle(r).zoom) || 1; return Math.round((r.getBoundingClientRect().bottom - r.querySelector('.rno').getBoundingClientRect().bottom) / z); }; const scr = g(); r.classList.remove('rfit'); const full = g(); r.classList.add('rfit'); return { scr, full }; });
  check('ท้ายบิลมีที่ว่างอย่างน้อย 38px ทั้งบนจอและขนาดเต็ม', tail.scr >= 38 && tail.full >= 38, tail);
  await page.emulateMedia({ media: 'print' });
  const pr = await page.evaluate(() => { const c = getComputedStyle(document.getElementById('receiptcard-16')); return [c.zoom, c.paddingLeft]; });
  await page.emulateMedia({ media: 'screen' });
  check('พิมพ์: ไม่ย่อ', pr.join() === '1,20px', pr);
  await page.click('[data-viewpair="16"]');
  const p = await m('#receiptcard-pair-16'); check('บิลรวม: พอดีจอ', p.sw <= p.cw && p.fits && !p.out, p);
  await page.evaluate(async () => { const o = document.getElementById('bdreceipt-16-2026-12-28'); if (o) o.remove(); const h = document.createElement('div'); h.id = 'bdreceipt-16-2026-12-28'; h.style.width = '330px'; document.body.appendChild(h); await toggleBranchDetailReceipt('2026-12-28', '16'); });
  const b = await m('#bdreceiptcard-16-2026-12-28'); check('เช็คยอดรายสาขา: พอดีจอ', b.sw <= b.cw && b.fits && !b.out, b);
  check('ไม่เขียนข้อมูล', (await page.evaluate(() => window.__writes.filter(x => x.key.startsWith('day:')).length)) === 0);
  await finish(browser);
})();
