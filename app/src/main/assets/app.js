const $=id=>document.getElementById(id);
const FIELDS=[['address','Company address',''],['gstin','Company GSTIN',''],['gstReg','GST registration name in Tally (e.g. Uttar Pradesh Registration)',''],['tally','Tally URL','http://192.168.1.10:9000'],['company','Company name (exact)',''],['state','Company state','Uttar Pradesh'],
['gemini','Gemini API key (ya neeche Ollama)',''],['model','Gemini model','gemini-3.5-flash-lite'],['ollama','Ollama URL (key khali ho to)','http://192.168.1.10:11434'],['omodel','Ollama model','qwen2.5:7b'],
['lang','Voice language','hi-IN'],['parties','Parties: Name | State | alias | GSTIN',''],['items','Stock: Name | Unit | GST% | alias | HSN',''],
['sales','Sales ledger','Sales Account'],['purchase','Purchase ledger','Purchase Account'],['salesRet','Sales Return ledger','Sales Return'],['purRet','Purchase Return ledger','Purchase Return'],
['outCGST','Output CGST','Output CGST'],['outSGST','Output SGST','Output SGST'],['outIGST','Output IGST','Output IGST'],['inCGST','Input CGST','Input CGST'],['inSGST','Input SGST','Input SGST'],['inIGST','Input IGST','Input IGST'],
['godown','Godown','Main Location'],['roundoff','Round off total? (yes / blank)',''],['roundLedger','Round off ledger','Round Off'],['freightLedger','Freight ledger','Freight'],['cash','Cash ledger','Cash'],['bank','Bank ledger','Bank Account'],['billwise','Party bill-wise on hai? (yes / khali)','yes']];
const load=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(e){return f}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
let cfg=Object.fromEntries(FIELDS.map(f=>[f[0],f[2]]));Object.assign(cfg,load('cfg',{}));
let transcript='',busy=false,seq=0;const waiting={};
const http=(url,headers,body)=>new Promise(res=>{waiting[++seq]=res;Android.post(seq,url,JSON.stringify(headers),body)});
window.onHttp=(id,status,text,sent)=>{waiting[id]({status,text,sent});delete waiting[id]};
window.onSpeech=t=>{$('cmd').value=t};
window.onSpeechError=()=>say('Phone mein Google speech service nahi mili. Type karein.');
const say=m=>{$('msg').textContent=tr(m);if(m)window.scrollTo?.(0,0)};
function log(e){const l=load('log',[]);l.unshift({time:new Date().toISOString(),...e});store('log',l.slice(0,100))}
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};

