const { launch, openApp, makeChecker } = require('../helpers');

// ตัวแยกข้อความจากภาพออเดอร์ — ใช้ข้อความที่ OCR อ่านได้จริงจากภาพออเดอร์ (มีคำเพี้ยน/รหัส Bm9 เพี้ยน) ต้องได้สาขา+จำนวนครบ
(async () => {
  const browser = await launch();
  const { check, finish } = makeChecker();
  const page = await openApp(browser, { store: {}, date: '2026-11-05', viewport: { width: 600, height: 600 } });
  const r = await page.evaluate(() => {
    const pr = t => { const x = parseOcrText(t); const row = {}; x.items.forEach(it => { const p = matchProductFromOcrName(it.name); if (p) row[p] = it.qty; }); return { code: x.branchCode, area: x.branchArea, row, un: x.unmatched.length }; };
    return {
      a: pr(`ซ๊” สาขา 1 ประชาอุทิศ
8ทาร กุ้งแช่ (กก.)                       2 กก.
ธ8ทา9 กุ้งดอง (กก.)                      2 กก.
ธิทา9 คุ้งตัดหัว (กก.)                    8 กก.
ธิทท9 ปูจิด (คค.)                         1กก.
ธ8ทา9 หมึกคล้วย (กก.)                    1กก.
ธ8ทา9 หอยเซอรี่ (กก.)                    1กก.
ธิทา9 หอยนางรม (กระปุก)                  10 กระปุก`),
      b: pr(`ซั ธง หลักสี่
ธิทา9 กุ้งตัดหัว (กก.)                    1 กก.
Bm หอยนาจรม (กระปุก)                     3กระปก`),
      c: pr(`= สาขา 4 คลอง3ธัญบุรี
Bm9 กุ้งตัดหัว (กก.)                      12an.
8ทา9 หมึกกล้วย (nn)
1กก.
Bm9 หอยนางรม (กระปุก)`),
      // ข้อความดิบจริงที่ตัวอ่านในแอปอ่านได้จากรูปออเดอร์ 1 ธ.ค. 2026 (หมึก→"หนึก", เชอรี่→"เขอรี่" ที่ตัว ช หาย) — เดิมหลุดเงียบทั้งหมึกและเชอรี่
      d: pr(`ธั๊” สาขา 1 ประชาอุทิศ

8ทา9 กั้งแชซ่ (กก.)                      1 กก.
8ทา9 กั้งดอง (กก.)                       1 กก.
8ทา9 กุ้งตัดหัว (กก.)                    2 กก.
8ทา9 ปูจิด (กก.)                         1 กก.
8ทา9 หนึกกล้วย (กก.)                     1 กก.
8ทา9 หอยนางรม (กระปุก)                  15 กระปุก`),
      e: pr(`ซ๊” สาขา 4 คลอง3ธัญบุรี

8ทา9 กุ้งตัดหัว (กก.)                    10 กก.
8ทา9 ปูจิด (กก.)                         1 กก.
8ทา9 หอยเขอรี่ (กก.)                     1 กก.`),
      f: pr(`ซ๊” สาขา21 ประชาอุทิศ-คู่สร้าง

8ทา9 ปูจิด (กก.)                         1 กก.
8ทา9 หอยเขอรี่ (กก.)                     1 กก.
8ทา9 หอยนางรม (กระปุก)                   5 กระปุก`),
      // คำเพี้ยนอื่นที่เป็นไปได้ของ ปูจืด/หมึก/เชอรี่ ต้องไม่หลุด
      g: pr(`สาขา 3 ทดสอบ
8ทา9 ปจืด (กก.)                          2 กก.
8ทา9 หมีกกล้วย (กก.)                     3 กก.
8ทา9 หอยเชอรึ่ (กก.)                     4 กก.`),
      // ชื่อที่ไม่รู้จักจริงๆ ต้องโผล่ใน "ต้องกรอกเอง" ห้ามหายเงียบ
      h: pr(`สาขา 3 ทดสอบ
8ทา9 ฟฟฟฟฟ (กก.)                         2 กก.
8ทา9 กุ้งแช่ (กก.)                       1 กก.`),
      // หอยอื่น/นางรมที่เพี้ยนจนไม่เข้ากฎ ห้ามไปเติมช่องเชอรี่ (ราคา/หน่วยต่างกัน) — ต้องขึ้น "ต้องกรอกเอง"
      i: pr(`สาขา 3 ทดสอบ
8ทา9 หอยแครง (กก.)                       3 กก.
8ทา9 หอยบางรน (nn)                       5 กก.
8ทา9 หอยบงรน (กระป)                      5 กระป`),
      // ข้อความดิบจริงจากรูปออเดอร์ชุดที่ 2 (สาขา 5/13/27) — "กังแช่" (กุ้ง→กัง) และ "หนึก" ต้องอ่านได้
      j: pr(`ซ๊” สาขา 5 ลาดพร้าว 101

8ทา9 กังแช่ (กก.)                        3 กก.
8ทา9 กั้งดอง (กก.)                       3 กก.
8ทา9 กุ้งตัดหัว (กก.)                    3 กก.
8ทา9 ปูจิด (กก.)                         1 กก.
8ทา9 หอยนางรม (กระปุก)                  25 กระปุก`),
      k: pr(`ซ๊” สาขา 13 ประชาชื่น

8ทา9 กุ้งตัดหัว (กก.)                    10 กก.
8ทา9 ปูจิด (กก.)                         1 กก.
8ทา9 หนึกกล้วย (กก.)                     1 กก.
8ทา9 หอยนางรม (กระปุก)                  20 กระปุก`),
      l: pr(`ธั๊” สาขา 27 กาญจนาภิเษก

8ทา9 กุ้งตัดหัว (กก.)                    7 กก.
8ทา9 ปูจิด (กก.)                         1 กก.
8ทา9 หอยนางรม (กระปุก)                  15 กระปุก`),
    };
  });
  check('All 7 rows + branch from a messy OCR read', r.a.code === '1' && JSON.stringify(r.a.row) === JSON.stringify({ p1: 2, p2: 2, p3: 8, p4: 1, p5: 1, p6: 1, p7: 10 }), r.a);
  check('"ธง" branch, misread นางรม still recognised by its jar unit', r.b.code === '00' && r.b.area === 'หลักสี่' && r.b.row.p3 === 1 && r.b.row.p7 === 3, r.b);
  check('Never takes the "9" of a garbled Bm9 as a quantity; qty on the next line is used', r.c.row.p3 === 12 && r.c.row.p5 === 1 && r.c.row.p7 === undefined && r.c.un === 1, r.c);
  check('Real OCR 1 Dec: หนึกกล้วย (หมึก) is read, all 6 rows', r.d.code === '1' && JSON.stringify(r.d.row) === JSON.stringify({ p1: 1, p2: 1, p3: 2, p4: 1, p5: 1, p7: 15 }), r.d);
  check('Real OCR 1 Dec: หอยเขอรี่ (เชอรี่) is read', r.e.code === '4' && JSON.stringify(r.e.row) === JSON.stringify({ p3: 10, p4: 1, p6: 1 }), r.e);
  check('Real OCR 1 Dec: ปูจิด + หอยเขอรี่ + นางรม on branch 21', r.f.code === '21' && JSON.stringify(r.f.row) === JSON.stringify({ p4: 1, p6: 1, p7: 5 }), r.f);
  check('Other misreads of ปูจืด / หมึก / เชอรี่ are still recognised', JSON.stringify(r.g.row) === JSON.stringify({ p4: 2, p5: 3, p6: 4 }), r.g);
  check('A row with an unknown product name is reported (never silently dropped) and not filled', JSON.stringify(r.h.row) === JSON.stringify({ p1: 1 }) && r.h.un === 1, r.h);
  check('Other shellfish / garbled นางรม never fill the เชอรี่ box — reported as unmatched instead', JSON.stringify(r.i.row) === '{}' && r.i.un === 3, r.i);
  check('Real OCR set 2: branch 5 (กังแช่ misread of กุ้งแช่)', r.j.code === '5' && JSON.stringify(r.j.row) === JSON.stringify({ p1: 3, p2: 3, p3: 3, p4: 1, p7: 25 }) && r.j.un === 0, r.j);
  check('Real OCR set 2: branch 13 (หนึกกล้วย)', r.k.code === '13' && JSON.stringify(r.k.row) === JSON.stringify({ p3: 10, p4: 1, p5: 1, p7: 20 }) && r.k.un === 0, r.k);
  check('Real OCR set 2: branch 27', r.l.code === '27' && JSON.stringify(r.l.row) === JSON.stringify({ p3: 7, p4: 1, p7: 15 }) && r.l.un === 0, r.l);
  await finish(browser);
})();
