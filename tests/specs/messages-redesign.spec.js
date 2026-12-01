const { launch, mkDay, openApp, makeChecker } = require('../helpers');

// ข้อความส่ง (ข้อความถึง LINE): ม๊ะก๊าด — สาขาแยกส่งต่อท้าย "แยกส่ง" ในบรรทัด • มนต์/พี่พัฒน์ — ตัดบรรทัดที่เป็น 0 (หลังหักของเหลือ)
// • พี่พัฒน์ — มีวันที่ + จำนวนสาขา • แจ้งหนี้ — สลับ รวมแยกส่ง/ไม่รวมแยกส่ง (จำค่าในเครื่อง ไม่เขียนข้อมูล)
const T = '2026-11-20', Y = '2026-11-19';
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const store = {
    rawLots: [],
    ['day:' + Y]: mkDay({ leftoverOut: { p1: 3, p6: 2 } }),
    ['day:' + T]: mkDay({ orders: { '01': { p1: 3, p2: 4, p3: 5, p6: 2 }, '03': { p3: 2 }, '13S': { p3: 4 } } }),
  };
  const page = await openApp(browser, { store, date: T, viewport: { width: 420, height: 900 } });
  await page.clock.setFixedTime(new Date(T + 'T10:00:00+07:00'));
  await page.evaluate(() => { try { localStorage.removeItem('karmto_debtMsgSep'); } catch (e) {} const b = settings.branches.find(x => x.code === '13S'); if (b) b.separate = true; else settings.branches.push({ code: '13S', area: '', label: 'สาขา 13S(แยกส่ง)', separate: true, billName: '', billAddr: '', billTax: '' }); window.__writes = []; });
  await page.evaluate(async () => { await switchTab('order'); await renderMessages(); });
  const txt = tag => page.evaluate(tag => { const el = [...document.querySelectorAll('.msgblock')].find(e => e.querySelector('.tag.' + tag)); return el ? el.querySelector('.msgtext').textContent : null; }, tag);

  const mk = await txt('mahkard');
  const l13 = mk.split('\n').find(l => l.startsWith('13S')) || '';
  check('Mahkard: separate branch row ends with " แยกส่ง", no separate heading, normal rows first', /แยกส่ง$/.test(l13) && !mk.split('\n').some(l => l.trim() === 'แยกส่ง') && mk.indexOf('03 :') < mk.indexOf('13S'), mk);

  const mn = await txt('monk');
  check('Monk: line dropped when quantity is 0 after leftover (p1 3−3=0), kept when > 0 (p2 4)', !/กุ้งแช่/.test(mn) && /กุ้งดอง 4/.test(mn), mn);

  const ph = await txt('phat');
  check('Phat: header has date and branch count, cherry line dropped when net 0 (2−2)', /พี่พัฒน์ 20\/11\/2026/.test(ph) && /ORDER 2\+1 สาขา/.test(ph) && !/• เชอรี่ /.test(ph), ph);

  // แจ้งหนี้: ตัวเลือกรวม/ไม่รวมแยกส่ง
  await page.evaluate(() => { document.getElementById('msgCardBody').style.display = ''; msgBlockOpen.debt = true; return renderMessages(); });
  const d1 = await txt('debt');
  check('Debt (default = include separate): has "แยกส่ง" heading + 13S row, count 2+1', /แยกส่ง/.test(d1) && /13S/.test(d1) && /ORDER 2\+1 สาขา/.test(d1), d1);
  await page.click('[data-debtsep="0"]');
  const d2 = await txt('debt');
  check('Debt (exclude separate): no 13S row, no "แยกส่ง", count 2', !/13S/.test(d2) && !/แยกส่ง/.test(d2) && /ORDER 2 สาขา/.test(d2), d2);
  check('Choice is remembered on this device (localStorage), toggle shows state', await page.evaluate(() => localStorage.getItem('karmto_debtMsgSep') === '0' && document.querySelector('[data-debtsep="0"]').classList.contains('on')));
  // "ไม่รวมแยกส่ง" จำเฉพาะวันที่กด — วันอื่นกลับเป็นรวมเสมอ (กันลืมแล้วส่งยอดไม่ครบ)
  await page.evaluate(() => { localStorage.setItem('karmto_debtMsgSepDay', '2026-11-19'); return renderMessages(); });
  check('Exclude choice made on another day does not carry over (back to include)', /13S/.test(await txt('debt')));
  await page.evaluate(() => { localStorage.setItem('karmto_debtMsgSepDay', currentDate); return renderMessages(); });
  await page.click('[data-debtsep="1"]');
  check('Switching back restores the separate rows', /13S/.test(await txt('debt')));
  check('Message changes write nothing to storage', (await page.evaluate(() => window.__writes.length)) === 0);
  check('No horizontal overflow at 420px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await finish(browser);
})();
