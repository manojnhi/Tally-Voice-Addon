const $=id=>document.getElementById(id);
const FIELDS=[['address','Company address',''],['gstin','Company GSTIN',''],['gstReg','GST registration name in Tally (e.g. Uttar Pradesh Registration)',''],['tally','Tally URL','http://192.168.1.10:9000'],['company','Company name (exact)',''],['state','Company state','Uttar Pradesh'],
['gemini','Gemini API key (or use Ollama below)',''],['model','Gemini model','gemini-3.5-flash-lite'],['ollama','Ollama URL (if no key)','http://192.168.1.10:11434'],['omodel','Ollama model','qwen2.5:7b'],
['lang','Voice language','hi-IN'],['parties','Parties: Name | State | alias | GSTIN',''],['items','Stock: Name | Unit | GST% | alias | HSN',''],
['sales','Sales ledger',''],['purchase','Purchase ledger',''],['salesRet','Sales Return ledger',''],['purRet','Purchase Return ledger',''],
['outCGST','Output CGST',''],['outSGST','Output SGST',''],['outIGST','Output IGST',''],['inCGST','Input CGST',''],['inSGST','Input SGST',''],['inIGST','Input IGST',''],['outUTGST','Output UTGST',''],['inUTGST','Input UTGST',''],
['gstMode','GST ledger type','common'],['godown','Godown',''],['roundoff','Round off total? (yes / blank)',''],['roundLedger','Round off ledger',''],['freightLedger','Freight ledger',''],['cash','Cash ledger',''],['bank','Bank ledger',''],['billwise','Party bill-wise enabled? (yes / blank)','yes']];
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
const fresh=()=>({type:'',items:[],party:'',number:'',vchid:0,unknown:false});
function opts(sel,list){sel.innerHTML='';[['','-- select --'],...list.map((m,i)=>[String(i),m.name])].forEach(([v,n])=>sel.add(new Option(n,v)))}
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
<tr><td colspan="4">${T('Subtotal')}</td><td>${m(c.subtotal)}</td></tr>${c.freight?`<tr><td colspan="4">Freight</td><td>${m(c.freight)}</td></tr>`:''}${Object.entries(c.taxes).map(([k,v])=>`<tr><td colspan="4">${esc(k)}</td><td>${m(v)}</td></tr>`).join('')}${c.round?`<tr><td colspan="4">Round Off</td><td>${m(c.round)}</td></tr>`:''}<tr><th colspan="4">${T('TOTAL')} ₹</th><th>${m(c.total)}</th></tr></table>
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
  if(!await ask(`${warn}${d.type}: ${c.party.name}\nTotal ₹${c.total.toFixed(2)}\n\nPost to Tally?`)){busy=false;$('post').disabled=false;return log({status:'CANCELLED'})}
  say('Sending to Tally...');
  const v={company:cfg.company,d,c};S.dbid=dbPut(S.dbid,'unknown',v);
  const xml=buildXml(d,c,{...cfg,billwise:(c.party.billwise||cfg.billwise).toLowerCase()==='yes'});
  const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},xml),st=tallyStatus(res.status,res.text,res.sent);
  log({status:st,transcript,xml,response:res.text});
  if(st!=='FAILED')store('sent',[key,...load('sent',[])].slice(0,500));
  if(st==='FAILED'&&!S.unknown){if(S.saved)dbPut(S.dbid,'pending',v);else{Android.dbDelete(S.dbid);S.dbid=0}}
  if(st==='SUCCESS'){S.vchid=Number((res.text.match(/<LASTVCHID>\s*(\d+)/)||[])[1]||0);S.view=v;dbPut(S.dbid,'posted',{...v,vchid:S.vchid});show(5);await getNumber()}
  else{S.unknown=S.unknown||st==='UNKNOWN';$('post').disabled=false;say(S.unknown?'⚠ No response. Check the Tally Day Book BEFORE sending again.':'❌ Not posted: '+res.text.slice(0,300))}
  busy=false;
}
async function understand(img){
  img=typeof img==='string'?img:'';
  if(img&&!cfg.gemini.trim())return say('Bill photo needs a Gemini API key in Settings');
  const text=img?'Purchase bill photo':$('cmd').value.trim();if(!text)return say('Speak or type a command first');
  $('go').disabled=true;say('Understanding...');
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
let syncing=false;
async function sync(quiet){
  if(syncing||busy)return;syncing=true;if(!quiet)say('Loading data from Tally...');
  try{
    const f='NAME,LEDSTATENAME,PARTYGSTIN,ISBILLWISEON,LEDMAILINGDETAILS.*,LEDGSTREGDETAILS.*';
    const led=[...await tallyList('Ledger',f,'Sundry Debtors'),...await tallyList('Ledger',f,'Sundry Creditors')];
    const stk=await tallyList('StockItem','NAME,BASEUNITS,GSTDETAILS.*,HSNDETAILS.*');
    if(!led.length&&!stk.length)throw new Error('No party or item found in Tally. Check the company name.');
    if(quiet&&(S.type||!$('set').hidden||!$('hist').hidden))return;
    const oldP=parseParties(cfg.parties),oldI=parseItems(cfg.items);let skipped=0;
    const usable=e=>{const ok=!/[|\r\n]/.test(e.getAttribute('NAME'));if(!ok)skipped++;return ok};
    const parties=led.filter(usable).map(e=>{const name=e.getAttribute('NAME'),o=oldP.find(p=>p.name===name);
      return{name,state:field(val(e,'LEDSTATENAME','STATE'))||o?.state||'',aliases:o?.aliases||[],gstin:field(val(e,'PARTYGSTIN','GSTIN')),billwise:val(e,'ISBILLWISEON')}});
    const items=stk.filter(usable).map(e=>{const name=e.getAttribute('NAME'),o=oldI.find(i=>i.name===name);
      const gst=all(e,'RATEDETAILS.LIST').filter(x=>/^(igst|integrated tax)$/i.test(val(x,'GSTRATEDUTYHEAD'))).map(x=>val(x,'GSTRATE')).filter(Boolean).pop();
      return[name,field(val(e,'BASEUNITS'))||'Nos',gst?parseFloat(gst):o?.gst||'',(o?.aliases||[]).join(', '),field(val(e,'HSNCODE'))||o?.hsn||''].join(' | ')});
    cfg.ledgers=(await query('Ledger','NAME,PARENT')).filter(e=>e.getAttribute('NAME')).map(e=>[e.getAttribute('NAME'),val(e,'PARENT')]);
    await autoSetup();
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
const dbPut=(id,status,v)=>Android.dbSave(String(id||0),status,JSON.stringify({company:v.company,d:v.d,c:v.c,no:v.no||'',vchid:v.vchid||0,error:v.error||''}));
const vkey=v=>[v.company,v.d.type,v.c.party.name,v.d.ref,v.d.date,v.c.total].join('|');
async function postRow(r){
  if(r.company!==cfg.company){say(T('This voucher belongs to another company: ')+r.company);return{st:'FAILED'}}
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
  reset();history_();say('Voucher saved');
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
  if($('rdate').value&&!validDate($('rdate').value))throw new Error('Date is invalid. Type it as DD-MM-YYYY');
  const day=($('rdate').value||today()).replace(/-/g,'');
  const list=await query('Voucher','DATE,VOUCHERTYPENAME,VOUCHERNUMBER,PARTYLEDGERNAME,AMOUNT,ISCANCELLED','',day,day);
  table(list.filter(e=>val(e,'DATE')===day&&val(e,'ISCANCELLED')!=='Yes').map(e=>[val(e,'VOUCHERTYPENAME')+' '+val(e,'VOUCHERNUMBER'),val(e,'PARTYLEDGERNAME'),drcr(val(e,'AMOUNT'))]));
});
$('rgst').onclick=()=>run(async()=>table((await query('Ledger','NAME,CLOSINGBALANCE','<CHILDOF>Duties &amp; Taxes</CHILDOF><BELONGSTO>Yes</BELONGSTO>')).map(e=>[e.getAttribute('NAME'),drcr(val(e,'CLOSINGBALANCE'))||'0.00'])));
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
const search=$('fparty').cloneNode();search.id='fmparty';search.placeholder='Search party';$('mparty').closest('label').before(search);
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

// Match spoken or typed words anywhere in the name, in any order. All words first, else the most words.
function wordSearch(q,opts){
  const words=norm(q).split(' ').filter(Boolean);if(!words.length)return opts;
  const scored=opts.map(o=>{const n=norm(o.text),j=n.replace(/ /g,'');
    return {o,s:words.filter(w=>[w,w.length>3?w.replace(/s$/,''):w].some(x=>n.includes(x)||j.includes(x))).length}});
  const best=Math.max(0,...scored.map(x=>x.s));
  return best?scored.filter(x=>x.s===best).map(x=>x.o):[];
}
// Party name box is also the search box: type, then tap a match. The hidden select keeps the value.
for(const [boxId,selId] of [['fparty','party'],['fmparty','mparty'],['fitem','item']]){
  const box=$(boxId),sel=$(selId),label=sel.closest('label'),drop=document.createElement('div');
  const text=()=>sel.value?sel.options[sel.selectedIndex].text:'';
  sel.style.display='none';sel.before(box);label.after(drop);box.placeholder=selId==='item'?'Type to search item':'Type to search party';box.autocomplete='off';
  const draw=q=>{
    drop.innerHTML='';
    for(const o of wordSearch(q,[...sel.options].filter(o=>o.value)).slice(0,30)){
      const b=document.createElement('button');b.type='button';b.className='sec';b.textContent=o.text;b.style.cssText='display:block;width:100%;text-align:left';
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
    const opts=[...sel.options].filter(o=>o.value),found=wordSearch(said,opts),exact=opts.find(o=>norm(o.text)===norm(said)),hit=exact||(found.length===1?found[0]:null);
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
  el.type='text';el.style.display='none';el.after(box);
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
  if(cfg.gstMode!=='half'&&p&&(d.items||[]).some(i=>num(i.gst)>0))
    for(const h of norm(p.state)!==norm(cfg.state)?['IGST']:['CGST',localHead(cfg.state)])keys.push((out?'out':'in')+h);
  if(num(d.freight)>0)keys.push('freightLedger');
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
const showTotal=()=>{const items=S.items.filter(used),c=items.length?compute({...draft(),items},cfg):null;$('total').textContent=c?T('Total')+': ₹'+c.total.toFixed(2):''};
function addRow(it={item:''}){
  const stock=parseItems(cfg.items),name=()=>stock[num(it.item)]?.name||it.heard||'';
  const row=document.createElement('div');row.style.cssText='border-bottom:1px solid var(--line);padding:6px 0';
  row.innerHTML='<div style="display:flex;gap:6px"><input data-f="name" placeholder="Item" autocomplete="off" style="flex:1;margin:0"><button type="button" class="sec" style="width:44px;margin:0;padding:0">✕</button></div><div style="display:grid;grid-template-columns:1fr 1.3fr 1fr 1fr;gap:6px">'+[['qty','Qty'],['rate','Rate'],['gst','GST %'],['disc','Disc %']].map(([f,t])=>`<input data-f="${f}" type="number" step="any" inputmode="decimal" placeholder="${t}" aria-label="${t}" style="margin:4px 0 0;padding:10px 6px">`).join('')+'</div><small></small>';
  const box=k=>row.querySelector(`[data-f=${k}]`),sum=row.querySelector('small'),item=box('name');
  const amount=()=>{const x=num(it.qty)*num(it.rate)*(1-(num(it.disc)||0)/100);sum.textContent=x>0?'Amount ₹'+x.toFixed(2):'';showTotal()};
  const touch=()=>{if(!S.items.includes(it))S.items.push(it);if(row===grid.lastChild)addRow()};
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
    sugg.innerHTML='';item.parentNode.after(sugg);
    const opts=stock.map((s,i)=>({text:s.name,value:i}));
    for(const o of wordSearch(item.value,opts).slice(0,8)){const b=button(o.text,()=>choosePick(o.value),'sec');b.type='button';b.onpointerdown=e=>e.preventDefault();sugg.append(b)}
  };
  item.oninput=()=>{it.item='';delete it.heard;draw()};
  item.onfocus=draw;item.onblur=()=>setTimeout(()=>{if(document.activeElement!==item&&sugg.previousSibling===item.parentNode)sugg.remove()},200);
  onEnter(item,()=>{
    if(it.item!=='')return go(box('qty'));
    if(!item.value.trim())return postNow.focus();
    const first=sugg.querySelector('button');first?first.click():say('No item found');
  });
  const next=()=>{const r=row.nextSibling;if(r)go(r.querySelector('input'))};
  for(const f of ['qty','rate','gst','disc']){
    box(f).oninput=()=>{it[f]=box(f).value;touch();amount()};
    onEnter(box(f),()=>{
      if(!(num(it.qty)>0))return go(box('qty'));
      if(!(num(it.rate)>0))return go(box('rate'));
      if(String(it.gst??'')==='')return go(box('gst'));
      next();
    });
  }
  row.querySelector('button').onclick=()=>{const i=S.items.indexOf(it);if(i>=0)S.items.splice(i,1);if(row===grid.lastChild)return list();row.remove();showTotal()};
  if(it.item===undefined)it.item='';
  grid.append(row);amount();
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
list=function(){grid.innerHTML='';S.items.forEach(addRow);addRow();showTotal()};
const prune=()=>{const n=S.items.length;S.items=S.items.filter(used);return n};
const preview=$('gen').onclick;$('gen').onclick=()=>{prune();preview();if(step!==4)list()};
for(const id of ['freight','fgst'])$(id).addEventListener('input',showTotal);
const scanned=window.onScan;window.onScan=c=>{
  $('item').value='';scanned(c);if($('item').value==='')return;
  const k=$('item').value,blank=grid.lastChild.querySelector('input');$('item').value='';
  blank.value=parseItems(cfg.items)[num(k)].name;blank.oninput();blank.value=parseItems(cfg.items)[num(k)].name;
  const first=sugg.querySelector('button');if(first)first.click();
};
