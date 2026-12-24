const TYPES=['Sales','Purchase','Credit Note','Debit Note','Sales Order','Purchase Order'];
const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu,' ').trim().split(/\s+/).join(' ');
function ratio(a,b){ // indel similarity 0-100
  if(!a||!b)return 0;let p=new Array(b.length+1).fill(0);
  for(const ch of a){const c=[0];for(let j=1;j<=b.length;j++)c[j]=ch===b[j-1]?p[j-1]+1:Math.max(p[j],c[j-1]);p=c;}
  return 200*p[b.length]/(a.length+b.length);
}
const sortT=s=>s.split(' ').sort().join(' ');
function match(spoken,masters){ // index of a sure match, else -1
  const q=norm(spoken),nums=s=>(s.match(/\d+/g)||[]).join();
  const r=masters.map((m,i)=>({i,n:norm(m.name),s:Math.max(...[m.name,...(m.aliases||[])].map(x=>Math.max(ratio(q,norm(x)),ratio(sortT(q),sortT(norm(x))))))})).sort((a,b)=>b.s-a.s);
  if(!q||!r.length)return -1;const [a,b={s:0}]=r;
  return (a.s===100&&b.s<100)||(a.s>=92&&a.s-b.s>=5&&nums(q)===nums(a.n))?a.i:-1;
}
// "Name | state" or "Name | unit | gst", optional last field: alias1, alias2
function parseParties(t){return t.split('\n').map(l=>l.split('|').map(x=>x.trim())).filter(a=>a[0]).map(a=>({name:a[0],state:a[1]||'',aliases:a[2]?a[2].split(',').map(x=>x.trim()).filter(Boolean):[],gstin:a[3]||'',billwise:a[4]||''}));}
function parseItems(t){return t.split('\n').map(l=>l.split('|').map(x=>x.trim())).filter(a=>a[0]).map(a=>({name:a[0],unit:a[1]||'Nos',gst:a[2]||'',aliases:a[3]?a[3].split(',').map(x=>x.trim()).filter(Boolean):[],hsn:a[4]||''}));}
const r2=x=>Math.round(x*100+1e-6)/100;
const num=v=>String(v??'').trim()===''?NaN:Number(v);
const validDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
// GST ledger for one head. cfg.gstMode: 'common' (one ledger), 'half' (CGST 2.5% for a 5% item)
function gstLedger(cfg,out,h,gst){
  const base=cfg[(out?'out':'in')+h];
  if(cfg.gstMode!=='half')return {name:base};
  const chosen=(cfg.gstMap||{})[`${out?'out':'in'}|${h}|${gst}`];
  if(chosen)return {name:chosen};
  const pct=h==='IGST'?gst:gst/2,want=`${base} ${pct}%`;
  const key=s=>String(s).toLowerCase().replace(/[\s@]+/g,''),names=(cfg.ledgers||[]).map(l=>l[0]);
  const exact=names.find(n=>key(n)===key(want));if(exact)return {name:exact};
  const head={CGST:/cgst|central tax/i,SGST:/sgst|state tax|utgst/i,UTGST:/utgst|ut tax/i,IGST:/igst|integrated tax/i}[h];
  const own=out?/\b(output|out|sales?)\b/i:/\b(input|in|purchases?)\b/i,other=out?/\b(input|in|purchases?)\b/i:/\b(output|out|sales?)\b/i;
  let hit=names.filter(n=>head.test(n)&&!other.test(n)&&(n.match(/\d+(\.\d+)?(?=\s*%)/g)||[]).some(x=>Number(x)===pct));
  if(hit.some(n=>own.test(n)))hit=hit.filter(n=>own.test(n));
  return hit.length===1?{name:hit[0]}:{name:want,error:hit.length?`More than one ledger found (${hit.join(', ')}). Set the ${h} ledger name in Advanced Settings so that “name ${pct}%” matches one ledger`:`No ledger like "${want}" found in Tally. Create the ledger, then sync again`};
}
const UT_STATES=['chandigarh','ladakh','lakshadweep','andaman nicobar islands','dadra nagar haveli and daman diu'];
const localHead=state=>UT_STATES.includes(norm(state))?'UTGST':'SGST';
const gstOf=(it,m)=>String(m?.gst??'')!==''?num(m.gst):num(it.gst)||0;
function compute(d,cfg){
  const errors=[],taxes={},items=[],noGst=[],parties=parseParties(cfg.parties),stock=parseItems(cfg.items);
  const party=parties[num(d.party)];
  if(!TYPES.includes(d.type))errors.push('Choose a voucher type');
  if(!party)errors.push('Select a party');else if(!party.state)errors.push('Enter the party’s state in Settings');
  if(!cfg.company||!cfg.state)errors.push('Enter company and state in Settings');
  if(!validDate(d.date))errors.push('Date is invalid');
  if(d.refDate&&!validDate(d.refDate))errors.push('Bill date is invalid');
  const inter=party&&norm(party.state)!==norm(cfg.state);
  const out=['Sales','Sales Order','Credit Note'].includes(d.type);
  const addTax=(h,gst,tax)=>{if(!tax)return;const l=gstLedger(cfg,out,h,gst);if(l.error&&!errors.includes(l.error))errors.push(l.error);taxes[l.name]=(taxes[l.name]||0)+tax;};
  (d.items||[]).forEach((it,k)=>{
    const m=stock[num(it.item)],qty=num(it.qty),rate=num(it.rate),gst=gstOf(it,m),n=`Item ${k+1}: `;
    if(!m)errors.push(n+'select an item');
    if(!(qty>0&&isFinite(qty)))errors.push(n+'enter qty');
    if(!(rate>0&&isFinite(rate)))errors.push(n+'enter rate');
    if(!(gst>=0&&gst<=100))errors.push(n+'enter GST %');
    if(!m||!(qty>0)||!(rate>0)||!(gst>=0))return;
    if(String(m.gst??'')===''&&!gst)noGst.push(m.name);
    const disc=num(it.disc)||0;
    if(!(disc>=0&&disc<100))errors.push(n+'discount % is invalid');
    const amount=r2(qty*rate*(1-disc/100));items.push({name:m.name,unit:m.unit,qty,rate,gst,disc,amount});
    for(const h of inter?['IGST']:['CGST',localHead(cfg.state)]){
      addTax(h,gst,amount*gst/100/(inter?1:2));}
  });
  if(!(d.items||[]).length)errors.push('No items');
  // Exp on bill: with GST joins the taxable value, without GST is added after tax. Blank % = rate of the biggest item value.
  const byRate={};for(const i of items)byRate[i.gst]=(byRate[i.gst]||0)+i.amount;
  const mainGst=num((Object.entries(byRate).sort((x,y)=>y[1]-x[1])[0]||[0])[0])||0;
  const list=[...(d.expenses||[])];
  if(num(d.freight)>0)list.push({ledger:cfg.freightLedger,amount:d.freight,withGst:true,gst:num(d.freightGst)||0});
  const exps=[];
  for(const e of list){
    if(!e.ledger&&String(e.amount??'')==='')continue;
    const amount=r2(num(e.amount)||0),gst=!e.withGst?0:String(e.gst??'')===''?mainGst:num(e.gst);
    if(!e.ledger)errors.push('Choose the expense ledger');
    if(!(amount>0))errors.push('Expense amount is invalid'+(e.ledger?': '+e.ledger:''));
    if(!(gst>=0&&gst<=100))errors.push('Expense GST % is invalid');
    exps.push({ledger:e.ledger,amount,withGst:!!e.withGst,gst});
    if(gst>0)for(const h of inter?['IGST']:['CGST',localHead(cfg.state)])addTax(h,gst,amount*gst/100/(inter?1:2));
  }
  for(const k in taxes){taxes[k]=r2(taxes[k]);if(!taxes[k])delete taxes[k];}
  const subtotal=r2(items.reduce((s,i)=>s+i.amount,0));
  let total=r2(Object.values(taxes).reduce((s,x)=>s+x,subtotal+exps.reduce((s,e)=>s+e.amount,0))),round=0;
  if(String(cfg.roundoff||'').trim().toLowerCase()!=='no'){round=r2(Math.round(total)-total);total=Math.round(total);}
  return {errors,noGst,party,items,taxes,subtotal,exps,round,total};
}
const isMoney=t=>['Receipt','Payment','Contra','Journal'].includes(t);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function buildXml(d,c,cfg){const x=voucherXml(d,c,cfg);return d.uid?x.replace('<VOUCHER ',`<VOUCHER REMOTEID="${esc(d.uid)}" `):x}
function voucherXml(d,c,cfg){
  const t=(n,v)=>`<${n}>${esc(v)}</${n}>`,yn=b=>b?'Yes':'No',amt=(debit,a)=>(debit?-a:a).toFixed(2);
  const order=d.type.endsWith('Order'),partyDebit=['Sales','Sales Order','Debit Note'].includes(d.type),ymd=s=>s.replace(/-/g,'');
  if(isMoney(d.type)){
    const rec=d.type==='Receipt',line=(name,debit,extra='')=>`<ALLLEDGERENTRIES.LIST>${t('LEDGERNAME',name)}${t('ISDEEMEDPOSITIVE',yn(debit))}${t('AMOUNT',amt(debit,c.total))}${extra}</ALLLEDGERENTRIES.LIST>`;
    const bill=d.ref&&cfg.billwise?`<BILLALLOCATIONS.LIST>${t('NAME',d.ref)}${t('BILLTYPE','Agst Ref')}${t('AMOUNT',amt(!rec,c.total))}</BILLALLOCATIONS.LIST>`:'';
    const two=d.type==='Contra'||d.type==='Journal';
    const party=two?line(d.dr,true):line(c.party.name,!rec,t('ISPARTYLEDGER','Yes')+bill),acc=two?line(d.cr,false):line(d.mode==='Bank'?cfg.bank:cfg.cash,rec);
    return `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES>${t('SVCURRENTCOMPANY',cfg.company)}</STATICVARIABLES></REQUESTDESC><REQUESTDATA><TALLYMESSAGE><VOUCHER VCHTYPE="${d.type}" ACTION="Create" OBJVIEW="Accounting Voucher View">${t('DATE',ymd(d.date))}${t('VOUCHERTYPENAME',d.type)}${two?'':t('PARTYLEDGERNAME',c.party.name)}${t('NARRATION',d.narration)}${party+acc}</VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
  }
  const main={'Sales':cfg.sales,'Purchase':cfg.purchase,'Credit Note':cfg.salesRet,'Debit Note':cfg.purRet,'Sales Order':cfg.sales,'Purchase Order':cfg.purchase}[d.type];
  const entry=(tag,l,debit,a,extra='')=>`<${tag}>${t('LEDGERNAME',l)}${t('ISDEEMEDPOSITIVE',yn(debit))}${t('AMOUNT',amt(debit,a))}${extra}</${tag}>`;
  let bill=t('ISPARTYLEDGER','Yes');
  if(d.ref&&cfg.billwise&&!order)bill+=`<BILLALLOCATIONS.LIST>${t('NAME',d.ref)}${t('BILLTYPE',d.type.includes('Note')?'Agst Ref':'New Ref')}${t('AMOUNT',amt(partyDebit,c.total))}</BILLALLOCATIONS.LIST>`;
  let body=entry('LEDGERENTRIES.LIST',c.party.name,partyDebit,c.total,bill);
  for(const i of c.items){
    const debit=!partyDebit,q=`${i.qty} ${i.unit}`,a=t('AMOUNT',amt(debit,i.amount)),qs=t('ACTUALQTY',q)+t('BILLEDQTY',q);
    body+=`<ALLINVENTORYENTRIES.LIST>${t('STOCKITEMNAME',i.name)}${t('ISDEEMEDPOSITIVE',yn(debit))}${t('RATE',i.rate+'/'+i.unit)}${a}${qs}${i.disc?t('DISCOUNT',i.disc):''}<BATCHALLOCATIONS.LIST>${t('GODOWNNAME',cfg.godown)}${t('BATCHNAME','Primary Batch')}${order?t('ORDERNO',d.ref||'TV-'+ymd(d.date))+t('ORDERDUEDATE',ymd(d.date)):''}${a}${qs}</BATCHALLOCATIONS.LIST>${entry('ACCOUNTINGALLOCATIONS.LIST',main,debit,i.amount)}</ALLINVENTORYENTRIES.LIST>`;
  }
  const expXml=g=>(c.exps||[]).filter(e=>e.withGst===g).map(e=>entry('LEDGERENTRIES.LIST',e.ledger,!partyDebit,e.amount)).join('');
  body+=expXml(true);
  for(const l in c.taxes)body+=entry('LEDGERENTRIES.LIST',l,!partyDebit,c.taxes[l]);
  body+=expXml(false);
  if(c.round)body+=entry('LEDGERENTRIES.LIST',cfg.roundLedger,!partyDebit,c.round);
  return `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES>${t('SVCURRENTCOMPANY',cfg.company)}</STATICVARIABLES></REQUESTDESC><REQUESTDATA><TALLYMESSAGE><VOUCHER VCHTYPE="${d.type}" ACTION="Create" OBJVIEW="Invoice Voucher View">`
   +t('DATE',ymd(d.date))+t('EFFECTIVEDATE',ymd(d.date))+(d.vno?t('VOUCHERNUMBER',d.vno):'')+t('VCHENTRYMODE','Item Invoice')
   +t('STATENAME',c.party.state)+t('PLACEOFSUPPLY',c.party.state)+t('COUNTRYOFRESIDENCE','India')+(c.party.gstin?t('PARTYGSTIN',c.party.gstin):'')
   +(cfg.gstin&&cfg.gstReg?`<GSTREGISTRATION TAXTYPE="GST" TAXREGISTRATION="${esc(cfg.gstin)}">${esc(cfg.gstReg)}</GSTREGISTRATION>`+t('CMPGSTIN',cfg.gstin)+t('CMPGSTSTATE',cfg.state):'')+t('VOUCHERTYPENAME',d.type)+t('PARTYLEDGERNAME',c.party.name)+t('PERSISTEDVIEW','Invoice Voucher View')+t('ISINVOICE','Yes')+t('NARRATION',d.narration)
   +(d.ref?t('REFERENCE',d.ref):'')+(d.refDate?t('REFERENCEDATE',ymd(d.refDate)):'')+body+'</VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>';
}
function tallyStatus(status,text,sent,again){
  if(!status)return sent?'UNKNOWN':'FAILED';
  const n=g=>Number((text.match(new RegExp(`<${g}>\\s*(\\d+)`))||[])[1]||0);
  return status<300&&(n('CREATED')===1||!!again&&!n('CREATED')&&n('ALTERED')===1)&&!n('ERRORS')&&!n('EXCEPTIONS')&&!text.includes('<LINEERROR>')?'SUCCESS':'FAILED';
}
