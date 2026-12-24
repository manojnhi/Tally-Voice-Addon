const $=id=>document.getElementById(id);
// one mic drawing for the whole app: red normally, green while it is listening (--mc)
const MIC_ART='<rect x="8.5" y="2" width="7" height="13" rx="3.5" style="fill:var(--mc,#e53935)"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8.5 22h7" fill="none" style="stroke:var(--mc,#e53935)" stroke-width="2" stroke-linecap="round"/>';
const FIELDS=[['address','Company address',''],['gstin','Company GSTIN',''],['gstReg','GST registration name in Tally (e.g. Uttar Pradesh Registration)',''],['tally','Tally URL','http://192.168.1.10:9000'],['company','Company name (exact)',''],['state','Company state','Uttar Pradesh'],
['gemini','Gemini API key (or use Ollama below)',''],['model','Gemini model','gemini-3.5-flash-lite'],['ollama','Ollama URL (if no key)','http://192.168.1.10:11434'],['omodel','Ollama model','qwen2.5:7b'],
['lang','Voice language','hi-IN'],['parties','Parties: Name | State | alias | GSTIN',''],['items','Stock: Name | Unit | GST% | alias | HSN',''],
['sales','Sales ledger',''],['purchase','Purchase ledger',''],['salesRet','Sales Return ledger',''],['purRet','Purchase Return ledger',''],
['outCGST','Output CGST',''],['outSGST','Output SGST',''],['outIGST','Output IGST',''],['inCGST','Input CGST',''],['inSGST','Input SGST',''],['inIGST','Input IGST',''],['outUTGST','Output UTGST',''],['inUTGST','Input UTGST',''],
['gstMode','GST ledger type','common'],['godown','Godown',''],['roundoff','Round off total? (blank = yes, no = off)',''],['roundLedger','Round off ledger',''],['freightLedger','Freight ledger',''],['cash','Cash ledger',''],['bank','Bank ledger',''],['billwise','Party bill-wise enabled? (yes / blank)','yes']];
const load=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(e){return f}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
let cfg=Object.fromEntries(FIELDS.map(f=>[f[0],f[2]]));Object.assign(cfg,load('cfg',{}));
let transcript='',busy=false,seq=0;const waiting={};
const http=(url,headers,body)=>new Promise(res=>{waiting[++seq]=res;Android.post(seq,url,JSON.stringify(headers),body)});
window.onHttp=(id,status,text,sent)=>{waiting[id]({status,text,sent});delete waiting[id]};
window.onSpeech=t=>{$('cmd').value=t};
window.onSpeechError=()=>say('Google speech service not found on this phone. Please type.');
const say=m=>{$('msg').textContent=tr(m);if(m)window.scrollTo?.(0,0)};
function log(e){const l=load('log',[]);l.unshift({time:new Date().toISOString(),...e});store('log',l.slice(0,100))}
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};

let S,step=1;
const fresh=()=>({type:'',items:[],exp:[],party:'',number:'',vchid:0,unknown:false});
function opts(sel,list){sel.innerHTML='';[['','-- select --'],...list.map((m,i)=>[String(i),m.name])].forEach(([v,n])=>sel.add(new Option(n,v)))}
const draft=()=>({type:S.type,party:$('party').value,date:$('date').value,ref:S.type==='Sales'?'':$('ref').value.trim(),refDate:S.type==='Sales'?'':$('refDate').value,narration:transcript||'MobiPrimo app',items:S.items,vno:$('vno').value.trim(),freight:$('freight').value,freightGst:$('fgst').value,expenses:S.exp||[]});
const calc=()=>compute(draft(),cfg);
function show(n){
  step=n;say('');$('money').hidden=$('jv').hidden=$('tools').hidden=true;$('set').hidden=true;$('hist').hidden=true;tab('navhome');$('steps').hidden=false;
  for(let i=1;i<=5;i++)$('s'+i).hidden=i!==n;
  [...$('steps').children].forEach((e,i)=>e.className=i<n?'on':'');
  $('title').textContent=S.type?S.type:'MobiPrimo';document.body.dataset.type=S.type;translate();
}
function reset(){
  window.qFrom=false;S=fresh();transcript='';['cmd','vno','ref','refDate','qty','rate','gst','disc','freight','fgst'].forEach(i=>$(i).value='');
  opts($('party'),parseParties(cfg.parties));opts($('item'),parseItems(cfg.items));$('date').value=today();list();show(1);
}
function choose(t){S.type=t;$('bill').hidden=t==='Sales';show(2)}
function list(){
  const stock=parseItems(cfg.items);$('list').innerHTML=S.items.length?'':'<p>No items yet.</p>';
  S.items.forEach((it,k)=>{
    const m=stock[num(it.item)],ok=m&&num(it.qty)>0&&num(it.rate)>0&&num(it.gst)>=0,d=document.createElement('div');d.className='row';
    d.innerHTML=`<span>${esc(m?m.name:it.heard||'?')}<br><small>${ok?`${esc(it.qty)} × ${esc(it.rate)} + GST ${esc(it.gst)}%`:'⚠ Incomplete: tap Edit'}</small></span><button class="sec">Edit</button><button class="sec">✕</button>`;
    const [e,x]=d.querySelectorAll('button');
    x.onclick=()=>{S.items.splice(k,1);list()};
    e.onclick=()=>{S.items.splice(k,1);for(const f of ['item','qty','rate','gst','disc'])$(f).value=it[f]??'';list()};
    $('list').append(d);
  });
  translate();const c=S.type?compute({...draft(),type:S.type},cfg):null;$('total').textContent=c&&S.items.length?T('Total')+': ₹'+c.total.toFixed(2):'';
}
function add(){
  const it={item:$('item').value,qty:$('qty').value,rate:$('rate').value,gst:$('gst').value,disc:$('disc').value};
  if(it.item===''||!(num(it.qty)>0)||!(num(it.rate)>0)||!(num(it.gst)>=0&&num(it.gst)<=100))return say('Enter a valid item, qty, rate and GST %');
  S.items.push(it);['item','qty','rate','gst','disc'].forEach(f=>$(f).value='');say('');list();
}
function words(n){
  const a='Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' '),b=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  if(n<20)return a[n];if(n<100)return b[n/10|0]+(n%10?' '+a[n%10]:'');
  for(const [v,w] of [[1e7,'Crore'],[1e5,'Lakh'],[1e3,'Thousand'],[100,'Hundred']])if(n>=v)return words(Math.floor(n/v))+' '+w+(n%v?' '+words(n%v):'');
}
function invoice(c,d=draft(),no=S.number){
  if(isMoney(d.type))return `<div class="inv"><h3>${d.type.toUpperCase()} VOUCHER</h3><b>${esc(cfg.company)}</b><hr>No.: <b>${esc(no||'From Tally')}</b><br>Date: ${esc(d.date.split('-').reverse().join('-'))}<br>${d.cr?'Dr: <b>'+esc(d.dr)+'</b><br>Cr: <b>'+esc(d.cr)+'</b>':'Party: <b>'+esc(c.party.name)+'</b><br>Mode: '+esc(d.mode)}${d.ref?'<br>Ref: '+esc(d.ref):''}<br>${esc(d.narration)}<h3>₹${c.total.toFixed(2)}</h3></div>`;
  const stock=parseItems(cfg.items),m=x=>x.toFixed(2),paise=Math.round(c.total*100)%100;
  const title={Sales:'TAX INVOICE',Purchase:'PURCHASE VOUCHER','Credit Note':'CREDIT NOTE','Debit Note':'DEBIT NOTE','Sales Order':'SALES ORDER','Purchase Order':'PURCHASE ORDER'}[d.type];
  return `<div class="inv"><h3>${T(title)}</h3><b>${esc(cfg.company)}</b><br>${esc(cfg.address)}<br>GSTIN: ${esc(cfg.gstin||'-')}<hr>
${T('No.')}: <b>${esc(no||T('Assigned by Tally'))}</b> &nbsp; ${T('Date')}: ${esc(d.date.split('-').reverse().join('-'))}${d.ref?'<br>'+T('Ref')+': '+esc(d.ref):''}<br>${T('Party')}: <b>${esc(c.party.name)}</b>, ${esc(c.party.state)}<br>GSTIN: ${esc(c.party.gstin||'-')}
<table><tr><th>${T('Item')} / HSN</th><th>${T('Qty')}</th><th>${T('Rate')}</th><th>GST</th><th>${T('Amount')}</th></tr>${c.items.map(i=>`<tr><td>${esc(i.name)}<br><small>${esc(stock.find(s=>s.name===i.name)?.hsn||'')}</small></td><td>${i.qty} ${esc(i.unit)}</td><td>${m(i.rate)}${i.disc?'<br><small>-'+i.disc+'%</small>':''}</td><td>${i.gst}%</td><td>${m(i.amount)}</td></tr>`).join('')}
<tr><td colspan="4">${T('Subtotal')}</td><td>${m(c.subtotal)}</td></tr>${(c.exps||(c.freight?[{ledger:'Freight',amount:c.freight,withGst:true}]:[])).filter(e=>e.withGst).map(e=>`<tr><td colspan="4">${esc(e.ledger)}</td><td>${m(e.amount)}</td></tr>`).join('')}${Object.entries(c.taxes).map(([k,v])=>`<tr><td colspan="4">${esc(k)}</td><td>${m(v)}</td></tr>`).join('')}${(c.exps||[]).filter(e=>!e.withGst).map(e=>`<tr><td colspan="4">${esc(e.ledger)}</td><td>${m(e.amount)}</td></tr>`).join('')}${c.round?`<tr><td colspan="4">Round Off</td><td>${m(c.round)}</td></tr>`:''}<tr><th colspan="4">${T('TOTAL')} ₹</th><th>${m(c.total)}</th></tr></table>
Rupees ${words(Math.floor(Math.round(c.total*100)/100))}${paise?' and '+words(paise)+' Paise':''} Only<br><br><div style="text-align:right">For ${esc(cfg.company)}<br><br>${T('Authorised Signatory')}</div></div>`;
}
function generate(){
  if($('item').value!=='')return say('First add the item in the form using "Add item"');
  const c=calc();if(c.errors.length)return say(c.errors.join('\n'));
  $('draftinv').innerHTML=invoice(c);$('post').disabled=false;show(4);
}
const ask=t=>new Promise(r=>{$('ask').textContent=tr(t);$('modal').hidden=false;const end=v=>{$('modal').hidden=true;r(v)};$('yes').onclick=()=>end(true);$('no').onclick=()=>end(false)});
async function fetchNumber(vchid,date){
  if(!vchid)return'';
  const x=`<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>TVNo</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY><SVFROMDATE TYPE="Date">${date.replace(/-/g,'')}</SVFROMDATE><SVTODATE TYPE="Date">${date.replace(/-/g,'')}</SVTODATE></STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="TVNo"><TYPE>Voucher</TYPE><FETCH>VOUCHERNUMBER</FETCH><FILTER>TVById</FILTER></COLLECTION><SYSTEM TYPE="Formulae" NAME="TVById">$MasterId = ${vchid}</SYSTEM></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`;
  const r=await http(cfg.tally,{'Content-Type':'text/xml'},x);return(r.text.match(/<VOUCHERNUMBER[^>]*>([^<]+)</)||[])[1]||'';
}
async function getNumber(){
  const{d,c}=S.view;
  if(!S.number){S.number=await fetchNumber(S.vchid,d.date);if(S.number)dbPut(S.dbid,'posted',{...S.view,no:S.number,vchid:S.vchid})}
  $('final').innerHTML=invoice(c,d,S.number);$('renum').hidden=!!S.number||!S.vchid;
  say(S.number?'':'Voucher posted, but its number was not received. Check Tally.');
}
async function send(){
  if(busy)return;const d=draft(),c=calc();if(c.errors.length)return say(c.errors.join('\n'));
  busy=true;$('post').disabled=true;
  const key=[cfg.company,d.type,c.party.name,d.ref,d.date,c.total].join('|');
  const warn=S.unknown?'⚠ Check the Day Book first!\n':load('sent',[]).includes(key)?'⚠ A similar voucher has already been sent!\n':'';
  if(!await ask(`${warn}${bizWarn(c,d.type)}${c.noGst?.length?'⚠ No GST on: '+c.noGst.join(', ')+'\n':''}${d.type}: ${c.party.name}\nTotal ₹${c.total.toFixed(2)}\n\nPost to Tally?`)){busy=false;$('post').disabled=false;return log({status:'CANCELLED'})}
  say('Sending to Tally...');
  const v={company:cfg.company,d,c};S.dbid=dbPut(S.dbid,'unknown',v);
  const xml=buildXml(d,c,{...cfg,billwise:(c.party.billwise||cfg.billwise).toLowerCase()==='yes'});
  const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},xml),st=tallyStatus(res.status,res.text,res.sent,true);
  log({status:st,transcript,xml,response:res.text});
  if(st!=='FAILED')store('sent',[key,...load('sent',[])].slice(0,500));
  if(st==='FAILED'&&!S.unknown){if(S.saved)dbPut(S.dbid,'pending',v);else{Android.dbDelete(S.dbid);S.dbid=0}}
  if(st==='SUCCESS'){S.vchid=Number((res.text.match(/<LASTVCHID>\s*(\d+)/)||[])[1]||0);S.view=v;dbPut(S.dbid,'posted',{...v,vchid:S.vchid});show(5);await getNumber();busy=false;qNext(`✅ Bill ban gaya: ${c.party.name}, ₹${c.total.toFixed(2)}${S.number?', No. '+S.number:''}`,{d,c,no:S.number,vchid:S.vchid,dbid:S.dbid});return}
  else{S.unknown=S.unknown||st==='UNKNOWN';$('post').disabled=false;say(S.unknown?'⚠ No response. Check the Tally Day Book BEFORE sending again.':'❌ Not posted: '+res.text.slice(0,300))}
  busy=false;
}
async function understand(img){
  img=typeof img==='string'?img:'';
  if(img&&!cfg.gemini.trim())return say('Bill photo needs a Gemini API key in Settings');
  const text=img?photoType+' photo':$('cmd').value.trim();if(!text)return say('Speak or type a command first');
  $('go').disabled=true;say('Understanding...');
  const prompt=`Convert this Hindi/Hinglish accounting command to JSON only. Today is ${today()}.
{"voucher_type":"Sales|Purchase|Debit Note|Credit Note|Receipt|Payment|Contra|Journal|Unclear","party_name":"","amount":null,"mode":"Cash|Bank","debit_ledger":"","credit_ledger":"","date":"YYYY-MM-DD","ref_number":"","ref_date":"","items":[{"name":"","qty":null,"rate":null,"gst_percent":null}]}
becho=Sales, kharido=Purchase, customer return=Credit Note, supplier ko wapas=Debit Note, paisa mila=Receipt, paisa diya=Payment. Never guess: not spoken means null or "". rate is per unit. Names in Roman letters.
${img?`Read the attached bill, receipt or voucher. voucher_type is ${photoType}. party_name is the other party (supplier or customer), not our company "${cfg.company}". ref_number is its bill or reference number, amount is the total, rate is per unit without GST.`:'Command: '+text}`;
  try{
    const g=cfg.gemini.trim();
    const res=g?await http(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`,{'Content-Type':'application/json','x-goog-api-key':g},JSON.stringify({contents:[{parts:img?[{text:prompt},{inline_data:{mime_type:'image/jpeg',data:img}}]:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}}))
      :await http(cfg.ollama.replace(/\/$/,'')+'/api/generate',{'Content-Type':'application/json'},JSON.stringify({model:cfg.omodel,prompt,stream:false,format:'json'}));
    if(res.status!==200)throw new Error('AI error '+res.status+': '+res.text.slice(0,200));
    const o=JSON.parse(res.text),p=JSON.parse(g?o.candidates[0].content.parts[0].text:o.response);
    if(img)p.voucher_type=photoType;
    if(p.voucher_type==='Contra'||p.voucher_type==='Journal'){
      journal();$('jtype').value=p.voucher_type;$('jdr').value=p.debit_ledger||'';$('jcr').value=p.credit_ledger||'';$('jamt').value=p.amount??'';$('jdate').value=p.date||today();$('jnote').value=text;
      say('Check both ledger names and the amount before saving');$('go').disabled=false;return;
    }
    if(isMoney(p.voucher_type)){
      money();const i=match(p.party_name,parseParties(cfg.parties));
      $('mtype').value=p.voucher_type;$('mparty').value=i<0?'':String(i);$('mamt').value=p.amount??'';$('mmode').value=p.mode==='Bank'?'Bank':'Cash';$('mdate').value=p.date||today();$('mnote').value=text;
      say('Please check party and amount before posting');$('go').disabled=false;return;
    }
    if(!TYPES.includes(p.voucher_type))throw new Error('Voucher type is unclear. Choose it with a button above.');
    reset();transcript=text;const stock=parseItems(cfg.items),pi=match(p.party_name,parseParties(cfg.parties));
    $('date').value=p.date||today();$('ref').value=p.ref_number||'';$('refDate').value=p.ref_date||'';$('party').value=pi<0?'':String(pi);
    S.type=p.voucher_type;
    S.items=(Array.isArray(p.items)?p.items:[]).map(i=>{const k=match(i.name,stock);return{heard:i.name,item:k<0?'':String(k),qty:i.qty??'',rate:i.rate??'',gst:i.gst_percent??stock[k]?.gst??''}});
    list();choose(S.type);say('Suna party: '+(p.party_name||'-')+'. Please check.');log({status:'PARSED',transcript:text,parsed:p});
  }catch(e){say(e.message);log({status:'ERROR',transcript:text,error:e.message})}
  $('go').disabled=false;
}
function settings(){translate();tab('gear');$('money').hidden=$('jv').hidden=$('tools').hidden=true;$('hist').hidden=true;$('set').hidden=false;$('steps').hidden=true;say('');for(let i=1;i<=5;i++)$('s'+i).hidden=true}
window.goBack=()=>{
  if(!$('picker').hidden){$('picker').hidden=true;return}
  if($('drawer').classList.contains('open'))return drawer(false);
  if(!$('modal').hidden)return $('no').onclick();
  if(busy)return;
  if(!$('set').hidden||!$('hist').hidden||!$('money').hidden||!$('tools').hidden||!$('jv').hidden)return show(step);
  if(step===5)return reset();
  if(step>1)return show(step-1);
  Android.exit();
};
const AUTO=['parties','items','billwise'],BASIC=['tally','company'],SHOWN=FIELDS.filter(f=>!AUTO.includes(f[0]));
const GST_MODES=[['common','Common'],['half','Rate-wise']];
const fieldHtml=f=>f[0]==='gstMode'?`<label>${f[1]}<select id="s_gstMode">${GST_MODES.map(m=>`<option value="${m[0]}">${m[1]}</option>`).join('')}</select></label>`:`<label>${f[1]}<input id="s_${f[0]}" ${f[0]==='gemini'?'type="password"':''}></label>`;
$('fields').innerHTML=BASIC.map(k=>fieldHtml(SHOWN.find(f=>f[0]===k))).join('')+'<details><summary>Advanced Settings</summary><p></p>'+SHOWN.filter(f=>!BASIC.includes(f[0])).map(fieldHtml).join('')+'</details>';
SHOWN.forEach(f=>$('s_'+f[0]).value=cfg[f[0]]);
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{if(S.type!==b.dataset.t)transcript='';choose(b.dataset.t);list()});
document.querySelectorAll('.back').forEach(b=>b.onclick=()=>goBack());
$('n2').onclick=()=>{const p=parseParties(cfg.parties)[num($('party').value)];if(!p||!p.state)return say('Select a party (its state must be set)');if(!validDate($('date').value))return say('Enter the date');list();show(3)};
$('item').onchange=()=>{const m=parseItems(cfg.items)[num($('item').value)];$('gst').value=m?m.gst:''};
$('add').onclick=add;$('gen').onclick=generate;$('post').onclick=send;$('new').onclick=reset;$('renum').onclick=getNumber;
$('print').onclick=()=>Android.print((S.type+' '+S.number).trim());
$('mic').onclick=()=>voice(cfg.lang);$('go').onclick=understand;
$('gear').onclick=()=>{if(!busy)settings()};$('close').onclick=()=>show(step);
const saveSettings=()=>{SHOWN.forEach(f=>cfg[f[0]]=$('s_'+f[0]).value.trim());store('cfg',cfg);reset();settings()};
$('showlog').onclick=()=>$('log').value=JSON.stringify(load('log',[]),null,1);
const clean=x=>x.replace(/&#(x0?[0-8bcef]|[0-8]|1[124-9]|2\d|3[01]);/gi,'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/<(\/?)UDF:/g,'<$1UDF_').replace(/\sUDF:/g,' UDF_');
const all=(el,tag)=>[...el.getElementsByTagName(tag)];
const val=(el,...tags)=>tags.flatMap(t=>all(el,t)).map(e=>e.textContent.trim()).filter(Boolean).pop()||'';
async function tallyList(type,fetch,group){
  const x=`<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>TVList</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY></STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="TVList"><TYPE>${type}</TYPE>${group?`<CHILDOF>${group}</CHILDOF><BELONGSTO>Yes</BELONGSTO>`:''}<FETCH>${fetch}</FETCH></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`;
  const r=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},x);
  if(r.status!==200)throw new Error('Could not connect to Tally: '+r.text.slice(0,200));
  const d=new DOMParser().parseFromString(clean(r.text),'text/xml');
  if(d.getElementsByTagName('parsererror').length)throw new Error('Could not read Tally data');
  const bad=val(d,'LINEERROR');if(bad)throw new Error('Tally: '+bad);
  return all(d,type==='Ledger'?'LEDGER':'STOCKITEM').filter(e=>e.getAttribute('NAME'));
}
const field=s=>String(s).replace(/[|\r\n]+/g,' ').trim();
const partyText=a=>a.map(p=>[p.name,p.state,p.aliases.join(', '),p.gstin,p.billwise].join(' | ')).join('\n');
// an alias such as P101 or KB-1 given in Tally becomes the code of that party or item
function tallyCodes(list){
  const out={};
  for(const e of list){
    const name=e.getAttribute('NAME'),code=all(e,'NAME.LIST').flatMap(l=>all(l,'NAME')).map(n=>n.textContent.trim()).filter(a=>a!==name)
      .map(a=>a.replace(/[\s-]/g,'').toUpperCase()).find(a=>/^[A-Z]{1,4}\d{1,6}$/.test(a));
    if(code)out[name]=code;
  }
  return out;
}
let syncing=false;
async function sync(quiet){
  if(syncing||busy)return;syncing=true;if(!quiet)say('Loading data from Tally...');
  try{
    const f='NAME,LEDSTATENAME,PARTYGSTIN,ISBILLWISEON,LEDMAILINGDETAILS.*,LEDGSTREGDETAILS.*,LANGUAGENAME.*';
    const led=[...await tallyList('Ledger',f,'Sundry Debtors'),...await tallyList('Ledger',f,'Sundry Creditors')];
    const stk=await tallyList('StockItem','NAME,PARENT,BASEUNITS,GSTDETAILS.*,HSNDETAILS.*,LANGUAGENAME.*');
    const groups={};try{for(const g of await query('StockGroup','NAME,PARENT,GSTDETAILS.*'))groups[g.getAttribute('NAME')]=g}catch(e){}
    if(!led.length&&!stk.length)throw new Error('No party or item found in Tally. Check the company name.');
    if(quiet&&(S.type||!$('set').hidden||!$('hist').hidden))return;
    const oldP=parseParties(cfg.parties),oldI=parseItems(cfg.items);let skipped=0;
    const usable=e=>{const ok=!/[|\r\n]/.test(e.getAttribute('NAME'));if(!ok)skipped++;return ok};
    const parties=led.filter(usable).map(e=>{const name=e.getAttribute('NAME'),o=oldP.find(p=>p.name===name);
      return{name,state:field(val(e,'LEDSTATENAME','STATE'))||o?.state||'',aliases:o?.aliases||[],gstin:field(val(e,'PARTYGSTIN','GSTIN')),billwise:val(e,'ISBILLWISEON')}});
    const items=stk.filter(usable).map(e=>{const name=e.getAttribute('NAME'),o=oldI.find(i=>i.name===name);
      let gst=gstRate(e);for(let g=groups[val(e,'PARENT')],n=0;g&&gst===''&&n<20;g=groups[val(g,'PARENT')],n++)gst=gstRate(g);
      return[name,field(val(e,'BASEUNITS'))||'Nos',gst!==''?gst:o?.gst||'',(o?.aliases||[]).join(', '),field(val(e,'HSNCODE'))||o?.hsn||''].join(' | ')});
    cfg.ledgers=(await query('Ledger','NAME,PARENT')).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'PARENT')]);
    await autoSetup();
    cfg.tcodes={party:tallyCodes(led),item:tallyCodes(stk)};
    cfg.parties=partyText(parties);cfg.items=items.join('\n');store('cfg',cfg);
    const open=!$('set').hidden;reset();if(open)settings();
    say(`✅ ${parties.length} parties and ${items.length} items loaded`+(skipped?` (${skipped} names skipped because of "|")`:''));
  }catch(e){if(!quiet)say(e.message)}
  finally{syncing=false}
}
function filter(box,sel){$(box).oninput=()=>{const q=$(box).value.toLowerCase();[...$(sel).options].forEach(o=>o.hidden=!!o.value&&!o.text.toLowerCase().includes(q));
  const hit=[...$(sel).options].filter(o=>o.value&&!o.hidden);if(q&&hit.length===1){$(sel).value=hit[0].value;$(sel).onchange?.()}}}
filter('fparty','party');filter('fitem','item');
$('party').onchange=()=>{const p=parseParties(cfg.parties)[num($('party').value)];$('stbox').hidden=!p||!!p.state;$('pstate').value=''};
const next=$('n2').onclick;
$('n2').onclick=()=>{const a=parseParties(cfg.parties),p=a[num($('party').value)],v=field($('pstate').value);
  if(p&&!p.state&&v){p.state=v;cfg.parties=partyText(a);store('cfg',cfg)}
  if(p&&!p.state){$('stbox').hidden=false;return say('Enter this party’s state')}next()};
const oldChoose=choose;choose=t=>{oldChoose(t);$('party').onchange()};
$('sync').onclick=()=>{saveSettings();sync()};
function tab(id){['navhome','navhist','gear'].forEach(i=>$(i).className=i===id?'on':'')}
$('navhist').onclick=()=>{if(!busy)history_()};
$('navhome').onclick=()=>{if(busy)return;if(step===5&&!$('s5').hidden)return reset();const away=!$('money').hidden||!$('set').hidden||!$('hist').hidden;show(away?step:1)};
[...$('steps').children].forEach((e,i)=>e.onclick=()=>{if(!busy&&step<5&&i+1<step)show(i+1)});
function drawer(open){$('drawer').classList.toggle('open',open);$('shade').hidden=!open}
$('burger').onclick=()=>{if(!busy)drawer(true)};$('shade').onclick=()=>drawer(false);
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{const go=b.dataset.go;drawer(false);if(busy)return;
  if(!TYPES.includes(go))return $(go).onclick();
  if(step===5)reset();if(S.type!==go)transcript='';choose(go);list()});
const rows=()=>JSON.parse(Android.dbAll()).map(r=>({...JSON.parse(r.data),id:r.id,status:r.status}));
const uidFor=(id,d)=>d.uid||(d.uid=(+id&&rows().find(r=>String(r.id)===String(id))?.d.uid)||'mp-'+Date.now().toString(36)+Math.random().toString(36).slice(2,10));
const dbPut=(id,status,v)=>(uidFor(id,v.d),Android.dbSave(String(id||0),status,JSON.stringify({company:v.company,d:v.d,c:v.c,no:v.no||'',vchid:v.vchid||0,error:v.error||''})));
const vkey=v=>[v.company,v.d.type,v.c.party.name,v.d.ref,v.d.date,v.c.total].join('|');
async function postRow(r){
  if(r.company!==cfg.company){say(T('This voucher belongs to another company: ')+r.company);return{st:'FAILED'}}
  dbPut(r.id,'unknown',r); // stays "unknown" if the app closes before Tally replies
  const xml=buildXml(r.d,r.c,{...cfg,billwise:(r.c.party.billwise||cfg.billwise).toLowerCase()==='yes'});
  const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},xml),st=tallyStatus(res.status,res.text,res.sent,true);
  log({status:st,xml,response:res.text});
  if(st!=='FAILED')store('sent',[vkey(r),...load('sent',[])].slice(0,500));
  if(st==='SUCCESS'){const vchid=Number((res.text.match(/<LASTVCHID>\s*(\d+)/)||[])[1]||0),no=await fetchNumber(vchid,r.d.date);dbPut(r.id,'posted',{...r,vchid,no,error:''})}
  else dbPut(r.id,st==='FAILED'?'pending':'unknown',{...r,error:res.text.slice(0,200)});
  return{st,res};
}
async function postMany(list){
  if(busy||!list.length)return;busy=true;
  const risky=list.some(r=>r.status==='unknown')?'⚠ Check the Day Book first!\n':list.some(r=>load('sent',[]).includes(vkey(r)))?'⚠ A similar voucher has already been sent!\n':'';
  if(await ask(`${risky}${list.length}${T(' voucher(s): post now?')}\n₹${list.reduce((s,r)=>s+r.c.total,0).toFixed(2)}`)){
    let done=0,problem='';
    for(const r of list){
      say('Sending to Tally...');const{st,res}=await postRow(r);
      if(st==='SUCCESS'){done++;continue}
      problem=res?T('❌ Not posted: ')+res.text.slice(0,200):$('msg').textContent;
      if(st==='UNKNOWN'||res?.status===0)break; // no connection: stop the batch
    }
    history_();say(`${done}/${list.length}${T(' voucher post hue')}${problem?'\n'+problem:''}`);
  }
  busy=false;
}
function history_(){
  say('');$('money').hidden=$('jv').hidden=$('tools').hidden=true;$('set').hidden=true;$('steps').hidden=true;for(let i=1;i<=5;i++)$('s'+i).hidden=true;$('hist').hidden=false;tab('navhist');
  const all=rows(),pending=all.filter(r=>r.status==='pending'),q=$('hq').value.toLowerCase(),f=$('hf').value,picked=new Set();
  const shown=all.filter(r=>(!f||r.status===f)&&[r.c.party.name,r.d.type,r.d.date.split('-').reverse().join('-'),r.no].join(' ').toLowerCase().split('\n').some(t=>has(t,q)));
  $('postsel').disabled=true;$('postsel').onclick=()=>postMany(pending.filter(r=>picked.has(r.id)).reverse());
  $('postall').disabled=!pending.length;$('postall').onclick=()=>postMany([...pending].reverse());
  $('hlist').innerHTML=all.length?'':'<p>No vouchers yet.</p>';
  for(const r of shown){
    const el=document.createElement('div');el.className='card';
    el.innerHTML=`<b><span>${esc(r.d.type)}</span> ${esc(r.no)}</b> · <small>${{pending:'Pending',posted:'Posted',unknown:'Check Day Book',cancelled:'Cancelled'}[r.status]}</small><br>${esc(r.c.party.name)}, ${esc(r.d.date.split('-').reverse().join('-'))}<br><b>₹${r.c.total.toFixed(2)}</b><div class="two"></div>`;
    const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.className='sec';b.onclick=()=>{if(!busy)fn()};el.querySelector('.two').append(b)};
    if(r.status==='posted'&&r.vchid)button('Cancel in Tally',()=>cancelRow(r));
    if(r.status==='pending'||r.status==='unknown')button('Post',()=>postMany([r]));
    if(r.status==='pending'){button('Edit',()=>editRow(r));const x=document.createElement('label');x.innerHTML='<input type="checkbox" style="width:auto"> Select';
      x.firstChild.onchange=e=>{e.target.checked?picked.add(r.id):picked.delete(r.id);$('postsel').disabled=!picked.size};el.prepend(x)}
    if(r.status==='unknown')button('Mark posted',()=>{dbPut(r.id,'posted',r);history_()});
    if(r.status==='posted')button('Print',()=>{reset();Object.assign(S,{type:r.d.type,view:r,number:r.no,vchid:r.vchid,dbid:r.id});show(5);$('final').innerHTML=invoice(r.c,r.d,r.no);$('renum').hidden=!!r.no||!r.vchid;translate()});
    button('Delete',async()=>{if(await ask('Remove from this app only (not from Tally)?')){Android.dbDelete(r.id);history_()}});
    $('hlist').append(el);
  }
  translate();
}
function keep(){
  if(busy)return;const c=calc();if(c.errors.length)return say(c.errors.join('\n'));
  dbPut(S.dbid,S.unknown?'unknown':'pending',{company:cfg.company,d:draft(),c});
  const f=window.qFrom;reset();history_();say('Voucher saved');
  window.qFrom=f;qNext(`💾 Bill save ho gaya, Tally mein bhejna baaki hai: ${c.party.name}, ₹${c.total.toFixed(2)}`);
}
$('keep').onclick=keep;
$('hq').oninput=$('hf').onchange=()=>history_();
let mid=0;
function money(r){
  if(busy)return;const list=parseParties(cfg.parties);window.qFrom=false;
  say('');['set','hist','steps'].forEach(i=>$(i).hidden=true);for(let i=1;i<=5;i++)$('s'+i).hidden=true;$('tools').hidden=$('jv').hidden=true;$('money').hidden=false;tab('navhome');
  opts($('mparty'),list);mid=r?r.id:0;const d=r?r.d:{type:'Receipt',mode:'Cash',date:today()};
  $('mtype').value=d.type;$('mmode').value=d.mode;$('mdate').value=d.date;$('mamt').value=r?r.c.total:'';$('mref').value=d.ref||'';$('mnote').value=d.narration||'';
  if(r)$('mparty').value=String(list.findIndex(p=>p.name===r.c.party.name));
}
async function saveMoney(post){
  if(busy)return;const party=parseParties(cfg.parties)[num($('mparty').value)],amt=r2(num($('mamt').value));
  if(!cfg.company)return say('Enter the company name in Settings');
  if(!party||!(amt>0&&isFinite(amt))||!validDate($('mdate').value))return say('Select a party and enter a valid date and amount');
  const d={type:$('mtype').value,mode:$('mmode').value,date:$('mdate').value,ref:$('mref').value.trim(),narration:$('mnote').value.trim()};
  const id=+dbPut(mid,'pending',{company:cfg.company,d,c:{party,items:[],taxes:{},subtotal:amt,total:amt}});
  const f=window.qFrom;history_();say('Voucher saved');if(post)await postMany(rows().filter(r=>+r.id===id));
  const done=post&&rows().find(r=>+r.id===id)?.status==='posted';
  if(post&&!done)return; // not posted: stay on History so the reason stays visible
  window.qFrom=f;qNext(`${done?'✅ Voucher ban gaya':'💾 Voucher save ho gaya'}: ${party.name}, ₹${amt.toFixed(2)}`);
}
$('navmoney').onclick=()=>money();$('msave').onclick=()=>saveMoney(false);$('mpost').onclick=()=>saveMoney(true);
function editRow(r){
  if(r.d.cr)return journal(r);if(isMoney(r.d.type))return money(r);
  reset();const ps=parseParties(cfg.parties),st=parseItems(cfg.items),find=(a,n)=>{const i=a.findIndex(x=>x.name===n);return i<0?'':String(i)};
  S.dbid=r.id;S.saved=true;S.type=r.d.type;S.items=r.c.items.map(i=>({heard:i.name,item:find(st,i.name),qty:i.qty,rate:i.rate,gst:i.gst,disc:i.disc||''}));
  $('vno').value=r.d.vno||'';$('freight').value=$('fgst').value='';S.exp=(r.d.expenses||[]).map(e=>({...e}));if(num(r.d.freight)>0)S.exp.push({ledger:cfg.freightLedger,amount:r.d.freight,withGst:true,gst:r.d.freightGst||0});
  transcript=r.d.narration;$('party').value=find(ps,r.c.party.name);$('date').value=r.d.date;$('ref').value=r.d.ref||'';$('refDate').value=r.d.refDate||'';
  choose(S.type);list();
}
$('backup').onclick=()=>seal(JSON.stringify({cfg:{...cfg,gemini:''},rows:JSON.parse(Android.dbAll())})).then(t=>Android.saveFile('mobiprimo-backup-'+today()+'.json',t));
$('restore').onclick=()=>Android.openFile();
window.onSaved=ok=>say(ok?'Backup saved':'Backup failed');
window.onRestore=text=>{try{
  const b=JSON.parse(text),have=new Set(JSON.parse(Android.dbAll()).map(r=>r.data));let n=0;
  const good=b.rows.filter(r=>{const v=JSON.parse(r.data);return v.d&&v.c&&v.c.party&&['pending','posted','unknown','cancelled'].includes(r.status)});
  for(const r of good.reverse())if(!have.has(r.data)){Android.dbSave('0',r.status,r.data);n++}
  if(!cfg.company&&b.cfg){Object.assign(cfg,b.cfg);store('cfg',cfg);SHOWN.forEach(f=>$('s_'+f[0]).value=cfg[f[0]]??'');reset()}
  history_();say(n+' voucher(s) restored');
}catch(e){say('This is not a valid backup file')}};
reset();if(!cfg.company)settings();else sync(true);translate();

$('share').onclick=()=>Android.sharePdf((S.type+' '+S.number).trim().replace(/[\\/]/g,'-'),'<style>body{margin:8px;font:13px sans-serif}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ccc;padding:4px;text-align:right}td:first-child,th:first-child{text-align:left}h3{text-align:center}</style>'+$('final').innerHTML);
let code='';
$('scan').onclick=()=>Android.scan();
window.onScan=c=>{
  const st=parseItems(cfg.items),name=(cfg.barcodes||{})[c],i=st.findIndex(x=>x.name===name||x.name===c||x.aliases.includes(c));
  if(i<0){code=c;return say('New barcode. Select its item once to link it.')}
  $('item').value=String(i);$('item').onchange();say('');
};
$('item').addEventListener('change',()=>{const m=parseItems(cfg.items)[num($('item').value)];if(code&&m){cfg.barcodes={...cfg.barcodes,[code]:m.name};code='';store('cfg',cfg);say('Barcode linked')}});
// make = id of a "create" button: show only that card. Without it: show only Reports.
const fyStart=d=>(Number(d.slice(5,7))<4?d.slice(0,4)-1:Number(d.slice(0,4)))+'-04-01';
// The report period as [from, to] in YYYYMMDD. An empty box means today / start of that financial year.
function period(){
  const to=$('rto').value||today(),from=$('rfrom').value||fyStart(to);
  if(!validDate(from)||!validDate(to))throw new Error('Date is invalid. Type it as DD-MM-YYYY');
  if(from>to)throw new Error('From date is after To date');
  return[from,to].map(d=>d.replace(/-/g,''));
}
let toolsView; // 'all' = every create form, a button id = that form, empty = Reports
function tools(make){
  if(busy)return;toolsView=make;const card=make&&make!=='all'&&$(make).closest('.card');[...$('tools').children].forEach((c,i)=>c.hidden=make==='all'?i===0:card?c!==card:i>0);say('');['set','hist','steps','money','jv'].forEach(i=>$(i).hidden=true);for(let i=1;i<=5;i++)$('s'+i).hidden=true;$('tools').hidden=false;tab('navhome');
  opts($('rparty'),parseParties(cfg.parties));$('rout').innerHTML='';
  if(!make){if(!$('rto').value)$('rto').value=today();if(!$('rfrom').value)$('rfrom').value=fyStart($('rto').value)}
}
$('navtools').onclick=()=>tools();
$('navcreate').onclick=()=>tools('all');
document.querySelectorAll('[data-make]').forEach(b=>b.onclick=()=>{drawer(false);if(busy)return;tools(b.dataset.make)});
async function createMaster(xml){
  const r=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},`<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA><TALLYMESSAGE>${xml}</TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`);
  if(tallyStatus(r.status,r.text,r.sent)!=='SUCCESS')throw new Error('Not created in Tally. '+r.text.slice(0,300));
}
async function run(fn){if(busy)return;busy=true;say('Please wait...');$('rout').innerHTML='';try{await fn()}catch(e){say(e.message)}busy=false}
const tag=(n,v)=>`<${n}>${esc(v)}</${n}>`,exists=(list,n)=>list.some(x=>norm(x.name)===norm(n));
$('addparty').onclick=()=>run(async()=>{
  const name=field($('pname').value),group=$('pgroup').value,state=field($('pst').value)||cfg.state,gstin=field($('pgst').value).toUpperCase(),list=parseParties(cfg.parties);
  if(!name||exists(list,name))throw new Error('Enter a new party name');
  await createMaster(`<LEDGER NAME="${esc(name)}" ACTION="Create">${tag('NAME',name)}${tag('PARENT',group)}${tag('ISBILLWISEON','Yes')}${tag('COUNTRYNAME','India')}${tag('LEDSTATENAME',state)}${gstin?tag('PARTYGSTIN',gstin):''}</LEDGER>`);
  list.push({name,state,aliases:[],gstin,billwise:'Yes'});cfg.parties=partyText(list);store('cfg',cfg);reset();tools(toolsView);say('Party created');
});
$('additem').onclick=()=>run(async()=>{
  const name=field($('iname').value),unit=field($('iunit').value)||'Nos',gst=field($('igst').value);
  if(!name||exists(parseItems(cfg.items),name))throw new Error('Enter a new item name');
  await createMaster(`<STOCKITEM NAME="${esc(name)}" ACTION="Create">${tag('NAME',name)}${tag('BASEUNITS',unit)}</STOCKITEM>`);
  cfg.items+=(cfg.items?'\n':'')+[name,unit,gst,'',''].join(' | ');store('cfg',cfg);reset();tools(toolsView);say('Item created. Set its GST details in Tally.');
});
async function query(type,fetch,extra='',from='',to='',formula=''){
  const dv=(n,v)=>v?`<${n} TYPE="Date">${v}</${n}>`:'';
  const r=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},`<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>TVRep</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY>${dv('SVFROMDATE',from)}${dv('SVTODATE',to)}</STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="TVRep"><TYPE>${type}</TYPE>${extra}<FETCH>${fetch}</FETCH>${formula?'<FILTER>TVF</FILTER>':''}</COLLECTION>${formula?`<SYSTEM TYPE="Formulae" NAME="TVF">${esc(formula)}</SYSTEM>`:''}</TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`);
  if(r.status!==200)throw new Error('Could not connect to Tally');
  const d=new DOMParser().parseFromString(clean(r.text),'text/xml'),bad=val(d,'LINEERROR');
  if(d.getElementsByTagName('parsererror').length||bad)throw new Error('Could not read Tally data '+bad);
  return all(d,type==='StockItem'?'STOCKITEM':type.toUpperCase());
}
const table=rs=>{say('');$('rout').innerHTML=rs.length?'<table style="width:100%">'+rs.map(r=>'<tr>'+r.map(x=>`<td>${esc(x)}</td>`).join('')+'</tr>').join('')+'</table>':'<p>No data found.</p>'};
const drcr=v=>{const n=parseFloat(v);return n?Math.abs(n).toFixed(2)+(n<0?' Dr':' Cr'):''};
$('rdue').onclick=()=>run(async()=>{
  const out=[],[from,to]=period();
  for(const g of ['Sundry Debtors','Sundry Creditors'])for(const e of await query('Ledger','NAME,CLOSINGBALANCE',`<CHILDOF>${g}</CHILDOF><BELONGSTO>Yes</BELONGSTO>`,from,to)){const b=drcr(val(e,'CLOSINGBALANCE'));if(b)out.push([e.getAttribute('NAME'),b])}
  table(out);
  for(const [name,bal] of out.filter(x=>x[1].endsWith(' Dr'))){
    const b=document.createElement('button');b.className='sec';b.textContent='Send reminder: '+name;
    b.onclick=()=>Android.shareText(`Dear ${name}, an amount of Rs. ${bal.replace(' Dr','')} is outstanding. Kindly arrange payment. - ${cfg.company}`);$('rout').append(b);
  }
});
$('rstock').onclick=()=>run(async()=>table((await query('StockItem','NAME,CLOSINGBALANCE','',...period())).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'CLOSINGBALANCE')||'0'])));
const inPeriod=(e,from,to)=>val(e,'DATE')>=from&&val(e,'DATE')<=to;
const vouchers=async(from,to,formula='')=>(await query('Voucher','DATE,VOUCHERTYPENAME,VOUCHERNUMBER,AMOUNT,ISCANCELLED','',from,to,formula)).filter(e=>val(e,'ISCANCELLED')!=='Yes'&&inPeriod(e,from,to));
$('rtoday').onclick=()=>run(async()=>{
  const sum={};for(const e of await vouchers(...period())){const t=val(e,'VOUCHERTYPENAME');sum[t]=(sum[t]||0)+Math.abs(parseFloat(val(e,'AMOUNT'))||0)}
  table(Object.entries(sum).map(([k,v])=>[k,'₹'+v.toFixed(2)]));
});
$('rledger').onclick=()=>run(async()=>{
  const p=parseParties(cfg.parties)[num($('rparty').value)];if(!p||p.name.includes('"'))throw new Error('Select a party');
  table((await vouchers(...period(),`$PartyLedgerName = "${p.name}"`)).map(e=>[val(e,'DATE').replace(/(\d{4})(\d\d)(\d\d)/,'$3-$2-$1'),val(e,'VOUCHERTYPENAME')+' '+val(e,'VOUCHERNUMBER'),drcr(val(e,'AMOUNT'))]));
});

async function statement(report){
  const [from,to]=period();
  const r=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},`<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>${report}</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY><SVFROMDATE TYPE="Date">${from}</SVFROMDATE><SVTODATE TYPE="Date">${to}</SVTODATE></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`);
  if(r.status!==200)throw new Error('Could not connect to Tally');
  const rs=[];
  for(const e of new DOMParser().parseFromString(clean(r.text),'text/xml').getElementsByTagName('*')){
    const v=e.textContent.trim();if(e.children.length||!v)continue;
    if(e.tagName==='DSPDISPNAME')rs.push([v]);else if(rs.length)rs[rs.length-1].push(drcr(v)||v);
  }
  table(rs);
}
for(const [id,name] of [['rtb','Trial Balance'],['rbs','Balance Sheet'],['rpl','Profit and Loss']])$(id).onclick=()=>run(()=>statement(name));
$('addgroup').onclick=()=>run(async()=>{
  const name=field($('gname').value),parent=field($('gparent').value);if(!name||!parent)throw new Error('Enter group name and parent group');
  await createMaster(`<GROUP NAME="${esc(name)}" ACTION="Create">${tag('NAME',name)}${tag('PARENT',parent)}</GROUP>`);say('Group created');
});
$('addunit').onclick=()=>run(async()=>{
  const name=field($('uname').value);if(!name)throw new Error('Enter the unit symbol');
  await createMaster(`<UNIT NAME="${esc(name)}" ACTION="Create">${tag('NAME',name)}${tag('ISSIMPLEUNIT','Yes')}</UNIT>`);say('Unit created');
});
$('addledger').onclick=()=>run(async()=>{
  const name=field($('lname').value),parent=field($('lparent').value),head=$('lhead').value;if(!name||!parent)throw new Error('Enter ledger name and group');
  await createMaster(`<LEDGER NAME="${esc(name)}" ACTION="Create">${tag('NAME',name)}${tag('PARENT',parent)}${head?(head==='TDS'?tag('TAXTYPE','TDS'):tag('TAXTYPE','GST')+tag('GSTDUTYHEAD',head)):''}</LEDGER>`);say('Ledger created');
});

let jid=0;
function journal(r){
  if(busy)return;money();$('money').hidden=true;$('jv').hidden=false;jid=r?r.id:0;
  const d=r?r.d:{type:'Contra',date:today()};
  $('jtype').value=d.type;$('jdr').value=d.dr||'';$('jcr').value=d.cr||'';$('jdate').value=d.date;$('jamt').value=r?r.c.total:'';$('jnote').value=d.narration||'';
}
$('navjv').onclick=()=>journal();
$('jsave').onclick=()=>{
  if(busy)return;const dr=field($('jdr').value),cr=field($('jcr').value),amt=r2(num($('jamt').value));
  if(!cfg.company||!dr||!cr||dr===cr||!(amt>0&&isFinite(amt))||!validDate($('jdate').value))return say('Enter company, two different ledgers, a valid date and amount');
  const d={type:$('jtype').value,dr,cr,date:$('jdate').value,ref:'',mode:'',narration:$('jnote').value.trim()};
  dbPut(jid,'pending',{company:cfg.company,d,c:{party:{name:dr},items:[],taxes:{},subtotal:amt,total:amt}});const f=window.qFrom;history_();say('Voucher saved. Post it from this list.');
  window.qFrom=f;qNext(`💾 Voucher save ho gaya, History se post karein: ₹${amt.toFixed(2)}`);
};
let photoType='Purchase';
window.onPhoto=b=>b?understand(b):say('Could not read the photo');
$('companies').onclick=()=>run(async()=>{
  cfg.tally=$('s_tally').value.trim();
  const names=(await query('Company','NAME')).map(e=>e.getAttribute('NAME')||val(e,'NAME')).filter(Boolean);
  if(!names.length)throw new Error('No open company found in Tally');
  say('Select a company');$('clist').innerHTML='';
  for(const n of names){const b=document.createElement('button');b.className='sec';b.textContent=n;
    b.onclick=()=>{if(busy)return;$('s_company').value=n;$('clist').innerHTML='';saveSettings();sync()};$('clist').append(b)}
});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return;const rs=JSON.parse(Android.dbAll());
  if(rs.length)seal(JSON.stringify({cfg:{...cfg,gemini:''},rows:rs})).then(t=>Android.autoBackup('mobiprimo-auto-'+today()+'.json',t));
});

async function cancelRow(r){
  if(busy)return;if(r.company!==cfg.company)return say('This voucher belongs to another company');
  busy=true;
  if(await ask(`Cancel this ${r.d.type} of ₹${r.c.total.toFixed(2)} in Tally?`)){
    const d=r.d.date.replace(/-/g,'');
    const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},`<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA><TALLYMESSAGE><VOUCHER DATE="${d}" TAGNAME="MASTERID" TAGVALUE="${r.vchid}" VCHTYPE="${r.d.type}" ACTION="Cancel"><NARRATION>Cancelled from MobiPrimo</NARRATION></VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`);
    log({status:'CANCEL',response:res.text});
    const ok=res.status===200&&/<(CANCELLED|ALTERED)>\s*[1-9]/.test(res.text)&&!res.text.includes('<LINEERROR>');
    if(ok){dbPut(r.id,'cancelled',r);history_()}
    say(ok?'Voucher cancelled':'Could not confirm the cancellation. Check Tally Day Book.');
  }
  busy=false;
}
$('rday').onclick=()=>run(async()=>{
  const [from,to]=period();
  const list=await query('Voucher','DATE,VOUCHERTYPENAME,VOUCHERNUMBER,PARTYLEDGERNAME,AMOUNT,ISCANCELLED','',from,to);
  table(list.filter(e=>inPeriod(e,from,to)&&val(e,'ISCANCELLED')!=='Yes').sort((x,y)=>val(x,'DATE').localeCompare(val(y,'DATE'))).map(e=>[val(e,'DATE').replace(/(\d{4})(\d\d)(\d\d)/,'$3-$2-$1'),val(e,'VOUCHERTYPENAME')+' '+val(e,'VOUCHERNUMBER'),val(e,'PARTYLEDGERNAME'),drcr(val(e,'AMOUNT'))]));
});
// Bank accounts: balances for the period, then every entry that touched one of them.
$('rbank').onclick=()=>run(async()=>{
  const [from,to]=period(),banks=[];
  for(const g of ['Bank Accounts','Bank OD A/c'])for(const e of await query('Ledger','NAME,OPENINGBALANCE,CLOSINGBALANCE',`<CHILDOF>${g}</CHILDOF><BELONGSTO>Yes</BELONGSTO>`,from,to))banks.push([e.getAttribute('NAME'),drcr(val(e,'OPENINGBALANCE'))||'0.00',drcr(val(e,'CLOSINGBALANCE'))||'0.00']);
  if(!banks.length)return table([]);
  const names=new Set(banks.map(b=>b[0])),entries=[];
  for(const v of await query('Voucher','DATE,VOUCHERTYPENAME,VOUCHERNUMBER,ISCANCELLED,ALLLEDGERENTRIES.LIST','',from,to)){
    // read only the entry's own tags: bank allocations inside it repeat DATE and AMOUNT
    const own=(e,t)=>[...e.children].find(c=>c.tagName===t)?.textContent.trim()||'',day=own(v,'DATE');
    if(day<from||day>to||own(v,'ISCANCELLED')==='Yes')continue;
    let lines=v.getElementsByTagName('ALLLEDGERENTRIES.LIST');if(!lines.length)lines=v.getElementsByTagName('LEDGERENTRIES.LIST');
    for(const l of lines){const name=own(l,'LEDGERNAME'),n=parseFloat(own(l,'AMOUNT'));
      if(names.has(name)&&n)entries.push([day,own(v,'VOUCHERTYPENAME')+' '+own(v,'VOUCHERNUMBER'),name,(n<0?'In ':'Out ')+Math.abs(n).toFixed(2)])}
  }
  entries.sort((x,y)=>x[0].localeCompare(y[0])).forEach(r=>r[0]=r[0].replace(/(\d{4})(\d\d)(\d\d)/,'$3-$2-$1'));
  table([['Bank','Opening','Closing'],...banks]);
  const t=document.createElement('table');t.style.cssText='width:100%;margin-top:12px';
  for(const r of entries.length?[['Date','Voucher','Bank','Amount'],...entries]:[['No bank entries in these dates.']]){const tr=t.insertRow();for(const x of r)tr.insertCell().textContent=x}
  $('rout').append(t);
});
$('rgst').onclick=()=>run(async()=>table((await query('Ledger','NAME,CLOSINGBALANCE','<CHILDOF>Duties &amp; Taxes</CHILDOF><BELONGSTO>Yes</BELONGSTO>',...period())).map(e=>[e.getAttribute('NAME'),drcr(val(e,'CLOSINGBALANCE'))||'0.00'])));
$('freight').oninput=$('fgst').oninput=()=>list();

const LEDGER_KEYS={sales:'Sales Accounts',purchase:'Purchase Accounts',salesRet:'Sales Accounts',purRet:'Purchase Accounts',cash:'Cash-in-Hand',bank:'Bank Accounts',
  outCGST:'Duties & Taxes',outSGST:'Duties & Taxes',outIGST:'Duties & Taxes',inCGST:'Duties & Taxes',inSGST:'Duties & Taxes',inIGST:'Duties & Taxes',outUTGST:'Duties & Taxes',inUTGST:'Duties & Taxes',freightLedger:'',roundLedger:''};
// If a configured name is not in Tally, use the group's ledger only when there is exactly one.
function pickDefaults(){
  for(const [k,group] of Object.entries(LEDGER_KEYS)){
    if(!group||group==='Duties & Taxes'||(cfg.ledgers||[]).some(l=>l[0]===cfg[k]))continue;
    const hit=cfg.ledgers.filter(l=>l[1]===group);
    if(hit.length===1&&k!=='salesRet'&&k!=='purRet'){cfg[k]=hit[0][0];$('s_'+k).value=cfg[k]}
  }
}
function pick(input,done){
  const list=cfg.ledgers||[];if(!list.length)return;
  $('plist').innerHTML='';$('psearch').value='';$('picker').hidden=false;
  const draw=()=>{const q=$('psearch').value.toLowerCase();$('plist').innerHTML='';
    for(const [name,group] of list.filter(l=>has(l.join(' '),q))){
      const b=document.createElement('button');b.className='sec';b.textContent=name+' ('+group+')';
      b.onclick=()=>{input.value=name;$('picker').hidden=true;done&&done()};$('plist').append(b)}};
  $('psearch').oninput=draw;draw();
}
$('pclose').onclick=()=>$('picker').hidden=true;
for(const id of [...Object.keys(LEDGER_KEYS).map(k=>'s_'+k),'jdr','jcr']){
  const input=$(id),b=document.createElement('button');b.type='button';b.className='sec';b.textContent='Choose from Tally';
  b.onclick=e=>{e.preventDefault();if(!(cfg.ledgers||[]).length)return say('Connect to Tally first to load ledgers');pick(input)};
  (input.closest('label')||input).after(b);
}

async function tallyState(){
  if(document.hidden||busy)return;
  const r=await http(cfg.tally,{'Content-Type':'text/xml'},'<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>TVPing</ID></HEADER><BODY><DESC><TDL><TDLMESSAGE><COLLECTION NAME="TVPing"><TYPE>Company</TYPE><FETCH>NAME</FETCH></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>');
  const ok=r.status===200;$('tstat').textContent='● Tally: '+(ok?'Connected':'Not connected');$('tstat').style.color=ok?'var(--ok)':'var(--bad)';
}
tallyState();setInterval(tallyState,30000);
// Voice input for every voucher field
let micTarget=null;
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function spokenDate(s){
  s=s.toLowerCase();if(/\b(today|aaj)\b/.test(s))return today();
  let m=s.match(/(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?([a-z]{3})[a-z]*\s*,?\s*(\d{4})/),d,mo,y;
  if(m){d=+m[1];mo=MONTHS.indexOf(m[2])+1;y=m[3]}
  else{m=s.match(/(\d{1,2})\D+(\d{1,2})\D+(\d{4})/);if(!m)return'';[,d,mo,y]=m}
  const v=`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;return validDate(v)?v:'';
}
function spokenNumber(s){
  const m=s.toLowerCase().replace(/,/g,'').match(/^\D*?(\d+(?:\.\d+)?)\s*(hundred|sau|thousand|hazaar|hazar|lakh|lac)?\D*$/);
  if(!m)return'';return String(r2(m[1]*({hundred:100,sau:100,thousand:1000,hazaar:1000,hazar:1000,lakh:1e5,lac:1e5}[m[2]]||1)));
}
const bestName=(said,names)=>{const i=match(said,names.map(name=>({name})));if(i>=0)return names[i];
  const hit=names.filter(n=>has(n,said));return hit.length===1?hit[0]:''};
function fill(el,said){
  let v=said.trim();
  if(el.tagName==='SELECT'){const o=[...el.options].filter(o=>o.value!==''),name=bestName(v,o.map(x=>x.text));v=name?o.find(x=>x.text===name).value:''}
  else if(el.type==='date')v=spokenDate(v);
  else if(el.type==='number')v=spokenNumber(v);
  else if(el.id==='jdr'||el.id==='jcr')v=bestName(v,(cfg.ledgers||[]).map(l=>l[0]));
  if(!v)return say('Not matched: "'+said+'". Please speak again or select by hand.');
  el.value=v;say('');el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));
}
window.onSpeech=t=>{const el=micTarget;micTarget=null;if(el)fill(el,t);else $('cmd').value=t};
$('mic').onclick=()=>{micTarget=null;voice(cfg.lang)};
function has(text,q){const t=norm(text);return norm(q).split(' ').every(w=>t.includes(w))}
function narrow(box,sel){
  const el=$(sel);if(!el._all||!el._all.includes(el.options[0]))el._all=[...el.options];
  const q=$(box).value,list=el._all.filter(o=>!o.value||has(o.text,q)),old=el.value;
  el.replaceChildren(...list);el.value=list.some(o=>o.value===old)?old:'';
  if(q&&list.length===2){el.value=list[1].value}
  if(el.value!==old)el.onchange?.();
}
const search=$('fparty').cloneNode();search.id='fmparty';search.placeholder='Party name or code';$('mparty').closest('label').before(search);
const SEARCH={};
for(const [sel,box] of Object.entries(SEARCH))$(box).oninput=()=>narrow(box,sel);
function addMic(id){
  const el=$(id),wrap=document.createElement('span'),b=document.createElement('button');
  wrap.style.cssText='display:block;position:relative';el.before(wrap);wrap.append(el,b);
  b.type='button';b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" style="vertical-align:middle;pointer-events:none"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';b.setAttribute('aria-label','Speak');
  const right=el.tagName==='SELECT'?28:el.type==='date'?40:2;
  b.style.cssText=`position:absolute;right:${right}px;top:5px;bottom:12px;width:40px;min-height:0;margin:0;padding:0;background:none;color:var(--ink)`;
  el.style.paddingRight=(right+42)+'px';
  b.onclick=e=>{e.preventDefault();micTarget=el;voice(id==='mnote'||id==='jnote'?cfg.lang:'en-IN')};
}
['qty','rate','mamt','mnote','jdr','jcr','jamt','jnote'].forEach(addMic);
const directFill=fill;
fill=function(el,said){
  const box=SEARCH[el.id];if(!box)return directFill(el,said);
  $(box).value=said.trim();narrow(box,el.id);
  const n=el.options.length-1;say(n===1?'':n?n+' matches. Choose from the list.':'No match for "'+said+'"');
};

