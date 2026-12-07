const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// ตัวเทียบ "ทำเอง vs ซื้อ" (ปูจืด/นางรม/เชอรี่): ล็อตจำลองคีย์ compareLots แยกจาก rawLots — ไม่กระทบต้นทุน/บิล/สต๊อกจริง
// กลุ่ม 1 = ฟังก์ชันคำนวณล้วน • กลุ่ม 2 = เขียนข้อมูล • กลุ่ม 3 = การ์ด • กลุ่ม 4 = เดือน/ปี • กลุ่ม 5 = ข้อมูลแปลก • กลุ่ม 6 = uses แยกคีย์รายเดือน compareUses:YYYY-MM (ข้ามเดือน)
const TODAY = '2026-12-03';
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');

// ล็อตตัวอย่าง: ดิบ 20 กก. ฿100/กก. ค่าขนส่ง 200 → ต้นทุน 110/กก.; เบิก 10 กก. ได้ของที่ทำได้ 40 → 27.5/หน่วย
const lotM1 = () => ({ id: 'cl-a', productId: 'p4', buyDate: '2026-12-01', qtyTotal: 20, pricePerKg: 100, extra: 200, note: '', draws: [{ id: 'd1', date: '2026-12-02', qtyUsed: 10, sellableQty: 40, totalCost: 1100 }], uses: [] });

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: { ['day:' + TODAY]: mkDay({}) }, date: TODAY });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // ===== กลุ่ม 1: คำนวณ =====
  check('มีค่าคงที่ CMP_PIDS เป็น p4,p6,p7', JSON.stringify(await ev(() => CMP_PIDS)) === '["p4","p6","p7"]');

  let r = await ev(l => cmpEvaluate_([l], 'p4', '2026-12-03', 30, 30), lotM1());
  check('ใช้ 30 ซื้อ ฿30: ต้นทุน 825 ประหยัด +75', r.hasLot && r.covered === 30 && r.short === 0 && r.cost === 825 && r.buyCost === 900 && r.saving === 75, r);
  check('ดิบเหลือ 10 / ทำได้คงเหลือ 40', r.rawRemaining === 10 && r.avail === 40, r);
  check('ต้นทุนเฉลี่ย 27.5', r.avgCpu === 27.5, r);

  // FIFO ข้ามรอบเบิก: d1 ทำได้ 40 @27.5, d2 ทำได้ 10 @55; เคยใช้ไป 30 เมื่อ 12-02
  const lotM2 = () => { const l = lotM1(); l.draws.push({ id: 'd2', date: '2026-12-03', qtyUsed: 5, sellableQty: 10, totalCost: 550 }); l.uses.push({ id: 'u1', date: '2026-12-02', qty: 30, buyPrice: 30, costPerUnit: 27.5, saving: 75 }); return l; };
  r = await ev(l => cmpEvaluate_([l], 'p4', '2026-12-04', 15, 60), lotM2());
  check('FIFO: เอา d1 เหลือ 10 @27.5 ก่อน แล้ว d2 5 @55 → ต้นทุน 550 ประหยัด +350',
    r.take.length === 2 && r.take[0].drawId === 'd1' && r.take[0].qty === 10 && r.take[1].drawId === 'd2' && r.take[1].qty === 5 && r.cost === 550 && r.saving === 350, r);
  // ใช้ของวันเดียวกันที่เคยบันทึก = ถูกแทนที่ ไม่นับเป็นของที่ใช้ไปแล้ว
  const lotC = () => { const l = lotM2(); l.uses.push({ id: 'u2', date: '2026-12-03', qty: 10, buyPrice: 60, costPerUnit: 27.5, saving: 325 }); return l; };
  r = await ev(l => cmpEvaluate_([l], 'p4', '2026-12-03', 15, 60), lotC());
  check('ประเมินวัน 12-03 ไม่นับของที่เคยบันทึกในวัน 12-03 (แทนที่) และนับรอบเบิกวันเดียวกัน', r.avail === 20 && r.take[0].drawId === 'd1' && r.take[0].qty === 10, r);

  // กรอกรอบเบิกข้ามลำดับ: ยอดดิบเหลือต้องตามวันที่ ไม่ใช่ลำดับในอาเรย์
  const lotD = () => ({ id: 'cl-d', productId: 'p6', buyDate: '2026-12-01', qtyTotal: 20, pricePerKg: 100, extra: 0, draws: [{ id: 'x2', date: '2026-12-05', qtyUsed: 8, sellableQty: 8, totalCost: 800 }, { id: 'x1', date: '2026-12-02', qtyUsed: 5, sellableQty: 5, totalCost: 500 }], uses: [] });
  const raw = d => ev(([l, d]) => cmpEvaluate_([l], 'p6', d, 0, 100).rawRemaining, [lotD(), d]);
  check('ดิบเหลือ ณ 12-03 = 15 (นับเฉพาะรอบ 12-02)', (await raw('2026-12-03')) === 15);
  check('ดิบเหลือ ณ 12-06 = 7', (await raw('2026-12-06')) === 7);
  check('ก่อนวันสร้างล็อต (11-30) ดิบเหลือ 0', (await raw('2026-11-30')) === 0);

  // ใช้เกินของที่ทำได้คงเหลือ
  r = await ev(l => cmpEvaluate_([l], 'p4', '2026-12-03', 50, 30), lotM1());
  check('ใช้ 50 ทั้งที่มี 40: covered 40 / short 10 / ประหยัดนับเฉพาะ 40 = +100', r.covered === 40 && r.short === 10 && r.cost === 1100 && r.saving === 100, r);

  // ไม่มีล็อต / ไม่มีราคา / ใช้ 0
  r = await ev(() => cmpEvaluate_([], 'p4', '2026-12-03', 10, 30));
  check('ไม่มีล็อต: hasLot=false ไม่มีตัวเลขบาท', r.hasLot === false && r.saving === null && r.cost === 0 && r.covered === 0, r);
  r = await ev(l => cmpEvaluate_([l], 'p4', '2026-12-03', 10, ''), lotM1());
  check('ราคาซื้อว่าง: ต้นทุนมีแต่ saving = null (ไม่ใช่ NaN/0)', r.cost === 275 && r.saving === null && r.buyCost === null, r);
  r = await ev(l => cmpEvaluate_([l], 'p4', '2026-12-03', 0, 30), lotM1());
  check('ใช้ 0: saving = null', r.covered === 0 && r.saving === null, r);
  r = await ev(l => cmpEvaluate_([l], 'p7', '2026-12-03', 10, 30), lotM1());
  check('สินค้าอื่น (p7) ไม่ดึงล็อตของ p4', r.hasLot === false && r.avail === 0, r);

  // ล็อตเก่าไม่มี totalCost ในรอบเบิก → คำนวณจากล็อต (เหมือนล็อตจริง)
  r = await ev(() => { const l = { id: 'cl-z', productId: 'p4', buyDate: '2026-12-01', qtyTotal: 10, pricePerKg: 50, extra: 0, draws: [{ id: 'z1', date: '2026-12-02', qtyUsed: 10, sellableQty: 20 }], uses: [] }; return cmpEvaluate_([l], 'p4', '2026-12-03', 10, 40); });
  check('รอบเบิกไม่มี totalCost: ต้นทุน/หน่วย = 25', r.avgCpu === 25 && r.cost === 250 && r.saving === 150, r);

  // สรุปเดือน/ปี
  const sumLots = () => {
    const a = lotM1(); a.uses = [{ id: 'u1', date: '2026-12-02', qty: 30, buyPrice: 30, costPerUnit: 27.5, saving: 75 }, { id: 'u2', date: '2026-12-03', qty: 10, buyPrice: 25, costPerUnit: 27, saving: -20 }, { id: 'u3', date: '2026-11-30', qty: 5, buyPrice: 30, costPerUnit: 28, saving: 10 }];
    const b = lotD(); b.uses = [{ id: 'u4', date: '2026-12-02', qty: 4, buyPrice: 140, costPerUnit: 130, saving: 40 }];
    return [a, b];
  };
  const m = await ev(l => cmpMonthTotals_(l, '2026-12'), sumLots());
  check('รวมเดือน 12 = 95 (75−20+40) นับ 2 วัน', m && m.total === 95 && m.days === 2, m);
  check('แยกสินค้า: p4 = 55 / 30+10 = 40 หน่วย, p6 = 40', m && m.byPid.p4.saving === 55 && m.byPid.p4.qty === 40 && m.byPid.p6.saving === 40, m && m.byPid);
  check('เดือนที่ไม่มีบันทึก = null (ไม่ใช่ 0)', (await ev(l => cmpMonthTotals_(l, '2026-10'), sumLots())) === null);
  const y = await ev(l => cmpYearTotals_(l, 2026), sumLots());
  check('รายปี: 12 เดือน, ม.ค. = null, พ.ย. = 10, ธ.ค. = 95, รวม 105', y.months.length === 12 && y.months[0] === null && y.months[10].total === 10 && y.months[11].total === 95 && y.total === 105, y.months.map(x => x && x.total));

  // ===== กลุ่ม 2: เขียนข้อมูล =====
  page.on('dialog', d => d.accept());
  await ev(() => {
    window.__store.settings = JSON.parse(JSON.stringify(settings));
    window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
    cmpLotsCache_ = null; window.__writes = [];
  });
  const store = key => ev(k => JSON.parse(JSON.stringify(window.__store[k] === undefined ? null : window.__store[k])), key);
  const cmpWrites = () => ev(() => window.__writes.filter(w => w.key === 'compareLots').length);
  // uses อยู่คีย์รายเดือน compareUses:YYYY-MM (ใน compareLots เหลือแค่ล็อต+draws)
  const usesOf = (ym, pred) => ev(([ym, p]) => (window.__store['compareUses:' + ym] || []).filter(x => !p || (p.date === undefined || x.date === p.date) && (p.lotId === undefined || x.lotId === p.lotId)), [ym, pred || null]);

  // ออฟไลน์ = ไม่เขียน
  await ev(() => { window.__forceOffline = true; });
  check('ออฟไลน์: สร้างล็อตไม่ได้ ไม่เขียนอะไร', (await ev(() => cmpCreateLot_('p4', '2026-12-02', 20, 100, 200, ''))) === null && (await cmpWrites()) === 0 && (await ev(() => window.__toasts.some(t => t.includes('ต้องต่อเน็ต')))));
  await ev(() => { window.__forceOffline = false; });

  // ค่าไม่ถูกต้องถูกปฏิเสธ
  const bad = [['qtyTotal=0', ['p4', '2026-12-02', 0, 100, 0, '']], ['qtyTotal=NaN', ['p4', '2026-12-02', 'abc', 100, 0, '']], ['ราคาติดลบ', ['p4', '2026-12-02', 20, -1, 0, '']], ['สินค้าไม่อยู่ในรายการ (p1)', ['p1', '2026-12-02', 20, 100, 0, '']], ['วันที่เพี้ยน', ['p4', 'xx', 20, 100, 0, '']]];
  for (const [label, args] of bad) check('ปฏิเสธ: ' + label, (await ev(a => cmpCreateLot_(...a), args)) === null);
  check('ปฏิเสธทั้งหมดแล้วไม่มีการเขียน compareLots', (await cmpWrites()) === 0);

  // สร้างล็อต + เบิก
  const lot = await ev(() => cmpCreateLot_('p4', '2026-12-02', 20, 100, 200, 'ล็อตแรก <img src=x onerror=window.__xss=1>'));
  const s1 = await store('compareLots');
  check('สร้างล็อต: เก็บ 1 ล็อต draws ว่าง ไม่มีฟิลด์ uses (ย้ายไปคีย์รายเดือน) id ขึ้นต้น cl-', s1 && s1.length === 1 && /^cl-/.test(s1[0].id) && s1[0].draws.length === 0 && s1[0].uses === undefined && s1[0].qtyTotal === 20 && s1[0].pricePerKg === 100 && s1[0].extra === 200, s1);
  const dr = await ev(id => cmpAddDraw_(id, '2026-12-02', 10, 40), lot.id);
  const s2 = await store('compareLots');
  check('เบิกรอบ 1: ดิบ 10 ทำได้ 40 ต้นทุนรวม 1100 (10×110)', dr && s2[0].draws.length === 1 && s2[0].draws[0].qtyUsed === 10 && s2[0].draws[0].sellableQty === 40 && s2[0].draws[0].totalCost === 1100, s2[0].draws);
  check('เบิกก่อนวันซื้อล็อตถูกปฏิเสธ', (await ev(id => cmpAddDraw_(id, '2026-11-30', 1, 4), lot.id)) === null);
  const lot7 = await ev(() => cmpCreateLot_('p7', '2026-12-02', 10, 100, 0, ''));
  check('นางรม: ทำได้เป็นเศษกระปุก (2.5) ถูกปฏิเสธ', (await ev(id => cmpAddDraw_(id, '2026-12-02', 1, 2.5), lot7.id)) === null);
  check('นางรม: ทำได้ 20 กระปุก (จำนวนเต็ม) ผ่าน', !!(await ev(id => cmpAddDraw_(id, '2026-12-02', 1, 20), lot7.id)));

  // บันทึกใช้ — แทนที่ ไม่ซ้อน แม้กดรัว
  const useRes = await ev(() => Promise.all([cmpSaveUse_('p4', '2026-12-03', 30, 30), cmpSaveUse_('p4', '2026-12-03', 30, 30)]));
  const u3 = await usesOf('2026-12', { date: '2026-12-03' });
  check('บันทึกใช้เขียนลงคีย์ compareUses:2026-12 ไม่ใช่ compareLots (ล็อตไม่มี uses)', (await store('compareLots')).every(l => l.uses === undefined) && (await ev(() => window.__writes.filter(w => w.key === 'compareUses:2026-12').length)) >= 1);
  check('กดบันทึกพร้อมกัน 2 ครั้ง: uses ของวันนั้นมีชุดเดียว', u3.length === 1 && u3[0].date === '2026-12-03' && u3[0].qty === 30 && u3[0].buyPrice === 30 && u3[0].costPerUnit === 27.5 && u3[0].saving === 75, { u3, useRes: useRes.map(x => !!x) });
  await ev(() => cmpSaveUse_('p4', '2026-12-03', 30, 30));
  await ev(() => cmpSaveUse_('p4', '2026-12-03', 20, 32));
  const u4 = await usesOf('2026-12', { date: '2026-12-03' });
  check('บันทึกซ้ำวันเดิมด้วยค่าใหม่ = แทนที่ (ยังชุดเดียว qty 20 ราคา 32 ประหยัด 20×(32−27.5)=90)', u4.length === 1 && u4[0].qty === 20 && u4[0].buyPrice === 32 && u4[0].saving === 90, u4);
  // วันถัดไป: ยอดเหลือจำจากเมื่อวาน
  const evNext = await ev(async () => { const b = await loadCompareLots_(true); return cmpEvaluate_(cmpAttachUses_(b, await loadCompareUses_(cmpUseMonths_(b, '2026-12-04'))), 'p4', '2026-12-04', 5, 30); });
  check('วันถัดไปจำยอด: ทำได้คงเหลือ 40−20 = 20', evNext.avail === 20, evNext);
  // ไม่มีราคาซื้อ / ไม่มีล็อต / ของไม่พอ
  check('ไม่ใส่ราคาซื้อ: ไม่บันทึก', (await ev(() => cmpSaveUse_('p4', '2026-12-05', 5, ''))) === null);
  check('สินค้าไม่มีล็อต (p6): ไม่บันทึก', (await ev(() => cmpSaveUse_('p6', '2026-12-05', 5, 140))) === null);
  // ข้ามสองล็อต
  const lot2 = await ev(() => cmpCreateLot_('p4', '2026-12-04', 10, 50, 0, ''));
  await ev(id => cmpAddDraw_(id, '2026-12-04', 10, 20), lot2.id);
  const rs = await ev(() => cmpSaveUse_('p4', '2026-12-04', 30, 60));
  const uAll = (await usesOf('2026-12', { date: '2026-12-04' })).map(u => ({ lot: u.lotId, qty: u.qty, saving: u.saving }));
  check('ใช้ 30 ข้ามสองล็อต: ล็อตแรก 20 (@27.5) + ล็อตสอง 10 (@25) แยกบันทึกรายล็อต', uAll.length === 2 && uAll.find(x => x.lot === lot.id).qty === 20 && uAll.find(x => x.lot === lot2.id).qty === 10, uAll);
  check('ผลรวมประหยัดรายล็อต = ที่ประเมิน', Math.abs(uAll.reduce((s, x) => s + x.saving, 0) - rs.saving) < 0.02, { sum: uAll.reduce((s, x) => s + x.saving, 0), ev: rs.saving });
  // ใช้ 0 = ลบของวันนั้น
  await ev(() => cmpSaveUse_('p4', '2026-12-04', 0, 60));
  const uAfter = await usesOf('2026-12', { date: '2026-12-04' });
  check('บันทึกใช้ 0 = ลบบันทึกของวันนั้นทุกล็อต', uAfter.length === 0, uAfter);

  // ลบ: ลบรอบเบิกที่มีบันทึกใช้หลังจากนั้น = บล็อก; ลบล็อตที่มีรอบเบิก = บล็อก
  check('ลบรอบเบิก d1 ที่ถูกใช้ไปแล้วถูกบล็อก', (await ev(([l, d]) => cmpDeleteDraw_(l, d), [lot.id, s2[0].draws[0].id])) === false);
  check('ลบล็อตที่มีรอบเบิกถูกบล็อก', (await ev(id => cmpDeleteLot_(id), lot.id)) === false);
  check('ลบล็อตนางรมที่มีรอบเบิก 1 รอบถูกบล็อก', (await ev(id => cmpDeleteLot_(id), lot7.id)) === false);
  await ev(() => cmpSaveUse_('p4', '2026-12-03', 0, 30)); // ล้างบันทึกใช้ของ lot แรก
  const dd = await ev(([l, d]) => cmpDeleteDraw_(l, d), [lot.id, s2[0].draws[0].id]);
  check('ล้างบันทึกใช้แล้วลบรอบเบิกได้', dd === true && (await store('compareLots')).find(l => l.id === lot.id).draws.length === 0);
  check('ล็อตว่างลบได้', (await ev(id => cmpDeleteLot_(id), lot.id)) === true && !(await store('compareLots')).some(l => l.id === lot.id));

  // ตั้งราคาเชอรี่
  check('ค่าเริ่มต้นเชอรี่ พี่พัฒน์ 140 / มนต์ 150', (await ev(() => JSON.stringify(settings.cmpBuy.p6))) === '{"mode":"phat","phat":140,"monk":150}');
  await ev(() => { window.__w0 = window.__writes.length; }); // ไม่ล้างรายการเขียน — เก็บไว้ตรวจทั้งเทสตอนท้าย
  check('ตั้งสวิตช์เป็นมนต์', (await ev(() => cmpSetP6_('monk', 140, 150))) === true && (await ev(() => settings.cmpBuy.p6.mode)) === 'monk');
  const sw = await ev(() => window.__writes.slice(window.__w0).filter(w => w.key === 'settings').map(w => w.op + JSON.stringify(w.path)));
  check('ตั้งค่าเขียนแบบ patchField ["cmpBuy"] เท่านั้น', sw.length === 1 && sw[0] === 'patchField["cmpBuy"]', sw);
  check('ราคาไม่ถูกต้อง (0) ถูกปฏิเสธ', (await ev(() => cmpSetP6_('phat', 0, 150))) === false);

  // ความปลอดภัยของข้อมูล: ไม่แตะของจริง
  const allWrites = await ev(() => window.__writes.map(w => w.op + ':' + w.key));
  check('ทั้งหมดที่เขียนมีแต่ compareLots/compareUses:เดือน/settings และไม่มี set', allWrites.every(x => /^(patchOps:compareLots|patchOps:compareUses:\d{4}-\d{2}|patchField:settings)$/.test(x)), [...new Set(allWrites)]);
  check('ไม่มีการเขียน rawLots / day:*', !allWrites.some(x => /rawLots|:day:/.test(x)));
  check('note ที่เป็น HTML ถูกเก็บเป็นข้อความ ไม่ถูกรัน', (await ev(() => window.__xss)) === undefined);
  check('compareLots อยู่ในรายการสำรอง', (await ev(() => BACKUP_EXTRA_ROOT_KEYS.includes('compareLots'))) === true);
  check('compareUses: อยู่ใน BACKUP_PREFIXES (index.html)', (await ev(() => BACKUP_PREFIXES.includes('compareUses:'))) === true);
  check('compareUses: อยู่ในอาเรย์ prefix ของ backend/BackupTrigger.gs (เทียบด้วยตาไม่ได้ ให้เทสเทียบให้)', /\[[^\]]*'backorders:'[^\]]*'compareUses:'[^\]]*\]\.forEach/.test(require('fs').readFileSync(path.join(__dirname, '..', '..', 'backend', 'BackupTrigger.gs'), 'utf8')));

  // ===== กลุ่ม 3: การ์ดบนแดชบอร์ด =====
  const p7lot = { id: 'cl-p7', productId: 'p7', buyDate: '2026-12-01', qtyTotal: 30, pricePerKg: 90, extra: 0, note: '', draws: [{ id: 'cd-1', date: '2026-12-02', qtyUsed: 10, sellableQty: 80, totalCost: 900 }], uses: [] };
  const store3 = {
    ['day:' + TODAY]: mkDay({ orders: { '21': { p7: 100, p4: 12, p6: 20 }, '22': { p7: 60 } }, purchases: [{ id: 'pl1', productId: 'p4', fromLot: true, qty: 99, price: 1, sellableQty: 99, seller: 'ล็อต' }] }),
    'day:2026-12-02': mkDay({ purchases: [{ id: 'a', productId: 'p7', seller: 'มนต์', qty: 5, price: 100, extra: 0, sellableQty: 20 }, { id: 'b', productId: 'p4', seller: 'มนต์', qty: 10, price: 200, extra: 0, sellableQty: 10 }] }),
    'day:2026-12-01': mkDay({ purchases: [{ id: 'c', productId: 'p4', seller: 'มนต์', qty: 10, price: 150, extra: 0, sellableQty: 10 }] }),
    compareLots: [p7lot],
  };
  const pg = await openApp(browser, { store: store3, date: TODAY });
  await pg.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  pg.on('dialog', d => d.accept());
  await pg.evaluate(() => { window.__store.settings = JSON.parse(JSON.stringify(settings)); window.__xss2 = undefined; window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); }; });
  await pg.evaluate(async () => { await switchTab('dashboard'); await renderCompareCard_(); });
  // AY เม้นรอบ 4: ตัวเทียบย้ายไปเป็นแท็บ "🧮 ทำเอง/ซื้อ" บนแถบหัวข้อข้าง "🧭 วันนี้" — แตะเปิดก่อน
  await pg.waitForSelector('#panel-dashboard .psec-bar [data-dtool="cmp"]', { timeout: 8000 });
  check('D1: การ์ดซ่อนไว้ก่อน มีแท็บ 🧮 ข้าง "🧭 วันนี้"', await pg.evaluate(() => { const b = document.querySelector('#panel-dashboard .psec-bar [data-dtool="cmp"]'); return getComputedStyle(document.getElementById('cmpCard')).display === 'none' && !!b && /วันนี้/.test(b.previousElementSibling.textContent); }));
  await pg.click('#panel-dashboard .psec-bar [data-dtool="cmp"]');
  await pg.waitForSelector('#cmpCard .cmp-prod', { timeout: 8000 });
  check('D1: แตะแท็บแล้วการ์ดเปิด (aria-expanded=true)', await pg.evaluate(() => document.getElementById('cmpCard').classList.contains('open') && document.querySelector('[data-dtool="cmp"]').getAttribute('aria-expanded') === 'true'));
  const T = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const V = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.value : null; }, sel);
  const setVal = async (sel, v) => { await pg.fill(sel, String(v)); await pg.dispatchEvent(sel, 'input'); await pg.dispatchEvent(sel, 'change'); };
  const settle = () => pg.waitForFunction(() => !cmpBusy_ && cmpRenderBusy_ === 0, null, { timeout: 8000 });

  check('การ์ดมี 3 สินค้า (ปูจืด/เชอรี่/นางรม)', (await pg.evaluate(() => [...document.querySelectorAll('#cmpCard .cmp-prod')].map(e => e.getAttribute('data-pid')).join(','))) === 'p4,p6,p7');
  check('มีป้าย "ไม่กระทบต้นทุน/บิล/สต๊อกจริง"', ((await T('#cmpCard')) || '').includes('ไม่กระทบต้นทุน/บิล/สต๊อกจริง'));
  check('ออเดอร์นางรมวันนี้ 160 กระปุก', ((await T('.cmp-prod[data-pid="p7"] .cmp-order')) || '').includes('160'));
  check('ราคาซื้อนางรมเติมจากรายการซื้อล่าสุด = 25 (5×100÷20) ไม่ใช่รายการเบิกล็อต', (await V('[data-cmpprice="p7"]')) === '25');
  check('ราคาซื้อปูจืดเติม = 175 (เฉลี่ยถ่วงจำนวน 12-02 @200 + 12-01 @150, ไม่นับ ฿1 ของรายการเบิกล็อตวันนี้)', (await V('[data-cmpprice="p4"]')) === '175', await V('[data-cmpprice="p4"]'));
  check('ปูจืดบอกที่มา "เฉลี่ย 2 ครั้งล่าสุด" + ช่วง 150–200', /เฉลี่ย 2 ครั้งล่าสุด/.test((await T('.cmp-prod[data-pid="p4"]')) || '') && /150.?–.?200/.test((await T('.cmp-prod[data-pid="p4"]')) || ''), await T('.cmp-prod[data-pid="p4"]'));
  check('นางรมมีล็อต: ดิบเหลือ 20 กก. / ทำได้คงเหลือ 80', (await T('.cmp-prod[data-pid="p7"] .cmp-lotline')).includes('20') && (await T('.cmp-prod[data-pid="p7"] .cmp-lotline')).includes('80'), await T('.cmp-prod[data-pid="p7"] .cmp-lotline'));
  check('เชอรี่ไม่มีล็อต: บอก "ยังไม่มีล็อต" และไม่มีตัวเลขเปรียบเทียบ', ((await T('.cmp-prod[data-pid="p6"] .cmp-result')) || '').includes('ยังไม่มีล็อต') && !/ทำเอง(ได้เพิ่ม|แพง)/.test(await T('.cmp-prod[data-pid="p6"] .cmp-result')), await T('.cmp-prod[data-pid="p6"] .cmp-result'));

  await setVal('[data-cmpself="p7"]', 60);
  check('นางรม ทำเอง 60 → ช่องซื้อ = 100', (await V('[data-cmpbuyqty="p7"]')) === '100');
  check('ผล: ทำเองได้เพิ่ม +฿825 (60×(25−11.25))', ((await T('.cmp-prod[data-pid="p7"] .cmp-result')) || '').includes('+฿825'), await T('.cmp-prod[data-pid="p7"] .cmp-result'));
  await setVal('[data-cmpbuyqty="p7"]', 150);
  check('แก้ช่องซื้อ 150 → ทำเอง = 10', (await V('[data-cmpself="p7"]')) === '10');
  await setVal('[data-cmpself="p7"]', 100);
  check('ทำเอง 100 เกินของที่ทำได้ 80: เตือนขาด 20 และไม่นับส่วนที่ขาด', ((await T('.cmp-prod[data-pid="p7"] .cmp-warn')) || '').includes('20') && ((await T('.cmp-prod[data-pid="p7"] .cmp-result')) || '').includes('+฿1,100'), await T('.cmp-prod[data-pid="p7"] .cmp-result'));
  await setVal('[data-cmpself="p7"]', 170);
  check('ทำเองมากกว่าออเดอร์ (170>160): เตือน', ((await T('.cmp-prod[data-pid="p7"] .cmp-warn')) || '').includes('มากกว่าออเดอร์'));
  await setVal('[data-cmpself="p7"]', 0);
  check('ทำเอง 0: ไม่โชว์ "ทำเองได้เพิ่ม" (ซื้อสดทั้งหมด)', !/ทำเองได้เพิ่ม/.test((await T('.cmp-prod[data-pid="p7"] .cmp-result')) || ''), await T('.cmp-prod[data-pid="p7"] .cmp-result'));
  await setVal('[data-cmpself="p7"]', 60);
  await setVal('[data-cmpprice="p7"]', '');
  check('ลบราคาซื้อ: ขึ้นให้ใส่ราคา ไม่มีตัวเลขบาทเปรียบเทียบ', /ใส่ราคาซื้อ/.test((await T('.cmp-prod[data-pid="p7"] .cmp-result')) || ''), await T('.cmp-prod[data-pid="p7"] .cmp-result'));
  await setVal('[data-cmpprice="p7"]', 25);

  // เชอรี่: สวิตช์ พี่พัฒน์/มนต์
  check('เชอรี่เริ่มที่ พี่พัฒน์ 140', (await V('[data-cmpprice="p6"]')) === '140' && (await pg.evaluate(() => document.querySelector('[data-cmpp6="phat"]').classList.contains('on'))));
  await pg.evaluate(() => { window.__w3 = window.__writes.length; });
  await pg.click('[data-cmpp6="monk"]');
  await pg.waitForFunction(() => settings.cmpBuy.p6.mode === 'monk', null, { timeout: 8000 });
  await pg.waitForFunction(() => document.querySelector('[data-cmpprice="p6"]') && document.querySelector('[data-cmpprice="p6"]').value === '150', null, { timeout: 8000 });
  check('กดมนต์: ช่องราคาเป็น 150', (await V('[data-cmpprice="p6"]')) === '150');
  check('สวิตช์เขียนแค่ patchField ["cmpBuy"]', JSON.stringify(await pg.evaluate(() => window.__writes.slice(window.__w3).map(w => w.op + ':' + w.key + JSON.stringify(w.path || '')))) === '["patchField:settings[\\"cmpBuy\\"]"]');

  // เลื่อนวัน
  await pg.click('[data-cmpday="-1"]');
  await pg.waitForFunction(() => cmpState_.iso === '2026-12-02', null, { timeout: 8000 });
  await pg.waitForFunction(() => /02\/12/.test(document.querySelector('#cmpCard').textContent), null, { timeout: 8000 });
  check('ย้อนไป 02/12: วันนั้นไม่มีออเดอร์นางรม → ขึ้น 0 (ไม่เอาออเดอร์วันนี้มาปน)', ((await T('.cmp-prod[data-pid="p7"] .cmp-order')) || '').includes('0') && !((await T('.cmp-prod[data-pid="p7"] .cmp-order')) || '').includes('160'), await T('.cmp-prod[data-pid="p7"] .cmp-order'));
  await pg.click('[data-cmpday="1"]');
  await pg.waitForFunction(() => cmpState_.iso === '2026-12-03', null, { timeout: 8000 });
  check('เดินกลับวันนี้ได้ แต่เดินเลยวันนี้ไม่ได้', (await pg.evaluate(() => document.querySelector('[data-cmpday="1"]').disabled)) === true);

  // บันทึกใช้วันนี้ (นางรม 60 @25 → +825) กดซ้ำ = แทนที่
  await pg.waitForSelector('[data-cmpself="p7"]');
  await setVal('[data-cmpself="p7"]', 60);
  await pg.evaluate(() => { window.__w4 = window.__writes.length; });
  await pg.click('[data-cmpsave="p7"]');
  await pg.waitForFunction(() => (window.__store['compareUses:2026-12'] || []).length === 1, null, { timeout: 8000 });
  await pg.waitForSelector('.cmp-prod[data-pid="p7"] .cmp-saved', { timeout: 8000 });
  await settle();
  const sv = (await pg.evaluate(() => window.__store['compareUses:2026-12']));
  check('บันทึกใช้นางรม: qty 60 ราคา 25 ประหยัด 825', sv.length === 1 && sv[0].lotId === 'cl-p7' && sv[0].id === 'cu-2026-12-03-cl-p7' && sv[0].qty === 60 && sv[0].buyPrice === 25 && sv[0].saving === 825, sv);
  check('ขึ้นป้าย "บันทึกไว้แล้ว"', ((await T('.cmp-prod[data-pid="p7"] .cmp-saved')) || '').includes('บันทึกไว้แล้ว'));
  // รอบ 5: บันทึกแล้วล็อก — ต้องกด ✏️ แก้ไข แล้วแก้ค่าก่อนจึงบันทึกซ้ำได้
  // ล็อกตามหลังการวาดการ์ดใหม่ 1 เฟรม (ตัวเฝ้า DOM) — รอแทนการเช็คทันที (CI ช้าเคยหลุด)
  const locked = await pg.waitForFunction(() => { const w = document.querySelector('.cmp-prod[data-pid="p7"] .cmp-fgwrap'); return !!w && w.classList.contains('fg-locked') && document.querySelector('[data-cmpself="p7"]').disabled && !!w.querySelector('.fg-edit'); }, null, { timeout: 8000 }).then(() => true, () => false);
  check('บันทึกแล้ว: ล็อกช่อง + ซ่อนปุ่มบันทึก + มี ✏️ แก้ไข', locked);
  await pg.click('.cmp-prod[data-pid="p7"] .fg-edit');
  await setVal('[data-cmpself="p7"]', 61);
  await pg.click('[data-cmpsave="p7"]');
  await pg.waitForFunction(() => window.__writes.filter(w => w.key === 'compareUses:2026-12').length >= 2, null, { timeout: 8000 });
  await settle();
  check('กดบันทึกซ้ำ: ยังชุดเดียว', (await pg.evaluate(() => window.__store['compareUses:2026-12'].length)) === 1);
  check('การเขียนทั้งหมดของการ์ดไม่แตะ rawLots / day:*', !(await pg.evaluate(() => window.__writes.some(w => /rawLots|^day:/.test(w.key)))));

  // สร้างล็อตเชอรี่จากฟอร์ม + ป้องกัน HTML
  await pg.click('[data-cmplotnew="p6"]');
  await pg.waitForSelector('.cmp-form[data-form="lot"][data-pid="p6"]', { timeout: 8000 });
  await pg.fill('.cmp-form[data-pid="p6"] [data-f="qty"]', '15');
  await pg.fill('.cmp-form[data-pid="p6"] [data-f="price"]', '60');
  await pg.fill('.cmp-form[data-pid="p6"] [data-f="extra"]', '150');
  await pg.fill('.cmp-form[data-pid="p6"] [data-f="note"]', '<img src=x onerror=window.__xss2=1>');
  await pg.click('.cmp-form[data-pid="p6"] [data-fsubmit]');
  await pg.waitForFunction(() => window.__store.compareLots.some(l => l.productId === 'p6'), null, { timeout: 8000 });
  await pg.waitForFunction(() => !document.querySelector('.cmp-form[data-form="lot"]'), null, { timeout: 8000 });
  await pg.waitForSelector('.cmp-prod[data-pid="p6"] .cmp-lotline', { timeout: 8000 });
  check('สร้างล็อตเชอรี่แล้วขึ้นบรรทัดล็อต ดิบเหลือ 15', ((await T('.cmp-prod[data-pid="p6"] .cmp-lotline')) || '').includes('15'), await T('.cmp-prod[data-pid="p6"] .cmp-lotline'));
  check('note ที่เป็น <img onerror> ไม่ถูกรัน', (await pg.evaluate(() => window.__xss2)) === undefined && !(await pg.evaluate(() => document.querySelector('#cmpCard img[src="x"]'))));
  // เบิกรอบใหม่จากฟอร์ม
  await pg.click('[data-cmpdrawnew="p6"]');
  await pg.waitForSelector('.cmp-form[data-form="draw"][data-pid="p6"]', { timeout: 8000 });
  await pg.fill('.cmp-form[data-pid="p6"] [data-f="qtyUsed"]', '5');
  await pg.fill('.cmp-form[data-pid="p6"] [data-f="sellable"]', '4');
  await pg.click('.cmp-form[data-pid="p6"] [data-fsubmit]');
  await pg.waitForFunction(() => window.__store.compareLots.find(l => l.productId === 'p6').draws.length === 1, null, { timeout: 8000 });
  await pg.waitForSelector('.cmp-prod[data-pid="p6"] .cmp-lotline', { timeout: 8000 });
  await settle();
  const ll6 = await T('.cmp-prod[data-pid="p6"] .cmp-lotline');
  check('เบิกรอบ 1 (ดิบ 5 ทำได้ 4): ดิบเหลือ 10 / ทำได้คงเหลือ 4', ll6.includes('10') && ll6.includes('4'), ll6);
  await setVal('[data-cmpself="p6"]', 4);
  // ล็อตเชอรี่ ต้นทุน/กก. = (15×60+150)/15 = 70 → 5 กก. = 350 → 4 หน่วย = 87.5; มนต์ 150 → 4×(150−87.5)=250
  check('เชอรี่ ทำเอง 4 vs มนต์ ฿150: +฿250', ((await T('.cmp-prod[data-pid="p6"] .cmp-result')) || '').includes('+฿250'), await T('.cmp-prod[data-pid="p6"] .cmp-result'));

  // หน้าตา: ไม่ล้นจอ 420px + แคปจอ
  check('ไม่ล้นจอที่ 420px', await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await pg.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]));
  await pg.evaluate(() => document.getElementById('cmpCard').scrollIntoView());
  await (await pg.$('#cmpCard')).screenshot({ path: path.join(SHOT_DIR, 'make-vs-buy-card.png') }).catch(() => {});


  // ===== กลุ่ม 4: สรุปรายเดือน / รายปี =====
  const u = (id, lotId, date, qty, buyPrice, cpu) => ({ id, lotId, date, qty, buyPrice, costPerUnit: cpu, saving: Math.round(qty * (buyPrice - cpu) * 100) / 100 });
  const lotG1 = { id: 'cl-a', productId: 'p7', buyDate: '2025-10-01', qtyTotal: 100, pricePerKg: 90, extra: 0, note: '', draws: [{ id: 'cd-a', date: '2025-10-02', qtyUsed: 50, sellableQty: 400, totalCost: 4500 }],
    };
  const lotG2 = { id: 'cl-b', productId: 'p4', buyDate: '2026-11-01', qtyTotal: 20, pricePerKg: 100, extra: 0, note: '', draws: [{ id: 'cd-b', date: '2026-11-02', qtyUsed: 10, sellableQty: 10, totalCost: 1000 }],
    };
  const usesG = { 'compareUses:2026-12': [u('cu-1', 'cl-a', '2026-12-01', 60, 25, 11.25), u('cu-2', 'cl-a', '2026-12-02', 40, 25, 11.25)], 'compareUses:2026-11': [u('cu-3', 'cl-a', '2026-11-20', 10, 12, 11.25), u('cu-5', 'cl-b', '2026-11-25', 5, 90, 100)], 'compareUses:2025-12': [u('cu-4', 'cl-a', '2025-12-05', 20, 10, 11.25)] };
  const pg4 = await openApp(browser, { store: { ['day:' + TODAY]: mkDay({}), compareLots: [lotG1, lotG2], ...usesG }, date: TODAY });
  await pg4.evaluate(() => { window.__bulkKeys = []; const o = window.bulkGetStorageImpl; window.bulkGetStorageImpl = async k => { window.__bulkKeys.push(...k); return o(k); }; });
  await pg4.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await pg4.evaluate(async () => { await switchTab('dashboard'); await renderCompareCard_(); });
  await pg4.evaluate(() => document.getElementById('cmpCard').classList.add('open'));
  await pg4.waitForSelector('#cmpCard .cmp-prod', { timeout: 8000 });
  const T4 = sel => pg4.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
  const before4 = JSON.stringify(await pg4.evaluate(() => [window.__store.compareLots, window.__store['compareUses:2026-12'], window.__store['compareUses:2026-11'], window.__store['compareUses:2025-12']]));
  const ml = (await T4('[data-cmpmonthline]')) || '';
  // ธ.ค. 2026: (60+40)×13.75 = 1,375  นับ 2 วัน
  check('แท็บวัน: บรรทัดสรุปเดือนนี้ +฿1,375 นับ 2 วัน', ml.includes('1,375') && ml.includes('2 วัน'), ml);
  await pg4.click('[data-cmpview="month"]');
  await pg4.waitForSelector('[data-cmpmonth]', { timeout: 8000 });
  const mv = (await T4('#cmpCard')) || '';
  check('แท็บเดือน (ธ.ค.): รวม +฿1,375 นับ 2 วัน', mv.includes('+฿1,375') && mv.includes('นับ 2 วัน'), mv);
  check('แท็บเดือน: ปูจืด/เชอรี่ ที่ไม่มีบันทึก = "—" ไม่ใช่ 0', (await pg4.evaluate(() => [...document.querySelectorAll('.cmp-mrow2')].map(r => r.textContent.replace(/\s+/g, ' ').trim()))).filter(t => /ปูจืด|เชอรี่/.test(t)).every(t => t.includes('—') && !/฿0/.test(t)));
  check('ปุ่มเดือนถัดไปกดไม่ได้ที่เดือนปัจจุบัน', await pg4.evaluate(() => document.querySelector('[data-cmpmonth="1"]').disabled));
  await pg4.click('[data-cmpmonth="-1"]');
  await pg4.waitForFunction(() => /พ\.ย\./.test(document.querySelector('#cmpCard .cmp-day').textContent), null, { timeout: 8000 });
  const nv = (await T4('#cmpCard')) || '';
  // พ.ย. 2026: p7 10×(12−11.25)=7.5 ; p4 5×(90−100)=−50 → รวม −42.5 (ติดลบ ต้องไม่ซ่อน) นับ 2 วัน
  check('พ.ย.: รวมติดลบ −฿43 (42.5 ปัดตามแอป) นับ 2 วัน (แสดงเป็นเตือน ไม่ซ่อน)', nv.includes('−฿43') && nv.includes('นับ 2 วัน'), nv);
  check('พ.ย.: ตัวเลขติดลบใช้สี cmp-neg', await pg4.evaluate(() => !!document.querySelector('#cmpCard .cmp-sumtotal .cmp-neg')));
  await pg4.click('[data-cmpmonth="-1"]');
  await pg4.waitForFunction(() => /ต\.ค\./.test(document.querySelector('#cmpCard .cmp-day').textContent), null, { timeout: 8000 });
  check('ต.ค.: ไม่มีบันทึก → "—" + คำอธิบาย (ไม่ใช่ ฿0)', ((await T4('#cmpCard')) || '').includes('ยังไม่มีวันที่บันทึก') && !/ประหยัดรวม ฿0/.test((await T4('#cmpCard')) || ''));
  await pg4.click('[data-cmpview="year"]');
  await pg4.waitForSelector('.cmp-tbl', { timeout: 8000 });
  // ปี 2026: ธ.ค. 1,375 + พ.ย. −42.5 = 1,332.5
  const yt = (await T4('#cmpCard .cmp-sumtotal')) || '';
  check('ตารางปี 2026: รวมทั้งปี +฿1,333 (1,332.5 ปัดเป็นบาทตามแอป)', yt.includes('+฿1,333'), yt);
  const rows = await pg4.evaluate(() => [...document.querySelectorAll('.cmp-tbl tbody tr')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  check('ตาราง 12 แถวเดือน', rows.length === 12, rows.length);
  check('เดือนไม่มีบันทึก (ม.ค.) = "—" ทุกช่อง', rows[0].replace('ม.ค.', '').split('—').length - 1 === 4 && !/฿/.test(rows[0]), rows[0]);
  check('ธ.ค. มีแท่ง pos และ พ.ย. มีแท่ง neg', await pg4.evaluate(() => !!document.querySelector('[data-ym="2026-12"] .cmp-bar.pos') && !!document.querySelector('[data-ym="2026-11"] .cmp-bar.neg') && !document.querySelector('[data-ym="2026-01"] .cmp-bar')));
  await pg4.click('[data-cmpyear="-1"]');
  await pg4.waitForFunction(() => /2568/.test(document.querySelector('#cmpCard .cmp-day').textContent), null, { timeout: 8000 });
  check('ปี 2025: รวม +฿(20×(10−11.25)) = −฿25', ((await T4('#cmpCard .cmp-sumtotal')) || '').includes('−฿25'), await T4('#cmpCard .cmp-sumtotal'));
  check('ปี 2025: ปุ่มถัดไปกดได้ (ไป 2026 ได้) ', await pg4.evaluate(() => !document.querySelector('[data-cmpyear="1"]').disabled));
  await pg4.click('[data-cmpyear="1"]');
  await pg4.waitForFunction(() => /2569/.test(document.querySelector('#cmpCard .cmp-day').textContent), null, { timeout: 8000 });
  check('ปี 2026 (ปีนี้): ปุ่มถัดไปกดไม่ได้', await pg4.evaluate(() => document.querySelector('[data-cmpyear="1"]').disabled));
  // แก้ราคาวันนี้ ประวัติเก่าต้องไม่เปลี่ยน (ภาพนิ่ง)
  await pg4.click('[data-cmpview="day"]');
  await pg4.waitForSelector('[data-cmpprice]', { timeout: 8000 });
  await pg4.fill('[data-cmpprice="p7"]', '99');
  await pg4.dispatchEvent('[data-cmpprice="p7"]', 'input');
  check('พิมพ์ราคาอื่นวันนี้: compareLots/compareUses ในที่เก็บไม่เปลี่ยน (uses เป็นภาพนิ่ง)', JSON.stringify(await pg4.evaluate(() => [window.__store.compareLots, window.__store['compareUses:2026-12'], window.__store['compareUses:2026-11'], window.__store['compareUses:2025-12']])) === before4);
  check('สรุป/ดูเดือนไม่เขียนอะไรเลย', (await pg4.evaluate(() => window.__writes.filter(w => !/dayRevs/.test(w.key)).length)) === 0, await pg4.evaluate(() => window.__writes.map(w => w.op + ':' + w.key)));
  check('ไม่ล้นจอ 420px (แท็บปี)', await (async () => { await pg4.click('[data-cmpview="year"]'); await pg4.waitForSelector('.cmp-tbl'); return pg4.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); })());
  await (await pg4.$('#cmpCard')).screenshot({ path: path.join(SHOT_DIR, 'make-vs-buy-year.png') }).catch(() => {});


  // ===== กลุ่ม 5: ข้อมูลใน storage ที่ถูกเขียนมาแปลกๆ (repo สาธารณะ) ต้องไม่รันสคริปต์ =====
  // วันที่แปลก: ใส่แท็กไว้ "ส่วนวัน" (ผ่าน .slice(0,5) จริง) และให้เรียงก่อนวันนี้ เพื่อให้เข้าเมนูเบิก/รายการล็อต
  const evil = { id: 'cl-<b>x', productId: 'p4', buyDate: '2026-0<img src=x onerror=window.__xss6=1>', qtyTotal: 10, pricePerKg: 100, extra: 0, note: '', draws: [{ id: 'cd-"><img src=x onerror=window.__xss7=1>', date: '<img src=x onerror=window.__xss7=1>', qtyUsed: 5, sellableQty: 5, totalCost: 500 }], uses: [] };
  const junk = [null, 5, 'x', [], { id: 'cl-junk', productId: 'p6', buyDate: '2026-12-01', qtyTotal: 5, pricePerKg: 10, extra: 0, draws: 'nope', uses: [null, 3] }, { id: 'cl-proto', productId: '__proto__', buyDate: '2026-12-01', qtyTotal: 1, pricePerKg: 1, extra: 0, draws: [], uses: [{ id: 'cu-p', date: '2026-12-02', qty: 1, buyPrice: 5, costPerUnit: 1, saving: 4 }] }];
  const junkUses = [null, 5, 'x', [], { id: 'cu-p', lotId: 'cl-proto', date: '2026-12-02', qty: 1, buyPrice: 5, costPerUnit: 1, saving: 4 }, { id: 'cu-nolot', date: '2026-12-02', qty: 1, saving: 99 }, { id: 'cu-wrongmonth', lotId: 'cl-junk', date: '2026-11-02', qty: 1, saving: 99 }, { id: 'cu-dup', lotId: 'cl-junk', date: '2026-12-02', qty: 1, buyPrice: 5, costPerUnit: 1, saving: 4 }, { id: 'cu-dup', lotId: 'cl-junk', date: '2026-12-02', qty: 1, buyPrice: 5, costPerUnit: 1, saving: 4 }, { id: 'cu-evil', lotId: '<img src=x onerror=window.__xss8=1>', date: '2026-12-03', qty: 1, saving: 1 }];
  const pg5 = await openApp(browser, { store: { 'compareUses:2026-12': junkUses, 'compareUses:2026-11': 'notarray',  ['day:' + TODAY]: mkDay({}), 'day:2026-12-02': mkDay({ purchases: [{ id: 'z', productId: 'p4', seller: '<img src=x onerror=window.__xss5=1>', qty: 10, price: 200, extra: 0, sellableQty: 10 }] }), compareLots: [evil, ...junk] }, date: TODAY });
  await pg5.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await pg5.evaluate(async () => { await switchTab('dashboard'); await renderCompareCard_(); });
  await pg5.evaluate(() => document.getElementById('cmpCard').classList.add('open'));
  await pg5.waitForSelector('#cmpCard .cmp-card', { timeout: 8000 });
  await pg5.click('[data-cmpdrawnew="p4"]').catch(() => {});
  await pg5.waitForTimeout(300);
  check('ผู้ขาย/วันที่ที่ฝังแท็ก: ไม่มี <img> โผล่ในการ์ด', await pg5.evaluate(() => !document.querySelector('#cmpCard img')));
  check('ผู้ขาย/วันที่ที่ฝังแท็ก: สคริปต์ไม่ถูกรัน', await pg5.evaluate(() => window.__xss5 === undefined && window.__xss6 === undefined && window.__xss7 === undefined && window.__xss8 === undefined));
  await pg5.evaluate(async () => { cmpState_.view = 'month'; cmpState_.ym = '2026-12'; cmpPaint_(); });
  check("ล็อต productId '__proto__': ไม่ทำให้ Object.prototype เปื้อน", await pg5.evaluate(() => ({}).saving === undefined && ({}).qty === undefined && Object.keys(Object.prototype).length === 0));
  check('ข้อมูลแปลก (null/ตัวเลข/draws ไม่ใช่อาเรย์) ไม่ทำให้การ์ดล่ม', await pg5.evaluate(() => !!document.querySelector('#cmpCard .cmp-card') && !/โหลดข้อมูลตัวเทียบไม่สำเร็จ/.test(document.querySelector('#cmpCard').textContent)));
  await pg5.evaluate(async () => { cmpState_.view = 'day'; cmpPaint_(); });
  check('การ์ดยังแสดงผลได้ (ไม่ล่มทั้งการ์ด)', await pg5.evaluate(() => !!document.querySelector('#cmpCard .cmp-prod')));


  // ===== กลุ่ม 6: uses แยกคีย์รายเดือน compareUses:YYYY-MM — คิดข้ามเดือน โหลดเฉพาะเดือนที่จำเป็น =====
  // ฟังก์ชันล้วน
  check('cmpMonthRange_: 2026-11..2026-12 = 2 เดือน, ข้ามปีถูก, ค่าแปลก = []', JSON.stringify(await ev(() => [cmpMonthRange_('2026-11', '2026-12'), cmpMonthRange_('2025-11', '2026-02'), cmpMonthRange_('x', '2026-12'), cmpMonthRange_('2026-13', '2026-12')])) === '[["2026-11","2026-12"],["2025-11","2025-12","2026-01","2026-02"],[],[]]');
  check('cmpMonthRange_: จำกัด 120 เดือนย้อนจากปลายทาง (กันวันที่แปลกโหลดเป็นพันคีย์)', await ev(() => { const r = cmpMonthRange_('1900-01', '2026-12'); return r.length === 120 && r[119] === '2026-12'; }));
  check('cmpUsesKey_: คีย์ตามเดือนของวันที่', (await ev(() => cmpUsesKey_('2026-12-03'))) === 'compareUses:2026-12');
  check('cmpAttachUses_: ประกอบ uses เข้าล็อตตามรหัสล็อต ไม่แก้ของเดิม', await ev(() => { const lots = [{ id: 'a', draws: [], uses: [] }, { id: 'b', draws: [], uses: [] }]; const out = cmpAttachUses_(lots, { '2026-11': [{ id: 'u1', lotId: 'a' }], '2026-12': [{ id: 'u2', lotId: 'a' }, { id: 'u3', lotId: 'zzz' }] }); return out[0].uses.length === 2 && out[1].uses.length === 0 && lots[0].uses.length === 0; }));
  check('รอบเบิกวันที่ 0000-00-00 ไม่ถูกนับเป็นรอบแรก (ช่วงเดือนไม่ว่าง)', JSON.stringify(await ev(() => cmpUseMonths_([{ draws: [{ date: '0000-00-00' }, { date: '2026-11-05' }] }], '2026-12-03'))) === '["2026-11","2026-12"]');
  check('uses ที่ qty/saving ไม่ใช่ตัวเลขถูกตัดตอนอ่าน (ไม่ทำให้ยอดเป็น NaN)', await ev(async () => { window.__store['compareUses:2026-12'] = [{ id: 'g', lotId: 'a', date: '2026-12-01', qty: 1, saving: 2 }, { id: 'n1', lotId: 'a', date: '2026-12-01', qty: 'abc', saving: 2 }, { id: 'n2', lotId: 'a', date: '2026-12-01', qty: 1 }]; const r = await loadCompareUses_(['2026-12']); delete window.__store['compareUses:2026-12']; return r['2026-12'].length === 1 && r['2026-12'][0].id === 'g'; }));
  check('uses เก่าที่ฝังใน compareLots ไม่ถูกอ่าน (cmpNorm_ ทิ้ง)', await ev(() => cmpNorm_([{ id: 'x', productId: 'p7', draws: [], uses: [{ id: 'k', date: '2026-12-01', qty: 1, saving: 999 }] }])[0].uses.length === 0));

  const lotA = { id: 'cl-a', productId: 'p4', buyDate: '2026-11-18', qtyTotal: 20, pricePerKg: 100, extra: 200, note: '', draws: [{ id: 'd1', date: '2026-11-20', qtyUsed: 10, sellableQty: 40, totalCost: 1100 }] };
  const lotLegacy = { id: 'cl-leg', productId: 'p7', buyDate: '2026-11-01', qtyTotal: 10, pricePerKg: 90, extra: 0, note: '', draws: [{ id: 'dl', date: '2026-11-02', qtyUsed: 5, sellableQty: 50, totalCost: 450 }], uses: [{ id: 'cu-leg', date: '2026-11-03', qty: 40, buyPrice: 30, costPerUnit: 9, saving: 999 }] };
  const useNov28 = { id: 'cu-2026-11-28-cl-a', lotId: 'cl-a', date: '2026-11-28', qty: 30, buyPrice: 30, costPerUnit: 27.5, saving: 75 };
  const store6 = {
    ['day:' + TODAY]: mkDay({}), compareLots: [lotA, lotLegacy], 'compareUses:2026-11': [useNov28],
    'compareUses:2026-09': [{ id: 'cu-2026-09-01-cl-a', lotId: 'cl-a', date: '2026-09-01', qty: 1, buyPrice: 1, costPerUnit: 1, saving: 0 }],
    'compareUses:2025-03': [{ id: 'cu-old', lotId: 'cl-a', date: '2025-03-05', qty: 2, buyPrice: 10, costPerUnit: 5, saving: 10 }],
  };
  const pg6 = await openApp(browser, { store: store6, date: TODAY });
  await pg6.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  pg6.on('dialog', d => d.accept());
  const e6 = (fn, arg) => pg6.evaluate(fn, arg);
  const st6 = key => e6(k => JSON.parse(JSON.stringify(window.__store[k] === undefined ? null : window.__store[k])), key);
  const wr6 = () => e6(() => window.__writes.filter(w => !/dayRevs/.test(w.key)).map(w => w.op + ':' + w.key));
  const bulk6 = () => e6(() => [...new Set(window.__bulkKeys.filter(k => k.startsWith('compareUses:')))].sort());
  await e6(() => {
    window.__store.settings = JSON.parse(JSON.stringify(settings));
    window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
    window.__bulkKeys = []; const b = window.bulkGetStorageImpl; window.__bulkOrig = b; window.bulkGetStorageImpl = async k => { window.__bulkKeys.push(...k); return b(k); };
    window.__writes = []; cmpLotsCache_ = null;
  });
  const freshAvail = (iso, pid) => e6(async ([iso, pid]) => { const b = await loadCompareLots_(true); const by = await loadCompareUses_(cmpUseMonths_(b, iso)); return cmpEvaluate_(cmpAttachUses_(b, by), pid, iso, 1, 1).avail; }, [iso, pid]);

  // 1) FIFO ข้ามเดือน: ใช้ไปแล้ว 30 เมื่อ 11-28 (คีย์ 2026-11) ต้องถูกนับตอนบันทึกวัน 12-03 (คีย์ 2026-12)
  const r1 = await e6(() => cmpSaveUse_('p4', '2026-12-03', 15, 60));
  check('ข้ามเดือน: ใช้ไปแล้ว 30 (พ.ย.) → ทำได้เหลือ 10 ใช้ 15 ได้ 10 ขาด 5 ประหยัด +325', r1 && r1.avail === 10 && r1.covered === 10 && r1.short === 5 && r1.saving === 325, r1);
  const k1 = await bulk6();
  check('โหลดเฉพาะเดือนที่จำเป็น: 2026-11 กับ 2026-12 (ไม่โหลด 2026-09 / 2025-03 ที่เก่ากว่ารอบเบิกแรก)', JSON.stringify(k1) === '["compareUses:2026-11","compareUses:2026-12"]', k1);
  const w1 = await wr6();
  check('เขียนเฉพาะ patchOps compareUses:2026-12 ครั้งเดียว (ไม่แตะ compareLots / ไม่มี set)', JSON.stringify(w1) === '["patchOps:compareUses:2026-12"]', w1);
  check('compareUses:2026-11 (เดือนก่อน) ไม่เปลี่ยน', JSON.stringify(await st6('compareUses:2026-11')) === JSON.stringify([useNov28]));
  const dec1 = await st6('compareUses:2026-12');
  check('รายการที่เก็บ: id cu-2026-12-03-cl-a, lotId, qty 10 (ส่วนที่ขาดไม่บันทึก), ไม่มีฟิลด์เกิน', dec1.length === 1 && dec1[0].id === 'cu-2026-12-03-cl-a' && dec1[0].lotId === 'cl-a' && dec1[0].date === '2026-12-03' && dec1[0].qty === 10 && dec1[0].buyPrice === 60 && dec1[0].saving === 325 && Object.keys(dec1[0]).sort().join() === 'buyPrice,costPerUnit,date,id,lotId,qty,saving', dec1);

  // 2) กดบันทึกซ้ำ/อีกเครื่องเขียนวันเดียวกัน = แทนที่ ไม่นับซ้ำ
  await e6(() => { window.__store['compareUses:2026-12'].push({ id: 'cu-other-device', lotId: 'cl-a', date: '2026-12-03', qty: 7, buyPrice: 60, costPerUnit: 27.5, saving: 227.5 }); });
  await e6(() => Promise.all([cmpSaveUse_('p4', '2026-12-03', 6, 60), cmpSaveUse_('p4', '2026-12-03', 6, 60)]));
  const dec2 = await st6('compareUses:2026-12');
  check('บันทึกซ้ำ (กดรัว + มีรายการอีกเครื่องของวัน/ล็อตเดียวกัน): เหลือชุดเดียว qty 6 ประหยัด 6×(60−27.5)=195', dec2.length === 1 && dec2[0].id === 'cu-2026-12-03-cl-a' && dec2[0].qty === 6 && dec2[0].saving === 195, dec2);
  check('compareUses:2026-11 ยังไม่เปลี่ยนหลังบันทึกซ้ำ', JSON.stringify(await st6('compareUses:2026-11')) === JSON.stringify([useNov28]));

  // 3) ล็อกปิดเดือนไม่ขวางตัวเทียบ (ไม่ใช่ข้อมูลบัญชี) แต่ยังล็อกวันจริง
  await e6(() => { closedMonths_ = { '2026-12': { at: 1, dev: 'x' } }; });
  const dayBlocked = await e6(async () => { try{ await window.storage.set('day:2026-12-03', '{}'); return false; }catch(e){ return !!e.monthLocked; } });
  await e6(() => cmpSaveUse_('p4', '2026-12-03', 4, 60));
  await e6(() => { closedMonths_ = {}; });
  const dec3 = await st6('compareUses:2026-12');
  check('เดือนที่ปิดแล้ว: เขียนวันจริงถูกล็อก แต่บันทึกใช้ของตัวเทียบยังเขียนได้ (qty 4)', dayBlocked === true && dec3.length === 1 && dec3[0].qty === 4, { dayBlocked, dec3 });

  // 4) กรอกย้อนวันข้ามเดือน: เขียนลงเดือนของวันนั้น ไม่แตะเดือนอื่น; ของที่ทำได้คงเหลือวันหลังลดลง
  await e6(() => cmpSaveUse_('p4', '2026-11-30', 5, 40));
  const nov4 = await st6('compareUses:2026-11');
  check('กรอกย้อน 11-30 → เขียนลง compareUses:2026-11 (ใหม่ cu-2026-11-30-cl-a ซ้อนกับของ 11-28 เดิม)', nov4.length === 2 && nov4.some(u => u.id === 'cu-2026-11-28-cl-a' && u.qty === 30) && nov4.some(u => u.id === 'cu-2026-11-30-cl-a' && u.qty === 5 && u.saving === 62.5), nov4);
  check('กรอกย้อนแล้ว compareUses:2026-12 ไม่เปลี่ยน (ภาพนิ่งของวัน 12-03 คงเดิม)', JSON.stringify(await st6('compareUses:2026-12')) === JSON.stringify(dec3));
  check('ทำได้คงเหลือ ณ 12-04 = 40−30−5−4 = 1 (รวมสองเดือน)', (await freshAvail('2026-12-04', 'p4')) === 1);

  // 5) ลบรอบเบิก/ล็อต: ต้องเห็นบันทึกใช้ที่อยู่เดือนถัดไป
  const d2 = await e6(() => cmpAddDraw_('cl-a', '2026-11-29', 5, 10));
  const lw0 = await e6(() => window.__writes.filter(w => w.key === 'compareLots').length);
  check('ลบรอบเบิก 11-29 ที่มีบันทึกใช้ 12-03 อยู่เดือนถัดไป = บล็อก ไม่เขียน compareLots', d2 && (await e6(([l, d]) => cmpDeleteDraw_(l, d), ['cl-a', d2.id])) === false && (await e6(() => window.__writes.filter(w => w.key === 'compareLots').length)) === lw0);
  await e6(() => { window.__store.compareLots.push({ id: 'cl-b', productId: 'p6', buyDate: '2026-11-10', qtyTotal: 5, pricePerKg: 10, extra: 0, note: '', draws: [] }, { id: 'cl-c', productId: 'p6', buyDate: '2026-12-01', qtyTotal: 5, pricePerKg: 10, extra: 0, note: '', draws: [] }); window.__store['compareUses:2026-12'].push({ id: 'cu-2026-12-02-cl-b', lotId: 'cl-b', date: '2026-12-02', qty: 1, buyPrice: 5, costPerUnit: 2, saving: 3 }); });
  check('ลบล็อตที่ไม่มีรอบเบิกแต่มีบันทึกใช้ในเดือนถัดไป = บล็อก', (await e6(() => cmpDeleteLot_('cl-b'))) === false && (await st6('compareLots')).some(l => l.id === 'cl-b'));
  check('ลบล็อตที่ไม่มีรอบเบิก/บันทึกใช้ = ลบได้', (await e6(() => cmpDeleteLot_('cl-c'))) === true && !(await st6('compareLots')).some(l => l.id === 'cl-c'));
  await e6(() => { window.__store['compareUses:2026-12'] = window.__store['compareUses:2026-12'].filter(u => u.id !== 'cu-2026-12-02-cl-b'); });

  // 6) ออฟไลน์ = ไม่เขียน
  const wBefore = (await wr6()).length;
  await e6(() => { window.__forceOffline = true; });
  check('ออฟไลน์: บันทึกใช้ไม่ได้ ไม่เขียน', (await e6(() => cmpSaveUse_('p4', '2026-12-03', 3, 60))) === null && (await wr6()).length === wBefore);
  await e6(() => { window.__forceOffline = false; });

  // 7) uses เก่าที่ฝังใน compareLots ไม่ถูกนับ (นางรม ทำได้ 50 ไม่ถูกหัก 40)
  check('uses เก่าฝังในล็อต (นางรม) ไม่ถูกนับ: ทำได้คงเหลือ 50', (await freshAvail('2026-12-03', 'p7')) === 50);

  // 8) ทุกการเขียนของกลุ่มนี้
  const wAll = await wr6();
  check('ทุกการเขียนเป็น patchOps ของ compareLots / compareUses:เดือน เท่านั้น (ไม่มี set / rawLots / day:*)', wAll.every(x => /^patchOps:(compareLots|compareUses:\d{4}-\d{2})$/.test(x)), [...new Set(wAll)]);

  // 9) การ์ด: เปิดแท็บเดือน/ปีไปเดือนที่ยังไม่เคยโหลด → โหลดตามต้องการ; โหลดพัง = ไม่เปลี่ยนหน้า
  await e6(async () => { cmpState_.iso = null; window.__bulkKeys = []; await switchTab('dashboard'); await renderCompareCard_(); });
  await pg6.evaluate(() => document.getElementById('cmpCard').classList.add('open'));
  await pg6.waitForSelector('#cmpCard .cmp-prod', { timeout: 8000 });
  const kDay = await bulk6();
  check('การ์ดแท็บวัน: โหลดแค่ 2026-11..2026-12 (ยังไม่แตะ 2025 / 2026-09)', JSON.stringify(kDay) === '["compareUses:2026-11","compareUses:2026-12"]', kDay);
  await e6(() => { cmpState_.ym = '2025-04'; });
  await pg6.click('[data-cmpview="month"]');
  await pg6.waitForSelector('[data-cmpmonth]', { timeout: 8000 });
  await pg6.click('[data-cmpmonth="-1"]');
  await pg6.waitForFunction(() => /มี\.ค\./.test(document.querySelector('#cmpCard .cmp-day').textContent), null, { timeout: 8000 });
  check('เลื่อนไป มี.ค. 2568: โหลด compareUses:2025-03 ตามต้องการ และโชว์ +฿10 นับ 1 วัน', (await bulk6()).includes('compareUses:2025-03') && /\+฿10/.test(await pg6.evaluate(() => document.querySelector('#cmpCard').textContent)) && /นับ 1 วัน/.test(await pg6.evaluate(() => document.querySelector('#cmpCard').textContent)));
  await e6(() => { window.bulkGetStorageImpl = async () => { throw new Error('net'); }; window.__toasts = []; });
  await pg6.click('[data-cmpmonth="-1"]');
  await pg6.waitForFunction(() => window.__toasts.some(t => /โหลดยอดเดือนนี้ไม่สำเร็จ/.test(t)), null, { timeout: 8000 });
  check('โหลดเดือนใหม่ไม่สำเร็จ: ไม่เปลี่ยนหน้า (ยังเป็น มี.ค.) ไม่โชว์ "—" หลอก', /มี\.ค\./.test(await pg6.evaluate(() => document.querySelector('#cmpCard .cmp-day').textContent)));
  await e6(() => { window.bulkGetStorageImpl = (() => { const b = window.__bulkOrig; return async k => { window.__bulkKeys.push(...k); return b(k); }; })(); });
  await pg6.click('[data-cmpview="year"]');
  await pg6.waitForSelector('.cmp-tbl', { timeout: 8000 });
  check('แท็บปี 2569: โหลดครบ 12 เดือน ≤ เดือนนี้ (รวม 2026-09)', (await bulk6()).includes('compareUses:2026-09') && (await bulk6()).includes('compareUses:2026-12'));
  await pg6.click('[data-cmpyear="-1"]');
  await pg6.waitForFunction(() => /2568/.test(document.querySelector('#cmpCard .cmp-day').textContent), null, { timeout: 8000 });
  check('ปี 2568: โหลด 2025-01..12 และรวม +฿10', (await bulk6()).includes('compareUses:2025-12') && /\+฿10/.test((await pg6.evaluate(() => document.querySelector('#cmpCard .cmp-sumtotal').textContent))));
  check('การเลื่อนดูเดือน/ปีไม่เขียนอะไรเพิ่ม', JSON.stringify(await wr6()) === JSON.stringify(wAll));

  await finish(browser);
})();
