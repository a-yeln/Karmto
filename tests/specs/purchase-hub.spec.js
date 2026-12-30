const path = require('path');
const fs = require('fs');
const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// หน้าซื้อแบบใหม่ 3A+3B (AY เลือก 31/12): หัวสรุป 3 ช่อง + ทางลัด 8 ปุ่ม + โซน + ลิ้นชักลงย้อนหลัง
// ตัวเลขบนหัวต้องตรงการ์ดเดิม, สลับหน้าไม่เขียนข้อมูล, เครื่องมือย้อนหลังแตะไม่เกิน 1-2 ครั้งเจอ
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });
const T = '2026-12-15';
const store = () => ({
  rawLots: [{ id: 'L1', productId: 'p4', seller: 'ร้านเอ', buyDate: '2026-12-10', qtyTotal: 20, pricePerKg: 100, extra: 0, note: '', billId: 'L1',
    draws: [{ id: 'd1', date: '2026-12-14', qtyUsed: 10, sellableQty: 10, totalCost: 1000, costedQty: 0, claimedQty: 0, note: '' }] }],
  lotProductBills: [{ id: 'b1', buyDate: T, seller: 'ร้านเอ', amount: 500, paid: false }, { id: 'b2', buyDate: T, seller: 'ร้านบี', amount: 900, paid: true, paidDate: T }, { id: 'b3', buyDate: '2026-12-10', seller: 'ร้านเอ', amount: 7777, paid: false }],
  lotTransportBills: [{ id: 't1', buyDate: T, payee: 'รถเอ', amount: 60, paid: false }],
  wasteRecords: [],
  ['day:' + T]: mkDay({ orders: { '01': { p1: 5, p4: 4 } },
    purchases: [{ id: 'a', productId: 'p1', seller: 'มนต์', qty: 5, price: 100, extra: 20, sellableQty: 5 }, { id: 'c', productId: 'p5', seller: 'ร้านซี', qty: 2, price: 50, sellableQty: 2 }],
    purchaseGroupPayment: { 'มนต์': { paid: false, paidDate: null, extra: 7, note: '' }, 'ร้านซี': { paid: true, paidDate: T, extra: 0, note: '' } },
    expenses: [{ id: 'e1', category: 'น้ำแข็ง', amount: 120, paid: false }, { id: 'e2', category: 'ค่าแรง', amount: 300, paid: true }] }),
});
const TOOLS = { 't-lot': 'purchSecLotImport', 't-bill': 'purchSecBillImport', 't-draw': 'purchSecBulkDraw', 't-retro': 'lotRetroCard' };

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const errs = [];
  const open = async (viewport, st) => {
    const page = await openApp(browser, { store: st || store(), date: T, viewport });
    page.on('pageerror', e => errs.push(e.message));
    await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
    await page.evaluate(async () => { rawLotsCache_ = null; wasteRecordsCache_ = null; await switchTab('purchase'); window.__writes.length = 0; });
    await page.waitForTimeout(700);
    return page;
  };
  const vis = page => page.evaluate(() => [...document.querySelectorAll('#panel-purchase [data-ph]')].filter(c => c.offsetParent !== null && c.getBoundingClientRect().height > 5).map(c => c.id));
  const nums = page => page.evaluate(() => ['phCost', 'phPend', 'phDue'].map(i => document.getElementById(i).textContent));

  const page = await open({ width: 430, height: 932 });
  const n = await nums(page);
  const want = await page.evaluate(async () => [money(620), money((await computeAllPendingStockValue_()).totalValue), money(520 + 7 + 500 + 60 + 120)]);
  check('Summary: cost / pending stock / unpaid today equal the cards (paid and other-day bills left out)', JSON.stringify(n) === JSON.stringify(want), { n, want });
  check('Bill tile badge counts 4 unpaid', await page.evaluate(() => document.querySelector('[data-phn=bill]').textContent) === '4');
  const all = await vis(page);
  check('Whole page: 8 shortcuts, daily cards visible, 4 retro tools closed but their buttons visible', await page.evaluate(() => document.querySelectorAll('.ph-t').length === 8 && [...document.querySelectorAll('.ph-tool')].every(b => b.offsetParent)) && ['purchSecBuy', 'purchSecBill', 'purchSecExp', 'purchSecLot', 'purchSecTools', 'purchSecMonth'].every(x => all.includes(x)) && Object.values(TOOLS).every(x => !all.includes(x)), all);

  for (const [m, id] of [['buy', 'purchSecBuy'], ['bill', 'purchSecBill'], ['exp', 'purchSecExp'], ['settle', 'lotSettleCards'], ['addlot', 'purchSecLot'], ['lots', 'purchSecLotList'], ['tools', 'purchSecTools'], ['sum', 'purchSecMonth']]) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.click(`.ph-t[data-phub="${m}"]`); await page.waitForTimeout(80);
    const v = await vis(page);
    const st = await page.evaluate(id => { const c = document.getElementById(id); return { folded: !!c.querySelector(':scope > .card-body.collapsed'), back: !document.getElementById('phBack').hidden, on: document.querySelectorAll('.ph-t.on').length, ov: document.documentElement.scrollWidth <= innerWidth }; }, id);
    check(`Tile ${m}: only its cards, unfolded`, v.includes(id) && v.length <= 3 && !st.folded && st.back && st.on === 1 && st.ov, { v, st });
  }
  for (const [m, id] of Object.entries(TOOLS)) {
    await page.evaluate(() => purchHubSet_('tools'));
    await page.click(`.ph-tool[data-phub="${m}"]`); await page.waitForTimeout(80);
    const v = await vis(page);
    const ok = await page.evaluate(({ id, m }) => m === 't-retro' ? document.getElementById('lotRetroBody').style.display !== 'none' : !!document.querySelector('#' + id + ' textarea').offsetParent, { id, m });
    check(`Retro tool ${m}: opens ready to use`, v.length === 2 && v.includes(id) && v.includes('purchSecTools') && ok, v);
  }
  // พิมพ์ค้างไว้แล้วสลับหน้า ข้อความต้องไม่หาย
  await page.evaluate(() => purchHubSet_('t-draw')); await page.fill('#bulkDrawText', 'ทดสอบ');
  await page.evaluate(() => { purchHubSet_('buy'); purchHubSet_('t-draw'); });
  check('Text typed in a tool survives switching', await page.inputValue('#bulkDrawText') === 'ทดสอบ');
  // แตะแถวตัดย้อนหลัง → การ์ดตัดล็อตต้องโผล่
  await page.evaluate(() => { purchHubSet_('t-retro'); return lotRetroGo_('2026-12-15', 'p4', 3); }); await page.waitForTimeout(300);
  check('Retro row opens the settle card with the quantity filled', (await vis(page)).includes('lotSettleCards') && await page.inputValue('[data-lotsettleqty=p4]') === '3');
  // ✎ แก้รายการซื้อ → ไปฟอร์มซื้อ
  await page.evaluate(() => { purchHubSet_('buy'); document.querySelector('[data-ptedit]').click(); });
  check('Edit toggle keeps the buy form open in single view', await page.evaluate(async () => { renderPurchaseList(); await new Promise(r => setTimeout(r, 300)); return !document.querySelector('#purchSecBuy > .card-body.collapsed'); }));
  await page.evaluate(() => { purchHubSet_('bill'); document.querySelector('[data-purchedit=a]').click(); });
  check('✎ on a purchase row opens the buy form with that item', (await vis(page)).includes('purchSecBuy') && await page.inputValue('#purchQty') === '5');
  await page.click('#phBack');
  check('Back button returns to the whole page', (await vis(page)).includes('purchSecMonth') && await page.evaluate(() => document.getElementById('phBack').hidden));
  check('Switching writes nothing', (await page.evaluate(() => window.__writes.length)) === 0);
  // แถบลัดเล็กโผล่ตอนเลื่อนลง
  const before = await page.evaluate(() => { scrollTo(0, 0); return new Promise(r => setTimeout(() => r(document.getElementById('purchSecBar').classList.contains('show')), 200)); });
  const after = await page.evaluate(() => { scrollTo(0, 1200); return new Promise(r => setTimeout(() => r(document.getElementById('purchSecBar').classList.contains('show')), 200)); });
  check('Small bar shows only after scrolling past the shortcuts', !before && after);
  // บิลล็อตโหลดไม่ขึ้น → ห้ามโชว์ยอดรอจ่ายที่ไม่ครบ
  const fail = await page.evaluate(() => { purchHubBills_('prod', [], true); return document.getElementById('phDue').textContent; });
  check('Bills failed to load: no partial amount shown', !/\d/.test(fail), fail);
  await page.close();

  const empty = await open({ width: 390, height: 844 }, { rawLots: [], wasteRecords: [] });
  await empty.click('.ph-t[data-phub=settle]');
  check('No lots: settle tile explains instead of a blank page', await empty.evaluate(() => { const e = document.getElementById('phEmpty'); return !e.hidden && e.textContent.includes('ไม่มีล็อต'); }));
  // ห้ามบอก "ไม่มีค้าง" ถ้าล็อตยังโหลดไม่เสร็จ/โหลดพลาด
  const lie = await empty.evaluate(async () => {
    const em = document.getElementById('phEmpty'), txt = () => em.hidden ? '' : em.textContent, out = {};
    const real = loadRawLots;
    purchHubSt_.lotAt = {}; purchHubSet_('settle'); out.wait = txt(); purchHubSet_('t-retro'); out.waitRetro = txt();
    loadRawLots = async () => { throw new Error('x'); };
    await renderLotSettleCards_().catch(() => {}); await renderPendingStockValueCard_().catch(() => {});
    out.failRetro = txt(); purchHubSet_('settle'); out.fail = txt(); out.pend = document.getElementById('phPend').textContent;
    loadRawLots = real; await renderLotSettleCards_(); await renderPendingStockValueCard_(); await new Promise(r => setTimeout(r, 300));
    out.ok = txt(); out.pendOk = document.getElementById('phPend').textContent;
    return out;
  });
  check('Lots still loading: no "nothing to settle" claim', lie.wait.includes('กำลังโหลด') && lie.waitRetro.includes('กำลังโหลด'), lie);
  check('Lots failed: says so, no amount shown', lie.fail.includes('ไม่ขึ้น') && lie.failRetro.includes('ไม่ขึ้น') && !/\d/.test(lie.pend), lie);
  check('Lots loaded again: back to normal', lie.ok.includes('✅') && /\d/.test(lie.pendOk), lie);
  await empty.close();
  const late = await open({ width: 390, height: 844 });
  const lateR = await late.evaluate(async () => {
    const w = document.getElementById('lotSettleCards'); w.innerHTML = ''; purchHubSt_.lotAt = {}; purchHubSet_('settle');
    const before = document.getElementById('phEmpty').textContent;
    await renderLotSettleCards_();
    return { before, hidden: document.getElementById('phEmpty').hidden, row: !!w.querySelector('.lot-row') };
  });
  check('Card arrives late: message goes away and the card shows', lateR.before.includes('กำลังโหลด') && lateR.hidden && lateR.row, lateR);
  const day = await late.evaluate(async () => {
    const em = document.getElementById('phEmpty'), txt = () => em.hidden ? '' : em.textContent, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
    await loadForDate('2026-12-12'); purchHubSet_('settle'); out.old = txt();
    const real = computeLotSettleRows_, list = renderLotList;
    renderLotList = async (...a) => { out.during = txt(); return list(...a); };
    computeLotSettleRows_ = async () => { throw new Error('x'); };
    await loadForDate('2026-12-15').catch(() => {}); await wait(300); out.fail = txt();
    computeLotSettleRows_ = real; renderLotList = list; await renderLotSettleCards_(); await wait(200); out.after = txt();
    return out;
  });
  check('Changing day: old "nothing to settle" never stays on the new day', day.old.includes('✅') && !day.during.includes('✅') && day.fail.includes('ไม่ขึ้น') && day.after === '', day);
  await late.close();

  for (const [w, h] of [[360, 800], [430, 932], [1068, 712], [1440, 900]]) {
    const p = await open({ width: w, height: h });
    for (const th of ['', 'mermaid', 'sea', 'neon']) {
      await p.evaluate(t => { t ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme'); purchHubSet_('all'); }, th);
      await p.waitForTimeout(150);
      const cut = await p.evaluate(() => [...document.querySelectorAll('.ph-l,.ph-tool b,.ph-tool small,.ph-sum b,.ph-sum small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent).concat(document.documentElement.scrollWidth > innerWidth ? ['page'] : []));
      check(`${w}px ${th || 'macaron'}: nothing cut`, cut.length === 0, cut);
      if (w === 430 || !th) await p.screenshot({ path: path.join(SHOT_DIR, `hub-all-${w}-${th || 'macaron'}.png`), fullPage: !th });
      if (!th || th === 'neon') { await p.evaluate(() => purchHubSet_('t-bill')); await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOT_DIR, `hub-tool-${w}-${th || 'macaron'}.png`) }); }
    }
    await p.close();
  }
  check('No script errors', errs.length === 0, errs);
  await finish(browser);
})();