// Create the missing GST ledgers in Tally for the selected mode. Tap twice to confirm.
const GST_RATES=[0.25,1.5,3,5,18,40];
let gstArmed=0;
$('mkgst').onclick=()=>{
  if(busy)return;
  if(Date.now()-gstArmed>8000){gstArmed=Date.now();return say('If the company and type are correct, tap again. New ledgers will be created in Tally.')}
  gstArmed=0;saveSettings();
  run(async()=>{
    if(!cfg.company)throw new Error('Choose a company first');
    const fetchLedgers=async()=>cfg.ledgers=(await query('Ledger','NAME,PARENT')).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'PARENT')]);
    await fetchLedgers();
    const key=s=>s.toLowerCase().replace(/[\s@]+/g,''),want=new Map();
    for(const out of [true,false])for(const h of ['CGST',localHead(cfg.state),'IGST'])for(const r of cfg.gstMode==='half'?GST_RATES:[0]){
      const l=gstLedger(cfg,out,h,r),exists=cfg.ledgers.some(x=>key(x[0])===key(l.name));
      if(!exists&&(cfg.gstMode!=='half'||l.error))want.set(l.name,h);
    }
    let made=0;const failed=[];
    for(const [name,h] of want){
      try{await createMaster(`<LEDGER NAME="${esc(name)}" ACTION="Create">${tag('NAME',name)}${tag('PARENT','Duties & Taxes')}${tag('TAXTYPE','GST')}${tag('GSTDUTYHEAD',h==='SGST'||h==='UTGST'?'SGST/UTGST':h)}</LEDGER>`);made++}
      catch(e){failed.push(name)}
    }
    await fetchLedgers();store('cfg',cfg);
    say(`${made} GST ledgers created`+(failed.length?`, not created: ${failed.join(', ')}`:'')+(want.size?'':' (all already exist)'));
  });
};


// Advanced Settings: in rate-wise mode, extra ledger choice per rate (common ledger boxes stay visible)
const gstBox=document.createElement('div');
$('fields').querySelector('details').append(gstBox);
function keepGst(key,v){cfg.gstMap={...cfg.gstMap,[key]:v.trim()};store('cfg',cfg)}
function drawGstMap(){
  gstBox.innerHTML='';if($('s_gstMode').value!=='half')return;
  gstBox.innerHTML='<p><b>Rate-wise GST ledgers</b> (leave blank to match automatically)</p>';
  for(const r of GST_RATES){
    const d=document.createElement('details');d.innerHTML=`<summary>GST ${r}%</summary>`;
    for(const [dir,title] of [['out','Output (Sales)'],['in','Input (Purchase)']])for(const h of ['CGST',localHead($('s_state').value),'IGST']){
      const key=`${dir}|${h}|${r}`,label=document.createElement('label'),input=document.createElement('input'),b=document.createElement('button');
      label.textContent=`${title} ${h} ${h==='IGST'?r:r/2}%`;input.value=(cfg.gstMap||{})[key]||'';
      input.oninput=()=>keepGst(key,input.value);
      b.type='button';b.className='sec';b.textContent='Choose from Tally';
      b.onclick=()=>{if(!(cfg.ledgers||[]).length)return say('Connect to Tally first to load ledgers');pick(input,()=>keepGst(key,input.value))};
      label.append(input);d.append(label,b);
    }
    gstBox.append(d);
  }
}
$('s_gstMode').onchange=$('s_state').onchange=drawGstMap;
drawGstMap();

// One search for parties and items everywhere: by Tally code first, then by name
const codeOf=name=>cfg.tcodes?.party?.[name]||cfg.tcodes?.item?.[name]||'';
const withCode=name=>codeOf(name)?codeOf(name)+' · '+name:name;
function wordSearch(q,opts){
  const k=String(q).replace(/[\s-]/g,'').toUpperCase();
  if(!/^[A-Z]{0,4}\d{1,6}$/.test(k))return nameSearch(q,opts);
  const num=/^\d{2,}$/.test(k),hits=opts.map(o=>({o,c:codeOf(o.text)}))
    .filter(x=>x.c&&(x.c.startsWith(k)||(num&&x.c.replace(/^[A-Z]+/,'').startsWith(k))))
    .sort((a,b)=>(b.c===k)-(a.c===k)||a.c.localeCompare(b.c,undefined,{numeric:true})).map(x=>x.o);
  return [...new Set([...hits,...nameSearch(q,opts)])];
}
// Match spoken or typed words anywhere in the name, in any order. All words first, else the most words.
function nameSearch(q,opts){
  const words=norm(q).split(' ').filter(Boolean);if(!words.length)return opts;
  const scored=opts.map(o=>{const n=norm(o.text),j=n.replace(/ /g,'');
    return {o,s:words.filter(w=>[w,w.length>3?w.replace(/s$/,''):w].some(x=>n.includes(x)||j.includes(x))).length}});
  const best=Math.max(0,...scored.map(x=>x.s));
  const starts=o=>norm(o.text).startsWith(words.join(' '))?0:1; // names starting with the typed letters first
  return best?scored.filter(x=>x.s===best).map(x=>x.o).sort((a,b)=>starts(a)-starts(b)):[];
}
// Party name box is also the search box: type, then tap a match. The hidden select keeps the value.
for(const [boxId,selId] of [['fparty','party'],['fmparty','mparty'],['fitem','item']]){
  const box=$(boxId),sel=$(selId),label=sel.closest('label'),drop=document.createElement('div');
  const text=()=>sel.value?sel.options[sel.selectedIndex].text:'';
  sel.style.display='none';box._voice=sel;sel.before(box);label.after(drop);box.placeholder=selId==='item'?'Item name or code':'Party name or code';box.autocomplete='off';
  const draw=q=>{
    drop.innerHTML='';
    for(const [at,o] of wordSearch(q,[...sel.options].filter(o=>o.value)).slice(0,30).entries()){
      const b=document.createElement('button');b.type='button';b.className='sec';b.textContent=(at+1)+'.  '+withCode(o.text);b.style.cssText='display:block;width:100%;text-align:left';
      b.onclick=()=>{sel.value=o.value;box.value=o.text;drop.innerHTML='';sel.dispatchEvent(new Event('change'))};drop.append(b);
    }
  };
  box.oninput=()=>{if(sel.value&&box.value!==text()){sel.value='';sel.dispatchEvent(new Event('change'))}draw(box.value)};
  box.onfocus=()=>{box.select();draw('')};
  box.onblur=()=>setTimeout(()=>{drop.innerHTML='';box.value=text()},250);
  // one mic on the box: the spoken name picks a party, else shows the close matches
  addMic(boxId);box.nextElementSibling.onclick=e=>{e.preventDefault();micTarget=sel;voice('en-IN')};
  const otherFill=fill;
  fill=(el,said)=>{
    if(el!==sel)return otherFill(el,said);
    const opts=[...sel.options].filter(o=>o.value),found=wordSearch(said,opts),exact=opts.find(o=>norm(o.text)===norm(said)),hit=exact||(selId==='item'?found.length===1&&found[0]:opts.find(o=>codeOf(o.text)&&codeOf(o.text)===said.replace(/[\s-]/g,'').toUpperCase()));
    const n=qNumber(said);if(n&&n<=drop.children.length){say('');return drop.children[n-1].click()}
    if(hit){sel.value=hit.value;box.value=hit.text;drop.innerHTML='';say('');sel.dispatchEvent(new Event('change'))}
    else{box.focus();box.value=said.trim();draw(box.value)}
  };
  // voice, edit and reset set the select directly, so copy its name into the box
  let last='';setInterval(()=>{const t=text();if(t!==last){last=t;box.value=t;drop.innerHTML=''}},300);
}

// Short dates are completed with the current month and year: 5, 5/12, 0512, 051226, 5-12-26
function shortDate(t){
  t=t.trim();let d,m,y,x;
  if(/^\d{1,2}$/.test(t))d=t;
  else if((x=t.match(/^(\d{1,2})(\d\d)$/))||(x=t.match(/^(\d\d)(\d\d)(\d\d|\d{4})$/))||(x=t.match(/^(\d{1,2})[-\/. ](\d{1,2})(?:[-\/. ](\d\d|\d{4}))?[-\/. ]?$/)))[,d,m,y]=x;
  else return '';
  const now=today().split('-');m=m||now[1];y=y?(y.length===2?'20'+y:y):now[0];
  return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
}
// Spoken date: today, yesterday, tomorrow, "5 December", "December 5 2026", "5 12"
function spokenAnyDate(said){
  const s=said.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g,'$1').replace(/\bof\b|,/g,' ').replace(/\s+/g,' ').trim();
  const shift=/\b(yesterday)\b/.test(s)?-1:/\b(tomorrow)\b/.test(s)?1:/\b(today|aaj)\b/.test(s)?0:null;
  if(shift!==null){const d=new Date(today()+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+shift);return d.toISOString().slice(0,10)}
  let m=s.match(/^(\d{1,2}) ?([a-z]{3})[a-z]* ?(\d{4}|\d\d)?$/),t='';
  if(!m){const x=s.match(/^([a-z]{3})[a-z]* ?(\d{1,2})(?: (\d{4}|\d\d))?$/);if(x)m=[0,x[2],x[1],x[3]]}
  if(m){const mo=MONTHS.indexOf(m[2])+1;if(mo)t=`${m[1]}-${mo}${m[3]?'-'+m[3]:''}`}
  else t=s;
  const iso=shortDate(t);return validDate(iso)?iso:'';
}
// Dates are typed as DD-MM-YYYY. The original field (hidden) keeps YYYY-MM-DD for the rest of the app;
// a wrong date is kept as typed there, so the existing date checks reject it.
for(const el of [...document.querySelectorAll('input[type=date]')]){
  const box=document.createElement('input'),show=v=>validDate(v)?v.split('-').reverse().join('-'):v;
  el.type='text';el.style.display='none';box._voice=el;el.after(box);
  box.inputMode='numeric';box.placeholder='DD-MM-YYYY';box.autocomplete='off';box.maxLength=10;
  let last=el.value;box.value=show(last);
  box.oninput=()=>{
    let t=box.value;
    if(/^\d{8}$/.test(t))box.value=t=t.replace(/(\d\d)(\d\d)(\d{4})/,'$1-$2-$3');
    const iso=shortDate(t);
    el.value=last=validDate(iso)?iso:t.trim();
    el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));
  };
  box.onfocus=()=>setTimeout(()=>box.select(),50);
  // up / down: one day forward or back (starts from today if the box is empty or wrong)
  const row=document.createElement('span');row.style.cssText='display:flex;gap:6px;align-items:center';
  box.before(row);row.append(box);box.style.flex='1';box.style.minWidth='0';
  for(const [mark,step,name] of [['▼',-1,'Previous day'],['▲',1,'Next day']]){
    const b=document.createElement('button');b.type='button';b.className='sec';b.textContent=mark;b.setAttribute('aria-label',name);
    b.style.cssText='width:48px;flex:none;margin:0;padding:0;align-self:stretch';
    b.onclick=e=>{e.preventDefault();const d=new Date((validDate(el.value)?el.value:today())+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+step);
      el.value=last=d.toISOString().slice(0,10);box.value=show(last);box.style.borderColor='';say('');
      el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'))};
    row.append(b);
  }
  const mic=document.createElement('button');mic.type='button';mic.className='sec';mic.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" style="vertical-align:middle;pointer-events:none"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';mic.setAttribute('aria-label','Speak date');
  mic.style.cssText='width:48px;flex:none;margin:0;padding:0;align-self:stretch';
  mic.onclick=e=>{e.preventDefault();micTarget=el;voice('en-IN')};row.append(mic);
  // ▼ ▲ and mic sit inside the right side of the date box
  row.style.cssText='display:block;position:relative';box.style.width='100%';box.style.boxSizing='border-box';box.style.paddingRight='118px';
  [...row.querySelectorAll('button')].forEach((b,i)=>{b.style.cssText=`position:absolute;right:${[76,40,4][i]}px;top:0;bottom:0;width:36px;min-height:0;margin:auto 0;height:36px;padding:0;background:none;border:0;color:var(--ink)`});
  // keep the buttons centred on the box, not on its margins
  box.style.marginTop=box.style.marginBottom='0';row.style.margin='5px 0 12px';
  const otherFill=fill;
  fill=(target,said)=>{
    if(target!==el)return otherFill(target,said);
    const v=spokenAnyDate(said);if(!v)return say('Not matched: "'+said+'". Say it like 5 December');
    el.value=last=v;box.value=show(v);box.style.borderColor='';say('');el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));
  };
  box.onkeydown=e=>{if(e.key==='Enter')box.blur()};
  box.onblur=()=>{if(validDate(el.value))box.value=show(el.value);const bad=el.value&&!validDate(el.value);box.style.borderColor=bad?'var(--bad)':'';if(bad)say('Date is invalid. Type it as DD-MM-YYYY')};
  setInterval(()=>{if(el.value!==last){last=el.value;box.value=show(last);box.style.borderColor=''}},300);
}

// Write with finger or pen: a pad opens under the field, and the text goes where the mic's text would go
let penMode=false,penTarget=null,pad=null;
function voice(lang){if(!penMode)Android.listen(lang)}
const PEN='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" style="vertical-align:middle;pointer-events:none"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/></svg>';
function penButton(){const b=document.createElement('button');b.type='button';b.className='sec';b.innerHTML=PEN;b.setAttribute('aria-label','Write');return b}
// The field itself becomes the writing area: it grows and a see-through layer on it takes the ink
function openPad(host,target){
  const again=pad&&pad.after===host;closePad();if(again)return;
  const field=[...host.querySelectorAll('input,textarea')].find(x=>x.style.display!=='none'),height=field.style.height,position=host.style.position;
  host.style.position='relative';field.style.height='120px';field.blur();
  const box=document.createElement('span'),c=document.createElement('canvas'),close=document.createElement('button');
  box.style.cssText='position:absolute;left:0;right:0;top:0;bottom:0;z-index:3';
  const r=field.getBoundingClientRect(),h=host.getBoundingClientRect();
  box.style.top=(r.top-h.top)+'px';box.style.height=(r.height||120)+'px';box.style.bottom='auto';
  c.style.cssText='display:block;width:100%;height:100%;border:2px dashed var(--ink);border-radius:10px;box-sizing:border-box;background:rgba(255,255,255,.9);touch-action:none';
  close.type='button';close.textContent='✕';close.setAttribute('aria-label','Close writing');
  close.style.cssText='position:absolute;right:4px;top:4px;width:34px;height:34px;min-height:0;margin:0;padding:0;border:0;background:none;color:#102a43';
  box.append(c,close);host.append(box);
  box.onclick=e=>{e.preventDefault();e.stopPropagation()};
  c.width=c.clientWidth||320;c.height=c.clientHeight||120;
  const g=c.getContext&&c.getContext('2d');if(g){g.lineWidth=3;g.lineCap=g.lineJoin='round';g.strokeStyle='#102a43'}
  let strokes=[],now=null,timer=0;const start=Date.now();
  const point=e=>{const r=c.getBoundingClientRect();return[Math.round(e.clientX-r.left),Math.round(e.clientY-r.top),Date.now()-start]};
  c.onpointerdown=e=>{e.preventDefault();clearTimeout(timer);c.setPointerCapture(e.pointerId);now=[point(e)];strokes.push(now);g.beginPath();g.moveTo(now[0][0],now[0][1])};
  c.onpointermove=e=>{if(!now)return;const p=point(e);now.push(p);g.lineTo(p[0],p[1]);g.stroke()};
  c.onpointerup=c.onpointercancel=()=>{if(!now)return;now=null;timer=setTimeout(()=>{penTarget=target;say('Reading...');Android.recognize(JSON.stringify(strokes))},1200)};
  const wipe=()=>{clearTimeout(timer);strokes=[];now=null;g&&g.clearRect(0,0,c.width,c.height)};
  close.onclick=e=>{e.preventDefault();e.stopPropagation();closePad()};
  pad={after:host,box,wipe,restore:()=>{field.style.height=height;host.style.position=position}};
}
function closePad(){if(pad){pad.wipe();pad.box.remove();pad.restore();pad=null}}
window.onInk=(text,error)=>{
  if(!pad)return;
  if(error||!text){pad.wipe();return say(error||'Could not read the writing')}
  const el=penTarget;
  if(el&&el.type==='number')text=text.replace(/[oO]/g,'0').replace(/[lI|]/g,'1').replace(/\s/g,'');
  closePad();say('');micTarget=el;window.onSpeech(text);
};
// pen button beside every mic, inside the same box
for(const mic of [...document.querySelectorAll('button[aria-label="Speak"],button[aria-label="Speak date"]')]){
  const b=penButton(),wrap=mic.parentElement,input=wrap.querySelector('input,select,textarea');
  const isDate=mic.getAttribute('aria-label')==='Speak date',right=isDate?112:(parseFloat(mic.style.right)||2)+38;
  b.style.cssText=mic.style.cssText;b.style.right=right+'px';
  wrap.append(b);mic.style.border=b.style.border='0';
  const shown=isDate?input.nextElementSibling?.querySelector?.('input')||wrap.querySelector('input'):input;
  shown.style.paddingRight=(right+42)+'px';
  b.onclick=e=>{e.preventDefault();penMode=true;mic.onclick(e);penMode=false;const t=micTarget;micTarget=null;openPad(wrap,t)};
}
for(const id of ['vno','ref']){
  const el=$(id),wrap=document.createElement('span'),b=penButton();
  wrap.style.cssText='display:block;position:relative';el.before(wrap);wrap.append(el,b);el.style.paddingRight='44px';
  b.style.cssText='position:absolute;right:2px;top:0;bottom:0;margin:auto 0;width:40px;height:36px;min-height:0;padding:0;background:none;border:0;color:var(--ink)';
  b.onclick=e=>{e.preventDefault();openPad(wrap,el)};
}
{const b=penButton(),area=$('cmd'),wrap=document.createElement('span');b.innerHTML=PEN+' Write';
  wrap.style.cssText='display:block';area.before(wrap);wrap.append(area);wrap.after(b);b.onclick=()=>openPad(wrap,null)}

