const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// บิลรวมสาขา (ปกติ + แยกส่ง): แสดงผลบนออเดอร์ 2 รหัสเดิม — ยอด = ผลบวกบิลเดิม 2 ใบเป๊ะ, Brand fee ไม่เปลี่ยน, ไม่เขียน/ไม่ย้ายออเดอร์
// + ตารางจำนวนสินค้ารายวัน/เดือน/ปีของสาขา
const T = '2026-12-26';
const SHOT = process.env.SHOT_DIR;
const seed = () => ({
  rawLots: [],
  'day:2025-12-30': mkDay({ orders: { '16': { p3: 4 } } }),
  'day:2026-11-30': mkDay({ orders: { '16': { p3: 6 }, '16T': { p3: 2 } }, shortQty: { '16': { p3: 1 } } }),
  'day:2026-12-25': mkDay({ orders: { '16': { p3: 8, p1: 2 } } }),
  ['day:' + T]: mkDay({
    orders: { '02': { p6: 1 }, '16': { p3: 10, p1: 3 }, '16T': { p3: 5 }, '13': { p1: 4, p3: 7, custom: [{ name: 'ซอส', qty: 2, price: 30 }] }, '13S': { p1: 2, p3: 3, p7: 5 } },
    unitPrice: { '13S': { p1: 250 } }, unitDiscount: { '13': { p3: 5 }, '13S': { p3: 5 } }, billDiscount: { '13': { type: 'pct', value: 10 } },
    billExtra: { '13': -20, '13S': 50 }, shortQty: { '13': { p1: 1 } },
    billNote: { '16T': 'ของเพิ่ม' }, billNoteShowOnBill: { '16T': true },
  }),
});

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: seed(), date: T });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => {
    settings.branches = settings.branches.filter(b => b.code !== '16S');
    settings.branches.push({ code: '16T', area: '', label: 'สาขา 16(แยกส่ง)', separate: true, billName: '', billAddr: '', billTax: '' });
    populateDashBranchSelect();
    window.__writes = [];
  });

  const m = await page.evaluate(iso => {
    const one = codes => {
      const r = computePairReceiptData_(codes, iso, dayData), a = codes.map(c => computeReceiptData(c, iso, dayData));
      return { sub: r.subtotal, extra: r.extra, total: r.total, sumLines: r.items.reduce((s, i) => s + i.amount, 0) - r.parts.reduce((s, x) => s + x.billDiscAmt, 0),
        wantSub: a[0].subtotal + a[1].subtotal, wantTotal: a[0].total + a[1].total,
        items: r.items.map(i => [i.p ? i.p.id : i.name, i.qty, i.amount, i.shortLine ? 'short' : '']), no: r.billNo, disc: r.discLines.map(x => [x.kind, x.qty || 0, x.amount]), wantDisc: a.flatMap(x => x.discLines).reduce((s, x) => s + x.amount, 0), notes: r.claimNotes };
    };
    return { c16: pairBillCodes_(dayData, '16'), c16T: pairBillCodes_(dayData, '16T'), c13: pairBillCodes_(dayData, '13'), c02: pairBillCodes_(dayData, '02'),
      r16: one(['16', '16T']), r13: one(['13', '13S']), fee: computeFeeTotals(dayData.orders, dayData), all: computeTotals(dayData.orders), p3: priceOnDate('p3', iso), p1: priceOnDate('p1', iso) };
  }, T);
  check('จับคู่ 16+16T เปิดจากฝั่งไหนก็ได้, 13+13S ได้, 02 ไม่มีคู่', m.c16.join() === '16,16T' && m.c16T.join() === '16,16T' && m.c13.join() === '13,13S' && m.c02.length === 0, m);
  check('16: กุ้งตัดปาก 10+5=15 บรรทัดเดียว ยอด = 15×ราคา', JSON.stringify(m.r16.items) === JSON.stringify([['p1', 3, 3 * m.p1, ''], ['p3', 15, 15 * m.p3, '']]), m.r16.items);
  check('16: ยอดรวม = บิล 2 ใบบวกกัน + เลขบิล/หมายเหตุครบ', m.r16.total === m.r16.wantTotal && m.r16.sub === m.r16.wantSub && m.r16.no === '26122616' && m.r16.notes.join() === 'ของเพิ่ม', m.r16);
  check('13+13S (ราคาพิเศษ/ลด/ขาด/ชดเชยเงิน): ยอดยังเท่าบิล 2 ใบ และผลรวมบรรทัดตรงผลรวมย่อย', m.r13.total === m.r13.wantTotal && m.r13.sub === m.r13.wantSub && m.r13.sumLines === m.r13.sub && m.r13.extra === 30, m.r13);
  check('13+13S: กุ้งแช่คนละราคา = แยกบรรทัด, กุ้งตัดปากลดเท่ากัน = 10 บรรทัดเดียว', m.r13.items.filter(i => i[0] === 'p1').map(i => i[1]).join() === '3,1,2' && m.r13.items.filter(i => i[0] === 'p3').map(i => i[1]).join() === '10', m.r13.items);
  check('13+13S: ส่วนลดต่อหน่วยเท่ากันรวมบรรทัดเดียว (5 × 10 = 50) ยอดส่วนลดรวมเท่าเดิม', JSON.stringify(m.r13.disc.filter(x => x[0] === 'unit')) === '[["unit",10,50]]' && m.r13.disc.reduce((s, x) => s + x[2], 0) === m.r13.wantDisc, m.r13.disc);
  check('Brand fee กุ้งตัดปากไม่นับแยกส่ง (10+7) แต่ยอดร้านนับครบ (25)', m.fee.p3 === 17 && m.all.p3 === 25, [m.fee.p3, m.all.p3]);

  await page.evaluate(async () => { await switchTab('billing'); });
  await stripBanner(page);
  await page.waitForSelector('[data-viewpair="16"]');
  const bars = await page.$$eval('[data-pairbill]', els => els.map(e => e.closest('.branchbill').id));
  check('แถบบิลรวมอยู่ใต้สาขาหลักเท่านั้น', bars.sort().join() === 'bb-13,bb-16', bars);
  await page.click('#bb-16T [data-viewbill]');
  await page.click('[data-viewpair="16"]');
  const v = await page.evaluate(() => { const r = document.getElementById('receiptcard-pair-16'); return { t: r.innerText, inputs: r.querySelectorAll('input').length, single: document.getElementById('receipt-16T').innerHTML.length, over: Array.from(r.querySelectorAll('td')).some(x => x.scrollWidth > x.clientWidth + 1) }; });
  const clean = t => t.includes('15 กก.') && !/10 \+ 5|16T|บิลรวม|แยกส่ง|แยกบิล/.test(t);
  check('ใบบิล: โชว์ 15 กก. อย่างเดียว ไม่มี 10 + 5 / รหัส 16T / คำว่าบิลรวม, ไม่มีช่องแก้ตัวเลข, บิลย่อยที่เปิดค้างถูกปิด', clean(v.t) && v.inputs === 0 && v.single === 0 && !v.over, v);
  if(SHOT){ await (await page.$('#receiptcard-pair-16')).screenshot({ path: path.join(SHOT, 'pair-bill.png') }); }

  const copied = await page.evaluate(async () => { let t = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async x => { t = x; } }, configurable: true }); document.querySelector('[data-paircopy]').click(); await new Promise(r => setTimeout(r, 50)); return t; });
  check('ข้อความคัดลอก: 15 กก. อย่างเดียว ยอดตรงใบบิล', clean(copied) && copied.includes(`= ${(15 * m.p3).toLocaleString('th-TH')}`) && copied.includes('#26122616\n'), copied);

  const before = await page.evaluate(() => billImageJobs_());
  await page.click('[data-pairmerge="16"]');
  await page.waitForFunction(() => dayData.billMerge && dayData.billMerge['16'] === true);
  const after = await page.evaluate(iso => ({ jobs: billImageJobs_(), w: window.__writes.filter(w => w.key.startsWith('day:')), orders: JSON.stringify(window.__store['day:' + iso].orders) }), T);
  check('ไม่ติ๊ก = บันทึกแยกใบเหมือนเดิม', before.join() === '02,13,16,13S,16T', before);
  check('ติ๊ก "ส่งใบเดียว" = ได้ใบรวมแทน 2 ใบ (ไม่ซ้ำ) คู่อื่นไม่เปลี่ยน', after.jobs.join() === '02,13,pair-16,13S', after.jobs);
  check('เขียนแค่ billMerge.16 แบบ patch — ออเดอร์/สถานะจ่ายไม่ถูกแตะ', after.w.length === 1 && after.w[0].op === 'patchField' && after.w[0].path.join('.') === 'billMerge.16' && after.orders === JSON.stringify(seed()['day:' + T].orders), after.w);
  const off = await page.evaluate(async () => { const w = await renderOffscreenReceipt('pair-16', 420); const t = w.innerText; w.remove(); return t; });
  check('รูปบิลทุกใบ: ใบรวมวาดได้', clean(off));

  await page.evaluate(iso => { dayData.billingPaid['16'] = { paid: true, paidDate: iso }; renderBillingList(); }, T);
  const paidT = await page.$eval('[data-pairbill="16"]', e => e.innerText);
  check('จ่ายแล้วบางส่วน = เตือนยอดที่เหลือ', paidT.includes('16 โอนแล้ว • เหลือโอน') && paidT.includes((5 * m.p3).toLocaleString('th-TH')), paidT);
  await page.click('[data-viewpair="16"]');
  const due = await page.evaluate(async () => { let t = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async x => { t = x; } }, configurable: true }); document.querySelector('[data-paircopy]').click(); await new Promise(r => setTimeout(r, 50)); return [document.querySelector('#receiptcard-pair-16 [data-pairdue]').innerText, t]; });
  check('จ่ายแล้วบางส่วน: ใบบิลและข้อความคัดลอกบอกยอดเหลือโอน ไม่บอกรหัส', due.every(x => x.includes('โอนแล้วบางส่วน • เหลือโอน ฿1,350')) && clean(due[1]), due[0]);
  const odd = await page.evaluate(iso => { const d = normalizeDay_({ orders: { '16': { p1: 2.5 }, '16T': { p1: 2.5 } } }); const r = computePairReceiptData_(['16', '16T'], iso, d); return { n: r.items.map(i => i.amount), t: r.total, w: computeReceiptData('16', iso, d).total + computeReceiptData('16T', iso, d).total }; }, T);
  check('ทศนิยมปัดแล้วคูณไม่ลงตัว = แยกบรรทัด ยอดยังเท่า 2 ใบ', odd.n.length === 2 && odd.t === odd.w, odd);
  if(SHOT){ await page.evaluate(() => { delete dayData.billingPaid['16']; renderBillingList(); }); await (await page.$('#billingList')).screenshot({ path: path.join(SHOT, 'pair-list.png') }); }

  // ตารางจำนวน
  await page.evaluate(async () => { await switchTab('dashboard'); await renderBranchDetail('16'); });
  await page.waitForSelector('#dashBranchDetail .branchpair [data-bqtyrow]');
  const table = () => page.$$eval('#dashBranchDetail [data-bqty] tr[data-bqtyrow]', trs => trs.map(t => t.dataset.bqtyrow + '=' + t.lastElementChild.innerText.replace(/\s+/g, ' ').trim()));
  check('รายวัน: วันนี้ 15 (10 + 5), หักส่งขาด 30/11 = 7 (5 + 2)', (await table()).join('|') === '2026-12-26=15 10 + 5|2026-12-25=8|2026-11-30=7 5 + 2|2025-12-30=4', await table());
  if(SHOT) await (await page.$('#dashBranchDetail .branchpair > .bqty')).screenshot({ path: path.join(SHOT, 'pair-qty.png') });
  await page.click('#dashBranchDetail [data-bqtyperiod="month"]');
  check('รายเดือน: 12/2026 = 23 (18 + 5)', (await table()).join('|') === '2026-12=23 18 + 5|2026-11=7 5 + 2|2025-12=4', await table());
  await page.click('#dashBranchDetail [data-bqtyperiod="year"]');
  check('รายปี: 2026 = 30 (23 + 7)', (await table()).join('|') === '2026=30 23 + 7|2025=4', await table());
  await page.evaluate(() => renderBranchDetail('02'));
  await page.waitForFunction(() => document.getElementById('dashBranchDetail').dataset.branchCode === '02');
  check('สาขาเดี่ยวก็มีตาราง', (await page.$$('#dashBranchDetail [data-bqty] tr[data-bqtyrow]')).length === 1);
  check('หน้าไม่ล้นจอมือถือ', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await finish(browser);
})().catch(e => { console.error(e); process.exit(1); });
