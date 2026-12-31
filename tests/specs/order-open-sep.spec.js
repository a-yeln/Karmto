const path = require('path');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// แตะ "แยกส่ง" ของสาขาที่ยังไม่มี T คู่ = เปิดใช้ได้ทันทีจากหน้าออเดอร์ (AY สั่ง 31/12)
// กฎ: เขียนแค่เพิ่มแถวเดียว ไม่ทับรายชื่อสาขา • ล้ม/ออฟไลน์ = ไม่มีแถวหลอก ตัวเลขอยู่ครบ • แตะรัว = แถวเดียว • T ที่ไม่ติ๊ก = ไม่แตะ
const TODAY = '2026-12-31';
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');

async function boot(browser, { edit, orders = {} } = {}) {
  const page = await openApp(browser, { store: { rawLots: [], ['day:' + TODAY]: mkDay({ orders }) }, date: TODAY });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await page.clock.setSystemTime(new Date(TODAY + 'T10:00:00+07:00'));
  await page.evaluate(src => {
    window.__noAfterSaveFlow = true; window.__toasts = [];
    const ot = window.showToast; window.showToast = function (m) { window.__toasts.push(String(m)); return ot.apply(this, arguments); };
    Object.assign(settings.branches.find(b => b.code === '08'), { billName: 'บริษัท ทดสอบ จำกัด', billAddr: '1 หมู่ 2', billTax: '0100000000000' });
    if (src) (new Function('settings', src))(settings);
    window.__store.settings = JSON.parse(JSON.stringify(settings));
  }, edit);
  await page.evaluate(async () => { await switchTab('order'); refreshOrderTab(); });
  await stripBanner(page);
  return page;
}
const openForm = (page, code) => page.evaluate(c => { openBranchForm_(c, { noScroll: true }); document.activeElement && document.activeElement.blur(); }, code);
const tapSep = page => page.evaluate(() => document.querySelector('#sepSwitch [data-sepside="sep"]').click());
const idle = page => page.waitForFunction(() => !sepOpening_, null, { timeout: 8000 });
const fill = (page, pid, v) => page.fill(`#productInputs .prodinput[data-pid="${pid}"]`, String(v));
const st = page => page.evaluate(() => ({
  sel: document.getElementById('branchSelect').value, side: document.getElementById('orderFormCard').dataset.side, inert: document.getElementById('orderFormCard').inert,
  save: document.getElementById('saveRowBtn').textContent.trim(), p1: document.querySelector('.prodinput[data-pid="p1"]').value, toast: window.__toasts.slice(-1)[0] || '',
  mem: settings.branches.filter(b => /^\d+t$/i.test(b.code)), srv: window.__store.settings.branches.filter(b => /^\d+t$/i.test(b.code)),
  sw: document.querySelector('#sepSwitch [data-sepside="sep"]') && document.querySelector('#sepSwitch [data-sepside="sep"]').innerText.replace(/\s+/g, ' '),
  writes: window.__writes.filter(w => w.key === 'settings'),
}));

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();

  { // 1) ทางปกติ + ตัวเลขฝั่งปกติไม่หาย + เครื่องอื่นเพิ่งแก้รายชื่อสาขา
    const page = await boot(browser, { orders: { '08': { p2: 4 } } });
    const fee0 = await page.evaluate(() => JSON.stringify(computeFeeTotals(dayData.orders, dayData)));
    await openForm(page, '08');
    await page.screenshot({ path: path.join(SHOT_DIR, 'open-sep-before.png') }).catch(() => {});
    await fill(page, 'p1', 7);
    await page.evaluate(() => { const l = window.__store.settings.branches; l.find(b => b.code === '02').area = 'แก้จากเครื่องอื่น'; l.push({ code: '40', area: 'สาขาใหม่เครื่องอื่น' }); window.__writes = []; });
    await tapSep(page); await idle(page);
    const A = await st(page);
    const row = A.srv[0] || {};
    check('แตะแยกส่งที่ 08 → ฟอร์มม่วง 08T พร้อมกรอกทันที', A.sel === '08T' && A.side === 'sep' && A.save === 'บันทึก 08T (แยกส่ง)' && A.p1 === '' && !A.inert, A);
    check('แถว 08T: ชื่อ/ป้าย/แยกส่ง/นานๆ ที ตามแบบ 13T + ข้อมูลบิลจากสาขาหลัก', A.srv.length === 1 && row.code === '08T' && row.area === 'ร่มเกล้า (ส่งแยกบิล)' && row.label === 'สาขา 8(แยกส่ง)' && row.separate === true && row.rare === true && row.billName === 'บริษัท ทดสอบ จำกัด' && row.billAddr === '1 หมู่ 2' && row.billTax === '0100000000000', row);
    check('เขียน settings ครั้งเดียวแบบเพิ่มแถว ไม่ทับรายชื่อทั้งก้อน', A.writes.length === 1 && A.writes[0].op === 'patchOps' && A.writes[0].ops.every(o => o.arrayPath && o.arrayPath[0] === 'branches'), A.writes);
    check('ของที่เครื่องอื่นเพิ่งแก้ยังอยู่ครบ', await page.evaluate(() => [window.__store.settings.branches, settings.branches].every(l => l.find(b => b.code === '02').area === 'แก้จากเครื่องอื่น' && l.some(b => b.code === '40'))));
    await page.screenshot({ path: path.join(SHOT_DIR, 'open-sep-after.png') }).catch(() => {});
    await page.click('#sepSwitch [data-sepside="main"]');
    check('สลับกลับ 08 → เลข 7 ที่พิมพ์ค้างยังอยู่', (await st(page)).p1 === '7');
    await page.click('#sepSwitch [data-sepside="sep"]'); await fill(page, 'p1', 3); await page.click('#saveRowBtn');
    await page.waitForFunction(() => document.getElementById('orderFormCard').dataset.save === 'saved', null, { timeout: 8000 });
    const D = await page.evaluate(iso => ({ o: window.__store['day:' + iso].orders, fee: JSON.stringify(computeFeeTotals(dayData.orders, dayData)) }), TODAY);
    check('บันทึก 08T ลงรหัส 08T ออเดอร์ 08 เดิมไม่เปลี่ยน และ Brand fee เท่าเดิม', D.o['08T'].p1 === 3 && D.o['08'].p2 === 4 && !D.o['08'].p1 && D.fee === fee0, D);
    await page.close();
  }

  { // 2) แตะรัว
    const page = await boot(browser);
    await openForm(page, '10');
    await page.evaluate(() => { const g = window.storage.get; window.storage.get = async k => { await new Promise(r => setTimeout(r, 150)); return g.call(window.storage, k); }; });
    await page.evaluate(() => { openSepPair_('10'); openSepPair_('10'); document.querySelector('#sepSwitch [data-sepside="sep"]').click(); });
    const M = await st(page);
    check('ระหว่างรอ: ขึ้น "กำลังเปิด…" และฟอร์มกดไม่ได้', /กำลังเปิด/.test(M.sw) && M.inert, M.sw);
    await idle(page);
    const A = await st(page);
    check('แตะรัว 3 ครั้ง → 10T แถวเดียว', A.srv.length === 1 && A.mem.length === 1 && A.writes.length === 1 && A.sel === '10T', A);
    await page.close();
  }

  { // 3) เน็ตล้ม / ออฟไลน์ / ตอบกลับพลาดแต่เขียนถึงแล้ว
    const page = await boot(browser);
    await openForm(page, '08'); await fill(page, 'p1', 5);
    await page.evaluate(() => { window.__po = window.storage.patchOps; window.storage.patchOps = async () => { throw new Error('net'); }; });
    await tapSep(page); await idle(page);
    let A = await st(page);
    check('เขียนไม่สำเร็จ → ยังอยู่ 08 เลขไม่หาย ไม่มี 08T หลอก บอกว่าไม่สำเร็จ', A.sel === '08' && A.p1 === '5' && !A.mem.length && !A.srv.length && /ไม่สำเร็จ/.test(A.toast) && !A.inert, A);
    await page.evaluate(() => { window.storage.patchOps = window.__po; window.__g = window.storage.get; window.storage.get = async () => { throw new Error('net'); }; });
    await tapSep(page); await idle(page);
    A = await st(page);
    check('อ่านข้อมูลสดไม่ได้ → ไม่เขียนอะไร', A.sel === '08' && A.p1 === '5' && !A.writes.length && !A.mem.length, A);
    await page.evaluate(() => { window.storage.get = window.__g; window.__forceOffline = true; });
    await tapSep(page); await idle(page);
    A = await st(page);
    check('ออฟไลน์ → บอกให้ต่อเน็ต ไม่เข้าคิว ไม่เขียน', /ออฟไลน์/.test(A.toast) && !A.writes.length && !A.mem.length && await page.evaluate(() => readOfflineQueue_().length === 0), A);
    await page.evaluate(() => { window.__forceOffline = false; window.storage.patchOps = async (...a) => { await window.__po.apply(window.storage, a); throw new Error('timeout'); }; });
    await tapSep(page); await idle(page);
    A = await st(page);
    check('ตอบกลับพลาดแต่เขียนถึงแล้ว → ใช้ได้เลย แถวเดียว', A.sel === '08T' && A.srv.length === 1, A);
    await page.close();
  }

  { // 4) เครื่องอื่นเปิด 08T ไว้แล้ว / เปิดไว้แต่ไม่ติ๊กแยกส่ง
    const page = await boot(browser);
    await openForm(page, '08');
    await page.evaluate(() => { window.__store.settings.branches.push({ code: '08T', area: 'AY ทำเอง', label: 'ของเดิม', separate: true }); });
    await tapSep(page); await idle(page);
    const A = await st(page);
    check('08T มีอยู่แล้วจากเครื่องอื่น → ใช้ของเดิม ไม่เขียนทับ', A.sel === '08T' && !A.writes.length && A.srv.length === 1 && A.srv[0].label === 'ของเดิม', A);
    await openForm(page, '10');
    await page.evaluate(() => { window.__store.settings.branches.push({ code: '10T', area: 'x' }); });
    await tapSep(page); await idle(page);
    const B = await st(page);
    check('10T มีแต่ไม่ติ๊กแยกส่ง → ไม่ติ๊กให้ ไม่สลับ บอกเหตุผล', B.sel === '10' && !B.writes.length && !B.srv.find(b => b.code === '10T').separate && /10T ยังไม่ได้ติ๊กแยกส่ง/.test(B.toast), B);
    await page.close();
  }

  { // 5) หน้าตั้งค่ามีที่แก้ค้าง → ไม่หาย และกดบันทึกทีหลังแถว 08T ไม่หาย
    const page = await boot(browser);
    await page.evaluate(async () => { await switchTab('settings'); const i = [...document.querySelectorAll('[data-bcode]')].findIndex(x => x.value === '03'); const el = document.querySelectorAll('[data-barea]')[i]; el.value = 'พิมพ์ค้างไว้'; markSetDirty_('saveBranchesBtn'); settings.expenseCategories.push('หมวดค้าง'); await switchTab('order'); });
    await openForm(page, '08'); await tapSep(page); await idle(page);
    const A = await page.evaluate(() => ({ dom: branchesFromDom_(), mem: settings.branches.find(b => b.code === '03').area, cat: settings.expenseCategories.includes('หมวดค้าง'), dirty: setDirty_.has('saveBranchesBtn') }));
    check('ที่พิมพ์ค้างในตั้งค่ายังอยู่และยังไม่ถูกบันทึกเอง + มีแถว 08T บนการ์ด', A.dom.find(b => b.code === '03').area === 'พิมพ์ค้างไว้' && A.mem !== 'พิมพ์ค้างไว้' && A.cat && A.dirty && A.dom.filter(b => b.code === '08T' && b.separate).length === 1, A);
    await page.evaluate(() => saveBranches({ silent: true }));
    check('กดบันทึกรายชื่อสาขาทีหลัง → 08T ยังอยู่ และที่แก้ไว้บันทึกครบ', await page.evaluate(() => { const l = window.__store.settings.branches; return l.filter(b => b.code === '08T' && b.separate && b.rare).length === 1 && l.find(b => b.code === '03').area === 'พิมพ์ค้างไว้'; }));
    await page.close();
  }

  { // 6) ย้ายสาขาระหว่างรอ + รหัสที่เปิดไม่ได้
    const page = await boot(browser, { edit: "settings.branches.push({code:'ST', area:'ร้านส้มตำ'},{code:'1', area:'ซ้ำเลข'})" });
    await openForm(page, '08');
    await page.evaluate(() => { const g = window.storage.get; window.storage.get = async k => { await new Promise(r => setTimeout(r, 200)); return g.call(window.storage, k); }; });
    await tapSep(page); await openForm(page, '11'); await page.evaluate(() => { document.querySelector('.prodinput[data-pid="p1"]').value = '9'; });
    await idle(page);
    const A = await st(page);
    check('ย้ายไป 11 ระหว่างรอ → ไม่ดึงกลับ เลขของ 11 ยังอยู่ และ 08T เปิดแล้ว', A.sel === '11' && A.p1 === '9' && A.srv.length === 1, A);
    for (const c of ['ST', '1']) {
      await openForm(page, c); await page.evaluate(() => { window.__writes = []; });
      await tapSep(page); await idle(page);
      const B = await st(page);
      check(`${c} เปิดแยกส่งไม่ได้ → บอกเหตุผล ไม่เขียน`, B.sel === c && !B.writes.length && /เปิดแยกส่งไม่ได้/.test(B.toast), B.toast);
    }
    check('08T ขึ้นในแถวแยกส่งของตารางสาขา', await page.evaluate(() => !!document.querySelector('#branchGrid .bg-chip.split[data-bgcode="08T"]')));
    await page.close();
  }
  await finish(browser);
})();