// All groups and ledgers exactly as in the connected Tally company (view only, no delete)
function drawLedgers(){
  const q=$('lsearch').value,box=$('llist'),by={},parent={};box.innerHTML='';
  for(const [name,p] of cfg.groups||[]){parent[name]=p;by[name]=[]}
  for(const [name,g] of cfg.ledgers||[])(by[g]=by[g]||[]).push(name);
  const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;box.append(e)};
  for(const g of Object.keys(by).sort((a,b)=>a.localeCompare(b))){
    const names=has(g+' '+(parent[g]||''),q)?by[g]:by[g].filter(n=>has(n,q));
    if(q&&!names.length&&!has(g,q))continue;
    add('h3',g+(parent[g]&&!/primary/i.test(parent[g])?' (under '+parent[g]+')':'')+' - '+by[g].length);
    box.lastChild.dataset.name=g;
    for(const n of names.sort((a,b)=>a.localeCompare(b)))add('div',n);
  }
}
async function loadLedgers(){
  $('linfo').textContent='Loading from Tally...';
  try{
    const read=async type=>(await query(type,'NAME,PARENT')).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'PARENT')]);
    const company=cfg.company,groups=await read('Group'),ledgers=await read('Ledger');
    if(!groups.length)throw new Error('No group found. Check the company name in Settings.');
    Object.assign(cfg,{groups,ledgers,ledgersOf:company});store('cfg',cfg);
    $('linfo').textContent=`${ledgers.length} ledgers in ${groups.length} groups`;
  }catch(e){$('linfo').textContent='Could not refresh, showing the last saved list. '+e.message}
  if(cfg.ledgersOf&&cfg.ledgersOf!==cfg.company){cfg.groups=[];cfg.ledgers=[]}
  $('tgroups').replaceChildren(...(cfg.groups||[]).map(g=>new Option(g[0],g[0])));
  drawLedgers();
}
$('ledopen').onclick=()=>{drawer(false);if(busy)return;$('lview').hidden=false;$('lsearch').value='';drawLedgers();loadLedgers()};
$('lrefresh').onclick=loadLedgers;$('lsearch').oninput=drawLedgers;$('lclose').onclick=()=>$('lview').hidden=true;
const backBefore=window.goBack;window.goBack=()=>{if(!$('lview').hidden)$('lview').hidden=true;else backBefore()};

// All items: saved list first, then the live list from Tally
let tItems=null;
function drawItems(){
  const q=$('isearch').value.trim().toLowerCase();
  const all=tItems||parseItems(cfg.items).map(i=>({name:i.name,info:i.unit}));
  const list=all.filter(i=>(i.name+' '+i.info).toLowerCase().includes(q));
  $('ilist').replaceChildren(...list.slice(0,500).map(i=>{const p=el('p','',i.name);p.append(el('small','',i.info?'  ·  '+i.info:''));p.style.cursor='pointer';p.onclick=()=>{$('iview').hidden=true;window.mAlter('Stock Item',i.name)};return p}));
  $('ilist').dataset.count=list.length;
}
async function loadItems(){
  $('iinfo').textContent='Loading items from Tally...';
  try{
    const r=(await query('StockItem','NAME,PARENT,BASEUNITS,CLOSINGBALANCE')).filter(e=>e.getAttribute('NAME'));
    tItems=r.map(e=>({name:e.getAttribute('NAME'),info:[val(e,'PARENT'),val(e,'CLOSINGBALANCE')||val(e,'BASEUNITS')].filter(Boolean).join(' · ')}));
    $('iinfo').textContent=tItems.length+' items from Tally';
  }catch(e){tItems=null;$('iinfo').textContent='Could not reach Tally. Showing saved items.'}
  drawItems();
}
$('itemopen').onclick=()=>{drawer(false);if(busy)return;tItems=null;$('iview').hidden=false;$('isearch').value='';drawItems();loadItems()};
$('irefresh').onclick=loadItems;$('isearch').oninput=drawItems;$('iclose').onclick=()=>$('iview').hidden=true;
const backItems=window.goBack;window.goBack=()=>{if(!$('iview').hidden)$('iview').hidden=true;else backItems()};

$('tgroups').replaceChildren(...(cfg.groups||[]).map(g=>new Option(g[0],g[0])));

// Fill company details, ledgers and godown from the connected Tally. Nothing is guessed: unclear ones stay blank.
function setCfg(k,v){cfg[k]=v;const e=$('s_'+k);if(e)e.value=v}
async function autoSetup(){
  const names=e=>e.getAttribute('NAME'),list=async(t,f)=>(await query(t,f)).filter(names);
  const groups=(await list('Group','NAME,PARENT')).map(e=>[names(e),val(e,'PARENT')]);
  const leds=(await list('Ledger','NAME,PARENT,GSTDUTYHEAD')).map(e=>({n:names(e),g:val(e,'PARENT'),h:val(e,'GSTDUTYHEAD')}));
  cfg.groups=groups;cfg.ledgers=leds.map(l=>[l.n,l.g]);cfg.ledgersOf=cfg.company;
  const parent=Object.fromEntries(groups),under=(g,top)=>{for(let i=0;g&&i<20;i++,g=parent[g])if(g===top)return true;return false};
  const inGroup=(...tops)=>leds.filter(l=>tops.some(t=>under(l.g,t))).map(l=>l.n);
  const fill=(k,all,prefer)=>{
    if(all.includes(cfg[k]))return;
    const hit=prefer?all.filter(prefer):[];
    setCfg(k,hit.length===1?hit[0]:all.length===1?all[0]:'');
  };
  const sales=inGroup('Sales Accounts'),buy=inGroup('Purchase Accounts'),ret=n=>/return/i.test(n);
  fill('sales',sales.filter(n=>!ret(n)));fill('purchase',buy.filter(n=>!ret(n)));
  fill('salesRet',sales.filter(ret));fill('purRet',buy.filter(ret));
  fill('cash',inGroup('Cash-in-Hand'),n=>/^cash$/i.test(n));
  fill('bank',inGroup('Bank Accounts','Bank OD A/c'));
  const every=leds.map(l=>l.n);
  fill('freightLedger',every.filter(n=>/freight|cartage/i.test(n)));
  fill('roundLedger',every.filter(n=>/round/i.test(n)));
  const tax=leds.filter(l=>under(l.g,'Duties & Taxes'));
  setCfg('gstMode',tax.some(l=>/(cgst|sgst|igst|utgst).*%|%.*(cgst|sgst|igst|utgst)/i.test(l.n))?'half':'common');
  const heads={CGST:/cgst|central tax/i,SGST:/sgst|state tax/i,UTGST:/utgst|ut tax/i,IGST:/igst|integrated tax/i};
  for(const [dir,own,other] of [['out',/output|\bout\b|sales?/i,/input|purchase/i],['in',/input|purchase/i,/output|sales?/i]])
    for(const [h,re] of Object.entries(heads))
      fill(dir+h,tax.filter(l=>(re.test(l.n)||re.test(l.h))&&!other.test(l.n)).map(l=>l.n),n=>own.test(n));
  const godowns=(await list('Godown','NAME')).map(names);
  fill('godown',godowns,n=>n==='Main Location');
  try{
    const co=(await list('Company','NAME,STATENAME,GSTREGISTRATIONNUMBER')).find(e=>names(e)===cfg.company);
    if(co){const st=val(co,'STATENAME'),no=val(co,'GSTREGISTRATIONNUMBER');if(st)setCfg('state',st);if(no)setCfg('gstin',no)}
  }catch(e){}
  store('cfg',cfg);
}
// If Tally has several (or no) matching ledgers, ask once when the voucher needs it, then remember
function missing(keys){
  const k=keys.find(k=>!cfg[k]);if(!k)return false;
  if(!(cfg.ledgers||[]).length){say('Connect to Tally first to load ledgers');return true}
  const input=document.createElement('input'),label=FIELDS.find(f=>f[0]===k)[1];
  pick(input,()=>{setCfg(k,input.value);store('cfg',cfg);say(label+' saved. Press the button again.')});
  $('psearch').value=LEDGER_KEYS[k]||'';$('psearch').oninput();say('Choose: '+label);
  return true;
}
function voucherKeys(){
  const d=draft(),p=parseParties(cfg.parties)[num(d.party)],out=['Sales','Sales Order','Credit Note'].includes(d.type);
  const keys=[{'Sales':'sales','Sales Order':'sales','Purchase':'purchase','Purchase Order':'purchase','Credit Note':'salesRet','Debit Note':'purRet'}[d.type]];
  if(cfg.gstMode!=='half'&&p&&(d.items||[]).some(i=>gstOf(i,parseItems(cfg.items)[num(i.item)])>0))
    for(const h of norm(p.state)!==norm(cfg.state)?['IGST']:['CGST',localHead(cfg.state)])keys.push((out?'out':'in')+h);
  if(num(d.freight)>0)keys.push('freightLedger');
  if(compute(d,cfg).round)keys.push('roundLedger');
  return keys.filter(Boolean);
}
$('gen').onclick=()=>{if(!missing(voucherKeys()))generate()};
for(const id of ['mpost','msave']){const old=$(id).onclick;$(id).onclick=e=>{if(!missing([$('mmode').value==='Bank'?'bank':'cash']))return old(e)}}
// With only one company open in Tally, select it automatically
const connect=$('sync').onclick;
$('sync').onclick=async()=>{
  if(!$('s_company').value.trim()){
    saveSettings();
    try{const found=(await query('Company','NAME')).map(e=>e.getAttribute('NAME')).filter(Boolean);
      if(found.length!==1)return say('Tap “Choose company from Tally” and select one');
      $('s_company').value=found[0];
    }catch(e){return say(e.message)}
  }
  connect();
};

// Quick working: one-screen bill, last rate, short settings, auto sync, home shortcuts, offline save
const adv=$('fields').querySelector('details');
for(const id of ['mkgst','backup','showlog','log']){const e=$(id);adv.append(id==='backup'?e.parentNode:e)}
const button=(text,fn,cls)=>{const b=document.createElement('button');b.textContent=text;if(cls)b.className=cls;b.onclick=fn;return b};
$('n2').hidden=true;
const postNow=button('Post now',async()=>{
  if(busy)return;
  if($('item').value!==''){add();if($('item').value!=='')return}
  const a=parseParties(cfg.parties),p=a[num($('party').value)],st=field($('pstate').value);
  if(p&&!p.state&&st){p.state=st;cfg.parties=partyText(a);store('cfg',cfg)}
  $('gen').onclick();if(step!==4)return;
  busy=true;say('Checking Tally...');
  const r=await http(cfg.tally,{'Content-Type':'text/xml'},'<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>TVPing</ID></HEADER><BODY><DESC><TDL><TDLMESSAGE><COLLECTION NAME="TVPing"><TYPE>Company</TYPE></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>');
  busy=false;say('');
  if(r.status!==200){keep();say('Tally is not reachable. Bill saved, post it later from Home.')}else send();
},'ok');
$('gen').textContent='Preview';$('gen').className='sec';$('gen').before(postNow);
const showOne=show;
show=n=>{showOne(n);$('steps').hidden=true;if(n===2||n===3)$('s2').hidden=$('s3').hidden=false;if(n===1)drawHome()};
document.querySelectorAll('#s2 .back').forEach(b=>b.parentNode.hidden=true);
$('s3').querySelector('.back').onclick=()=>reset();
const back41=window.goBack;window.goBack=()=>{if(step===3&&$('picker').hidden&&$('lview').hidden&&$('modal').hidden&&!$('s3').hidden&&!busy)return reset();back41()};

const home=document.createElement('div');$('s1').prepend(home);
function billAgain(r,withItems){
  reset();choose(r.d.type);
  const i=parseParties(cfg.parties).findIndex(p=>p.name===r.c.party.name);
  if(i<0)return say('Party not found in Tally: '+r.c.party.name);
  $('party').value=String(i);$('party').dispatchEvent(new Event('change'));$('fparty').value=r.c.party.name;
  if(withItems){
    const stock=parseItems(cfg.items);
    S.items=r.c.items.map(it=>{const k=stock.findIndex(s=>s.name===it.name);return{heard:it.name,item:k<0?'':String(k),qty:it.qty,rate:it.rate,gst:it.gst,disc:it.disc||''}});
  }
  list();
}
function drawHome(){
  home.innerHTML='';
  let all=[];try{all=rows().filter(r=>r.company===cfg.company)}catch(e){}
  const pending=all.filter(r=>r.status==='pending'),bills=all.filter(r=>TYPES.includes(r.d.type));
  if(pending.length)home.append(button(`Post ${pending.length} pending voucher(s)`,async()=>{await postMany([...pending].reverse())},'ok'));
  if(!bills.length)return;
  home.append(button(`Repeat last bill: ${bills[0].c.party.name}`,()=>billAgain(bills[0],true),'sec'));
  const count={};for(const r of bills){const k=r.d.type+'|'+r.c.party.name;(count[k]=count[k]||{n:0,r}).n++}
  for(const {r} of Object.values(count).sort((a,b)=>b.n-a.n).slice(0,4))home.append(button(`${r.d.type}: ${r.c.party.name}`,()=>billAgain(r,false),'sec'));
}

const note=document.createElement('small');$('rate').closest('label').append(note);
let rateAsk=0;
async function lastRate(){
  const n=++rateAsk,rate=$('rate'),p=parseParties(cfg.parties)[num($('party').value)],m=parseItems(cfg.items)[num($('item').value)];
  if(rate.dataset.auto&&rate.value===rate.dataset.auto)rate.value='';
  note.textContent='';
  if(!p||!m||rate.value||!S.type)return;
  const type=S.type;let found='';
  if(!p.name.includes('"'))try{
    const d=today(),y=Number(d.slice(0,4))-(d.slice(5,7)<'04'?2:1); // from the previous financial year
    const v=await query('Voucher','DATE,ALLINVENTORYENTRIES.*','',y+'0401',d.replace(/-/g,''),`$PartyLedgerName = "${p.name}" AND $VoucherTypeName = "${type}"`);
    for(const e of v.sort((a,b)=>val(b,'DATE').localeCompare(val(a,'DATE')))){
      const line=all(e,'ALLINVENTORYENTRIES.LIST').find(x=>val(x,'STOCKITEMNAME')===m.name);
      if(line){found=parseFloat(val(line,'RATE'))||'';break}
    }
  }catch(e){}
  if(!found)try{for(const r of rows()){const it=r.company===cfg.company&&r.d.type===type&&r.c.party.name===p.name&&r.c.items.find(i=>i.name===m.name);if(it){found=it.rate;break}}}catch(e){}
  if(n!==rateAsk||!found||rate.value)return;
  rate.value=rate.dataset.auto=String(found);note.textContent='Last rate';
}
for(const id of ['item','party'])$(id).addEventListener('change',lastRate);

let synced=Date.now();
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&cfg.company&&!$('s1').hidden&&Date.now()-synced>60000){synced=Date.now();sync(true)}
});
drawHome();

// Tally-style entry: Enter moves to the next field, and after qty/rate the cursor is ready for the next item
$('s3').querySelector('h2').after($('list'));
const onEnter=(el,fn)=>{el.enterKeyHint='next';el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();fn()}})};
const go=el=>{el.focus();el.select?.()};
function addNext(){
  const n=S.items.length;add();
  if(S.items.length>n)return go($('fitem'));
  go($(num($('qty').value)>0?(num($('rate').value)>0?'gst':'rate'):'qty'));
}
onEnter($('fitem'),()=>{
  if($('item').value===''&&!$('fitem').value.trim())return postNow.focus(); // items finished
  if($('item').value===''){const first=$('item').closest('label').nextElementSibling.querySelector('button');if(!first)return say('No item found');return first.click()}
  go($('qty'));
});
$('item').addEventListener('change',()=>{if($('item').value!=='')go($('qty'))});
onEnter($('qty'),()=>num($('rate').value)>0?addNext():go($('rate')));
for(const id of ['rate','gst','disc'])onEnter($(id),addNext);
$('add').onclick=addNext;
for(const [ids,last] of [[['mamt','mref','mnote'],'mpost'],[['jdr','jcr','jamt','jnote'],'jsave']])
  ids.forEach((id,i)=>onEnter($(id),()=>ids[i+1]?go($(ids[i+1])):$(last).focus()));

// Item grid like Tally: one item per row, a blank row is always ready, no "Add item" button
const grid=document.createElement('div'),sugg=document.createElement('div'),entry=$('s3').firstElementChild;
const scanBtn=$('scan'),gridCard=$('s3').children[1];
entry.hidden=true;gridCard.prepend(grid);grid.after(scanBtn);
const used=it=>it.item!==''||it.heard||String(it.qty??'')!=='';
const showTotal=()=>{setTimeout(taxLines);const items=S.items.filter(used),c=items.length?compute({...draft(),items},cfg):null;$('total').textContent=c?c.total.toFixed(2):''};
function addRow(it={item:''}){
  const stock=parseItems(cfg.items),name=()=>stock[num(it.item)]?.name||it.heard||'';
  const row=document.createElement('div');row.style.cssText='border-bottom:1px solid var(--line);padding:3px 0';
  row.innerHTML='<div class="gl"><input data-f="name" placeholder="Item or code" aria-label="Item" autocomplete="off">'+[['qty','Qty'],['rate','Rate'],['gst','GST %'],['disc','Disc %']].map(([f,t])=>`<input data-f="${f}" type="number" step="any" inputmode="decimal" aria-label="${t}">`).join('')+'<span class="per"></span><small></small></div>';
  const box=k=>row.querySelector(`[data-f=${k}]`),sum=row.querySelector('small'),item=box('name');
  const amount=()=>{row.querySelector('.per').textContent=stock[num(it.item)]?.unit||'';if(it.item!==''&&(String(it.gst??'')===''||(cfg.myGst||{})[stock[num(it.item)]?.name]))row.classList.add('ng');if(num(it.disc)>0)row.classList.add('nd');const x=num(it.qty)*num(it.rate)*(1-(num(it.disc)||0)/100);sum.textContent=x>0?x.toFixed(2):'';showTotal()};
  const touch=()=>{if(!S.items.includes(it))S.items.push(it)};
  item.value=name();for(const f of ['qty','rate','gst','disc'])box(f).value=it[f]??'';
  const choosePick=async k=>{
    it.item=String(k);delete it.heard;item.value=stock[k].name;it.gst=box('gst').value=stock[k].gst;sugg.remove();touch();
    if(code){cfg.barcodes={...cfg.barcodes,[code]:stock[k].name};code='';store('cfg',cfg)}
    go(box('qty'));
    it.rate=box('rate').value='';amount();
    const p=parseParties(cfg.parties)[num($('party').value)],found=p?await findRate(p,stock[k],S.type):'';
    if(found&&!box('rate').value&&it.item===String(k)){it.rate=box('rate').value=String(found);amount()}
  };
  const draw=()=>{
    sugg.innerHTML='';item.parentNode.after(sugg);row.style.position='relative';sugg.className='sg';
    sugg.style.top=(item.parentNode.offsetTop+item.offsetTop+item.offsetHeight)+'px';sugg.style.width=item.offsetWidth+'px';
    const opts=stock.map((s,i)=>({text:s.name,value:i}));
    for(const [n,o] of wordSearch(item.value,opts).slice(0,50).entries()){const b=button((n+1)+'.  '+withCode(o.text),()=>choosePick(o.value),'sec');b.type='button';b.onpointerdown=e=>e.preventDefault();sugg.append(b)}
  };
  item.oninput=()=>{it.item='';delete it.heard;draw()};
  item.onfocus=draw;item.onblur=()=>setTimeout(()=>{if(document.activeElement!==item&&sugg.previousSibling===item.parentNode)sugg.remove()},200);
  onEnter(item,()=>{
    if(it.item!=='')return go(box('qty'));
    if(!item.value.trim())return goExp();
    const first=sugg.querySelector('button');first?first.click():say('No item found');
  });
  const next=()=>{if(row===grid.lastChild){if(it.item===''&&!it.heard)return go(item);addRow()}go(row.nextSibling.querySelector('input'))};row.next=next;
  for(const f of ['qty','rate','gst','disc']){
    box(f).oninput=()=>{it[f]=box(f).value;touch();amount()};
    onEnter(box(f),()=>{
      const seq=['qty','rate','gst','disc'].map(box).filter(x=>x.offsetParent),n=seq[seq.indexOf(box(f))+1];
      n?go(n):next();
    });
  }
  const removeRow=()=>{const i=S.items.indexOf(it);if(i>=0)S.items.splice(i,1);if(row===grid.lastChild)return list();row.remove();showTotal()};
  const unselect=()=>{grid.querySelectorAll('.del').forEach(e=>e.remove());grid.querySelectorAll('.picked').forEach(e=>e.classList.remove('picked'))};
  row.addEventListener('focusin',e=>{if(e.target.dataset.f)unselect()});
  // press and hold a row to get the delete option
  const line=row.querySelector('.gl');let hold=0,at=null;
  const offer=()=>{
    clearTimeout(hold);if(!used(it)||row.querySelector('.del'))return;
    unselect();row.classList.add('picked');document.activeElement.blur();sugg.remove();
    const del=document.createElement('div');del.className='del';del.style.cssText='display:flex;gap:6px';
    const b1=button('Delete item',removeRow),b2=button('Cancel',unselect,'sec');
    for(const b of [b1,b2]){b.type='button';b.style.cssText='flex:1;margin:4px 0;padding:8px;min-height:0'}
    b1.style.background='#b91c1c';b1.style.color='#fff';del.append(b1,b2);row.append(del);
  };
  line.addEventListener('pointerdown',e=>{if(e.target.dataset.f==='name')return;at=e;hold=setTimeout(offer,600)});
  line.addEventListener('pointermove',e=>{if(at&&Math.hypot(e.clientX-at.clientX,e.clientY-at.clientY)>10)clearTimeout(hold)});
  for(const n of ['pointerup','pointercancel','pointerleave'])line.addEventListener(n,()=>clearTimeout(hold));
  line.addEventListener('contextmenu',e=>{if(used(it)&&e.target.dataset.f!=='name'){e.preventDefault();offer()}});
  if(it.item===undefined)it.item='';
  row.pick=choosePick;grid.append(row);amount();
}
async function findRate(p,m,type){
  let found='';
  if(!p.name.includes('"'))try{
    const d=today(),y=Number(d.slice(0,4))-(d.slice(5,7)<'04'?2:1);
    const v=await query('Voucher','DATE,ALLINVENTORYENTRIES.*','',y+'0401',d.replace(/-/g,''),`$PartyLedgerName = "${p.name}" AND $VoucherTypeName = "${type}"`);
    for(const e of v.sort((a,b)=>val(b,'DATE').localeCompare(val(a,'DATE')))){
      const line=all(e,'ALLINVENTORYENTRIES.LIST').find(x=>val(x,'STOCKITEMNAME')===m.name);
      if(line){found=parseFloat(val(line,'RATE'))||'';break}
    }
  }catch(e){}
  if(!found)try{for(const r of rows()){const x=r.company===cfg.company&&r.d.type===type&&r.c.party.name===p.name&&r.c.items.find(i=>i.name===m.name);if(x){found=x.rate;break}}}catch(e){}
  return found;
}
list=function(){grid.innerHTML='';S.items.forEach(x=>addRow(x));if(!S.items.length)addRow();showTotal()};
// for phone keyboards without Enter: tapping the empty line below the rows starts the next one
const nextLine=document.createElement('div');nextLine.style.height='36px';grid.after(nextLine);
nextLine.onclick=()=>{const x=S.items[S.items.length-1];if(x&&num(x.qty)>0&&num(x.rate)>0)grid.lastChild.next()};
const prune=()=>{const n=S.items.length;S.items=S.items.filter(used);return n};
const css=document.createElement('style');
css.textContent='.gl{display:grid;grid-template-columns:var(--cols,minmax(0,1fr) 36px 52px 32px 32px 56px);gap:2px;align-items:center}.gl input{margin:0;padding:9px 3px;font-size:13px;border-radius:6px;min-width:0;-moz-appearance:textfield;appearance:textfield}.gl input::-webkit-inner-spin-button{display:none}.gl small{text-align:right;font-size:12px;overflow:hidden}.gl button{width:auto;margin:0;padding:6px 0;background:none;border:0;color:var(--mut)}.gl input,.gl input:focus,.gl input:focus-visible{border:0!important;outline:0!important;box-shadow:none!important;background:transparent}.gl input:focus{background:#86efac!important;color:#052e16}.sg{position:absolute;left:0;z-index:4;max-height:220px;overflow:auto;background:var(--bg)}.sg button,.sg button:focus,.sg button:focus-visible{display:block;width:100%;margin:0;padding:10px 4px;min-height:0;border:0!important;outline:0!important;box-shadow:none!important;border-radius:0;background:transparent;text-align:left;font-size:13px;font-weight:500;overflow-wrap:anywhere}.picked{background:#86efac;color:#052e16;border-radius:6px}.picked .gl input{color:#052e16}.gl input{-webkit-user-select:text;-webkit-touch-callout:none}.gh span{overflow:hidden;white-space:nowrap}.gh{font-size:11px;font-weight:700;color:var(--mut);padding-bottom:4px;border-bottom:2px solid var(--line)}';
document.head.append(css);gridCard.style.paddingLeft=gridCard.style.paddingRight='6px';
const head=document.createElement('div');head.className='gl gh';
head.innerHTML=['Item','Qty','Rate','GST%','Disc%','Amt'].map((t,i)=>`<span${i===5?' style="text-align:right"':''}>${t}</span>`).join('');
grid.before(head);
const preview=$('gen').onclick;$('gen').onclick=()=>{prune();preview();if(step!==4)list()};
for(const id of ['freight','fgst'])$(id).addEventListener('input',showTotal);
const scanned=window.onScan;window.onScan=c=>{
  $('item').value='';scanned(c);if($('item').value==='')return;
  const k=$('item').value,blank=grid.lastChild.querySelector('input');$('item').value='';
  if(grid.lastChild.querySelector('input').value)addRow();
  blank.value=parseItems(cfg.items)[num(k)].name;blank.oninput();blank.value=parseItems(cfg.items)[num(k)].name;
  const first=sugg.querySelector('button');if(first)first.click();
};

// Mic and handwriting for the item grid: they appear under the row and act on the green cell
let cell=null;
const bar=document.createElement('div'),padHost=document.createElement('div'),padInput=document.createElement('input');
padInput.readOnly=true;padInput.hidden=true;padInput.setAttribute('aria-label','Write here');padHost.append(padInput);
// mic and pen sit inside the green box, which widens while it is in use
const speakIcon=document.querySelector('button[aria-label="Speak"]').innerHTML;
const icons=document.createElement('span');icons.style.cssText='position:absolute;display:flex;z-index:2';
const icon=(label,html,fn)=>{const b=button('',fn);b.type='button';b.innerHTML=html;b.setAttribute('aria-label',label);b.style.cssText='width:28px;min-height:0;margin:0;padding:0;border:0;background:none;color:#052e16';b.onpointerdown=e=>e.preventDefault();return b};
icons.append(
  icon('Speak item field',speakIcon,()=>{closePad();micTarget=cell;voice('en-IN')}),
  icon('Write item field',PEN,()=>{const t=cell;padInput.hidden=false;openPad(padHost,t)}));
const scanIcon=icon('Scan barcode in item field','<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" aria-hidden="true"><path stroke-width="2" d="M3 5v14M7 5v14M17 5v14"/><path stroke-width="4" d="M11.5 5v14"/><path stroke-width="1" d="M14.5 5v14M21 5v14"/></svg>',()=>{closePad();scanBtn.click()});
icons.append(scanIcon);scanBtn.style.display='none';
const COLS=['minmax(0,1fr)','58px','52px','24px','68px'],FIELD=['name','qty','rate','gst','disc'];
const widen=i=>{const c=[...COLS];if(i===1||i===2){c[i]='80px';c[4]='60px'}$('s3').style.setProperty('--cols',c.join(' '))};
const clearCell=()=>{if(cell)cell.style.paddingRight='';icons.remove();widen(-1)};
grid.addEventListener('focusin',e=>{
  if(!e.target.dataset.f)return;
  if(e.target!==cell){closePad();if(cell)cell.style.paddingRight=''}
  cell=e.target;const line=cell.closest('.gl'),row=line.parentNode;if(padHost.parentNode!==row)row.append(padHost);
  widen(FIELD.indexOf(cell.dataset.f));line.style.position='relative';line.append(icons);const isItem=cell.dataset.f==='name',w=isItem?85:57;scanIcon.style.display=isItem?'':'none';cell.style.paddingRight=(w+1)+'px';if(isItem&&sugg.isConnected)sugg.style.width=cell.offsetWidth+'px';
  icons.style.left=(cell.offsetLeft+cell.offsetWidth-w)+'px';icons.style.top=cell.offsetTop+'px';icons.style.height=cell.offsetHeight+'px';
});
grid.addEventListener('focusout',()=>setTimeout(()=>{if(!pad&&!grid.contains(document.activeElement))clearCell()},200));
const shut=closePad;closePad=()=>{shut();padInput.hidden=true};
const fillOther=fill;
fill=(el,said)=>{
  if(!el.dataset?.f||!grid.contains(el))return fillOther(el,said);
  if(el.dataset.f==='name'){
    const stock=parseItems(cfg.items),name=bestName(said.trim(),stock.map(x=>x.name));
    if(name)return el.closest('.gl').parentNode.pick(stock.findIndex(x=>x.name===name));
    go(el);el.value=said.trim();el.oninput();return say('Choose the item from the list');
  }
  const v=spokenNumber(said.trim());
  if(!v)return say('Not matched: "'+said+'". Please speak again or type it.');
  el.value=v;el.oninput();say('');go(el);el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
};