let S,step=1;
const fresh=()=>({type:'',items:[],party:'',number:'',vchid:0,unknown:false});
function opts(sel,list){sel.innerHTML='';[['','-- chunein --'],...list.map((m,i)=>[String(i),m.name])].forEach(([v,n])=>sel.add(new Option(n,v)))}
const draft=()=>({type:S.type,party:$('party').value,date:$('date').value,ref:S.type==='Sales'?'':$('ref').value.trim(),refDate:S.type==='Sales'?'':$('refDate').value,narration:transcript||'Tally Voice app',items:S.items,vno:$('vno').value.trim(),freight:$('freight').value,freightGst:$('fgst').value});
const calc=()=>compute(draft(),cfg);
function show(n){
  step=n;say('');$('money').hidden=$('jv').hidden=$('tools').hidden=true;$('set').hidden=true;$('hist').hidden=true;tab('navhome');$('steps').hidden=false;
  for(let i=1;i<=5;i++)$('s'+i).hidden=i!==n;
  [...$('steps').children].forEach((e,i)=>e.className=i<n?'on':'');
  $('title').textContent=S.type?S.type:'Tally Voice';document.body.dataset.type=S.type;translate();
}
function reset(){
  S=fresh();transcript='';['cmd','vno','ref','refDate','qty','rate','gst','disc','freight','fgst'].forEach(i=>$(i).value='');
  opts($('party'),parseParties(cfg.parties));opts($('item'),parseItems(cfg.items));$('date').value=today();list();show(1);
}
function choose(t){S.type=t;$('bill').hidden=t==='Sales';show(2)}
function list(){
  const stock=parseItems(cfg.items);$('list').innerHTML=S.items.length?'':'<p>Abhi koi item nahi.</p>';
  S.items.forEach((it,k)=>{
    const m=stock[num(it.item)],ok=m&&num(it.qty)>0&&num(it.rate)>0&&num(it.gst)>=0,d=document.createElement('div');d.className='row';
    d.innerHTML=`<span>${esc(m?m.name:it.heard||'?')}<br><small>${ok?`${esc(it.qty)} × ${esc(it.rate)} + GST ${esc(it.gst)}%`:'⚠ Adhoora: Edit dabayein'}</small></span><button class="sec">Edit</button><button class="sec">✕</button>`;
    const [e,x]=d.querySelectorAll('button');
    x.onclick=()=>{S.items.splice(k,1);list()};
    e.onclick=()=>{S.items.splice(k,1);for(const f of ['item','qty','rate','gst','disc'])$(f).value=it[f]??'';list()};
    $('list').append(d);
  });
  translate();const c=S.type?compute({...draft(),type:S.type},cfg):null;$('total').textContent=c&&S.items.length?T('Total')+': ₹'+c.total.toFixed(2):'';
}
function add(){
  const it={item:$('item').value,qty:$('qty').value,rate:$('rate').value,gst:$('gst').value,disc:$('disc').value};
  if(it.item===''||!(num(it.qty)>0)||!(num(it.rate)>0)||!(num(it.gst)>=0&&num(it.gst)<=100))return say('Item, qty, rate aur GST % sahi bharein');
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
${T('No.')}: <b>${esc(no||T('Tally se milega'))}</b> &nbsp; ${T('Date')}: ${esc(d.date.split('-').reverse().join('-'))}${d.ref?'<br>'+T('Ref')+': '+esc(d.ref):''}<br>${T('Party')}: <b>${esc(c.party.name)}</b>, ${esc(c.party.state)}<br>GSTIN: ${esc(c.party.gstin||'-')}
<table><tr><th>${T('Item')} / HSN</th><th>${T('Qty')}</th><th>${T('Rate')}</th><th>GST</th><th>${T('Amount')}</th></tr>${c.items.map(i=>`<tr><td>${esc(i.name)}<br><small>${esc(stock.find(s=>s.name===i.name)?.hsn||'')}</small></td><td>${i.qty} ${esc(i.unit)}</td><td>${m(i.rate)}${i.disc?'<br><small>-'+i.disc+'%</small>':''}</td><td>${i.gst}%</td><td>${m(i.amount)}</td></tr>`).join('')}
<tr><td colspan="4">${T('Subtotal')}</td><td>${m(c.subtotal)}</td></tr>${c.freight?`<tr><td colspan="4">Freight</td><td>${m(c.freight)}</td></tr>`:''}${Object.entries(c.taxes).map(([k,v])=>`<tr><td colspan="4">${esc(k)}</td><td>${m(v)}</td></tr>`).join('')}${c.round?`<tr><td colspan="4">Round Off</td><td>${m(c.round)}</td></tr>`:''}<tr><th colspan="4">${T('TOTAL')} ₹</th><th>${m(c.total)}</th></tr></table>
Rupees ${words(Math.floor(Math.round(c.total*100)/100))}${paise?' and '+words(paise)+' Paise':''} Only<br><br><div style="text-align:right">For ${esc(cfg.company)}<br><br>${T('Authorised Signatory')}</div></div>`;
}
function generate(){
  if($('item').value!=='')return say('Form wala item pehle "Item add karein" se jodein');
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
  say(S.number?'':'Voucher post ho gaya, par number nahi mila. Tally mein dekhein.');
}
async function send(){
  if(busy)return;const d=draft(),c=calc();if(c.errors.length)return say(c.errors.join('\n'));
  busy=true;$('post').disabled=true;
  const key=[cfg.company,d.type,c.party.name,d.ref,d.date,c.total].join('|');
  const warn=S.unknown?'⚠ Pehle Day Book check karein!\n':load('sent',[]).includes(key)?'⚠ Aisa hi voucher pehle bheja ja chuka hai!\n':'';
  if(!await ask(`${warn}${d.type}: ${c.party.name}\nTotal ₹${c.total.toFixed(2)}\n\nTally mein post karein?`)){busy=false;$('post').disabled=false;return log({status:'CANCELLED'})}
  say('Tally ko bhej raha hoon...');
  const v={company:cfg.company,d,c};S.dbid=dbPut(S.dbid,'unknown',v);
  const xml=buildXml(d,c,{...cfg,billwise:(c.party.billwise||cfg.billwise).toLowerCase()==='yes'});
  const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},xml),st=tallyStatus(res.status,res.text,res.sent);
  log({status:st,transcript,xml,response:res.text});
  if(st!=='FAILED')store('sent',[key,...load('sent',[])].slice(0,500));
  if(st==='FAILED'&&!S.unknown){if(S.saved)dbPut(S.dbid,'pending',v);else{Android.dbDelete(S.dbid);S.dbid=0}}
  if(st==='SUCCESS'){S.vchid=Number((res.text.match(/<LASTVCHID>\s*(\d+)/)||[])[1]||0);S.view=v;dbPut(S.dbid,'posted',{...v,vchid:S.vchid});show(5);await getNumber()}
  else{S.unknown=S.unknown||st==='UNKNOWN';$('post').disabled=false;say(S.unknown?'⚠ Jawab nahi aaya. Dobara bhejne se PEHLE Tally Day Book check karein.':'❌ Post nahi hua: '+res.text.slice(0,300))}
  busy=false;
}
async function understand(img){
  img=typeof img==='string'?img:'';
  if(img&&!cfg.gemini.trim())return say('Bill photo needs a Gemini API key in Settings');
  const text=img?'Purchase bill photo':$('cmd').value.trim();if(!text)return say('Pehle command bolein ya likhein');
  $('go').disabled=true;say('Samajh raha hoon...');
  const prompt=`Convert this Hindi/Hinglish accounting command to JSON only. Today is ${today()}.
{"voucher_type":"Sales|Purchase|Debit Note|Credit Note|Receipt|Payment|Contra|Journal|Unclear","party_name":"","amount":null,"mode":"Cash|Bank","debit_ledger":"","credit_ledger":"","date":"YYYY-MM-DD","ref_number":"","ref_date":"","items":[{"name":"","qty":null,"rate":null,"gst_percent":null}]}
becho=Sales, kharido=Purchase, customer return=Credit Note, supplier ko wapas=Debit Note, paisa mila=Receipt, paisa diya=Payment. Never guess: not spoken means null or "". rate is per unit. Names in Roman letters.
${img?'Read the attached supplier bill. voucher_type is Purchase, party_name is the supplier, ref_number is the bill number, rate is per unit without GST.':'Command: '+text}`;
  try{
    const g=cfg.gemini.trim();
    const res=g?await http(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`,{'Content-Type':'application/json','x-goog-api-key':g},JSON.stringify({contents:[{parts:img?[{text:prompt},{inline_data:{mime_type:'image/jpeg',data:img}}]:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}}))
      :await http(cfg.ollama.replace(/\/$/,'')+'/api/generate',{'Content-Type':'application/json'},JSON.stringify({model:cfg.omodel,prompt,stream:false,format:'json'}));
    if(res.status!==200)throw new Error('AI error '+res.status+': '+res.text.slice(0,200));
    const o=JSON.parse(res.text),p=JSON.parse(g?o.candidates[0].content.parts[0].text:o.response);
    if(p.voucher_type==='Contra'||p.voucher_type==='Journal'){
      journal();$('jtype').value=p.voucher_type;$('jdr').value=p.debit_ledger||'';$('jcr').value=p.credit_ledger||'';$('jamt').value=p.amount??'';$('jdate').value=p.date||today();$('jnote').value=text;
      say('Check both ledger names and the amount before saving');$('go').disabled=false;return;
    }
    if(isMoney(p.voucher_type)){
      money();const i=match(p.party_name,parseParties(cfg.parties));
      $('mtype').value=p.voucher_type;$('mparty').value=i<0?'':String(i);$('mamt').value=p.amount??'';$('mmode').value=p.mode==='Bank'?'Bank':'Cash';$('mdate').value=p.date||today();$('mnote').value=text;
      say('Please check party and amount before posting');$('go').disabled=false;return;
    }
    if(!TYPES.includes(p.voucher_type))throw new Error('Voucher type clear nahi. Upar button se chunein.');
    reset();transcript=text;const stock=parseItems(cfg.items),pi=match(p.party_name,parseParties(cfg.parties));
    $('date').value=p.date||today();$('ref').value=p.ref_number||'';$('refDate').value=p.ref_date||'';$('party').value=pi<0?'':String(pi);
    S.type=p.voucher_type;
    S.items=(Array.isArray(p.items)?p.items:[]).map(i=>{const k=match(i.name,stock);return{heard:i.name,item:k<0?'':String(k),qty:i.qty??'',rate:i.rate??'',gst:i.gst_percent??stock[k]?.gst??''}});
    list();choose(S.type);say('Suna party: '+(p.party_name||'-')+'. Check karein.');log({status:'PARSED',transcript:text,parsed:p});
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
const AUTO=['parties','items','billwise'],BASIC=['tally','company','state','address','gstin','gstReg','gemini'],SHOWN=FIELDS.filter(f=>!AUTO.includes(f[0]));
const fieldHtml=f=>`<label>${f[1]}<input id="s_${f[0]}" ${f[0]==='gemini'?'type="password"':''}></label>`;
$('fields').innerHTML=BASIC.map(k=>fieldHtml(SHOWN.find(f=>f[0]===k))).join('')+'<details><summary>Advanced (ledger aur AI ke naam)</summary><p></p>'+SHOWN.filter(f=>!BASIC.includes(f[0])).map(fieldHtml).join('')+'</details>';
SHOWN.forEach(f=>$('s_'+f[0]).value=cfg[f[0]]);
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{if(S.type!==b.dataset.t)transcript='';choose(b.dataset.t);list()});
document.querySelectorAll('.back').forEach(b=>b.onclick=()=>goBack());
$('n2').onclick=()=>{const p=parseParties(cfg.parties)[num($('party').value)];if(!p||!p.state)return say('Party chunein (Settings mein uska state bhi ho)');if(!validDate($('date').value))return say('Date bharein');list();show(3)};
$('item').onchange=()=>{const m=parseItems(cfg.items)[num($('item').value)];$('gst').value=m?m.gst:''};
$('add').onclick=add;$('gen').onclick=generate;$('post').onclick=send;$('new').onclick=reset;$('renum').onclick=getNumber;
$('print').onclick=()=>Android.print((S.type+' '+S.number).trim());
$('mic').onclick=()=>Android.listen(cfg.lang);$('go').onclick=understand;
$('gear').onclick=()=>{if(!busy)settings()};$('close').onclick=()=>show(step);
const saveSettings=()=>{SHOWN.forEach(f=>cfg[f[0]]=$('s_'+f[0]).value.trim());store('cfg',cfg);reset();settings()};
$('showlog').onclick=()=>$('log').value=JSON.stringify(load('log',[]),null,1);
const clean=x=>x.replace(/&#(x0?[0-8bcef]|[0-8]|1[124-9]|2\d|3[01]);/gi,'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/<(\/?)UDF:/g,'<$1UDF_').replace(/\sUDF:/g,' UDF_');
const all=(el,tag)=>[...el.getElementsByTagName(tag)];
const val=(el,...tags)=>tags.flatMap(t=>all(el,t)).map(e=>e.textContent.trim()).filter(Boolean).pop()||'';
async function tallyList(type,fetch,group){
  const x=`<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>TVList</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY></STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="TVList"><TYPE>${type}</TYPE>${group?`<CHILDOF>${group}</CHILDOF><BELONGSTO>Yes</BELONGSTO>`:''}<FETCH>${fetch}</FETCH></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`;
  const r=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},x);
  if(r.status!==200)throw new Error('Tally se connect nahi hua: '+r.text.slice(0,200));
  const d=new DOMParser().parseFromString(clean(r.text),'text/xml');
  if(d.getElementsByTagName('parsererror').length)throw new Error('Tally ka data padha nahi gaya');
  const bad=val(d,'LINEERROR');if(bad)throw new Error('Tally: '+bad);
  return all(d,type==='Ledger'?'LEDGER':'STOCKITEM').filter(e=>e.getAttribute('NAME'));
}
const field=s=>String(s).replace(/[|\r\n]+/g,' ').trim();
const partyText=a=>a.map(p=>[p.name,p.state,p.aliases.join(', '),p.gstin,p.billwise].join(' | ')).join('\n');
let syncing=false;
async function sync(quiet){
  if(syncing||busy)return;syncing=true;if(!quiet)say('Tally se data aa raha hai...');
  try{
    const f='NAME,LEDSTATENAME,PARTYGSTIN,ISBILLWISEON,LEDMAILINGDETAILS.*,LEDGSTREGDETAILS.*';
    const led=[...await tallyList('Ledger',f,'Sundry Debtors'),...await tallyList('Ledger',f,'Sundry Creditors')];
    const stk=await tallyList('StockItem','NAME,BASEUNITS,GSTDETAILS.*,HSNDETAILS.*');
    if(!led.length&&!stk.length)throw new Error('Tally se koi party/item nahi mila. Company ka naam check karein.');
    if(quiet&&(S.type||!$('set').hidden||!$('hist').hidden))return;
    const oldP=parseParties(cfg.parties),oldI=parseItems(cfg.items);let skipped=0;
    const usable=e=>{const ok=!/[|\r\n]/.test(e.getAttribute('NAME'));if(!ok)skipped++;return ok};
    const parties=led.filter(usable).map(e=>{const name=e.getAttribute('NAME'),o=oldP.find(p=>p.name===name);
      return{name,state:field(val(e,'LEDSTATENAME','STATE'))||o?.state||'',aliases:o?.aliases||[],gstin:field(val(e,'PARTYGSTIN','GSTIN')),billwise:val(e,'ISBILLWISEON')}});
    const items=stk.filter(usable).map(e=>{const name=e.getAttribute('NAME'),o=oldI.find(i=>i.name===name);
      const gst=all(e,'RATEDETAILS.LIST').filter(x=>/^(igst|integrated tax)$/i.test(val(x,'GSTRATEDUTYHEAD'))).map(x=>val(x,'GSTRATE')).filter(Boolean).pop();
      return[name,field(val(e,'BASEUNITS'))||'Nos',gst?parseFloat(gst):o?.gst||'',(o?.aliases||[]).join(', '),field(val(e,'HSNCODE'))||o?.hsn||''].join(' | ')});
    cfg.ledgers=(await query('Ledger','NAME,PARENT')).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'PARENT')]);
    pickDefaults();
    cfg.parties=partyText(parties);cfg.items=items.join('\n');store('cfg',cfg);
    const open=!$('set').hidden;reset();if(open)settings();
    say(`✅ ${parties.length} party aur ${items.length} items aa gaye`+(skipped?` (${skipped} naam "|" ki wajah se chhode)`:''));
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
  if(p&&!p.state){$('stbox').hidden=false;return say('Is party ka state bharein')}next()};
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
const dbPut=(id,status,v)=>Android.dbSave(String(id||0),status,JSON.stringify({company:v.company,d:v.d,c:v.c,no:v.no||'',vchid:v.vchid||0,error:v.error||''}));
const vkey=v=>[v.company,v.d.type,v.c.party.name,v.d.ref,v.d.date,v.c.total].join('|');
async function postRow(r){
  if(r.company!==cfg.company){say(T('Ye voucher doosri company ka hai: ')+r.company);return{st:'FAILED'}}
  dbPut(r.id,'unknown',r); // stays "unknown" if the app closes before Tally replies
  const xml=buildXml(r.d,r.c,{...cfg,billwise:(r.c.party.billwise||cfg.billwise).toLowerCase()==='yes'});
  const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},xml),st=tallyStatus(res.status,res.text,res.sent);
  log({status:st,xml,response:res.text});
  if(st!=='FAILED')store('sent',[vkey(r),...load('sent',[])].slice(0,500));
  if(st==='SUCCESS'){const vchid=Number((res.text.match(/<LASTVCHID>\s*(\d+)/)||[])[1]||0),no=await fetchNumber(vchid,r.d.date);dbPut(r.id,'posted',{...r,vchid,no,error:''})}
  else dbPut(r.id,st==='FAILED'?'pending':'unknown',{...r,error:res.text.slice(0,200)});
  return{st,res};
}
async function postMany(list){
  if(busy||!list.length)return;busy=true;
  const risky=list.some(r=>r.status==='unknown')?'⚠ Pehle Day Book check karein!\n':list.some(r=>load('sent',[]).includes(vkey(r)))?'⚠ Aisa hi voucher pehle bheja ja chuka hai!\n':'';
  if(await ask(`${risky}${list.length}${T(' voucher post karein?')}\n₹${list.reduce((s,r)=>s+r.c.total,0).toFixed(2)}`)){
    let done=0,problem='';
    for(const r of list){
      say('Tally ko bhej raha hoon...');const{st,res}=await postRow(r);
      if(st==='SUCCESS'){done++;continue}
      problem=res?T('❌ Post nahi hua: ')+res.text.slice(0,200):$('msg').textContent;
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
  $('hlist').innerHTML=all.length?'':'<p>Abhi koi voucher nahi.</p>';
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
    button('Delete',async()=>{if(await ask('Sirf app se hatega, Tally se nahi. Delete karein?')){Android.dbDelete(r.id);history_()}});
    $('hlist').append(el);
  }
  translate();
}
function keep(){
  if(busy)return;const c=calc();if(c.errors.length)return say(c.errors.join('\n'));
  dbPut(S.dbid,S.unknown?'unknown':'pending',{company:cfg.company,d:draft(),c});
  reset();history_();say('Voucher save ho gaya');
}
$('keep').onclick=keep;
$('hq').oninput=$('hf').onchange=()=>history_();
let mid=0;
function money(r){
  if(busy)return;const list=parseParties(cfg.parties);
  say('');['set','hist','steps'].forEach(i=>$(i).hidden=true);for(let i=1;i<=5;i++)$('s'+i).hidden=true;$('tools').hidden=$('jv').hidden=true;$('money').hidden=false;tab('navhome');
  opts($('mparty'),list);mid=r?r.id:0;const d=r?r.d:{type:'Receipt',mode:'Cash',date:today()};
  $('mtype').value=d.type;$('mmode').value=d.mode;$('mdate').value=d.date;$('mamt').value=r?r.c.total:'';$('mref').value=d.ref||'';$('mnote').value=d.narration||'';
  if(r)$('mparty').value=String(list.findIndex(p=>p.name===r.c.party.name));
}
function saveMoney(post){
  if(busy)return;const party=parseParties(cfg.parties)[num($('mparty').value)],amt=r2(num($('mamt').value));
  if(!cfg.company)return say('Enter the company name in Settings');
  if(!party||!(amt>0&&isFinite(amt))||!validDate($('mdate').value))return say('Select a party and enter a valid date and amount');
  const d={type:$('mtype').value,mode:$('mmode').value,date:$('mdate').value,ref:$('mref').value.trim(),narration:$('mnote').value.trim()};
  const id=+dbPut(mid,'pending',{company:cfg.company,d,c:{party,items:[],taxes:{},subtotal:amt,total:amt}});
  history_();say('Voucher saved');if(post)postMany(rows().filter(r=>+r.id===id));
}
$('navmoney').onclick=()=>money();$('msave').onclick=()=>saveMoney(false);$('mpost').onclick=()=>saveMoney(true);
function editRow(r){
  if(r.d.cr)return journal(r);if(isMoney(r.d.type))return money(r);
  reset();const ps=parseParties(cfg.parties),st=parseItems(cfg.items),find=(a,n)=>{const i=a.findIndex(x=>x.name===n);return i<0?'':String(i)};
  S.dbid=r.id;S.saved=true;S.type=r.d.type;S.items=r.c.items.map(i=>({heard:i.name,item:find(st,i.name),qty:i.qty,rate:i.rate,gst:i.gst,disc:i.disc||''}));
  $('vno').value=r.d.vno||'';$('freight').value=r.d.freight||'';$('fgst').value=r.d.freightGst||'';
  transcript=r.d.narration;$('party').value=find(ps,r.c.party.name);$('date').value=r.d.date;$('ref').value=r.d.ref||'';$('refDate').value=r.d.refDate||'';
  choose(S.type);list();
}
$('backup').onclick=()=>Android.saveFile('tallyvoice-backup-'+today()+'.json',JSON.stringify({cfg:{...cfg,gemini:''},rows:JSON.parse(Android.dbAll())}));
$('restore').onclick=()=>Android.openFile();
window.onSaved=ok=>say(ok?'Backup saved':'Backup failed');
window.onRestore=text=>{try{
  const b=JSON.parse(text),have=new Set(JSON.parse(Android.dbAll()).map(r=>r.data));let n=0;
  const good=b.rows.filter(r=>{const v=JSON.parse(r.data);return v.d&&v.c&&v.c.party&&['pending','posted','unknown','cancelled'].includes(r.status)});
  for(const r of good.reverse())if(!have.has(r.data)){Android.dbSave('0',r.status,r.data);n++}
  if(!cfg.company&&b.cfg){Object.assign(cfg,b.cfg);store('cfg',cfg);SHOWN.forEach(f=>$('s_'+f[0]).value=cfg[f[0]]??'');reset()}
  history_();say(n+' voucher(s) restored');
}catch(e){say('This is not a valid backup file')}};
$('uilang').value=ui;
$('uilang').onchange=()=>{ui=$('uilang').value;try{localStorage.setItem('ui',ui)}catch(e){}say('');list();translate();
  if(step===4)$('draftinv').innerHTML=invoice(calc());if(step===5)$('final').innerHTML=invoice(S.view.c,S.view.d,S.number)};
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
function tools(){
  if(busy)return;say('');['set','hist','steps','money','jv'].forEach(i=>$(i).hidden=true);for(let i=1;i<=5;i++)$('s'+i).hidden=true;$('tools').hidden=false;tab('navhome');
  opts($('rparty'),parseParties(cfg.parties));$('rout').innerHTML='';
}
$('navtools').onclick=tools;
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
  list.push({name,state,aliases:[],gstin,billwise:'Yes'});cfg.parties=partyText(list);store('cfg',cfg);reset();tools();say('Party created');
});
$('additem').onclick=()=>run(async()=>{
  const name=field($('iname').value),unit=field($('iunit').value)||'Nos',gst=field($('igst').value);
  if(!name||exists(parseItems(cfg.items),name))throw new Error('Enter a new item name');
  await createMaster(`<STOCKITEM NAME="${esc(name)}" ACTION="Create">${tag('NAME',name)}${tag('BASEUNITS',unit)}</STOCKITEM>`);
  cfg.items+=(cfg.items?'\n':'')+[name,unit,gst,'',''].join(' | ');store('cfg',cfg);reset();tools();say('Item created. Set its GST details in Tally.');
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
const ymdNow=()=>today().replace(/-/g,'');
$('rdue').onclick=()=>run(async()=>{
  const out=[];
  for(const g of ['Sundry Debtors','Sundry Creditors'])for(const e of await query('Ledger','NAME,CLOSINGBALANCE',`<CHILDOF>${g}</CHILDOF><BELONGSTO>Yes</BELONGSTO>`)){const b=drcr(val(e,'CLOSINGBALANCE'));if(b)out.push([e.getAttribute('NAME'),b])}
  table(out);
  for(const [name,bal] of out.filter(x=>x[1].endsWith(' Dr'))){
    const b=document.createElement('button');b.className='sec';b.textContent='Send reminder: '+name;
    b.onclick=()=>Android.shareText(`Dear ${name}, an amount of Rs. ${bal.replace(' Dr','')} is outstanding. Kindly arrange payment. - ${cfg.company}`);$('rout').append(b);
  }
});
$('rstock').onclick=()=>run(async()=>table((await query('StockItem','NAME,CLOSINGBALANCE')).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'CLOSINGBALANCE')||'0'])));
const vouchers=async(from,formula='')=>(await query('Voucher','DATE,VOUCHERTYPENAME,VOUCHERNUMBER,AMOUNT,ISCANCELLED','',from,ymdNow(),formula)).filter(e=>val(e,'ISCANCELLED')!=='Yes');
$('rtoday').onclick=()=>run(async()=>{
  const sum={};for(const e of await vouchers(ymdNow()))if(val(e,'DATE')===ymdNow()){const t=val(e,'VOUCHERTYPENAME');sum[t]=(sum[t]||0)+Math.abs(parseFloat(val(e,'AMOUNT'))||0)}
  table(Object.entries(sum).map(([k,v])=>[k,'₹'+v.toFixed(2)]));
});
$('rledger').onclick=()=>run(async()=>{
  const p=parseParties(cfg.parties)[num($('rparty').value)];if(!p||p.name.includes('"'))throw new Error('Select a party');
  const n=new Date(),fy=(n.getMonth()<3?n.getFullYear()-1:n.getFullYear())+'0401';
  table((await vouchers(fy,`$PartyLedgerName = "${p.name}"`)).map(e=>[val(e,'DATE').replace(/(\d{4})(\d\d)(\d\d)/,'$3-$2-$1'),val(e,'VOUCHERTYPENAME')+' '+val(e,'VOUCHERNUMBER'),drcr(val(e,'AMOUNT'))]));
});

