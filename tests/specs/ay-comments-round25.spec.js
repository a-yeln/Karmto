const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// รอบ 25 (24–25/12/2026) เม้น AY: ตาราง Brand Fee รวมทุกช่องในตารางเดียว + ถังน้ำ 7 สินค้า + บันทึกตารางเป็นรูป (ไม่มีราคาเป็นค่าเริ่มต้น) •
// ปฏิทินกำไรในการ์ดกำไรรายเดือน • วันที่ของ "ทำเอง vs ซื้อ" อยู่บรรทัดเดียวกับแท็บ • คำเตือนฟอร์มซื้อซ่อนใน ⚠ • ปุ่ม LINE สีไลน์ — หน้าตาอย่างเดียว ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-16';
  const store = { rawLots: [] };
  const LONG = 'ฝนตกหนักรถส่งของเข้าไม่ได้ทั้งวัน ลูกค้าสาขาหนึ่งขอเลื่อนรับของเป็นวันพรุ่งนี้แทนและเพิ่มหอยนางรมอีกสิบกระปุก ปิดท้ายXYZ';
  for (let i = 1; i <= 16; i++) {
    const iso = '2026-12-' + String(i).padStart(2, '0');
    store['day:' + iso] = mkDay({
      orders: { '01': { p1: 5 + i, p2: 2, p7: 10 }, '13': { p2: 3, p4: 4 } },
      purchases: i === T.slice(8) * 1 ? [] : [{ id: 'x' + i, productId: 'p1', qty: 5 + i, amount: (5 + i) * 150, unitPrice: 150, qtyUsed: 5 + i }],
    });
  }
  store['day:2026-12-03'].feeNote = LONG; store['day:2026-12-04'].orders['02'] = { p3: 1 }; store['day:2026-12-04'].noStock = { all: { p3: 1 }, branch: {} };
  const page = await openApp(browser, { store, date: T, freeze: true, viewport: { width: 360, height: 800 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  const go = async (tab, ms) => { await page.evaluate(async t => { await switchTab(t); }, tab); await page.waitForTimeout(ms || 1500); };
  await page.evaluate(() => { window.__writes = []; });

  // ---- Brand Fee ----
  await go('fee', 2500);
  await page.waitForSelector('#monthLedger table.fl2 tr.fee-total-row', { state: 'attached', timeout: 15000 });
  const f = await page.evaluate(async () => {
    document.querySelectorAll('.card-body.collapsed').forEach(x => x.classList.remove('collapsed'));
    const t = document.querySelector('#monthLedger table.fl2'), num = s => Number(String(s).replace(/[^\d.-]/g, ''));
    const tot = [...t.querySelectorAll('tr.fee-total-row td')].map(e => num(e.textContent));
    const rows = await getMonthDays('2026-12'); let fee = 0; const q = {};
    rows.forEach(r => { fee += r.fee ? r.fee.total : 0; PRODUCTS.forEach(p => q[p.id] = (q[p.id] || 0) + Number((r.totals || {})[p.id] || 0)); });
    return { sw: t.scrollWidth, cw: t.closest('.scrollx').clientWidth, tot, fee, q, week: /สัปดาห์/.test(t.textContent), tanks: document.querySelectorAll('.fpt.tk').length };
  });
  check('ตาราง Fee จอ 360 ไม่ล้นข้าง (ทุกช่องในตารางเดียว)', f.sw <= f.cw, [f.sw, f.cw]);
  check('แถวรวม: จำนวนต่อสินค้าตรงกับข้อมูลออเดอร์', ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].every((p, i) => f.tot[1 + i] === f.q[p]), [f.tot, f.q]);
  check('แถวรวม: เงินรวมตรงกับ computeFeeTotals', f.fee > 0 && f.tot[f.tot.length - 2] === f.fee && f.tot[f.tot.length - 1] === f.fee, [f.tot, f.fee]);
  check('ไม่มียอดรวมรายสัปดาห์', !f.week);
  check('กล่อง 7 สินค้าเป็นถังน้ำ', f.tanks === 7, f.tanks);

  // ---- บันทึกตารางเป็นรูป: ห้ามมีเงินเป็นค่าเริ่มต้น ----
  const im = await page.evaluate(async () => {
    const txt = []; const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { txt.push(String(t)); return o.apply(this, arguments); };
    feeImgOpen_(); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await new Promise(r => setTimeout(r, 100));
    const a = txt.slice(); txt.length = 0; const ready = !document.getElementById('feeImgSave').disabled;
    document.querySelector('#feeImgSheet [data-fi=fee]').click(); for (let i = 0; i < 80 && !txt.includes('บาท'); i++) await new Promise(r => setTimeout(r, 100));
    const b = txt.slice(); feeImgClose_(); txt.length = 0; feeImgOpen_(); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await new Promise(r => setTimeout(r, 100));
    const again = txt.slice(); CanvasRenderingContext2D.prototype.fillText = o; feeImgClose_();
    return { ready, a, b, again, left: !!document.getElementById('feeImgSheet') };
  });
  check('รูปตาราง: วาดเสร็จ กดบันทึกได้', im.ready);
  check('รูปตาราง: ค่าเริ่มต้นไม่มีราคา/เงิน', !im.a.some(t => /บาท|฿|Fee/.test(t)) && im.a.includes('กก.'), im.a.slice(0, 12));
  check('รูปตาราง: กด 💵 เองจึงมีช่องเงิน', im.b.includes('บาท'));
  check('รูปตาราง: เปิดใหม่ไม่มีเงินทุกครั้ง และยอดรวมสินค้าตรงกับตาราง', im.again.length > 0 && !im.again.includes('บาท') && ['216', '80', '64', '160', '360'].every(v => im.again.includes(v)));
  check('ปิดแผ่นบันทึกรูปแล้วหายไป', !im.left);

  // ---- ไอคอนวันที่ + ตัวเลือกหมายเหตุในรูป ----
  const nt = await page.evaluate(async () => {
    let txt = []; const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, x) { txt.push({ t: String(t), r: x + (this.textAlign === 'left' ? this.measureText(t).width : 0), w: this.canvas.width / 2 }); return o.apply(this, arguments); };
    const done = async () => { await new Promise(r => setTimeout(r, 60)); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await new Promise(r => setTimeout(r, 100)); const t = txt; txt = []; return t; };
    const tap = k => document.querySelector(`#feeImgSheet [data-fi=${k}]`).click();
    feeImgOpen_(); const a = await done(); tap('nt'); const b = await done(); tap('h2'); const c = await done(); tap('h0'); await done();
    for (let i = 1; i < 7; i++) tap('p' + i); tap('kg'); const few = await done(); feeImgClose_(); feeImgOpen_(); const again = await done(); feeImgClose_();
    CanvasRenderingContext2D.prototype.fillText = o; return { a, b, c, few, again };
  });
  const joined = l => l.map(x => x.t).join('').replace(/\s/g, ''), long = LONG.replace(/\s/g, '');
  check('รูปตาราง: วันที่เป็นไอคอน SUN/MON แบบตาราง', ['SUN', 'MON', 'TUE'].every(d => nt.a.some(x => x.t === d)) && !nt.a.some(x => x.t === 'พฤ'));
  check('รูปตาราง: เริ่มแบบไม่มีหมายเหตุ เปิดใหม่ก็ไม่มี', ![...nt.a, ...nt.again].some(x => /📦|📝/.test(x.t)));
  check('รูปตาราง: กด 📝 เห็นหมายเหตุครบทุกตัวอักษร + ไม่มีสินค้า', joined(nt.b).includes(long) && joined(nt.b).includes('ไม่มีสินค้า:กุ้งตัดปากทุกสาขา'), joined(nt.b).slice(-300));
  check('รูปตาราง: หมายเหตุไม่ล้นขอบ แม้เลือกสินค้าเดียว', joined(nt.few).includes(long) && [...nt.b, ...nt.few].every(x => x.r <= x.w - 22), nt.few.filter(x => x.r > x.w - 22));
  check('รูปตาราง: เลือกช่วงที่ไม่มีหมายเหตุ ไม่มีแถวหมายเหตุค้าง', !nt.c.some(x => /📦|📝/.test(x.t)));

  // ---- แท็บ "จำนวนสินค้า" (โอนให้บริษัททวีโชค) ----
  const qx = await page.evaluate(async () => {
    let txt = []; const o = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { txt.push(String(t)); return o.apply(this, arguments); };
    const done = async () => { await new Promise(r => setTimeout(r, 60)); for (let i = 0; i < 80 && document.getElementById('feeImgSave').disabled; i++) await new Promise(r => setTimeout(r, 100)); const t = txt; txt = []; return t; };
    const tap = k => document.querySelector(`#feeImgSheet [data-fi=${k}]`).click();
    document.querySelector('.fee-xfer-card .feeimg-qty').click(); const a = await done(), on = document.querySelector('[data-fi=t1]').getAttribute('aria-pressed');
    tap('fee'); const m = await done(); tap('h1'); const half = await done();
    tap('t0'); const back = await done(); tap('t1'); const again = await done(); feeImgClose_();
    CanvasRenderingContext2D.prototype.fillText = o; return { a, on, m, half, back, again };
  });
  check('จำนวนสินค้า: กล้องในการ์ดโอนให้บริษัทเปิดแท็บนี้เลย', qx.on === 'true');
  check('จำนวนสินค้า: ยอดตรงกับตาราง และเริ่มแบบไม่มีเงิน', ['216', '80', '64', '160', '360 กก.', '160 กระปุก'].every(v => qx.a.includes(v)) && !qx.a.some(v => /บาท|฿/.test(v)), qx.a);
  check('จำนวนสินค้า: กด 💵 มีเงินรวมตรงกับ Brand Fee', qx.m.includes('2,280 บาท') && qx.m.includes('฿1,080'), qx.m);
  check('จำนวนสินค้า: เลือก 1–15 นับเฉพาะช่วงนั้น', qx.half.includes('195 กก.') && qx.half.includes('150 กระปุก'), qx.half);
  check('จำนวนสินค้า: สลับแท็บแล้วเงินปิดเอง', !qx.back.includes('บาท') && !qx.again.some(v => /บาท|฿/.test(v)));
  await page.evaluate(() => { feeImgOpt_.half = 0; });

  // ---- แดชบอร์ด: ปฏิทินกำไร ----
  await go('dashboard', 3000);
  await page.waitForSelector('#plCal .plc-d, #plCal button', { state: 'attached', timeout: 15000 });
  const p = await page.evaluate(() => {
    const card = document.getElementById('plSummary'); const panes = [...document.querySelectorAll('[data-plpane]')];
    const vis = () => panes.filter(x => getComputedStyle(x).display !== 'none').map(x => x.dataset.plpane);
    const v0 = vis(); const tabs = [...document.querySelectorAll('[data-pltab]')]; tabs[1] && tabs[1].click(); const v1 = vis(); tabs[0] && tabs[0].click();
    return { v0, v1, n: tabs.length, first: card.querySelector('.dash-metric').textContent, cal: document.getElementById('plCal').textContent.length };
  });
  check('กำไรรายเดือน: กำไรสุทธิอยู่บนสุด', /กำไรสุทธิ/.test(p.first), p.first);
  check('กำไรรายเดือน: 4 แท็บ แตะแล้วสลับทีละหน้า', p.n === 4 && p.v0.length === 1 && p.v1.length === 1 && p.v0[0] !== p.v1[0], p);

  const pc = await page.evaluate(async () => {
    const map = await loadDaysBulk(['2026-12-01', '2026-12-05', '2026-12-10']); const n = s => Number(s.replace('−', '-').replace(/,/g, ''));
    return Object.keys(map).map(i => [n(document.querySelector(`#plCal [data-plcal="${i}"] b`).textContent), Math.round(dayNetProfit_(i, map[i]))]);
  });
  check('ปฏิทินกำไร: ตัวเลขตรงกับ dayNetProfit_', pc.length === 3 && pc.every(x => x[0] === x[1]), pc);

  // ---- ทำเอง vs ซื้อ: วันที่บรรทัดเดียวกับแท็บ ----
  const c = await page.evaluate(async () => {
    dashToolOpen_('cmp'); await new Promise(r => setTimeout(r, 700)); const out = [];
    for (const v of ['day', 'month', 'year', 'left']) {
      document.querySelector('#cmpCard [data-cmpview=' + v + ']').click(); await new Promise(r => setTimeout(r, 700));
      const top = document.querySelector('#cmpCard .cmp-toprow'), a = top.querySelector('.cmp-tabs').getBoundingClientRect(), n = top.querySelector('.cmp-nav');
      const b = n && n.getBoundingClientRect(); out.push({ v, ok: !!b && b.top < a.bottom && b.bottom > a.top && b.left >= a.right - 1 && b.right <= 360, navs: document.querySelectorAll('#cmpCard .cmp-nav').length });
    }
    return out;
  });
  check('ทำเอง vs ซื้อ: วันที่อยู่บรรทัดเดียวกับแท็บ ครบ 4 หน้า ไม่ซ้ำ', c.every(x => x.ok && x.navs === 1), c);

  // ---- ปักหมุดหัวจอ: แถบหัวข้อต้องเลื่อนตาม ----
  const g = await page.evaluate(async () => {
    const r = document.documentElement, v = () => getComputedStyle(r).getPropertyValue('--psec-top').trim(); const a = v();
    const h = document.getElementById('dwhStickyWrap'); h.style.minHeight = (h.offsetHeight + 40) + 'px'; await new Promise(r => setTimeout(r, 500)); const b = v(); h.style.minHeight = ''; return { a, b };
  });
  check('หัวจอสูงขึ้น → แถบหัวข้อขยับตาม', parseFloat(g.b) > parseFloat(g.a), g);

  // ---- ต้นทุนซื้อ: คำเตือนอยู่ใน ⚠ ----
  await go('purchase', 2500);
  const w = await page.evaluate(async () => {
    const b = document.getElementById('purchWarnBtn'), box = document.getElementById('purchaseFormGapWarning'), h = e => getComputedStyle(e).display === 'none' || !e.offsetHeight;
    const s = document.getElementById('addPurchaseBtn').getBoundingClientRect(), o = [...document.querySelectorAll('#purchSecBuy .purch-actrow button')].filter(x => x.id !== 'addPurchaseBtn' && x.offsetWidth).map(x => x.getBoundingClientRect());
    const r = { btn: !!b && !h(b), n: b && b.textContent.replace(/\D/g, ''), closed: h(box) }; if (b) { b.click(); await new Promise(r => setTimeout(r, 300)); } r.open = !h(box); r.txt = box.textContent.slice(0, 80);
    r.save = o.length === 2 && s.width > o[0].width && s.left < o[0].left && Math.abs(o[0].width - o[1].width) < 2 && Math.abs(s.top - o[1].top) < 3; r.o = [s.width, ...o.map(x => x.width)]; return r;
  });
  check('ฟอร์มซื้อ: มี ⚠ พร้อมเลขเมื่อยังกรอกไม่ครบ และไม่กางเอง', w.btn && Number(w.n) > 0 && w.closed, w);
  check('แตะ ⚠ แล้วเห็นรายละเอียด', w.open && w.txt.length > 3, w);
  check('ปุ่มบันทึกยาวก่อน แล้วอีก 2 ปุ่มเท่ากัน บรรทัดเดียว', w.save, w.o);

  // ---- ออเดอร์: ปุ่มคัดลอกรวมสีไลน์ ----
  await go('order', 2000);
  const l = await page.evaluate(() => { const b = document.getElementById('copyAllMsgBtn'); return b && getComputedStyle(b).backgroundColor + '|' + getComputedStyle(b).backgroundImage; });
  check('ปุ่มคัดลอกทั้งหมดสีไลน์', /6, 199, 85/.test(l || ''), l);
  const wr = await page.evaluate(() => (window.__writes || []).filter(x => !/^actlog:/.test(x.key)).map(x => x.key));
  check('ไม่มีการเขียนข้อมูล', wr.length === 0, wr);
  await finish(browser);
})();
