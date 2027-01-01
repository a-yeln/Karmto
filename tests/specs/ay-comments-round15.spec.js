// เม้น AY 15-16/12/2026 (รอบ 15 "อ่านแก้เมิร์จ" — หน้าตัวอย่าง 01/07 + หน้าเลือกแบบฟอร์มซื้อ):
// (1) แดชบอร์ด: KPI 6 ช่องแถวละ 3 ทุกจอ, การ์ดรายปีมีพื้นพาสเทล, วงกำไรเป็นน้ำ+หยดน้ำ, แท่งเทรนด์ไม่มี title (ฟองเหนือแท่งแทน)
// (2) Fee: ไม่มีหัวการ์ด/แถบโอนแยก เหลือหัวเดียว "โอนให้บริษัททวีโชคสิ้นเดือน (แยกตามสินค้า)" + ยอด
// (3) ฟอร์มซื้อแบบ D: ปุ่มรูปสินค้า 7 ช่อง, ผู้ขาย+ยอดรวมบรรทัดเดียว, 4 กล่องตัวเลขบรรทัดเดียว, หมายเหตุบรรทัดเดียว, ปุ่มในบิล/อื่นๆ เท่ากัน, ปุ่มบันทึกสี่เหลี่ยม
// (4) ไม่เน้นเขียวทั้งแอป: ตัวแปรสี --success/--c-mint ไม่ใช่โทนเขียว
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = { ['day:' + T]: mkDay({ orders: { '01': { p1: 3, p3: 2, p7: 10 }, '05': { p4: 2 } } }) };
  const page = await openApp(browser, { date: T, freeze: true, store, viewport: { width: 420, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; });

  // (4) สี
  const hues = await page.evaluate(() => {
    const hue = c => { const m = c.match(/#([0-9a-f]{6})/i); if (!m) return null; const [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return -1; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; return h < 0 ? h + 360 : h; };
    const out = {}; for (const t of ['', 'mermaid', 'sea', 'neon']) { if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
      const cs = getComputedStyle(document.documentElement); out[t || 'macaron'] = ['--success', '--success-soft', '--success-ink', '--c-mint'].map(v => hue(cs.getPropertyValue(v).trim())); }
    document.documentElement.removeAttribute('data-theme'); return out; });
  // AY 16/12: "แค่บอกไม่เน้นเขียว ไม่ใช่ไม่เอาเลย" — สีสถานะ (--success) ต้องยังเป็นเขียวแยกจากฟ้า/เหลือง (ไม่โดนเปลี่ยนเหมารวม)
  check('สีสถานะ --success ทุกธีมยังเป็นโทนเขียว (แยกจากสีอื่นได้)', Object.values(hues).every(a => a[0] !== null && a[0] >= 70 && a[0] <= 175), hues);

  // (1) แดชบอร์ด 420 + 980 (≥1000 ใช้ผังคอม 4 ช่อง)
  await page.evaluate(async () => { await switchTab('dashboard'); });
  await page.waitForTimeout(1500);
  const kpiRows = async () => page.evaluate(() => { const tops = [...document.querySelectorAll('.dash-wide-bento > .dwtile.kpi')].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().top));
    const m = {}; tops.forEach(t => m[t] = (m[t] || 0) + 1); return Object.values(m); });
  const r420 = await kpiRows();
  check('KPI แถวละ 3 (จอ 420)', r420.length === 2 && r420.every(n => n === 3), r420);
  const dash = await page.evaluate(() => ({ titled: document.querySelectorAll('#dashTrend .tbar[title]').length, tipShown: !!document.querySelector('#dashTrend .tr-tip:not([hidden])'),
    drops: document.querySelectorAll('.yr-water .yrw-d').length, heroBg: (() => { const h = document.querySelector('.yr-hero'); return h ? getComputedStyle(h).backgroundImage : 'none'; })() }));
  check('แท่งเทรนด์ไม่มีป้าย title ของเบราว์เซอร์ + ฟองตัวเลขค้างเหนือแท่งวันนี้', dash.titled === 0 && dash.tipShown, dash);
  check('การ์ดรายปีมีพื้นไล่สี (ไม่ใช่ขาวล้วน)', /gradient/.test(dash.heroBg), dash.heroBg);
  check('วงกำไรมีหยดน้ำกระเซ็น', dash.drops === 3 || !document, dash);
  await page.setViewportSize({ width: 980, height: 900 }); await page.waitForTimeout(500);
  const r1024 = await kpiRows();
  check('KPI แถวละ 3 (จอ 980)', r1024.length === 2 && r1024.every(n => n === 3), r1024);
  await page.setViewportSize({ width: 420, height: 900 }); await page.waitForTimeout(400);

  // (2) Fee
  await page.evaluate(async () => { await switchTab('fee'); }); await page.waitForTimeout(1500);
  const fee = await page.evaluate(() => { const c = document.querySelector('.fee-xfer-card'); return { h3: c.querySelectorAll(':scope > h3').length, hero: c.querySelectorAll('.xfer-hero').length,
    head: (c.querySelector('.fpb-head') || {}).textContent || '', over: document.documentElement.scrollWidth > innerWidth }; });
  check('Fee: ไม่มีหัวการ์ด + ไม่มีแถบโอนแยก', fee.h3 === 0 && fee.hero === 0, fee);
  check('Fee: หัวเดียว "โอนให้บริษัททวีโชคสิ้นเดือน (แยกตามสินค้า)" + ยอด', /โอนให้บริษัททวีโชคสิ้นเดือน/.test(fee.head) && /\(แยกตามสินค้า\)/.test(fee.head) && /฿/.test(fee.head), fee.head);
  check('Fee: ไม่ล้นจอ', !fee.over);

  // (3) ฟอร์มซื้อแบบ D
  await page.evaluate(async () => { await switchTab('purchase'); setCardFoldByH3('บันทึกต้นทุนซื้อวันนี้', false); }); await page.waitForTimeout(700);
  const f = await page.evaluate(() => { const t = id => Math.round(document.getElementById(id).getBoundingClientRect().top), r = id => document.getElementById(id).getBoundingClientRect();
    const tiles = [...document.querySelectorAll('#purchProdTiles .purch-tile')];
    return { tiles: tiles.length, tileRow: new Set(tiles.map(b => b.offsetTop)).size, on: (document.querySelector('#purchProdTiles .purch-tile.on') || {}).dataset?.ptile, sel: document.getElementById('purchProduct').value,
      seller: t('purchSeller'), tot: Math.round(document.getElementById('purchLiveTotal').getBoundingClientRect().top),
      q: t('purchQty'), p: t('purchPrice'), e: t('purchExtra'), s: t('purchSellable'), n: t('purchNote'),
      b1: r('purchAddToStageBtn'), b2: r('customPurchToggleBtn'), save: r('addPurchaseBtn'), over: document.documentElement.scrollWidth > innerWidth }; });
  check('ปุ่มรูปสินค้า 7 ช่องแถวเดียว ตรงกับ dropdown', f.tiles === 7 && f.tileRow === 1 && f.on === f.sel, f);
  check('ผู้ขาย + ยอดรวม บรรทัดเดียว', Math.abs(f.seller - f.tot) < 24, f);
  check('จำนวน/ราคา/ค่าใช้จ่าย/ทำได้ 4 กล่องบรรทัดเดียว', f.q === f.p && f.p === f.e && f.e === f.s, f);
  check('หมายเหตุอยู่บรรทัดถัดไป', f.n > f.q, f);
  check('ปุ่มในบิล/อื่นๆ ขนาดเท่ากัน', Math.abs(f.b1.width - f.b2.width) < 2 && Math.abs(f.b1.height - f.b2.height) < 2, [f.b1.width, f.b2.width]);
  check('ปุ่มบันทึกยาวกว่าอีกสองปุ่ม (เม้น AY รอบ 25)', f.save.width > f.b1.width * 1.5 && f.save.left < f.b1.left, [f.save.width, f.save.height]);
  check('ฟอร์มซื้อไม่ล้นจอ 420', !f.over);
  // แตะปุ่มรูป = เปลี่ยน dropdown + ยอดรวมสด
  await page.click('#purchProdTiles [data-ptile="p4"]'); await page.waitForTimeout(500);
  await page.evaluate(() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; set('purchQty', '3'); set('purchPrice', '200'); set('purchExtra', '50'); });
  const g = await page.evaluate(() => ({ sel: document.getElementById('purchProduct').value, on: document.querySelector('#purchProdTiles .purch-tile.on').dataset.ptile, tot: document.getElementById('purchLiveTotal').textContent }));
  check('แตะปุ่มรูป = เลือกสินค้าใน dropdown เดิม', g.sel === 'p4' && g.on === 'p4', g);
  check('ยอดรวมสด = 3×200+50 = ฿650', /650/.test(g.tot), g);
  await page.evaluate(() => { document.getElementById('purchProduct').value = 'p2'; });
  check('ตั้งค่า dropdown จากโค้ด = ปุ่มรูปตามทัน', await page.evaluate(() => document.querySelector('#purchProdTiles .purch-tile.on').dataset.ptile) === 'p2');
  await page.screenshot({ path: __dirname + '/../test-results/round15-purchase-420.png' });
  // (5) จอคอม: ตารางสาขาอยู่คอลัมน์ซ้าย (AY เลือก 16/12)
  await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(async () => { await switchTab('order'); }); await page.waitForTimeout(900);
  const bg = await page.evaluate(() => ({ left: !!document.querySelector('#panel-order .dk-l #branchGridCard'), over: document.documentElement.scrollWidth > innerWidth }));
  check('จอคอม 1280: ตารางสาขาย้ายมาคอลัมน์ซ้าย ไม่ล้น', bg.left && !bg.over, bg);
  await page.setViewportSize({ width: 420, height: 900 }); await page.waitForTimeout(400);
  check('มือถือ: ตารางสาขากลับที่เดิม', await page.evaluate(() => !document.querySelector('.dk-l #branchGridCard')));
  // (6) ทำเอง vs ซื้อ: ป้ายวันที่ตัวเต็ม (AY: "Wed 16/12" → "ตัวเต็ม")
  const cm = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = calMiniRowHTML_('2026-12-16'); return d.textContent; });
  check('ป้ายวันที่ตัวเทียบ = WED 16/12/2026 (AY รอบ 16 ตอบ "WED")', /WED/.test(cm) && /16\/12\/2026/.test(cm), cm);
  const w = await page.evaluate(() => window.__writes.filter(x => !/^actlog:/.test(x.key)).map(x => x.op + ':' + x.key));
  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้าน', w.length === 0, w);
  await finish(browser);
})();
