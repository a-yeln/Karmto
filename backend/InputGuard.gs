/**
 * Karmto — กันโค้ดแปลกปลอมในรหัสบิลล็อต (ฝั่ง Apps Script)
 * วางไฟล์นี้ในโปรเจกต์ Apps Script เดียวกับ Code.gs + AuthGuard.gs
 *
 * ตรวจคำขอเขียน (set / patchOps / patchField / bulkSet) ที่แตะคีย์ rawLots, lotProductBills, lotTransportBills
 * (ไล่ทุกชั้น: push, set, nested ซ้อนกี่ชั้นก็ได้, path+value, patchField ที่ส่งค่าเป็นข้อความ)
 * รหัส id / billId (และ id ของรอบเบิกใน draws) ต้องเป็น A-Z a-z 0-9 _ - ยาวไม่เกิน 80 ตัว หรือเป็นตัวเลขเท่านั้น
 * ถ้าเจอตัวอักษรอื่น (เช่น < > " ' ช่องว่าง โค้ด) = ปฏิเสธทั้งคำขอ ไม่เขียนอะไรเลย
 * คำสั่งลบ (remove) ไม่ถูกบล็อก — ให้ลบรายการแปลกปลอมที่หลุดเข้ามาก่อนหน้านี้ออกได้
 * หน้าแอป (index.html) ตรวจด้วยกฎเดียวกันก่อนส่งอยู่แล้ว (lotBillIdBlocks_) ไฟล์นี้กันคนยิงตรงเข้าลิงก์ /exec
 *
 * วิธีติดตั้ง:
 *  1) Apps Script → ไฟล์ + → Script → ตั้งชื่อ InputGuard → วางโค้ดทั้งไฟล์นี้ → บันทึก
 *  2) ใน Code.gs ใน doPost ใส่บรรทัดนี้ต่อจากบรรทัดตรวจรหัส (karmtoAuthDenied_):
 *
 *       function doPost(e) {
 *         var denied = karmtoAuthDenied_(e); if (denied) return denied;
 *         var bad = karmtoInputDenied_(e); if (bad) return bad;
 *         ... โค้ดเดิม ...
 *       }
 *
 *  3) Deploy → Manage deployments → แก้ deployment เดิม → Version: New version → Deploy (ลิงก์ /exec ไม่เปลี่ยน)
 *
 * ไม่ได้ติดตั้ง = ระบบทำงานเหมือนเดิม (มีแค่ด่านหน้าแอป)
 */
var KARMTO_LOT_BILL_KEYS_ = { rawLots: true, lotProductBills: true, lotTransportBills: true };
var KARMTO_LOT_BILL_ID_RE_ = /^[A-Za-z0-9_-]{1,80}$/;

function karmtoSafeLotBillId_(v) {
  if (typeof v === 'number') return isFinite(v);
  return typeof v === 'string' && KARMTO_LOT_BILL_ID_RE_.test(v);
}

var KARMTO_LOT_ID_FIELDS_ = { id: true, billId: true };
var KARMTO_SKIP_KEYS_ = { matchValue: true, remove: true, matchDefault: true };

function karmtoIsArr_(v) { return Object.prototype.toString.call(v) === '[object Array]'; }

// ไล่ทุกชั้น (push/set/nested ซ้อนกี่ชั้นก็ได้/draws) คืนรหัสแรกที่ผิดรูป (ไม่มี = null)
// ข้ามแค่ matchValue/remove (ตัวค้นหา ไม่ได้เขียนลงข้อมูล) — กฎเดียวกับ lotBillIdBlocks_ ใน index.html
function karmtoBadIdScan_(o, depth) {
  if (o === null || o === undefined || typeof o !== 'object' || depth > 12) return null;
  if (karmtoIsArr_(o)) {
    for (var i = 0; i < o.length; i++) { var a = karmtoBadIdScan_(o[i], depth + 1); if (a !== null) return a; }
    return null;
  }
  for (var f in KARMTO_LOT_ID_FIELDS_) {
    var v = o[f];
    if (v !== undefined && v !== null && !karmtoSafeLotBillId_(v)) return String(v);
  }
  for (var k in o) {
    if (!Object.prototype.hasOwnProperty.call(o, k) || KARMTO_SKIP_KEYS_[k]) continue;
    var b = karmtoBadIdScan_(o[k], depth + 1);
    if (b !== null) return b;
  }
  return null;
}

function karmtoParseMaybe_(v) {
  if (typeof v !== 'string') return v;
  var t = v.replace(/^\s+/, '');
  if (t.charAt(0) !== '{' && t.charAt(0) !== '[') return v;
  try { return JSON.parse(v); } catch (err) { return v; }
}

// path (อาเรย์หรือ "a.b.c") + value: ถ้าตัวท้ายของ path คือ id/billId ตรวจค่าตรงๆ ไม่งั้นไล่ในค่า
function karmtoBadPathValue_(path, value) {
  var last = null;
  if (karmtoIsArr_(path) && path.length) last = path[path.length - 1];
  else if (typeof path === 'string') { var parts = path.split('.'); last = parts[parts.length - 1]; }
  if (typeof last === 'string' && KARMTO_LOT_ID_FIELDS_[last] && value !== null && value !== undefined && typeof value !== 'object' && !karmtoSafeLotBillId_(value)) return String(value);
  return karmtoBadIdScan_(karmtoParseMaybe_(value), 0);
}

// ตรวจคำขอที่ parse แล้ว — คืนรหัสที่ผิดรูปตัวแรก หรือ null ถ้าผ่าน (แยกออกมาให้เทสได้โดยไม่ต้องมี Apps Script)
function karmtoCheckLotBillIds_(body) {
  if (!body || typeof body !== 'object') return null;
  var one = function (action, key, b) {
    if (typeof key !== 'string' || !(KARMTO_LOT_BILL_KEYS_[key] || key.indexOf('rawLots:') === 0)) return null; // rawLots:YYYY-MM = ล็อตแยกรายเดือน
    if (action === 'set') {
      var v = karmtoParseMaybe_(b.value);
      return (v && typeof v === 'object') ? karmtoBadIdScan_(v, 0) : null;
    }
    if (action === 'patchOps') {
      var ops = karmtoIsArr_(b.ops) ? b.ops : [b.ops];
      for (var i = 0; i < ops.length; i++) {
        var op = ops[i];
        if (!op || typeof op !== 'object') continue;
        var r = op.path ? karmtoBadPathValue_(op.path, op.value) : null;
        if (r === null) r = karmtoBadIdScan_(op, 0);
        if (r !== null) return r;
      }
      return null;
    }
    if (action === 'patchField') return karmtoBadPathValue_(b.path, b.value);
    return null;
  };
  if (body.action === 'bulkSet') {
    var items = karmtoIsArr_(body.items) ? body.items : [];
    for (var k = 0; k < items.length; k++) {
      var it = items[k];
      if (!it) continue;
      var r2 = one('set', it.key, it);
      if (r2 !== null) return r2;
    }
    return null;
  }
  return one(body.action, body.key, body);
}

function karmtoInputDenied_(e) {
  if (!e || !e.postData || !e.postData.contents) return null;
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return null; }
  var bad = karmtoCheckLotBillIds_(body);
  if (bad === null) return null;
  return ContentService.createTextOutput(JSON.stringify({ error: 'bad_lot_bill_id' }))
    .setMimeType(ContentService.MimeType.JSON);
}
