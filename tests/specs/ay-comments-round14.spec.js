// เม้น AY 15/12/2026 (รอบ 14 "อ่านแก้เมิร์จ" — หน้าคำถามรอบ 13):
// (1) ฟอร์มบันทึกต้นทุนซื้อกระชับ: จำนวน/ราคา/ค่าใช้จ่ายเพิ่ม บรรทัดเดียว, ทำได้+หมายเหตุ บรรทัดเดียว, ปุ่มช่วยอยู่ข้างปุ่มบันทึก
//     + มีรายการพักในบิลแล้ว ปุ่มบันทึกต้องไม่เป็นเทา
// (2) การ์ดข้อความ: หัวแชทลอยติดกัน แตะ = สลับข้อความ, คัดลอกแล้วติ๊ก ✓, แก้ข้อความ = มีประวัติการแก้ (คีย์ msgHist:วันที่)
// (3) Brand Fee หัวข้อแบบ H2 + ยอดรวม
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-12-07';
  const store = { ['day:' + T]: mkDay({ orders: { '01': { p1: 3, p3: 2 }, '05': { p4: 2 } } }) };
  const page = await openApp(browser, { date: T, freeze: true, store, viewport: { width: 360, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes = []; localStorage.removeItem('karmto_msgCopied'); });

  // (1) ฟอร์มซื้อ
  await page.evaluate(async () => { await switchTab('purchase'); setCardFoldByH3('บันทึกต้นทุนซื้อวันนี้', false); });
  await page.waitForTimeout(600);
  const lay = await page.evaluate(() => { const t = id => Math.round(document.getElementById(id).getBoundingClientRect().top);
    return { q: t('purchQty'), p: t('purchPrice'), e: t('purchExtra'), s: t('purchSellable'), n: t('purchNote'), b1: t('purchAddToStageBtn'), save: t('addPurchaseBtn'),
      over: document.documentElement.scrollWidth > innerWidth }; });
  check('ฟอร์มซื้อ: จำนวน/ราคา/ค่าใช้จ่ายเพิ่ม อยู่บรรทัดเดียว', lay.q === lay.p && lay.p === lay.e, lay);
  check('ฟอร์มซื้อ: ทำได้อยู่บรรทัดเดียวกับจำนวน (รอบ 15), ปุ่มช่วยบรรทัดเดียวกับปุ่มบันทึก', lay.s === lay.q && Math.abs(lay.b1 - lay.save) < 12, lay);
  check('ฟอร์มซื้อ: ไม่ล้นจอ 360px', !lay.over);
  await page.evaluate(() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
    set('purchQty', '3'); set('purchPrice', '200'); });
  await page.click('#purchAddToStageBtn');
  await page.waitForTimeout(1000);
  const st = await page.evaluate(() => ({ staged: purchStagedRows.length, off: document.getElementById('addPurchaseBtn').classList.contains('fg-off'), qty: document.getElementById('purchQty').value }));
  check('มีรายการพักในบิล + ฟอร์มว่าง = ปุ่มบันทึกยังกดได้ (ไม่เทา)', st.staged === 1 && st.off === false, st);
  check('พักในบิลยังไม่เขียนข้อมูล', await page.evaluate(() => window.__writes.filter(w => /^day:/.test(w.key)).length) === 0);
  await page.screenshot({ path: '/tmp/round14-purchase-360.png' });

  // (2) การ์ดข้อความ
  await page.evaluate(async () => { await switchTab('order'); msgSel_ = 'all'; await renderMessages(); const b = document.getElementById('msgCardBody'); if (b && getComputedStyle(b).display === 'none') document.getElementById('msgCardToggle').click(); });
  await page.waitForTimeout(500);
  const m1 = await page.evaluate(() => ({ heads: document.querySelectorAll('#messagesArea .mcx-head').length, vis: [...document.querySelectorAll('#messagesArea .mcx-panel')].filter(p => !p.hidden).map(p => p.dataset.mtag),
    tops: [...document.querySelectorAll('#messagesArea .mcx-head')].map(h => Math.round(h.getBoundingClientRect().top)), over: document.documentElement.scrollWidth > innerWidth }));
  check('หัวแชท 5 คน เรียงแถวเดียว โชว์ข้อความทีละคน', m1.heads === 5 && m1.vis.length === 1 && m1.vis[0] === 'all' && Math.max(...m1.tops) - Math.min(...m1.tops) < 8, m1);
  check('การ์ดข้อความไม่ล้นจอ 360px', !m1.over);
  await page.evaluate(() => document.querySelector('[data-mhead="1"]').click());
  check('แตะหัวม๊ะก๊าด = โชว์ข้อความม๊ะก๊าด', await page.evaluate(() => [...document.querySelectorAll('#messagesArea .mcx-panel')].filter(p => !p.hidden).map(p => p.dataset.mtag).join()) === 'mahkard');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true }); document.querySelector('[data-copy="1"]').click(); });
  await page.waitForTimeout(300);
  const c = await page.evaluate(() => ({ ok: document.querySelector('[data-mhead="1"]').classList.contains('ok'), ring: document.querySelector('.mcx-ring b').textContent }));
  check('คัดลอกแล้ว = หัวติ๊ก ✓ + วงแหวน 1/5', c.ok && c.ring === '1/5', c);
  // แก้ข้อความ → มีประวัติ
  await page.evaluate(() => document.querySelector('[data-msgedit="1"]').click());
  await page.fill('#msgeditarea-1', 'ทดสอบแก้ข้อความ');
  await page.click('[data-msgsave="1"]');
  await page.waitForTimeout(1200);
  const h = await page.evaluate(() => ({ hist: window.__store['msgHist:2026-12-07'], btn: (() => { const b = document.querySelector('[data-msghist="1"]'); return b && !b.hidden ? b.textContent : null; })(),
    over: window.__store['day:2026-12-07'].messageOverrides }));
  check('แก้ข้อความ: บันทึกข้อความ + ประวัติ 1 รายการ (ก่อน/หลัง)', h.over && h.over.mahkard === 'ทดสอบแก้ข้อความ' && Array.isArray(h.hist) && h.hist.length === 1 && h.hist[0].tag === 'mahkard' && h.hist[0].after === 'ทดสอบแก้ข้อความ' && /ม๊ะก๊าด/.test(h.hist[0].before), h);
  check('ปุ่ม 🕘 ประวัติโชว์ที่ข้อความนั้น', h.btn && /🕘/.test(h.btn), h.btn);
  await page.locator('#messagesArea').screenshot({ path: '/tmp/round14-msg-360.png' });

  // (3) Brand Fee หัวข้อ
  await page.evaluate(async () => { await switchTab('fee'); });
  await page.waitForTimeout(1200);
  await page.evaluate(async () => { const hh = document.querySelector('.fee-month-card h3'); if (document.querySelector('.fee-month-card .card-body.collapsed')) hh.click(); await new Promise(r => setTimeout(r, 1500)); });
  const f = await page.evaluate(() => { const t = document.querySelector('#monthProductSummary .fpb-tot'); return t ? t.textContent : null; });
  check('Brand Fee หัวข้อมียอดรวม (แทน "7 สินค้า")', f && /฿/.test(f), f);
  await finish(browser);
})();
