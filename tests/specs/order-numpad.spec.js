const { launch, openApp, makeChecker } = require('../helpers');

// ฟอร์มออเดอร์แผงตัวเลข 1C+ (AY เลือก 31/12): 7 สินค้าแถวเดียว, แป้นตัวเลข, ‹ ›, ➕ สินค้าอื่น, หมายเหตุ
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const errs = [];
  const page = await openApp(browser, { viewport: { width: 390, height: 844 } });
  page.on('pageerror', e => errs.push(e.message));
  let accept = true; const dlg = [];
  page.on('dialog', d => { dlg.push(d.message()); return accept ? d.accept() : d.dismiss(); });
  await page.evaluate(async () => { window.__noAfterSaveFlow = true; await switchTab('order'); openBranchForm_('02'); });
  await page.waitForTimeout(500);
  const key = k => page.click(`#orderFormBtnRow [data-ok="${k}"]`);
  const vals = () => page.evaluate(() => [...document.querySelectorAll('#productInputs .prodinput')].map(i => i.value).join('|'));
  const dayW = () => page.evaluate(() => window.__writes.filter(w => /^day:/.test(w.key)));
  const waitSaved = () => page.waitForFunction(() => document.getElementById('orderFormCard').dataset.save === 'saved', null, { timeout: 8000 });
  const order = c => page.evaluate(c => JSON.parse(JSON.stringify(window.__store['day:' + currentDate].orders[c] || {})), c);

  const g = await page.evaluate(() => {
    const t = [...document.querySelectorAll('.op-t')].map(x => x.getBoundingClientRect());
    return { n: t.length, one: t.every(r => Math.abs(r.top - t[0].top) < 4), ov: document.documentElement.scrollWidth <= innerWidth,
      keyH: Math.min(...[...document.querySelectorAll('#orderFormBtnRow button')].map(b => b.getBoundingClientRect().height)),
      on: document.querySelector('.op-t.on').dataset.optile, off: document.getElementById('saveRowBtn').classList.contains('fg-off'),
      pos: document.getElementById('orderTopPos').textContent, code: document.getElementById('orderTopCode').textContent,
      im: document.querySelector('.prodinput').getAttribute('inputmode') };
  });
  check('7 products in one row, keys >= 44px, no overflow, phone keyboard stays closed', g.n === 7 && g.one && g.ov && g.keyH >= 44 && g.im === 'none', g);
  check('Header shows code + position; first product active; save grey until filled', g.code === '02' && /^สาขาที่ \d+ จาก \d+/.test(g.pos) && g.on === 'p1' && g.off, g);

  await key('1'); await key('2'); await key('.'); await key('5'); await key('7');
  check('Pad types into the active product, 1 decimal max (what gets saved)', (await vals()) === '12.5||||||', await vals());
  await key('back');
  check('ลบ removes one digit', (await vals()) === '12.||||||', await vals());
  await key('back');
  await key('next'); await key('4');
  await page.click('[data-optile="p7"]'); await key('2'); await key('0');
  check('ถัดไป and tapping a tile move the active product', (await vals()) === '12|4|||||20', await vals());
  await page.click('[data-optile="p2"]'); await key('6');
  check('Coming back to a filled product: first digit replaces the old value', (await vals()) === '12|6|||||20', await vals());
  await page.keyboard.press('Enter');
  check('Computer keyboard: Enter = next product', (await page.evaluate(() => document.querySelector('.op-t.on').dataset.optile)) === 'p3');
  check('Typing writes nothing', (await dayW()).length === 0);

  // ➕ สินค้าอื่น + หมายเหตุ
  await page.click('#customItemOpenBtn');
  await page.fill('#customItemName', 'หัวกระสุน'); await page.fill('#customItemPrice', '90'); await page.fill('#customItemQty', '2');
  await page.click('#customItemOpenBtn'); await page.click('#saveRowBtn'); await page.waitForTimeout(200);
  check('Half-typed other item: ➕ keeps it and save refuses instead of dropping it from the bill', (await page.inputValue('#customItemName')) === 'หัวกระสุน' && (await dayW()).length === 0);
  await page.click('#customItemAddBtn');
  await page.click('[data-optile="p7"]');
  await page.click('#orderNoteBtn');
  await page.fill('#orderItemNote', 'ไซส์ใหญ่ <b>'); await page.fill('#orderBillNote', 'ส่งก่อน 10 โมง'); await page.check('#orderBillNoteShow');
  await page.screenshot({ path: '/tmp/order-pad-note.png' });
  check('Notes are staged only (no write before save)', (await dayW()).length === 0);
  await page.click('#saveRowBtn'); await waitSaved();
  const o = await order('02');
  const day = await page.evaluate(() => { const d = window.__store['day:' + currentDate]; return { it: d.itemNote['02'], b: d.billNote['02'], s: d.billNoteShowOnBill['02'] }; });
  check('Save writes exact quantities + other item', o.p1 === 12 && o.p2 === 6 && o.p3 === 0 && o.p7 === 20 && o.custom.length === 1 && o.custom[0].qty === 2 && o.custom[0].price === 90, o);
  check('Save writes notes to the existing bill fields', day.it.p7 === 'ไซส์ใหญ่ <b>' && day.b === 'ส่งก่อน 10 โมง' && day.s === true, day);
  const w = await dayW();
  check('Order is written first, one patch per field (never a whole-day set)', w.every(x => x.op === 'patchField') && w[0].path.join('.') === 'orders.02' && w.length === 4, w);

  // แก้ไข: โน้ตเดิมกลับมา, ไม่แก้ = ไม่เขียนซ้ำ
  await page.click('[data-ossedit]');
  const sum = await page.evaluate(() => ({ t: document.getElementById('orderNotesBox').textContent, b: document.querySelectorAll('#orderNotesBox b').length, dirty: orderFormDirty_() }));
  check('Saved notes show again, escaped, form not dirty', /ไซส์ใหญ่ <b>/.test(sum.t) && /ส่งก่อน 10 โมง/.test(sum.t) && sum.b === 0 && !sum.dirty, sum);
  await page.click('#saveRowBtn'); await waitSaved();
  check('Unchanged notes are not rewritten', (await dayW()).length === 5, (await dayW()).length);

  // บิลจ่ายแล้ว: รายละเอียดสินค้าถูกบล็อก บอกชัด ไม่เงียบ
  await page.evaluate(() => { window.__store['day:' + currentDate].billingPaid = {'02': 123}; });
  await page.click('[data-ossedit]');
  await page.click('[data-optile="p1"]');
  if (!(await page.isVisible('#orderItemNote'))) await page.click('#orderNoteBtn');
  await page.fill('#orderItemNote', 'เล็ก');
  await page.click('#saveRowBtn'); await waitSaved();
  const paid = await page.evaluate(() => ({ n: window.__store['day:' + currentDate].itemNote['02'], warn: (document.querySelector('#orderSaveState .oss-warn') || {}).textContent }));
  check('Paid bill: product note blocked with a visible warning', !paid.n.p1 && /กุ้งแช่/.test(paid.warn || ''), paid);

  // ‹ › + ล้าง
  await page.evaluate(() => openBranchForm_('03')); const sel = () => page.evaluate(() => document.getElementById('branchSelect').value);
  await page.click('#branchPrevBtn'); check('‹ goes to the previous branch even when recorded', (await sel()) === '02', await sel());
  await page.click('#branchNextBtn'); check('› goes to the next branch', (await sel()) === '03', await sel());
  await key('9'); accept = false; const before = dlg.length;
  await page.click('#branchPrevBtn'); await page.click('#clearRowBtn');
  check('‹ and ล้าง ask first; cancel keeps the numbers', dlg.length === before + 2 && (await sel()) === '03' && (await vals()) === '9||||||', { dlg, v: await vals() });
  accept = true; await page.click('#clearRowBtn');
  check('ล้าง empties the form', (await vals()) === '||||||', await vals());

  check('No page errors', errs.length === 0, errs);
  await finish(browser);
})();
