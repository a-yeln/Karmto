const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// Dashboard (มือถือ 420px): การ์ดเล็ก 3 ช่องต่อแถว • กำไรวันนี้เลขใหญ่ฝั่งขวา + 3 บรรทัด (ไม่มี "แบ่งเป็น") • แถบอายุค้างไล่เฉดต่อเนื่อง
// • เทรนด์ Brand fee ไล่สี + สถิติ • กำไรรายวันมี insight • ดรอปดาวน์เดือน(อังกฤษ)/ปีอยู่บรรทัดหัวข้อ • สรุปปีมี insight + กราฟไล่เฉด • สาขาด่วนไม่มีคำอธิบาย
// ตัวเลข/สูตรเดิมไม่เปลี่ยน — หน้าตาอย่างเดียว ไม่เขียนข้อมูล
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const T = '2026-11-30';
  const store = { rawLots: [] };
  for (let i = 0; i < 40; i++) {
    const iso = new Date(Date.UTC(2026, 10, 30) - i * 86400000).toISOString().slice(0, 10);
    store['day:' + iso] = mkDay({
      orders: { '01': { p1: 5 + i % 4, p2: 3 }, '02': { p1: 3, p3: 2 + i % 3 }, '03': { p4: 2 } },
      purchases: [{ id: 'a' + i, productId: 'p1', qty: 8, price: 100 + i, sellableQty: 8, paid: i % 2 === 0 }],
      expenses: [{ id: 'e' + i, category: 'ค่าแรง', amount: 300 + i * 20, seller: 'พี่พัฒน์', paid: i % 2 === 1 }],
    });
  }
  const page = await openApp(browser, { store, date: T, viewport: { width: 420, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(async () => { window.__writes = []; await switchTab('dashboard'); });
  await page.waitForTimeout(2500);

  const tiles = await page.evaluate(() => ['dashBranchesWide', 'dashCogsTodayWide', 'dashFeeWide', 'dashPaidTodayWide', 'dashPayableTodayWide', 'dashUnpaidWide'].map(id => { const r = document.getElementById(id).closest('.dwtile').getBoundingClientRect(); return { t: Math.round(r.top), l: Math.round(r.left), w: Math.round(r.width) }; }));
  check('Six small tiles sit 3 per row (two rows)', tiles[0].t === tiles[1].t && tiles[1].t === tiles[2].t && tiles[3].t === tiles[4].t && tiles[4].t === tiles[5].t && tiles[3].t > tiles[0].t, tiles);

  const pf = await page.evaluate(() => { const v = document.getElementById('dashProfitTodayWide').getBoundingClientRect(), l = document.querySelector('#dashProfitCardWide .dm-label').getBoundingClientRect(); const bd = document.getElementById('dashCostBreakdownWide'); return { vLeft: Math.round(v.left), lLeft: Math.round(l.left), vRight: Math.round(v.right), card: Math.round(document.getElementById('dashProfitCardWide').getBoundingClientRect().right), lines: bd.querySelectorAll(':scope > div:not(.dash-cost-split)').length, txt: bd.textContent, fs: parseFloat(getComputedStyle(bd).fontSize) }; });
  check('Profit amount on the right of the tile, details are 3 small lines without "แบ่งเป็น"', pf.vLeft > pf.lLeft + 100 && pf.vRight <= pf.card && pf.lines === 3 && !pf.txt.includes('แบ่งเป็น') && pf.fs <= 12, pf);

  const age = await page.evaluate(() => { const b = document.querySelector('#cmdCenter .age-bar'); return b ? getComputedStyle(b).backgroundImage : null; });
  check('Receivable-aging bar is one smooth gradient (green → yellow → red), not solid blocks', age && /linear-gradient/.test(age), age);

  const tr = await page.evaluate(() => ({ chips: document.querySelectorAll('#dashTrend .tr-chip').length, bg: getComputedStyle(document.querySelector('#dashTrend .tbar')).backgroundImage }));
  check('Brand-fee trend: stat chips + gradient bars', tr.chips >= 3 && /linear-gradient/.test(tr.bg), tr);

  const pd = await page.evaluate(() => ({ info: document.getElementById('pdInfo').textContent.trim(), ins: document.querySelectorAll('#pdInsight .pdi').length, txt: document.getElementById('pdInsight').textContent }));
  check('Daily-profit: description removed, insight chips shown (best / worst / 7-day avg / loss days)', pd.info === '' && pd.ins >= 3 && /ดีสุด/.test(pd.txt) && /แย่สุด/.test(pd.txt), pd);

  const sels = await page.evaluate(() => ['plMonthInput', 'yearSummaryInput'].map(id => { const s = document.getElementById(id), h = s.closest('h3'); const title = h.getBoundingClientRect(), sr = s.getBoundingClientRect(); return { id, tag: s.tagName, inH3: !!h, sameLine: sr.top >= title.top - 2 && sr.bottom <= title.bottom + 2, opt: s.options[0] ? s.options[0].textContent : '', val: s.value }; }));
  check('Month + year dropdowns sit on the same line as their headings', sels.every(x => x.tag === 'SELECT' && x.inH3 && x.sameLine), sels);
  check('Month dropdown is English ("Nov 2026") with value YYYY-MM', /^[A-Z][a-z]{2} \d{4}$/.test(sels[0].opt) && /^\d{4}-\d{2}$/.test(sels[0].val), sels[0]);

  await page.evaluate(async () => { document.getElementById('plMonthInput').value = '2026-11'; await renderMonthPL(); document.getElementById('yearSummaryInput').value = '2026'; await renderYearSummary(); });
  const yr = await page.evaluate(() => ({ hero: !!document.querySelector('#yearSummary .yr-hero'), chips: document.querySelectorAll('#yearSummary .yr-chip').length, grad: !!document.querySelector('#yearSummary linearGradient#yrPos'), months: [...document.querySelectorAll('#yearSummary svg text')].map(t => t.textContent.trim()).filter(t => /^[A-Z][a-z]{2}$/.test(t)).length, net: document.querySelector('#yearSummary .yr-hero-l > b').textContent }));
  const expectYr = await page.evaluate(async () => { const r = await computeYearFinancials('2026'); return { net: money(r.netProfit), n: r.monthly.length }; });
  const expectNet = expectYr.net;
  check('Year card: hero shows the same net profit as computeYearFinancials, insight chips, gradient bars, English month labels', yr.hero && yr.chips >= 2 && yr.grad && yr.months === expectYr.n && yr.months >= 11 && yr.net === expectNet, { yr, expectNet });

  const out = await page.evaluate(() => ({ sub: document.querySelector('#panel-dashboard').textContent.includes('กดหัวตารางเพื่อเรียงลำดับ'), sev: [...document.querySelectorAll('#dashTopOutstanding tr[data-sev]')].map(r => r.dataset.sev), badge: document.querySelector('#dashTopOutstanding .badge-delay') && getComputedStyle(document.querySelector('#dashTopOutstanding .badge-delay')).backgroundColor }));
  check('Urgent-branches: description removed; rows carry severity colour stripe + strong badge', !out.sub && out.sev.length > 0 && out.badge && out.badge !== 'rgba(0, 0, 0, 0)', out);

  check('Redesign writes nothing', (await page.evaluate(() => window.__writes.length)) === 0);
  check('No horizontal overflow at 420px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await finish(browser);
})();
