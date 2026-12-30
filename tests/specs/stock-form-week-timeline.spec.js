const { launch, mkDay, openApp, makeChecker } = require('../helpers');
// ฟอร์มจดสต๊อกแบบ 2A+2B (AY เลือก 31/12): แถบสัปดาห์ + ไทม์ไลน์ 5 ขั้น — หน้าจออย่างเดียว ไม่เปลี่ยนวิธีซิงค์/ลายเซ็นวัน
(async () => {
  const browser = await launch(); const { check, finish } = makeChecker();
  const from = '2026-12-20', d = '2026-12-30', to = '2026-12-31';
  const mk = () => ({
    ['day:' + d]: mkDay({ orders: { '01': { p1: 4, p4: 5 }, '02': { p4: 3 } },
      purchases: [{ id: 'a1', productId: 'p1', seller: 'มนต์', qty: 6, price: 130 }, { id: 'a2', productId: 'p5', seller: 'มนต์', qty: 2, price: 150 }],
      expenses: [{ id: 'e1', category: 'น้ำแข็ง', seller: '', note: '3', amount: 120 }] }),
    rawLots: [{ id: 'LA', productId: 'p4', seller: 'เจ้ตุ้ม', buyDate: '2026-12-10', qtyTotal: 30, pricePerKg: 148, billId: 'LA', draws: [{ id: 'dd', date: d, qtyUsed: 10, sellableQty: 9, costedQty: 0 }] },
      { id: 'LB', productId: 'p7', seller: 'เจ้ตุ้ม', buyDate: '2026-12-10', qtyTotal: 8, pricePerKg: 250, billId: 'LB', draws: [] }],
  });
  const start = async (viewport, theme) => {
    const page = await openApp(browser, { store: mk(), date: d, viewport });
    await page.evaluate(t => { if (t) document.documentElement.setAttribute('data-theme', t); window.confirm = () => true; localStorage.removeItem('karmto_stockform_draft'); return switchTab('stockform'); }, theme || '');
    await page.evaluate(([a, b]) => { document.getElementById('sfFromNew').value = a; document.getElementById('sfToNew').value = b; document.getElementById('sfStartBtn').click(); }, [from, to]);
    await page.waitForSelector('#sfTl', { timeout: 15000 });
    await page.evaluate(d => document.querySelector(`[data-sfday="${d}"]`).click(), d);
    await page.waitForTimeout(250);
    return page;
  };
  const open = page => page.evaluate(() => [...document.querySelectorAll('#sfTl .sft-s.open')].map(x => x.dataset.sfsStep).join());
  const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);

  const page = await start({ width: 430, height: 932 });
  const wk = await page.evaluate(() => { const w = document.getElementById('sfWeek'), on = w.querySelector('.on').getBoundingClientRect(); return { days: w.querySelectorAll('[data-sfday]').length, lbl: document.getElementById('sfWeekLbl').textContent, seen: on.left >= 0 && on.right <= innerWidth, first: w.querySelector('.sfw-d b').textContent, n: document.getElementById('sfDayN').textContent }; });
  check('แถบสัปดาห์: ครบ 12 วันในช่วง เริ่มวันอาทิตย์ เห็นวันที่เลือก', wk.days === 12 && wk.seen && wk.first === 'อา' && wk.lbl === 'ธ.ค. สัปดาห์ 5', wk);
  check('วันมี 4/5 ขั้น (ขาดของเสีย)', wk.n === '4/5 ขั้น', wk);
  await page.click('#sfTl .sft-h[data-sfstep="fresh"]');
  check('แตะขั้น = กางขั้นนั้นขั้นเดียว', await open(page) === 'fresh' && await vis(page, `[data-sff="${d}|p1|0|qty"]`) && !(await vis(page, `[data-sfw="${d}|p1"]`)));
  await page.fill(`[data-sff="${d}|p1|0|qty"]`, '7');
  const t1 = await page.evaluate(d => ({ sum: document.querySelector('[data-sfs-step=fresh] [data-sfsum]').textContent, cost: document.querySelector(`[data-sfout="cost|${d}|p1"]`).textContent, focus: document.activeElement.getAttribute('data-sff') }), d);
  check('แก้จำนวน → สรุปขั้นเปลี่ยนทันที โฟกัสไม่หลุด', /1,210/.test(t1.sum) && /910/.test(t1.cost) && t1.focus === `${d}|p1|0|qty`, t1);
  await page.fill(`[data-sff="${d}|p1|0|price"]`, '');
  const bad = await page.evaluate(d => ({ cls: document.querySelector('[data-sfs-step=fresh]').className, e: document.querySelector(`[data-sfout="errfresh|${d}|p1"]`).textContent, ring: document.querySelector(`[data-sfring="${d}"]`).className }), d);
  check('ลืมราคา → ขั้นซื้อสดแดง + วงของวันมีจุดแดง', /bad/.test(bad.cls) && /ยังไม่ใส่ราคา/.test(bad.e) && /bad/.test(bad.ring), bad);
  await page.fill(`[data-sff="${d}|p1|0|price"]`, '130');
  // ไม่มีของเสีย
  const sig0 = await page.evaluate(d => sfDaySig_(d), d);
  await page.click('[data-sfnw]');
  const nw = await page.evaluate(d => ({ sig: sfDaySig_(d), n: document.getElementById('sfDayN').textContent, f: sfDraft.noWaste[d] }), d);
  check('"ไม่มีของเสีย" → 5/5 ขั้น ลายเซ็นวัน (ที่ใช้ซิงค์) ไม่เปลี่ยน', nw.n === '5/5 ขั้น' && nw.sig === sig0 && nw.f === true, nw.n);
  await page.click('#sfTl .sft-h[data-sfstep="waste"]');
  await page.uncheck('#sfNoWaste');
  await page.fill(`[data-sfw="${d}|p4"]`, '1');
  await page.evaluate(() => document.getElementById('sfNoWaste').click());
  check('มีของเสียกรอกแล้ว ติ๊ก "ไม่มีของเสีย" ไม่ได้ ตัวเลขไม่หาย', await page.evaluate(d => !sfDraft.noWaste[d] && !document.getElementById('sfNoWaste').checked && sfDraft.days[d].p4.waste === '1', d));
  await page.fill(`[data-sfw="${d}|p4"]`, '');
  await page.click('#sfNoWaste');
  await page.fill(`[data-sfw="${d}|p4"]`, '2');
  check('ติ๊กไม่มีของเสียแล้วกรอกทีหลัง → ติ๊กหลุดเอง', await page.evaluate(d => !sfDraft.noWaste[d] && !document.getElementById('sfNoWaste').checked, d));
  // หลังซิงค์ล้ม ข้อมูลอ้างอิงถูกล้าง (sfCtx=null) ต้องยังกางขั้นได้
  await page.evaluate(() => { sfCtx = null; });
  await page.click('#sfTl .sft-h[data-sfstep="fresh"]');
  const o1 = await open(page); await page.waitForFunction(() => !!sfCtx, null, { timeout: 5000 });
  await page.evaluate(() => { sfCtx = null; }); await page.click('#sfAllBtn');
  const o2 = await open(page); await page.waitForFunction(() => !!sfCtx, null, { timeout: 5000 });
  await page.evaluate(() => { sfCtx = null; }); await page.click('#sfAllBtn'); await page.waitForFunction(() => !!sfCtx, null, { timeout: 5000 });
  check('ข้อมูลอ้างอิงถูกล้าง → ยังกางขั้น/กางทุกขั้นได้', o1 === 'fresh' && o2 === 'lot,fresh,waste,left,exp' && !(await open(page)).includes(','), [o1, o2]);
  const evil = await page.evaluate(async () => { const k = 'stockFormDraft:9'; const bad = { from: '2026-12-01', to: '2026-12-02"><img src=x>', days: {}, savedAt: '9' }; window.__store[k] = bad; const r = await sfLoadDraft_(k); delete window.__store[k]; return r; });
  check('ร่างที่วันที่เพี้ยน = ไม่โหลด', evil === null, evil);
  // ครบแล้ว + กางทุกขั้น
  await page.click(`[data-sfdone="${d}"]`);
  check('ติ๊กครบแล้ว → วงของวันเต็ม', /full/.test(await page.evaluate(d => document.querySelector(`[data-sfring="${d}"]`).className, d)));
  await page.click('#sfAllBtn');
  check('กางทุกขั้น', (await open(page)) === 'lot,fresh,waste,left,exp');
  await page.click('#sfAllBtn');
  // ปัดสัปดาห์: ป้ายเปลี่ยน วันที่เลือกไม่เปลี่ยน
  await page.evaluate(() => { document.getElementById('sfWeek').scrollLeft = 0; }); await page.waitForTimeout(400);
  check('ปัดสัปดาห์ → ป้ายเปลี่ยน แต่ไม่เปลี่ยนวันเอง', await page.evaluate(d => document.getElementById('sfWeekLbl').textContent === 'ธ.ค. สัปดาห์ 4' && sfDay === d, d));
  const w = await page.evaluate(() => window.__writes.filter(x => !/^stockFormDraft/.test(x.key)).map(x => x.key));
  check('ทั้งหมดนี้ไม่เขียนข้อมูลร้านเลย (มีแต่ร่างฟอร์ม)', w.length === 0, w);
  const emo = await page.evaluate(() => [...document.querySelectorAll('#sfRoot button')].map(b => { const c = b.cloneNode(true); c.querySelectorAll('.ki').forEach(x => x.remove()); return c.textContent; }).filter(t => /\p{Extended_Pictographic}/u.test(t)));
  check('ปุ่มในฟอร์มไม่มีอิโมจิดิบ', emo.length === 0, emo);
  await page.close();

  const shots = process.env.SF_SHOTS;
  for (const [vw, vh] of [[360, 800], [430, 932], [768, 1024], [1068, 712], [1366, 768]]) for (const th of ['', 'mermaid', 'sea', 'neon']) {
    const p = await start({ width: vw, height: vh }, th);
    const over = [];
    for (const st of ['lot', 'fresh', 'waste', 'left', 'exp', 'all']) {
      if (st === 'all') await p.click('#sfAllBtn'); else await p.evaluate(s => sfOpenStep_(s), st);
      await p.waitForTimeout(shots ? 350 : 30);
      const o = await p.evaluate(() => { const r = document.documentElement.scrollWidth > innerWidth + 1 ? ['page'] : []; document.querySelectorAll('#sfRoot .sft-b,#sfRoot .sfln,#sfRoot .sfr,#sfRoot .sft-h,#sfRoot .sfd-nav,#sfRoot .sfbt').forEach(e => { if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) r.push(e.className + ':' + e.textContent.slice(0, 20)); }); return r; });
      if (o.length) over.push(st + ' ' + o.join('|'));
      if (shots && (th === '' || (vw === 430 && st === 'lot'))) await p.screenshot({ path: `${shots}/${vw}-${th || 'macaron'}-${st}.png`, fullPage: vw !== 1068 });
    }
    check(`ไม่ล้น ${vw}px ${th || 'macaron'}`, over.length === 0, over);
    await p.close();
  }
  await finish(browser);
})();
