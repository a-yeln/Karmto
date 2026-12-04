const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// ราคาขายพิเศษต่อหน่วย (day.unitPrice[code][pid]) — กุ้งตัดปาก (p3) สาขาแยกส่ง วันนั้นวันเดียว
// เคสจริง: สาขาแยกส่งสั่งส่วนตัวตอนบ่าย ไปซื้อร้านอื่นให้ → บิลโชว์ราคาจริง (ปกติ+10) แล้วหักส่วนลด 10/กก. = ยอดเท่าราคาปกติ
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
  const SP = P3 + 10;
  const amt = c => page.evaluate(c => branchBillAmount(dayData.orders[c], currentDate, dayData, c), c);
  const wr = () => page.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').map(x => x.op + ' ' + JSON.stringify(x.path)));
  const settingsBefore = await page.evaluate(() => JSON.stringify(window.__store.settings || null));
  const ordersBefore = await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders));

  // ช่องกรอกอยู่หลังปุ่ม
  await page.click('[data-viewbill="13S"]');
  await page.waitForSelector('#receipt-13S [data-discopen="13S"]', { timeout: 5000 });
  check('ก่อนกดปุ่ม: ไม่มีช่องราคาพิเศษ/ส่วนลด', (await page.locator('#receipt-13S [data-nsprice]').count()) === 0 && (await page.locator('#receipt-13S [data-nsdisc]').count()) === 0);
  await page.click('#receipt-13S [data-discopen="13S"]');
  await page.waitForSelector('#receipt-13S [data-nsprice="p3"]', { timeout: 5000 });
  check('กดปุ่มแล้วเห็นทั้งช่องราคาพิเศษและช่องส่วนลด', (await page.locator('#receipt-13S [data-nsprice="p3"]').count()) === 1 && (await page.locator('#receipt-13S [data-nsdisc="p3"]').count()) === 1);

  // ตั้งราคาพิเศษผ่านช่องในบิล
  await page.evaluate(() => { window.__writes = []; });
  await page.fill('#receipt-13S [data-nsprice="p3"]', String(SP));
  await page.dispatchEvent('#receipt-13S [data-nsprice="p3"]', 'change');
  await page.waitForFunction(sp => dayData.unitPrice['13S'] && dayData.unitPrice['13S'].p3 === sp && !noStockBusy_, SP, { timeout: 8000 });
  const w = await wr();
  check('เขียนแบบ patch ช่องเดียว unitPrice.13S.p3 (ไม่มี set ทั้งก้อน)', w.length === 1 && w[0] === 'patchField ["unitPrice","13S","p3"]', w);
  check('ราคากลาง/ตั้งค่าไม่ถูกแตะ', (await page.evaluate(() => JSON.stringify(window.__store.settings || null))) === settingsBefore);
  check('ราคากลางของวัน (priceOnDate) ไม่เปลี่ยน', (await page.evaluate(() => priceOnDate('p3', currentDate))) === P3);
  check('ออเดอร์ไม่ถูกแก้', (await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders))) === ordersBefore);
  check('บิล 13S = 5 × ราคาพิเศษ', (await amt('13S')) === 5 * SP, await amt('13S'));
  check('สาขา 21 ไม่กระทบ (ใช้ราคากลาง)', (await amt('21')) === 3 * P3);

  // ใส่ส่วนลด 10 ต่อ → ยอด = 5 × ราคาปกติ
  await page.waitForSelector('#receipt-13S [data-nsdisc="p3"]', { timeout: 5000 });
  await page.fill('#receipt-13S [data-nsdisc="p3"]', '10');
  await page.dispatchEvent('#receipt-13S [data-nsdisc="p3"]', 'change');
  await page.waitForFunction(() => dayData.unitDiscount['13S'] && dayData.unitDiscount['13S'].p3 === 10 && !noStockBusy_, null, { timeout: 8000 });
  check('ราคาพิเศษ + ส่วนลด 10/กก. → ยอด = 5 × ราคาปกติ', (await amt('13S')) === 5 * P3, await amt('13S'));
  const rc = await page.evaluate(() => { const r = computeReceiptData('13S'); return { total: r.total, items: r.items.map(i => (i.p ? i.p.id : i.name) + ':' + i.qty + ':' + (i.price == null ? '' : i.price) + ':' + i.amount + (i.discount ? ':disc' : '')) }; });
  check('ใบบิล: บรรทัดสินค้าโชว์ราคาพิเศษเต็ม + บรรทัดส่วนลด −50', rc.items.includes('p3:5:' + SP + ':' + 5 * SP) && rc.items.some(x => /^p3:5::-50:disc$/.test(x) || /^p3:5:.*:-50:disc$/.test(x)) && rc.total === 5 * P3, rc);
  const clip = await (async () => {
    await page.evaluate(() => { window.__clip = null; navigator.clipboard.writeText = async t => { window.__clip = t; }; });
    await page.click('[data-copybill="13S"]');
    await page.waitForFunction(() => window.__clip, null, { timeout: 3000 });
    return page.evaluate(() => window.__clip);
  })();
  check('ข้อความคัดลอก: มีราคาพิเศษและบรรทัดส่วนลด', clip.includes(String(SP)) && /ส่วนลด กุ้งตัดปาก\s+10 บาท\/กก\. x 5 = -50/.test(clip), clip);
  await page.screenshot({ path: path.join(SHOT_DIR, 'unit-price-bill.png'), clip: await page.evaluate(() => { const r = document.getElementById('bb-13S').getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top + scrollY), width: 420, height: Math.min(1100, Math.max(300, r.height)) }; }) }).catch(() => {});
  check('ไม่ล้นจอ 420px', await page.evaluate(() => document.documentElement.scrollWidth <= 420));

  // fee / จำนวน ไม่เปลี่ยน
  const f = await page.evaluate(() => ({ fee: computeFeeTotals(dayData.orders, dayData).p3, all: shippedTotals_(dayData, currentDate).p3 }));
  check('Brand fee นับเฉพาะสาขาปกติ (3) และจำนวนรวมนับ 5 กก. ของ 13S (8)', f.fee === 3 && f.all === 8, f);

  // สลิป + P&L ใช้ยอดหลังหัก
  const c = await page.evaluate(async () => { slipMatchCands_ = null; return (await loadSlipCandidates_(true)).find(x => x.code === '13S').amt; });
  check('จับคู่สลิปใช้ยอดบิลหลังราคาพิเศษ+ส่วนลด', c === 5 * P3, c);
  const pl = await page.evaluate(async () => { const r = await computePLBreakdown_('2026-11'); return { p3: r.prod.p3.rev, b: (r.branches.find(x => x.code === '13S') || {}).rev }; });
  check('P&L แยกสินค้า/สาขา: รายได้ 13S = ยอดบิลหลังราคาพิเศษ+ส่วนลด และ p3 รวม = 5×ราคาปกติ + 3×ราคาปกติ', pl.b === 5 * P3 && pl.p3 === 8 * P3, pl);

  // การ์ด "ไม่มีสินค้าวันนี้": ยอด "หักจากบิลรวม" ต้องมาจากสาขาที่ส่งขาดจริงเท่านั้น — ราคาพิเศษ/ส่วนลดของ 13S ห้ามเพี้ยนเป็นยอดตัด
  const cutTxt = async (shortQty, disc) => page.evaluate(({ shortQty, disc }) => {
    const sv = { s: dayData.shortQty, d: dayData.unitDiscount };
    dayData.shortQty = shortQty; dayData.unitDiscount = disc;
    renderNoStockCard_();
    const t = (document.querySelector('[data-nostocksum]') || {}).textContent || '';
    const m = t.match(/หักจากบิลรวม\s*(-?)฿([\d,]+)/);
    dayData.shortQty = sv.s; dayData.unitDiscount = sv.d; renderNoStockCard_();
    return m ? (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, '')) : null;
  }, { shortQty, disc });
  check('การ์ดไม่มีสินค้า: 21 ส่งขาด 1 กก. + 13S มีราคาพิเศษ+ส่วนลด → ตัดจากบิล = 1 × ราคาปกติ (13S ไม่ถูกนับ)', (await cutTxt({ '21': { p3: 1 } }, { '13S': { p3: 10 } })) === P3, await cutTxt({ '21': { p3: 1 } }, { '13S': { p3: 10 } }));
  check('การ์ดไม่มีสินค้า: 13S มีแค่ราคาพิเศษ (ไม่มีส่วนลด) → ตัดจากบิลไม่ติดลบ/เพี้ยน', (await cutTxt({ '21': { p3: 1 } }, {})) === P3);
  check('การ์ดไม่มีสินค้า: 13S ส่งขาด 2 กก. ที่ราคาพิเศษ → ตัด = 2 × ราคาพิเศษ', (await cutTxt({ '13S': { p3: 2 } }, {})) === 2 * SP, await cutTxt({ '13S': { p3: 2 } }, {}));

  // ค่าไม่ถูกต้อง ปฏิเสธ ไม่เขียน
  for (const [lbl, v] of [['ติดลบ', '-1'], ['ไม่ใช่ตัวเลข', 'abc'], ['ทศนิยม 3 ตำแหน่ง', '280.005'], ['เกิน 2 เท่าของราคาปกติ', String(P3 * 2 + 1)]]) {
    await page.evaluate(() => { window.__writes = []; });
    const ok = await page.evaluate(v => setUnitPrice_('13S', 'p3', v, null), v);
    check(`ราคา ${lbl} ถูกปฏิเสธ ไม่เขียน`, ok === false && (await wr()).length === 0);
  }
  check('สินค้าอื่นนอกรายการ (p1) ถูกปฏิเสธ', (await page.evaluate(() => setUnitPrice_('13S', 'p1', '100', null))) === false);
  check('ค่าเดิมยังอยู่หลังถูกปฏิเสธ', (await page.evaluate(() => dayData.unitPrice['13S'].p3)) === SP);
  check('สาขาปกติ (21) ตั้งราคาพิเศษไม่ได้', (await page.evaluate(() => setUnitPrice_('21', 'p3', '300', null))) === false && (await amt('21')) === 3 * P3);

  // ราคาต่ำกว่าส่วนลดที่ใส่ไว้ → ปฏิเสธ
  check('ราคาพิเศษต่ำกว่าส่วนลดที่ใส่ไว้ (5 < 10) ถูกปฏิเสธ', (await page.evaluate(() => setUnitPrice_('13S', 'p3', '5', null))) === false && (await page.evaluate(() => dayData.unitPrice['13S'].p3)) === SP);
  // เคลียร์ส่วนลดก่อนแล้วลบราคาพิเศษ → กลับราคาปกติ
  check('ยกเลิกส่วนลดได้', (await page.evaluate(() => setUnitDiscount_('13S', 'p3', '', null))) === true);
  check('ส่วนลดเกินราคาพิเศษ (ราคา SP, ลด SP+1) ถูกปฏิเสธ', (await page.evaluate(sp => setUnitDiscount_('13S', 'p3', String(sp + 1), null), SP)) === false);
  check('ลบราคาพิเศษ (ว่าง) → กลับราคาปกติ ยอด 5 × ราคาปกติ', (await page.evaluate(() => setUnitPrice_('13S', 'p3', '', null))) === true && (await amt('13S')) === 5 * P3);

  // ราคาพิเศษค้างบนสาขาที่ไม่ใช่แยกส่ง (เอาติ๊กแยกส่งออกทีหลัง): เห็น + ยกเลิกได้ ตั้งใหม่ไม่ได้
  await page.evaluate(sp => { dayData.unitPrice['21'] = { p3: sp }; }, SP);
  check('สาขาปกติที่มีราคาพิเศษค้าง: ยอดบิลยังคิดตามราคานั้น (ไม่เปลี่ยนเงียบ)', (await amt('21')) === 3 * SP);
  await page.evaluate(() => { document.getElementById('receipt-21').innerHTML = ''; toggleReceipt('21'); });
  await page.waitForSelector('#receipt-21 [data-nsprice="p3"]', { timeout: 5000 });
  check('สาขาปกติที่มีราคาพิเศษค้าง: ช่องโผล่ให้เห็นเลย (ไม่ซ่อนหลังปุ่ม)', (await page.locator('#receipt-21 [data-nsprice="p3"]').count()) === 1 && (await page.locator('#receipt-21 [data-discopen]').count()) === 0);
  await page.evaluate(() => { window.__store['day:2026-11-16'].unitPrice = { '21': { p3: dayData.unitPrice['21'].p3 } }; });
  check('สาขาปกติ: ตั้งราคาใหม่ถูกปฏิเสธ', (await page.evaluate(() => setUnitPrice_('21', 'p3', '300', null))) === false);
  check('สาขาปกติ: ยกเลิกราคาพิเศษที่ค้างได้', (await page.evaluate(() => setUnitPrice_('21', 'p3', '', null))) === true && (await amt('21')) === 3 * P3);

  // เดือนปิด → บล็อก
  await page.evaluate(() => { closedMonths_ = { '2026-11': true }; window.__writes = []; window.__toasts = []; });
  const okM = await page.evaluate(sp => setUnitPrice_('13S', 'p3', String(sp), null), SP);
  const rM = await page.evaluate(() => ({ w: window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length, t: window.__toasts.join('|') }));
  check('เดือนปิดแล้ว → บล็อก ไม่เขียน', okM === false && rM.w === 0 && /ปิดแล้ว/.test(rM.t), rM);
  await page.evaluate(() => { closedMonths_ = {}; });

  // อีกเครื่องติ๊กจ่ายระหว่างเขียน → ย้อนค่า
  await page.evaluate(() => {
    const orig = window.storage.patchField.bind(window.storage);
    window.storage.patchField = async (k, p, v) => {
      const r = await orig(k, p, v);
      if (k === 'day:2026-11-16' && p[0] === 'unitPrice' && v > 0) {
        window.__store[k].billingPaid = { '13S': { paid: true, paidDate: '2026-11-16' } };
        return { key: k, value: JSON.stringify(window.__store[k]), shared: false };
      }
      return r;
    };
  });
  const okR = await page.evaluate(sp => setUnitPrice_('13S', 'p3', String(sp), null), SP);
  const stored = await page.evaluate(() => (window.__store['day:2026-11-16'].unitPrice || {})['13S']);
  check('เพิ่งถูกติ๊กจ่ายระหว่างเขียน → ย้อนเป็น 0 + คืน false', okR === false && (!stored || !stored.p3), stored);
  await page.close();

  // บิลจ่ายแล้วถูกบล็อก
  const page2 = await openApp(browser, { store: seed(true), date: TODAY });
  await page2.evaluate(async () => { window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); }; await switchTab('billing'); window.__writes = []; });
  const ok2 = await page2.evaluate(sp => setUnitPrice_('13S', 'p3', String(sp), null), SP);
  const r2 = await page2.evaluate(() => ({ w: window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length, t: window.__toasts.join('|') }));
  check('บิลที่ติ๊กจ่ายแล้ว → บล็อก ไม่เขียน', ok2 === false && r2.w === 0 && /ติ๊กจ่ายแล้ว/.test(r2.t), r2);
  await page2.close();

  // วันเก่าไม่มีฟิลด์ unitPrice → ไม่พัง ยอดเดิม
  const page3 = await openApp(browser, { store: seed(false), date: TODAY });
  await page3.evaluate(async () => { await switchTab('billing'); });
  const old = await page3.evaluate(() => ({ has: typeof dayData.unitPrice === 'object', amt: branchBillAmount(dayData.orders['13S'], currentDate, dayData, '13S'), p: priceOnDate('p3', currentDate), noD: branchBillAmount(dayData.orders['13S'], currentDate) }));
  check('วันเก่า (ไม่มีฟิลด์) → ได้ {} และยอดเดิม; เรียกไม่ส่ง d/code ใช้ราคากลาง', old.has && old.amt === 5 * old.p && old.noD === 5 * old.p, old);
  await page3.close();
  await finish(browser);
})();
