const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ฟอร์มจดสต๊อก PR2 — เบิกล็อตหลายรอบ: แถวแยกต่อรอบ + เลือกล็อตได้ (ว่าง = ล็อตเก่าสุดก่อน), รอบใหม่ costedQty 0 เสมอ,
// รอบที่ตัดต้นทุน/เคลมแล้วไม่ถูกแตะ, รหัสตายตัว (ซิงค์ซ้ำ/ล้มกลางทางไม่ซ้ำ), ย้อนกลับได้, ย้ายร่างเก่าโดยวันที่ซิงค์แล้วยังซิงค์แล้ว
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const d1 = '2026-10-10', d2 = '2026-10-11';
  const LA = () => ({ id: 'LA', productId: 'p4', seller: 'ตลาดเอ', buyDate: '2026-10-01', qtyTotal: 10, pricePerKg: 200, billId: 'LA', draws: [] });
  const LB = () => ({ id: 'LB', productId: 'p4', seller: 'ตลาดบี', buyDate: '2026-10-05', qtyTotal: 10, pricePerKg: 300, billId: 'LB', draws: [] });
  const bills = () => [
    { id: 'lpLA', billId: 'LA', seller: 'ตลาดเอ', buyDate: '2026-10-01', amount: 2000, productLabel: 'x', paid: true, paidDate: '2026-10-02' },
    { id: 'lpLB', billId: 'LB', seller: 'ตลาดบี', buyDate: '2026-10-05', amount: 3000, productLabel: 'x', paid: false, paidDate: null },
  ];
  const day = () => mkDay({ orders: { '01': { p4: 2 } } });

  async function start(store, from, to, opts) {
    const page = await openApp(browser, { store, date: to, viewport: { width: 420, height: 1400 } });
    await page.evaluate(() => { window.__confirms = []; window.__ans = true; window.confirm = m => { window.__confirms.push(m); return window.__ans; }; });
    if (opts && opts.keepDraft) {
      await page.evaluate(() => { localStorage.removeItem('karmto_stockform_draft'); sfStep = 'all'; return switchTab('stockform'); });
      await page.waitForFunction(() => !!document.getElementById('sfStatus') && document.getElementById('sfStatus').textContent.length > 0, null, { timeout: 15000 });
      return page;
    }
    await page.evaluate(() => { localStorage.removeItem('karmto_stockform_draft'); sfStep = 'all'; return switchTab('stockform'); });
    await page.evaluate(([a, b]) => { document.getElementById('sfFromNew').value = a; document.getElementById('sfToNew').value = b; document.getElementById('sfStartBtn').click(); }, [from, to]);
    await page.waitForFunction(() => !!document.getElementById('sfStatus') && document.getElementById('sfStatus').textContent.length > 0, null, { timeout: 15000 });
    return page;
  }
  const clickSync = async (page) => {
    await page.evaluate(() => { document.getElementById('sfPreview').innerHTML = ''; document.getElementById('sfCheckBtn').click(); });
    await page.waitForFunction(() => { const t = document.getElementById('sfPreview').textContent; return t.length > 0 && !t.includes('กำลังตรวจ'); }, null, { timeout: 20000 });
    return page.evaluate(() => ({ text: document.getElementById('sfPreview').textContent, apply: !!document.getElementById('sfApplyBtn') }));
  };
  const apply = async (page) => {
    await page.evaluate(() => document.getElementById('sfApplyBtn').click());
    await page.waitForFunction(() => !document.getElementById('sfPreview').textContent.includes('กำลังซิงค์') && !document.querySelector('#sfPreview #sfApplyBtn'), null, { timeout: 20000 });
    await page.waitForTimeout(400);
  };
  const dataWrites = page => page.evaluate(() => window.__writes.filter(w => String(w.key).startsWith('day:') || ['rawLots', 'wasteRecords', 'lotProductBills', 'lotTransportBills'].includes(w.key)));
  const tickDone = (page, ...days) => page.evaluate(ds => { sfDraft.done = Object.fromEntries(ds.map(d => [d, true])); sfAfterEdit_(); }, days);
  const draws = page => page.evaluate(() => Object.fromEntries(window.__store.rawLots.map(l => [l.id, (l.draws || []).map(d => ({ id: d.id, date: d.date, kg: d.qtyUsed, y: d.sellableQty, c: d.costedQty, note: d.note, tc: d.totalCost }))])));
  const rows = (page, d) => page.evaluate(d => sfCell(d, 'p4').draws.map(r => ({ rowId: r.rowId, own: r.own, lotId: r.lotId, kg: r.kg, y: r.yield })), d);
  // ตรวจการเขียน rawLots: ทุกอันเป็น patchOps, ไม่มี set ทั้งก้อน, รอบที่เพิ่มมี costedQty 0, ไม่มีคำสั่งไหนตั้ง costedQty
  const rawLotsSafe = ws => ws.filter(w => w.key === 'rawLots').every(w => w.op === 'patchOps' && (w.ops || []).every(o => {
    const n = o.nested || {};
    if (n.set && 'costedQty' in n.set) return false;
    if (o.set && 'costedQty' in o.set) return false;
    if (n.push) return n.push.costedQty === 0;
    return true;
  }));

  // ───────── 1) 2 รอบในวันเดียว (เลือกล็อต + ล็อตเก่าสุดก่อน) ─────────
  {
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA(), LB()], lotProductBills: bills() }, d1, d1);
    await page.click(`[data-sfadd="d|${d1}|p4"]`);
    await page.click(`[data-sfadd="d|${d1}|p4"]`);
    await page.selectOption(`[data-sfdr="${d1}|p4|0|lotId"]`, 'LB');
    await page.fill(`[data-sfdr="${d1}|p4|0|kg"]`, '3');
    await page.fill(`[data-sfdr="${d1}|p4|0|yield"]`, '3');
    await page.fill(`[data-sfdr="${d1}|p4|1|kg"]`, '4');
    await page.fill(`[data-sfdr="${d1}|p4|1|note"]`, 'รอบบ่าย <i>');
    const ui = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > window.innerWidth + 1, opts: [...document.querySelectorAll('[data-sfdr$="|0|lotId"] option')].map(o => o.textContent) }));
    check('Two draw rows with a lot picker; no horizontal overflow at 420px', !ui.overflow && ui.opts.length === 3 && ui.opts[0].includes('ล็อตเก่าสุดก่อน'), ui);
    await page.screenshot({ path: process.env.SF_SHOT || '/tmp/sf-multi-draw.png', fullPage: true });
    await tickDone(page, d1);
    const w0 = (await dataWrites(page)).length;
    const r1 = await clickSync(page);
    check('Preview lists both rounds (not costed) and writes nothing', r1.apply && r1.text.includes('รอบที่ 1') && r1.text.includes('รอบที่ 2') && r1.text.includes('ยังไม่ตัดต้นทุน') && (await dataWrites(page)).length === w0, r1.text.slice(0, 300));
    await apply(page);
    const rr = await rows(page, d1);
    const dw = await draws(page);
    check('Row 1 → lot B 3 kg; row 2 → oldest lot A 4 kg; both costedQty 0, fixed ids',
      dw.LB.length === 1 && dw.LB[0].kg === 3 && dw.LB[0].c === 0 && dw.LB[0].id === `sfd-${d1}-p4-${rr[0].rowId}-LB` &&
      dw.LA.length === 1 && dw.LA[0].kg === 4 && dw.LA[0].c === 0 && dw.LA[0].id === `sfd-${d1}-p4-${rr[1].rowId}-LA` && dw.LA[0].note === 'รอบบ่าย <i>' && dw.LA[0].tc === 800, dw);
    const ws = await dataWrites(page);
    check('rawLots writes are patch-only; every new draw costedQty 0; nothing sets costedQty', rawLotsSafe(ws) && ws.some(w => w.key === 'rawLots'), ws.map(w => w.op + ':' + w.key));
    check('Draft keeps a total mirror for older app versions (c.draw = 7 kg)', await page.evaluate(d => { const c = sfCell(d, 'p4'); return c.draw.kg === 7 && c.draw.yield === 7; }, d1));
    const r2 = await clickSync(page);
    check('Re-sync with no edits writes nothing', !r2.apply && r2.text.includes('ซิงค์ไปหมดแล้ว') && (await dataWrites(page)).length === ws.length, r2.text.slice(0, 100));

    // แก้ kg ล็อตเดิม 3 → 5: ลบ X แล้วเพิ่ม X (รหัสเดียวกัน) ; ย้อนกลับได้รอบเดิมครบทุกช่อง
    const before = (await draws(page)).LB[0];
    await page.fill(`[data-sfdr="${d1}|p4|0|kg"]`, '5');
    await page.fill(`[data-sfdr="${d1}|p4|0|yield"]`, '5');
    const r3 = await clickSync(page);
    check('Edit shows "แก้รอบเบิก 3 → 5"', r3.apply && r3.text.includes('แก้รอบเบิก') && r3.text.includes('3 → 5 กก.'), r3.text.slice(0, 300));
    const n3 = (await dataWrites(page)).length;
    await apply(page);
    const w3 = (await dataWrites(page)).slice(n3).find(w => w.key === 'rawLots');
    const seq = w3.ops.map(o => o.nested.remove ? 'rm:' + o.nested.remove.matchValue : 'push:' + o.nested.push.id);
    check('Ops: remove X then push X (same id)', seq.length === 2 && seq[0] === 'rm:' + before.id && seq[1] === 'push:' + before.id, seq);
    check('Lot B draw now 5 kg, still costedQty 0', (await draws(page)).LB[0].kg === 5 && (await draws(page)).LB[0].c === 0);
    await page.evaluate(async () => { await sfUndo_(); });
    await page.waitForTimeout(400);
    const und = (await draws(page)).LB;
    check('Undo restores the original draw exactly (kg/yield/note/totalCost/costedQty)', und.length === 1 && JSON.stringify(und[0]) === JSON.stringify(before), { und, before });
    // หลังย้อนกลับ แถวยังจับคู่ถูก — ซิงค์ใหม่ได้ผลเดิม
    const r4 = await clickSync(page);
    check('After undo the rows still match their draws (re-sync proposes the same edit)', r4.apply && r4.text.includes('3 → 5 กก.'), r4.text.slice(0, 300));
    await apply(page);
    // เปลี่ยนล็อต B → A แล้วย้อนกลับ
    await page.selectOption(`[data-sfdr="${d1}|p4|0|lotId"]`, 'LA');
    await clickSync(page); await apply(page);
    const ch = await draws(page);
    check('Switch lot B→A: B draw removed, A has the row\'s new draw', ch.LB.length === 0 && ch.LA.some(d => d.id === `sfd-${d1}-p4-${rr[0].rowId}-LA` && d.kg === 5 && d.c === 0), ch);
    await page.evaluate(async () => { await sfUndo_(); });
    await page.waitForTimeout(400);
    const ch2 = await draws(page);
    check('Undo lot switch → back on lot B', ch2.LB.length === 1 && ch2.LB[0].kg === 5 && !ch2.LA.some(d => d.id.includes(rr[0].rowId)), ch2);
    check('No rawLots write ever set costedQty', rawLotsSafe(await dataWrites(page)));
    await page.close();
  }

  // ───────── 2) ล็อตเหลือไม่พอ / ล็อตซื้อหลังวันเบิก / ไม่มีล็อต / หอยนางรมต้องใส่กระปุก ─────────
  {
    const LC = { id: 'LC', productId: 'p4', seller: 'ทีหลัง', buyDate: '2026-10-20', qtyTotal: 10, pricePerKg: 100, billId: 'LC', draws: [] };
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA(), LB(), LC], lotProductBills: bills() }, d1, d1);
    await tickDone(page, d1);
    await page.evaluate(d => { sfCell(d, 'p4').draws = [sfNewDrawRow_({ lotId: 'LB', kg: 12, yield: 12 })]; sfAfterEdit_(); }, d1);
    const w0 = (await dataWrites(page)).length;
    const a = await clickSync(page);
    check('Picked lot without enough left → error, no write', !a.apply && a.text.includes('เหลือ 10 กก. ไม่พอเบิก 12'), a.text.slice(0, 200));
    await page.evaluate(d => { sfCell(d, 'p4').draws = [sfNewDrawRow_({ lotId: 'LC', kg: 3, yield: 3 })]; sfAfterEdit_(); }, d1);
    const b = await clickSync(page);
    check('Lot bought after the draw date → error', !b.apply && b.text.includes('ซื้อหลังวันเบิก'), b.text.slice(0, 200));
    check('Lot bought after the draw date is not offered in the picker', await page.evaluate(d => { sfRenderBody_(); return ![...document.querySelectorAll(`[data-sfdr="${d}|p4|0|lotId"] option`)].some(o => o.value === 'LC' && !o.textContent.includes('ไม่มีแล้ว')); }, d1));
    await page.evaluate(d => { sfCell(d, 'p4').draws = [sfNewDrawRow_({ kg: 25, yield: 25 })]; sfAfterEdit_(); }, d1);
    const c = await clickSync(page);
    check('FIFO beyond all lots → error', !c.apply && (c.text.includes('ไม่พอเบิก') || c.text.includes('ไม่พอ')), c.text.slice(0, 200));
    await page.evaluate(d => { sfCell(d, 'p7').draws = [sfNewDrawRow_({ kg: 2 })]; sfCell(d, 'p4').draws = []; sfAfterEdit_(); }, d1);
    const e = await clickSync(page);
    check('Oyster draw row requires jar count', !e.apply && e.text.includes('ใส่จำนวนกระปุกที่ได้ด้วย'), e.text.slice(0, 200));
    check('No data written by any of the failed previews', (await dataWrites(page)).length === w0);
    await page.close();
  }

  // ───────── 3) ดึงข้อมูลเดิม: 3 รอบ = 3 แถว, รอบที่ตัดแล้ว 🔒 ไม่ถูกแตะ, ลบแถว ─────────
  {
    const la = LA(); la.draws = [
      { id: 'x1', date: d1, qtyUsed: 2, sellableQty: 2, note: 'ตัดแล้ว', totalCost: 400, costedQty: 2 },
      { id: 'x2', date: d1, qtyUsed: 1, sellableQty: 1, note: '', totalCost: 200, costedQty: 0 },
    ];
    const lb = LB(); lb.draws = [{ id: 'x3', date: d1, qtyUsed: 1, sellableQty: 1, note: '', totalCost: 300, costedQty: 0 }];
    const page = await start({ ['day:' + d1]: day(), rawLots: [la, lb], lotProductBills: bills() }, d1, d1);
    const rr = await rows(page, d1);
    check('Import: each system draw is its own row', rr.length === 3 && rr.map(r => r.own[0]).join() === 'x1,x2,x3' && rr[2].lotId === 'LB', rr);
    const lk = await page.evaluate(d => ({ dis: document.querySelector(`[data-sfdr="${d}|p4|0|kg"]`).disabled, del: !!document.querySelector(`[data-sfdel="d|${d}|p4|0"]`), lock: document.body.textContent.includes('ตัดต้นทุน/เคลมแล้ว — แก้ที่หน้าเบิกล็อต'), other: document.querySelector(`[data-sfdr="${d}|p4|1|kg"]`).disabled }), d1);
    check('Costed row is locked 🔒 (disabled, no delete); others editable', lk.dis && !lk.del && lk.lock && !lk.other, lk);
    await tickDone(page, d1);
    const r0 = await clickSync(page);
    check('Unchanged import → nothing to write for draws', !/แก้รอบเบิก|ลบรอบเบิก|เบิกล็อต 🦀/.test(r0.text), r0.text.slice(0, 200));
    await page.fill(`[data-sfdr="${d1}|p4|1|kg"]`, '1.5');
    await page.fill(`[data-sfdr="${d1}|p4|1|yield"]`, '1.5');
    await page.click(`[data-sfdel="d|${d1}|p4|2"]`);
    check('Deleting a row with a system draw asks to confirm', await page.evaluate(() => window.__confirms.some(m => m.includes('ลบรอบเบิกนี้'))));
    const r1 = await clickSync(page);
    check('Preview: edit row 2 + delete row 3', r1.apply && r1.text.includes('แก้รอบเบิก') && r1.text.includes('ลบรอบเบิก'), r1.text.slice(0, 300));
    await apply(page);
    const dw = await draws(page);
    check('Costed draw x1 untouched; x2 replaced by 1.5 kg (costedQty 0); x3 removed',
      JSON.stringify(dw.LA.find(d => d.id === 'x1')) === JSON.stringify({ id: 'x1', date: d1, kg: 2, y: 2, c: 2, note: 'ตัดแล้ว', tc: 400 }) &&
      !dw.LA.some(d => d.id === 'x2') && dw.LA.some(d => d.id.startsWith(`sfd-${d1}-p4-`) && d.kg === 1.5 && d.c === 0) && dw.LB.length === 0, dw);
    // พยายามแก้แถวที่ตัดแล้วผ่านร่างโดยตรง → แผนต้อง error ไม่เขียน
    await page.evaluate(d => { sfCell(d, 'p4').draws[0].kg = 3; sfCell(d, 'p4').draws[0].yield = 3; sfAfterEdit_(); }, d1);
    const w1 = (await dataWrites(page)).length;
    const r2 = await clickSync(page);
    check('Editing a costed draw via the draft → error, no write', !r2.apply && r2.text.includes('ตัดต้นทุนหรือมีเคลมไปแล้ว') && (await dataWrites(page)).length === w1, r2.text.slice(0, 200));
    await page.evaluate(d => { sfCell(d, 'p4').draws[0].kg = 2; sfCell(d, 'p4').draws[0].yield = 2; sfAfterEdit_(); }, d1);
    // อีกเครื่องเพิ่มรอบเบิกของวันนี้หลังดึงมา → error ไม่เขียน
    await page.evaluate(d => { window.__store.rawLots[0].draws.push({ id: 'ext', date: d, qtyUsed: 1, sellableQty: 1, costedQty: 0 }); }, d1);
    await page.fill(`[data-sfdr="${d1}|p4|1|kg"]`, '1');
    const r3 = await clickSync(page);
    check('A draw added elsewhere after import → error, no write', !r3.apply && r3.text.includes('ที่ฟอร์มไม่มี') && (await dataWrites(page)).length === w1, r3.text.slice(0, 200));
    await page.close();
  }

  // ───────── 4) ย้ายร่างเก่า draw:{kg} → แถว ─────────
  {
    const legacyCell = (kg, y) => ({ fresh: [], lots: [], draw: { kg, yield: y }, sent: '', waste: '', claim: '', base: { kg: 3, y: 3, w: 0 } });
    const mkDraft = (cell) => {
      // ร่างจริงมีเซลล์ครบทุกสินค้า (ดึงข้อมูลเดิมสร้างครบ)
      const empty = () => ({ fresh: [], lots: [], draw: { kg: '', yield: '' }, sent: '', waste: '', claim: '', base: { kg: 0, y: 0, w: 0 } });
      const dayObj = { p1: empty(), p2: empty(), p3: empty(), p4: cell, p5: empty(), p6: empty(), p7: empty() };
      const sig = JSON.stringify([dayObj, {}]); // ลายเซ็นแบบเก่า (iso === from, opening {})
      return { from: d1, to: d1, opening: {}, days: { [d1]: dayObj }, done: { [d1]: true }, synced: { [d1]: sig }, savedAt: '2026-10-10T00:00:00Z' };
    };
    const la = () => { const l = LA(); l.draws = [{ id: `sfd-${d1}-p4-LA`, date: d1, qtyUsed: 3, sellableQty: 3, note: 'จากฟอร์มจดสต๊อก', totalCost: 600, costedQty: 0 }]; return l; };
    // (ก) วันที่ซิงค์แล้ว ยอดตรงระบบ → แถวละรอบ ยังเป็น "ซิงค์แล้ว"
    {
      const store = { ['day:' + d1]: day(), rawLots: [la()], lotProductBills: bills(), stockFormDraft: mkDraft(legacyCell(3, 3)) };
      const page = await start(store, d1, d1, { keepDraft: true });
      const st = await page.evaluate(d => ({ rows: sfCell(d, 'p4').draws.map(r => [r.own.join(), r.lotId, r.kg]), synced: sfIsSynced_(d), mirror: sfCell(d, 'p4').draw }), d1);
      check('Legacy synced day migrates to one row per draw and stays "synced"', st.synced && st.rows.length === 1 && st.rows[0][0] === `sfd-${d1}-p4-LA` && st.rows[0][1] === 'LA' && st.mirror.kg === 3, st);
      const w0 = (await dataWrites(page)).length;
      const r = await clickSync(page);
      check('Migrated synced day: preview has nothing to write', !r.apply && r.text.includes('ซิงค์ไปหมดแล้ว') && (await dataWrites(page)).length === w0, r.text.slice(0, 120));
      // ดูตัวอย่างไม่ย้ายร่าง: ใส่เซลล์แบบเก่าเข้าไปตรงๆ แล้วกดดูตัวอย่าง → error ไม่เขียน และร่างยังเป็นแบบเก่า
      await page.evaluate(d => { sfDraft.days[d].p4 = { fresh: [], lots: [], draw: { kg: 4, yield: 4 }, sent: '', waste: '', claim: '', base: { kg: 3, y: 3, w: 0 } }; delete sfDraft.synced[d]; }, d1);
      const r2 = await clickSync(page);
      check('Preview never migrates: a legacy cell in the plan → error, no write', !r2.apply && r2.text.includes('ร่างรอบเบิกเป็นแบบเก่า') && (await dataWrites(page)).length === w0 && await page.evaluate(d => !Array.isArray(sfDraft.days[d].p4.draws), d1), r2.text.slice(0, 200));
      await page.close();
    }
    // (ข) แก้ไว้แต่ยังไม่ซิงค์ (ฟอร์ม 4 ≠ ระบบ 3) → 1 แถว FIFO แทนที่ทั้งวัน (พฤติกรรมเดิม)
    {
      const draft = mkDraft(legacyCell(4, 4)); delete draft.synced[d1];
      const store = { ['day:' + d1]: day(), rawLots: [la()], lotProductBills: bills(), stockFormDraft: draft };
      const page = await start(store, d1, d1, { keepDraft: true });
      const r = await clickSync(page);
      check('Legacy edited day: preview replaces the day\'s draw 3 → 4', r.apply && r.text.includes('3 → 4 กก.'), r.text.slice(0, 300));
      await apply(page);
      const dw = await draws(page);
      const rid = (await rows(page, d1))[0].rowId;
      check('Legacy draw replaced by the row\'s fixed-id draw (4 kg, costedQty 0)', dw.LA.length === 1 && dw.LA[0].id === `sfd-${d1}-p4-${rid}-LA` && dw.LA[0].kg === 4 && dw.LA[0].c === 0, dw);
      await page.close();
    }
  }

  // ───────── 4b) จุดที่ money-guard แนะนำ: ร่างเก่าที่ไม่เคยเห็นรอบในระบบ / รอบของแถวหายจากระบบ / หมายเหตุมีช่องว่าง ─────────
  {
    const empty = () => ({ fresh: [], lots: [], draw: { kg: '', yield: '' }, sent: '', waste: '', claim: '' }); // ไม่มี base = ไม่เคยดึงข้อมูลมา
    const dayObj = { p1: empty(), p2: empty(), p3: empty(), p4: Object.assign(empty(), { sent: '0' }), p5: empty(), p6: empty(), p7: empty() };
    const la = LA(); la.draws = [{ id: 'old1', date: d1, qtyUsed: 2, sellableQty: 2, note: 'หมายเหตุ ', totalCost: 400, costedQty: 0 }];
    const store = { ['day:' + d1]: day(), rawLots: [la], lotProductBills: bills(), stockFormDraft: { from: d1, to: d1, opening: {}, days: { [d1]: dayObj }, done: { [d1]: true }, savedAt: '2026-10-10T00:00:00Z' } };
    const page = await start(store, d1, d1, { keepDraft: true });
    const m = await page.evaluate(d => ({ rows: sfCell(d, 'p4').draws.length, rem: (sfCell(d, 'p4').removedDraws || []).length }), d1);
    check('Legacy blank cell that never saw the system draws does not queue them for deletion', m.rows === 0 && m.rem === 0, m);
    const w0 = (await dataWrites(page)).length;
    const r = await clickSync(page);
    check('…and the plan reports the unseen draw instead of deleting it', !r.apply && r.text.includes('ที่ฟอร์มไม่มี') && (await dataWrites(page)).length === w0, r.text.slice(0, 200));
    // ดึงข้อมูลใหม่ → แถวหมายเหตุ "หมายเหตุ " (มีช่องว่างท้าย) ต้องไม่ถูกเขียนใหม่
    await page.evaluate(async d => { await sfImportDays_([d]); sfDraft.done = { [d]: true }; sfAfterEdit_(); }, d1);
    const r2 = await clickSync(page);
    check('Note with trailing space is not treated as a change', !/แก้รอบเบิก|ลบรอบเบิก/.test(r2.text), r2.text.slice(0, 300));
    // รอบของแถวถูกลบที่อื่น และ base ถูกรีเฟรช → ห้ามสร้างกลับเอง
    await page.evaluate(d => { window.__store.rawLots[0].draws = []; sfCell(d, 'p4').base = { kg: 0, y: 0, w: 0 }; sfCell(d, 'p4').draws[0].kg = 2.5; sfCell(d, 'p4').draws[0].yield = 2.5; sfAfterEdit_(); }, d1);
    const w1 = (await dataWrites(page)).length;
    const r3 = await clickSync(page);
    check('A row whose draw vanished elsewhere → error, not re-created', !r3.apply && r3.text.includes('หายจากระบบ') && (await dataWrites(page)).length === w1, r3.text.slice(0, 200));
    await page.close();
  }

  // ───────── 5) เขียนล้มกลางทาง (rawLots ผ่าน, วันล้ม) → กดใหม่ไม่ซ้ำ ─────────
  {
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA(), LB()], lotProductBills: bills() }, d1, d1);
    await page.evaluate(d => { sfCell(d, 'p4').draws = [sfNewDrawRow_({ kg: 3, yield: 3 }), sfNewDrawRow_({ lotId: 'LB', kg: 2, yield: 2 })]; sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    await clickSync(page);
    await page.evaluate(d => { const orig = window.storage.patchOps.bind(window.storage); window.__orig = orig; window.storage.patchOps = async (k, o, r) => { if (k === 'day:' + d) throw new Error('boom'); return orig(k, o, r); }; }, d1);
    await apply(page);
    const mid = await draws(page);
    check('Half-written: draws created, day write failed', mid.LA.length === 1 && mid.LB.length === 1, mid);
    await page.evaluate(() => { window.storage.patchOps = window.__orig; });
    const r = await clickSync(page);
    check('Retry: no draw re-created (only the day\'s leftover remains)', r.apply && !r.text.includes('เบิกล็อต') && !r.text.includes('แก้รอบเบิก'), r.text.slice(0, 300));
    await apply(page);
    const fin = await draws(page);
    check('Retry wrote no duplicate draws', fin.LA.length === 1 && fin.LB.length === 1 && fin.LA[0].kg === 3 && fin.LB[0].kg === 2, fin);
    // รอบเบิกถูกย้ายวันที่ที่หน้าล็อต → error ไม่เขียน
    await page.evaluate(([a, b]) => { window.__store.rawLots[0].draws[0].date = b; sfCell(a, 'p4').draws[0].kg = 2.5; sfCell(a, 'p4').draws[0].yield = 2.5; sfAfterEdit_(); }, [d1, d2]);
    const w0 = (await dataWrites(page)).length;
    const r2 = await clickSync(page);
    check('Draw moved to another date elsewhere → error, no write', !r2.apply && (await dataWrites(page)).length === w0, r2.text.slice(0, 200));
    await page.close();
  }

  // ───────── 6) เบิกล็อตเดิมหลายวัน ข้ามสิ้นเดือน + มุมมองตาราง ─────────
  {
    const e1 = '2026-11-30', e2 = '2026-12-01';
    const page = await start({ ['day:' + e1]: day(), ['day:' + e2]: day(), rawLots: [LA()], lotProductBills: bills() }, e1, e2);
    await page.evaluate(() => { sfView = 'grid'; sfGridField = 'drawkg'; sfRenderBody_(); });
    await page.fill(`[data-sfdg="kg|${e1}|p4"]`, '3');
    await page.fill(`[data-sfdg="kg|${e2}|p4"]`, '4');
    check('Grid edits create one FIFO row per day', await page.evaluate(([a, b]) => sfCell(a, 'p4').draws.length === 1 && sfCell(b, 'p4').draws[0].kg === '4' && sfCell(a, 'p4').draws[0].lotId === '', [e1, e2]));
    await tickDone(page, e1, e2);
    const r = await clickSync(page);
    check('Two days across month end both draw from the same lot', r.apply && r.text.includes('2 วัน'), r.text.slice(0, 200));
    await apply(page);
    const dw = await draws(page);
    check('Lot A has a draw on each day (costedQty 0)', dw.LA.length === 2 && dw.LA.map(d => d.date).join() === `${e1},${e2}` && dw.LA.every(d => d.c === 0), dw);
    await page.close();
  }

  // ───────── 7) เดือนที่ปิดแล้ว ─────────
  {
    const page = await start({ ['day:' + d1]: day(), rawLots: [LA()], lotProductBills: bills(), closedMonths: { '2026-10': { at: '2026-11-01', dev: 'x' } } }, d1, d1);
    await page.evaluate(d => { sfCell(d, 'p4').draws = [sfNewDrawRow_({ kg: 3, yield: 3 })]; sfAfterEdit_(); }, d1);
    await tickDone(page, d1);
    const w0 = (await dataWrites(page)).length;
    const r = await clickSync(page);
    check('Closed month blocks draw sync', !r.apply && r.text.includes('ปิดแล้ว') && (await dataWrites(page)).length === w0, r.text.slice(0, 160));
    await page.close();
  }

  await finish(browser);
})();
