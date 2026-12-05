// เม้น AY รอบ 1 (05/12/2026): ไอคอนเดือน, ปฏิทินอังกฤษ, ปุ่มบันทึก/ล้างในกริดออเดอร์, รหัสสาขา, ปฏิทินเลือกวันจดสต๊อก, หมายเหตุน้ำแข็ง
const { launch, mkDay, openApp, makeChecker } = require('../helpers');
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const today = '2026-12-05';
  const page = await openApp(browser, { date: today, store: { ['day:'+today]: mkDay({ orders: { '01': { p1: 5 }, '02': { p3: 2 } } }) } });
  await page.setViewportSize({ width: 420, height: 900 });

  const head = await page.evaluate(() => { updateCalIcon_(); const [y,m] = todayISO().split('-').map(Number); return { mon: document.getElementById('calIconMon').textContent, want: ENGLISH_MONTHS[m-1].slice(0,3).toUpperCase() }; });
  check('Header calendar icon shows short English month', head.mon === head.want, head);
  const lbl = await page.evaluate(() => { document.getElementById('calBtn').click(); return document.getElementById('calMonthLabel').textContent; });
  check('Calendar month label is English + ค.ศ.', /^(January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d$/.test(lbl), lbl);
  await page.evaluate(() => document.getElementById('calBtn').click());

  await page.evaluate(() => switchTab('order'));
  await page.waitForTimeout(400);
  await page.evaluate(() => openBranchForm_('03'));
  await page.waitForTimeout(400);
  const grid = await page.evaluate(() => ({ save: !!document.querySelector('#productInputs #saveRowBtn'), clear: !!document.querySelector('#productInputs .pi-stack #clearRowBtn'), other: !!document.querySelector('#productInputs .pi-stack #customItemOpenBtn') }));
  check('Save button sits inside the product grid; อื่นๆ + ล้าง stacked', grid.save && grid.clear && grid.other, grid);
  // re-render must keep the same buttons (listeners) — save still writes
  await page.evaluate(() => renderProductInputs());
  await page.fill('#productInputs input[data-pid="p2"]', '3');
  await page.click('#saveRowBtn');
  await page.waitForTimeout(800);
  const saved = await page.evaluate((iso) => (window.__store['day:'+iso].orders['03']||{}).p2, today);
  check('Save button still saves after grid re-render', Number(saved) === 3, saved);
  const codes = await page.evaluate(() => Array.from(document.querySelectorAll('#orderList .orow .name')).map(n => n.textContent));
  check('Saved-branch list drops the number after "สาขา"', codes.length > 0 && codes.every(t => !/สาขา\s*\d/.test(t)), codes);

  await page.evaluate(() => switchTab('purchase'));
  await page.waitForTimeout(500);
  await page.evaluate(() => { const c = document.getElementById('expCategory'); c.value = 'น้ำแข็ง'; c.dispatchEvent(new Event('change')); });
  const vis = await page.evaluate(() => getComputedStyle(document.getElementById('expRemark')).display !== 'none' && document.getElementById('expRemark').offsetParent !== null);
  check('Ice category shows a remark box', vis);
  await page.fill('#expIceQty', '2');
  await page.fill('#expRemark', 'ถุงใหญ่');
  await page.evaluate(() => addExpense());
  await page.waitForTimeout(800);
  const exp = await page.evaluate((iso) => (window.__store['day:'+iso].expenses||[]).filter(e => e.category === 'น้ำแข็ง').map(e => ({ note: e.note, amount: e.amount })), today);
  check('Ice expense keeps amount from bag count and adds the remark to the note', exp.length === 1 && exp[0].note === '2 ถุง · ถุงใหญ่' && Number(exp[0].amount) === 80, exp);

  await page.evaluate(() => switchTab('stockform'));
  await page.waitForTimeout(500);
  await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#sfRoot button')).find(x => /เริ่มกรอก/.test(x.textContent)); b && b.click(); });
  await page.waitForTimeout(1200);
  const sf = await page.evaluate(() => { const b = document.getElementById('sfDayBtn'); if (!b) return null; b.click(); const days = document.querySelectorAll('#sfCalPop [data-sfpick]'); const pick = days[1]; const iso = pick && pick.getAttribute('data-sfpick'); pick && pick.click(); return { n: days.length, iso, now: sfDay }; });
  check('Stock form day picker is a calendar grid and tapping a day moves to it', sf && sf.n >= 2 && sf.iso === sf.now, sf);

  await page.screenshot({ path: require('path').join(__dirname, '..', 'test-results', 'ay-round1-stockform.png') }).catch(()=>{});
  await finish(browser);
})();