// Voucher screen laid out like TallyPrime "Accounting Voucher Creation"
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const relabel=(label,text)=>{const t=[...label.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(t)t.textContent=text};
const sheet=el('div');sheet.id='tsheet';$('s3').prepend(sheet);
const bar1=el('div','tbar'),company=el('b'),close=button('✕',()=>reset());bar1.append(el('span','','Accounting Voucher Creation'),company,close);
const tsTop=el('div','ttop'),tsTag=el('b','ttag'),noLabel=$('vno').closest('label'),dateBox=el('div','tdate'),dateShow=el('div'),dateLabel=$('date').closest('label');
relabel(noLabel,'No.');noLabel.className='tno';relabel(dateLabel,'');dateLabel.hidden=true;dateBox.append(dateShow,dateLabel);tsTop.append(tsTag,noLabel,dateBox);
const partyLabel=$('party').closest('label'),partyDrop=partyLabel.nextElementSibling;relabel(partyLabel,'Party A/c name:');partyLabel.className='tline';
const partyBal=el('i','tbal'),ledLine=el('div','tline'),ledName=el('span','tled'),ledBal=el('i','tbal'),ledLabel=el('span');ledLine.append(ledLabel,ledName);
const lines=el('div','tlines'),taxes=el('div','ttax');
const foot=el('div','tfoot'),narr=el('label','tline'),narrBox=el('input');narr.append('Narration:',narrBox);foot.append(narr,$('total'));
head.innerHTML='<span>Name of Item</span><span>Quantity</span><span>Rate</span><span>per</span><span>Amount</span>';
lines.append(grid,nextLine,taxes,$('freight').closest('.two'));
sheet.append(bar1,tsTop,$('bill'),partyLabel,partyDrop,$('stbox'),partyBal,ledLine,ledBal,head,lines,foot);
gridCard.classList.add('tact');$('s2').style.display='none';
narrBox.oninput=()=>transcript=narrBox.value;
const LEDGER_OF={'Sales':['sales','Sales ledger'],'Sales Order':['sales','Sales ledger'],'Purchase':['purchase','Purchase ledger'],'Purchase Order':['purchase','Purchase ledger'],'Credit Note':['salesRet','Sales ledger'],'Debit Note':['purRet','Purchase ledger']};
async function balance(name,out){
  out.textContent='Current balance:';out.dataset.of=name;
  if(!name||name.includes('"'))return;
  try{
    const e=(await query('Ledger','NAME,CLOSINGBALANCE','','','',`$Name = "${name}"`)).find(x=>x.getAttribute('NAME')===name);
    const v=e?parseFloat(val(e,'CLOSINGBALANCE')):NaN;
    if(out.dataset.of===name&&!isNaN(v))out.textContent=`Current balance: ${Math.abs(v).toFixed(2)} ${v<0?'Dr':v>0?'Cr':''}`;
  }catch(e){}
}
const showDate=()=>{
  const [y,m,d]=$('date').value.split('-').map(Number),t=new Date(y,m-1,d);
  dateShow.innerHTML='';if(!y)return dateShow.append(el('b','','Date'));
  dateShow.append(el('b','',`${d}-${t.toLocaleString('en-GB',{month:'short'}).slice(0,3)}-${String(y).slice(2)}`),el('div','',t.toLocaleDateString('en-GB',{weekday:'long'})));
};
dateShow.onclick=()=>{dateShow.hidden=true;dateLabel.hidden=false;dateLabel.querySelector('input:not(#date)').focus()};
dateLabel.addEventListener('focusout',()=>setTimeout(()=>{if(!dateLabel.contains(document.activeElement)){dateLabel.hidden=true;dateShow.hidden=false;showDate()}},200));
function taxLines(){
  taxes.innerHTML='';roundLine.innerHTML='';const items=S.items.filter(used);if(!items.length)return;
  const c=compute({...draft(),items},cfg);
  for(const [name,v] of Object.entries(c.taxes||{})){const l=el('div');l.append(el('i','',name||'GST'),el('span','',num(v).toFixed(2)));taxes.append(l)}
  if(c.noGst.length)taxes.append(el('div','nogst','No GST rate in Tally, no tax added: '+c.noGst.join(', ')));
  if(c.round)roundLine.append(el('i','','Round Off'),el('span','',(c.round>0?'+':'')+c.round.toFixed(2)));
  $('total').textContent=c.total.toFixed(2);
}
// Exp on bill
const expTop=el('div'),expLow=el('div'),expAdd=button('+ Exp on bill',()=>{(S.exp=S.exp||[]).push({ledger:'',amount:'',withGst:true,gst:''});drawExp()},'sec');
expAdd.type='button';taxes.before(expTop);const roundLine=el('div');roundLine.id='roundline';roundLine.style.cssText='display:flex;justify-content:space-between;padding:2px 4px';taxes.after(expLow,roundLine,expAdd);
function drawExp(){
  expTop.innerHTML=expLow.innerHTML='';
  const names=expNames();
  for(const e of S.exp||[]){
    const row=el('div');row.className='exprow';row.e=e;row.style.cssText='display:flex;gap:4px;align-items:center;padding:3px 4px;border-bottom:1px solid #ccc';
    const led=el('select'),amt=el('input'),mode=el('button','',e.withGst?'With GST':'Without GST'),pct=el('input'),del=el('button','','✕');
    for(const n of ['',...new Set(e.ledger?[e.ledger,...names]:names)]){const o=el('option','',n||'Exp ledger');o.value=n;led.append(o)}
    led.value=e.ledger;led.style.cssText='flex:1;min-width:0;width:auto;margin:0;padding:4px;font-size:13px';
    for(const [i,w,ph,k] of [[amt,70,'Amount','amount'],[pct,44,'Auto %','gst']]){i.type='number';i.step='any';i.inputMode='decimal';i.placeholder=ph==='Amount'?ph:'Auto';i.setAttribute('aria-label',ph);i.value=e[k]??'';i.style.cssText=`width:${w}px;flex:none;text-align:right`;i.oninput=()=>{e[k]=i.value;showTotal()}}
    for(const b of [mode,del]){b.type='button';b.style.cssText='width:auto;flex:none;min-height:0;margin:0;padding:4px 6px;font-size:11px'}
    pct.style.visibility=e.withGst?'':'hidden';
    let touched=false;led.onpointerdown=()=>touched=true;
    led.onchange=()=>{e.ledger=led.value;showTotal();if(touched&&led.value)go(e.withGst?pct:amt)};
    mode.onclick=()=>{e.withGst=!e.withGst;drawExp()};
    del.onclick=()=>{S.exp.splice(S.exp.indexOf(e),1);drawExp()};
    row.append(led,mode,pct,amt,del);(e.withGst?expTop:expLow).append(row);expBox(led);
  }
  showTotal();
}
const listItems=list;list=function(){listItems();drawExp()};
function fillSheet(){
  const [key,label]=LEDGER_OF[S.type]||['sales','Sales ledger'];
  company.textContent=cfg.company;tsTag.textContent=S.type;ledLabel.textContent=label+' :';ledName.textContent=cfg[key]||'Tap to choose';
  ledName.onclick=()=>{cfg[key]='';missing([key])};
  narrBox.value=transcript;showDate();balance(parseParties(cfg.parties)[num($('party').value)]?.name||'',partyBal);balance(cfg[key]||'',ledBal);
  const two=$('freight').closest('.two');two.hidden=true;
}
$('party').addEventListener('change',fillSheet);
const showTally=show;show=n=>{showTally(n);if(n===2||n===3){fillSheet();showTotal()}};
const tcss=el('style');tcss.textContent=`
#tsheet{margin:0 -10px 8px;background:#f3ffe9;color:#000;font-size:13px;border:1px solid #8ac0e6}
#tsheet label{color:#000;font-size:13px;font-weight:400}#tsheet input{background:transparent;color:#000;border:0;border-radius:0;margin:0;padding:3px 4px;font-size:13px}
#tsheet input:focus{background:#ffe6b0;outline:1px solid #1c8ad1}
.tbar{display:flex;gap:6px;align-items:center;background:#8ac0e6;padding:2px 5px;font-size:11px;font-weight:700}.tbar b{flex:1;text-align:center;overflow:hidden;white-space:nowrap}.tbar button{width:auto;min-height:0;margin:0;padding:0 4px;background:none;color:#000}
.ttop{display:flex;gap:6px;padding:6px 4px 0;align-items:flex-start}.ttag{background:#2a67b1;color:#fff;padding:1px 10px;min-width:74px;text-align:center}#tsheet .tno{display:flex;align-items:center;gap:4px}.tno input{width:80px!important}.tno button{display:none}
.tdate{margin-left:auto;text-align:right;min-width:90px}.tdate button{display:none}.tdate input{padding:3px!important;width:90px!important;text-align:right}.tdate span{margin:0!important}
#tsheet .tline{display:flex;gap:6px;align-items:center;padding:1px 4px;margin:0}.tline>span:not(.tled),.tline>input{flex:1}.tled{font-weight:700;cursor:pointer}.tbal{display:block;color:#777;font-size:12px;padding:0 4px}
#tsheet #bill{padding:0 4px}#tsheet #bill input{border-bottom:1px solid #ccc}
#tsheet .gh{color:#000;font-size:12px;border-top:2px solid #bbb;border-bottom:1px solid #bbb;padding:3px 4px;margin-top:4px}
#tsheet .gh span:nth-child(2),#tsheet .gh span:nth-child(3),#tsheet .gh span:nth-child(5){text-align:right}
.tlines{min-height:42vh;padding:0 4px}#tsheet .gl>div{border:0}#tsheet .gl input{font-weight:700;border-radius:0}#tsheet .gl input[data-f=qty],#tsheet .gl input[data-f=rate]{text-align:right}
#tsheet .gl input:focus{background:#ffe6b0!important;outline:1px solid #1c8ad1!important}#tsheet .gl small{font-weight:700;font-size:13px}
#tsheet .gl input[data-f=gst],#tsheet .gl input[data-f=disc]{display:none}#tsheet .ng input[data-f=gst],#tsheet .nd input[data-f=disc]{display:block;grid-row:2}
#tsheet .ng input[data-f=gst]{grid-column:2}#tsheet .nd input[data-f=disc]{grid-column:3}
#tsheet .gl input[data-f=gst]::placeholder{color:#b42318}
#tsheet .sg{background:#fff;border:0}#tsheet .sg button{color:#000}
.ttax div{display:flex;justify-content:space-between;padding:2px 0 2px 12px;font-weight:700}
#tsheet .two{padding-top:6px}
.tfoot{display:flex;align-items:flex-end;gap:8px;padding:8px 4px}#tsheet .tfoot .tline{flex:1;padding:0}#tsheet #total{margin:0;min-width:110px;text-align:right;font-size:14px;color:#000;border-top:1px solid #bbb;border-bottom:3px double #bbb;padding:2px 0}
.tact{background:none!important;border:0!important;padding:0!important}`;
document.head.append(tcss);
tcss.textContent+=`
#tsheet .tline button{top:0!important;bottom:0!important;width:30px!important;visibility:hidden}#tsheet .tline:focus-within button{visibility:visible}
#tsheet .tline>span.tledlabel{flex:none}#tsheet .tno input{border:1px solid #1c8ad1;height:20px}`;
ledLabel.className='tledlabel';
// an item without GST in Tally shows its GST box only while you are on that row
grid.addEventListener('focusout',e=>{const row=e.target.closest('.gl')?.parentNode;if(!row)return;setTimeout(()=>{const g=row.querySelector('[data-f=gst]');if(!row.contains(document.activeElement)&&g.value!==''&&!(cfg.myGst||{})[row.querySelector('[data-f=name]').value])row.classList.remove('ng')},250)});
grid.addEventListener('focusin',e=>{const row=e.target.closest('.gl')?.parentNode,name=row?.querySelector('[data-f=name]').value;const m=parseItems(cfg.items).find(x=>x.name===name);if(m&&String(m.gst??'')==='')row.classList.add('ng')});
// Voucher screen like TallyPrime: full screen, same colours in light and dark mode
tcss.textContent+=`
#tsheet{--ink:#000;--mut:#666;--line:#bbb;--bg:#fff;--card:#f3ffe9;--pri:#1c8ad1;color:#000;color-scheme:light;display:flex;flex-direction:column;min-height:calc(100vh - 130px);margin:0 0 6px}
.tbar{font-size:12px;padding:3px 6px}
.ttag{min-width:90px}
#tsheet .tno input{background:#ffe6b0;width:100px!important;height:22px}
.tdate b{font-size:13px}
.tbal{font-style:italic;font-size:11px}
#tsheet .gh{font-size:12px;border-top:2px solid #bbb;margin-top:6px}
.tlines{flex:1;min-height:30vh}
.tfoot{margin-top:auto}
#tsheet #total{min-height:20px}
body.vch{padding-bottom:0;background:#f3ffe9;color:#000}
body.vch header,body.vch nav,body.vch #tstat{display:none}
body.vch main{max-width:none;padding:env(safe-area-inset-top,0px) 0 calc(8px + env(safe-area-inset-bottom,0px))}
body.vch #tsheet{border:0}
body.vch #msg:not(:empty){background:#fff;color:#000;margin:4px}
body.vch #s3 .card{margin:0}
body.vch #s3>.card>button{width:calc(100% - 12px);margin:3px 6px;border-radius:4px;min-height:42px}
body.vch #s3>.card>button.ok{background:#2a67b1;color:#fff}
body.vch #s3>.card>button.sec{color:#000;border-color:#8ac0e6}`;
const s3=$('s3'),fullScreen=()=>document.body.classList.toggle('vch',!s3.hidden);
new MutationObserver(fullScreen).observe(s3,{attributes:true,attributeFilter:['hidden']});fullScreen();
widen(-1); // set the five columns before the first cell is touched
tcss.textContent+=`
.tbar b{text-overflow:ellipsis}
body.vch #s3 .card>.back{display:none}`;
// Own colour theme: one colour per voucher type, white sheet
tcss.textContent+=`
body[data-type=Purchase]{--pri:#5b3fb5}
#tsheet{--pri:inherit;--card:#fff;background:#fff}
body.vch,body.vch #tsheet{background:#fff}
.tbar{background:var(--pri);color:#fff}#tsheet .tbar button{color:#fff}
.ttag{background:var(--pri);border-radius:99px}
#tsheet .tno input{background:#f1f3f5;border-color:var(--pri)}
.tdate b{color:var(--pri)}
#tsheet .gh{background:#f1f3f5;border-color:var(--pri);color:var(--pri)}
#tsheet input:focus,#tsheet .gl input:focus{background:color-mix(in srgb,var(--pri) 14%,#fff)!important;outline-color:var(--pri)!important;color:#111!important}
#tsheet #total{color:var(--pri);border-color:var(--pri)}
body.vch #s3>.card>button.ok{background:var(--pri)}
body.vch #s3>.card>button.sec{border-color:var(--pri);color:var(--pri)}`;
// Own heading and labels
const ownHead=fillSheet;fillSheet=()=>{ownHead();bar1.firstChild.textContent='New '+S.type.replace('Sales','Sale')};
relabel(partyLabel,'Party');

// Receipt, Payment, Contra and Journal on the same voucher sheet (same inputs, only rearranged)
sheet.classList.add('ts');
const vsheets={};
function makeSheet(secId,typeId,dateId){
  const sec=$(secId),box=el('div','ts'),bar=el('div','tbar'),title=el('span'),comp=el('b'),top=el('div','ttop'),dbox=el('div','tdate'),dshow=el('div'),dlabel=$(dateId).closest('label'),type=$(typeId),typeLabel=type.closest('label');
  bar.append(title,comp,button('✕',()=>reset()));type.className='ttag';relabel(dlabel,'');dlabel.hidden=true;dbox.append(dshow,dlabel);top.append(type,dbox);
  typeLabel.remove();sec.querySelector('h2').remove();box.append(bar,top);sec.prepend(box);sec.classList.add('tact');
  const date=()=>{
    const [y,m,d]=$(dateId).value.split('-').map(Number),t=new Date(y,m-1,d);
    dshow.innerHTML='';if(!y)return dshow.append(el('b','','Date'));
    dshow.append(el('b','',`${d}-${t.toLocaleString('en-GB',{month:'short'}).slice(0,3)}-${String(y).slice(2)}`),el('div','',t.toLocaleDateString('en-GB',{weekday:'long'})));
  };
  dshow.onclick=()=>{dshow.hidden=true;dlabel.hidden=false;dlabel.querySelector('input:not([type=text][id])').focus()};
  dlabel.addEventListener('focusout',()=>setTimeout(()=>{if(!dlabel.contains(document.activeElement)){dlabel.hidden=true;dshow.hidden=false;date()}},200));
  return vsheets[secId]={box,type,head(){title.textContent='New '+type.value;comp.textContent=cfg.company;document.body.dataset.type=type.value;date()}};
}
const line=(label,text,cls)=>{relabel(label,text);label.className='tline '+(cls||'');return label};
const tableHead=(...cols)=>{const h=el('div','vrow vhead');cols.forEach(c=>h.append(el('span','',c)));return h};
const footer=noteLabel=>{const f=el('div','tfoot'),tot=el('div','ttot');f.append(line(noteLabel,'Note'),tot);return[f,tot]};
const amountText=id=>{const v=num($(id).value);return v>0?v.toFixed(2):''};

// Receipt / Payment
const mv=makeSheet('money','mtype','mdate');
const acLine=el('div','tline'),acName=el('span','tled'),acBal=el('i','tbal'),mBal=el('i','tbal');
const modeSel=$('mmode'),modeLabel=modeSel.closest('label');acLine.append(el('span','tledlabel','Account:'),modeSel,acName);modeLabel.remove();
const pLabel=$('mparty').closest('label'),pDrop=pLabel.nextElementSibling;line(pLabel,'');
const amtLabel=line($('mamt').closest('label'),''),mRow=el('div','vrow');$('mamt').placeholder='0.00';mRow.append(pLabel,amtLabel);
const mBody=el('div','tlines');mBody.append(mRow,pDrop,mBal,line($('mref').closest('label'),'Against bill no.'));
const [mFoot,mTot]=footer($('mnote').closest('label'));
mv.box.append(acLine,acBal,tableHead('Particulars','Amount'),mBody,mFoot);
const fillMoney=()=>{
  mv.head();const key=$('mmode').value==='Bank'?'bank':'cash';
  acName.textContent=cfg[key]||'Tap to choose';
  acName.onclick=()=>{if(!(cfg.ledgers||[]).length)return say('Connect to Tally first to load ledgers');const i=document.createElement('input');pick(i,()=>{setCfg(key,i.value);store('cfg',cfg);fillMoney()})};
  balance(cfg[key]||'',acBal);balance(parseParties(cfg.parties)[num($('mparty').value)]?.name||'',mBal);mTot.textContent=amountText('mamt');
};

// Contra / Journal
const jvs=makeSheet('jv','jtype','jdate'),jBody=el('div','tlines');
const ledgerRow=(side,id,amount)=>{
  const label=$(id).closest('label'),choose=label.nextElementSibling,row=el('div','vrow jrow'),bal=el('i','tbal');
  line(label,'');$(id).placeholder=side==='Dr'?'Debit ledger':'Credit ledger';choose.textContent='Choose from Tally';choose.classList.add('vpick');
  row.append(el('b','',side),label,amount);jBody.append(row,choose,bal);return bal;
};
const jAmt=line($('jamt').closest('label'),''),crAmt=el('span','vamt');$('jamt').placeholder='0.00';
const drBal=ledgerRow('Dr','jdr',jAmt),crBal=ledgerRow('Cr','jcr',crAmt);
const [jFoot,jTot]=footer($('jnote').closest('label'));
jvs.box.append(tableHead('Particulars','Amount'),jBody,jFoot);
const fillJournal=()=>{jvs.head();balance($('jdr').value,drBal);balance($('jcr').value,crBal);jTot.textContent=crAmt.textContent=amountText('jamt')};

for(const id of ['mtype','mmode','mparty'])$(id).addEventListener('change',fillMoney);
for(const id of ['mamt','mdate'])$(id).addEventListener('input',()=>{mTot.textContent=amountText('mamt')});
$('jtype').addEventListener('change',fillJournal);
for(const id of ['jdr','jcr'])$(id).addEventListener('change',fillJournal);
$('jamt').addEventListener('input',()=>{jTot.textContent=crAmt.textContent=amountText('jamt')});

// full screen for every voucher
const vchScreens=[s3,$('money'),$('jv')];
const allFull=()=>{
  const on=vchScreens.some(x=>!x.hidden);document.body.classList.toggle('vch',on);
  if(!$('money').hidden)fillMoney();else if(!$('jv').hidden)fillJournal();else if(!on)document.body.dataset.type=S.type;
};
const vwatch=new MutationObserver(allFull);vchScreens.forEach(x=>vwatch.observe(x,{attributes:true,attributeFilter:['hidden']}));

tcss.textContent=tcss.textContent.replaceAll('#tsheet',':is(#tsheet,.ts)').replaceAll('body.vch #s3','body.vch :is(#s3,#money,#jv)')+`
body[data-type=Receipt]{--pri:#0b7285}body[data-type=Payment]{--pri:#b0413e}body[data-type=Contra]{--pri:#5f6b1f}body[data-type=Journal]{--pri:#46505c}
body.vch :is(#money,#jv){margin:0;padding:0;border:0}
body.vch :is(#money,#jv)>button{width:calc(100% - 12px);margin:3px 6px;border-radius:4px;min-height:42px}
body.vch #mpost,body.vch #jsave{background:var(--pri);color:#fff}
body.vch #msave{background:#fff;color:var(--pri);border:1px solid var(--pri)}
.ts select.ttag{width:auto;margin:0;border:0;color:#fff!important;background:var(--pri)!important;font-weight:700;padding:5px 12px}
.ts select.ttag option{color:#000;background:#fff}
#mmode{width:auto;margin:0;flex:none;font-weight:700}
.vrow{display:grid;grid-template-columns:minmax(0,1fr) 130px;gap:4px;align-items:center;padding:2px 4px;border-bottom:1px solid #ddd}
.vrow.jrow{grid-template-columns:24px minmax(0,1fr) 110px}
.vrow.vhead{margin:8px 6px 0;padding:6px 4px;font-size:12px;font-weight:700;color:var(--pri);background:#f1f3f5;border-top:2px solid var(--pri)}
.vhead span:last-child,.vamt,.vrow input[type=number]{text-align:right}
.vrow.jrow.vrow{border-bottom:0}.vamt{font-weight:700;padding-right:4px}
.ts .vrow .tline{padding:0;min-width:0}.ts .vrow input{font-weight:700}
.ts .vrow .tline:not(:focus-within) input{padding-right:4px!important}
.ts .vpick{display:block;width:auto;min-height:0;margin:0 0 0 28px;padding:2px 8px;border:0;background:none;color:var(--pri);font-size:11px;text-decoration:underline}
.ts .ttot{min-width:110px;min-height:20px;text-align:right;font-weight:700;font-size:22px;color:var(--pri);border-bottom:3px double var(--pri)}`;
tcss.textContent+=`
:is(#tsheet,.ts) select#mmode{width:auto;margin:0;padding:2px 4px;border:1px solid var(--line);border-radius:6px;font-size:13px}
:is(#tsheet,.ts) input#mref{border-bottom:1px solid #ccc}
.vrow{grid-template-columns:minmax(0,1fr) 140px}.vrow.jrow{grid-template-columns:24px minmax(0,1fr) 130px}
.ts .vrow input[type=number]{-moz-appearance:textfield;appearance:textfield}.ts .vrow input::-webkit-inner-spin-button{display:none}`;
$('mref').placeholder='optional';
allFull();

// Keyboard: Enter / → next field, Backspace previous field, function keys open any voucher
const SHORTCUTS=[['F8','Sales','Sale'],['F9','Purchase','Purchase'],['Alt+F5','Debit Note','Debit Note'],['Alt+F6','Credit Note','Credit Note'],['Ctrl+F8','Sales Order','Sales Order'],['Ctrl+F9','Purchase Order','Purchase Order'],['F6','Receipt','Receipt'],['F5','Payment','Payment'],['F4','Contra','Contra'],['F7','Journal','Journal']];
const screenNow=()=>vchScreens.find(x=>!x.hidden);
const fieldsOf=s=>[...s.querySelectorAll('input,select')].filter(x=>x.offsetParent&&!x.readOnly&&x.type!=='checkbox'&&!blankCell(x));
function openVoucher(t,keyboard){
  if(busy||!$('modal').hidden)return;
  $('picker').hidden=true;$('lview').hidden=true;$('iview').hidden=true;document.querySelector('#mform')?.setAttribute('hidden','');drawer(false);closePad();document.activeElement?.blur?.();
  let first;
  if(TYPES.includes(t)){
    if(step===5)reset();if(S.type!==t)transcript='';choose(t);list();first=$('fparty');
  }else if(t==='Receipt'||t==='Payment'){
    if($('money').hidden)money();$('mtype').value=t;$('mtype').dispatchEvent(new Event('change'));first=$('fmparty');
  }else{
    if($('jv').hidden)journal();$('jtype').value=t;$('jtype').dispatchEvent(new Event('change'));first=$('jdr');
  }
  if(keyboard)setTimeout(()=>go(first),30);
}
const strips=[sheet,mv.box,jvs.box].map(box=>{
  const strip=el('div','vkeys');
  for(const [key,type,name] of SHORTCUTS){const b=button('',()=>openVoucher(type));b.type='button';b.tabIndex=-1;b.dataset.v=type;b.append(el('small','',key),name);strip.append(b)}
  box.querySelector('.tbar').after(strip);return strip;
});
const markStrip=()=>strips.forEach(s=>[...s.children].forEach(b=>{const on=b.dataset.v===document.body.dataset.type;b.classList.toggle('on',on);if(on&&s.offsetParent)s.scrollLeft=b.offsetLeft-s.clientWidth/2+b.offsetWidth/2}));
new MutationObserver(markStrip).observe(document.body,{attributes:true,attributeFilter:['data-type','class']});
for(const b of document.querySelectorAll('#drawer [data-go]')){
  const id={navmoney:'F6 / F5',navjv:'F4 / F7'}[b.dataset.go]||SHORTCUTS.find(x=>x[1]===b.dataset.go)?.[0];
  if(id){const k=el('small','',id);k.style.cssText='float:right;opacity:.6';b.append(k)}
}

let arrived=null,tapped=false;
document.addEventListener('pointerdown',()=>{tapped=true;arrived=null},true);
document.addEventListener('focusin',e=>{arrived=tapped?null:e.target;tapped=false},true);
document.addEventListener('input',()=>{arrived=null},true);
function moveFrom(cur,d){
  const s=screenNow();if(!s)return;
  const a=fieldsOf(s),i=a.indexOf(cur);
  if(i<0){if(d<0&&a.length)go(a[a.length-1]);return} // from a button: back to the last field
  const next=a[i+d];
  if(next)return go(next);
  if(d>0)(s===s3?postNow:s===$('money')?$('mpost'):$('jsave')).focus();
}
window.addEventListener('keydown',e=>{
  const key=(e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+e.key,hit=SHORTCUTS.find(x=>x[0]===key);
  if(hit){e.preventDefault();e.stopPropagation();return openVoucher(hit[1],true)}
  if(!$('modal').hidden||!$('picker').hidden||!$('lview').hidden||!$('iview').hidden||!!document.querySelector('#mform:not([hidden])')||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
  const s=screenNow(),t=e.target;if(!s)return;
  if(e.repeat&&e.key==='Enter'){e.preventDefault();e.stopPropagation();return} // a held key moves only once
  if(e.key==='F2'){e.preventDefault();s.querySelector('.tdate>div:first-child')?.click();return}
  if(!s.contains(t))return;
  const field=t.matches('input,select'),stop=()=>{e.preventDefault();e.stopPropagation()};
  if(e.key==='Backspace'){
    const start=field&&t.tagName==='INPUT'?t.selectionStart:null;
    if(!field||t.tagName==='SELECT'||t.value===''||arrived===t||(start===0&&t.selectionEnd===0)){stop();moveFrom(t,-1)}
    return;
  }
  const arrow=e.key==='ArrowRight';
  if(!field||(e.key!=='Enter'&&!arrow)){if(e.key.startsWith('Arrow')||e.key==='Delete')arrived=null;return}
  if(arrow&&t.tagName==='INPUT'&&arrived!==t&&t.selectionStart!==null&&!(t.selectionStart===t.value.length&&t.selectionEnd===t.value.length))return;
  const hl=listOf(t)?.querySelector('button.hl');
  if(hl){stop();hl.click();if(!t.closest('.gl'))moveFrom(t,1);return} // the highlighted name
  if(t.closest('.gl')){
    if(t.dataset.f==='name'&&!t.value.trim()){stop();return goExp()} // items finished
    if(arrow){stop();t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))}
    return; // the item grid has its own Enter rules
  }
  stop();
  if(t.closest('.exprow'))return nextExp(t);
  if(t.id==='fparty'||t.id==='fmparty'){
    const sel=$(t.id==='fparty'?'party':'mparty');
    if(!sel.value&&t.value.trim()){
      const first=(t.id==='fparty'?partyDrop:pDrop).querySelector('button');
      if(!first)return say('No party found');
      first.click();
    }
  }
  moveFrom(t,1);
},true);

tcss.textContent+=`
.vkeys{display:flex;gap:4px;overflow-x:auto;padding:4px;border-bottom:1px solid #ddd;scrollbar-width:none;flex:none}
.ts .vkeys button,:is(#tsheet,.ts) .vkeys button{flex:none;width:auto;min-height:0;margin:0;padding:3px 9px;border:1px solid #ccc;border-radius:8px;background:#fff;color:#222;font-size:12px;line-height:1.2}
.vkeys small{display:block;font-size:9px;font-weight:400;color:#777}
:is(#tsheet,.ts) .vkeys button.on{border-color:var(--pri);color:var(--pri);background:#f1f3f5}
body.vch button:focus-visible{outline:3px solid #111}`;
markStrip();

// Cursor in order: items -> Exp on bill -> narration
function goExp(){
  if(!(S.exp||[]).length){S.exp=[{ledger:'',amount:'',withGst:true,gst:''}];drawExp()}
  go(document.querySelector('.exprow .explbox'));
}
function nextExp(t){
  const row=t.closest('.exprow'),e=row.e,sel=row.querySelector('.explbox'),[pct,amt]=row.querySelectorAll('input[type=number]');
  if(t===sel)sel._take();
  if(!e.ledger&&!String(e.amount??'')){S.exp.splice(S.exp.indexOf(e),1);drawExp();return go(narrBox)}
  if(t===sel)return go(e.withGst?pct:amt);
  if(t===pct)return go(amt);
  if(!e.ledger){say('Choose the expense ledger');return go(sel)}
  const rows=[...document.querySelectorAll('.exprow')],next=rows[rows.indexOf(row)+1];
  if(next)return go(next.querySelector('.explbox'));
  const fresh={ledger:'',amount:'',withGst:true,gst:''};S.exp.push(fresh);drawExp();
  go([...document.querySelectorAll('.exprow')].find(r=>r.e===fresh).querySelector('.explbox'));
}

// Press and hold a name to see its master details (view only)
const mview=el('div');mview.id='mview';mview.hidden=true;
mview.style.cssText='position:fixed;inset:0;z-index:20;background:var(--bg);color:var(--ink);overflow:auto;padding:16px';document.body.append(mview);
async function showMaster(type,name){
  if(!name)return;document.activeElement?.blur?.();
  const info=el('div'),note=el('p','','Loading from Tally...'),close=button('Close',()=>mview.hidden=true,'sec');
  mview.innerHTML='';mview.append(el('small','',(type==='StockItem'?'Item':type)+' (view only)'),el('h2','',name),info,note,close);mview.hidden=false;mview.dataset.of=type+name;
  const line=(k,v,group)=>{if(!v)return;const d=el('div');d.style.cssText='display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--line)';
    const x=el('b','',v);d.append(el('span','',k),x);if(group&&!/primary/i.test(v)){x.style.textDecoration='underline';d.onclick=()=>showMaster(group,v)}info.append(d)};
  const up=type==='StockItem'?'StockGroup':'Group';
  const saved=()=>{
    if(type==='Ledger')line('Under',(cfg.ledgers||[]).find(l=>l[0]===name)?.[1],up);
    if(type==='Group')line('Under',(cfg.groups||[]).find(g=>g[0]===name)?.[1],up);
    if(type==='StockItem'){const i=parseItems(cfg.items).find(x=>x.name===name);if(i){line('Unit',i.unit);line('GST %',i.gst);line('HSN',i.hsn)}}
  };
  try{
    if(name.includes('"'))throw 0;
    const f={Ledger:'NAME,PARENT,OPENINGBALANCE,CLOSINGBALANCE,PARTYGSTIN,LEDSTATENAME,ISBILLWISEON,GSTDUTYHEAD,LEDGERMOBILE,LEDMAILINGDETAILS.*,LEDGSTREGDETAILS.*',StockItem:'NAME,PARENT,BASEUNITS,OPENINGBALANCE,CLOSINGBALANCE,GSTDETAILS.*,HSNDETAILS.*'}[type]||'NAME,PARENT';
    const e=(await query(type,f,'','','',`$Name = "${name}"`)).find(x=>x.getAttribute('NAME')===name);
    if(mview.dataset.of!==type+name)return;
    if(!e)throw 0;
    const money=v=>{const n=parseFloat(v);return isNaN(n)||!n?'':Math.abs(n).toFixed(2)+(n<0?' Dr':' Cr')};
    line('Under',val(e,'PARENT'),up);
    if(type==='Ledger'){line('State',val(e,'LEDSTATENAME','STATE'));line('GSTIN',val(e,'PARTYGSTIN','GSTIN'));line('Mobile',val(e,'LEDGERMOBILE'));line('Bill-wise',val(e,'ISBILLWISEON'));line('Duty head',val(e,'GSTDUTYHEAD'));line('Opening balance',money(val(e,'OPENINGBALANCE')));line('Current balance',money(val(e,'CLOSINGBALANCE')))}
    if(type==='StockItem'){line('Unit',val(e,'BASEUNITS'));line('GST %',String(gstRate(e)));line('HSN',val(e,'HSNCODE'));line('Current stock',val(e,'CLOSINGBALANCE'))}
    note.textContent='';
  }catch(x){if(mview.dataset.of===type+name){info.innerHTML='';saved();note.textContent='Could not read from Tally, showing saved details.'}}
}
function masterAt(t){
  const party=id=>parseParties(cfg.parties)[num($(id).value)]?.name,ledger=n=>n&&['Ledger',n];
  let x;
  if((x=t.closest('.gl input[data-f=name]')))return x.value.trim()&&['StockItem',x.value.trim()];
  if((x=t.closest('.exprow')))return ledger(x.e.ledger);
  if(t.closest('#fparty,#party'))return ledger(party('party'));
  if(t.closest('#fmparty,#mparty'))return ledger(party('mparty'));
  if(t.closest('.tled'))return ledger(t.textContent!=='Tap to choose'&&t.textContent);
  if(t.closest('#roundline'))return ledger(cfg.roundLedger);
  if((x=t.closest('.ttax>div:not(.nogst)')))return ledger(x.querySelector('i').textContent);
  if((x=t.closest('#jdr,#jcr')))return ledger(x.tagName==='SELECT'?x.options[x.selectedIndex]?.value&&x.options[x.selectedIndex].text:x.value);
  if((x=t.closest('#llist>h3')))return ['Group',x.dataset.name];
  if((x=t.closest('#llist>div')))return ledger(x.textContent);
}
let holdT=0,holdAt=null,held=false;
document.addEventListener('pointerdown',e=>{
  clearTimeout(holdT);held=false;holdAt=e;const m=masterAt(e.target);
  if(m)holdT=setTimeout(()=>{held=true;showMaster(...m)},600);
},true);
document.addEventListener('pointermove',e=>{if(holdAt&&Math.hypot(e.clientX-holdAt.clientX,e.clientY-holdAt.clientY)>10)clearTimeout(holdT)},true);
for(const n of ['pointerup','pointercancel','scroll'])document.addEventListener(n,()=>clearTimeout(holdT),true);
// after a long press, the lift of the finger must not open a list or keyboard
for(const n of ['touchend','click','contextmenu'])document.addEventListener(n,e=>{if(held&&!mview.contains(e.target)){e.preventDefault();e.stopPropagation();if(n==='click')held=false}},{capture:true,passive:false});
const backM=window.goBack;window.goBack=()=>{if(!mview.hidden)mview.hidden=true;else backM()};

// Party / item list: as wide as its names, ↑ ↓ to choose, Enter to take
const partyBoxes=['fparty','fmparty'],drops=[partyDrop,pDrop];drops.forEach(d=>d.classList.add('pdrop'));
function listOf(t){
  const i=partyBoxes.indexOf(t.id);if(i>=0)return drops[i];
  return t.dataset?.f==='name'&&sugg.isConnected&&sugg.previousSibling===t.parentNode?sugg:null;
}
function mark(list,i){
  const a=[...list.querySelectorAll('button')];a.forEach(b=>b.classList.remove('hl'));
  if(!a.length)return;const b=a[(i+a.length)%a.length];b.classList.add('hl');b.scrollIntoView?.({block:'nearest'});
}
window.addEventListener('keydown',e=>{
  if((e.key!=='ArrowDown'&&e.key!=='ArrowUp')||e.ctrlKey||e.altKey)return;
  const t=e.target,isName=t.dataset?.f==='name';if(!partyBoxes.includes(t.id)&&!isName)return;
  e.preventDefault();
  if(!listOf(t)?.querySelector('button'))t.onfocus?.(); // closed list: open it again
  const list=listOf(t);if(!list)return;
  const a=[...list.querySelectorAll('button')],i=a.findIndex(b=>b.classList.contains('hl'));
  mark(list,e.key==='ArrowDown'?i+1:(i<0?a.length-1:i-1));
},true);
// while typing, the first match is ready for Enter
document.addEventListener('input',e=>{const list=e.target.value?.trim()&&listOf(e.target);if(list)mark(list,0)});
tcss.textContent+=`
:is(#tsheet,.ts) .pdrop,:is(#tsheet,.ts) .sg{width:max-content!important;min-width:180px;max-width:calc(100% - 8px);max-height:240px;overflow:auto;background:#fff;border:1px solid var(--pri);border-radius:8px;box-shadow:0 6px 16px #0003}
:is(#tsheet,.ts) .pdrop:empty,:is(#tsheet,.ts) .sg:empty{display:none}
:is(#tsheet,.ts) .pdrop{margin:0 4px}
.vrow+.pdrop{margin-top:2px!important}
:is(#tsheet,.ts) .pdrop button,:is(#tsheet,.ts) .sg button{display:block;width:100%;min-height:0;margin:0;padding:9px 14px;border:0;border-radius:0;background:#fff;color:#111;text-align:left;font-size:13px;font-weight:500}
:is(#tsheet,.ts) .pdrop button.hl,:is(#tsheet,.ts) .sg button.hl{background:var(--pri)!important;color:#fff!important}`;

// The cursor never rests in Qty / Rate of a row that has no item yet (phone "Next" keys can jump two boxes)
function blankCell(x){const row=x.dataset?.f&&x.dataset.f!=='name'&&x.closest('.gl');return !!row&&!row.querySelector('[data-f=name]').value.trim()}
grid.addEventListener('focusin',e=>{
  const t=e.target;if(!t.dataset.f)return;
  t.enterKeyHint='enter'; // ask the phone keyboard for a real Enter, not its own "Next"
  if(blankCell(t))go(t.closest('.gl').querySelector('[data-f=name]'));
});


// GST % of a stock item or stock group from Tally's own details; '' when it has none (then the group above is asked)
function gstRate(e){
  const day=today().replace(/-/g,''),lists=all(e,'GSTDETAILS.LIST').filter(x=>(val(x,'APPLICABLEFROM')||'0')<=day)
    .sort((a,b)=>(val(a,'APPLICABLEFROM')||'0').localeCompare(val(b,'APPLICABLEFROM')||'0'));
  const d=lists.pop();if(!d)return'';
  if(/exempt|nil|non.?gst/i.test(val(d,'TAXABILITY')))return 0;
  const state=all(d,'STATEWISEDETAILS.LIST')[0]||d,rate=head=>{
    const r=all(state,'RATEDETAILS.LIST').find(x=>head.test(val(x,'GSTRATEDUTYHEAD')));
    const v=r?parseFloat(val(r,'GSTRATE')):NaN;return isNaN(v)?null:v;
  };
  const igst=rate(/^(igst|integrated tax)$/i),cgst=rate(/^(cgst|central tax)$/i);
  if(igst===null&&cgst===null)return'';
  return igst??cgst*2;
}
tcss.textContent+=`
:is(#tsheet,.ts) .gl input[data-f=gst]{display:none!important}
:is(#tsheet,.ts) .ng .gl::after{content:none}
.ttax .nogst{display:block;color:#b42318;font-size:11px}`;

// Very light theme-coloured background, and live date and time in the top bar
const light=el('style'),TINT={'':'#eef4fc',Sales:'#eef9f4',Purchase:'#f4f1fd','Debit Note':'#fdf6ec','Credit Note':'#fbf0f7',Receipt:'#edf8fa',Payment:'#fdf1f0',Contra:'#f6f8ea',Journal:'#f2f4f6'};
light.textContent=Object.entries(TINT).map(([t,c])=>`body${t?`[data-type="${t}"]`:''}{--tint:${c}}`).join('')+
`body.vch,body.vch #tsheet,body.vch .ts{background:var(--tint)}body.vch .ts{--card:var(--tint)}
body.vch #money,body.vch #jv,body.vch #money>:not(button),body.vch #jv>:not(button){background-color:var(--tint)!important}
@media(prefers-color-scheme:light){:root:not([data-theme=dark]) body{background:var(--tint);--bg:var(--tint)}}
.clock{font-size:11px;font-weight:600;line-height:1.3;text-align:right;white-space:pre;flex:none}header .clock{margin-left:auto;padding-right:8px;font-size:12px}
@media print{body,body.vch{background:#fff!important}}`;
document.head.append(light);
const clocks=[];
for(const bar of document.querySelectorAll('.tbar,header')){
  const c=el('span','clock');clocks.push(c);
  if(bar.tagName==='HEADER')$('title').after(c);else{const x=bar.querySelector('button');x?x.before(c):bar.append(c)}
}
const tick=()=>{const d=new Date(),a=d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}),b=d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  for(const c of clocks)c.textContent=a+'\n'+b};
tick();setInterval(tick,1000);