async function statement(report){
  const n=new Date(),fy=(n.getMonth()<3?n.getFullYear()-1:n.getFullYear())+'0401';
  const r=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},`<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>${report}</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY><SVFROMDATE TYPE="Date">${fy}</SVFROMDATE><SVTODATE TYPE="Date">${ymdNow()}</SVTODATE></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`);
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
  dbPut(jid,'pending',{company:cfg.company,d,c:{party:{name:dr},items:[],taxes:{},subtotal:amt,total:amt}});history_();say('Voucher saved. Post it from this list.');
};
$('photo').onclick=()=>Android.pickPhoto();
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
  if(rs.length)Android.autoBackup('tallyvoice-auto-'+today()+'.json',JSON.stringify({cfg:{...cfg,gemini:''},rows:rs}));
});

async function cancelRow(r){
  if(busy)return;if(r.company!==cfg.company)return say('This voucher belongs to another company');
  busy=true;
  if(await ask(`Cancel this ${r.d.type} of ₹${r.c.total.toFixed(2)} in Tally?`)){
    const d=r.d.date.replace(/-/g,'');
    const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},`<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA><TALLYMESSAGE><VOUCHER DATE="${d}" TAGNAME="MASTERID" TAGVALUE="${r.vchid}" VCHTYPE="${r.d.type}" ACTION="Cancel"><NARRATION>Cancelled from Tally Voice</NARRATION></VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`);
    log({status:'CANCEL',response:res.text});
    const ok=res.status===200&&/<(CANCELLED|ALTERED)>\s*[1-9]/.test(res.text)&&!res.text.includes('<LINEERROR>');
    if(ok){dbPut(r.id,'cancelled',r);history_()}
    say(ok?'Voucher cancelled':'Could not confirm the cancellation. Check Tally Day Book.');
  }
  busy=false;
}
$('rday').onclick=()=>run(async()=>{
  const day=($('rdate').value||today()).replace(/-/g,'');
  const list=await query('Voucher','DATE,VOUCHERTYPENAME,VOUCHERNUMBER,PARTYLEDGERNAME,AMOUNT,ISCANCELLED','',day,day);
  table(list.filter(e=>val(e,'DATE')===day&&val(e,'ISCANCELLED')!=='Yes').map(e=>[val(e,'VOUCHERTYPENAME')+' '+val(e,'VOUCHERNUMBER'),val(e,'PARTYLEDGERNAME'),drcr(val(e,'AMOUNT'))]));
});
$('rgst').onclick=()=>run(async()=>table((await query('Ledger','NAME,CLOSINGBALANCE','<CHILDOF>Duties &amp; Taxes</CHILDOF><BELONGSTO>Yes</BELONGSTO>')).map(e=>[e.getAttribute('NAME'),drcr(val(e,'CLOSINGBALANCE'))||'0.00'])));
$('freight').oninput=$('fgst').oninput=()=>list();

