const path = require('path');
const fs = require('fs');
const { launch, openApp, makeChecker } = require('../helpers');

// 🔥 เบิกก้อน (ย้อนหลัง): อ่านข้อความ → ดูก่อน → AY กดบันทึกเอง; FIFO ข้ามล็อต, costedQty 0 เสมอ, ไม่แตะรอบเดิม/ของเสีย, มีปัญหา = ล็อกปุ่ม
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const T = '2026-12-15';
const lot = (id, pid, buyDate, qty, price, draws = [], extra = 0) => ({ id, productId: pid, seller: 'ตลาด', sellerNote: '', buyDate, qtyTotal: qty, pricePerKg: price, extra, note: '', draws, billId: id });
const LOTS = () => [
  lot('o7', 'p7', '2026-12-07', 15, 180, [{ id: 'old1', date: '2026-12-07', qtyUsed: 10, sellableQty: 168, note: '', totalCost: 1800, costedQty: 100, claimedQty: 0 }]),
  lot('o8', 'p7', '2026-12-08', 15, 180, [], 30),
  lot('o10', 'p7', '2026-12-10', 20, 180),
  lot('c8', 'p4', '2026-12-08', 25, 130),
  lot('c10', 'p4', '2026-12-10', 20, 130),
  lot('h8', 'p6', '2026-12-08', 10, 110),
  lot('h10', 'p6', '2026-12-10', 10, 110),
];
const GOOD = [
  '# ธ.ค.',
  '2026-12-10 | ปู=หิ้วสุดท้าย+2หิ้ว>16 | เชอรี่=2หิ้ว>11ถุง | นางรม=6หลอด+8หลอด ได้ 237 กระปุก',
  '8/12/2569 | ปู=4หิ้ว>22 | เชอรี่=0 | นางรม=5หลอด+7หลอด>201',
  '2026-12-09 | นางรม=2หลอด>34',
].join('\n');

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const open = async (store, viewport = { width: 420, height: 1400 }) => {
    const page = await openApp(browser, { store, date: T, viewport });
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    await page.evaluate(async () => {
      rawLotsCache_ = null; wasteRecordsCache_ = null;
      await switchTab('purchase');
      const h = document.querySelector('#purchSecBulkDraw > h3');
      window.__startFolded = h.nextElementSibling.classList.contains('collapsed');
      purchHubSet_('t-draw', { noScroll: true });
      window.__writes.length = 0;
    });
    await page.waitForTimeout(300);
    return page;
  };
  const preview = async (page, text) => {
    await page.fill('#bulkDrawText', text);
    await page.click('#bulkDrawPreviewBtn');
    await page.waitForTimeout(250);
  };
  const state = page => page.evaluate(() => {
    const b = document.getElementById('bulkDrawSaveBtn');
    return { shown: b.style.display !== 'none', disabled: b.disabled, btn: b.textContent, text: document.getElementById('bulkDrawPreview').innerText,
      err: document.querySelectorAll('tr[data-bdraw="err"]:not(.bdraw-msgs)').length, dup: document.querySelectorAll('tr[data-bdraw="dup"]:not(.bdraw-msgs)').length,
      ok: document.querySelectorAll('tr[data-bdraw="ok"]:not(.bdraw-msgs)').length, writes: window.__writes.length };
  });
  const save = async page => { await page.click('#bulkDrawSaveBtn'); await page.waitForFunction(() => !bulkDrawInFlight_, null, { timeout: 10000 }); await page.waitForTimeout(200); };
  const draws = (page, id) => page.evaluate(id => window.__store.rawLots.find(l => l.id === id).draws, id);

  // 1) ตัวอย่างจริง: FIFO เรียงตามวันแม้วางสลับ, แปลงหน่วย, บันทึกคำขอเดียว
  {
    const page = await open({ rawLots: LOTS(), wasteRecords: [] });
    check('1 card folded by default, sits above 🧮 card', await page.evaluate(() => window.__startFolded && !!(document.getElementById('purchSecBulkDraw').compareDocumentPosition(document.getElementById('lotRetroCard')) & 4)));
    await preview(page, GOOD);
    const s = await state(page);
    check('1 preview: 6 ready, save enabled, no writes', s.ok === 6 && s.err === 0 && s.shown && !s.disabled && s.btn.includes('6 รายการ') && s.writes === 0, s);
    await save(page);
    const o7 = await draws(page, 'o7'), o8 = await draws(page, 'o8'), o10 = await draws(page, 'o10'), c8 = await draws(page, 'c8'), c10 = await draws(page, 'c10'), h8 = await draws(page, 'h8');
    check('1 FIFO oyster 5+7: old lot gives 5, next gives 7; yields sum to 201', o7.length === 2 && o7[1].qtyUsed === 5 && o8[0].qtyUsed === 7 && o7[1].sellableQty + o8[0].sellableQty === 201 && o8[0].date === '2026-12-08', { o7, o8 });
    check('1 oyster 9/12 2kg then 10/12 6 (rest of o8) + 8 (o10) = 237 jars', o8[1].qtyUsed === 2 && o8[2].qtyUsed === 6 && o10[0].qtyUsed === 8 && o8[2].sellableQty + o10[0].sellableQty === 237, { o8, o10 });
    check('1 หิ้วสุดท้าย+2หิ้ว = last 5kg of c8 + 10kg of c10, yield 16', c8.length === 2 && c8[0].qtyUsed === 20 && c8[1].qtyUsed === 5 && c10[0].qtyUsed === 10 && Math.abs(c8[1].sellableQty + c10[0].sellableQty - 16) < 0.001, { c8, c10 });
    check('1 cherry 2หิ้ว = 10kg → 11, เชอรี่=0 creates nothing', h8.length === 1 && h8[0].qtyUsed === 10 && h8[0].sellableQty === 11);
    check('1 totalCost = kg × lot cost/kg incl. transport share (182)', o8[0].totalCost === 7 * 182 && c8[0].totalCost === 2600, o8[0]);
    const r = await page.evaluate(() => {
      const all = window.__store.rawLots.flatMap(l => l.draws), nu = all.filter(d => d.source === 'bulk-draw');
      return { n: nu.length, zero: nu.every(d => d.costedQty === 0 && d.claimedQty === 0), uniq: new Set(all.map(d => d.id)).size === all.length,
        old: all.find(d => d.id === 'old1'), waste: window.__store.wasteRecords, lotWrites: window.__writes.filter(w => w.key === 'rawLots').map(w => w.op),
        money: window.__writes.filter(w => /^day:|wasteRecords|Bills/.test(w.key)).length, text: document.getElementById('bulkDrawText').value };
    });
    check('1 iron rule: 9 new draws all costedQty 0 / claimedQty 0, unique ids', r.n === 9 && r.zero && r.uniq, r.n);
    check('1 existing draw untouched, no waste, no day/bill writes', JSON.stringify(r.old) === JSON.stringify(LOTS()[0].draws[0]) && r.waste.length === 0 && r.money === 0, r);
    check('1 exactly one patchOps on rawLots, textarea cleared', r.lotWrites.length === 1 && r.lotWrites[0] === 'patchOps' && r.text === '', r.lotWrites);

    // 2) วางซ้ำ → ข้ามหมด; ติ๊ก "เบิกเพิ่ม" ทีละรายการถึงจะบันทึกได้
    await preview(page, GOOD);
    const d = await state(page);
    check('2 re-paste: all 6 skipped, no save button', d.dup === 6 && !d.shown, d);
    await preview(page, '2026-12-12 | เชอรี่=1หิ้ว>5');
    await save(page);
    await preview(page, '2026-12-12 | เชอรี่=1หิ้ว>5');
    await page.check('[data-bdrawmore]');
    await page.waitForTimeout(250);
    const m = await state(page);
    check('2 ticking "เบิกเพิ่ม" makes it ready with a warning', m.ok === 1 && m.shown && m.text.includes('เบิกเพิ่มจากที่มีอยู่แล้ว 5 กก.'), m);
    await save(page);
    check('2 second draw added', (await draws(page, 'h10')).length === 2);
    await page.close();
  }

  // 3) ข้อผิดพลาดทุกแบบ → แดง + ปุ่มล็อก แม้มีบรรทัดดีอยู่ด้วย
  {
    const page = await open({ rawLots: LOTS() });
    const cases = [
      ['2026-12-08 | ปู=6หิ้ว', 'ล็อตไม่พอ'],
      ['2026-12-05 | ปู=1หิ้ว', 'ล็อตไม่พอ'], // ล็อตซื้อหลังวันเบิก ห้ามใช้
      ['2026-12-08 | ปลาทู=1กก', 'ไม่รู้จักสินค้า'],
      ['2026-13-40 | ปู=1หิ้ว', 'วันผิด'],
      ['2026-12-08 | ปู=1ลัง', 'หน่วยไม่รู้จัก'],
      ['2026-12-08 | ปู=1constructor', 'หน่วยไม่รู้จัก'],
      ['2026-12-08 | นางรม=1หิ้ว>50', 'ใช้กับสินค้านี้ไม่ได้'],
      ['2026-12-08 | นางรม=5หลอด', 'ทำได้กี่กระปุก'],
      ['2026-12-08 | นางรม=5หลอด>80ถุง', 'ต้องเป็นกระปุก'],
      ['2026-12-20 | ปู=1หิ้ว', 'ยังมาไม่ถึง'],
      ['2026-12-08 | ปู=1หิ้ว\n2026-12-08 | ปู=1หิ้ว', 'ซ้ำในข้อความ'],
      ['2026-12-08 | ปู=-5', 'อ่านไม่ได้'],
      ['2026-12-08 | constructor=5กก>5', 'ไม่รู้จักสินค้า'],
      ['2026-12-08 | <img src=x onerror=window.__xss=1>=5', 'ไม่รู้จักสินค้า'],
    ];
    for (const [t, want] of cases) {
      await preview(page, t + '\n2026-12-11 | เชอรี่=1หิ้ว>5');
      const s = await state(page);
      check(`3 locked: ${t.slice(0, 40).replace('\n', ' / ')}`, s.err === 1 && s.text.includes(want) && s.shown && s.disabled, s.text.includes(want) ? undefined : s);
    }
    check('3 no HTML injection, no writes', await page.evaluate(() => !window.__xss && !document.querySelector('#bulkDrawPreview img') && window.__writes.length === 0));
    await preview(page, '2026-12-08 | ปู=1หิ้ว');
    const y = await state(page);
    check('3 crab without yield: allowed, says it used kg', y.shown && !y.disabled && y.text.includes('ไม่ได้ใส่ที่ทำได้'), y);
    await page.fill('#bulkDrawText', '2026-12-08 | ปู=2หิ้ว');
    check('3 editing after preview hides save', !(await state(page)).shown);
    await page.evaluate(() => { closedMonths_ = { '2026-12': { at: 1 } }; });
    await preview(page, '2026-12-08 | ปู=1หิ้ว>5');
    const c = await state(page);
    check('3 closed month blocked with reason', !c.shown && c.err === 1 && c.text.includes('ปิดแล้ว'), c);
    await page.close();
  }

  // 4) ล็อตเปลี่ยนจากเครื่องอื่นหลังกดดู → ไม่เขียน โชว์ตารางใหม่; เน็ตหลุดหลังเขียนเข้าแล้ว → ไม่ซ้ำ; เขียนไม่เข้า → ข้อความยังอยู่; ออฟไลน์/เกินขนาด → ไม่เขียน
  {
    const page = await open({ rawLots: LOTS() });
    const n = () => page.evaluate(() => window.__store.rawLots.flatMap(l => l.draws).filter(d => d.source === 'bulk-draw').length);
    await preview(page, '2026-12-08 | ปู=4หิ้ว>22');
    await page.evaluate(() => { window.__store.rawLots.find(l => l.id === 'c8').draws.push({ id: 'x1', date: '2026-12-09', qtyUsed: 10, sellableQty: 10, costedQty: 0 }); });
    await save(page);
    const s = await state(page);
    check('4 lot changed elsewhere: nothing saved, new preview shows shortage', (await n()) === 0 && s.err === 1 && s.disabled, s);

    await preview(page, '2026-12-08 | ปู=1หิ้ว>5');
    await page.evaluate(() => { window.__orig = window.storage.patchOps; window.storage.patchOps = async (...a) => { await window.__orig.apply(window.storage, a); throw new Error('timeout'); }; });
    await save(page);
    check('4 slow reply but written: reported saved, once', (await n()) === 1 && (await state(page)).text.includes('✓ บันทึกแล้ว'));

    // ติ๊กเบิกเพิ่ม + เขียนเข้าแล้วแต่ตอบไม่ทัน + โหลดเช็คล้มด้วย → กดดูใหม่ต้องข้าม ไม่เบิกซ้ำ
    await preview(page, '2026-12-08 | ปู=1หิ้ว>5');
    await page.check('[data-bdrawmore]'); await page.waitForTimeout(250);
    await page.evaluate(() => {
      const get = window.storage.get; let wrote = false;
      window.storage.patchOps = async (...a) => { await window.__orig.apply(window.storage, a); wrote = true; throw new Error('timeout'); };
      window.storage.get = async k => { if (wrote && k === 'rawLots') { window.storage.get = get; throw new Error('net'); } return get.call(window.storage, k); };
    });
    await save(page);
    const before = await n();
    await page.click('#bulkDrawPreviewBtn'); await page.waitForTimeout(250);
    const rs = await state(page);
    check('4 unknown result after "เบิกเพิ่ม": re-preview skips, cannot double-draw', before === 2 && rs.dup === 1 && !rs.shown, rs);
    await page.evaluate(() => { const l = window.__store.rawLots.find(x => x.id === 'c8'); l.draws.pop(); window.__store.rawLots.push(Object.assign({}, l, { id: 'nodate', buyDate: undefined, draws: [] })); });
    await preview(page, '2026-12-09 | ปู=1หิ้ว>5');
    await page.check('[data-bdrawmore]'); await page.waitForTimeout(250);
    check('4 lot without buyDate is ignored with a warning', (await state(page)).text.includes('ไม่มีวันซื้อ'));
    await page.evaluate(() => { window.__store.rawLots.pop(); });

    await page.evaluate(() => { window.storage.patchOps = async () => { throw new Error('net'); }; });
    await preview(page, '2026-12-11 | ปู=1หิ้ว>5');
    await save(page);
    const f = await page.evaluate(() => ({ t: document.getElementById('bulkDrawText').value, p: document.getElementById('bulkDrawPreview').innerText, lock: window.__store.lotSettleLock }));
    check('4 write failed: not saved, text kept, lock released', (await n()) === 1 && f.t.includes('ปู=1หิ้ว') && f.p.includes('ยังไม่ยืนยัน') && f.lock.dev === null, f);
    await page.evaluate(() => { window.storage.patchOps = window.__orig; });

    await preview(page, '2026-12-11 | ปู=1หิ้ว>5');
    await page.evaluate(() => { window.__forceOffline = true; });
    await page.click('#bulkDrawSaveBtn'); await page.waitForTimeout(150);
    check('4 offline: not saved, not queued', (await n()) === 1 && await page.evaluate(() => readOfflineQueue_().length === 0));
    await page.evaluate(() => { window.__forceOffline = false; window.__store.lotSettleLock = { dev: 'other', ts: Date.now(), token: 'z' }; });
    await save(page);
    const l = await state(page);
    check('4 other device holds lock: not saved, can retry', (await n()) === 1 && l.shown && !l.disabled && l.btn.includes('บันทึกทั้งหมด'), l);

    await page.evaluate(() => { window.__store.lotSettleLock = { dev: null, ts: 0 }; window.__store.rawLots[0].note = 'x'.repeat(48500); });
    await preview(page, '2026-12-11 | ปู=1หิ้ว>5');
    const b = await state(page);
    check('4 would exceed 50,000-char cell: locked with reason', b.shown && b.disabled && b.text.includes('เกินที่เก็บได้'), b);
    await page.close();
  }

  // 5) หน้าตา: มือถือเรียงลง / คอม 2 คอลัมน์ ปุ่มบันทึกมุมบนขวา — 4 ธีม ไม่ล้นจอ
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  for (const w of [360, 420, 768, 1200, 1536]) {
    const page = await open({ rawLots: LOTS() }, { width: w, height: 1400 });
    await preview(page, GOOD + '\n2026-12-11 | ปู=9หิ้ว>50 | เชอรี่=1หิ้ว');
    for (const th of ['', 'mermaid', 'sea', 'neon']) {
      await page.evaluate(t => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }, th);
      await page.waitForTimeout(350);
      const g = await page.evaluate(() => {
        const r = id => document.getElementById(id).getBoundingClientRect();
        const c = r('purchSecBulkDraw'), t = r('bulkDrawText'), p = r('bulkDrawPreview'), s = r('bulkDrawSaveBtn');
        const sc = document.querySelector('.bdraw-scroll');
        return { cw: Math.round(c.width), tableOver: sc.scrollWidth - sc.clientWidth, over: document.documentElement.scrollWidth - innerWidth, inside: [t, p, s].every(x => x.left >= c.left - 1 && x.right <= c.right + 1), side: p.left >= t.right, saveTop: s.bottom <= t.top + 1, saveBelow: s.top >= p.bottom, th: t.height };
      });
      const wide = g.side; // แบ่งซ้าย-ขวาตามความกว้างการ์ด (≥560px) ไม่ใช่จอ
      check(`5 ${w}px ${th || 'macaron'}: layout ok, no overflow`, g.over <= 0 && g.tableOver <= 1 && g.inside && (w > 420 || !wide) && (![768, 1536].includes(w) || wide) && (wide ? g.saveTop && g.th === 400 : g.saveBelow && g.th === 180), g);
      await (await page.$('#purchSecBulkDraw')).screenshot({ path: path.join(SHOT_DIR, `bulk-draw-${w}-${th || 'macaron'}.png`) });
    }
    await page.close();
  }
  await finish(browser);
})();