// Quick Bill: first screen, make any voucher by writing, scanning or speaking
const quick=el('div'),qs=el('style');quick.id='quick';quick.hidden=true;
qs.textContent=`#quick{position:fixed;inset:0;z-index:4;background:var(--tint);color:#111;display:flex;flex-direction:column;overflow:auto;color-scheme:light}
#quick .qbar{display:flex;gap:8px;align-items:center;background:var(--pri);color:#fff;padding:calc(10px + env(safe-area-inset-top,0px)) 10px 10px}#quick .qbar b{flex:1}
#quick button{width:auto;min-height:0;margin:0;padding:11px 8px;border:1px solid var(--pri);border-radius:10px;background:#fff;color:var(--pri);font-weight:700;font-size:13px}
#quick button.on{background:var(--pri);color:#fff}#quick .qbar button{padding:4px 14px;border-color:#fff;background:none;color:#fff;border-radius:99px}
#quick .qrow{display:flex;gap:6px;padding:8px;flex-wrap:wrap}#quick .qrow.three button,#quick .qrow.one button{flex:1}
#quick textarea,#quick input{margin:0 8px;width:calc(100% - 16px);background:#fff;color:#111;border:1px solid var(--pri);border-radius:10px;padding:10px}
#quick textarea{min-height:230px;flex:none;font-size:18px}#quick p{margin:6px 10px;color:#b42318}#quick .qsug{display:flex;flex-direction:column;margin:0 8px;max-height:180px;overflow:auto;flex:none}
#quick .qsug button{text-align:left;border-radius:0}#quick .qfmt{margin:6px 8px 0;padding:8px 10px;flex:none;background:#fff;border:1px dashed var(--pri);border-radius:10px;font-size:13px}#quick .qfmt b{color:var(--pri)}#quick .qfmt div{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-top:1px solid #eee}#quick .qfmt code{font-weight:700;text-align:right}@media print{#quick{display:none!important}}`;
const QT=[['Sales','Sale'],['Purchase','Purchase'],['Debit Note','Debit Note'],['Credit Note','Credit Note'],['Sales Order','Sale Order'],['Purchase Order','Pur. Order'],['Receipt','Receipt'],['Payment','Payment'],['Contra','Contra'],['Journal','Journal']];
quick.innerHTML='<div class="qbar"><b>Quick Bill</b><span class="clock"></span><button type="button">Skip ›</button></div><div class="qrow"></div><textarea aria-label="Bill"></textarea><input placeholder="Search party or item (name or code)" aria-label="Add party or item"><div class="qsug"></div><p role="status"></p><div style="flex:1"></div><div class="qrow three"></div><div class="qrow one"></div>';
document.head.append(qs);document.body.append(quick);
const [qTypes,qThree,qOne]=quick.querySelectorAll('.qrow'),qText=quick.querySelector('textarea'),qItem=quick.querySelector('input'),qSug=quick.querySelector('.qsug'),qMsg=quick.querySelector('p');
clocks.push(quick.querySelector('.clock'));tick();
let qType='Sales',writing=false;
const qBtn=(box,label,fn,html)=>{const b=el('button','',label);b.type='button';if(html)b.innerHTML=html+' '+label;b.onclick=fn;box.append(b);return b};
const qLine=t=>{qText.value=(qText.value.trim()?qText.value.trim()+'\n':'')+t};
function qPick(t){
  qType=t;quick.style.setProperty('--pri',{Sales:'#0f7b5f','Sales Order':'#0f7b5f',Purchase:'#5b3fb5','Purchase Order':'#5b3fb5','Credit Note':'#8e3b6e','Debit Note':'#9a5800',Receipt:'#0b7285',Payment:'#b0413e',Contra:'#5f6b1f',Journal:'#46505c'}[t]);quick.style.setProperty('--tint',TINT[t.replace(' Order','')]);[...qTypes.children].forEach((b,i)=>b.classList.toggle('on',QT[i][0]===t));
  qText.placeholder=isMoney(t)?'One entry per line:\nSharma Traders\n5000':'One entry per line:\nSharma Traders\nkeyboard 10 x 500\nfreight 100';
  qSug.innerHTML=qPSug.innerHTML='';qLast.clear();qParty.value=qItem.value='';
  qExtraShow(t);qPF.host.hidden=t==='Contra'||t==='Journal';qPF.row.style.justifyContent=qPF.host.hidden?'flex-end':'';qIF.row.style.display=isMoney(t)?'none':'';
  
  qFormat(t);
}
for(const [t,label] of QT)qBtn(qTypes,label,()=>qPick(t));
const qWrap=el('div');qWrap.style.cssText='display:block';qText.before(qWrap);qWrap.append(qText);
// what to write on each line, shown faintly inside the empty box
function qFormat(t){
  const c=qCodes(),pc=Object.values(c.party)[0],ic=Object.values(c.item)[0];
  const lines=t==='Contra'||t==='Journal'?['Write only the amount:','5000']
    :isMoney(t)?['One entry per line:','Sharma Traders   (party)','5000   (amount)']
    :['One entry per line:','Sharma Traders   (party)','keyboard 10 x 500   (item qty x rate)','mouse 5   (without rate)','freight 100   (expense)'];
  if(t!=='Contra'&&t!=='Journal'){
    if(pc)lines.push('Party code: '+pc);
    if(ic&&!isMoney(t))lines.push('Item code: '+ic+' 10 x 500');
  }
  qText.placeholder=lines.join('\n');
}
const qWrite=()=>{closePad();writing=true;openPad(qWrap,null)};
qBtn(qThree,'Write',qWrite,PEN);
qBtn(qThree,'Scan',()=>{writing=false;closePad();$('scan').click()},'▥');
qBtn(qThree,'Speak',()=>{writing=false;closePad();micTarget=null;voice(cfg.lang)},speakIcon);
const qPhotos=el('div');qPhotos.className='qrow three';qThree.after(qPhotos);
let qReading=false;
const qShot=fn=>{if(qReading)return;if(!cfg.gemini.trim())return qMsg.textContent='Photo reading needs a Gemini API key in Settings (press Skip, then Settings).';writing=false;closePad();qMsg.textContent='';fn()};
qBtn(qPhotos,'📷 Camera',()=>qShot(()=>Android.takePhoto()));
qBtn(qPhotos,'🖼 Gallery',()=>qShot(()=>Android.pickPhoto()));
// turn the AI answer into the same line format the user types
function qPhotoLines(p,t){
  const s=v=>String(v??'').replace(/[\r\n]+/g,' ').trim(),n=v=>{const x=s(v).replace(/[,₹\s]/g,'');return /^\d+(\.\d+)?$/.test(x)&&Number(x)>0?x:''};
  const out=[];
  if(t!=='Contra'&&t!=='Journal'&&s(p.party))out.push(s(p.party));
  if(isMoney(t)){if(n(p.amount))out.push(n(p.amount));return out}
  for(const i of Array.isArray(p.items)?p.items:[]){
    if(!s(i.name))continue;const q=n(i.qty),r=n(i.rate);
    out.push(s(i.name)+(q?' '+q+(r?' x '+r:''):r?' @'+r:''));
  }
  for(const e of Array.isArray(p.expenses)?p.expenses:[])if(s(e.name)&&n(e.amount))out.push(s(e.name)+' '+n(e.amount));
  return out;
}
async function qReadPhoto(img){
  const t=qType;qReading=true;qMsg.textContent='Reading the photo...';
  const prompt=`Read this photo of a bill or handwritten slip for a ${t} voucher. It may be in Hindi or English. Reply with JSON only:
{"party":"","amount":null,"items":[{"name":"","qty":null,"rate":null}],"expenses":[{"name":"","amount":null}]}
party is the other business or person. rate is per unit without tax. amount is the total money, for receipt or payment. expenses are only freight, labour or packing; never tax or total lines. Write names in Roman letters. Never guess: unreadable or missing means null or "".`;
  try{
    const res=await http(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`,{'Content-Type':'application/json','x-goog-api-key':cfg.gemini.trim()},JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:'image/jpeg',data:img}}]}],generationConfig:{responseMimeType:'application/json'}}));
    if(res.status!==200)throw new Error('AI error '+res.status+'. Check internet and the API key.');
    const lines=qPhotoLines(JSON.parse(JSON.parse(res.text).candidates[0].content.parts[0].text),t);
    if(t!==qType)throw new Error('Voucher type changed. Take the photo again.');
    if(!lines.length)throw new Error('Nothing could be read. Take a clearer photo.');
    qLine(lines.join('\n'));qMsg.textContent='Check every line, fill any missing quantity, then press Create Invoice.';
  }catch(e){qMsg.textContent=e.message}
  qReading=false;
}
const qPhoto=window.onPhoto;
window.onPhoto=b=>{if(quick.hidden)return qPhoto(b);if(!b)return qMsg.textContent='Could not read the photo';qReadPhoto(b)};
qBtn(qOne,'Clear',()=>{qText.value='';qMsg.textContent='';closePad()});
qBtn(qOne,'Make bill',()=>qBuild(),'').classList.add('on');
quick.querySelector('.qbar button').onclick=()=>qClose();
function openQuick(){if(busy)return;reset();qExtraReset();quick.hidden=false;qMsg.textContent='';qCodes();qPick(qType)}
function qClose(){closePad();writing=false;quick.hidden=true;document.body.dataset.type=S.type}
// party and item each have their own search box (name or code)
const qParty=el('input'),qPSug=el('div');qPSug.className='qsug qpsug';
qParty.placeholder='Party name or code';qParty.setAttribute('aria-label','Search party');qParty.style.marginBottom='0';
qItem.before(qParty,qPSug);
qItem.placeholder='Item name or code';qItem.setAttribute('aria-label','Add item');
// only one party in a bill: the chosen one replaces any party line and goes on top
function qSetParty(x){
  if(!qGoods()){qParty.value=x.name;return}
  if(qGoods()){qParty.value=x.name;qWriteText();return qFit()} // the typed search words never become an item line
  const parties=parseParties(cfg.parties);
  const others=qText.value.split('\n').map(l=>l.trim()).filter(l=>l&&qCode(l)?.kind!=='party'&&match(l,parties)<0);
  qText.value=[x.name,...others].join('\n');
}
for(const [box,sug,kind,pick] of [[qParty,qPSug,'party',qSetParty],[qItem,qSug,'item',x=>qLine(x.name+' 1')]]){
  const draw=()=>{
    sug.innerHTML='';
    const codes=qCodes()[kind],all=qNames(kind).map(name=>({name,code:codes[name]}));
    const list=wordSearch(box.value.trim(),all.map((x,i)=>({text:x.name,value:i}))).slice(0,20).map(o=>all[o.value]);
    const choose=x=>{if(box===qItem&&qGoods())return qAddItem(x.name);pick(x);if(box!==qParty)box.value='';sug.innerHTML='';qLast.delete(box);box.blur()};
    qLast.set(box,{list,choose}); // kept so a spoken number can pick from it
    list.forEach((x,i)=>{qBtn(sug,(i+1)+'.  '+withCode(x.name),()=>choose(x)).onpointerdown=e=>e.preventDefault()});
  };
  box.autocomplete='off';box.oninput=box.onfocus=draw;box.onblur=()=>setTimeout(()=>{sug.innerHTML=''},200);
}
// symbol buttons sit beside the party and item boxes; only Create Invoice stays at the bottom
let qBox=null; // the search box waiting for spoken or written words
qs.textContent+=`#quick .qfield{display:flex;gap:3px;margin:0 8px 6px;flex:none;align-items:center}#quick .qhost{flex:1;min-width:0}
#quick .qfield{gap:0;background:#fff;border:1px solid var(--pri);border-radius:10px;padding-right:3px}#quick .qfield input{width:100%;margin:0;min-width:0;border:0;background:transparent}#quick .qfield button{flex:none;width:32px;height:40px;padding:0;font-size:16px;border:0;background:transparent}#quick textarea::placeholder{color:#9aa5b1;font-size:15px;line-height:1.55}
#quick .qmake{display:flex;flex:none;position:sticky;bottom:0;background:var(--tint);padding:8px 8px calc(8px + env(safe-area-inset-bottom,0px))}#quick .qmake button{flex:1;font-size:16px;padding:12px}`;
const qOld=[...qThree.children,...qPhotos.children,...qOne.children]; // write, scan, speak, camera, gallery, clear, make
const qIcon=(b,icon,label)=>{b.innerHTML=icon;b.title=label;b.setAttribute('aria-label',label);return b};
const qRowFor=(input,kind)=>{
  const row=el('div'),host=el('div');row.className='qfield';host.className='qhost';input.before(row);host.append(input);row.append(host);
  const speak=qIcon(el('button'),speakIcon,'Speak '+kind);speak.type='button';
  speak.onclick=()=>{closePad();writing=false;micTarget=null;const search=!host.hidden;qBox=search?input:null;voice(search?'en-IN':cfg.lang)}; // en-IN: names come in English letters
  row.append(speak);return{row,host};
};
const qPF=qRowFor(qParty,'party'),qIF=qRowFor(qItem,'item');
const qCam=qIcon(qOld[3],'📷','Camera'),qGal=qIcon(qOld[4],'🖼','Gallery');
qIF.row.append(qIcon(qOld[1],'▥','Scan barcode'));
const qClear=qIcon(qOld[5],'✕','Clear bill');// colour picture symbols: drawn here so they look the same on every phone
const qArt=body=>'<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" style="display:block;margin:auto;pointer-events:none">'+body+'</svg>';
qGal.innerHTML=qArt('<rect x="2" y="3.5" width="20" height="17" rx="3" fill="#4fc3f7"/><circle cx="8" cy="9" r="2.4" fill="#ffd54f"/><path d="M2 18l6-6 4 4 4-5 6 7a3 3 0 0 1-3 2.5H5A3 3 0 0 1 2 18z" fill="#43a047"/><rect x="2" y="3.5" width="20" height="17" rx="3" fill="none" stroke="#1565c0" stroke-width="1.5"/>');
qCam.innerHTML=qArt('<path d="M8 4h8l1.6 3H6.4z" fill="#546e7a"/><rect x="2" y="6.5" width="20" height="14" rx="3" fill="#607d8b"/><circle cx="12" cy="13.5" r="5" fill="#fff"/><circle cx="12" cy="13.5" r="3.4" fill="#1e88e5"/><circle cx="18.5" cy="9.5" r="1.3" fill="#ffca28"/>');
qClear.innerHTML=qArt('<circle cx="12" cy="12" r="10" fill="#e53935"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>');
qOld[1].innerHTML=qArt('<rect x="2" y="4" width="20" height="16" rx="3" fill="#fff3e0" stroke="#fb8c00" stroke-width="1.5"/><path d="M6 8v8M9 8v8M11 8v8M14 8v8M16.5 8v8M18 8v8" stroke="#263238" stroke-width="1.2"/><path d="M4 12h16" stroke="#e53935" stroke-width="1.6"/>');
for(const b of [qPF,qIF].map(f=>f.row.querySelector('[aria-label^="Speak"]')))b.innerHTML=qArt(MIC_ART);
// camera, gallery and clear sit inside the bill box, top right
const qTools=el('div');qTools.className='qtools';qTools.append(qCam,qGal,qClear);qWrap.append(qTools);
qs.textContent+=`#quick .qtools{position:absolute;top:4px;right:12px;display:flex;gap:2px}#quick .qtools button{width:36px;height:36px;padding:0;font-size:17px;border:0;background:transparent}#quick textarea:not(:placeholder-shown){padding-right:120px}`;
qWrap.style.cssText='display:block;position:relative;flex:none';
const qMake=el('div');qMake.className='qmake';qOld[6].textContent='Create Invoice';qMake.append(qOld[6]);
qOne.after(qMake);qThree.remove();qPhotos.remove();qOne.remove();
// "2", "number two" or "do" spoken while a numbered list is shown
const qWords={one:1,won:1,ek:1,two:2,to:2,too:2,do:2,three:3,teen:3,four:4,for:4,char:4,chaar:4,five:5,paanch:5,panch:5,six:6,chhe:6,seven:7,saat:7,eight:8,aath:8,nine:9,nau:9,ten:10,das:10,
  eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20};
function qNumber(text){
  const t=text.toLowerCase().replace(/[.#]/g,' ').trim().replace(/^(number|no|num|nambar)\s+/,'').trim();
  return /^\d{1,2}$/.test(t)?Number(t):qWords[t]||0;
}
const qLast=new Map();
// words spoken or written for a box: show them there and open the matching list
function qHeard(box,text){
  const n=qNumber(text),last=qLast.get(box);
  if(n&&last&&n<=last.list.length){qMsg.textContent='';return last.choose(last.list[n-1])}
  box.value=text.trim().replace(/\.$/,'');box.oninput();
  const sug=box===qParty?qPSug:qSug;
  qMsg.textContent=sug.children.length?'':'Nothing found for "'+box.value+'". Say it again or type.';
}

// a typed code turns into the name once its line is complete (Enter, or leaving the box)
function qNamed(all){
  const lines=qText.value.split('\n');
  qText.value=lines.map((l,i)=>{
    if(!all&&i===lines.length-1)return l;
    const c=qCode(l.trim());return c&&!qProblem(c)?(c.name+' '+c.rest).trim():l;
  }).join('\n');
}
qText.addEventListener('change',()=>qNamed(true));
qText.addEventListener('input',e=>{if(e.inputType==='insertLineBreak'&&qText.selectionStart===qText.value.length)qNamed(false)});

// written and spoken text is added line by line
const qSpeech=window.onSpeech;
window.onSpeech=t=>{const box=qBox;qBox=null;if(quick.hidden||micTarget)return qSpeech(t);if(box)return qHeard(box,t);qLine(t);if(writing)setTimeout(qWrite,100)};
const qScan=window.onScan;
window.onScan=code=>{
  if(quick.hidden)return qScan(code);
  const name=(cfg.barcodes||{})[code];
  if(!name)return qMsg.textContent='This barcode is not linked to any item. Scan it once on the voucher screen and choose the item.';
  const lines=qText.value.split('\n').filter(Boolean),i=lines.findIndex(l=>l.startsWith(name+' ')&&/^\d+$/.test(l.slice(name.length+1)));
  if(i<0)lines.push(name+' 1');else lines[i]=name+' '+(Number(lines[i].slice(name.length+1))+1);
  qText.value=lines.join('\n');qMsg.textContent='';
};
// Party and item codes come only from the alias given in Tally
const qNames=k=>(k==='party'?parseParties(cfg.parties):parseItems(cfg.items)).map(x=>x.name);
function qCodes(){
  const t=cfg.tcodes||{},c={party:{},item:{}};
  for(const k of ['party','item'])for(const name of qNames(k))if(Object.prototype.hasOwnProperty.call(t[k]||{},name))c[k][name]=t[k][name];
  return c;
}
// a line that starts with a code: {kind,code,index,rest}; index -1 if no such code; null if not a code
function qCode(line){
  const m=line.match(/^([a-z]{1,4})\s?-?\s?(\d{1,6})(?=$|\s)(.*)$/i);if(!m)return null;
  const code=(m[1]+m[2]).toUpperCase(),codes=qCodes();
  if(match(line,parseParties(cfg.parties))>=0||match(line,parseItems(cfg.items))>=0)return null;
  for(const k of ['party','item']){
    const names=qNames(k),i=names.findIndex(n=>codes[k][n]===code);
    if(i>=0)return{kind:k,code,index:i,name:names[i],rest:m[3].trim()};
  }
  const prefixes=Object.values(codes).flatMap(o=>Object.values(o)).map(v=>v.replace(/\d+$/,''));
  return prefixes.includes(m[1].toUpperCase())?{code,index:-1,rest:m[3].trim()}:null;
}
const qQty=/^(\d+(?:\.\d+)?)(?:\s*(?:x|×|\*|@)\s*(\d+(?:\.\d+)?))?$/i;
// what is wrong with a code line, or ''
function qProblem(c){
  if(c.index<0)return c.code+': no such code';
  if(c.kind==='party')return c.rest?c.code+' is a party: write only the code on its line':'';
  if(isMoney(qType))return c.code+' is an item: not used in '+qType;
  return qQty.test(c.rest)?'':c.code+' '+c.name+': write quantity, like '+c.code+' 10 x 500';
}

const EXP=[[/^(bhada|bhara|freight|cartage|transport)/i,/freight|cartage|bhada|transport/i],[/^(mazdoori|mazduri|labou?r|palledari)/i,/mazdoo?ri|labou?r|palledari/i],[/^(packing)/i,/packing/i]];
function qParse(){
  const parties=parseParties(cfg.parties),stock=parseItems(cfg.items),out={party:-1,items:[],exp:[],amount:'',rest:[]};
  for(const line of qText.value.split('\n').map(x=>x.trim()).filter(Boolean)){
    const c=qCode(line);
    if(c){
      if(c.kind==='party'){if(out.party<0)out.party=c.index;else out.rest.push(c.name)}
      else{const q=c.rest.match(qQty);out.items.push({heard:c.name,item:String(c.index),qty:q[1],rate:q[2]||'',gst:stock[c.index].gst??''})}
      continue;
    }
    let m;const e=EXP.find(x=>x[0].test(line));
    if(e&&(m=line.match(/^\D+?\s*(\d+(?:\.\d+)?)$/))){
      const led=(cfg.ledgers||[]).map(l=>l[0]).find(n=>e[1].test(n))||(e===EXP[0]?cfg.freightLedger:'');
      out.exp.push({ledger:led||'',amount:m[1],withGst:true,gst:''});
    }else if(isMoney(qType)&&(m=line.match(/^(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)$/i)))out.amount=m[1];
    else if(!isMoney(qType)&&(m=line.match(/^(.*?\D)\s+(\d+(?:\.\d+)?)(?:\s*(?:x|×|\*|@)\s*(\d+(?:\.\d+)?))?$/i))){
      const name=m[1].trim(),k=match(name,stock);out.items.push({heard:name,item:k<0?'':String(k),qty:m[2],rate:m[3]||'',gst:stock[k]?.gst??''});
    }else{const i=match(line,parties);if(i>=0&&out.party<0)out.party=i;else out.rest.push(line)}
  }
  return out;
}
async function qBuild(){
  if(qReading)return qMsg.textContent='Please wait, the photo is still being read.';
  if(!qText.value.trim())return qMsg.textContent='First write, speak or choose an item.';
  closePad();writing=false;
  const bad=qText.value.split('\n').map(x=>qCode(x.trim())).filter(Boolean).map(qProblem).find(Boolean);
  if(bad){return qMsg.textContent=bad}
  const noQty=qGridProblem();if(noQty)return qMsg.textContent=noQty;
  const p=qParse(),t=qType,found=isMoney(t)?p.amount:p.items.length;
  if(!found||p.rest.length){ // free sentence: ask the AI
    $('cmd').value=(QT.find(x=>x[0]===t)[1])+' voucher: '+qText.value.split('\n').map(l=>{const c=qCode(l.trim());return c?c.name+' '+c.rest:l}).join(', ');
    qClose();const before=S,x=qExtra(t);await understand();
    if(S!==before){if(x.date!==today())$('date').value=$('mdate').value=$('jdate').value=x.date;if(x.vno)$('vno').value=x.vno;if(x.exp.length){S.exp=[...(S.exp||[]),...x.exp]}list()}
    return;
  }
  const x=qExtra(t);
  quick.hidden=true;
  if(t==='Contra'||t==='Journal'){journal();$('jtype').value=t;$('jamt').value=p.amount;$('jdate').value=x.date}
  else if(isMoney(t)){money();$('mtype').value=t;$('mparty').value=p.party<0?'':String(p.party);$('mamt').value=p.amount;$('mdate').value=x.date}
  else{
    reset();$('date').value=x.date;$('vno').value=x.vno;$('party').value=p.party<0?'':String(p.party);S.type=t;S.items=p.items;S.exp=[...p.exp,...x.exp];list();choose(t);
  }
  if(p.party<0&&t!=='Contra'&&t!=='Journal')say('Choose the party');
}
// invoice number, date and expense boxes, styled like the party and item boxes
qs.textContent+=`#quick .qfield>span{flex:none;padding-left:10px;font-size:12px;color:var(--pri);font-weight:700}#quick .qfield input,#quick .qfield select{height:40px}#quick .qfield select{flex:1;min-width:0;width:auto;margin:0;padding:0 6px;border:0;background:transparent}#quick .qfield input.qamt{width:96px;flex:none;text-align:right}#quick .qpair{display:flex;flex:none;margin:0 8px}#quick .qpair .qfield{flex:1;min-width:0;margin:0 0 6px}#quick .qpair .qfield+.qfield{margin-left:6px}`;
const qBox2=(label,...parts)=>{const d=el('div'),n=el('span','',label);d.className='qfield';d.append(n,...parts);return d};
const qNo=el('input'),qDate=el('input'),qExps=el('div'),qPair=el('div');
qNo.placeholder='Auto';qNo.autocomplete='off';qNo.setAttribute('aria-label','Invoice number');
qDate.type='date';qDate.setAttribute('aria-label','Date');
const qNoBox=qBox2('Inv. No.',qNo);qPair.className='qpair';qPair.append(qNoBox,qBox2('Date',qDate));
qParty.closest('.qfield').before(qPair);qSug.after(qExps);qExps.style.cssText='display:block;flex:none';
function qExpRow(){
  const led=el('select'),amt=el('input'),btn=el('button'),first=!qExps.children.length;
  const names=expNames();
  for(const n of ['',...names]){const o=el('option','',n||'Exp ledger');o.value=n;led.append(o)}
  led.setAttribute('aria-label','Expense ledger');amt.className='qamt';amt.type='number';amt.step='any';amt.inputMode='decimal';amt.placeholder='Amount';amt.setAttribute('aria-label','Expense amount');
  const row=qBox2('Exp',led,amt,btn);
  btn.type='button';btn.textContent=first?'＋':'✕';btn.setAttribute('aria-label',first?'Add another expense':'Remove expense');
  btn.onclick=()=>first?qExpRow():row.remove();
  qExps.append(row);
}
function qExtraReset(){qNo.value='';qDate.value=today();qExps.innerHTML='';qExpRow()}
function qExtraShow(t){qGridDraw(t);const goods=!isMoney(t);qNoBox.style.display=goods?'':'none';qExps.style.display=goods?'block':'none'}
function qExtra(t){
  const goods=!isMoney(t);
  return{date:qDate.value||today(),vno:goods?qNo.value.trim():'',exp:!goods?[]:[...qExps.children].map(r=>({ledger:r.querySelector('select').value,amount:r.querySelector('input[type=number]').value,withGst:true,gst:''})).filter(e=>Number(e.amount)>0)};
}
{const clear=qClear.onclick;qClear.onclick=e=>{clear(e);qExtraReset()}}
// party and item boxes side by side; their lists open below at full width
const qNamePair=el('div');qNamePair.className='qpair';qPF.row.before(qNamePair);qNamePair.append(qPF.row,qIF.row);qNamePair.after(qPSug,qSug);
qParty.placeholder='Party / code';qItem.placeholder='Item / code';

// The bill box as a table: party on top, then Item | Qty | Rate | Amount and a total.
// The hidden text box still holds the lines, so photo, speech, search and Create Invoice work unchanged.
qs.textContent+=`#quick .qgrid{flex:none;margin:0 8px 6px;background:#fff;border:1px solid var(--pri);border-radius:10px;overflow:hidden}
#quick .qgrid input{width:100%;min-width:0;margin:0;border:0;border-radius:0;background:transparent;padding:0 6px;height:34px;font-size:14px}
#quick .qgrid .qtop{height:44px;padding-right:126px;border-bottom:1px solid var(--pri);display:flex;align-items:center}#quick .qgrid .qtop input{font-weight:700}
#quick .qgrid .qr{display:grid;grid-template-columns:minmax(0,1fr) 52px 72px 78px;border-bottom:1px solid #e3e8ee}
#quick .qgrid .qr>*+*{border-left:1px solid var(--pri);text-align:right}#quick .qgrid .qr b{font-size:12px;padding:5px 6px;color:var(--pri)}
#quick .qgrid .qr span{font-size:14px;padding:7px 6px;overflow:hidden}#quick .qgrid .qhead,#quick .qgrid .qtot{border-bottom:1px solid var(--pri)}
#quick .qgrid .qtot{border-top:1px solid var(--pri);border-bottom:0}#quick .qgrid .qtot b{font-size:14px}#quick .qgrid .qbody{max-height:240px;overflow:auto}
#quick .qtools{top:3px;right:4px}
#quick .qgrid .qtop{height:auto;padding:40px 0 0}#quick .qgrid .qtop input{height:38px;border-top:1px solid #e3e8ee}
#quick .qgrid .qtop>input{flex:none;width:78px;border-left:1px solid var(--pri);font-weight:400;font-size:13px}
#quick .qgrid .qtop>input[type=date]{width:102px;padding:0 3px}
#quick .qgrid .qtop .qfield{flex:1;min-width:0;margin:0;border:0;border-top:1px solid #e3e8ee;border-radius:0;padding:0}
#quick .qgrid .qtop .qfield input{border-top:0}#quick .qgrid .qtop .qfield button{width:28px;height:38px}
#quick .qgrid{position:relative}
#quick .qgrid .qpsug{position:absolute;left:0;right:0;top:79px;z-index:5;margin:0;border:0;max-height:220px;overflow:auto;background:#fff;box-shadow:0 8px 14px rgba(0,0,0,.14)}
#quick .qpsug{border:0}#quick .qpsug button{border:0;outline:0;background:#fff;border-radius:0}
#quick .qgrid .qtop input:focus,#quick .qgrid .qtop input:focus-visible{outline:0;box-shadow:none;border-color:#e3e8ee}`;
const qGrid=el('div'),qTop=el('div'),qHead=el('div'),qBody=el('div'),qTot=el('div'),qSum=el('span'),qQtySum=el('span');
qGrid.className='qgrid';qTop.className='qtop';qHead.className='qr qhead';qBody.className='qbody';qTot.className='qr qtot';
qHead.append(el('b','','Item'),el('b','','Qty'),el('b','','Rate'),el('b','','Amount'));
qTot.append(el('b','','Total (before GST)'),qQtySum,el('span'),qSum);
qGrid.append(qTop,qHead,qBody,qTot);qText.before(qGrid);
const qDateBox=qPair.lastChild;
const qNative=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');
const qGoods=()=>!isMoney(qType),qRowsNow=()=>[...qBody.children].map(r=>r.q);
function qAmounts(){
  let sum=0,qty=0;
  for(const q of qRowsNow()){
    const a=q.exp?Number(q.amt.value):Number(q.qty.value)*Number(q.rate.value);
    if(!q.exp){q.amt.value=a>0?a.toFixed(2):'';qty+=Number(q.qty.value)||0}
    sum+=a||0;
  }
  for(const i of qExps.querySelectorAll('input[type=number]'))sum+=Number(i.value)||0;
  qQtySum.textContent=qty||'';qSum.textContent=sum?sum.toFixed(2):'';
}
const qExpName=n=>EXP.some(x=>x[0].test(n));
function qWriteText(){ // table -> lines
  const lines=qParty.value.trim()?[qParty.value.trim()]:[];
  for(const q of qRowsNow()){
    const n=q.name.value.trim(),a=q.amt.value.trim(),qty=q.qty.value.trim(),rate=q.rate.value.trim();
    if(!n)continue;
    lines.push(q.exp?n+(a?' '+a:''):n+(qty?' '+qty+(rate?' x '+rate:''):rate?' @'+rate:''));
  }
  qNative.set.call(qText,lines.join('\n'));
}
function qAddRow(d={}){
  const row=el('div'),q={},first=!qBody.children.length;row.className='qr';row.q=q;
  for(const [k,label] of [['name','Item'],['qty','Quantity'],['rate','Rate'],['amt','Amount']]){
    const i=q[k]=el('input');i.value=d[k]??'';i.autocomplete='off';i.setAttribute('aria-label',label);
    if(k!=='name')i.inputMode='decimal';
    if(false)i.placeholder={name:'keyboard',qty:'10',rate:'500',amt:''}[k];
    row.append(i);
  }
  const mode=()=>{q.exp=!q.qty.value&&!q.rate.value&&qExpName(q.name.value.trim());q.amt.readOnly=!q.exp;q.qty.disabled=q.rate.disabled=q.exp};
  mode();
  row.oninput=e=>{if(e&&e.target===qItem)return;for(const i of row.children)i.placeholder='';mode();qAmounts();qWriteText();if(row===qBody.lastChild&&q.name.value)qAddRow()};
  q.name.onchange=()=>{const c=qCode(q.name.value.trim());if(c&&c.kind==='item'){q.name.value=c.name;qWriteText()}};
  row.onkeydown=e=>{if(e.key!=='Enter')return;e.preventDefault();const all=[...qBody.querySelectorAll('input:not([disabled]):not([readonly])')];all[all.indexOf(e.target)+1]?.focus()};
  qBody.append(row);
}
function qReadText(){ // lines -> table
  const parties=parseParties(cfg.parties),stock=parseItems(cfg.items),rows=[];let party='';
  qText.value.split('\n').map(x=>x.trim()).filter(Boolean).forEach((line,n)=>{
    const c=qCode(line);let m;
    if(c&&c.kind==='party'&&!party)return party=c.name;
    if(c&&c.kind==='item'&&!qProblem(c)){const v=c.rest.match(qQty);return rows.push({name:c.name,qty:v[1],rate:v[2]||''})}
    if(!party&&(match(line,parties)>=0||(!n&&!/\d/.test(line)&&!qExpName(line)&&match(line,stock)<0)))return party=line;
    if(qExpName(line)&&(m=line.match(/^(\D+?)\s*(\d+(?:\.\d+)?)$/)))return rows.push({name:m[1].trim(),amt:m[2]});
    if((m=line.match(/^(.*?\D)\s+(\d+(?:\.\d+)?)(?:\s*(?:x|×|\*|@)\s*(\d+(?:\.\d+)?))?$/i)))return rows.push({name:m[1].trim(),qty:m[2],rate:m[3]||''});
    if((m=line.match(/^(.*?)\s+@\s*(\d+(?:\.\d+)?)$/)))return rows.push({name:m[1],rate:m[2]});
    rows.push({name:line});
  });
  qParty.value=party;qBody.innerHTML='';
  for(const d of rows)qAddRow(d);
  do qAddRow();while(qBody.children.length<5);
  qAmounts();
}
function qGridDraw(t){
  const goods=!isMoney(t);qGrid.hidden=!goods;qText.hidden=goods;
  // number and date sit beside the party name; money vouchers keep them in the boxes below
  if(goods){qTop.append(qPF.row,qNo,qDate);qTop.after(qPSug)}
  else{qNoBox.append(qNo);qDateBox.append(qDate);qNamePair.prepend(qPF.row);qNamePair.after(qPSug)}
  qParty.placeholder='Party / code';
  qPair.style.display=goods?'none':'';qNo.placeholder=goods?'Inv. No.':'Auto';
  if(goods)qReadText();
}
function qGridProblem(){
  if(!qGoods())return'';
  const stock=parseItems(cfg.items);
  const q=qRowsNow().find(q=>!q.exp&&q.name.value.trim()&&!q.qty.value.trim()&&(q.rate.value||match(q.name.value.trim(),stock)>=0));
  return q?'Write the quantity for '+q.name.value.trim():'';
}
Object.defineProperty(qText,'value',{get:()=>qNative.get.call(qText),set:v=>{qNative.set.call(qText,v);if(qGoods())qReadText();else window.qMoneyRead?.()}});
// the party name at the top is also the search box (name, code or mic)
const qFindParty=qParty.oninput;
qParty.oninput=()=>{qFindParty();if(qGoods())qWriteText()};
qParty.addEventListener('focus',()=>qParty.select());
qParty.onchange=()=>{const c=qCode(qParty.value.trim());if(c&&c.kind==='party'){qParty.value=c.name;qWriteText()}};
qExps.addEventListener('input',qAmounts);qExps.addEventListener('click',()=>setTimeout(qAmounts));

// names fit their box: smaller letters first; a very long party name gets the whole row
function qShrink(input,min){
  input.style.fontSize='';
  if(!input.clientWidth)return true;
  let size=parseFloat(getComputedStyle(input).fontSize);
  while(input.scrollWidth>input.clientWidth&&size>min)input.style.fontSize=(size-=.5)+'px';
  return input.scrollWidth<=input.clientWidth;
}
function qFit(){
  requestAnimationFrame(()=>{
    if(qGoods()){
      qPF.row.style.flexBasis='';qNo.style.marginLeft='';
      if(!qShrink(qParty,12)){qPF.row.style.flexBasis='100%';qNo.style.marginLeft='auto';qShrink(qParty,10)}
      for(const q of qRowsNow()){
        q.name.style.gridColumn=q.qty.style.gridColumn='';
        if(!qShrink(q.name,11)){q.name.style.gridColumn='1 / -1';q.qty.style.gridColumn='2';qShrink(q.name,10)}
      }
      qPSug.style.top=qTop.offsetHeight+'px';
    }else{qPF.row.style.flexBasis='';qShrink(qParty,11)}
  });
}
qs.textContent+=`#quick .qgrid .qtop{flex-wrap:wrap}`;
qGrid.addEventListener('input',qFit);qParty.addEventListener('input',qFit);qParty.addEventListener('focus',qFit);
window.addEventListener('resize',qFit);
{const read=qReadText;qReadText=()=>{read();qFit()}}
{const draw=qGridDraw;qGridDraw=t=>{draw(t);qFit()}}

// date one day up or down
const qStep=el('div');qStep.className='qstep';
for(const [mark,days,label] of [['▲',1,'Next day'],['▼',-1,'Previous day']]){
  const b=el('button','',mark);b.type='button';b.setAttribute('aria-label',label);
  b.onclick=()=>{const d=new Date((qDate.value||today())+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);qDate.value=d.toISOString().slice(0,10)};
  qStep.append(b);
}
qs.textContent+=`#quick .qstep{display:flex;flex-direction:column;flex:none;width:22px}#quick .qstep button{width:22px;height:19px;min-height:0;margin:0;padding:0;border:0;border-radius:0;background:transparent;font-size:11px;line-height:19px}
#quick .qgrid .qstep{border-top:1px solid #e3e8ee}#quick input[type=date]::-webkit-calendar-picker-indicator{display:none}`;
qDate.addEventListener('click',()=>{try{qDate.showPicker()}catch(e){}}); // tap on the date opens the calendar
{const draw=qGridDraw;qGridDraw=t=>{draw(t);qDate.after(qStep)}}

// item search sits in the Item column of the next empty line and moves on after each choice
qSug.className='qsug qpsug qisug';
qs.textContent+=`#quick .qgrid{overflow:visible}#quick .qgrid .qisug{box-shadow:0 8px 14px rgba(0,0,0,.18)}
#quick .qgrid .qr>.qfield{margin:0;padding:0;gap:0;border:0;border-radius:0;min-width:0;background:transparent}#quick .qgrid .qr>.qfield input{height:34px;border:0;outline:0;box-shadow:none}
#quick .qgrid .qr>.qfield button{width:26px;height:34px}`;
qGrid.append(qSug);qItem.placeholder='Item / code';
function qPlaceItem(){
  for(const r of qBody.children)r.q.name.hidden=false;
  const row=[...qBody.children].find(r=>!r.q.name.value.trim()&&!r.q.amt.value.trim())||(qAddRow(),qBody.lastChild);
  row.q.name.hidden=true;row.prepend(qIF.row);qIF.row.style.display='';
  return row;
}
function qAddItem(name){
  const row=qIF.row.parentElement,q=row.q,exp=qExpName(name),typing=document.activeElement===qItem;
  q.name.value=name;if(!exp)q.qty.value='1';
  qItem.value='';qSug.innerHTML='';qLast.delete(qItem);
  q.name.hidden=false;row.oninput();
  const next=qPlaceItem();qBody.scrollTop=Math.max(0,next.offsetTop-qBody.offsetTop-qBody.clientHeight+next.offsetHeight);qFit();
  if(exp){q.amt.focus()}else if(typing){qItem.focus();qSug.innerHTML=''}else qItem.blur();
}
{const find=qItem.oninput;
 qItem.oninput=qItem.onfocus=()=>{
  find();if(!qGoods())return;
  const typed=qItem.value.trim();
  if(typed&&!qSug.children.length)qBtn(qSug,'＋ Add "'+esc(typed)+'"',()=>qAddItem(typed)).onpointerdown=e=>e.preventDefault();
  if(qIF.row.parentElement)qSug.style.top=(qIF.row.getBoundingClientRect().bottom-qGrid.getBoundingClientRect().top)+'px';
 };}
qItem.onkeydown=e=>{if(e.key!=='Enter')return;e.preventDefault();e.stopPropagation();if(qItem.value.trim())qSug.querySelector('button')?.click()};
qBody.addEventListener('scroll',()=>{qSug.innerHTML=''});
qBody.addEventListener('change',e=>{if(e.target!==qItem&&!qIF.row.contains(document.activeElement))setTimeout(()=>{if(!qBody.contains(document.activeElement))qPlaceItem()},250)});
{const read=qReadText;qReadText=()=>{read();qPlaceItem()}}

$('cmd').closest('.card').hidden=true;
const qHome=button('⚡ Quick Bill (write, scan, speak)',openQuick);qHome.type='button';$('s1').prepend(qHome);
const qBack=window.goBack;window.goBack=()=>{if(!quick.hidden&&$('mview').hidden)qClose();else qBack()};
if(cfg.company)openQuick();

// The same colour picture symbols on every screen, also on buttons made later
{
  const art=(body,size)=>`<svg data-art viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" style="vertical-align:middle;pointer-events:none;flex:none">${body}</svg>`;
  const MIC=MIC_ART;
  const PENCIL='<path d="M3 21l1.3-5L15 5.300l3.700 3.700L8 19.700z" fill="#ffb300"/><path d="M15 5.300l1.600-1.600a1.700 1.700 0 0 1 2.400 0l1.300 1.300a1.700 1.700 0 0 1 0 2.400L18.700 9z" fill="#ec407a"/><path d="M3 21l1.3-5L8 19.700z" fill="#ffe0b2"/><path d="M3 21l.6-2.300L5.300 20.400z" fill="#263238"/>';
  const CAMERA=qCam.querySelector('svg').innerHTML,SCAN=qOld[1].querySelector('svg').innerHTML;
  const paint=()=>{
    for(const s of document.querySelectorAll('svg:not([data-art])')){
      const h=s.innerHTML,body=h.includes('M12 17.5V21')?MIC:h.includes('M4 20l1-4')?PENCIL:'';
      if(body)s.outerHTML=art(body,Math.max(22,Number(s.getAttribute('width'))||22));
    }
    const scan=$('scan'),photo=$('photo')?.querySelector('b');
    if(scan&&!scan.querySelector('[data-art]'))scan.insertAdjacentHTML('afterbegin',art(SCAN,24)+' ');
    if(photo&&!photo.querySelector('[data-art]'))photo.innerHTML=art(CAMERA,28);
  };
  paint();new MutationObserver(paint).observe(document.body,{childList:true,subtree:true});
}

// Quick Bill: expense lines sit inside the table above Total, like items, with their own mic
{
  qTot.before(qExps);
  qs.textContent+=`#quick .qgrid .qexp{display:grid;grid-template-columns:minmax(0,1fr) 52px 72px 78px;border-top:1px solid #e3e8ee}
#quick .qgrid .qexp>div{display:flex;align-items:center;min-width:0}
#quick .qgrid .qexp select{flex:1;min-width:0;width:auto;height:34px;margin:0;padding:0 2px;border:0;background:transparent;color:#111;font-size:14px}
#quick .qgrid .qexp button{flex:none;width:26px;height:34px;min-height:0;margin:0;padding:0;border:0;background:transparent}
#quick .qgrid .qexp>*+*{border-left:1px solid var(--pri)}#quick .qgrid .qexp input{text-align:right}`;
  const otherFill=fill;
  fill=(x,said)=>x._exp?x._exp(said):otherFill(x,said);
  qExpRow=()=>{
    const row=el('div'),cell=el('div'),led=el('select'),mic=el('button'),btn=el('button'),amt=el('input'),first=!qExps.children.length;
    const names=expNames();
    for(const n of ['',...names]){const o=el('option','',n||'Exp ledger');o.value=n;led.append(o)}
    row.className='qexp';
    amt.type='number';amt.step='any';amt.inputMode='decimal';amt.setAttribute('aria-label','Expense amount');
    mic.type=btn.type='button';mic.innerHTML=qArt(MIC_ART);mic.setAttribute('aria-label','Speak expense');
    mic.onclick=()=>{closePad();writing=false;qBox=null;micTarget=led;voice('en-IN')};
    btn.textContent=first?'＋':'✕';btn.setAttribute('aria-label',first?'Add another expense':'Remove expense');
    btn.onclick=()=>{if(first)qExpRow();else{row.remove();qAmounts()}};
    cell.append(led,mic,btn);row.append(cell,el('span'),el('span'),amt); qExps.append(row); // same columns as the item lines
    expBox(led);
  };
  if(!quick.hidden){qExps.innerHTML='';qExpRow()}
}

// Exp ledger: a box with "Exp ledger" as watermark, no arrow. Type or speak any part of the name and the list filters.
var expList; // var: the first box is made before this line runs
function expBox(sel){
  const box=el('input');box.className='explbox';box.placeholder='Exp ledger';box.autocomplete='off';box.setAttribute('aria-label','Expense ledger');
  box.value=sel.value;box._voice=sel;sel.style.display='none';sel.after(box);
  if(!expList){
    expList=el('div');expList.id='explist';document.body.append(expList);
    const s=el('style');s.textContent=`#explist{position:fixed;z-index:25;width:max-content;min-width:220px;max-width:calc(100vw - 12px);overflow:auto;overflow-wrap:anywhere;background:#fff;border:1px solid var(--pri,#1d4e89);border-radius:8px;box-shadow:0 6px 16px #0004}
#explist:empty{display:none}#explist button{display:block;width:100%;min-height:0;margin:0;padding:10px 12px;border:0;border-radius:0;background:#fff;color:#111;text-align:left;font-size:14px;font-weight:500}
input.explbox{flex:1;min-width:0;width:100%}#quick .qgrid .qexp input.explbox{height:34px;margin:0;padding:0 6px;border:0;background:transparent;text-align:left;font-size:14px}
:is(#tsheet,.ts) .exprow input.explbox{border-bottom:1px solid #ccc}@media print{#explist{display:none}}`;
    document.head.append(s);
  }
  let shown=[];
  const close=()=>{if(expList.owner===box){expList.innerHTML='';expList.owner=null}shown=[]};
  const set=name=>{
    if(name&&![...sel.options].some(o=>o.value===name)){const o=el('option','',name);o.value=name;sel.append(o)}
    if(sel.value!==name){sel.value=name;sel.dispatchEvent(new Event('change'))}
  };
  const choose=name=>{
    set(name);box.value=name;close();
    const row=sel.closest('.qexp,.exprow'),n=row.querySelectorAll('input[type=number]');
    go([...n].find(x=>x.style.visibility!=='hidden'));
  };
  const draw=q=>{
    const names=expNames();
    shown=wordSearch(q,names.map(text=>({text}))).map(o=>o.text);
    expList.innerHTML='';expList.owner=box;expList.style.setProperty('--pri',getComputedStyle(box).getPropertyValue('--pri'));
    shown.forEach((name,i)=>{const b=button((i+1)+'.  '+name,()=>choose(name));b.type='button';b.onpointerdown=b.onmousedown=e=>e.preventDefault();expList.append(b)});
    place();
  };
  // under the box, or above it when there is more room there
  const place=()=>{
    if(expList.owner!==box||!box.isConnected)return;
    const r=box.getBoundingClientRect(),h=window.visualViewport?.height||innerHeight,below=h-r.bottom-8,above=r.top-8,up=below<180&&above>below;
    expList.style.left=r.left+'px';fitList(expList);
    expList.style.maxHeight=Math.max(80,Math.min(240,up?above:below))+'px';
    expList.style.top=up?'auto':r.bottom+2+'px';expList.style.bottom=up?(innerHeight-r.top+2)+'px':'auto';
  };
  box.onfocus=()=>{box.select();draw('')};
  box.oninput=()=>{if(box.value!==sel.value)set('');draw(box.value)};
  box.onblur=()=>setTimeout(()=>{if(document.activeElement!==box){close();box.value=sel.value}},200);
  box.onkeydown=e=>{if(e.key!=='Enter'||!box.closest('.qexp'))return;e.preventDefault();e.stopPropagation();box._take()};
  box._take=()=>{if(!sel.value&&box.value.trim()&&shown.length)choose(shown[0])};
  box._open=()=>expList.owner===box&&!!expList.children.length;
  window.addEventListener('scroll',place,true);
  // spoken: "freight" opens the matching list, the full name or a list number picks it, "freight 100" fills the amount too
  sel._exp=said=>{
    const n=qNumber(said);
    if(n&&box._open()&&n<=shown.length){qMsg.textContent='';return choose(shown[n-1])}
    const m=said.trim().replace(/\.$/,'').match(/^(.*?)\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)?$/i),words=m[1].trim(),amt=[...sel.closest('.qexp,.exprow').querySelectorAll('input[type=number]')].pop();
    if(m[2]){amt.value=m[2];amt.dispatchEvent(new Event('input',{bubbles:true}))}
    if(!words)return;
    const names=expNames(),exact=names.find(x=>norm(x)===norm(words));
    if(exact)return choose(exact);
    set('');box.focus();box.value=words;
    const kind=EXP.find(x=>x[0].test(words));
    draw(words);
    if(!shown.length&&kind){const alt=names.find(x=>kind[1].test(x));if(alt)draw(alt)} // bhada -> Freight
    const msg=shown.length?'':'No ledger found for "'+words+'". Say it again or type.';
    if(!quick.hidden)qMsg.textContent=msg;else say(msg);
  };
  return box;
}

// Item list works and looks like the Exp ledger list
{
  qs.textContent+=`#quick .qgrid .qisug,body #tsheet .sg{min-width:220px!important;max-height:240px!important;overflow:auto;background:#fff!important;border:1px solid var(--pri)!important;border-radius:8px!important;box-shadow:0 6px 16px #0004!important}
#quick .qgrid .qisug{right:auto!important;width:220px}
#quick .qgrid .qisug:empty,body #tsheet .sg:empty{display:none}
#quick .qgrid .qisug button,body #tsheet .sg button{display:block;width:100%;min-height:0;margin:0;padding:10px 12px;border:0!important;border-radius:0;text-align:left;font-size:14px;font-weight:500;color:#111}
#quick .qgrid .qisug button:not(.hl),body #tsheet .sg button:not(.hl){background:#fff}`;
  // spoken: a part of the name opens the filtered list, the full name or a list number picks it
  const prev=fill;
  fill=(x,said)=>{
    if(x.dataset?.f!=='name'||!grid.contains(x))return prev(x,said);
    const row=x.closest('.gl').parentNode,open=sugg.isConnected&&sugg.previousSibling===x.parentNode,list=open?[...sugg.querySelectorAll('button')]:[],n=qNumber(said);
    if(n&&n<=list.length)return list[n-1].click();
    const words=said.trim().replace(/\.$/,''),k=parseItems(cfg.items).findIndex(s=>norm(s.name)===norm(words));
    if(k>=0)return row.pick(k);
    go(x);x.value=words;x.oninput();say(sugg.children.length?'':'No item found for "'+words+'". Say it again or type.');
  };
  const heard=qHeard;
  qHeard=(box,text)=>{
    heard(box,text);
    if(box!==qItem&&box!==qParty)return;
    const last=qLast.get(box),exact=last?.list.find(x=>norm(x.name)===norm(text.replace(/\.$/,'')));
    if(exact)last.choose(exact);
  };
}

// Party, item and Exp ledger lists: as wide as the longest name, never off the screen
function fitList(list){
  list.style.removeProperty('margin-left');
  const over=list.getBoundingClientRect().right-(document.documentElement.clientWidth-6);
  if(over>0)list.style.setProperty('margin-left',-Math.min(over,list.getBoundingClientRect().left-6)+'px','important');
}
{
  qs.textContent+=`#quick .qgrid .qpsug,#quick .qgrid .qisug,body #tsheet .sg,:is(#tsheet,.ts) .pdrop{right:auto!important;width:max-content!important;min-width:220px!important;max-width:calc(100vw - 12px)!important}
#quick .qgrid .qpsug{max-height:240px;overflow:auto;background:#fff;border:1px solid var(--pri);border-radius:8px;box-shadow:0 6px 16px #0004}
#quick .qgrid .qpsug:empty{display:none}
#quick .qgrid .qpsug button,:is(#tsheet,.ts) .pdrop button{display:block;width:100%;min-height:0;margin:0;padding:10px 12px;border:0;border-radius:0;text-align:left;font-size:14px;font-weight:500;overflow-wrap:anywhere;color:#111}`;
  // a long chosen party name gets smaller letters so it fits its box
  setInterval(()=>{for(const id of ['fparty','fmparty']){const x=$(id),key=x.value+'|'+x.clientWidth;if(x.clientWidth&&x.dataset.fit!==key){x.dataset.fit=key;qShrink(x,10)}}},300);
  const watch=new MutationObserver(all=>{for(const m of all)if(m.target.children.length)fitList(m.target)});
  for(const list of [qPSug,qSug,sugg,partyDrop,pDrop])watch.observe(list,{childList:true});
  window.addEventListener('resize',()=>[qPSug,qSug,sugg,partyDrop,pDrop].forEach(l=>l.children.length&&fitList(l)));
}

// Connected Tally company and link status, in the empty space above the party name
{
  const strip=el('div'),dot=el('i','','●'),name=el('b'),state=el('small'),text=el('span');
  strip.id='qlink';strip.setAttribute('role','status');text.append(name,state);strip.append(dot,text);quick.querySelector('.qbar .clock').before(strip);
  const css=el('style');css.textContent=`#quick .qbar>b{flex:none}#qlink{flex:1;min-width:0;display:flex;align-items:center;gap:5px;cursor:pointer}
#qlink i{font-style:normal;font-size:16px}#qlink span{min-width:0;display:flex;flex-direction:column;line-height:1.25}
#quick .qbar #qlink b{font-size:13px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#qlink small{font-size:11px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body[data-link=ok] .tbar b::before{content:'● ';color:#4ade80}body[data-link=off] .tbar b::before{content:'● ';color:#fca5a5}body[data-link=closed] .tbar b::before{content:'● ';color:#fbbf24}`;
  document.head.append(css);
  const LOOK={wait:['#cbd5e1','Checking...'],ok:['#4ade80','Connected'],off:['#fca5a5','Not connected'],closed:['#fbbf24','Not open in Tally']};
  let link='wait',asked=0;
  const show_=()=>{
    const [color,label]=LOOK[link];
    name.textContent=cfg.company||'No company chosen (see Settings)';state.textContent=label;
    dot.style.color=color;document.body.dataset.link=link;
  };
  // the ping above only says Tally answers; also check that our company is the one open there
  const check=async()=>{
    const s=$('tstat').textContent,n=++asked;
    if(s.includes('Checking'))return show_();
    if(!s.endsWith(': Connected'))link='off';
    else{
      let found=true;
      try{
        const open=(await query('Company','NAME')).map(e=>e.getAttribute('NAME')||val(e,'NAME')).filter(Boolean);
        if(open.length)found=open.includes(cfg.company);
      }catch(e){}
      if(n!==asked)return;
      link=found?'ok':'closed';
    }
    show_();
  };
  new MutationObserver(check).observe($('tstat'),{childList:true});
  new MutationObserver(()=>{if(!quick.hidden){show_();tallyState()}}).observe(quick,{attributes:true,attributeFilter:['hidden']});
  strip.onclick=()=>{link='wait';show_();tallyState()};
  // only the company name sits in the table's empty top space; link status stays in the top bar
  name.id='qco';qGrid.append(name);
  css.textContent+=`#quick #qco{position:absolute;left:10px;right:132px;top:0;height:40px;line-height:40px;font-size:15px;font-weight:700;color:var(--pri);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
  show_();check();
}

// Expense ledgers come from Tally by themselves: only Expense and Income ledgers, expenses first
function expNames(){
  const parent=Object.fromEntries(cfg.groups||[]);
  const kind=g=>{for(let i=0;g&&i<20;i++,g=parent[g]){if(/^(direct|indirect) expenses$|^expenses \((direct|indirect)\)$/i.test(g))return 1;if(/^(direct|indirect) incomes?$|^income \((direct|indirect)\)$/i.test(g))return 2}return 0};
  const all=cfg.ledgers||[];
  let list=all.map(l=>[l[0],kind(l[1])]).filter(l=>l[1]&&l[0]!==cfg.roundLedger).sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0])).map(l=>l[0]);
  if(!list.length)list=all.map(l=>l[0]); // groups not known: show every ledger
  if(cfg.freightLedger&&!list.includes(cfg.freightLedger))list.unshift(cfg.freightLedger);
  return list;
}
{
  let at=0;
  const refill=()=>{
    const names=expNames();
    for(const sel of document.querySelectorAll('.qexp select,.exprow select')){
      const v=sel.value;sel.replaceChildren();
      for(const n of ['',...new Set(v?[v,...names]:names)]){const o=el('option','',n||'Exp ledger');o.value=n;sel.append(o)}
      sel.value=v;
    }
  };
  const load=async()=>{
    if(!cfg.company||document.hidden||Date.now()-at<30000)return;
    at=Date.now();const company=cfg.company;
    try{
      const read=async t=>(await query(t,'NAME,PARENT')).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'PARENT')]);
      const groups=await read('Group'),ledgers=await read('Ledger');
      if(company!==cfg.company||!ledgers.length)return;
      Object.assign(cfg,{groups,ledgers,ledgersOf:company});store('cfg',cfg);refill();
    }catch(e){at=0} // Tally not reachable: the last saved list stays
  };
  // on app start, on opening Quick Bill or a voucher, and on coming back to the app
  const watch=new MutationObserver(load);
  for(const x of [quick,$('s3')])watch.observe(x,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',load);
  load();
}

// Auto mic: it listens wherever the cursor is. No popup. Red = off, green = listening.
{
  const css=el('style');
  css.textContent=`.miclive{--mc:#16a34a}
#automic{position:fixed;z-index:30;width:28px;height:28px;min-height:0;margin:0;padding:3px;border:1px solid var(--mc,#e53935);border-radius:50%;background:#fff;line-height:0;box-shadow:0 1px 4px #0004}
@media print{#automic{display:none!important}}`;
  document.head.append(css);
  const badge=el('button');badge.id='automic';badge.type='button';badge.hidden=true;badge.setAttribute('aria-label','Speak');
  badge.innerHTML=`<svg data-art viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="pointer-events:none">${MIC_ART}</svg>`;
  document.body.append(badge);

  let field=null,button_=null,job=0,listening=false,timer=0,silent=0,blocked=false,tapped=null;
  const note=m=>{(!quick.hidden?qMsg:$('msg')).textContent=m};
  const usable=x=>!!x&&x.matches?.('input,textarea,select')&&!x.readOnly&&!x.disabled&&!['password','checkbox','radio','file','hidden','button','submit'].includes(x.type);
  const isMic=b=>!!b&&(b.id==='mic'||(b.getAttribute('aria-label')||'').startsWith('Speak'));
  const free=x=>x===qText||x===$('cmd'); // boxes that keep adding lines

  // the mic drawn on or beside this field, if it has one
  const ownMic=x=>{
    const f=x.getBoundingClientRect();
    return [...document.querySelectorAll('button[aria-label^="Speak"]')].find(b=>{
      if(b===badge||!b.getClientRects().length||getComputedStyle(b).visibility==='hidden')return false;
      const r=b.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
      return cy>=f.top-4&&cy<=f.bottom+4&&cx>=f.left&&cx<=f.right+48;
    })||null;
  };
  function place(){
    if(badge.hidden||!field)return;
    const r=field.getBoundingClientRect(),wide=r.width>160;
    badge.style.left=Math.max(2,Math.min(innerWidth-30,wide?r.right-(field.tagName==='SELECT'?60:32):r.right-16))+'px';
    badge.style.top=Math.max(2,wide?r.top+Math.max(0,(Math.min(r.height,48)-28)/2):r.top-22)+'px';
  }
  function paint(on){
    listening=on;
    document.querySelectorAll('.miclive').forEach(b=>b.classList.remove('miclive'));
    const own=button_||(field&&ownMic(field));
    badge.hidden=!field||!!own;
    if(on)(own||badge).classList.add('miclive');
    place();
  }
  function stop(){
    clearTimeout(timer);job++;
    if(listening)Android.stopListening();
    button_=null;paint(false);
  }
  function start(lang){
    clearTimeout(timer);const id=++job;
    paint(true);note('');
    Android.listen(lang,id);
  }
  const langOf=x=>free(x)||x.id==='mnote'||x.id==='jnote'||x===narrBox?cfg.lang:'en-IN';
  // start after a short pause, so moving quickly across fields does not beep on each one
  function follow(x){
    stop();if(!quick.hidden&&x!==qParty&&quick.contains(x)){field=null;return paint(false)}if(x.closest('#s3,#money,#jv')&&!['fparty','fmparty','jdr'].includes(x.id)){field=null;return paint(false)}field=x;silent=0;paint(false);
    if(blocked)return;
    timer=setTimeout(()=>{if(document.activeElement===x&&!pad&&$('modal').hidden&&!document.hidden)start(langOf(x))},300);
  }

  function deliver(x,text){
    if(x===qParty||x===qItem)return qHeard(x,text);
    if(x===qText)return qLine(text);
    if(x===$('cmd'))return x.value=text;
    if(x._voice)return fill(x._voice,text);
    if(x.dataset.f||x.tagName==='SELECT'||x.id==='jdr'||x.id==='jcr')return fill(x,text);
    let v=text.trim();
    if(x.type==='number'||x.inputMode==='decimal')v=spokenNumber(v);
    if(!v)return note('Not matched: "'+text+'". Tap the mic and say it again.');
    x.value=v;
    for(const n of ['input','change'])x.dispatchEvent(new Event(n,{bubbles:true}));
  }

  window.onMicReady=id=>{if(id===job)paint(true)};
  window.onMicResult=(id,text,alts)=>{
    if(id!==job)return;
    const x=field,manual=!!button_,lang=x&&langOf(x);
    job++;button_=null;paint(false);silent=0;
    if(!text)return;
    if(manual)return window.onSpeech(text);
    if(!x)return;
    deliver(x,text);
    // also stay on while a numbered list is open, so "one" picks from it
    if(field===x&&(free(x)||((x===qParty||x===qItem)&&(x===qParty?qPSug:qSug).children.length)||x._open?.()||(x.dataset.f==='name'&&sugg.isConnected&&sugg.children.length)||(x._voice&&listOf(x)?.children.length)))timer=setTimeout(()=>{if(document.activeElement===x)start(lang)},300);
  };
  window.onMicError=(id,code)=>{
    if(id!==job)return;
    const x=field,manual=!!button_;
    // nothing heard: keep listening a few more times while the cursor stays
    if(!manual&&x&&[6,7,8].includes(code)&&++silent<3){paint(false);timer=setTimeout(()=>{if(document.activeElement===x)start(langOf(x))},code===8?800:200);return}
    job++;button_=null;paint(false);
    if(code===-1){blocked=true;return note('Voice typing is not available on this phone. Install or enable the Google app.')}
    if(code===9){blocked=true;return note('Allow the Microphone permission in phone Settings.')}
    if(code===1||code===2)return note('Voice needs internet. Check the connection.');
    if(manual)note('Could not hear. Tap the mic and say it again.');
  };
  window.onMicDenied=()=>{blocked=true;job++;button_=null;paint(false);note('Microphone permission was not given. Tap a mic to ask again.')};

  // the mic buttons: tap a green one to stop, tap a red one to speak
  voice=lang=>{
    if(penMode)return;
    stop();button_=tapped;tapped=null;blocked=false;silent=0;
    start(lang);
  };
  const keepCursor=e=>{if(isMic(e.target.closest?.('button')))e.preventDefault()};
  document.addEventListener('pointerdown',keepCursor,true);
  document.addEventListener('mousedown',keepCursor,true);
  window.addEventListener('click',e=>{
    const b=e.target.closest?.('button');if(!isMic(b))return;
    if(listening&&(b===button_||b===badge||(field&&b===ownMic(field)))){e.preventDefault();e.stopImmediatePropagation();return stop()}
    if(b===badge){e.preventDefault();blocked=false;silent=0;if(field)start(langOf(field));return}
    tapped=b;
  },true);

  document.addEventListener('focusin',e=>{
    if(!usable(e.target))return;
    if(e.target===field&&listening)return;
    follow(e.target);
  });
  const leave=()=>setTimeout(()=>{
    const x=document.activeElement;
    if(field&&x!==field&&!usable(x)){field=null;stop()}
  },150);
  window.qMicStop=()=>{field=null;stop()};
  document.addEventListener('focusout',leave);
  // typing by hand wins over the mic
  document.addEventListener('input',e=>{if(e.isTrusted&&e.target===field)stop()},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  document.addEventListener('scroll',place,true);window.addEventListener('resize',place);
  setInterval(()=>{ // the field was closed or hidden
    if(field&&(!field.isConnected||!field.getClientRects().length)){field=null;stop()}else place();
  },400);
}

// Quick Bill: Receipt, Payment, Contra and Journal as a row and column table, like the item table
{
  const box=el('div'),top=el('div'),body=el('div');
  box.className='qgrid qmoney';top.className='qtop';box.append(top,body);box.hidden=true;qText.before(box);
  qs.textContent+=`#quick .qmoney .qr{grid-template-columns:minmax(0,1fr) 110px}#quick .qmoney.cj .qr{grid-template-columns:minmax(0,1fr) 84px 84px}
#quick .qmoney .qr>*{min-width:0;display:flex;align-items:center;min-height:38px}#quick .qmoney .qr>b,#quick .qmoney .qr>span{padding:6px;font-size:13px}
#quick .qmoney .qr>*+*{justify-content:flex-end}#quick .qmoney .qr input{height:38px;text-align:inherit}
#quick .qmoney .qr select{width:100%;margin:0;border:0;background:transparent;font-size:14px;height:38px;color:#111}
#quick .qmoney .qlab{flex:none;padding-left:6px;font-size:12px;font-weight:700;color:var(--pri)}
#quick .qmoney .qr button{flex:none;width:32px;height:38px;padding:0;border:0;background:transparent}
#quick .qmoney.cj .qtop{justify-content:flex-end}#quick .qmoney .lsug{display:flex;flex-direction:column;max-height:200px;overflow:auto}
#quick .qmoney .lsug:empty{display:none}#quick .qmoney .lsug button{text-align:left;border:0;border-bottom:1px solid #e3e8ee;border-radius:0}`;
  const input=(label,hint,num)=>{const i=el('input');i.autocomplete='off';i.placeholder=hint||'';i.setAttribute('aria-label',label);if(num){i.inputMode='decimal';i.style.textAlign='right'}return i};
  const amt=input('Amount','Amount',true),ref=input('Bill number','optional'),note=input('Narration'),dr=input('Debit ledger','Debit ledger'),cr=input('Credit ledger','Credit ledger');
  const mode=el('select');for(const m of ['Cash','Bank']){const o=el('option','',m);o.value=m;mode.append(o)}mode.setAttribute('aria-label','Cash or Bank');
  const out=[el('span'),el('span'),el('span'),el('span')]; // Dr amount copy, totals
  const row=(cls,...cells)=>{const r=el('div');r.className='qr '+cls;for(const c of cells){const d=el(typeof c==='string'?'b':'div','',typeof c==='string'?c:'');if(typeof c!=='string')d.append(...[].concat(c));r.append(d)}return r};
  const lab=t=>{const s=el('span','',t);s.className='qlab';return s};
  const ledgers=()=>(cfg.ledgers||[]).map(l=>l[0]);
  const lsug=el('div');lsug.className='lsug';
  const pick=(x,name)=>{x.value=name;lsug.innerHTML='';sums()};
  const draw=x=>{
    lsug.innerHTML='';x.closest('.qr').after(lsug);
    for(const o of wordSearch(x.value.trim(),ledgers().map(n=>({text:n}))).slice(0,20)){const b=qBtn(lsug,o.text,()=>pick(x,o.text));b.onpointerdown=e=>e.preventDefault()}
  };
  for(const x of [dr,cr]){x.onfocus=x.oninput=()=>{draw(x);sums()};x.onblur=()=>setTimeout(()=>{if(lsug.previousSibling===x.closest('.qr'))lsug.innerHTML=''},200)}
  const mic=el('button');mic.type='button';mic.innerHTML=qArt(MIC_ART);mic.setAttribute('aria-label','Speak party'); // the only mic on Contra and Journal
  mic.onclick=()=>{closePad();writing=false;micTarget=null;qBox=dr;voice('en-IN')};
  const sums=()=>{
    const v=Number(amt.value)>0?Number(amt.value).toFixed(2):'';
    out[1].textContent=v;out[2].textContent=v;out[3].textContent=v;
  };
  amt.oninput=sums;
  const layout=()=>{
    const cj=qType==='Contra'||qType==='Journal';box.classList.toggle('cj',cj);body.innerHTML='';lsug.innerHTML='';
    amt.style.textAlign='right';
    if(cj)body.append(row('qhead','Particulars','Debit','Credit'),
      row('',[lab('Dr'),dr,mic],amt,el('span')),row('',[lab('Cr'),cr],el('span'),out[1]),
      row('',[lab('Note'),note],el('span'),el('span')),row('qtot','Total',out[2],out[3]));
    else body.append(row('qhead','Particulars','Amount'),row('',mode,amt),row('',[lab('Bill no.'),ref],el('span')),
      row('',[lab('Note'),note],el('span')),row('qtot','Total',out[1]));
    sums();
  };
  {const grid_=qGridDraw;qGridDraw=t=>{
    grid_(t);const money_=isMoney(t),cj=t==='Contra'||t==='Journal';
    box.hidden=!money_;qText.hidden=true;qPF.row.style.display=cj?'none':''; // Contra and Journal have no party
    if(!money_)return;
    layout();if(!cj)top.append(qPF.row);top.append(qDate,qStep);
    qPair.style.display='none';qParty.value='';
  }}
  // words read from a photo or a written line fill the party and the amount
  window.qMoneyRead=()=>{
    if(qGoods())return;
    const text=qNative.get.call(qText);
    if(!text.trim()){for(const x of [amt,ref,note,dr,cr,qParty])x.value='';mode.value='Cash';return sums()}
    const p=qParse();
    if(p.party>=0)qParty.value=parseParties(cfg.parties)[p.party].name;
    if(p.amount)amt.value=p.amount;
    sums();
  };
  const heard=qHeard;
  qHeard=(x,text)=>{
    if(x!==dr&&x!==cr)return heard(x,text);
    const names=ledgers(),words=text.trim().replace(/\.$/,''),n=qNumber(words),open=lsug.previousSibling===x.closest('.qr')?[...lsug.children]:[];
    if(n&&n<=open.length)return open[n-1].click();
    const exact=names.find(l=>norm(l)===norm(words))||(!names.length&&words);
    if(exact){pick(x,exact);if(x===dr)window.qArm?.();return}
    x.value=words;draw(x);qMsg.textContent=lsug.children.length?'List se number boliye, ya poora naam.':'Ledger nahi mila: "'+words+'".';
  };
  {const build=qBuild;qBuild=async()=>{
    if(qGoods())return build();
    if(busy)return;
    const t=qType,cj=t==='Contra'||t==='Journal',sum=amt.value.trim(),date=qDate.value||today();
    const say2=m=>{qMsg.textContent=m};
    if(!(Number(sum)>0))return say2('Amount likhiye.');
    if(cj&&(!dr.value.trim()||!cr.value.trim()))return say2('Debit aur Credit dono ledger chuniye.');
    const list=parseParties(cfg.parties),i=list.findIndex(x=>x.name===qParty.value.trim());
    if(!cj&&i<0)return say2('Party chuniye.');
    closePad();writing=false;quick.hidden=true;
    const set=(id,v)=>{$(id).value=v;for(const n of ['input','change'])$(id).dispatchEvent(new Event(n))};
    if(cj){journal();set('jtype',t);set('jdr',dr.value.trim());set('jcr',cr.value.trim());set('jamt',sum);set('jdate',date);set('jnote',note.value.trim())}
    else{money();set('mtype',t);set('mmode',mode.value);set('mparty',String(i));set('mamt',sum);set('mdate',date);set('mref',ref.value.trim());set('mnote',note.value.trim())}
  }}
  window.qM={box,amt,ref,note,dr,cr,sums,ledgers,match:t=>qHeard(cr,t),first:()=>(qType==='Contra'||qType==='Journal'?dr:qParty).value.trim()};
  if(!quick.hidden)qGridDraw(qType);
}

// Guided billing mic: "done" closes the bill; unrelated speech is ignored
const mDone=a=>a.slice(0,2).some(x=>/^(bill )?(done|complete|डन)( bill)?$/i.test(x.trim().replace(/[.!?]$/,'')));
function mNames(step,sel){
  if(step==='item')return qNames('item');
  if(step==='cr'||step==='jcr')return (cfg.ledgers||[]).map(l=>l[0]);
  if(step==='exp'&&sel)return [...sel.options].filter(o=>o.value).map(o=>o.text);
  return [];
}
function mPick(alts,step,names){
  const a=alts.map(x=>x.trim().replace(/[.!?]$/,'')).filter(Boolean);
  if(!a.length)return '';
  const cmd=a.slice(0,2).find(x=>/^(bas|bus|बस|khatam|khatm|खत्म|finish|stop|ho ?gaya|no|nahi|nahin|नहीं|next|skip|ok|okay|theek|thik|ठीक|aage|आगे|same|sahi)$/i.test(x));
  if(cmd)return cmd;
  if(['qty','rate','gst','mamt','expamt','jamt'].includes(step))return a.find(x=>Number(spokenNumber(x)||qNumber(x))>0)??null;
  if(!['item','exp','cr','jcr'].includes(step)||!names.length)return a[0];
  if(qNumber(a[0]))return a[0];
  for(const x of a){const e=names.find(n=>norm(n)===norm(x));if(e)return e}
  for(const x of a){const b=bestName(x,names);if(b)return b}
  return a.find(x=>x.length>1&&wordSearch(x,names.map(text=>({text}))).length)??null;
}
const mAwake={};
function mKeep(k,on){
  if(mAwake[k]===on)return;mAwake[k]=on;
  window.Android?.keepAwake?.(Object.values(mAwake).some(Boolean));
}

// Quick Bill: only the party mic is shown. After the party is chosen by voice, the mic moves field by field.
{
  const css=el('style');
  css.textContent=`#quick button[aria-label^="Speak"]:not([aria-label="Speak party"]){display:none!important}
body.qnomic #automic{display:none!important}
#gmic{position:fixed;z-index:30;width:28px;height:28px;min-height:0;margin:0;padding:3px;border:1px solid var(--mc,#e53935);border-radius:50%;background:#fff;line-height:0;box-shadow:0 1px 4px #0004}
#gmic.miclive{--mc:#16a34a}.gnow{outline:2px solid #16a34a!important;outline-offset:-2px;background:#f0fdf4!important}
#quick>div>#qco,#quick #qco.out{position:static;margin:6px 10px 0;height:auto;line-height:1.4}`;
  document.head.append(css);
  const badge=el('button');badge.id='gmic';badge.type='button';badge.hidden=true;badge.setAttribute('aria-label','Pause or resume mic');
  badge.innerHTML=qArt(MIC_ART);badge.firstChild.setAttribute('width','20');badge.firstChild.setAttribute('height','20');
  document.body.append(badge);
  let G=null,armed=false,job=1000000,timer=0,misses=0;
  const DONE=/^(bas|bus|बस|khatam|khatm|खत्म|done|finish|stop|ho ?gaya|complete|no|nahi|nahin|नहीं)$/i;
  const NEXT=/^(next|skip|ok|okay|theek|thik|ठीक|aage|आगे|same|sahi)$/i;
  const rows=()=>[...qBody.children],filled=()=>rows().filter(r=>r.q.name.value.trim());
  const qty=t=>spokenNumber(t)||String(qNumber(t)||'');
  const say_=m=>{qMsg.textContent=m};
  const target=()=>!G?null:G.step==='item'?qItem:G.step==='qty'?G.row.q.qty:G.step==='rate'?G.row.q.rate:
    G.step==='exp'?G.exp.querySelector('.explbox'):G.step==='expamt'?G.exp.querySelector('input[type=number]'):
    {mamt:qM.amt,ref:qM.ref,cr:qM.cr,narr:qM.note}[G.step];
  const HINT={item:'Item boliye. Khatam karne ke liye "bas".',qty:'Quantity boliye. Wahi rakhne ke liye "next".',rate:'Rate boliye.',
    exp:'Kharcha ledger boliye, ya "bas".',expamt:'Kharche ki amount boliye.',mamt:'Amount boliye.',ref:'Bill no. boliye, ya "next".',cr:'Credit ledger boliye.',narr:'Narration boliye, ya "bas".'};
  function place(){
    const t=target();badge.hidden=!t;if(!t)return;
    for(const x of quick.querySelectorAll('.gnow'))if(x!==t)x.classList.remove('gnow');
    t.classList.add('gnow');
    const r=t.getBoundingClientRect(),narrow=r.width<110;
    badge.style.left=(narrow?r.left+1:r.right-(t===qItem?62:34))+'px';
    badge.style.top=r.top+Math.max(0,(Math.min(r.height,48)-28)/2)+'px';
  }
  function halt(){clearTimeout(timer);job++;if(G){Android.stopListening();badge.classList.remove('miclive')}}
  function listen(delay=350){
    clearTimeout(timer);const id=++job;
    timer=setTimeout(()=>{if(!G||id!==job)return;G.paused=false;badge.classList.add('miclive');window.Android.hints?.(JSON.stringify(G.step==='item'?qNames('item').slice(0,500):[]));Android.listen(G.step==='narr'?cfg.lang:'en-IN',id)},delay);
  }
  function end(msg){
    halt();G=null;badge.hidden=true;
    for(const x of quick.querySelectorAll('.gnow'))x.classList.remove('gnow');
    for(const x of quick.querySelectorAll('input'))x.removeAttribute('data-quiet');
    qItem.removeAttribute('inputmode');
    if(msg!==undefined)say_(msg);
  }
  function finish(){
    for(const r of [...qExps.children].slice(1))if(!r.querySelector('input[type=number]').value)r.remove();
    qSug.innerHTML='';end('Bill poora ho gaya. Check karke Create Invoice dabaiye.');
  }
  function go_(step){
    halt();document.activeElement?.blur?.();misses=0;
    for(const l of [qSug,qPSug])l.innerHTML='';
    if(expList)expList.innerHTML='';
    G.step=step;
    if(step==='item'){qPlaceItem();G.had=new Set(filled());qItem.value='';qItem.inputMode='none';
      const r=qIF.row.parentElement;qBody.scrollTop=Math.max(0,r.offsetTop-qBody.offsetTop-qBody.clientHeight+r.offsetHeight)}
    if(step==='exp'){
      if(!expNames().length)return finish();
      let r=qExps.lastElementChild;
      if(!r||r.querySelector('input[type=number]').value){qExpRow();r=qExps.lastElementChild}
      G.exp=r;r.querySelector('.explbox').inputMode='none';
    }
    say_(HINT[step]);target().scrollIntoView({block:'nearest'});place();listen();
  }
  // moves on only when the present field is really filled (by voice or by tapping a list entry)
  function check(){
    if(!G)return;
    if(G.step==='cr'&&qM.cr.value.trim()&&qM.ledgers().includes(qM.cr.value))return go_('narr');
    if(G.step==='item'){
      const row=filled().find(r=>!G.had.has(r));
      if(row){G.row=row;go_(row.q.exp?'item':'qty')}
    }else if(G.step==='exp'){
      if(G.exp.querySelector('select').value)go_('expamt');
    }else if(G.step==='expamt'){
      if(Number(G.exp.querySelector('input[type=number]').value)>0)go_('exp');
    }
  }
  function heard(text,alts){
    const all=alts?.length?alts:[text];
    if(mDone(all))return finish();
    const cmd=mCmd(all);
    if(cmd){
      const last=filled().pop();
      if(!last){say_('No item to change.');return listen()}
      if(cmd==='del'){last.remove();qAmounts();return go_('item')}
      G.row=last;return go_(cmd);
    }
    text=mPick(all,G.step,mNames(G.step,G.step==='exp'?G.exp.querySelector('select'):null));
    if(text===null){say_('Not recognised. Please say it again.');return listen()}
    const t=text.trim().replace(/[.!?]$/,'');
    if(!t)return listen();
    const s=G.step;
    if(DONE.test(t)){
      if(s==='item')return go_('exp');
      if(s==='exp'||s==='expamt')return finish();
    }
    if(s==='item'){qHeard(qItem,t);check();if(G&&G.step==='item'){if(qSug.children.length)qMsg.textContent='List se number boliye, ya poora naam.';listen()}return}
    if(s==='exp'){fill(G.exp.querySelector('select'),t);document.activeElement?.blur?.();check();if(G&&G.step==='exp')listen();return}
    const cj=qType==='Contra'||qType==='Journal';
    if(s==='cr'){qM.match(t);check();if(G&&G.step==='cr')listen();return}
    if(s==='narr'){if(!DONE.test(t))qM.note.value=t;return finish()}
    if(s==='ref'){if(!NEXT.test(t)&&!DONE.test(t))qM.ref.value=t;return go_('narr')}
    const n=qty(t),ok=Number(n)>0;
    if(s==='qty'||s==='rate'){
      const box=G.row.q[s];
      if(ok){box.value=n;G.row.oninput()}
      if(ok||(NEXT.test(t)&&box.value))return go_(s==='qty'&&!G.row.q.rate.value?'rate':'item');
    }else if(ok&&s==='expamt'){
      const a=G.exp.querySelector('input[type=number]');a.value=n;a.dispatchEvent(new Event('input',{bubbles:true}));qAmounts();return check();
    }else if(ok&&s==='mamt'){qM.amt.value=n;qM.sums();return go_(cj?'cr':'ref')}
    say_('Samajh nahi aaya: "'+t+'". Dobara boliye.');listen();
  }
  const ready=window.onMicReady,result=window.onMicResult,fail=window.onMicError,denied=window.onMicDenied;
  window.onMicReady=id=>{if(id<1000000)ready(id)};
  window.onMicResult=(id,text,alts)=>{if(id<1000000)return result(id,text,alts);if(G&&id===job){job++;misses=0;badge.classList.remove('miclive');heard(text,alts)}};
  window.onMicError=(id,code)=>{
    if(id<1000000)return fail(id,code);
    if(!G||id!==job)return;
    badge.classList.remove('miclive');
    if(code!==9&&code!==-1)return listen(code===8?800:code<5?2000:300);
    G.paused=true;job++;say_('Mic ruk gaya. Dobara bolne ke liye mic dabaiye.');
  };
  window.onMicDenied=()=>{if(G){end('Microphone permission nahi mili.')}else denied()};
  badge.onclick=()=>{if(!G)return;if(G.paused){misses=0;say_(HINT[G.step]);listen(0)}else{halt();G.paused=true;say_('Mic roka gaya. Chalu karne ke liye mic dabaiye.')}};
  // start: only when the party was spoken
  const hear=qHeard;
  qHeard=(box,text)=>{if(box===qParty&&!G)armed=true;hear(box,text)};
  const begin=()=>{
    const cj=qType==='Contra'||qType==='Journal',party=qGoods()?qParty.value.trim():qM.first();
    if(!armed||G||quick.hidden||!(cj?qM.ledgers().includes(party):qNames('party').includes(party)))return;
    armed=false;window.qMicStop?.();
    G={};
    if(qGoods())go_('item');else go_('mamt');
  };
  window.qArm=()=>{armed=true};
  qParty.addEventListener('input',e=>{if(e.isTrusted)armed=false});
  // touching a field by hand, Clear, Create Invoice, another voucher type or the party mic ends the guided mic
  quick.addEventListener('pointerdown',e=>{
    if(!G||!e.isTrusted)return;
    const b=e.target.closest('button');
    if(e.target.closest('input,select,textarea')||b&&!b.closest('.qsug')&&b!==badge)end('');
  },true);
  document.addEventListener('visibilitychange',()=>{if(!G)return;if(document.hidden)halt();else if(!G.paused){misses=0;listen(600)}});
  const coName=$('qco');
  setInterval(()=>{
    document.body.classList.toggle('qnomic',!quick.hidden);
    // company name: top of the bill table; above the text box for Receipt, Payment, Contra and Journal
    if(coName){const home=qGoods()?qGrid:qM.box;if(coName.parentNode!==home)home.append(coName)}
    if(G&&(quick.hidden||G.type&&G.type!==qType))return end('');
    mKeep('quick',!!G&&!G.paused);
    if(G){G.type=qType;check();place()}else begin();
  },300);
}

// New voucher screens: only the first party / ledger mic is shown; after it is spoken the mic moves field by field.
{
  const FIRST=['fparty','fmparty','jdr'];
  for(const id of FIRST)$(id).nextElementSibling?.classList.add('gparty');
  const css=el('style');
  css.textContent=`:is(#s3,#money,#jv) button[aria-label^="Speak"]:not(.gparty){display:none!important}
:is(#s3,#money,#jv) button.gparty{visibility:visible!important}
body.vnomic #automic{display:none!important}
#vmic{position:fixed;z-index:30;width:28px;height:28px;min-height:0;margin:0;padding:3px;border:1px solid var(--mc,#e53935);border-radius:50%;background:#fff;line-height:0;box-shadow:0 1px 4px #0004}
#vmic.miclive{--mc:#16a34a}
#vhint{position:fixed;z-index:29;left:8px;right:8px;bottom:8px;margin:0;padding:10px 12px;border:2px solid #16a34a;border-radius:10px;background:#fff;color:#111;font-size:14px;box-shadow:0 4px 12px #0003}`;
  document.head.append(css);
  const badge=el('button'),hint=el('p'),base=2000000;
  badge.id='vmic';badge.type='button';badge.hidden=true;badge.setAttribute('aria-label','Pause or resume mic');
  badge.innerHTML=qArt(MIC_ART);badge.firstChild.setAttribute('width','20');badge.firstChild.setAttribute('height','20');
  hint.id='vhint';hint.hidden=true;hint.setAttribute('role','status');document.body.append(badge,hint);
  let G=null,armed=false,job=base,timer=0,misses=0,hintT=0;
  const DONE=/^(bas|bus|बस|khatam|khatm|खत्म|done|finish|stop|ho ?gaya|complete|no|nahi|nahin|नहीं)$/i,NEXT=/^(next|skip|ok|okay|theek|thik|ठीक|aage|आगे|same|sahi)$/i;
  const say_=(m,ms)=>{clearTimeout(hintT);hint.textContent=m;hint.hidden=!m;if(ms)hintT=setTimeout(()=>hint.hidden=true,ms)};
  const screen=()=>quick.hidden?screenNow():null;
  setInterval(()=>mKeep('new',!!G&&!G.paused),500);
  const picked=()=>S.items.filter(i=>i.item!=='').length;
  const cell=f=>G.row.querySelector(`[data-f=${f}]`);
  const expRow=()=>[...document.querySelectorAll('.exprow')].find(r=>r.e===G.e);
  const selected=()=>({s3:$('party').value,money:$('mparty').value,jv:$('jdr').value.trim()})[screen()?.id];
  // [field on screen, what to say]
  const STEP={
    item:[()=>G.row.querySelector('[data-f=name]'),'Item boliye. Khatam karne ke liye "bas".'],
    qty:[()=>cell('qty'),'Quantity boliye.'],rate:[()=>cell('rate'),'Rate boliye.'],gst:[()=>cell('gst'),'GST % boliye.'],
    exp:[()=>expRow()?.querySelector('.explbox'),'Kharcha ledger boliye, ya "bas".'],
    expamt:[()=>expRow()?.querySelector('[aria-label=Amount]'),'Kharche ki amount boliye.'],
    narr:[()=>narrBox,'Narration boliye, ya "bas".'],
    mamt:[()=>$('mamt'),'Amount boliye.'],mref:[()=>$('mref'),'Bill no. boliye, ya "next".'],mnote:[()=>$('mnote'),'Narration boliye, ya "bas".'],
    jamt:[()=>$('jamt'),'Amount boliye.'],jcr:[()=>$('jcr'),'Credit ledger boliye.'],jnote:[()=>$('jnote'),'Narration boliye, ya "bas".']
  };
  const target=()=>G&&STEP[G.step]?.[0]();
  function place(){
    const t=target();badge.hidden=!t;
    for(const x of document.querySelectorAll(':is(#s3,#money,#jv) .gnow'))if(x!==t)x.classList.remove('gnow');
    if(!t)return;t.classList.add('gnow');
    const r=t.getBoundingClientRect(),narrow=r.width<110;
    badge.style.left=Math.max(2,narrow?r.left-26:r.right-30)+'px';
    badge.style.top=r.top+Math.max(0,(Math.min(r.height,48)-28)/2)+'px';
  }
  function halt(){clearTimeout(timer);job++;if(G){Android.stopListening();badge.classList.remove('miclive')}}
  function listen(delay=350){
    clearTimeout(timer);const id=++job;
    timer=setTimeout(()=>{if(!G||id!==job)return;G.paused=false;badge.classList.add('miclive');window.Android.hints?.(JSON.stringify(G.step==='item'?qNames('item').slice(0,500):[]));Android.listen(/narr|note/.test(G.step)?cfg.lang:'en-IN',id)},delay);
  }
  function end(msg){
    if(!G)return;
    halt();G=null;badge.hidden=true;
    for(const x of document.querySelectorAll(':is(#s3,#money,#jv) .gnow'))x.classList.remove('gnow');
    for(const x of document.querySelectorAll('[data-nokey]')){x.removeAttribute('inputmode');if(x.dataset.nokey)x.inputMode=x.dataset.nokey;delete x.dataset.nokey}
    say_(msg||'',6000);
  }
  const finish=()=>{sugg.remove();end('Bill poora ho gaya. Check karke Post ya Save dabaiye.')};
  function go_(step){
    halt();document.activeElement?.blur?.();misses=0;sugg.remove();if(expList)expList.innerHTML='';
    G.step=step;
    if(step==='item'){
      const last=grid.lastChild;
      if(!last||last.querySelector('[data-f=name]').value.trim())addRow();
      G.row=grid.lastChild;G.had=picked();
    }
    if(step==='exp'){
      if(!expNames().length)return go_('narr');
      S.exp=S.exp||[];G.e=S.exp.find(e=>!e.ledger&&!String(e.amount??''));
      if(!G.e){G.e={ledger:'',amount:'',withGst:true,gst:''};S.exp.push(G.e)}
      drawExp();
    }
    const t=target();if(!t)return end('');
    if(t.dataset.nokey===undefined){t.dataset.nokey=t.getAttribute('inputmode')||'';t.inputMode='none'} // no keyboard while speaking
    say_(STEP[step][1]);t.scrollIntoView({block:'center'});place();listen();
  }
  function afterQty(){
    if(!cell('rate').value)return go_('rate');
    if(G.row.classList.contains('ng')&&!cell('gst').value)return go_('gst');
    go_('item');
  }
  function dropEmptyExp(){S.exp=(S.exp||[]).filter(e=>e.ledger||String(e.amount??''));drawExp()}
  // moves on only when the present field is really filled (by voice or by tapping a list entry)
  function check(){
    if(!G)return;
    if(G.step==='item'&&picked()>G.had)go_('qty');
    else if(G.step==='exp'&&G.e.ledger)go_('expamt');
    else if(G.step==='expamt'&&Number(G.e.amount)>0)go_('exp');
    else if(G.step==='jcr'&&$('jcr').value.trim())go_('jnote');
  }
  const put=(x,v)=>{x.value=v;for(const n of ['input','change'])x.dispatchEvent(new Event(n,{bubbles:true}))};
  const retry=m=>{if(m)say_(m);listen()};
  function heard(text,alts){
    const all=alts?.length?alts:[text];
    if(mDone(all))return finish();
    const cmd=mCmd(all);
    if(cmd==='del'){
      for(let k=S.items.length-1;k>=0;k--)if(S.items[k].item!==''){S.items.splice(k,1);list();return go_('item')}
      say_('No item to remove.');return listen();
    }
    if(cmd){
      const prev=G.step==='item'?G.row.previousElementSibling:G.row;
      if(!prev?.querySelector(`[data-f=${cmd}]`)){say_('No item to change.');return listen()}
      G.row=prev;return go_(cmd);
    }
    text=mPick(all,G.step,mNames(G.step,G.step==='exp'?expRow()?.querySelector('select'):null));
    if(text===null){say_('Not recognised. Please say it again.');return listen()}
    const t=text.trim().replace(/[.!?]$/,''),s=G.step;
    if(!t)return listen();
    if(DONE.test(t)){
      if(s==='item')return go_('exp');
      if(s==='exp'||s==='expamt'){dropEmptyExp();return go_('narr')}
      if(['narr','mref','mnote','jnote'].includes(s))return finish();
    }
    if(s==='item'){
      const x=target(),list=sugg.isConnected?[...sugg.querySelectorAll('button')]:[],n=qNumber(t),k=parseItems(cfg.items).findIndex(i=>norm(i.name)===norm(t));
      if(n&&n<=list.length)list[n-1].click();else if(k>=0)G.row.pick(k);else{x.value=t;x.oninput()}
      document.activeElement?.blur?.();check();
      if(G?.step==='item')retry(sugg.isConnected&&sugg.children.length?'List se number boliye, ya poora naam.':'Item nahi mila: "'+t+'". Dobara boliye.');
      return;
    }
    if(s==='exp'){fill(expRow().querySelector('select'),t);document.activeElement?.blur?.();check();if(G?.step==='exp')retry();return}
    if(s==='jcr'){fill($('jcr'),t);check();if(G?.step==='jcr')retry('Ledger nahi mila: "'+t+'". Dobara boliye.');return}
    if(s==='narr'){put(narrBox,t);return finish()}
    if(s==='mnote'||s==='jnote'){put($(s),t);return finish()}
    if(s==='mref'){if(!NEXT.test(t))put($('mref'),t);return go_('mnote')}
    const n=spokenNumber(t)||String(qNumber(t)||''),ok=s==='gst'?n!=='':Number(n)>0;
    if(!ok&&!(NEXT.test(t)&&target().value))return retry('Samajh nahi aaya: "'+t+'". Number boliye.');
    if(ok)put(target(),n);
    if(s==='qty')afterQty();
    else if(s==='rate'){if(G.row.classList.contains('ng')&&!cell('gst').value)go_('gst');else go_('item')}
    else if(s==='gst')go_('item');
    else if(s==='expamt')check();
    else go_(s==='mamt'?'mref':'jcr');
  }
  const ready=window.onMicReady,result=window.onMicResult,fail=window.onMicError,denied=window.onMicDenied;
  window.onMicReady=id=>{if(id<base)ready(id)};
  window.onMicResult=(id,text,alts)=>{
    if(id>=base){if(G&&id===job){job++;misses=0;badge.classList.remove('miclive');heard(text,alts)}return}
    // speech typed by the auto mic into a party box picks the name itself
    const box=document.activeElement;
    if(!G&&screen()&&FIRST.includes(box?.id)&&text){
      window.qMicStop?.();box.blur();armed=true;
      return fill(box.id==='jdr'?box:$(box.id==='fparty'?'party':'mparty'),text);
    }
    result(id,text,alts);
  };
  window.onMicError=(id,code)=>{
    if(id<base)return fail(id,code);
    if(!G||id!==job)return;
    badge.classList.remove('miclive');
    if(code!==9&&code!==-1)return listen(code===8?800:code<5?2000:300);
    G.paused=true;job++;say_('Mic ruk gaya. Dobara bolne ke liye mic dabaiye.');
  };
  window.onMicDenied=()=>{if(G)end('Microphone permission nahi mili.');else denied()};
  badge.onclick=()=>{if(!G)return;if(G.paused){misses=0;say_(STEP[G.step][1]);listen(0)}else{halt();G.paused=true;say_('Mic roka gaya. Chalu karne ke liye mic dabaiye.')}};
  // start only when the first name was spoken
  const prev=fill;
  fill=(x,said)=>{if(!G&&screen()&&[$('party'),$('mparty'),$('jdr')].includes(x))armed=true;prev(x,said)};
  for(const id of FIRST)$(id).addEventListener('input',e=>{if(e.isTrusted)armed=false});
  document.addEventListener('pointerdown',e=>{
    if(!e.isTrusted)return;
    if(e.target.closest('.gparty')){armed=false;return end('')}
    if(G&&!e.target.closest('.sg,#explist,#vmic')&&e.target.closest('input,select,textarea,button'))end('');
  },true);
  document.addEventListener('visibilitychange',()=>{if(!G)return;if(document.hidden)halt();else if(!G.paused){misses=0;listen(600)}});
  let at='';
  setInterval(()=>{
    const s=screen(),now=s?s.id+document.body.dataset.type:'';
    document.body.classList.toggle('vnomic',!!s);
    if(now!==at){at=now;armed=false;end('')}
    if(!s||!$('modal').hidden)return end('');
    if(G){check();return place()}
    if(armed&&selected()){
      armed=false;window.qMicStop?.();document.activeElement?.blur?.();G={};
      go_(s.id==='s3'?'item':s.id==='money'?'mamt':'jamt');
    }
  },300);
}

// Camera and gallery on every voucher, right after No. (after the type name where there is no No. box).
// The photo fills the voucher that is open: photoType tells understand() which one that is.
{
  const css=document.createElement('style');
  css.textContent=`.billpics{display:flex;gap:3px;flex:none;align-items:center}
.billpics button{width:28px;height:24px;min-height:0;margin:0;padding:0;border:1px solid var(--line);border-radius:6px;background:#fff;color:#111;line-height:0}
.billpics svg{width:18px!important;height:18px!important}
.ttop{gap:4px!important}.ttop .ttag{min-width:0!important;padding-left:5px!important;padding-right:5px!important}
#tsheet .tno input{width:56px!important}#tsheet .tdate,.ts .tdate{margin-left:auto}`;
  document.head.append(css);
  let armed=0;
  const add=(after,type,filled)=>{
    const row=el('span','billpics');
    for(const [name,icon,open] of [['Camera',qCam,()=>Android.takePhoto()],['Gallery',qGal,()=>Android.pickPhoto()]]){
      const b=button('',()=>{
        if(busy)return;
        if(filled()&&Date.now()-armed>8000){armed=Date.now();return say('The photo will replace what is entered here. Tap again to continue.')}
        armed=0;photoType=type();open();
      });
      b.type='button';b.innerHTML=icon.innerHTML;b.setAttribute('aria-label','Bill photo: '+name);row.append(b);
    }
    after.after(row);
  };
  add(noLabel,()=>S.type,()=>S.items.some(x=>x.item!==''));
  add($('mtype'),()=>$('mtype').value,()=>!!$('mamt').value);
  add($('jtype'),()=>$('jtype').value,()=>!!$('jamt').value);
}

// Tally masters: one form for every creation type
{
  // field: [key,label,kind,choices or master type]
  const N=[['name','Name'],['alias','Alias']],U=t=>['parent','Under','list',t],yn=['No','Yes'];
  const src=['As per Company/Stock Group','Specify Details Here'];
  const GST=[['hsnsrc','HSN/SAC Details','sel',src],['hsn','HSN/SAC'],['hsndesc','Description'],['gstsrc','GST Rate Details','sel',src],['tax','Taxability Type','sel',['','Taxable','Exempt','Nil Rated']],['gst','GST Rate %','num']];
  const forms=()=>({
    'Ledger':[...N,U('Group'),['ISBILLWISEON','Maintain balances bill-by-bill','sel',yn],['BILLCREDITPERIOD','Default credit period (e.g. 30 Days)'],['ISINTERESTON','Activate interest calculation','sel',yn],['','Statutory Details','head'],['ISTDSAPPLICABLE','Is TDS Deductible','sel',yn],
      ['','Mailing Details','head'],['mail','Name'],['addr','Address','area'],['state','State','',0,cfg.state||'Uttar Pradesh'],['country','Country','',0,'India'],['pin','Pincode','num'],['LEDGERMOBILE','Mobile'],['EMAIL','Email'],
      ['','Banking Details','head'],['bankyn','Provide bank details','sel',yn],['BANKDETAILS','Bank account number'],['IFSCODE','IFSC code'],['BANKINGCONFIGBANK','Bank name'],
      ['','Tax Registration Details','head'],['INCOMETAXNUMBER','PAN/IT No.'],['reg','Registration type','sel',['Regular','Composition','Unregistered/Consumer','']],['gstin','GSTIN / UIN'],
      ['','Opening Balance','head'],['ob','Amount','num'],['dc','Dr / Cr','sel',['Dr','Cr']],['','More details','head'],['CREDITLIMIT','Credit limit','num'],['TAXTYPE','Type of duty/tax','sel',['','GST','Others']],['GSTDUTYHEAD','GST tax type','sel',['','CGST','SGST/UTGST','IGST','Cess']],['RATEOFTAXCALCULATION','Tax rate %','num']],
    'Group':[...N,U('Group'),['ISSUBLEDGER','Group behaves like a sub-ledger','sel',yn],['ISADDABLE','Nett Debit/Credit balances for reporting','sel',yn],['BASICGROUPISCALCULABLE','Used for calculation (taxes, discounts)','sel',yn],['ADDLALLOCTYPE','Method to allocate in purchase invoice','sel',['','Appropriate by Qty','Appropriate by Value']],['ISTDSAPPLICABLE','TDS applicable','sel',yn]],
    'Stock Item':[...N,U('StockGroup'),['unit','Units','list','Unit'],['CATEGORY','Category','list','StockCategory'],['','Statutory Details','head'],['GSTAPPLICABLE','GST applicability','sel',['Applicable','Not Applicable']],...GST,['GSTTYPEOFSUPPLY','Type of Supply','sel',['Goods','Services','Capital Goods']],['','Opening Balance','head'],['oq','Quantity','num'],['or','Rate per unit','num']],
    'Stock Group':[...N,U('StockGroup'),['ISADDABLE','Should quantities of items be added','sel',yn],['','Statutory Details','head'],...GST],
    'Stock Category':[...N,U('StockCategory')],
    'Unit':[['utype','Type','sel',['Simple','Compound']],['name','Symbol'],['ORIGINALNAME','Formal name'],['GSTREPUOM','Unit Quantity Code (UQC)','sel',['','BAG-BAGS','BOX-BOX','BTL-BOTTLES','DOZ-DOZENS','GMS-GRAMMES','KGS-KILOGRAMS','LTR-LITRES','MLT-MILILITRE','MTR-METERS','NOS-NUMBERS','PAC-PACKS','PCS-PIECES','QTL-QUINTAL','SET-SETS','TON-TONNES','OTH-OTHERS']],['DECIMALPLACES','Number of decimal places (0-4)','num',0,'0'],['','Compound unit','head'],['first','First unit','list','Unit'],['CONVERSION','Conversion','num'],['second','Second unit','list','Unit']],
    'Godown':[...N,U('Godown'),['addr','Address','area']],
    'Cost Category':[...N,['ALLOCATEREVENUE','Allocate revenue items','sel',['Yes','No']],['ALLOCATENONREVENUE','Allocate non-revenue items','sel',yn]],
    'Cost Centre':[...N,['CATEGORY','Category','list','CostCategory'],U('CostCentre')],
    'Currency':[['name','Symbol'],['MAILINGNAME','Formal name'],['DECIMALPLACES','Decimal places','num'],['ISSUFFIX','Symbol after amount','sel',yn]],
    'Voucher Type':[...N,['parent','Select type of voucher','list','VoucherType'],['MAILINGNAME','Abbreviation'],['ISACTIVE','Activate this Voucher Type','sel',['Yes','No']],['NUMBERINGMETHOD','Method of Voucher Numbering','sel',['Automatic','Automatic (Manual Override)','Manual','Multi-user Auto','None']],['USEZEROENTRIES','Allow zero-valued transactions','sel',yn],['ISOPTIONAL',"Make 'Optional' by default",'sel',yn],['COMMONNARRATION','Allow narration in voucher','sel',['Yes','No']],['MULTINARRATION','Narration for each ledger','sel',yn],['','Printing','head'],['PRINTAFTERSAVE','Print voucher after saving','sel',yn]],
    'Budget':[['name','Name'],U('Budget'),['from','From date','date'],['to','To date','date']]
  });
  let M=forms();
  const kindOf=type=>type.replace(/ /g,'');
  const view=el('div');view.id='mform';view.hidden=true;view.style.cssText='position:fixed;inset:0;z-index:5;background:var(--bg);overflow:auto;padding:16px';
  document.body.append(view);
  let inputs,saving=false,alter=false;
  // Alter: show the saved values, and send only what the user changes
  let orig={},loading=false;
  const FROM={parent:['PARENT'],unit:['BASEUNITS'],mail:['MAILINGNAME'],state:['LEDSTATENAME','STATE'],country:['COUNTRYNAME','COUNTRY'],pin:['PINCODE'],gstin:['PARTYGSTIN','GSTIN'],reg:['GSTREGISTRATIONTYPE'],hsn:['HSNCODE'],hsndesc:['HSN'],tax:['TAXABILITY']};
  const GROUPS=[['mail','addr','state','country','pin'],['reg','gstin'],['ob','dc'],['oq','or','unit'],['hsn','hsndesc','hsnsrc'],['gst','tax','gstsrc']];
  async function load(){
    const type=curType,name=inputs.name.value.trim(),mine=inputs,info=view.querySelector('[role=status]');
    for(const k in mine)if(k!=='name')mine[k].value='';
    orig={};if(!name)return;
    loading=true;info.textContent='Loading saved values...';
    try{
      const keys=Object.keys(mine).filter(k=>/^[A-Z]+$/.test(k));
      const f=['NAME','PARENT','BASEUNITS','OPENINGBALANCE','OPENINGRATE','MAILINGNAME','ADDRESS','LEDSTATENAME','COUNTRYNAME','PINCODE','PARTYGSTIN','GSTREGISTRATIONTYPE',...keys,'LEDMAILINGDETAILS.*','LEDGSTREGDETAILS.*','GSTDETAILS.*','HSNDETAILS.*'];
      const e=(await query(kindOf(type),[...new Set(f)].join(','))).find(x=>x.getAttribute('NAME')===name);
      if(mine!==inputs||mine.name.value.trim()!==name)return;
      if(!e){info.textContent='Name not found in Tally.';return}
      const set=(k,x)=>{
        const i=mine[k];x=String(x??'').replace(/\u0004/g,'').trim();if(!i||!x)return;
        if(i.options){const o=[...i.options].find(o=>o.value.toLowerCase()===x.toLowerCase());if(o)i.value=o.value}else i.value=x;
      };
      for(const k in mine)if(k!=='name')set(k,val(e,...(FROM[k]||[k])));
      set('addr',[...e.getElementsByTagName('ADDRESS')].map(a=>a.textContent.trim()).filter((a,n,l)=>a&&l.indexOf(a)===n).join('\n'));
      const num=t=>parseFloat(String(val(e,t)).replace(/,/g,''))||0,ob=num('OPENINGBALANCE');
      if(ob&&mine.ob){set('ob',Math.abs(ob));set('dc',ob<0?'Dr':'Cr')}
      if(ob&&mine.oq){set('oq',Math.abs(ob));set('or',num('OPENINGRATE'))}
      if(mine.gst)set('gst',gstRate(e));
      if(mine.hsnsrc&&(mine.hsn.value||mine.hsndesc.value))set('hsnsrc','Specify Details Here');
      if(mine.gstsrc&&mine.gst.value!=='')set('gstsrc','Specify Details Here');
      for(const k in mine)orig[k]=mine[k].value.trim();
      info.textContent='Saved values loaded. Change what you need.';
    }catch(err){if(mine===inputs)info.textContent='Could not load saved values. Only the fields you fill will change.'}
    finally{loading=false}
  }
  window.mAlter=(type,name)=>{alter=true;open(type);inputs.name.value=name;load()};
  let curType;
  function open(type){
    M=forms();inputs={};curType=type;orig={};view.hidden=false;
    const close=el('button','sec','Close'),save=el('button','ok','Create in Tally'),info=el('p'),lists={};
    close.onclick=()=>view.hidden=true;info.setAttribute('role','status');
    view.replaceChildren(close,el('h2','',type+(alter?' alteration':' creation')));
    if(alter){save.textContent='Save changes in Tally';view.append(el('p','','Pick the name. Only the fields you fill are changed. Fill the whole address/GST block together.'))}
    const fields=[...M[type],...(type==='Stock Item'?[['godowns','Godown / batch opening: one line each as Godown, Batch, Qty, Rate','area']]:[]),['more','Other Tally fields: one per line as XMLTAG=value','area']];
    for(let [key,label,kind,opt,def] of fields){
      if(kind==='head'){view.append(el('h3','',label));continue}
      if(alter&&key==='name'){kind='list';opt=kindOf(type)}
      const wrap=el('label','',label),x=el(kind==='sel'?'select':kind==='area'?'textarea':'input');
      if(kind==='sel'&&alter)x.append(new Option('Keep as is',''));
      if(kind==='sel')for(const o of opt)x.append(new Option(o||'Not applicable',o));
      if(kind==='num')x.inputMode='decimal';
      if(kind==='date')x.type='date';
      if(kind==='list'){
        const d=el('datalist');d.id='ml_'+key;x.setAttribute('list',d.id);view.append(d);
        (lists[opt]=lists[opt]||[]).push(d);
      }
      if(def&&!alter)x.value=def;
      inputs[key]=x;wrap.append(x);view.append(wrap);
    }
    view.append(info,save);
    if(alter)inputs.name.onchange=load;
    for(const t in lists)query(t,'NAME').then(r=>{for(const d of lists[t])d.replaceChildren(...r.map(e=>e.getAttribute('NAME')).filter(Boolean).map(n=>new Option(n,n)))}).catch(()=>{info.textContent='Could not load lists from Tally. Type the names.'});
    save.onclick=async()=>{
      if(saving||loading)return;saving=true;info.textContent='Creating...';
      try{await create(type);open(type);view.querySelector('[role=status]').textContent=(alter?'✅ Saved in Tally. Refresh data from Tally.':'✅ Created in Tally')}
      catch(e){info.textContent=e.message}
      saving=false;
    };
  }
  async function create(type){
    const v={};for(const k in inputs)v[k]=inputs[k].value.trim();
    if(alter){
      const changed=k=>k in v&&v[k]!==(orig[k]??'');
      const keep=new Set(Object.keys(v).filter(changed));
      for(const g of GROUPS)if(g.some(changed))for(const k of g)keep.add(k);
      for(const k in v)if(k!=='name'&&!keep.has(k))v[k]='';
      const found=(await query(kindOf(type),'NAME')).some(e=>e.getAttribute('NAME')===v.name);
      if(!found)throw new Error('Pick an existing name from the list');
    }
    const compound=!alter&&v.utype==='Compound';
    if(compound&&!(v.first&&v.second))throw new Error('Choose both units');
    if(compound){if(!(Number(v.CONVERSION)>0))throw new Error('Enter the conversion');v.name=v.first+' of '+v.CONVERSION+' '+v.second}
    if(!v.name)throw new Error('Enter the name');
    const now=new Date(),fy=(now.getMonth()<3?now.getFullYear()-1:now.getFullYear())+'0401';
    const list=(n,body)=>`<${n}.LIST>${body}</${n}.LIST>`,opt=(n,x)=>x?tag(n,x):'';
    let x=tag('NAME',v.name);
    if(v.alias)x+=list('LANGUAGENAME',`<NAME.LIST TYPE="String">${tag('NAME',v.name)}${tag('NAME',v.alias)}</NAME.LIST>`+tag('LANGUAGEID','1033'));
    for(const k in v)if(/^[A-Z]+$/.test(k))x+=opt(k,v[k]);
    x+=opt('PARENT',v.parent);
    const address=v.addr?`<ADDRESS.LIST TYPE="String">${v.addr.split('\n').map(a=>tag('ADDRESS',a)).join('')}</ADDRESS.LIST>`:'';
    if(type==='Ledger'){
      if(!alter&&!v.parent)throw new Error('Choose "Under" group');
      if(Number(v.ob)&&!v.dc)throw new Error('Choose Dr or Cr');
      if(Number(v.ob))x+=tag('OPENINGBALANCE',(v.dc==='Dr'?-1:1)*Math.abs(Number(v.ob)));
      x+=address+opt('MAILINGNAME',v.mail)+opt('LEDSTATENAME',v.state)+opt('COUNTRYNAME',v.country)+opt('PINCODE',v.pin)+opt('PARTYGSTIN',v.gstin.toUpperCase())+opt('GSTREGISTRATIONTYPE',v.reg);
      if(v.mail||v.addr||v.state)x+=list('LEDMAILINGDETAILS',tag('APPLICABLEFROM',fy)+address+opt('MAILINGNAME',v.mail||v.name)+opt('STATE',v.state)+opt('COUNTRY',v.country)+opt('PINCODE',v.pin));
      if(v.reg||v.gstin)x+=list('LEDGSTREGDETAILS',tag('APPLICABLEFROM',fy)+opt('GSTREGISTRATIONTYPE',v.reg)+opt('GSTIN',v.gstin.toUpperCase()));
    }
    if(type==='Godown')x+=address;
    if(type==='Unit'&&!alter){
      x+=tag('ISSIMPLEUNIT',compound?'No':'Yes');
      if(compound)x+=tag('BASEUNITS',v.first)+tag('ADDITIONALUNITS',v.second);
    }
    if(type==='Stock Item'){
      x+=opt('BASEUNITS',v.unit);
      const rows=v.godowns.split('\n').filter(l=>l.trim()).map(l=>{
        const [g,b,qty,rate]=l.split(',').map(t=>t.trim());
        if(!g||!(Number(qty)>0))throw new Error('Godown line needs Godown, Batch, Qty, Rate: '+l);
        return{g,b:b||'Primary Batch',q:Number(qty),r:Number(rate)||0};
      });
      const q=rows.length?rows.reduce((a,o)=>a+o.q,0):Number(v.oq),value=rows.reduce((a,o)=>a+o.q*o.r,0),r=rows.length?r2(value/q):Number(v.or);
      if(q){
        if(!v.unit)throw new Error('Choose a unit for the opening quantity');
        x+=tag('OPENINGBALANCE',q+' '+v.unit);
        if(r)x+=tag('OPENINGRATE',r+'/'+v.unit)+tag('OPENINGVALUE',-r2(rows.length?value:q*r));
        for(const o of rows)x+=list('BATCHALLOCATIONS',tag('GODOWNNAME',o.g)+tag('BATCHNAME',o.b)+tag('OPENINGBALANCE',o.q+' '+v.unit)+(o.r?tag('OPENINGRATE',o.r+'/'+v.unit)+tag('OPENINGVALUE',-r2(o.q*o.r)):''));
      }
    }
    if(type==='Stock Item'||type==='Stock Group'){
      const rated=v.gst!==''||/Exempt|Nil/.test(v.tax);
      if((v.hsn||v.hsndesc)&&v.hsnsrc!=='Specify Details Here')throw new Error('Set HSN/SAC Details to "Specify Details Here"');
      if(rated&&v.gstsrc!=='Specify Details Here')throw new Error('Set GST Rate Details to "Specify Details Here"');
      if(v.hsn||v.hsndesc)x+=list('HSNDETAILS',tag('APPLICABLEFROM',fy)+opt('HSNCODE',v.hsn)+opt('HSN',v.hsndesc)+tag('SRCOFHSNDETAILS',v.hsnsrc));
      if(rated){
        const g=Number(v.gst),rate=(h,n)=>list('RATEDETAILS',tag('GSTRATEDUTYHEAD',h)+tag('GSTRATE',n));
        x+=list('GSTDETAILS',tag('APPLICABLEFROM',fy)+tag('TAXABILITY',v.tax||'Taxable')+tag('SRCOFGSTDETAILS',v.gstsrc)+list('STATEWISEDETAILS',rate('CGST',g/2)+rate('SGST/UTGST',g/2)+rate('IGST',g)));
      }
    }
    if(type==='Budget'){
      if(!v.from||!v.to)throw new Error('Choose both dates');
      x+=tag('STARTINGFROM',v.from.replaceAll('-',''))+tag('ENDINGAT',v.to.replaceAll('-',''));
    }
    for(const line of v.more.split('\n').filter(l=>l.trim())){
      const m=line.match(/^\s*([A-Z][A-Z0-9.]*)\s*=\s*(.*)$/i);
      if(!m)throw new Error('Use XMLTAG=value: '+line);
      x+=tag(m[1].toUpperCase(),m[2].trim());
    }
    const t=kindOf(type).toUpperCase();
    await createMaster(`<${t} NAME="${esc(v.name)}" ACTION="${alter?'Alter':'Create'}">${x}</${t}>`);
    if(alter)return;
    if(type==='Ledger'){
      (cfg.ledgers=cfg.ledgers||[]).push([v.name,v.parent]);
      if(/^sundry (debtors|creditors)$/i.test(v.parent))cfg.parties=partyText([...parseParties(cfg.parties),{name:v.name,state:v.state,aliases:v.alias?[v.alias]:[],gstin:v.gstin.toUpperCase(),billwise:v.ISBILLWISEON}]);
      store('cfg',cfg);
    }
    if(type==='Stock Item'){
      cfg.items=[cfg.items,[v.name,v.unit||'Nos',v.gst,v.alias,v.hsn].join(' | ')].filter(Boolean).join('\n');store('cfg',cfg);
    }
  }
  const group=[...document.querySelectorAll('#drawer .dgrp')][1];
  const edit=el('details','dgrp');edit.append(el('summary','','Alter'));group.after(edit);
  group.querySelectorAll('[data-make]').forEach(b=>b.remove());
  for(const type in M){const b=el('button','',type);b.type='button';b.onclick=()=>{drawer(false);if(!busy){alter=false;open(type)}};group.append(b);
    const a=el('button','',type);a.type='button';a.onclick=()=>{drawer(false);if(!busy){alter=true;open(type)}};edit.append(a)}
  $('navcreate').onclick=()=>{drawer(true);group.open=true};
  const back=window.goBack;window.goBack=()=>{if(!view.hidden)view.hidden=true;else back()};
}

// Voice corrections, today's summary, low stock, post all pending, PIN lock
const mCmd=a=>{const t=a[0].trim().toLowerCase().replace(/[.!?]$/,'');
  if(/(pichh?la|last|previous|पिछला).*(hata|delete|remove|हटा)|^(delete|remove)( last)?( item)?$/.test(t))return 'del';
  if(/^(change )?(quantity|qty|क्वांटिटी)( badlo| change| badal do| बदलो)?$/.test(t)&&/change|badl|बदल/.test(t))return 'qty';
  if(/^(change )?(rate|रेट)( badlo| change| badal do| बदलो)?$/.test(t)&&/change|badl|बदल/.test(t))return 'rate';
  return ''};
{
  const view=el('div');view.id='xview';view.hidden=true;view.style.cssText='position:fixed;inset:0;z-index:5;background:var(--bg);overflow:auto;padding:16px';
  document.body.append(view);
  const open=title=>{view.hidden=false;const c=el('button','sec','Close');c.onclick=()=>view.hidden=true;view.replaceChildren(c,el('h2','',title))};
  const line=t=>view.append(el('p','',t));
  const mine=()=>rows().filter(r=>r.company===cfg.company);
  function summary(){
    open("Today's summary");line('Only vouchers made in this app.');
    const list=mine().filter(r=>r.d.date===today()&&r.status!=='cancelled'),sum={},sold={};
    for(const r of list){
      sum[r.d.type]=(sum[r.d.type]||0)+(Number(r.c.total)||0);
      if(r.d.type==='Sales')for(const i of r.c.items||[])sold[i.name]=(sold[i.name]||0)+(Number(i.qty)||0);
    }
    for(const t in sum)line(t+': ₹'+sum[t].toFixed(2));
    if(!list.length)line('No vouchers today.');
    const top=Object.entries(sold).sort((a,b)=>b[1]-a[1]).slice(0,10);
    if(top.length)view.append(el('h3','','Top selling items today'));
    for(const [n,q] of top)line(n+': '+r2(q));
  }
  function low(){
    open('Low stock');const n=el('input'),go=el('button','','Show'),out=el('div');n.value='5';n.inputMode='decimal';
    view.append(el('p','','Show items with stock up to:'),n,go,out);
    go.onclick=async()=>{
      out.textContent='Loading from Tally...';
      try{
        const l=(await query('StockItem','NAME,CLOSINGBALANCE')).map(e=>[e.getAttribute('NAME'),val(e,'CLOSINGBALANCE')]).filter(x=>x[0]&&(parseFloat(String(x[1]).replace(/,/g,''))||0)<=Number(n.value));
        out.replaceChildren(el('p','',l.length+' items'),...l.map(x=>el('p','',x[0]+': '+(x[1]||'0'))));
      }catch(e){out.textContent='Could not reach Tally.'}
    };
    go.onclick();
  }
  async function postAll(){
    if(busy)return;
    const sent=load('sent',[]),list=mine().filter(r=>r.status==='pending'&&!sent.includes(vkey(r)));
    open('Post all pending');if(!list.length)return line('Nothing to post.');
    if(!await ask(`Post ${list.length} pending vouchers to Tally? This includes saved drafts.`))return;
    busy=true;let done=0;
    try{for(const r of list){const x=await postRow(r);if(x.st!=='SUCCESS'){line('Stopped at '+r.d.type+' ₹'+r.c.total+'. Check History and Tally.');break}done++}}
    catch(e){line(e.message)}
    busy=false;line(done+' of '+list.length+' posted.');
  }
  const lock=el('div');lock.hidden=true;lock.style.cssText='position:fixed;inset:0;z-index:100;background:var(--bg);padding:48px 16px';
  const code=el('input'),unlock=el('button','','Unlock');code.type='password';code.inputMode='numeric';code.placeholder='PIN';
  lock.append(el('h2','','Enter PIN'),code,unlock);document.body.append(lock);
  const shut=()=>{if(load('pin','')){window.qMicStop?.();document.activeElement?.blur?.();code.value='';lock.hidden=false}};
  unlock.onclick=async()=>{const w=load('pinwait',0)-Date.now();if(w>0){code.value='';code.placeholder='Wait '+Math.ceil(w/1000)+' sec';return}if(await pinOk(code.value)){store('pinfail',0);lock.hidden=true}else{const n=load('pinfail',0)+1;store('pinfail',n);if(n>=5)store('pinwait',Date.now()+30000);code.value='';code.placeholder='Wrong PIN'}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)shut()});shut();
  function pin(){
    open('App PIN');const n=el('input'),save=el('button','','Save');n.type='password';n.inputMode='numeric';
    view.append(el('p','','New 4-6 digit PIN (leave empty to remove). Note it down: a forgotten PIN cannot be recovered.'),n,save);
    save.onclick=()=>{if(n.value&&!/^\d{4,6}$/.test(n.value))return line('Use 4 to 6 digits.');pinHash(n.value).then(h=>store('pin',n.value?h:''));line(n.value?'PIN saved.':'PIN removed.')};
  }
  const more=[...document.querySelectorAll('#drawer .dgrp')].find(d=>d.firstChild.textContent==='More');
  for(const [t,f] of [["Today's summary",summary],['Low stock',low],['Post all pending',postAll],['App PIN',pin]]){
    const b=el('button','',t);b.type='button';b.onclick=()=>{drawer(false);f()};more.append(b);
  }
  const back=window.goBack;window.goBack=()=>{if(!lock.hidden)return;if(!view.hidden)view.hidden=true;else back()};
}
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

// UPI QR, thermal print, low stock warning, spoken confirm, auto post
{
  const inv=invoice;
  invoice=(...a)=>{
    const html=inv(...a),c=a[0],d=a[1]||draft(),id=load('upi','');
    if(d.type!=='Sales'||!id)return html;
    const q=qrcode(0,'M');q.addData('upi://pay?pa='+encodeURIComponent(id)+'&pn='+encodeURIComponent(cfg.company||'')+'&am='+Number(c.total).toFixed(2)+'&cu=INR');q.make();
    return html+`<div style="text-align:center"><img alt="UPI QR" src="${q.createDataURL(4)}"><br>Scan to pay by UPI: ${esc(id)}</div>`;
  };
  const paper=el('style');document.head.append(paper);
  const size=()=>{const w=load('paper','');paper.textContent=w?`@media print{@page{size:${w}mm auto;margin:2mm}.inv,.inv table{width:100%!important;font-size:${w==='58'?9:11}px!important;padding:0!important}}`:''};size();
  const view=el('div');view.hidden=true;view.style.cssText='position:fixed;inset:0;z-index:5;background:var(--bg);overflow:auto;padding:16px';document.body.append(view);
  function settingsView(){
    view.hidden=false;
    const close=el('button','sec','Close'),save=el('button','','Save'),upi=el('input'),w=el('select'),say1=el('input'),auto=el('input'),ok=el('p');
    close.onclick=()=>view.hidden=true;upi.value=load('upi','');upi.placeholder='name@bank';
    for(const [v,t] of [['','Normal paper'],['58','Thermal 58 mm'],['80','Thermal 80 mm']])w.append(new Option(t,v));w.value=load('paper','');
    say1.type=auto.type='checkbox';say1.checked=!!load('speak','');auto.checked=!!load('auto','');
    const row=(t,x)=>{const l=el('label','',t);l.append(x);return l};
    view.replaceChildren(close,el('h2','','Billing extras'),row('UPI ID for bill QR',upi),row('Print size',w),row('Speak each item after entry (Android app)',say1),row('Auto post all pending vouchers, including drafts',auto),save,ok);
    save.onclick=()=>{store('upi',upi.value.trim());store('paper',w.value);store('speak',say1.checked?'1':'');store('auto',auto.checked?'1':'');size();ok.textContent='Saved.'};
  }
  const more=[...document.querySelectorAll('#drawer .dgrp')].find(d=>d.firstChild.textContent==='More');
  const b=el('button','','Billing extras');b.type='button';b.onclick=()=>{drawer(false);settingsView()};more.append(b);
  const back=window.goBack;window.goBack=()=>{if(!view.hidden)view.hidden=true;else back()};

  // lines on the bill being made now
  function lines(){
    if(!quick.hidden)return qType==='Sales'?qRowsNow().filter(q=>!q.exp).map(q=>[q.name.value.trim(),Number(q.qty.value),Number(q.rate.value)]):[];
    if(S.type!=='Sales')return [];
    const stock=parseItems(cfg.items);
    return S.items.filter(i=>i.item!=='').map(i=>[stock[i.item]?.name,Number(i.qty),Number(i.rate)]);
  }
  let stockQty=null,asked=0,spoken=new Set(),warned=new Set();
  setInterval(()=>{
    const l=lines().filter(x=>x[0]&&x[1]>0);
    if(!l.length){spoken.clear();warned.clear();return}
    if(Date.now()-asked>300000){asked=Date.now();query('StockItem','NAME,CLOSINGBALANCE').then(r=>{stockQty=new Map(r.map(e=>[e.getAttribute('NAME'),parseFloat(String(val(e,'CLOSINGBALANCE')).replace(/,/g,''))||0]))}).catch(()=>{})}
    const total={};for(const [n,q] of l)total[n]=(total[n]||0)+q;
    for(const n in total)if(stockQty?.has(n)&&total[n]>stockQty.get(n)&&!warned.has(n)){warned.add(n);say('⚠ Low stock: '+n+' has only '+stockQty.get(n))}
    for(const [n,q,r] of l){const k=n+'|'+q+'|'+r;if(r>0&&!spoken.has(k)){spoken.add(k);if(load('speak',''))window.Android?.speak?.(n+', quantity '+q+', rate '+r)}}
  },1200);

  const tried=new Set();
  setInterval(async()=>{
    if(!load('auto','')||busy||document.hidden||!quick.hidden||screenNow())return;
    const sent=load('sent',[]),r=rows().find(r=>r.company===cfg.company&&r.status==='pending'&&!r.error&&!tried.has(r.id)&&!sent.includes(vkey(r)));
    if(!r)return;
    busy=true;
    try{await query('Unit','NAME');tried.add(r.id);const x=await postRow(r);say(x.st==='SUCCESS'?'Pending voucher posted to Tally.':'Auto post failed. Check History.')}catch(e){}
    busy=false;
  },60000);
}

// Easy mode: big New Bill, favourites, repeat last bill, simple menu, Hindi, large text, guide, Tally dot
{
  const css=el('style');document.head.append(css);
  css.textContent=`#qhome{display:block;width:100%;min-height:72px;font-size:20px;font-weight:700;margin:0 0 12px}
.favs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 10px}.favs button{width:auto;margin:0;padding:8px 12px;font-size:14px}
#tdot{position:fixed;z-index:3;left:50%;transform:translateX(-50%);top:env(safe-area-inset-top,0px);font-size:11px;font-weight:700;padding:1px 8px;border-radius:0 0 8px 8px;background:#fff;pointer-events:none}
body.simple #drawer .dgrp:nth-of-type(2),body.simple #drawer .dgrp:nth-of-type(3),body.simple #drawer [data-go]:not([data-go=navhome],[data-go=Sales],[data-go=navmoney],[data-go=navtools],[data-go=navhist],[data-go=gear]){display:none}`;
  const mine=()=>rows().filter(r=>r.company===cfg.company&&r.d.type==='Sales'&&r.status!=='cancelled');

  const sale=()=>{openQuick();if(quick.hidden)return;qPick('Sales')};
  qHome.id='qhome';

  // favourites: the items sold most often from this app
  const favs=el('div');favs.className='favs';qHome.after(favs);
  function drawFavs(){
    const n={};for(const r of mine())for(const i of r.c.items||[])n[i.name]=(n[i.name]||0)+1;
    favs.replaceChildren(...Object.keys(n).sort((a,b)=>n[b]-n[a]).slice(0,8).map(name=>{
      const b=el('button','sec','+ '+name);b.type='button';b.onclick=()=>{if(busy)return;sale();if(!quick.hidden)qAddItem(name)};return b}));
  }

  // repeat the last bill of the chosen party, dated today, to check before posting
  const again=el('button','sec','↻ Repeat last bill');again.type='button';again.hidden=true;again.style.cssText='margin:6px 10px;width:auto';
  quick.prepend(again);
  let last=null;
  again.onclick=()=>{
    if(busy||!last)return;
    window.qMicStop?.();quick.hidden=true;
    editRow({...last,id:0,no:'',vchid:0,d:{...last.d,date:today(),ref:'',refDate:'',vno:''}});S.saved=false;
    say('Last bill copied. Check rates, then create the invoice.');
  };
  let party='';
  setInterval(()=>{
    const p=!quick.hidden&&qType==='Sales'?qParty.value.trim():'';
    if(p===party)return;party=p;last=null;
    if(p)last=mine().filter(r=>r.c.party.name===p).sort((a,b)=>b.d.date.localeCompare(a.d.date)||b.id-a.id)[0]||null;
    again.hidden=!last;
  },600);

  // Hindi labels for the menu and main buttons
  const HI={'Home':'होम','Transaction':'लेन-देन','Creation':'नया बनाएँ','Alter':'बदलें','More':'और','Sale':'बिक्री','Purchase':'खरीद','Debit Note':'डेबिट नोट','Credit Note':'क्रेडिट नोट','Sales Order':'बिक्री ऑर्डर','Purchase Order':'खरीद ऑर्डर','Receipt / Payment':'रसीद / भुगतान','Contra / Journal':'कॉन्ट्रा / जर्नल','Reports':'रिपोर्ट','History':'पुराने बिल','Settings':'सेटिंग','All ledgers (Tally)':'सभी खाते (Tally)','All items (Tally)':'सभी सामान (Tally)',"Today's summary":'आज का हिसाब','Low stock':'कम स्टॉक','Post all pending':'सभी बाकी भेजें','Easy settings':'आसान सेटिंग','Setup guide':'शुरू करने की मदद','↻ Repeat last bill':'↻ पिछला बिल दोहराएँ'};
  function language(){
    const hi=load('hindi','')==='1';
    for(const x of [again,...document.querySelectorAll('#drawer button,#drawer summary')]){
      const t=x.firstChild;if(!t||t.nodeType!==3)continue;
      x.dataset.en=x.dataset.en||t.textContent;t.textContent=hi&&HI[x.dataset.en]||x.dataset.en;
    }
  }
  const apply=()=>{
    document.body.classList.toggle('simple',load('simple','')==='1');
    const z=load('big','')==='1'?125:100;
    if(window.Android?.textSize)Android.textSize(z);else document.documentElement.style.fontSize=z+'%';
    language();
  };

  const view=el('div');view.hidden=true;view.style.cssText='position:fixed;inset:0;z-index:5;background:var(--bg);overflow:auto;padding:16px';document.body.append(view);
  const open=title=>{view.hidden=false;const c=el('button','sec','Close');c.onclick=()=>view.hidden=true;view.replaceChildren(c,el('h2','',title))};
  const act=(t,f)=>{const b=el('button','',t);b.type='button';b.onclick=f;view.append(b);return b};
  function easy(){
    open('Easy settings');
    for(const [key,label] of [['simple','Simple mode (daily work only)'],['hindi','Hindi menu'],['big','Large text']]){
      const on=load(key,'')==='1';act(label+': '+(on?'ON':'OFF'),()=>{store(key,on?'':'1');apply();easy()});
    }
  }
  function guide(){
    store('guided','1');open('Setup guide');
    view.append(el('p','','1. Keep Tally open on the computer, on the same Wi-Fi.'),el('p','','2. In Settings, enter the Tally address and choose your company.'));
    act('Open Settings',()=>{view.hidden=true;$('gear').click()});
    view.append(el('p','','3. Load parties and items from Tally.'));
    act('Load from Tally',()=>{view.hidden=true;sync()});
    view.append(el('p','','4. Make your first bill. Allow the microphone when asked.'));
    act('New Bill',()=>{view.hidden=true;sale();setTimeout(()=>quick.querySelector('[aria-label="Speak party"]')?.click(),400)});
  }
  // after a bill made from Quick Bill: a fresh Quick Bill with the party mic on
  const done=el('div');done.id='qdone';done.hidden=true;done.style.cssText='flex:none;margin:0 8px 8px;padding:8px 10px;background:#fff;border:1px solid var(--pri);border-radius:10px;font-weight:700';
  qTypes.after(done);
  window.qNext=(msg,bill)=>{
    if(!window.qFrom)return;openQuick();if(quick.hidden)return;qClear.onclick();
    done.replaceChildren(el('div','',msg));done.hidden=false;
    if(bill){const b=el('button','','🖨 Pichhla bill dekhein / Print');b.type='button';b.style.marginTop='6px';
      b.onclick=()=>{if(busy)return;window.qMicStop?.();quick.hidden=true;reset();Object.assign(S,{type:bill.d.type,view:bill,number:bill.no,vchid:bill.vchid,dbid:bill.dbid});show(5);$('final').innerHTML=invoice(bill.c,bill.d,bill.no);$('renum').hidden=!!bill.no||!bill.vchid;translate()};
      done.append(b)}
    setTimeout(()=>{if(quick.hidden)return;window.qMicStop?.();quick.querySelector('[aria-label="Speak party"]')?.click()},600);
  };
  {const build=qBuild;qBuild=async()=>{done.hidden=true;await build();if(quick.hidden)window.qFrom=true}}

  const more=[...document.querySelectorAll('#drawer .dgrp')].find(d=>d.querySelector('#ledopen'));
  for(const [t,f] of [['Easy settings',easy],['Setup guide',guide]]){
    const b=el('button','',t);b.type='button';b.onclick=()=>{drawer(false);f()};more.append(b);
  }
  const back=window.goBack;window.goBack=()=>{if(!view.hidden)view.hidden=true;else back()};

  const dot=el('div');dot.id='tdot';dot.setAttribute('role','status');document.body.append(dot);
  const ping=async()=>{
    if(document.hidden||busy)return;
    let ok=false;try{await query('Unit','NAME');ok=true}catch(e){}
    dot.textContent=ok?'● Tally connected':'● Tally not connected';dot.style.color=ok?'#15803d':'#c62828';
  };
  setInterval(ping,30000);ping();
  apply();drawFavs();setInterval(()=>{if(!$('s1').hidden)drawFavs()},15000);
  if(!load('guided','')&&!cfg.company)guide();
}

// v129: restore preview without duplicates, final total, cash sale, one-line types, Tally test
{
const key=d=>{const v=JSON.parse(d);return v.d.uid||''},same=d=>{const v=JSON.parse(d);return [v.company,v.d.type,v.c.party.name,v.d.ref,v.d.date,v.c.total].join('|')};
window.onRestore=async text=>{try{
  const b=JSON.parse(text),now=JSON.parse(Android.dbAll()),ids=new Set(now.map(r=>key(r.data)).filter(Boolean)),keys=new Set(now.map(r=>same(r.data)));
  const good=b.rows.filter(r=>{const v=JSON.parse(r.data);return v.d&&v.c&&v.c.party&&['pending','posted','unknown','cancelled'].includes(r.status)});
  const add=good.filter(r=>key(r.data)?!ids.has(key(r.data)):!keys.has(same(r.data)));
  if(!await ask(`Backup: ${add.length} new voucher(s), ${good.length-add.length} already here (skipped). Restore?`))return;
  for(const r of add.reverse())Android.dbSave('0',r.status,r.data);
  if(!cfg.company&&b.cfg){Object.assign(cfg,b.cfg);store('cfg',cfg);SHOWN.forEach(f=>$('s_'+f[0]).value=cfg[f[0]]??'');reset()}
  history_();say(add.length+' voucher(s) restored');
}catch(e){say('This is not a valid backup file')}};

qTypes.style.cssText+=';flex-wrap:nowrap;overflow-x:auto;flex:none';for(const b of qTypes.children)b.style.cssText+=';flex:none;min-height:40px';

const fin=el('div'),cash=el('button','','Cash Sale');fin.style.cssText='font-weight:700;font-size:18px;text-align:right;padding:8px 10px';cash.type='button';cash.style.cssText='width:auto;align-self:flex-start;flex:none';
qGrid.after(fin);qTypes.after(cash);
const show=()=>{
  const goods=!isMoney(qType)&&!qGrid.hidden;fin.hidden=!goods;cash.hidden=qType!=='Sales';
  if(!goods)return;
  try{const p=qParse(),c=compute({type:qType,party:String(p.party),date:today(),items:p.items,expenses:[...p.exp,...qExtra(qType).exp]},cfg);
    fin.textContent=c.items.length?'Total with GST: ₹'+c.total.toFixed(2)+(c.noGst.length?' (some items have no GST rate)':''):''}catch(e){fin.textContent=''}
};
cash.onclick=()=>{
  if(!cfg.cash)return qMsg.textContent='Set the Cash ledger in Settings first';
  if(!parseParties(cfg.parties).some(p=>p.name===cfg.cash)){cfg.parties=[cfg.parties,[cfg.cash,cfg.state,'','','No'].join(' | ')].filter(Boolean).join('\n');store('cfg',cfg)}
  qSetParty({name:cfg.cash});show();
};
setInterval(()=>{if(!quick.hidden)show()},600);

const test=el('button','sec','Test Tally connection'),out=el('p');test.type='button';$('fields').after(test,out);
test.onclick=async()=>{
  cfg.tally=$('s_tally').value.trim();cfg.company=$('s_company').value.trim();out.textContent='Checking...';
  try{await query('Unit','NAME');out.textContent='✅ Tally connected'}
  catch(e){out.textContent='❌ '+e.message.slice(0,150)+' | Check: same Wi-Fi, PC IP and port 9000, Tally open with this company, firewall.'}
};
}

// v130: dashboard, salesman mode, bill message
{
const more=[...document.querySelectorAll('#drawer .dgrp')].find(d=>['More','और'].includes(d.firstChild.textContent));
const box=el('div');box.id='dash';box.hidden=true;box.style.cssText='position:fixed;inset:0;z-index:90;background:var(--bg);overflow:auto;padding:40px 16px';document.body.append(box);
const add=(t,f)=>{const b=el('button','',t);b.type='button';b.onclick=()=>{drawer(false);f()};more.append(b)};
const close=()=>{const b=el('button','','Close');b.type='button';b.onclick=()=>box.hidden=true;box.append(b)};
add('Dashboard',()=>{
  const all=rows().filter(r=>r.company===cfg.company&&r.status!=='cancelled'),t=today();
  const sum=(type,from)=>all.filter(r=>r.d.type===type&&r.d.date.startsWith(from)).reduce((s,r)=>s+r.c.total,0).toFixed(2);
  box.innerHTML='<h2>Dashboard</h2><p>Sirf is phone se bane voucher (pending bhi shamil)</p>';
  for(const [h,f] of [['Aaj',t],['Is mahine',t.slice(0,7)]])box.insertAdjacentHTML('beforeend',`<div class="card"><b>${h}</b><br>`+['Sales','Purchase','Receipt','Payment'].map(x=>`${x}: ₹${sum(x,f)}`).join('<br>')+'</div>');
  box.insertAdjacentHTML('beforeend',`<p>Pending: ${all.filter(r=>r.status==='pending').length} · Check Day Book: ${all.filter(r=>r.status==='unknown').length}</p>`);
  close();box.hidden=false;
});
add('Salesman mode',()=>{
  box.innerHTML='<h2>Salesman mode</h2>';const on=load('salesman',''),n=el('input'),ok=el('button','',on?'Turn off':'Turn on'),msg=el('p','','Settings, Delete aur Cancel band ho jaate hain. Owner PIN daalein.');
  n.type='password';n.inputMode='numeric';ok.type='button';
  ok.onclick=async()=>{if(!load('pin',''))return msg.textContent='Pehle App PIN set karein';if(!await pinOk(n.value))return msg.textContent='Wrong PIN';store('salesman',on?'':'1');box.hidden=true;say('Salesman mode '+(on?'off':'on'))};
  box.append(msg,n,ok);close();box.hidden=false;
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!load('salesman',''))return;
  if(b.id==='gear'||/^(⚙\s*)?(Settings|Delete|Cancel in Tally|App PIN|Easy settings|Billing extras|Setup guide|सेटिंग|आसान सेटिंग|शुरू करने की मदद)$/.test(b.textContent.trim())){e.stopImmediatePropagation();e.preventDefault();drawer(false);say('Owner only: Salesman mode is on')}
},true);
const wa=el('button','sec','Send bill message');wa.type='button';$('share').after(wa);
wa.onclick=()=>{const {d,c}=S.view||{};if(!c)return say('Open a posted bill first');
  waSend(c.party.name,`${cfg.company}\n${d.type} ${S.number||''} dt ${d.date.split('-').reverse().join('-')}\n${c.party.name}\n`+(c.items||[]).map(i=>`${i.name}: ${i.qty} x ${i.rate}`).join('\n')+`\nTotal: ₹${c.total.toFixed(2)}`)};
}

// v131: udhaar reminder
{
const more=[...document.querySelectorAll('#drawer .dgrp')].find(d=>['More','और'].includes(d.firstChild.textContent));
const add=(t,f)=>{const b=el('button','',t);b.type='button';b.onclick=()=>{drawer(false);f()};more.append(b)};
const box=el('div');box.id='udh';box.hidden=true;box.style.cssText='position:fixed;inset:0;z-index:90;background:var(--bg);overflow:auto;padding:40px 16px';document.body.append(box);
add('Udhaar reminder',()=>{
  const due={};for(const r of rows())if(r.company===cfg.company&&r.status==='posted'&&r.c.party.name!==cfg.cash){const s={Sales:1,Receipt:-1,'Credit Note':-1}[r.d.type];if(s)due[r.c.party.name]=(due[r.c.party.name]||0)+s*r.c.total}
  box.innerHTML='<h2>Udhaar</h2><p>⚠ Sirf is phone ke posted bill se. Ye Tally ka balance nahi hai; bhejne se pehle Tally se mila lein.</p>';
  for(const [n,a] of Object.entries(due).filter(x=>x[1]>0.5).sort((x,y)=>y[1]-x[1])){const b=el('button','',`${n}: ₹${a.toFixed(2)}`);b.type='button';b.onclick=()=>waSend(n,`Namaste ${n}, ${cfg.company} ka ₹${a.toFixed(2)} baaki hai. Kripya bhugtan karein. Dhanyavaad.`);box.append(b)}
  const x=el('button','','Close');x.type='button';x.onclick=()=>box.hidden=true;box.append(x);box.hidden=false;
});
}

// v132: hashed PIN, backup password, WhatsApp on party number
const b64=a=>{let s='';for(const x of new Uint8Array(a))s+=String.fromCharCode(x);return btoa(s)},ub=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),enc=s=>new TextEncoder().encode(s);
async function pinHash(v){return crypto.subtle?'h:'+b64(await crypto.subtle.digest('SHA-256',enc('mobiprimo|'+v))):v}
async function pinOk(v){const s=load('pin','');return s.startsWith('h:')?await pinHash(v)===s:v===s}
async function bkKey(pw,salt){const k=await crypto.subtle.importKey('raw',enc(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:100000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(text){const pw=load('bkpw','');if(!pw||!crypto.subtle)return text;const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  return JSON.stringify({mpEnc:1,salt:b64(salt),iv:b64(iv),data:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},await bkKey(pw,salt),enc(text)))})}
async function unseal(o,pw){return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ub(o.iv)},await bkKey(pw,ub(o.salt)),ub(o.data)))}
function askText(title,type,done){const d=el('div'),i=el('input'),ok=el('button','','OK'),no=el('button','','Cancel');d.id='askt';d.style.cssText='position:fixed;inset:0;z-index:95;background:var(--bg);padding:48px 16px';i.type=type;ok.type=no.type='button';
  ok.onclick=()=>{d.remove();done(i.value)};no.onclick=()=>d.remove();d.append(el('h2','',title),i,ok,no);document.body.append(d)}
