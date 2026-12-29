const { launch, mkDay, openApp, makeChecker, stripBanner, openRcGroup } = require('../helpers');

// รายละเอียดส่วนลดทั้งบิล (day.billDiscNote[code]) ต่อท้ายคำว่า "ส่วนลด" ทุกที่ที่ลูกค้าเห็นบิล + กลุ่มช่องกรอกใต้บิลพับได้ — ยอดเงินไม่เปลี่ยน
const T = '2026-12-28', NOTE = 'ค่าจัดส่งพิเศษ';
const seed = over => ({ ['day:' + T]: mkDay(Object.assign({ orders: { '16': { p3: 10, p1: 2 }, '16T': { p3: 5 }, '21': { p3: 3 } }, billDiscount: { '16T': { type: 'baht', value: 35 } }, itemNote: { '16T': { p3: 'ไซส์รอง' } } }, over || {})) });

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const open = async store => {
    const page = await openApp(browser, { store, date: T });
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    await page.evaluate(async () => {
      settings.branches = settings.branches.filter(b => b.code !== '16S');
      settings.branches.push({ code: '16T', area: '', label: 'สาขา 16(แยกส่ง)', separate: true, billName: '', billAddr: '', billTax: '' });
      window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
      window.__clip = null; navigator.clipboard.writeText = async t => { window.__clip = t; };
      await switchTab('billing'); window.__writes = [];
    });
    await stripBanner(page);
    return page;
  };
  const page = await open(seed());
  const money = () => page.evaluate(() => JSON.stringify(['16', '16T', '21'].map(c => [branchBillAmount(dayData.orders[c], currentDate, dayData, c), computeReceiptData(c).total, computeReceiptData(c).billDiscAmt])));
  const wr = () => page.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-12-28').map(x => x.op + ' ' + JSON.stringify(x.path)));
  const set = (c, v) => page.evaluate(([c, v]) => setBillDiscNote_(c, v, null), [c, v]);
  const m0 = await money();

  // กลุ่มใต้บิล
  await page.click('[data-viewbill="16T"]');
  await page.waitForSelector('#receipt-16T [data-rcgrp]');
  const g = () => page.evaluate(() => [...document.querySelectorAll('#receipt-16T [data-rcpane]')].filter(x => x.offsetHeight > 0).map(x => x.getAttribute('data-rcpane')).join());
  check('เปิดบิล: ช่องกรอกพับหมด มีปุ่มกลุ่ม 3 ปุ่ม และปุ่มส่วนลดบอก -฿35', (await g()) === '' && (await page.locator('#receipt-16T [data-rcgrp]').count()) === 3 && /-฿35/.test(await page.locator('#receipt-16T [data-rcgrp="disc"]').textContent()));
  await openRcGroup(page, '16T', 'ship'); const g1 = await g();
  await openRcGroup(page, '16T', 'disc'); const g2 = await g();
  await page.click('#receipt-16T [data-rcgrp="disc"]'); const g3 = await g();
  check('เปิดทีละกลุ่ม แตะซ้ำ = พับ และไม่เขียนข้อมูล', g1 === 'ship' && g2 === 'disc' && g3 === '' && (await wr()).length === 0, [g1, g2, g3]);

  // กรอกผ่านช่องจริง
  await openRcGroup(page, '16T', 'disc');
  await page.fill('#receipt-16T [data-bdnote]', '  ค่าจัดส่ง\tพิเศษ '.replace('\t', ''));
  await page.dispatchEvent('#receipt-16T [data-bdnote]', 'change');
  await page.waitForSelector('#receipt-16T [data-billdisc] .item-note', { timeout: 8000 });
  check('เขียนช่องเดียว billDiscNote.16T ไม่แตะ billDiscount', (await wr()).join() === 'patchField ["billDiscNote","16T"]' && (await page.evaluate(() => JSON.stringify(window.__store['day:2026-12-28'].billDiscount['16T']))) === '{"type":"baht","value":35}', await wr());
  const card = await page.evaluate(() => ({ d: document.querySelector('#receiptcard-16T [data-billdisc]').textContent.trim(), item: document.querySelector('#receiptcard-16T table .item-note').textContent }));
  check('ใบบิล: "ส่วนลด (ค่าจัดส่งพิเศษ)" -40 และรายละเอียดสินค้าเดิมยังอยู่ที่สินค้า', card.d === `ส่วนลด (${NOTE})-35` && card.item === '(ไซส์รอง)', card);
  check('บันทึกแล้วกลุ่มส่วนลดยังเปิดอยู่', (await g()) === 'disc');
  await page.click('[data-copybill="16T"]'); await page.waitForFunction(() => window.__clip);
  check('ข้อความคัดลอก: "ส่วนลด (ค่าจัดส่งพิเศษ) -35"', (await page.evaluate(() => window.__clip)).split('\n').includes(`ส่วนลด (${NOTE}) -35`));
  check('ยอดเงินทุกสาขาไม่เปลี่ยน', (await money()) === m0, await money());

  // พิมพ์ยอดแล้วแตะช่องรายละเอียดต่อทันทีตอนเน็ตช้า: ช่องล็อกไว้ก่อน เสร็จแล้วกลับมาโฟกัส ไม่มีข้อความหาย
  await page.evaluate(() => { const o = window.storage.patchField.bind(window.storage); window.__restore = () => { window.storage.patchField = o; }; window.storage.patchField = async (...a) => { await new Promise(r => setTimeout(r, 600)); return o(...a); }; });
  await page.fill('#receipt-16T [data-bdval]', '30');
  await page.focus('#receipt-16T [data-bdnote]');
  await page.waitForTimeout(150);
  const lock = await page.evaluate(() => document.querySelector('#receipt-16T [data-bdnote]').disabled);
  await page.waitForFunction(() => dayData.billDiscount['16T'].value === 30 && !noStockBusy_ && document.activeElement && document.activeElement.hasAttribute('data-bdnote') && !document.activeElement.disabled, null, { timeout: 8000 }).catch(() => {});
  check('ใส่ยอดแล้วแตะรายละเอียดต่อ: ล็อกระหว่างบันทึก แล้วโฟกัสกลับที่ช่องรายละเอียด', lock && await page.evaluate(() => document.activeElement.hasAttribute('data-bdnote')), lock);
  await page.evaluate(async () => { window.__restore(); await setBillDiscount_('16T', 'baht', '35', null); });

  // บิลรวม + เช็คยอดรายสาขา
  await page.evaluate(() => { window.__clip = null; });
  await page.click('[data-viewpair="16"]');
  const pt = await page.locator('#receiptcard-pair-16 [data-billdisc]').textContent();
  await page.click('#receipt-pair-16 [data-paircopy]'); await page.waitForFunction(() => window.__clip);
  check('บิลรวม 16+16T: ใบและข้อความมีรายละเอียดส่วนลด', pt.includes(`(${NOTE})`) && (await page.evaluate(() => window.__clip)).includes(`ส่วนลด (${NOTE}) -35`), pt);
  const bd = await page.evaluate(async () => { const old = document.getElementById('bdreceipt-16T-2026-12-28'); if (old) old.remove(); const h = document.createElement('div'); h.id = 'bdreceipt-16T-2026-12-28'; document.body.appendChild(h); await toggleBranchDetailReceipt('2026-12-28', '16T'); const t = h.querySelector('[data-billdisc]').textContent; h.remove(); return t; });
  check('เช็คยอดรายสาขา: ใบบิลมีรายละเอียดส่วนลดเหมือนกัน', bd.includes(`(${NOTE})`), bd);

  // แก้ยอดลดไม่ทำรายละเอียดหาย / ไม่มีส่วนลด = ไม่โชว์
  await page.evaluate(() => setBillDiscount_('16T', 'pct', '5', null));
  check('เปลี่ยนเป็น 5%: รายละเอียดยังอยู่ "ส่วนลด 5% (…)"', (await page.evaluate(() => receiptDiscText_(computeReceiptData('16T').discLines)[0])).startsWith(`ส่วนลด 5% (${NOTE}) -`));
  await set('21', 'รอใส่ยอด');
  check('มีรายละเอียดแต่ไม่มียอดลด = ใบบิลไม่มีบรรทัดส่วนลด', await page.evaluate(() => computeReceiptData('21').discLines.length === 0));
  // XSS / ความยาว
  await set('16T', '<img src=x onerror=window.__pwn=1>' + 'ก'.repeat(40));
  const x = await page.evaluate(() => { const h = document.createElement('div'); h.innerHTML = buildReceiptCardHTML('16T') + rcGroupsHtml_('16T'); document.body.appendChild(h); const r = { img: h.querySelectorAll('img[src="x"]').length, len: billDiscNoteOf_(dayData, '16T').length }; h.remove(); return r; });
  check('XSS: escape และตัดที่ 40 ตัว', x.img === 0 && x.len <= 40 && !(await page.evaluate(() => window.__pwn)), x);
  check('ตัวอ่านทนค่าเสีย', await page.evaluate(() => [1, null, {}, true].every(v => billDiscNoteOf_({ billDiscNote: { X: v } }, 'X') === '') && billDiscNoteOf_({}, 'X') === ''));
  // ไม่ล้นจอ / ปุ่มไม่ตัด ทุกกลุ่ม หลายความกว้าง
  await set('16T', NOTE);
  await page.evaluate(() => { document.getElementById('receipt-16').innerHTML = ''; toggleReceipt('16'); });
  const bad = [];
  for (const w of [360, 420, 854, 1068, 1440]) for (const grp of ['note', 'ship', 'disc']) {
    await page.setViewportSize({ width: w, height: 1200 });
    await openRcGroup(page, '16', grp); await page.waitForTimeout(80);
    const o = await page.evaluate(() => { const t = document.querySelector('#receipt-16 .rc-tools'), r = t.getBoundingClientRect(); return [...t.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1); }).length; });
    if (o) bad.push([w, grp, o]);
  }
  check('ช่องใต้บิลไม่ล้นกรอบที่ 360–1440', bad.length === 0, bad);
  // ด่าน
  await page.evaluate(() => { closedMonths_ = { '2026-12': true }; window.__writes = []; });
  check('เดือนปิด → บล็อก', (await set('16T', 'x')) === false && (await wr()).length === 0);
  await page.evaluate(() => { closedMonths_ = {}; window.__forceOffline = true; });
  check('ออฟไลน์ → บล็อก', (await set('16T', 'x')) === false && (await wr()).length === 0);
  await page.close();
  const p2 = await open(seed({ billingPaid: { '16T': { paid: true, paidDate: T } } }));
  const r2 = await p2.evaluate(async () => ({ ok: await setBillDiscNote_('16T', 'x', null), n: window.__writes.filter(x => x.key === 'day:2026-12-28').length, t: window.__toasts.join('|') }));
  check('บิลจ่ายแล้ว → บล็อก บอกให้ยกเลิกติ๊กจ่ายก่อน', r2.ok === false && r2.n === 0 && /ยกเลิกติ๊กจ่าย/.test(r2.t), r2);
  await p2.close();
  await finish(browser);
})();
