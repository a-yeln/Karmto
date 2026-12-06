// ฟอร์มจดสต๊อกหลายช่วง (แท็บช่วง, AY 06/12/2026): แต่ละช่วงเก็บร่างแยกคีย์, แตะสลับไปมาได้, ช่วงห้ามซ้อนวัน,
// ยกมาวันแรกเลือกได้ (ปลายช่วงก่อนหน้าในร่าง / ข้อมูลในระบบ), ซิงค์ช่วงใหม่ถูกบล็อกจนกว่าช่วงเก่าซิงค์ครบ — และไม่เขียนข้อมูลจริงเลย
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const store = { ['day:2026-08-31']: mkDay({ leftoverOut: { p1: 4 } }), ['day:2026-09-30']: mkDay({ leftoverOut: { p1: 1 } }) };
  const page = await openApp(browser, { store, date: '2026-10-05', viewport: { width: 420, height: 1200 } });
  await page.clock.setFixedTime(new Date('2026-10-05T10:00:00+07:00'));
  await page.evaluate(() => { window.__writes.length = 0; window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(m); return o && o(m); }; });
  await page.evaluate(async () => { await switchTab('stockform'); });
  const start = async (a, b, openFrom) => {
    await page.evaluate(([a, b, of]) => {
      document.getElementById('sfFromNew').value = a; document.getElementById('sfToNew').value = b;
      if (of) { const r = document.querySelector(`input[name="sfOpenFrom"][value="${of}"]`); if (r) r.checked = true; }
      document.getElementById('sfStartBtn').click();
    }, [a, b, openFrom]);
  };
  const waitForm = () => page.waitForFunction(() => !!document.getElementById('sfBody') && document.getElementById('sfBody').innerHTML.length > 0, null, { timeout: 15000 });

  // ช่วงที่ 1 (ก.ย.) = คีย์เดิม stockFormDraft
  await start('2026-09-01', '2026-09-30');
  await waitForm();
  await page.evaluate(() => { sfDraft.opening.p1 = '10'; sfScheduleSave_(); });
  check('ช่วงแรกใช้คีย์เดิม stockFormDraft', await page.evaluate(() => sfKey === 'stockFormDraft'));
  const tabs1 = await page.evaluate(() => [...document.querySelectorAll('.sf-tab')].map(b => b.textContent.trim()));
  check('มีแท็บช่วง ก.ย. + ปุ่ม ➕ เพิ่มช่วง', tabs1.length === 2 && /1–30 ก\.ย\./.test(tabs1[0]) && /เพิ่มช่วง/.test(tabs1[1]), tabs1);

  // ➕ เพิ่มช่วง ต.ค.
  await page.click('.sf-tab.add');
  await page.waitForSelector('#sfStartBtn');
  const def = await page.evaluate(() => ({ f: document.getElementById('sfFromNew').value, t: document.getElementById('sfToNew').value, opt: document.querySelectorAll('input[name="sfOpenFrom"]').length }));
  check('ช่วงใหม่ตั้งต้นวันถัดจากช่วงล่าสุด ถึงสิ้นเดือน + มีตัวเลือกที่มาของยกมา', def.f === '2026-10-01' && def.t === '2026-10-31' && def.opt === 2, def);
  // ซ้อนวัน = บล็อก
  await start('2026-09-25', '2026-10-31', 'prev');
  await page.waitForTimeout(300);
  check('เลือกช่วงซ้อนวันกับช่วงเดิม = เตือน ไม่สร้าง', await page.evaluate(() => window.__toasts.some(t => /ซ้อน/.test(t)) && !!document.getElementById('sfStartBtn')));
  await start('2026-10-01', '2026-10-31', 'prev');
  await waitForm();
  const oct = await page.evaluate(() => ({ key: sfKey, src: sfCtx.openSrc, open: sfCompute_().res['2026-10-01'].p1.open, note: (document.querySelector('.sf-opennote') || {}).textContent || '' }));
  check('ช่วง ต.ค. เก็บคีย์แยก stockFormDraft:...', /^stockFormDraft:r[a-z0-9]+$/.test(oct.key), oct);
  check('ยกมาวันแรก ต.ค. = ปลายช่วง ก.ย. ในร่าง (10) ไม่ใช่ในระบบ (1)', oct.src === 'prev' && oct.open === 10 && /ก\.ย\./.test(oct.note), oct);

  // สลับไปมา
  await page.waitForTimeout(1800);
  const tabs2 = await page.evaluate(() => [...document.querySelectorAll('.sf-tab')].map(b => b.textContent.trim()));
  check('มี 2 แท็บช่วง + ➕', tabs2.length === 3, tabs2);
  await page.click('.sf-tab[data-sfrange="stockFormDraft"]');
  await waitForm();
  check('แตะแท็บ ก.ย. กลับมาที่ร่าง ก.ย. (ยกมาที่กรอกไว้ยังอยู่)', await page.evaluate(() => sfKey === 'stockFormDraft' && sfDraft.from === '2026-09-01' && sfDraft.opening.p1 === '10'));
  const octKey = oct.key;
  await page.click(`.sf-tab[data-sfrange="${octKey}"]`);
  await waitForm();
  check('แตะแท็บ ต.ค. กลับไปร่าง ต.ค.', await page.evaluate(() => sfDraft.from === '2026-10-01'));

  // ซิงค์ ต.ค. ก่อน ก.ย. = บล็อก
  // AY เลือก "เตือนแต่ซิงค์ได้": ไม่บล็อก แต่ขึ้นคำเตือน + ถามยืนยันตอนกดซิงค์ (กดยกเลิก = ไม่เขียนอะไร)
  const plan = await page.evaluate(async () => { sfDraft.done = { '2026-10-01': true }; const p = await sfBuildPlan_(); return { warn: p.olderWarn, errs: p.errors.map(e => e.msg), notes: p.notes.map(n => n.text) }; });
  check('ซิงค์ช่วง ต.ค. ก่อน ก.ย.: ขึ้นคำเตือน ไม่ใช่บล็อก', plan.warn.length === 1 && /ก\.ย\..*ยังซิงค์ไม่ครบ/.test(plan.warn[0]) && !plan.errs.some(m => /ยังซิงค์ไม่ครบ/.test(m)) && plan.notes.some(n => /ยังซิงค์ไม่ครบ/.test(n)), plan);
  const dlg = [];
  page.once('dialog', d => { dlg.push(d.message()); d.dismiss(); });
  const nW = await page.evaluate(() => window.__writes.length);
  await page.evaluate(async () => { sfLastPlan = Object.assign({ days: ['2026-10-01'], errors: [] }, { olderWarn: ['ช่วง 1–30 ก.ย. ยังซิงค์ไม่ครบ (0/30 วัน)'] }); await sfSync_(); });
  check('กดซิงค์แล้วถามยืนยัน — กดยกเลิก = ไม่เขียนอะไรเลย', dlg.length === 1 && /ยืนยันซิงค์ช่วงนี้ต่อ/.test(dlg[0]) && (await page.evaluate(() => window.__writes.length)) === nW, dlg);

  // ช่วงที่เลือก "ข้อมูลในระบบ"
  await page.evaluate(() => { const ks = Object.keys(window.__store); return ks; });
  await page.waitForTimeout(1800);
  const st = await page.evaluate(() => ({ legacy: window.__store.stockFormDraft && window.__store.stockFormDraft.from, oct: Object.keys(window.__store).filter(k => /^stockFormDraft:/.test(k)).map(k => window.__store[k].from) }));
  check('ร่างแต่ละช่วงอยู่คนละคีย์ในระบบ', st.legacy === '2026-09-01' && st.oct.length === 1 && st.oct[0] === '2026-10-01', st);
  const w = await page.evaluate(() => window.__writes.map(x => x.key || '').filter(k => !/^stockFormDraft(:|$)/.test(k) && !k.startsWith('actlog:') && k !== 'dayRevs'));
  check('ไม่เขียนข้อมูลจริงเลย (เขียนแต่ร่าง)', w.length === 0, w);
  check('ไม่ล้นจอ 420px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: __dirname + '/../test-results/sf-multi-range.png' });

  // รีโหลด: จำแท็บที่เปิดล่าสุด
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof sfKey !== 'undefined');
  check('รีโหลดแล้วจำแท็บล่าสุดในเครื่อง', await page.evaluate(k => sfKey === k, octKey));
  await finish(browser);
})();