function waSend(party,text){const all=load('wanum',{});const go=n=>location.href='https://wa.me/'+n+'?text='+encodeURIComponent(text);
  askText('WhatsApp number: '+party,'tel',v=>{let n=v.replace(/\D/g,'');if(n.length===10)n='91'+n;if(n.length<11)return say('Enter a valid mobile number');store('wanum',{...all,[party]:n});go(n)});$('askt').querySelector('input').value=all[party]||''}
{
const open=window.onRestore;
window.onRestore=text=>{let o;try{o=JSON.parse(text)}catch(e){}
  if(!o?.mpEnc)return open(text);
  askText('Backup password','password',async pw=>{try{open(await unseal(o,pw))}catch(e){say('Wrong password or damaged file')}})};
const set=el('button','sec','Set backup password');set.type='button';$('backup').before(set);
set.onclick=()=>askText('New backup password (empty = no password). If forgotten, the backup cannot be opened.','password',v=>{if(v&&v.length<6)return say('Use at least 6 characters');store('bkpw',v);say(v?'Backup password set':'Backup password removed')});
}

// v133: Pending Work heading in the menu
{
const last=[...document.querySelectorAll('#drawer .dgrp')].pop(),g=last.cloneNode(false),head=last.firstChild.cloneNode(false),list=el('ol');
g.id='pending';head.textContent='Pending Work';list.style.cssText='margin:4px 0;padding:0 14px 16px 34px;font-size:14px;line-height:1.5';
for(const t of ['Pending bills se receipt aur due date reminder','Batch/expiry aur multi-godown','Cess, TCS/TDS, cost centre, alternate unit','Posted voucher ko app se edit karna','Party-wise rate aur discount scheme','Invoice PDF party ke number par','Party balance, stock aur last rate ek jagah','Dashboard mein cash/bank aur low stock','UPI QR ka sudhaar','Salesman ka alag login','Poora "Tally jodo" wizard','Release signing','Code ki safai','E-invoice aur e-way bill','Test: dobara Post par Day Book mein ek hi entry','Test: Cash Sale Tally mein sahi post ho','Test: phone par WhatsApp aur auto backup'])list.append(el('li','',t));
g.append(head,list);last.after(g);
}

