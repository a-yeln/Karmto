const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ปฏิทินแบบร่าง AY 04/12: แตะวัน = เลือก (ยังไม่ไป) · แตะวันเดิมซ้ำ / "เปิดวันนั้น" = ไปวันนั้น + ปิดปฏิทิน
// โหมดเลือกช่วงวันที่ยังเหมือนเดิม (แตะ 2 ครั้ง) · ทุกธีมไม่ล้นจอ 420px
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const exp = { id: 'e1', category: 'ค่าแรง', amount: 700, seller: '' };
  const store = {
    rawLots: [],
    'day:2026-11-03': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-a', productId: 'p1', qty: 5, price: 100 }], expenses: [exp], dayConfirmed: { at: 1, by: 'iPhone' } }),
    'day:2026-11-05': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-b', productId: 'p1', qty: 5, price: 100 }] }),
    'day:2026-11-20': mkDay({ orders: { '01': { p1: 5 } }, purchases: [{ id: 'p-c', productId: 'p1', qty: 5, price: 100 }], expenses: [exp] }),
    'day:2026-11-28': mkDay({ orders: { '01': { p1: 2 } } }),
  };
  const page = await openApp(browser, { store, date: '2026-11-28', viewport: { width: 420, height: 900 } });
  await page.clock.setFixedTime(new Date('2026-11-28T10:00:00+07:00'));
  await page.evaluate(() => { settings.calendarDotsEnabled = true; window.__writes = []; });
  const open = async () => { await page.click('#calBtn'); await page.waitForSelector('[data-caliso="2026-11-20"] .cal-all', { timeout: 5000 }); };
  await open();
  const s0 = await page.evaluate(() => ({ sel: [...document.querySelectorAll('.cal-day.cal-selected')].map(e => e.dataset.caliso), foot: document.querySelector('.cal-foot-date').textContent, legend: getComputedStyle(document.getElementById('calLegend')).display }));
  check('Opens with the current day selected and footer "28 พ.ย.", legend visible', s0.sel.join() === '2026-11-28' && s0.foot === '28 พ.ย.' && s0.legend !== 'none', s0);

  // แตะครั้งเดียว = เลือกเท่านั้น
  await page.click('[data-caliso="2026-11-20"]');
  const s1 = await page.evaluate(() => ({ day: currentDate, open: document.getElementById('calPopup').style.display !== 'none', sel: [...document.querySelectorAll('.cal-day.cal-selected')].map(e => e.dataset.caliso), foot: document.querySelector('.cal-foot-date').textContent, chips: [...document.querySelectorAll('.cal-chip')].map(c => c.textContent.trim()) }));
  check('Single tap selects only: day unchanged, calendar stays open', s1.day === '2026-11-28' && s1.open, s1);
  check('Selected cell moves to 20 and footer shows 20 พ.ย. ✓ซื้อ ✓ขาย ✓รายจ่าย', s1.sel.join() === '2026-11-20' && s1.foot === '20 พ.ย.' && s1.chips.join('|') === '✓ ซื้อ|✓ ขาย|✓ รายจ่าย', s1);
  check('Single tap writes nothing', (await page.evaluate(() => window.__writes.length)) === 0);

  // แตะวันอื่นที่ข้อมูลไม่ครบ → ชิปขีด
  await page.click('[data-caliso="2026-11-05"]');
  const chips5 = await page.evaluate(() => [...document.querySelectorAll('.cal-chip')].map(c => c.textContent.trim() + (c.classList.contains('no') ? '(no)' : '')));
  check('Day 5 footer: ✓ซื้อ ✓ขาย – รายจ่าย(no)', chips5.join('|') === '✓ ซื้อ|✓ ขาย|– รายจ่าย(no)', chips5);
  const cls = await page.evaluate(() => ({ d3: document.querySelector('[data-caliso="2026-11-03"]').className, d28: document.querySelector('[data-caliso="2026-11-28"]').className, d5dots: document.querySelectorAll('[data-caliso="2026-11-05"] .cal-dots span').length }));
  check('Confirmed day = cal-done, today = cal-today, partial day = 2 dots', /cal-done/.test(cls.d3) && /cal-today/.test(cls.d28) && cls.d5dots === 2, cls);

  // แตะวันเดิมซ้ำ = ไป
  await page.click('[data-caliso="2026-11-05"]');
  await page.waitForFunction(() => currentDate === '2026-11-05', null, { timeout: 5000 });
  check('Tapping the selected day again opens that day and closes the calendar', await page.evaluate(() => currentDate === '2026-11-05' && document.getElementById('calPopup').style.display === 'none'));

  // เลือกแล้วกด "เปิดวันนั้น" = ไป
  await open();
  await page.click('[data-caliso="2026-11-20"]');
  check('Still on 5 after selecting 20', await page.evaluate(() => currentDate === '2026-11-05'));
  await page.click('[data-calfoot="open"]');
  await page.waitForFunction(() => currentDate === '2026-11-20', null, { timeout: 5000 });
  check('"เปิดวันนั้น" opens the selected day and closes the calendar', await page.evaluate(() => currentDate === '2026-11-20' && document.getElementById('calPopup').style.display === 'none'));
  check('Navigating days writes nothing', (await page.evaluate(() => window.__writes.filter(w => !String(w.key).startsWith('actlog:')).length)) === 0);

  // โหมดช่วงวันที่: แตะ 2 ครั้ง = วันเริ่ม/วันจบ → เปิดสรุปช่วง
  await open();
  await page.click('#calRangeToggle', { force: true });
  await page.waitForFunction(() => /แตะวันเริ่ม/.test(document.getElementById('calFoot').textContent), null, { timeout: 5000 });
  await page.click('[data-caliso="2026-11-03"]');
  const r1 = await page.evaluate(() => ({ start: document.querySelector('[data-caliso="2026-11-03"]').classList.contains('cal-range-start'), hint: document.getElementById('calFoot').textContent, day: currentDate }));
  check('Range mode: first tap marks start, hint asks for end, day unchanged', r1.start && /แตะวันจบ/.test(r1.hint) && r1.day === '2026-11-20', r1);
  await page.click('[data-caliso="2026-11-05"]');
  await page.waitForTimeout(400);
  const r2 = await page.evaluate(() => ({ closed: document.getElementById('calPopup').style.display === 'none', title: (document.getElementById('calRangeModalTitle') || {}).textContent }));
  check('Range mode: second tap closes calendar and opens range summary 03–05/11', r2.closed && /03\/11\/2026 - 05\/11\/2026/.test(r2.title || ''), r2);
  await page.click('#calRangeModalCloseBtn');
  await page.evaluate(() => { calRangeMode = false; calRangeStart = calRangeEnd = null; });
  const dbg = await page.evaluate(() => ({ pop: document.getElementById('calPopup').style.display, ov: [...document.querySelectorAll('.modalOverlay')].filter(o => getComputedStyle(o).display !== 'none').map(o => o.id) }));
  check('Range summary closes cleanly (no overlay left, calendar closed)', dbg.pop === 'none' && dbg.ov.length === 0, dbg);

  // ทุกธีม: ป๊อปอัปอยู่ในจอ 420px + แคปจอ (อยู่วันที่ 28 แล้วเลือก 20 แบบในแบบร่าง)
  await page.evaluate(() => loadForDate('2026-11-28'));
  await page.waitForFunction(() => currentDate === '2026-11-28', null, { timeout: 5000 });
  const shotDir = process.env.SHOT_DIR || '/tmp';
  for (const th of ['', 'mermaid', 'sea', 'neon']) {
    await page.evaluate(th => {
      if (th) { document.documentElement.setAttribute('data-theme', th); document.documentElement.setAttribute('data-tmode', 'full'); }
      else { document.documentElement.removeAttribute('data-theme'); document.documentElement.removeAttribute('data-tmode'); }
    }, th);
    await open();
    await page.click('[data-caliso="2026-11-20"]');
    await page.waitForTimeout(350);
    const box = await page.evaluate(() => { const r = document.getElementById('calPopup').getBoundingClientRect(); const f = document.getElementById('calFoot').getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, sw: document.documentElement.scrollWidth, footR: f.right, cell: document.querySelector('[data-caliso="2026-11-20"]').getBoundingClientRect().width }; });
    check(`[${th || 'macaron'}] popup inside 420px screen, cells >= 40px, no page overflow`, box.l >= 0 && box.r <= box.w && box.footR <= box.r && box.cell >= 40 && box.sw <= box.w, box);
    await page.screenshot({ path: `${shotDir}/cal-new-${th || 'macaron'}.png` });
    await page.click('#calBtn'); // ปิด
  }
  await finish(browser);
})();
