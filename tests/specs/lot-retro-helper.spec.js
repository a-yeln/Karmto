const path = require('path');
const fs = require('fs');
const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// 🧮 ผู้ช่วยตัดต้นทุนล็อตย้อนหลัง — อ่านอย่างเดียว: เรนเดอร์/แตะแถวต้องไม่เขียนอะไรเลย
// แตะแถว = ไปวันนั้น + เติมจำนวนในช่องการ์ดตัดต้นทุนเดิม (ตัดได้ทางเดียวคือ AY กดค้างเองในการ์ดเดิม)
const TODAY = '2026-11-12';
const SHOT_DIR = process.env.SHOT_DIR || path.join(__dirname, '..', 'screenshots');

function seedStore(){
  return {
    rawLots: [
      { id: 'L0', productId: 'p4', seller: 'ตลาด', buyDate: '2026-10-29', qtyTotal: 10, pricePerKg: 200, billId: 'B0', draws: [
        { id: 'D0', date: '2026-10-30', qtyUsed: 2, sellableQty: 2, totalCost: 400, costedQty: 0, claimedQty: 0 },
      ] },
      { id: 'L1', productId: 'p4', seller: 'ตลาด', buyDate: '2026-11-08', qtyTotal: 50, pricePerKg: 200, billId: 'B1', draws: [
        { id: 'D1', date: '2026-11-09', qtyUsed: 10, sellableQty: 10, totalCost: 2000, costedQty: 0, claimedQty: 0 },
        { id: 'D2', date: '2026-11-11', qtyUsed: 6,  sellableQty: 6,  totalCost: 1200, costedQty: 0, claimedQty: 0 },
      ] },
      { id: 'L2', productId: 'p1', seller: 'มนต์', buyDate: '2026-11-01', qtyTotal: 10, pricePerKg: 250, billId: 'B2', draws: [
        { id: 'D3', date: '2026-11-01', qtyUsed: 5, sellableQty: 5, totalCost: 1250, costedQty: 5, claimedQty: 1 }, // ตัด+เคลม 6 > 5
      ] },
    ],
    closedMonths: { '2026-10': { at: 1, dev: 'x' } },
    'day:2026-10-31': mkDay({ orders: { '01': { p4: 2 } } }),
    'day:2026-11-09': mkDay({ orders: { '01': { p4: 3 } } }),
    'day:2026-11-10': mkDay({ orders: { '01': { p4: 4 } }, purchases: [ { id: 'P1', productId: 'p4', qty: 1, sellableQty: 1, price: 200 } ] }),
    'day:2026-11-11': mkDay({ orders: { '01': { p4: 2 } } }),
    ['day:' + TODAY]: mkDay({ orders: { '01': { p4: 5 } } }),
  };
}

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();

  async function open(width){
    const page = await openApp(browser, { store: seedStore(), date: TODAY, viewport: { width: width || 420, height: 1400 } });
    await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
    await page.evaluate(async () => {
      window.__toasts = [];
      const orig = window.showToast;
      window.showToast = m => { window.__toasts.push(String(m)); return orig(m); };
      rawLotsCache_ = null;
      await loadClosedMonths_();
      window.__writes = [];
      await switchTab('purchase'); purchHubSet_('t-retro', { noScroll: true });
    });
    await page.waitForSelector('#lotRetroBox', { timeout: 10000 });
    await stripBanner(page);
    return page;
  }
  const writes = page => page.evaluate(() => window.__writes.map(w => w.op + ':' + w.key).filter(k => !/actlog|dayRevs|lotSettleLock/.test(k)));

  // 1) แผนทีละวัน — สูตร = ส่งออก − บันทึกแล้ว, FIFO, เดือนปิด = 🔒 ไม่หักของค้าง
  const page = await open();
  const rows = await page.evaluate(() => Array.from(document.querySelectorAll('[data-lretro]')).map(b => ({ v: b.getAttribute('data-lretro'), dis: b.disabled })));
  check('มี 5 แถว เรียงเก่าไปใหม่', rows.length === 5 && rows[0].v.startsWith('2026-10-31'), rows);
  check('จำนวนขาดต่อวัน 2/3/3/2/5', JSON.stringify(rows.map(r => r.v.split('|')[2])) === JSON.stringify(['2', '3', '3', '2', '5']), rows);
  check('เดือนปิด (ต.ค.) กดไม่ได้', rows[0].dis === true && rows.slice(1).every(r => !r.dis));
  const plan = await page.evaluate(async () => {
    const lots = await loadRawLots();
    const data = await loadLotRetroData_(lots, todayISO());
    const p = lotRetroPlan_(lots, data.dayMap, data.boList, todayISO());
    return { cost: p.rows.map(r => r.cost), left: p.leftover.map(x => x.pid + ':' + x.qty) };
  });
  // 09/11: D0 ค้าง 2 (เดือนปิดไม่หัก) → ตัด D0 2 (@200) + D1 1 (@200) = 600
  check('ต้นทุนประมาณ FIFO', JSON.stringify(plan.cost) === JSON.stringify([400, 600, 600, 400, 1000]), plan);
  check('ค้างเหลือไม่ผูกวัน p4 = 18 − 13 = 5', JSON.stringify(plan.left) === JSON.stringify(['p4:5']), plan);
  const warnTxt = await page.evaluate(() => Array.from(document.querySelectorAll('.lretro-warn')).map(e => e.textContent).join('\n'));
  check('เตือนตัด+เคลมเกิน', /ตัด\+เคลม 6 .*เกินที่ทำได้ 5/.test(warnTxt), warnTxt);
  check('เตือนค้างตัดนาน', /30\/10\/2026 ค้างตัด 2 .* 13 วัน/.test(warnTxt), warnTxt);
  check('เรนเดอร์แล้วไม่มีการเขียนเงิน (rawLots/day)', (await writes(page)).filter(k => /rawLots|day:/.test(k)).length === 0, await writes(page));

  // 2) แถวเดือนปิด: แตะไม่ไปไหน
  await page.evaluate(() => lotRetroGo_('2026-10-31', 'p4', 2));
  check('เดือนปิด → แจ้ง 🔒 และไม่เปลี่ยนวัน', await page.evaluate(() => currentDate === '2026-11-12' && window.__toasts.some(t => t.includes('ปิดแล้ว'))));

  // 3) แตะแถว 09/11 → ไปวันนั้น เติม 3 ในช่องเดิม ไม่เขียน
  await page.click('[data-lretro^="2026-11-09|p4"]');
  await page.waitForFunction(() => currentDate === '2026-11-09', null, { timeout: 10000 });
  await page.waitForFunction(() => { const i = document.querySelector('[data-lotsettleqty="p4"]'); return i && i.value === '3'; }, null, { timeout: 10000 }).catch(() => {});
  const after = await page.evaluate(() => {
    const i = document.querySelector('[data-lotsettleqty="p4"]');
    const lab = document.querySelector('[data-lotsettleconfirm="p4"] [data-lotholdlabel]');
    return { date: currentDate, tab: document.querySelector('.tab.active') && document.querySelector('.tab.active').getAttribute('data-tab'), val: i && i.value, lab: lab && lab.textContent };
  });
  check('ไปวันที่ 09/11 แท็บต้นทุนซื้อ', after.date === '2026-11-09' && after.tab === 'purchase', after);
  check('ช่องจำนวนเติม 3 + ป้ายปุ่มตรง', after.val === '3' && /ตัด 3/.test(after.lab || ''), after);
  await page.waitForFunction(() => lotRetroPrefill_ === null, null, { timeout: 10000 }).catch(() => {});
  check('เติมครั้งเดียว — ล้างค่าที่จำไว้หลังพาไปแล้ว', await page.evaluate(() => lotRetroPrefill_ === null));
  check('แตะแถวแล้วไม่มีการเขียนเงิน', (await writes(page)).filter(k => /rawLots|day:/.test(k)).length === 0, await writes(page));
  const costed = await page.evaluate(() => window.__store.rawLots.flatMap(l => l.draws.map(d => d.costedQty)));
  check('costedQty ไม่เปลี่ยน', JSON.stringify(costed) === JSON.stringify([0, 0, 0, 5]), costed);
  await page.close();

  // 4) จอมือถือ: แถวบรรทัดเดียว ไม่ล้น ไม่ตัดคำ
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  for(const w of [360, 390, 430]){
    for(const theme of ['', 'sea', 'neon', 'mermaid']){
      const pg = await open(w);
      if(theme) await pg.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      const m = await pg.evaluate(() => {
        const box = document.getElementById('lotRetroBox');
        const rowsEl = Array.from(document.querySelectorAll('.lretro-row'));
        const oneLine = rowsEl.every(r => Array.from(r.querySelectorAll('.lretro-m b, .lretro-m small, .lretro-q, .lretro-d')).every(e => {
          const lh = parseFloat(getComputedStyle(e).lineHeight) || 18; return e.getBoundingClientRect().height <= lh * 2 + 2;
        }));
        // วัดที่แถว/ข้อความเตือนของการ์ดนี้ (กรอบ .card ธีม Neon ล้น 4px เป็นของเดิมทุกการ์ด ไม่เกี่ยวกับการ์ดนี้)
        const over = rowsEl.concat(Array.from(box.querySelectorAll('.lretro-warn, h3'))).some(r => r.scrollWidth > r.clientWidth + 1);
        return { oneLine, over, docOver: document.documentElement.scrollWidth > window.innerWidth + 1 };
      });
      check(`${w}px ${theme || 'macaron'}: ไม่ล้น/ไม่ตัดบรรทัด`, m.oneLine && !m.over && !m.docOver, m);
      if(w === 390 && (theme === '' || theme === 'neon')){
        await pg.evaluate(() => document.getElementById('lotRetroBox').scrollIntoView());
        await pg.locator('#lotRetroBox').screenshot({ path: path.join(SHOT_DIR, `lot-retro-${theme || 'macaron'}-390.png`) });
      }
      await pg.close();
    }
  }
  await finish(browser);
})();