// v134: Business tools (from this phone's vouchers)
const bizRows=()=>rows().filter(r=>r.company===cfg.company&&r.status!=='cancelled');
const bizDue=n=>bizRows().filter(r=>r.c.party.name===n).reduce((s,r)=>s+({Sales:1,Receipt:-1,'Credit Note':-1}[r.d.type]||0)*r.c.total,0);
function bizWarn(c,type){
  if(type!=='Sales'||!c?.items)return'';
  const buy={};for(const r of bizRows().filter(r=>r.d.type==='Purchase').sort((a,b)=>a.d.date.localeCompare(b.d.date)||a.id-b.id))for(const i of r.c.items||[])buy[i.name]=i.rate*(1-(i.disc||0)/100);
  let w=c.items.filter(i=>buy[i.name]>i.rate*(1-(i.disc||0)/100)).map(i=>`⚠ ${i.name}: kharid rate ₹${buy[i.name].toFixed(2)} se kam par bik raha hai\n`).join('');
  const n=c.party?.name,lim=load('limits',{})[n];if(lim&&n!==cfg.cash&&bizDue(n)+c.total>lim)w+=`⚠ ${n}: udhaar limit ₹${lim} paar ho jayegi\n`;
  return w;
}
{
const box=el('div');box.id='biz';box.hidden=true;box.style.cssText='position:fixed;inset:0;z-index:90;background:var(--bg);overflow:auto;padding:40px 16px;white-space:pre-line';document.body.append(box);
const btn=(t,f)=>{const b=el('button','',t);b.type='button';b.onclick=f;return b};
const show=(title,...kids)=>{box.innerHTML='';box.append(el('h2','',title),...kids,btn('Close',()=>box.hidden=true));box.hidden=false};
const input=(ph,type)=>{const i=el('input');i.placeholder=ph;i.type=type;return i};
const partySel=()=>{const s=el('select');for(const p of parseParties(cfg.parties))s.add(new Option(p.name,p.name));return s};
const cash=()=>{const out=el('p'),app=input('Hisaab se cash hona chahiye ₹','number'),ins=[500,200,100,50,20,10,5,2,1].map(v=>{const i=input('₹'+v+' ke kitne','number');i.v=v;return i});
  const calc=()=>{const t=ins.reduce((s,i)=>s+i.v*(+i.value||0),0),d=t-(+app.value||0);out.textContent=`Gina hua: ₹${t}`+(app.value?`\n${d===0?'Cash barabar':d<0?'Kam: ₹'+(-d):'Zyada: ₹'+d}`:'')};
  for(const i of [app,...ins])i.oninput=calc;show('Cash milaan',app,...ins,out)};
const limit=()=>{const s=partySel(),v=input('Udhaar limit ₹ (0 = koi limit nahi)','number'),m=el('p');s.onchange=()=>v.value=load('limits',{})[s.value]||'';s.onchange();
  show('Udhaar limit',s,v,btn('Save',()=>{store('limits',{...load('limits',{}),[s.value]:+v.value||0});m.textContent='Saved'}),m)};
const away=()=>{const last={};for(const r of bizRows())if(r.d.type==='Sales'&&r.c.party.name!==cfg.cash&&!(last[r.c.party.name]>r.d.date))last[r.c.party.name]=r.d.date;
  const lim=new Date(Date.now()-30*864e5).toISOString().slice(0,10),list=Object.entries(last).filter(x=>x[1]<lim);
  show('30 din se nahi aaye',...(list.length?list.map(([n,d])=>btn(`${n} (aakhri: ${d.split('-').reverse().join('-')})`,()=>waSend(n,`Namaste ${n}, bahut din se aapse mulaqat nahi hui. ${cfg.company} par zaroor padhaarein.`))):[el('p','','Koi nahi')]))};
const top=()=>{const q={};for(const r of bizRows())if(r.d.type==='Sales'&&r.d.date.startsWith(today().slice(0,7)))for(const i of r.c.items||[])q[i.name]=(q[i.name]||0)+Number(i.qty);
  const l=Object.entries(q).sort((a,b)=>b[1]-a[1]),f=a=>a.map(([n,v])=>`${n}: ${v}`).join('\n')||'Koi bikri nahi';
  show('Is mahine ke items',el('p','','Sabse zyada bike:\n'+f(l.slice(0,10))),el('p','','Sabse kam bike (jo bike unme se):\n'+f(l.slice(-10).reverse())))};
const offer=()=>{const s=partySel(),t=el('textarea');t.placeholder='Naye rate ya offer ka message';show('Offer bhejein',s,t,btn('WhatsApp par bhejein',()=>t.value.trim()&&waSend(s.value,t.value.trim())))};
const p=document.getElementById('pending'),g=p.cloneNode(false),h=p.firstChild.cloneNode(false);g.id='biztools';h.textContent='Business tools';g.append(h);
for(const [t,f] of [['Cash milaan',cash],['Udhaar limit',limit],['Purane grahak',away],['Item report',top],['Offer bhejein',offer]])g.append(btn(t,()=>{drawer(false);f()}));
p.before(g);
for(const t of ['Quotation/Estimate se sale bill','Delivery Challan','Kharche ke saath bill ki photo','Barcode se stock ginti'])p.querySelector('ol').append(el('li','',t));
const w=el('div');w.style.cssText='color:var(--bad);white-space:pre-line;padding:0 10px;font-weight:700';qGrid.after(w);
setInterval(()=>{if(quick.hidden||qType!=='Sales'){w.textContent='';return}try{const q=qParse(),c=compute({type:'Sales',party:String(q.party),date:today(),items:q.items,expenses:[]},cfg);w.textContent=bizWarn(c,'Sales')}catch(e){}},800);
}

