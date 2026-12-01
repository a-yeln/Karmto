  // ===== พรีวิวสำหรับเม้นแก้หน้าตา: ข้อมูลตัวอย่างปลอมทั้งหมด ไม่เชื่อมระบบจริง =====
  try{ localStorage.setItem('karmto.apiKey','demo'); }catch(e){}
  window.fetch = function(){ return Promise.reject(new Error('preview: ปิดเครือข่ายแล้ว')); };
  const iso = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const addDays = (d,n)=>{ const x=new Date(d); x.setDate(x.getDate()+n); return x; };
  let seed = 20261130; const rnd = ()=>{ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  const ri = (a,b)=>a+Math.floor(rnd()*(b-a+1));
  const PR = {p1:275,p2:275,p3:270,p4:200,p5:200,p6:170,p7:27};
  const SELLER = {p1:'มนต์',p2:'มนต์',p3:'ม๊ะก๊าด',p4:'มนต์',p5:'มนต์',p6:'พี่พัฒน์/ตลาด',p7:'มนต์'};
  const CODES = ['00','01','02','03','04','05','06','08','09','10','11','12','13','14','16','17','18','19','20','21','23','25','13S'];
  const store = new Map();
  // วันนี้ = เวลาไทย (ตรงกับ todayISO() ในแอป) กันข้อมูลตัวอย่างของ "วันนี้" หายตอนเปิดช่วงเที่ยงคืน-ตี 7 หรือเครื่องอยู่ต่างเขตเวลา
  const todayIso = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const today = new Date(todayIso + 'T12:00:00');
  let uidn = 0; const id = p => 'demo_'+p+(++uidn);
  for(let back=0; back<=75; back++){
    const d = addDays(today,-back), k = iso(d);
    const day = {orders:{},leftoverOut:{},leftoverSince:{},billingPaid:{},billExtra:{},billNote:{},billNoteShowOnBill:{},billClaimNotes:{},noStock:{all:{},branch:{}},shortQty:{},expenses:[],personalIncome:[],personalExpense:[],purchases:[],purchaseGroupPayment:{},messageOverrides:{},feeNote:'',dashNote:''};
    const totals = {};
    CODES.forEach(c=>{
      if(rnd()<0.28) return;
      const row = {}; const n = ri(3,6); const pool = ['p1','p2','p3','p4','p5','p6','p7'].sort(()=>rnd()-0.5).slice(0,n);
      pool.forEach(p=>{ const q = p==='p7' ? ri(5,30) : ri(1,6); row[p]=q; totals[p]=(totals[p]||0)+q; });
      day.orders[c]=row;
      const amt = Object.keys(row).reduce((s,p)=>s+row[p]*PR[p],0);
      const payChance = back>=4 ? 0.985 : back>=1 ? 0.55 : 0.2;
      if(rnd()<payChance){ day.billingPaid[c] = {paid:true, paidDate: iso(addDays(d,1)), transferAmount: amt, billedAmount: amt}; }
    });
    Object.keys(totals).forEach(p=>{
      const q = totals[p]; const price = Math.round(PR[p]*0.74);
      day.purchases.push({id:id('pu'), productId:p, seller:SELLER[p], qty:q, price, extra:0, sellableQty:q, note:'', paid: back>=2});
    });
    day.expenses.push({id:id('e'), category:'น้ำแข็ง', seller:'', note:'', amount:150, paid:true});
    day.expenses.push({id:id('e'), category:'ค่าส่ง/ลาล่า', seller:'', note:'ตัวอย่าง', amount:ri(250,450), paid: back>=1});
    if(back%3===0){ day.personalIncome.push({id:id('pi'), person:'AY', category:'รายได้เสริม', note:'ตัวอย่าง', amount:ri(500,2500)}); }
    day.personalExpense.push({id:id('pe'), person:'AY', category:'ค่าอาหาร', note:'ตัวอย่าง', amount:ri(80,400)});
    if(back%4===0) day.personalExpense.push({id:id('pe'), person:'AY', category:'ค่าเดินทาง', note:'ตัวอย่าง', amount:ri(200,600)});
    if(back>=1){ ['p1','p3','p4','p6','p7'].forEach(pp=>{ if(rnd()<0.6) day.leftoverOut[pp] = pp==='p7' ? ri(0,6) : Math.round(rnd()*30)/10; }); if(!Object.keys(day.leftoverOut).length) day.leftoverOut.p1 = 0; }
    store.set('day:'+k, JSON.stringify(day));
    if(back<=5){
      const logs = [{id:id('act'), ts:d.getTime()-3600e3*ri(1,9), text:'บันทึกออเดอร์ (ตัวอย่าง)', dev:'เครื่องตัวอย่าง'},{id:id('act'), ts:d.getTime()-3600e3*ri(1,9), text:'บันทึกต้นทุนซื้อ (ตัวอย่าง)', dev:'เครื่องตัวอย่าง'}];
      store.set('actlog:'+k, JSON.stringify(logs));
    }
  }
  const plus = n => iso(addDays(today,n));
  store.set('debts', JSON.stringify([
    {id:'d_demo1', creditor:'ตัวอย่าง: สินเชื่อ A', type:'เงินกู้', owner:'ก้ามโต', interestRate:12, dueDate:plus(6), principalStart:180000, payments:[{date:plus(-20), amount:15000},{date:plus(-50), amount:15000}]},
    {id:'d_demo2', creditor:'ตัวอย่าง: บัตรเครดิต B', type:'บัตรเครดิต', owner:'AY', interestRate:16, dueDate:plus(14), principalStart:65000, payments:[{date:plus(-10), amount:5000}]},
    {id:'d_demo3', creditor:'ตัวอย่าง: เงินกู้ C', type:'เงินกู้', owner:'WJ', interestRate:8, dueDate:plus(25), principalStart:40000, payments:[]}
  ]));

  const nf = k => { const e = new Error('Key not found: '+k); return e; };
  const clone = v => JSON.parse(JSON.stringify(v));
  const setPath = (o,path,val)=>{ let c=o; for(let i=0;i<path.length-1;i++){ if(c[path[i]]==null||typeof c[path[i]]!=='object') c[path[i]]={}; c=c[path[i]]; } c[path[path.length-1]]=val; };
  const getPath = (o,path)=>{ let c=o; for(const p of (Array.isArray(path)?path:[path])){ if(c==null) return undefined; c=c[p]; } return c; };
  const read = k => store.has(k) ? JSON.parse(store.get(k)) : null;
  window.storage = {
    async get(k){ if(!store.has(k)) throw nf(k); return {key:k, value:store.get(k), shared:false}; },
    async set(k,v){ store.set(k, typeof v==='string'?v:JSON.stringify(v)); return {key:k, value:store.get(k), shared:false}; },
    async delete(k){ const had=store.delete(k); return {key:k, deleted:had, shared:false}; },
    async list(prefix){ return {keys:[...store.keys()].filter(x=>x.startsWith(prefix||'')).sort(), prefix, shared:false}; },
    async patchField(k,path,value){ const o = read(k) || {}; setPath(o, path, clone(value)); store.set(k, JSON.stringify(o)); return {key:k, value:store.get(k), shared:false}; },
    async patchOps(k,ops,rootIsArray){
      let o = read(k); if(o==null) o = rootIsArray?[]:{};
      try{
        (ops||[]).forEach(op=>{
          let arr = rootIsArray ? o : (op.arrayPath ? getPath(o, op.arrayPath) : null);
          if(op.path!==undefined && 'value' in op){ setPath(o, op.path, clone(op.value)); return; }
          if(!Array.isArray(arr)) return;
          if(op.push!==undefined) arr.push(clone(op.push));
          else if(op.remove){ const r=op.remove; for(let i=arr.length-1;i>=0;i--) if(arr[i] && arr[i][r.matchField]===r.matchValue) arr.splice(i,1); }
          else if(op.set && op.matchField){ arr.forEach(x=>{ if(x && x[op.matchField]===op.matchValue) Object.assign(x, clone(op.set)); }); }
        });
      }catch(e){ console.warn('mock patchOps', e); }
      store.set(k, JSON.stringify(o)); return {key:k, value:store.get(k), shared:false};
    }
  };
  window.bulkSetStorageImpl = async items => { (items||[]).forEach(it=>store.set(it.key, typeof it.value==='string'?it.value:JSON.stringify(it.value))); return {ok:true}; };
  window.bulkGetStorageImpl = async keys => { const out={}; (keys||[]).forEach(k=>{ if(store.has(k)) out[k]=store.get(k); }); return out; };