const LEDGER_KEYS={sales:'Sales Accounts',purchase:'Purchase Accounts',salesRet:'Sales Accounts',purRet:'Purchase Accounts',cash:'Cash-in-Hand',bank:'Bank Accounts',
  outCGST:'Duties & Taxes',outSGST:'Duties & Taxes',outIGST:'Duties & Taxes',inCGST:'Duties & Taxes',inSGST:'Duties & Taxes',inIGST:'Duties & Taxes',freightLedger:'',roundLedger:''};
// If a configured name is not in Tally, use the group's ledger only when there is exactly one.
function pickDefaults(){
  for(const [k,group] of Object.entries(LEDGER_KEYS)){
    if(!group||group==='Duties & Taxes'||(cfg.ledgers||[]).some(l=>l[0]===cfg[k]))continue;
    const hit=cfg.ledgers.filter(l=>l[1]===group);
    if(hit.length===1&&k!=='salesRet'&&k!=='purRet'){cfg[k]=hit[0][0];$('s_'+k).value=cfg[k]}
  }
}
function pick(input){
  const list=cfg.ledgers||[];if(!list.length)return;
  $('plist').innerHTML='';$('psearch').value='';$('picker').hidden=false;
  const draw=()=>{const q=$('psearch').value.toLowerCase();$('plist').innerHTML='';
    for(const [name,group] of list.filter(l=>has(l[0],q)).slice(0,100)){
      const b=document.createElement('button');b.className='sec';b.textContent=name+' ('+group+')';
      b.onclick=()=>{input.value=name;$('picker').hidden=true};$('plist').append(b)}};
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
$('mic').onclick=()=>{micTarget=null;Android.listen(cfg.lang)};
function has(text,q){const t=norm(text);return norm(q).split(' ').every(w=>t.includes(w))}
function narrow(box,sel){
  const el=$(sel);if(!el._all||!el._all.includes(el.options[0]))el._all=[...el.options];
  const q=$(box).value,list=el._all.filter(o=>!o.value||has(o.text,q)),old=el.value;
  el.replaceChildren(...list);el.value=list.some(o=>o.value===old)?old:'';
  if(q&&list.length===2){el.value=list[1].value}
  if(el.value!==old)el.onchange?.();
}
const search=$('fparty').cloneNode();search.id='fmparty';search.placeholder='Search party';$('mparty').closest('label').before(search);
const SEARCH={party:'fparty',item:'fitem',mparty:'fmparty'};
for(const [sel,box] of Object.entries(SEARCH))$(box).oninput=()=>narrow(box,sel);
function addMic(id){
  const el=$(id),wrap=document.createElement('span'),b=document.createElement('button');
  wrap.style.cssText='display:block;position:relative';el.before(wrap);wrap.append(el,b);
  b.type='button';b.textContent='🎤';b.setAttribute('aria-label','Speak');
  const right=el.tagName==='SELECT'?28:el.type==='date'?40:2;
  b.style.cssText=`position:absolute;right:${right}px;top:5px;bottom:12px;width:40px;min-height:0;margin:0;padding:0;background:none;color:var(--ink)`;
  el.style.paddingRight=(right+42)+'px';
  b.onclick=e=>{e.preventDefault();micTarget=el;Android.listen(id==='mnote'||id==='jnote'?cfg.lang:'en-IN')};
}
['fparty','fitem','fmparty','hq','psearch','party','pstate','date','vno','ref','refDate','item','qty','rate','gst','disc','freight','fgst',
  'mtype','mparty','mdate','mamt','mmode','mref','mnote','jtype','jdr','jcr','jdate','jamt','jnote'].forEach(addMic);
const directFill=fill;
fill=function(el,said){
  const box=SEARCH[el.id];if(!box)return directFill(el,said);
  $(box).value=said.trim();narrow(box,el.id);
  const n=el.options.length-1;say(n===1?'':n?n+' matches. Choose from the list.':'No match for "'+said+'"');
};