// v135: quotation, challan, bill photo, stock count (kept on this phone)
{
const box=document.getElementById('biz'),g=document.getElementById('biztools');
const btn=(t,f)=>{const b=el('button','',t);b.type='button';b.onclick=f;return b};
const show=(title,...k)=>{box.innerHTML='';box.append(el('h2','',title),...k,btn('Close',()=>box.hidden=true));box.hidden=false};
const input=(ph,type)=>{const i=el('input');i.placeholder=ph;i.type=type;return i};
const sel=names=>{const s=el('select');for(const [v,t] of names)s.add(new Option(t,v));return s};
const items=()=>parseItems(cfg.items).map(i=>[i.name,i.name]);
const keep=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){say('Phone storage full');return false}};
const doc=kind=>{
  const key='doc_'+kind,p=sel(parseParties(cfg.parties).map(x=>[x.name,x.name])),it=sel(items()),q=input('Qty','number'),r=input('Rate','number'),lines=[],now=el('p'),old=el('div');
  const text=d=>`${cfg.company}\n${kind} ${d.date.split('-').reverse().join('-')}\n${d.party}\n`+d.lines.map(l=>`${l.name}: ${l.qty} x ${l.rate}`).join('\n')+`\nTotal (GST alag): ₹${d.lines.reduce((s,l)=>s+l.qty*l.rate,0).toFixed(2)}`;
  const bill=d=>{box.hidden=true;openQuick();qPick('Sales');qSetParty({name:d.party});for(const l of d.lines){qAddItem(l.name);const row=qRowsNow().filter(x=>x.name.value===l.name).pop();if(row){row.qty.value=l.qty;row.rate.value=l.rate;row.rate.dispatchEvent(new Event('input',{bubbles:true}))}}};
  const list=()=>{old.innerHTML='';for(const d of load(key,[])){const c=el('div');c.className='card';c.append(el('p','',text(d)),btn('WhatsApp',()=>waSend(d.party,text(d))),btn('Sale bill banayein',()=>bill(d)),btn('Delete',()=>{keep(key,load(key,[]).filter(x=>x.id!==d.id));list()}));old.append(c)}};
  show(kind,p,it,q,r,btn('Item jodein',()=>{if(!(+q.value>0&&+r.value>0))return;lines.push({name:it.value,qty:+q.value,rate:+r.value});q.value=r.value='';now.textContent=lines.map(l=>`${l.name}: ${l.qty} x ${l.rate}`).join('\n')}),now,
    btn('Save',()=>{if(!lines.length||!p.value)return;if(keep(key,[{id:Date.now(),date:today(),party:p.value,lines:[...lines]},...load(key,[])])){lines.length=0;now.textContent='';list()}}),old);list()};
const photos=()=>{
  const v=sel(rows().filter(r=>r.company===cfg.company&&r.d.type==='Payment').map(r=>[r.id,`${r.d.date.split('-').reverse().join('-')} ${r.c.party.name} ₹${r.c.total}`])),all=el('div');
  const list=()=>{all.innerHTML='';for(const p of load('photos',[])){const i=el('img');i.src=p.src;i.style.cssText='max-width:100%';all.append(el('p','',p.label),i,btn('Delete photo',()=>{keep('photos',load('photos',[]).filter(x=>x.id!==p.id));list()}))}};
  const snap=()=>{if(!v.value)return say('Pehle Payment voucher banayein');const label=v.selectedOptions[0].text,was=window.onPhoto;
    window.onPhoto=data=>{window.onPhoto=was;if(!data)return;const img=new Image();img.onload=()=>{const k=Math.min(1,900/Math.max(img.width,img.height)),c=el('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);keep('photos',[{id:Date.now(),label,src:c.toDataURL('image/jpeg',.6)},...load('photos',[])].slice(0,30));list()};img.src='data:image/jpeg;base64,'+data};
    Android.takePhoto()};
  show('Kharche ki photo (sirf is phone par, aakhri 30)',v,btn('Photo lein',snap),all);list()};
const count=()=>{
  const it=sel(items()),code=input('Barcode','text'),out=el('div'),n=load('count',{});
  const draw=(stock)=>{out.textContent='';for(const [name,q] of Object.entries(n))out.append(el('p','',`${name}: gina ${q}`+(stock?` | Tally ${stock[name]??'?'}`:'')))};
  const add=()=>{const map=load('barcodes',{}),c=code.value.trim();if(c&&map[c])it.value=map[c];else if(c)keep('barcodes',{...map,[c]:it.value});n[it.value]=(n[it.value]||0)+1;keep('count',n);code.value='';draw()};
  const scan=()=>{const was=window.onScan;window.onScan=c=>{window.onScan=was;code.value=c;const m=load('barcodes',{})[c];if(m){it.value=m;add()}else say('Naya barcode: item chunkar +1 dabayein')};Android.scan()};
  show('Stock ginti',btn('Scan',scan),code,it,btn('+1',add),btn('Tally stock se milayein',async()=>{try{const s={};for(const e of await query('StockItem','NAME,CLOSINGBALANCE'))s[e.getAttribute('NAME')]=val(e,'CLOSINGBALANCE');draw(s)}catch(e){out.textContent=e.message}}),btn('Ginti saaf karein',()=>{for(const k in n)delete n[k];keep('count',n);draw()}),out);draw()};
for(const [t,f] of [['Quotation',()=>doc('Quotation')],['Delivery Challan',()=>doc('Delivery Challan')],['Kharche ki photo',photos],['Stock ginti',count]])g.append(btn(t,()=>{drawer(false);f()}));
for(const li of [...document.querySelectorAll('#pending li')])if(/Quotation|Delivery Challan|bill ki photo|stock ginti/.test(li.textContent))li.remove();
}

// v136: updated Pending Work list
{
const ol=document.querySelector('#pending ol');ol.innerHTML='';
for(const t of ['Pending bills se receipt aur due date reminder','Batch/expiry aur multi-godown','Cess, TCS/TDS, cost centre, alternate unit','Posted voucher ko app se edit karna','Party-wise rate aur discount scheme','Invoice PDF party ke number par','Party balance, stock aur last rate ek jagah','Dashboard mein cash/bank aur low stock','UPI QR ka sudhaar','Salesman ka alag login','Poora "Tally jodo" wizard','Kam rate aur udhaar limit warning ke liye Tally se rate/balance','Quotation aur Challan Tally mein post karna','Quotation aur Challan ke total mein GST','Kharche ki photo backup mein shamil karna','Release signing','Code ki safai','E-invoice aur e-way bill','Test: APK phone par install karke','Test: dobara Post par Day Book mein ek hi entry','Test: Cash Sale Tally mein sahi post ho','Test: WhatsApp aur auto backup','Test: camera, barcode scanner aur Tally stock milaan'])ol.append(el('li','',t));
}
