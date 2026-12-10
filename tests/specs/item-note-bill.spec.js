const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// รายละเอียดต่อสินค้า (day.itemNote[code][pid]) — วงเล็บเล็กต่อท้ายชื่อสินค้าในใบบิล เช่น "กุ้งตัดปาก (ไซส์รอง)" — ไม่กระทบยอดเงิน
const TODAY = '2026-11-16';
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
const seed = over => ({ ['day:' + TODAY]: mkDay(Object.assign({ orders: { '13S': { p3: 5, p1: 2 }, '21': { p3: 3 } } }, over || {})) });

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: seed(), date: TODAY });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await page.evaluate(async () => {
    window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); };
    window.__acts = []; const la = window.logActivity_; window.logActivity_ = t => { window.__acts.push(String(t)); return la(t); };
    await switchTab('billing');
  });
  await stripBanner(page);
  const amt = c => page.evaluate(c => branchBillAmount(dayData.orders[c], currentDate, dayData, c), c);
  const set = (c, pid, v) => page.evaluate(([c, pid, v]) => setItemNote_(c, pid, v, null), [c, pid, v]);
  const wr = () => page.evaluate(() => window.__writes.filter(x => x.key === 'day:2026-11-16').map(x => x.op + ' ' + JSON.stringify(x.path)));
  const clearW = () => page.evaluate(() => { window.__writes = []; window.__toasts = []; });
  const toasts = () => page.evaluate(() => window.__toasts.join('|'));
  const stored = (c, pid) => page.evaluate(([c, pid]) => ((window.__store['day:2026-11-16'].itemNote || {})[c] || {})[pid], [c, pid]);
  const ordersBefore = await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders));
  const rcOf = c => page.evaluate(c => { const r = computeReceiptData(c); return { sub: r.subtotal, total: r.total, items: r.items.map(i => JSON.stringify(i.note ? { p: i.p.id, q: i.qty, a: i.amount, n: i.note } : { p: i.p ? i.p.id : i.name, q: i.qty, a: i.amount })) }; }, c);

  // ข้อมูลเก่า
  const old = await page.evaluate(() => ({ has: typeof dayData.itemNote === 'object', n: itemNoteOf_(dayData, '13S', 'p3') }));
  check('ข้อมูลเก่าไม่มี itemNote → normalizeDay_ เติม {} ไม่มีรายละเอียด', old.has && old.n === '', old);
  const bad = await page.evaluate(() => [123, null, {}, ['x'], true].map(v => itemNoteOf_({ itemNote: { X: { p3: v } } }, 'X', 'p3')));
  check('ตัวอ่านทนค่าเสีย (ไม่ใช่ string → ว่าง)', bad.every(x => x === ''), bad);
  const base13 = await amt('13S'); const base21 = await amt('21');
  const rc0 = await rcOf('13S');
  check('ไม่มีรายละเอียด: รูปแถวเดิม (ไม่มีคีย์ note)', await page.evaluate(() => computeReceiptData('13S').items.every(i => !('note' in i))));

  // ตั้ง/ล้าง
  await clearW();
  check('ตั้ง "ไซส์รอง" ที่ 13S/p3 ได้', await set('13S', 'p3', 'ไซส์รอง') === true);
  check('เขียนแบบ patch ช่องเดียว itemNote.13S.p3 (ไม่มี set ทั้งก้อน)', JSON.stringify(await wr()) === JSON.stringify(['patchField ["itemNote","13S","p3"]']), await wr());
  check('ค่าที่เก็บ = ไซส์รอง; ออเดอร์ไม่ถูกแตะ', (await stored('13S', 'p3')) === 'ไซส์รอง' && (await page.evaluate(() => JSON.stringify(window.__store['day:2026-11-16'].orders))) === ordersBefore);
  check('log โชว์ค่าเก่า → ใหม่', (await page.evaluate(() => window.__acts)).some(t => /รายละเอียดสินค้า กุ้งตัดปาก "" → "ไซส์รอง" สาขา 13S/.test(t)), await page.evaluate(() => window.__acts));
  check('ยอดบิล/ผลรวมย่อยไม่เปลี่ยน (13S และ 21)', (await amt('13S')) === base13 && (await amt('21')) === base21 && (await rcOf('13S')).sub === rc0.sub && (await rcOf('13S')).total === rc0.total);
  const rc1 = await rcOf('13S');
  check('ใบบิล: แถวกุ้งตัดปากมี note แต่ qty/amount เท่าเดิม; แถวอื่นไม่มี note', rc1.items.some(x => x.includes('"n":"ไซส์รอง"') && x.includes('"p":"p3"')) && rc1.items.filter(x => x.includes('"n"')).length === 1, rc1.items);
  check('ใส่ค่าเดิมซ้ำ = ไม่เขียน', (await clearW(), await set('13S', 'p3', 'ไซส์รอง')) === true && (await wr()).length === 0);

  // ทำความสะอาดข้อความ
  await set('13S', 'p3', '  ไซส์\n  รอง \t\t ใหญ่  ');
  check('ล้างช่องว่างซ้ำ/ขึ้นบรรทัดใหม่ → "ไซส์ รอง ใหญ่"', (await stored('13S', 'p3')) === 'ไซส์ รอง ใหญ่', await stored('13S', 'p3'));
  await set('13S', 'p3', 'ก'.repeat(60));
  check('ยาวเกิน 40 ตัว → ตัดเหลือ 40', (await stored('13S', 'p3')) === 'ก'.repeat(40), (await stored('13S', 'p3')).length);

  // ปฏิเสธ
  await clearW();
  check('สินค้าที่สาขาไม่ได้สั่ง (21/p1) ปฏิเสธ ไม่เขียน', await set('21', 'p1', 'x') === false && (await wr()).length === 0 && /ไม่ได้สั่ง/.test(await toasts()));
  check('pid ไม่รู้จัก ปฏิเสธ ไม่เขียน', await set('13S', 'p99', 'x') === false && (await wr()).length === 0);

  // XSS: การ์ดบิล escape + ข้อความคัดลอกไม่แตก
  const evil = '<img src=x onerror=window.__pwn=1>"\'&';
  await set('13S', 'p3', evil);
  await page.click('[data-viewbill="13S"]');
  await page.waitForSelector('#receipt-13S .receipt', { timeout: 5000 });
  const xss = await page.evaluate(() => { const rc = document.querySelector('#receipt-13S .receipt'); return { img: rc.querySelectorAll('img[src="x"]').length, pwn: window.__pwn === 1, txt: rc.querySelector('.item-note') ? rc.querySelector('.item-note').textContent : null, inputVal: (document.querySelector('#receipt-13S [data-nsnote="p3"]') || {}).value }; });
  check('XSS: ไม่มี <img onerror> จริงในการ์ดบิล, ข้อความโชว์เป็นตัวอักษร', xss.img === 0 && !xss.pwn && xss.txt === '(' + evil.slice(0, 40) + ')', xss);
  await page.evaluate(() => { window.__clip = null; navigator.clipboard.writeText = async t => { window.__clip = t; }; });
  await page.click('[data-copybill="13S"]');
  await page.waitForFunction(() => window.__clip, null, { timeout: 3000 });
  const clipE = await page.evaluate(() => window.__clip);
  check('ข้อความคัดลอก: ข้อความดิบไม่ถูก escape/ไม่แตกบรรทัด', clipE.includes('กุ้งตัดปาก (' + evil.slice(0, 40) + ')') && clipE.split('\n').filter(l => /กุ้งตัดปาก/.test(l)).length === 1, clipE.split('\n').filter(l => /กุ้งตัดปาก/.test(l)));
  await set('13S', 'p3', 'ไซส์รอง');
  await page.evaluate(() => { document.getElementById('receipt-13S').innerHTML = ''; toggleReceipt('13S'); });
  await page.waitForSelector('#receipt-13S .item-note', { timeout: 5000 });

  // การ์ดบิล: ตำแหน่งวงเล็บ
  const card = await page.evaluate(() => { const rows = [...document.querySelectorAll('#receipt-13S .receipt table tr')].slice(1); const r = rows.find(x => x.textContent.includes('กุ้งตัดปาก')); const other = rows.find(x => x.textContent.includes('กุ้งแช่')); const n = r.querySelector('small.item-note'); return { cell: r.children[1].textContent, inName: n && n.parentElement === r.children[1], noteText: n && n.textContent, otherHas: !!other.querySelector('.item-note'), cs: n && getComputedStyle(n).fontSize, nameFs: getComputedStyle(r.children[1]).fontSize }; });
  check('การ์ดบิล: "กุ้งตัดปาก (ไซส์รอง)" วงเล็บเล็กในช่องชื่อ ตัวเล็กกว่าชื่อ; สินค้าอื่นไม่มี', card.inName && /^(?:🦞\s*)?กุ้งตัดปาก\s*\(ไซส์รอง\)$/.test(card.cell.trim()) && card.noteText === '(ไซส์รอง)' && !card.otherHas && parseFloat(card.cs) < parseFloat(card.nameFs), card);
  await page.evaluate(() => { window.__clip = null; });
  await page.click('[data-copybill="13S"]');
  await page.waitForFunction(() => window.__clip, null, { timeout: 3000 });
  const clip = (await page.evaluate(() => window.__clip)).split('\n');
  check('ข้อความคัดลอก: "กุ้งตัดปาก (ไซส์รอง)" ต่อท้ายชื่อ ก่อนราคา', clip.some(l => /^5 กก\.\s+กุ้งตัดปาก \(ไซส์รอง\)\s+\d+ x 5 = /.test(l)) && !clip.some(l => /กุ้งแช่ \(/.test(l)), clip.filter(l => /กุ้ง/.test(l)));
  check('ผลรวมย่อยในข้อความคัดลอก = ยอดบิล', Number(clip.find(l => l.startsWith('ผลรวมย่อย')).replace(/[^0-9]/g, '')) === base13, clip.find(l => l.startsWith('ผลรวมย่อย')));

  // ใช้ร่วมกับส่วนลด: รูปบิลยังถูก
  await page.evaluate(async () => { await setUnitDiscount_('13S', 'p3', '10', null); await setBillDiscount_('13S', 'pct', '5', null); });
  const rcD = await rcOf('13S');
  const clipD = await page.evaluate(async () => { window.__clip = null; document.getElementById('receipt-13S').innerHTML = ''; await toggleReceipt('13S'); document.querySelector('[data-copybill="13S"]').click(); await new Promise(r => setTimeout(r, 300)); return window.__clip; });
  check('รวมกับส่วนลด: แถวมี note + ราคาเดิม→หลังลด และยอดตรง branchBillAmount', rcD.items.some(x => x.includes('ไซส์รอง')) && clipD.includes('กุ้งตัดปาก (ไซส์รอง)') && /→/.test(clipD) && rcD.sub === await amt('13S'), [rcD, await amt('13S')]);
  await page.evaluate(async () => { await setBillDiscount_('13S', 'pct', '', null); await setUnitDiscount_('13S', 'p3', '', null); });

  // UI: แผง
  await page.evaluate(() => { document.getElementById('receipt-21').innerHTML = ''; });
  await page.click('[data-viewbill="21"]');
  await page.waitForSelector('#receipt-21 [data-discopen]', { timeout: 5000 });
  check('สาขาที่ไม่มีรายละเอียด/ส่วนลด: ปุ่มชื่อ "➕ ส่วนลด / รายละเอียด" และยังไม่มีช่องกรอก', /➕ ส่วนลด \/ รายละเอียด/.test(await page.locator('#receipt-21 [data-discopen]').textContent()) && (await page.locator('#receipt-21 [data-nsnote]').count()) === 0);
  await clearW();
  await page.click('#receipt-21 [data-discopen]');
  await page.waitForSelector('#receipt-21 [data-nsnote="p3"]', { timeout: 5000 });
  check('เปิดแผง: มีช่องรายละเอียด (text, maxlength 40, aria-label) ต่อสินค้าที่ส่งจริง และไม่เขียนข้อมูล', await page.evaluate(() => { const i = document.querySelector('#receipt-21 [data-nsnote="p3"]'); return i.type === 'text' && i.maxLength === 40 && /รายละเอียด/.test(i.getAttribute('aria-label')) && document.querySelectorAll('#receipt-21 [data-nsnote]').length === 1; }) && (await wr()).length === 0);
  check('ไม่ใช้ attribute data-billnote* ซ้ำ (ช่องหมายเหตุบิลยังมี 1 ช่อง)', (await page.locator('#receipt-21 [data-billnote]').count()) === 1 && (await page.locator('#receipt-21 [data-billnoteshow]').count()) === 1);
  await page.fill('#receipt-21 [data-nsnote="p3"]', 'เกรดรอง');
  await page.dispatchEvent('#receipt-21 [data-nsnote="p3"]', 'change');
  await page.waitForFunction(() => dayData.itemNote['21'] && dayData.itemNote['21'].p3 === 'เกรดรอง' && !noStockBusy_, null, { timeout: 8000 });
  await page.waitForTimeout(500);
  await page.waitForSelector('#receipt-21 .item-note', { timeout: 5000 });
  check('กรอกผ่านช่อง: เก็บค่า + การ์ดบิลวาดใหม่โชว์ (เกรดรอง) + มีค่าค้าง → แผงโชว์ช่องเลย', (await page.locator('#receipt-21 .item-note').textContent()) === '(เกรดรอง)' && (await page.locator('#receipt-21 [data-discopen]').count()) === 0 && (await page.inputValue('#receipt-21 [data-nsnote="p3"]')) === 'เกรดรอง');
  check('ยอด 21 ไม่เปลี่ยน', (await amt('21')) === base21);
  await page.evaluate(() => { document.querySelectorAll('#mNav').forEach(n => n.style.display = 'none'); });
  await page.locator('#bb-21').screenshot({ path: path.join(SHOT_DIR, 'item-note-bill.png') }).catch(() => {});
  check('ไม่ล้นจอ 420px', await page.evaluate(() => document.documentElement.scrollWidth <= 420), await page.evaluate(() => document.documentElement.scrollWidth));
  const ovf = await page.evaluate(() => { const bar = document.querySelector('#receipt-21 .disc-panel'); const r = bar.getBoundingClientRect(); return [...bar.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1); }).map(e => e.tagName + '.' + e.className); });
  check('แผง: ไม่มีองค์ประกอบล้นกรอบ', ovf.length === 0, ovf);
  // ล้างผ่านช่อง
  await page.fill('#receipt-21 [data-nsnote="p3"]', '   ');
  await page.dispatchEvent('#receipt-21 [data-nsnote="p3"]', 'change');
  await page.waitForFunction(() => !dayData.itemNote['21'].p3 && !noStockBusy_, null, { timeout: 8000 });
  check('ล้างช่อง (ช่องว่างล้วน) = ลบรายละเอียด', (await stored('21', 'p3')) === '');

  // เดือนปิด / ออฟไลน์ / ถูกติ๊กจ่ายระหว่างเขียน
  await page.evaluate(() => { closedMonths_ = { '2026-11': true }; });
  await clearW();
  check('เดือนปิดแล้ว → บล็อก ไม่เขียน', await set('21', 'p3', 'x') === false && (await wr()).length === 0 && /ปิดแล้ว/.test(await toasts()));
  await page.evaluate(() => { closedMonths_ = {}; window.__forceOffline = true; });
  await clearW();
  check('ออฟไลน์ → บล็อก ไม่เขียน', await set('21', 'p3', 'x') === false && (await wr()).length === 0 && /ต่อเน็ต/.test(await toasts()));
  await page.evaluate(() => { window.__forceOffline = false; });
  await page.evaluate(() => {
    const orig = window.storage.patchField.bind(window.storage);
    window.storage.patchField = async (k, p, v) => {
      const r = await orig(k, p, v);
      if (k === 'day:2026-11-16' && p[0] === 'itemNote' && v) {
        window.__store[k].billingPaid = { '21': { paid: true, paidDate: '2026-11-16' } };
        return { key: k, value: JSON.stringify(window.__store[k]), shared: false };
      }
      return r;
    };
  });
  await clearW();
  const okR = await set('21', 'p3', 'ไซส์รอง');
  check('เพิ่งถูกติ๊กจ่ายระหว่างเขียน → ย้อนเป็นค่าเก่า (ว่าง) + คืน false', okR === false && !(await stored('21', 'p3')) && /เพิ่งถูกติ๊กจ่าย/.test(await toasts()), await stored('21', 'p3'));
  await page.close();

  // บิลจ่ายแล้วบล็อก
  const page2 = await openApp(browser, { store: seed({ billingPaid: { '13S': { paid: true, paidDate: TODAY } } }), date: TODAY });
  await page2.evaluate(async () => { window.__toasts = []; const o = window.showToast; window.showToast = m => { window.__toasts.push(String(m)); return o(m); }; await switchTab('billing'); window.__writes = []; });
  const ok2 = await page2.evaluate(() => setItemNote_('13S', 'p3', 'ไซส์รอง', null));
  const r2 = await page2.evaluate(() => ({ w: window.__writes.filter(x => x.key === 'day:2026-11-16' && x.op !== 'get').length, t: window.__toasts.join('|') }));
  check('บิลที่ติ๊กจ่ายแล้ว → บล็อก ไม่เขียน + บอกให้ยกเลิกติ๊กจ่ายก่อน', ok2 === false && r2.w === 0 && /ติ๊กจ่ายแล้ว/.test(r2.t) && /ยกเลิกติ๊กจ่าย/.test(r2.t), r2);
  await page2.close();
  await finish(browser);
})();
