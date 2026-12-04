const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// มนต์: บรรทัดที่ยอดสุทธิ (สั่ง − เหลือจากเมื่อวาน) เป็น 0 ต้องหายไป ไม่โชว์ "0 กก."
// พี่พัฒน์: หัวข้อความมีวันที่ DD/MM/YYYY ต่อท้าย
// ดึง installMockStorage/stripBanner จาก spec เดิมที่ใช้กับหน้าข้อความอยู่แล้ว
const base = fs.readFileSync(path.join(__dirname, 'debt-message-per-branch.spec.js'), 'utf8');
eval(base.slice(base.indexOf('async function stripBanner'), base.indexOf('(async () => {')));

(async () => {
  const browser = await require('../sandbox').launch(chromium);
  const page = await browser.newPage({ viewport: { width: 420, height: 1400 } });
  page.on('pageerror', err => console.log('PAGE EXCEPTION:', err.message));
  await page.goto((process.env.BASE_URL || 'http://localhost:8765') + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await stripBanner(page);
  await installMockStorage(page);
  let allPass = true;

  const blankDay = o => Object.assign({ orders:{}, leftoverOut:{}, leftoverSince:{}, billingPaid:{}, billExtra:{}, billNote:{}, billNoteShowOnBill:{}, billClaimNotes:{}, expenses:[], personalIncome:[], personalExpense:[], purchases:[], purchaseGroupPayment:{}, messageOverrides:{}, feeNote:'', dashNote:'' }, o);
  const texts = await page.evaluate(async (days) => {
    window.__store['day:2026-10-08'] = days.prev;
    window.__store['day:2026-10-09'] = days.today;
    currentDate = '2026-10-09'; dayData = window.__store['day:2026-10-09']; dayCache_['2026-10-09'] = dayData;
    await switchTab('order');
    await renderMessages();
    const get = t => { const el = Array.from(document.querySelectorAll('.msgblock')).find(b => b.querySelector('.tag.' + t)); return el ? el.querySelector('.msgtext').textContent : null; };
    return { monk: get('monk'), phat: get('phat') };
  }, {
    // เมื่อวานเหลือ กุ้งแช่ 5 (= สั่งวันนี้พอดี → สุทธิ 0), ปู 1 (สั่ง 3 → สุทธิ 2)
    prev: blankDay({ leftoverOut: { p1: 5, p4: 1 } }),
    today: blankDay({ orders: { '01': { p1: 3, p4: 3, p6: 2 }, '02': { p1: 2 } } }),
  });

  const monk = texts.monk || '';
  allPass &= check('Monk message exists', !!texts.monk, texts);
  allPass &= check('Monk: product whose net is 0 (กุ้งแช่ 5 − เหลือ 5) is dropped', !monk.includes('กุ้งแช่'), monk);
  allPass &= check('Monk: no "0 กก." line at all', !/\s0 กก\./.test(monk), monk);
  allPass &= check('Monk: product with net > 0 still shows net qty (ปูจืด 3 − 1 = 2)', monk.includes('ปูจืด 2 กก.'), monk);
  allPass &= check('Monk: header unchanged', monk.startsWith('🚩ออเดอร์มนต์ 09/10/2026'), monk);
  const phat = texts.phat || '';
  allPass &= check('Phat: header has the date', phat.startsWith('🚩พี่พัฒน์ 09/10/2026\n'), phat);
  allPass &= check('Phat: branch count line like the combined order message', phat.startsWith('🚩พี่พัฒน์ 09/10/2026\n\nORDER 2 สาขา\n\n'), phat);
  allPass &= check('Phat: cherry line unchanged', phat.includes('• เชอรี่ 2'), phat);

  console.log(allPass ? '\nALL PASS' : '\nSOME FAILED');
  await browser.close();
  process.exit(allPass ? 0 : 1);
})();
