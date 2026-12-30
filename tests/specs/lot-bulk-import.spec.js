const path = require('path');
const fs = require('fs');
const { launch, openApp, makeChecker } = require('../helpers');

// 📥 นำเข้าบิลล็อตเป็นก้อน: ดูก่อนบันทึก → กดบันทึกเอง; ล็อตเหมือนฟอร์มปกติ (draws:[]), บิลซ้ำข้าม, ยอดไม่ตรง/ผู้ขายไม่มี = ไม่บันทึก
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const T = '2026-12-21';
const L = (d, items, ship, total) => `${d} | ผู้ขาย=ตลาดทะเลไทย | หมายเหตุผู้ขาย=เจ้ตุ้ม | ${items} | ค่าส่ง=${ship} | จ่ายให้=ขนส่ง | หมายเหตุ=ขุนพล(พี่เบียร์) | รวม=${total}`;
const DEC = [
  L('2026-12-01', 'นางรม=20@180 | ปู=25@130 | เชอรี่=10@110', 250, 8200),
  L('2026-12-03', 'นางรม=15@180 | ปู=20@130', 200, 5500),
  L('2026-12-04', 'นางรม=30@180 | ปู=40@130 | เชอรี่=20@110', 400, 13200),
  L('2026-12-07', 'นางรม=15@180', 100, 2800),
  L('2026-12-08', 'นางรม=15@180 | ปู=25@130 | เชอรี่=10@110', 200, 7250),
  L('2026-12-10', 'นางรม=20@180 | ปู=20@130 | เชอรี่=10@110', 300, 7600),
  L('2026-12-11', 'นางรม=15@180 | ปู=15@130', 200, 4850),
].join('\n');

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const open = async (store) => {
    const page = await openApp(browser, { store, date: T, viewport: { width: 420, height: 1400 } });
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    await page.evaluate(async () => {
      settings.purchaseSellers = Array.from(new Set([...(settings.purchaseSellers || []), 'ตลาดทะเลไทย', 'ขนส่ง']));
      rawLotsCache_ = null; lotProductBillsCache_ = null; lotTransportBillsCache_ = null;
      await switchTab('purchase'); purchHubSet_('t-lot', { noScroll: true });
      const h = [...document.querySelectorAll('#panel-purchase h3')].find(x => x.textContent.includes('นำเข้าบิลล็อต'));
      if (h && h.nextElementSibling && h.nextElementSibling.classList.contains('collapsed')) h.click();
    });
    await page.waitForTimeout(400);
    return page;
  };
  const preview = async (page, text) => {
    await page.fill('#lotImportText', text);
    await page.click('#lotImportPreviewBtn');
    await page.waitForTimeout(300);
  };

  // 1) 7 บิล ธ.ค. ดูก่อน → ยังไม่เขียนอะไร → กดบันทึก → ล็อต/บิลครบ ยอดตรง ฿49,400
  {
    const page = await open({});
    await preview(page, DEC);
    const pv = await page.evaluate(() => ({
      ok: document.querySelectorAll('[data-lotimp="ok"]').length,
      btn: document.getElementById('lotImportSaveBtn').textContent,
      shown: document.getElementById('lotImportSaveBtn').style.display !== 'none',
      writes: window.__writes.length
    }));
    check('1 preview: 7 ready bills, save button shows ฿49,400, no writes yet', pv.ok === 7 && pv.shown && pv.btn.includes('49,400') && pv.writes === 0, pv);
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    const card = await page.$('#purchSecLotImport');
    if (card) await card.screenshot({ path: path.join(SHOT_DIR, 'lot-bulk-import-420.png') });
    await page.click('#lotImportSaveBtn');
    await page.waitForFunction(() => document.getElementById('lotImportSaveBtn').style.display === 'none', null, { timeout: 10000 });
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => {
      const st = window.__store;
      return {
        lots: window.__allLots(), lp: st.lotProductBills || [], lt: st.lotTransportBills || [],
        sets: window.__writes.filter(w => (w.key.startsWith('rawLots') || ['lotProductBills', 'lotTransportBills'].includes(w.key)) && w.op === 'set').length,
        text: document.getElementById('lotImportText').value
      };
    });
    const lpSum = s.lp.reduce((a, b) => a + b.amount, 0), ltSum = s.lt.reduce((a, b) => a + b.amount, 0);
    check('1 saved: 17 lots, 7 product bills (47,750), 7 transport bills (1,650)', s.lots.length === 17 && s.lp.length === 7 && s.lt.length === 7 && lpSum === 47750 && ltSum === 1650, { lots: s.lots.length, lpSum, ltSum });
    check('1 every lot: draws [] (no auto cost), seller/note/payee as given', s.lots.every(l => Array.isArray(l.draws) && l.draws.length === 0 && l.seller === 'ตลาดทะเลไทย' && l.sellerNote === 'เจ้ตุ้ม' && l.note.startsWith('ขุนพล(พี่เบียร์)')), s.lots[0]);
    check('1 lots by product: p7 130 / p4 145 / p6 50 kg', [['p7', 130], ['p4', 145], ['p6', 50]].every(([p, q]) => s.lots.filter(l => l.productId === p).reduce((a, l) => a + l.qtyTotal, 0) === q));
    check('1 bills unpaid, payee ขนส่ง, extra shares sum = ship per bill', s.lp.every(b => b.paid === false) && s.lt.every(b => b.paid === false && b.payee === 'ขนส่ง') &&
      s.lt.every(t => Math.abs(s.lots.filter(l => l.billId === t.billId).reduce((a, l) => a + l.extra, 0) - t.amount) < 0.05));
    check('1 patch-only writes (no whole-array set), textarea cleared', s.sets === 0 && s.text === '', s.sets);

    // 2) วางซ้ำทั้งก้อน → ทุกบิลขึ้น "ซ้ำ — ข้าม" ไม่มีปุ่มบันทึก
    await preview(page, DEC);
    const d = await page.evaluate(() => ({ dup: document.querySelectorAll('[data-lotimp="dup"]').length, shown: document.getElementById('lotImportSaveBtn').style.display !== 'none' }));
    check('2 re-paste: all 7 marked duplicate, no save button', d.dup === 7 && !d.shown, d);
    await page.close();
  }

  // 3) ข้อผิดพลาด: ยอดรวมไม่ตรง / ผู้ขายไม่มีในตั้งค่า / วันที่ผิด / สินค้าไม่รู้จัก → ไม่พร้อม; บรรทัดดีบันทึกได้; แก้ข้อความแล้วปุ่มหาย
  {
    const page = await open({});
    const bad = [
      L('2026-12-01', 'นางรม=20@180', 250, 9999),
      '2026-12-02 | ผู้ขาย=ไม่มีจริง | ปู=1@130',
      '2026-13-40 | ผู้ขาย=ตลาดทะเลไทย | ปู=1@130',
      '2026-12-05 | ผู้ขาย=ตลาดทะเลไทย | ปลาทู=1@50',
      '# บรรทัดหมายเหตุ ข้าม',
      '5/12/2569 | ผู้ขาย=ตลาดทะเลไทย | p4=2@130 | รวม=260',
    ].join('\n');
    await preview(page, bad);
    const r = await page.evaluate(() => ({ html: [...document.querySelectorAll('.lotimp-bill')].map(x=>x.dataset.lotimp+':'+x.textContent.replace(/\s+/g,' ').slice(0,160)), err: document.querySelectorAll('[data-lotimp="err"]').length, ok: document.querySelectorAll('[data-lotimp="ok"]').length, btn: document.getElementById('lotImportSaveBtn').textContent }));
    check('3 4 bad lines flagged, 1 good (Thai B.E. date 5/12/2569)', r.err === 4 && r.ok === 1 && r.btn.includes('1 บิล'), r);
    await page.fill('#lotImportText', bad + '\n');
    const hidden = await page.evaluate(() => document.getElementById('lotImportSaveBtn').style.display === 'none');
    check('3 editing text after preview hides save button', hidden);
    await preview(page, bad);
    await page.click('#lotImportSaveBtn');
    await page.waitForFunction(() => document.getElementById('lotImportSaveBtn').style.display === 'none', null, { timeout: 10000 });
    await page.waitForTimeout(200);
    const s = await page.evaluate(() => window.__allLots());
    check('3 only the good bill saved (buyDate 2026-12-05, p4 2kg)', s.length === 1 && s[0].buyDate === '2026-12-05' && s[0].productId === 'p4' && s[0].qtyTotal === 2, s);
    await page.close();
  }

  // 4) ฟอร์มปกติ "เพิ่มล็อตใหม่" ยังบันทึกเหมือนเดิม (ผ่านแกนเดียวกัน)
  {
    const page = await open({});
    await page.evaluate(async () => {
      document.getElementById('lotSeller').value = 'ตลาดทะเลไทย';
      document.getElementById('lotBuyDate').value = '2026-12-20';
      lotFormRows = [{ rid: 99, productId: 'p6', qty: '10', price: '110' }];
      document.getElementById('lotTransportTotal').value = '50';
      await addLot();
    });
    const s = await page.evaluate(() => ({ lots: window.__allLots(), lp: window.__store.lotProductBills || [], lt: window.__store.lotTransportBills || [] }));
    check('4 manual add still works: 1 lot draws [], bill 1,100, transport 50', s.lots.length === 1 && s.lots[0].draws.length === 0 && s.lots[0].extra === 50 && s.lp[0].amount === 1100 && s.lt[0].amount === 50, s);
    await page.close();
  }
  // 5) ชื่อในตั้งค่ามีอีโมจิ: พิมพ์ไม่มีอีโมจิก็ตรง + บรรทัด "ทุกบิล" ใช้กับทุกบรรทัด → บันทึกเป็นชื่อเต็มตามตั้งค่า
  {
    const page = await open({});
    await page.evaluate(() => { settings.purchaseSellers = ['ตลาดทะเลไทย📦', 'ขนส่ง🛻', 'ปู1', 'ปู1🦀']; });
    await preview(page, ['ทุกบิล | ผู้ขาย=ตลาดทะเลไทย | หมายเหตุผู้ขาย=เจ้ตุ้ม | จ่ายให้=ขนส่ง | หมายเหตุ=ขุนพล',
      '2026-12-01 | นางรม=20@180 | ค่าส่ง=250 | รวม=3850',
      '2026-12-03 | ผู้ขาย=ตลาดทะเลไทย📦 | ปู=20@130 | รวม=2600',
      '2026-12-04 | ผู้ขาย=ปู1🦀 | ปู=1@130',
      '2026-12-05 | ผู้ขาย=ปู 1 | ปู=1@130'].join('\n'));
    const r = await page.evaluate(() => ({ ok: document.querySelectorAll('[data-lotimp="ok"]').length, err: [...document.querySelectorAll('[data-lotimp="err"] .lotimp-msg')].map(x => x.textContent) }));
    check('5 header + emoji-less names: 3 ok, ambiguous "ปู 1" flagged', r.ok === 3 && r.err.length === 1 && r.err[0].includes('หลายชื่อ'), r);
    await page.click('#lotImportSaveBtn');
    await page.waitForFunction(() => document.getElementById('lotImportSaveBtn').style.display === 'none', null, { timeout: 10000 });
    await page.waitForTimeout(200);
    const s = await page.evaluate(() => ({ lots: window.__allLots(), lt: window.__store.lotTransportBills || [] }));
    const l1 = s.lots.find(l => l.buyDate === '2026-12-01');
    check('5 saved with full names from settings', l1 && l1.seller === 'ตลาดทะเลไทย📦' && l1.sellerNote === 'เจ้ตุ้ม' && l1.note.startsWith('ขุนพล') && s.lt[0].payee === 'ขนส่ง🛻' && s.lots.find(l => l.buyDate === '2026-12-04').seller === 'ปู1🦀', { l1, lt: s.lt[0] });
    // 6) ปุ่มใส่ตัวอย่าง: ใส่บรรทัด ทุกบิล ด้วยชื่อจริง, ดูก่อนแล้วไม่มีบิลให้บันทึก (บรรทัดตัวอย่างเป็น #)
    await page.evaluate(() => { document.getElementById('lotSeller').innerHTML = '<option>ตลาดทะเลไทย📦</option>'; document.getElementById('lotSeller').value = 'ตลาดทะเลไทย📦'; });
    await page.fill('#lotImportText', '');
    await page.click('#lotImportTplBtn');
    const tv = await page.inputValue('#lotImportText');
    check('6 template starts with ทุกบิล | ผู้ขาย=ตลาดทะเลไทย📦 and example is commented', tv.startsWith('ทุกบิล | ผู้ขาย=ตลาดทะเลไทย📦') && /\n# ตัวอย่าง/.test(tv), tv);
    await page.click('#lotImportPreviewBtn'); await page.waitForTimeout(300);
    const none = await page.evaluate(() => document.getElementById('lotImportSaveBtn').style.display === 'none');
    check('6 template alone saves nothing', none);
    await page.close();
  }
  await finish(browser);
})();
