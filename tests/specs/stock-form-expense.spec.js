const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ฟอร์มจดสต๊อก ข้อ 32 PR 4 — การ์ด 💸 รายจ่ายกิจการ + ปุ่ม "+ เพิ่มรายจ่าย" (กางฟอร์มลงมา หมวด/ผู้รับเหมือนฟอร์มจริง)
// เงื่อนไข: เขียนทันทีทีละรายการ (patch push) เฉพาะตอนกดบันทึก+ยืนยัน, ไม่แตะร่าง/ลายเซ็นวัน, ล้มไม่ล้างฟอร์ม, กดซ้ำ/ลองใหม่ไม่ได้รายการซ้ำ,
// เดือนปิด = บล็อก, ตัวตรวจกลางเดียวกับฟอร์มจริง (ค่าสินค้า/ค่าส่ง/น้ำแข็ง), escape ชื่อ
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const d1 = '2026-10-10', d2 = '2026-10-11';
  const PHAT = 'พี่พัฒน์/ตลาด';

  async function start(store, from, to, theme) {
    const page = await openApp(browser, { store, date: to, viewport: { width: 420, height: 1400 } });
    await page.evaluate((theme) => {
      if (theme) document.documentElement.setAttribute('data-theme', theme);
      if (!settings.expenseCategories.includes('ค่าสินค้า')) settings.expenseCategories.splice(settings.expenseCategories.length - 1, 0, 'ค่าสินค้า');
      localStorage.removeItem('karmto_stockform_draft'); sfStep = 'all'; window.__confirms = []; window.__ans = true; window.confirm = m => { window.__confirms.push(m); return window.__ans; };
      window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
      return switchTab('stockform');
    }, theme || null);
    await page.evaluate(([a, b]) => { document.getElementById('sfFromNew').value = a; document.getElementById('sfToNew').value = b; document.getElementById('sfStartBtn').click(); }, [from, to]);
    await page.waitForFunction(() => !!document.getElementById('sfStatus') && document.getElementById('sfStatus').textContent.length > 0, null, { timeout: 15000 });
    await page.evaluate(d => { sfDay = d; sfView = 'day'; sfRenderBody_(); }, from);
    return page;
  }
  const expWrites = page => page.evaluate(() => window.__writes.filter(w => String(w.key).startsWith('day:') && JSON.stringify(w.ops || w.value || '').includes('expenses')));
  const allDataWrites = page => page.evaluate(() => window.__writes.filter(w => String(w.key).startsWith('day:') || ['rawLots', 'wasteRecords', 'lotProductBills', 'lotTransportBills'].includes(w.key)));
  const exps = (page, d) => page.evaluate(d => (window.__store['day:' + d].expenses || []).map(e => JSON.parse(JSON.stringify(e))), d);
  const click = (page, act) => page.evaluate(a => { const b = document.querySelector(`#sfExpBox [data-sfexp="${a}"]`); if (!b) throw new Error('no button ' + a); b.click(); }, act);
  const setF = (page, k, v) => page.evaluate(([k, v]) => {
    const el = document.querySelector(`#sfExpBox [data-sfx="${k}"]`); if (!el) throw new Error('no field ' + k);
    if (el.type === 'checkbox') { el.checked = !!v; el.dispatchEvent(new Event('change', { bubbles: true })); return; }
    el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  }, [k, v]);
  const setG = (page, i, f, v) => page.evaluate(([i, f, v]) => { const el = document.querySelector(`#sfExpBox [data-sfxg="${i}|${f}"]`); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, [i, f, v]);
  const save = async (page) => { await click(page, 'save'); await page.waitForFunction(() => !(sfExpForm_ && sfExpForm_.busy), null, { timeout: 10000 }); await page.waitForTimeout(100); };
  const toasts = page => page.evaluate(() => window.__toasts.join('|'));

  // ───────── 1) การ์ด + เปิดฟอร์ม: หมวด/ผู้รับเหมือนฟอร์มจริง, เติมค่าแรง 700, ไม่เขียนอะไรตอนเปิด ─────────
  {
    const page = await start({ ['day:' + d1]: mkDay({ expenses: [{ id: 'old1', category: 'อื่นๆ', seller: '', note: 'ของเดิม <i>x</i>', amount: 30, paid: false }] }), ['day:' + d2]: mkDay({}) }, d1, d2);
    const sig0 = await page.evaluate(d => sfDaySig_(d), d1);
    const c0 = await page.evaluate(() => ({ btn: !!document.querySelector('#sfExpBox [data-sfexp="open"]'), txt: document.getElementById('sfExpBox').textContent, iTag: !!document.querySelector('#sfExpBox i') }));
    check('Expense card shows existing expenses (escaped) + "+ เพิ่มรายจ่าย" button', c0.btn && c0.txt.includes('ของเดิม <i>x</i>') && !c0.iTag && c0.txt.includes('฿30') || (c0.btn && c0.txt.includes('ของเดิม') && !c0.iTag), c0.txt.slice(0, 200));
    await click(page, 'open');
    const f = await page.evaluate(() => {
      const cat = document.querySelector('#sfExpBox [data-sfx="cat"]'), pay = document.querySelector('#sfExpBox [data-sfx="payee"]');
      return { cats: [...cat.options].map(o => o.value), cat: cat.value, pays: [...pay.options].map(o => o.value), pay: pay.value, amt: document.querySelector('#sfExpBox [data-sfx="amount"]').value, set: settings.expenseCategories.slice() };
    });
    check('Form expands: categories = settings list, payees exclude ม๊ะก๊าด/มนต์, default พี่พัฒน์, prefill ค่าแรง 700', JSON.stringify(f.cats) === JSON.stringify(f.set) && !f.pays.includes('ม๊ะก๊าด') && !f.pays.includes('มนต์') && f.pays.includes('') && f.pay === PHAT && f.cat === 'ค่าแรง' && f.amt === '700', f);
    check('Opening the form writes nothing', (await allDataWrites(page)).length === 0);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check('No horizontal overflow at 420px with form open', !ov);
    await page.screenshot({ path: '/tmp/sf-exp-open.png', fullPage: true });

    // ยกเลิกที่ confirm = ไม่เขียน
    await page.evaluate(() => { window.__ans = false; });
    await save(page);
    check('Cancel at confirm → no write, form stays', (await expWrites(page)).length === 0 && await page.evaluate(() => !!(sfExpForm_ && sfExpForm_.open)));
    await page.evaluate(() => { window.__ans = true; window.__confirms = []; });
    await save(page);
    const e1 = await exps(page, d1);
    const w1 = await expWrites(page);
    const n1 = e1.find(e => e.category === 'ค่าแรง');
    check('Save → exactly 1 patchOps push on day d1 with ค่าแรง 700 พี่พัฒน์ paid:false; old item kept', w1.length === 1 && w1[0].op === 'patchOps' && w1[0].key === 'day:' + d1 && JSON.stringify(w1[0].ops).includes('"push"') && n1 && n1.amount === 700 && n1.seller === PHAT && n1.paid === false && e1.some(e => e.id === 'old1'), { w1, e1 });
    const cf = await page.evaluate(() => window.__confirms[0] || '');
    check('Confirm shows date, category, amount and that sync-undo will not remove it', cf.includes('10/10/2026') && cf.includes('ค่าแรง') && cf.includes('700') && cf.includes('ย้อนกลับการซิงค์จะไม่ลบ'), cf);
    const after = await page.evaluate(d => ({ sig: sfDaySig_(d), open: !!(sfExpForm_ && sfExpForm_.open), txt: document.getElementById('sfExpBox').textContent, onlyDay: window.__writes.every(w => w.key !== 'stockFormDraft' || !JSON.stringify(w).includes('ค่าแรง')) }), d1);
    check('Draft/day signature unchanged, form closed, list now shows the new item', after.sig === sig0 && !after.open && after.txt.includes('ค่าแรง') && after.onlyDay, after);

    // 2) น้ำแข็ง: มีค่าแรงแล้ว → เปิดใหม่เติมหมวดน้ำแข็ง; กดชิป 3 = ฿120
    await click(page, 'open');
    const cat2 = await page.evaluate(() => document.querySelector('#sfExpBox [data-sfx="cat"]').value);
    await click(page, 'ice|3');
    const amt2 = await page.evaluate(() => document.querySelector('#sfExpBox [data-sfx="amount"]').value);
    check('Ice: prefilled after wage; chip 3 → amount 120', cat2 === 'น้ำแข็ง' && amt2 === '120', { cat2, amt2 });
    await save(page);
    const ice = (await exps(page, d1)).find(e => e.category === 'น้ำแข็ง');
    check('Ice saved: note "3", amount 120, seller พี่พัฒน์', ice && ice.note === '3' && ice.amount === 120 && ice.seller === PHAT, ice);

    // 3) ค่าสินค้า หลายรายการ + ค่าส่ง (ตัวตรวจกลางเดียวกับฟอร์มจริง)
    await click(page, 'open');
    await setF(page, 'cat', 'ค่าสินค้า');
    await setG(page, 0, 'name', 'กุ้งตัด'); await setG(page, 0, 'qty', '2'); await setG(page, 0, 'price', '100');
    await click(page, 'gadd');
    await setG(page, 1, 'name', ''); await setG(page, 1, 'qty', '1'); await setG(page, 1, 'price', '50');
    const nW = (await expWrites(page)).length;
    await save(page);
    check('Goods with missing name → error toast, no write, form kept', (await expWrites(page)).length === nW && (await toasts(page)).includes('ต้องระบุชื่อ') && await page.evaluate(() => sfExpForm_ && sfExpForm_.goods.length === 2));
    await setG(page, 1, 'name', 'ถุง'); await setG(page, 1, 'extra', '5');
    await setF(page, 'shipOn', true);
    await setF(page, 'shipCarrier', 'Kerry'); await setF(page, 'shipPrice', '40');
    const amt3 = await page.evaluate(() => document.querySelector('#sfExpBox [data-sfx="amount"]').value);
    check('Goods total = 2×100 + 1×50+5 + ship 40 = 295 (amount readonly)', amt3 === '295' && await page.evaluate(() => document.querySelector('#sfExpBox [data-sfx="amount"]').readOnly), amt3);
    await save(page);
    const g = (await exps(page, d1)).find(e => e.category === 'ค่าสินค้า');
    check('Goods saved with items + shipping detail, amount 295', g && g.amount === 295 && g.items.length === 2 && g.items[1].extra === 5 && g.shipping && g.shipping.carrier === 'Kerry' && g.shipping.price === 40 && g.note.includes('กุ้งตัด'), g);

    // 4) ค่าส่ง/ลาล่า ต้องระบุขนส่ง
    await click(page, 'open');
    await setF(page, 'cat', 'ค่าส่ง/ลาล่า'); await setF(page, 'amount', '80');
    const nW2 = (await expWrites(page)).length;
    await save(page);
    check('Transport without carrier → error, no write', (await expWrites(page)).length === nW2 && (await toasts(page)).includes('ระบุขนส่ง'));
    await setF(page, 'carrier', 'Lalamove');
    await save(page);
    const t = (await exps(page, d1)).find(e => e.category === 'ค่าส่ง/ลาล่า');
    check('Transport saved with carrier detail + note default', t && t.carrier === 'Lalamove' && t.note === 'Lalamove' && t.amount === 80, t);

    // 5) จำนวนเงิน 0 / ติดลบ = ไม่เขียน
    await click(page, 'open');
    await setF(page, 'cat', 'อื่นๆ'); await setF(page, 'amount', '-5');
    const nW3 = (await expWrites(page)).length;
    await save(page);
    check('Negative amount → no write', (await expWrites(page)).length === nW3);

    // 6) ชื่อผู้รับพิมพ์เอง (อื่นๆ) มีแท็ก → escape ในรายการ
    await setF(page, 'payee', 'อื่นๆ');
    await setF(page, 'payeeOther', '<img src=x onerror="window.__x=1">');
    await setF(page, 'amount', '15'); await setF(page, 'note', '<b>n</b>');
    await save(page);
    const x = await page.evaluate(() => ({ img: !!document.querySelector('#sfExpBox img'), b: !!document.querySelector('#sfExpBox b b'), x: window.__x, txt: document.getElementById('sfExpBox').textContent }));
    check('Typed payee/note with HTML are shown as text (escaped)', !x.img && !x.x && x.txt.includes('<img src=x'), x);

    // 7) วันอื่นในงวด: ร่างของ d1 ไม่ไปโผล่ที่ d2 / บันทึกลง d2 ถูกวัน
    await page.evaluate(d => { sfDay = d; sfRenderBody_(); }, d2);
    await click(page, 'open');
    await setF(page, 'cat', 'ซ่อมบำรุง'); await setF(page, 'amount', '99');
    await save(page);
    const e2 = await exps(page, d2);
    check('Saved on the selected day (d2) only', e2.length === 1 && e2[0].category === 'ซ่อมบำรุง' && e2[0].amount === 99 && !(await exps(page, d1)).some(e => e.category === 'ซ่อมบำรุง'), e2);
    await page.close();
  }

  // ───────── 8) ล้ม: ไม่ล้างฟอร์ม; เขียนสำเร็จแต่คำตอบหาย → กดใหม่ไม่ซ้ำ; กดรัว = 1 รายการ ─────────
  {
    const page = await start({ ['day:' + d1]: mkDay({}) }, d1, d1);
    await click(page, 'open');
    await setF(page, 'cat', 'อื่นๆ'); await setF(page, 'amount', '55'); await setF(page, 'note', 'ทดสอบล้ม');
    await page.evaluate(d => { const orig = window.storage.patchOps.bind(window.storage); window.__orig = orig; window.storage.patchOps = async (k, o, r) => { if (k === 'day:' + d) throw new Error('boom'); return orig(k, o, r); }; }, d1);
    await save(page);
    const kept = await page.evaluate(() => ({ open: sfExpForm_ && sfExpForm_.open, note: sfExpForm_ && sfExpForm_.note, amt: document.querySelector('#sfExpBox [data-sfx="amount"]').value, dis: document.querySelector('#sfExpBox [data-sfexp="save"]').disabled }));
    check('Write fails → toast, form values kept, button usable again', kept.open && kept.note === 'ทดสอบล้ม' && kept.amt === '55' && !kept.dis && (await toasts(page)).includes('ไม่สำเร็จ') && (await exps(page, d1)).length === 0, kept);
    // ครั้งนี้เขียนเข้าไปจริงแต่คำตอบหาย
    await page.evaluate(d => { window.storage.patchOps = async (k, o, r) => { const res = await window.__orig(k, o, r); if (k === 'day:' + d) throw new Error('lost response'); return res; }; }, d1);
    await save(page);
    check('Write landed but response lost → 1 item, form kept', (await exps(page, d1)).length === 1 && await page.evaluate(() => !!(sfExpForm_ && sfExpForm_.open)));
    await page.evaluate(() => { window.storage.patchOps = window.__orig; });
    const wBefore = (await expWrites(page)).length;
    await save(page);
    const e = await exps(page, d1);
    check('Retry detects the saved item by reserved id → no duplicate, no new write, form closed', e.length === 1 && (await expWrites(page)).length === wBefore && (await toasts(page)).includes('ไม่เพิ่มซ้ำ') && await page.evaluate(() => !sfExpForm_), { e, t: await toasts(page) });

    // กดรัว 2 ครั้ง
    await click(page, 'open');
    await setF(page, 'cat', 'อื่นๆ'); await setF(page, 'amount', '11'); await setF(page, 'note', 'กดรัว');
    await page.evaluate(() => { sfExpSave_(); sfExpSave_(); });
    await page.waitForFunction(() => !sfExpForm_, null, { timeout: 10000 });
    check('Double tap → only one item', (await exps(page, d1)).filter(x => x.note === 'กดรัว').length === 1);
    await page.close();
  }

  // ───────── 9) เดือนปิด = บล็อก ─────────
  {
    const page = await start({ ['day:' + d1]: mkDay({}) }, d1, d1);
    await click(page, 'open');
    await setF(page, 'cat', 'อื่นๆ'); await setF(page, 'amount', '20');
    await page.evaluate(() => { closedMonths_ = { '2026-10': true }; window.__writes = []; });
    await save(page);
    check('Closed month → blocked before write, toast', (await allDataWrites(page)).length === 0 && (await toasts(page)).includes('ปิดแล้ว'));
    await page.evaluate(() => { sfExpForm_ = null; sfExpRender_(); });
    const dis = await page.evaluate(() => document.querySelector('#sfExpBox [data-sfexp="open"]').disabled);
    check('Closed month → "+ เพิ่มรายจ่าย" disabled', dis);
    await page.close();
  }

  // ───────── 10) ทุกธีม 420px ─────────
  for (const th of ['', 'mermaid', 'sea', 'neon']) {
    const page = await start({ ['day:' + d1]: mkDay({ expenses: [{ id: 'o', category: 'น้ำแข็ง', seller: PHAT, note: '2', amount: 80, paid: true }] }) }, d1, d1, th);
    await click(page, 'open');
    await setF(page, 'cat', 'ค่าสินค้า');
    const ov = await page.evaluate(() => { const b = document.getElementById('sfExpBox'); const br = b.getBoundingClientRect(); const lim = br.left + b.clientLeft + b.clientWidth + 0.5; return document.documentElement.scrollWidth > window.innerWidth + 1 || [...b.querySelectorAll('*')].some(e => e.getBoundingClientRect().right > lim); }); // ธีม neon การ์ดทุกใบมี scrollWidth เกิน 4px จากของตกแต่งธีม — เช็คลูกจริงแทน
    check(`Theme ${th || 'macaron'}: no overflow with goods form open`, !ov);
    await page.evaluate(() => document.getElementById('sfExpBox').scrollIntoView());
    await page.locator('#sfExpBox').screenshot({ path: `/tmp/sf-exp-${th || 'macaron'}.png` });
    await page.close();
  }

  await finish(browser);
})();
