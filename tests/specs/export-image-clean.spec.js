const { launch, mkDay, openApp, makeChecker, stripBanner } = require('../helpers');

// 12/12 AY: "บิลมีพื้นหลัง เลข0ไม่เต็ม บิลปริ้นคำขาด" — รูปที่บันทึก/ส่งพิมพ์ (html2canvas) ต้อง
// (1) บิลพื้นขาวล้วน ไม่มีกรอบ/เงา (2) ช่องกรอก (ค่าใช้จ่ายเพิ่มเติม/เคลม) เป็นตัวหนังสือ "0" เต็มตัว ไม่ใช่กล่อง input ที่ตัวเลขโดนตัด
// (3) หัว ORDER ใบรวมไม่โดนตัดเหลือ ORDE — ทั้งหมดแตะแค่สำเนาที่ใช้วาดรูป หน้าจอจริง/ข้อมูลไม่เปลี่ยน
const TODAY = '2026-12-12';
const orders = {};
['01','02','03','04','05','06','07','08','09','10','11','12','13S'].forEach((c, i) => { orders[c] = { p1: 1 + i, p3: 2, p7: 5 }; });

(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: { ['day:' + TODAY]: mkDay({ orders, billExtra: { '05': 120 } }) }, date: TODAY });
  await page.setViewportSize({ width: 420, height: 900 });
  await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00+07:00'));
  await page.evaluate(async () => { await switchTab('billing'); await toggleReceipt('03'); await toggleReceipt('05'); });
  await stripBanner(page);
  const writes0 = await page.evaluate(() => window.__writes.length);

  // จำลองสิ่งที่ html2canvas ทำ: โคลนเอกสาร แล้วเรียก onclone กับสำเนา
  const r = await page.evaluate(() => {
    const opts = snapOpts_(2);
    const doc = document.implementation.createHTMLDocument('x');
    doc.documentElement.replaceWith(doc.importNode(document.documentElement, true));
    opts.onclone(doc);
    const ifr = document.createElement('iframe'); document.body.appendChild(ifr);
    const val = c => { const t = doc.getElementById('receiptcard-' + c); const ex = [...t.querySelectorAll('.totline')].find(x => x.textContent.includes('ค่าใช้จ่ายเพิ่มเติม')); return { input: !!ex.querySelector('input'), txt: ex.querySelector('.snap-val') && ex.querySelector('.snap-val').textContent }; };
    return { opts: { bg: opts.backgroundColor, scale: opts.scale }, e03: val('03'), e05: val('05'),
      cls: doc.getElementById('receiptcard-03').classList.contains('snap-export'),
      liveInput: !!document.querySelector('#receiptcard-03 input[data-extra]'),
      liveCls: document.getElementById('receiptcard-03').classList.contains('snap-export') };
  });
  check('ตัวเลือก html2canvas: พื้นขาว + scale ตามที่ส่ง', r.opts.bg === '#ffffff' && r.opts.scale === 2, r.opts);
  check('ช่องค่าใช้จ่ายเพิ่มเติมว่าง → รูปเป็นตัวหนังสือ "0" (ไม่ใช่ input)', !r.e03.input && r.e03.txt === '0', r.e03);
  check('ช่องที่มีค่า 120 → รูปเป็น "120"', !r.e05.input && r.e05.txt === '120', r.e05);
  check('สำเนารูปติดคลาส snap-export; หน้าจอจริงยังเป็นช่องกรอกเหมือนเดิม', r.cls && r.liveInput && !r.liveCls, r);

  // สไตล์บิลตอนส่งออก = พื้นขาว ไม่มีกรอบ/เงา (ทุกธีมบิล ยกเว้นนีออนพื้นมืด)
  const st = await page.evaluate(() => {
    const out = {};
    for (const [bill, theme] of [['', ''], ['theme', ''], ['theme', 'mermaid'], ['theme', 'sea'], ['theme', 'neon']]) {
      const h = document.documentElement;
      bill ? h.setAttribute('data-bill', bill) : h.removeAttribute('data-bill');
      theme ? h.setAttribute('data-theme', theme) : h.removeAttribute('data-theme');
      const rc = document.getElementById('receiptcard-03'); rc.classList.add('snap-export');
      const cs = getComputedStyle(rc);
      out[(bill || 'classic') + '/' + (theme || 'macaron')] = { bg: cs.backgroundColor, img: cs.backgroundImage, bt: cs.borderTopWidth, sh: cs.boxShadow, id: getComputedStyle(rc.querySelector('.idblock') || rc).backgroundColor };
      rc.classList.remove('snap-export');
    }
    document.documentElement.removeAttribute('data-bill'); document.documentElement.removeAttribute('data-theme');
    return out;
  });
  const white = s => s.bg === 'rgb(255, 255, 255)' && s.img === 'none' && s.bt === '0px' && s.sh === 'none';
  check('บิลคลาสสิก: ส่งออกพื้นขาวล้วน ไม่มีกรอบ/เงา/พื้นครีม', white(st['classic/macaron']) && st['classic/macaron'].id === 'rgb(255, 255, 255)', st['classic/macaron']);
  check('บิลตามธีม macaron/mermaid/sea: พื้นขาวล้วน', white(st['theme/macaron']) && white(st['theme/mermaid']) && white(st['theme/sea']), st);
  check('บิลธีมนีออน (พื้นมืด ตัวหนังสือสว่าง) คงพื้นเดิม ไม่กลายเป็นขาว', st['theme/neon'].bg !== 'rgb(255, 255, 255)', st['theme/neon']);

  // ใบรวม ORDER (13 สาขา = รหัส 2 หลัก กว้างสุด) ไม่โดนตัด
  for (const w of [320, 380]) {
    const fit = await page.evaluate(async (w) => {
      const wr = document.createElement('div'); wr.style.cssText = `position:fixed;left:0;top:0;width:${w}px;`;
      wr.innerHTML = buildDayTotalTicketHTML(currentDate, dayData.orders); document.body.appendChild(wr);
      try { await document.fonts.ready; } catch (_) {}
      fitOneLine_(wr, '.ot-fit', 10);
      const sx = wr.querySelector('.orderticket-saxa');
      const o = { txt: sx.textContent, sw: sx.scrollWidth, cw: sx.clientWidth, code: wr.querySelector('.orderticket-code').textContent.trim() };
      wr.remove(); return o;
    }, w);
    check(`ใบรวมกว้าง ${w}px: "ORDER" ครบ ไม่ล้น/ไม่ตัด`, fit.txt === 'ORDER' && fit.sw <= fit.cw && /^13/.test(fit.code), fit);
  }
  const src = await page.evaluate(() => saveAllOrderTicketsAsImages.toString());
  check('บันทึกทุกภาพ: ใบรวมเรียก fitOneLine_ ก่อนวาดรูป', /buildDayTotalTicketHTML[\s\S]*fitOneLine_\(wrapper[\s\S]*html2canvas/.test(src));
  const allSrc = await page.evaluate(() => [saveReceiptAsImage, saveAllReceiptsAsImages, saveOrderTicketAsImage, saveAllOrderTicketsAsImages].map(f => f.toString()).join('\n'));
  check('ทุกจุดบันทึกรูปบิล/ป้ายใช้ snapOpts_ (ไม่มี options แบบเก่า)', !/html2canvas\([^)]*\{backgroundColor:PRINT_BG_/.test(allSrc) && (allSrc.match(/snapOpts_\(/g) || []).length >= 5);
  check('ไม่มีการเขียนข้อมูลจากการส่งออกรูป', (await page.evaluate(() => window.__writes.length)) === writes0);

  // แคปจอมือถือ 420: บิลบนจอยังเหมือนเดิม
  await page.screenshot({ path: require('path').join(__dirname, '..', 'screenshots', 'export-image-clean-420.png'), fullPage: false }).catch(() => {});
  await finish(browser);
})();
