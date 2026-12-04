const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// ส่วนลดต่อหน่วย (day.unitDiscount[code][pid]) — ทุกสินค้า ทุกสาขา (ซ่อนหลังปุ่ม "➕ ส่วนลด")
// ใบบิล: แถวสินค้าบรรทัดเดียว (ราคาเดิมขีดฆ่า → ราคาหลังลด) + บรรทัด "ส่วนลด ... (-50)" ใต้ตาราง (แสดงอย่างเดียว ไม่หักซ้ำ); ยอดบิลทุกจุด (branchBillAmount) ลดตาม; Brand fee/จำนวนรายเดือน/ออเดอร์/ราคาขายไม่เปลี่ยน
const TODAY = '2026-11-16';
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const seed = paid => ({
  ['day:' + TODAY]: mkDay({ orders: { '13S': { p3: 5 }, '21': { p3: 3 } }, billingPaid: paid ? { '13S': { paid: true, paidDate: TODAY } } : {} }),
});

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: seed(false), date: TODAY });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); }; await switchTab('billing'); });
  await stripBanner(page);
  const P3 = await page.evaluate(() => priceOnDate('p3', currentDate));
  const amt = c => page.evaluate(c => branchBillAmount(dayData.orders[c], currentDate, dayData, c), c);
  const ordersBefore = await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders));
  const settingsBefore = await page.evaluate(() => JSON.stringify(window.__store.settings || null));

  check('ก่อนใส่ส่วนลด: บิล 13S = 5 × ราคา', (await amt('13S')) === 5 * P3);

  // ช่องส่วนลด: ทุกสาขา แต่ซ่อนหลังปุ่ม
  await page.click('[data-viewbill="21"]');
  await page.waitForSelector('#receipt-21 [data-nsshort="p3"]', { timeout: 5000 });
  check('สาขาปกติ (21) ยังไม่มีส่วนลด: ช่องกรอกซ่อนอยู่หลังปุ่ม', (await page.locator('#receipt-21 [data-nsdisc]').count()) === 0);
  await page.click('[data-viewbill="13S"]');
  await page.waitForSelector('#receipt-13S [data-discopen="13S"]', { timeout: 5000 });
  check('สาขาแยกส่ง (13S) ยังไม่มีส่วนลด: เห็นปุ่ม ➕ ส่วนลด แต่ยังไม่มีช่องกรอก', (await page.locator('#receipt-13S [data-nsdisc]').count()) === 0 && (await page.locator('#receipt-13S [data-discopen]').count()) === 1);
  check('สาขาปกติ (21) ก็มีปุ่ม ➕ ส่วนลด (ใช้ได้ทุกสาขา)', (await page.locator('#receipt-21 [data-discopen]').count()) === 1);
  await page.evaluate(() => { window.__writes = []; });
  await page.click('#receipt-13S [data-discopen="13S"]');
  await page.waitForSelector('#receipt-13S [data-nsdisc="p3"]', { timeout: 5000 });
  check('กดปุ่มแล้วช่องกรอกโผล่ + ปุ่มหาย', (await page.locator('#receipt-13S [data-nsdisc="p3"]').count()) === 1 && (await page.locator('#receipt-13S [data-discopen]').count()) === 0);
  check('กดเปิดช่องไม่เขียนข้อมูลอะไร', (await page.evaluate(() => window.__writes.length)) === 0);

  // ใส่ส่วนลด 10 ฿/กก. ผ่านช่องในบิล
  await page.evaluate(() => { window.__writes = []; });
  await page.fill('#receipt-13S [data-nsdisc="p3"]', '10');
  await page.dispatchEvent('#receipt-13S [data-nsdisc="p3"]', 'change');
  await page.waitForFunction(() => dayData.unitDiscount['13S'] && dayData.unitDiscount['13S'].p3 === 10 && !noStockBusy_, null, { timeout: 8000 });
  const w = await page.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-11-16').map(x => x.op + ' ' + JSON.stringify(x.path)));
  check('เขียนแบบ patch ช่องเดียว unitDiscount.13S.p3 (ไม่มี set ทั้งก้อน)', w.length === 1 && w[0] === 'patchField ["unitDiscount","13S","p3"]', w);
  check('ออเดอร์ไม่ถูกแก้', (await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders))) === ordersBefore);
  check('ตั้งค่า/ราคาขายไม่ถูกแตะ', (await page.evaluate(() => JSON.stringify(window.__store.settings || null))) === settingsBefore);
  check('บิล 13S = 5 × ราคา − 50', (await amt('13S')) === 5 * P3 - 50, await amt('13S'));
  check('สาขา 21 ไม่กระทบ', (await amt('21')) === 3 * P3);
  check('billExtra ไม่ถูกแตะ', await page.evaluate(() => !dayData.billExtra['13S']));

  // ใบบิล: บรรทัดส่วนลดติดลบ + ยอดรวม
  await page.waitForSelector('#receipt-13S [data-discline="p3"]', { timeout: 5000 });
  const rc = await page.evaluate(() => { const r = computeReceiptData('13S'); return { sub: r.subtotal, total: r.total, items: r.items.map(i => (i.p ? i.p.id : i.name) + ':' + i.qty + ':' + i.amount), dl: r.discLines.map(l => l.kind + ':' + (l.p ? l.p.id : '') + ':' + l.amount) }; });
  check('ใบบิล: แถวกุ้งตัดปากบรรทัดเดียว ยอดหลังลด (5 × ราคา − 50) ไม่มีแถวส่วนลดติดลบแยก', rc.items.length === 1 && rc.items[0] === 'p3:5:' + (Math.round(5 * P3) - 50) && rc.sub === Math.round(5 * P3) - 50 && rc.total === rc.sub, rc);
  check('ใบบิล: discLines มีส่วนลดต่อหน่วย p3 = 50 (แสดงอย่างเดียว)', rc.dl.length === 1 && rc.dl[0] === 'unit:p3:50', rc.dl);
  const tbl = await page.evaluate(() => { const rows = [...document.querySelectorAll('#receipt-13S .receipt table tr')].slice(1); return rows.map(r => r.textContent); });
  check('การ์ดบิล: ตารางมีแถวสินค้าเดียว คอลัมน์ราคา = ราคาเดิม + ราคาหลังลด (ไม่มีเลขติดลบในตาราง)', tbl.length === 1 && tbl[0].includes(String(P3)) && tbl[0].includes(String(P3 - 10)) && !/-/.test(tbl[0]) && (await page.locator('#receipt-13S .receipt table s').count()) === 1, tbl);
  const order = await page.evaluate(() => { const rc = document.querySelector('#receipt-13S .receipt'); const t = rc.querySelector('table'); const dl = rc.querySelector('[data-discline="p3"]'); const sub = [...rc.querySelectorAll('.totline')].find(x => x.textContent.includes('ผลรวมย่อย')); return { below: !!(t.compareDocumentPosition(dl) & Node.DOCUMENT_POSITION_FOLLOWING), above: !!(dl.compareDocumentPosition(sub) & Node.DOCUMENT_POSITION_FOLLOWING), inTable: !!dl.closest('table') }; });
  check('การ์ดบิล: บรรทัดส่วนลดอยู่ใต้ตาราง เหนือ "ผลรวมย่อย"', order.below && order.above && !order.inTable, order);
  const line = await page.evaluate(() => document.querySelector('#receipt-13S [data-discline="p3"]').textContent);
  check('การ์ดบิล: "ส่วนลด กุ้งตัดปาก 10 บาท/กก. × 5" + (-50) ในวงเล็บ (แสดงอย่างเดียว) ไม่มีคำว่า "รวมในราคาแล้ว"', /ส่วนลด กุ้งตัดปาก 10 บาท\/กก\. × 5/.test(line) && /\(-50\)/.test(line) && !/รวมในราคา/.test(line), line);
  const recTotal = await page.evaluate(() => document.getElementById('grandtotal-13S').textContent.replace(/[^0-9.]/g, ''));
  check('รวมเงินทั้งหมดบนการ์ด = ยอดบิล', Number(recTotal) === 5 * P3 - 50, recTotal);
  await page.evaluate(() => { window.__clip = null; navigator.clipboard.writeText = async t => { window.__clip = t; }; });
  await page.click('[data-copybill="13S"]');
  await page.waitForFunction(() => window.__clip, null, { timeout: 3000 });
  const clip = await page.evaluate(() => window.__clip);
  check('ข้อความคัดลอก: แถวสินค้า (ราคาเดิม→หลังลด) + บรรทัด "ส่วนลด กุ้งตัดปาก 10 บาท/กก. x 5 (-50)" ก่อนผลรวมย่อย', clip.includes(`${P3}→${P3 - 10} x 5 = ${(5 * (P3 - 10)).toLocaleString('en-US')}`) && /ส่วนลด กุ้งตัดปาก 10 บาท\/กก\. x 5 \(-50\)/.test(clip) && clip.indexOf('(-50)') < clip.indexOf('ผลรวมย่อย'), clip.split('\n').filter(l => /กุ้งตัด|ส่วนลด/.test(l)));
  await page.screenshot({ path: path.join(SHOT_DIR, 'unit-discount-bill.png'), clip: await page.evaluate(() => { const r = document.getElementById('bb-13S').getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top + scrollY), width: 420, height: Math.min(1300, r.height) }; }) }).catch(() => {});
  check('ไม่ล้นจอ 420px', await page.evaluate(() => document.documentElement.scrollWidth <= 420));

  // ไม่กระทบ fee / จำนวน / ต้นทุน
  const f = await page.evaluate(() => ({ fee: computeFeeTotals(dayData.orders, dayData).p3, all: shippedTotals_(dayData, currentDate).p3, order: computeTotals(dayData.orders).p3 }));
  check('Brand fee นับเฉพาะสาขาปกติ (3) — 13S ไม่นับเหมือนเดิม', f.fee === 3, f);
  check('จำนวนรวมทุกสาขายังนับ 5 กก. ของ 13S (8)', f.all === 8 && f.order === 8, f);

  // จับคู่สลิป + ค้างโอน ใช้ยอดหลังส่วนลด
  const c = await page.evaluate(async () => { slipMatchCands_ = null; return (await loadSlipCandidates_(true)).find(x => x.code === '13S').amt; });
  check('จับคู่สลิปใช้ยอดหลังหักส่วนลด', c === 5 * P3 - 50, c);

  // P&L แยกสินค้า/สาขา
  const pl = await page.evaluate(async () => { const r = await computePLBreakdown_('2026-11'); return { p3: r.prod.p3.rev, b: (r.branches.find(x => x.code === '13S') || {}).rev }; });
  check('P&L: รายได้กุ้งตัดปากรวม = 8 × ราคา − 50', pl.p3 === 8 * P3 - 50, pl);
  check('P&L: รายได้สาขา 13S = 5 × ราคา − 50', pl.b === 5 * P3 - 50, pl);

  // ซ้อนกับส่งขาด: ส่วนลดคิดจากจำนวนที่ส่งจริง
  await page.evaluate(() => setShortQty_('13S', 'p3', '1', null));
  check('ส่งขาด 1 กก. → บิล = 4 × ราคา − 40', (await amt('13S')) === 4 * P3 - 40, await amt('13S'));
  await page.evaluate(() => setShortQty_('13S', 'p3', '', null));
  check('ยกเลิกส่งขาด → กลับเป็น −50', (await amt('13S')) === 5 * P3 - 50);

  // ซ้อนกับ billExtra: บวกกันได้ ไม่ทับกัน
  await page.evaluate(async () => { dayData = await writeDayFieldPath_(currentDate, ['billExtra', '13S'], -5); });
  check('billExtra −5 + ส่วนลด 50 → 5 × ราคา − 55 (ผ่าน helper ยอดบิลสาขา)', await page.evaluate(() => branchBillAmount(dayData.orders['13S'], currentDate, dayData, '13S') + Number(dayData.billExtra['13S']||0)) === 5 * P3 - 55);
  await page.evaluate(async () => { dayData = await writeDayFieldPath_(currentDate, ['billExtra', '13S'], 0); });

  // ค่าไม่ถูกต้อง / เกินราคา / สาขาปกติ → ปฏิเสธ ไม่เขียน
  for (const [lbl, code, v] of [['ติดลบ', '13S', '-1'], ['ไม่ใช่ตัวเลข', '13S', 'abc'], ['ทศนิยม 3 ตำแหน่ง', '13S', '0.005'], ['เกินราคาขาย', '13S', String(P3 + 1)]]) {
    await page.evaluate(() => { window.__writes = []; window.__toasts = []; });
    const ok = await page.evaluate(([c2, v2]) => setUnitDiscount_(c2, 'p3', v2, null), [code, v]);
    const nw = await page.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length);
    check(`${lbl} ("${v}") ถูกปฏิเสธ ไม่เขียน`, ok === false && nw === 0);
  }
  check('สินค้าที่สาขานี้ไม่ได้สั่ง/ไม่มีส่งจริง (p1) ถูกปฏิเสธ', await page.evaluate(() => setUnitDiscount_('13S', 'p1', '10', null)) === false);
  check('ค่าเดิมยังอยู่หลังถูกปฏิเสธ (10)', await page.evaluate(() => dayData.unitDiscount['13S'].p3) === 10);

  // กันลบเกินมูลค่าบรรทัด (ราคาขายเปลี่ยนทีหลังจนต่ำกว่าส่วนลด)
  const cap = await page.evaluate(iso => unitDiscountAmountFor_({ orders: { X: { p3: 5 } }, unitDiscount: { X: { p3: 9999 } }, shortQty: {}, noStock: { all: {}, branch: {} } }, 'X', { p3: 5 }, 'p3', iso), TODAY);
  check('ส่วนลดไม่เกินมูลค่าบรรทัด (ยอดบิลไม่ติดลบ)', cap === Math.round(5 * P3), cap);

  // ยกเลิก (ว่าง = 0)
  await page.evaluate(() => setUnitDiscount_('13S', 'p3', '', null));
  check('ใส่ว่าง = ยกเลิกส่วนลด → ยอดเต็ม', (await amt('13S')) === 5 * P3);

  // ราคาขายเสีย (ติดลบ/NaN) → ไม่หักส่วนลด ไม่ติดลบ/NaN
  const bad = await page.evaluate(iso => { const d = { orders: { X: { p3: 5 } }, unitDiscount: { X: { p3: 10 } }, shortQty: {}, noStock: { all: {}, branch: {} } }; const h = settings.priceHistory.p3; settings.priceHistory.p3 = [{ date: '2000-01-01', price: -50 }]; const a = unitDiscountAmountFor_(d, 'X', { p3: 5 }, 'p3', iso); settings.priceHistory.p3 = [{ date: '2000-01-01', price: NaN }]; const b = unitDiscountAmountFor_(d, 'X', { p3: 5 }, 'p3', iso); settings.priceHistory.p3 = h; return [a, b]; }, TODAY);
  check('ราคาขายเสีย (ติดลบ/NaN) → ส่วนลด 0 ไม่เพี้ยน', bad[0] === 0 && bad[1] === 0, bad);

  // สาขาปกติ (21) ตั้งส่วนลดได้แล้ว (เลิกจำกัดเฉพาะแยกส่ง): ช่องเปิดผ่านปุ่ม, ตั้ง/เพิ่ม/ลด/ยกเลิกได้, ยอดบิลตาม, Brand fee ไม่เปลี่ยน
  await page.evaluate(() => { document.getElementById('receipt-21').innerHTML = ''; toggleReceipt('21'); });
  await page.waitForSelector('#receipt-21 [data-discopen="21"]', { timeout: 5000 });
  await page.click('#receipt-21 [data-discopen="21"]');
  await page.waitForSelector('#receipt-21 [data-nsdisc="p3"]', { timeout: 5000 });
  check('สาขาปกติ: กดปุ่ม ➕ ส่วนลด แล้วช่องส่วนลดโผล่', (await page.locator('#receipt-21 [data-nsdisc="p3"]').count()) === 1);
  await page.evaluate(() => { window.__writes = []; });
  check('สาขาปกติ: ตั้ง 10 ได้ → ยอด 3 × ราคา − 30', (await page.evaluate(() => setUnitDiscount_('21', 'p3', '10', null))) === true && (await amt('21')) === 3 * P3 - 30);
  check('สาขาปกติ: เขียนช่องเดียว unitDiscount.21.p3', JSON.stringify(await page.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-11-16').map(x => x.op + ' ' + JSON.stringify(x.path)))) === JSON.stringify(['patchField ["unitDiscount","21","p3"]']));
  check('สาขาปกติ: เพิ่ม (10→20) ได้', (await page.evaluate(() => setUnitDiscount_('21', 'p3', '20', null))) === true && (await amt('21')) === 3 * P3 - 60);
  check('สาขาปกติ: ลดลง (20→4) ได้', (await page.evaluate(() => setUnitDiscount_('21', 'p3', '4', null))) === true && (await amt('21')) === 3 * P3 - 12);
  check('สาขาปกติ: Brand fee ไม่เปลี่ยนเพราะส่วนลด (นับ p3 = 3 กก.)', (await page.evaluate(() => computeFeeTotals(dayData.orders, dayData).p3)) === 3);
  await page.evaluate(() => { document.getElementById('receipt-21').innerHTML = ''; toggleReceipt('21'); });
  await page.waitForSelector('#receipt-21 [data-nsdisc="p3"]', { timeout: 5000 });
  check('สาขาปกติที่มีส่วนลดค้าง: ช่องส่วนลดโผล่ให้เห็นเลย (ไม่ซ่อนหลังปุ่ม)', (await page.locator('#receipt-21 [data-discopen]').count()) === 0);
  check('สาขาปกติ: ยกเลิก (→0) ได้', (await page.evaluate(() => setUnitDiscount_('21', 'p3', '', null))) === true && (await amt('21')) === 3 * P3);

  // เดือนปิด → บล็อก
  await page.evaluate(() => { closedMonths_ = { '2026-11': true }; window.__writes = []; window.__toasts = []; });
  const okM = await page.evaluate(() => setUnitDiscount_('13S', 'p3', '10', null));
  const rM = await page.evaluate(() => ({ w: window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length, t: window.__toasts.join('|') }));
  check('เดือนปิดแล้ว → บล็อก ไม่เขียน', okM === false && rM.w === 0 && /ปิดแล้ว/.test(rM.t), rM);
  await page.evaluate(() => { closedMonths_ = {}; });

  // อีกเครื่องติ๊กจ่ายระหว่างเขียน → ย้อนค่า
  await page.evaluate(() => {
    const orig = window.storage.patchField.bind(window.storage);
    window.storage.patchField = async (k, p, v) => {
      const r = await orig(k, p, v);
      if (k === 'day:2026-11-16' && p[0] === 'unitDiscount' && v > 0) {
        window.__store[k].billingPaid = { '13S': { paid: true, paidDate: '2026-11-16' } };
        return { key: k, value: JSON.stringify(window.__store[k]), shared: false };
      }
      return r;
    };
  });
  const okR = await page.evaluate(() => setUnitDiscount_('13S', 'p3', '10', null));
  const stored = await page.evaluate(() => (window.__store['day:2026-11-16'].unitDiscount || {})['13S']);
  check('เพิ่งถูกติ๊กจ่ายระหว่างเขียน → ย้อนเป็น 0 + คืน false', okR === false && (!stored || !stored.p3), stored);
  await page.close();

  // บิลจ่ายแล้วถูกบล็อก
  const page2 = await openApp(browser, { store: seed(true), date: TODAY });
  await page2.evaluate(async () => { window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); }; await switchTab('billing'); window.__writes = []; });
  const ok2 = await page2.evaluate(() => setUnitDiscount_('13S', 'p3', '10', null));
  const r2 = await page2.evaluate(() => ({ w: window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length, t: window.__toasts.join('|') }));
  check('บิลที่ติ๊กจ่ายแล้ว → บล็อก ไม่เขียน', ok2 === false && r2.w === 0 && /ติ๊กจ่ายแล้ว/.test(r2.t), r2);
  await page2.close();

  // วันเก่าไม่มีฟิลด์ unitDiscount → ไม่พัง ยอดเดิม
  const page3 = await openApp(browser, { store: seed(false), date: TODAY });
  await page3.evaluate(async () => { await switchTab('billing'); });
  const old = await page3.evaluate(() => ({ has: typeof dayData.unitDiscount === 'object', amt: branchBillAmount(dayData.orders['13S'], currentDate, dayData, '13S'), p: priceOnDate('p3', currentDate) }));
  check('วันเก่า (ไม่มีฟิลด์) → ได้ {} และยอดเดิม', old.has && old.amt === 5 * old.p, old);
  await page3.close();
  await finish(browser);
})();
