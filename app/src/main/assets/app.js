const $=id=>document.getElementById(id);
const FIELDS=[['tally','Tally URL','http://192.168.1.10:9000'],['company','Company name (exact)',''],['state','Company state','Uttar Pradesh'],
['gemini','Gemini API key (ya neeche Ollama)',''],['model','Gemini model','gemini-3.5-flash-lite'],['ollama','Ollama URL (key khali ho to)','http://192.168.1.10:11434'],['omodel','Ollama model','qwen2.5:7b'],
['lang','Voice language','hi-IN'],['parties','Parties: Name | State | alias (har line ek)',''],['items','Stock: Name | Unit | GST% | alias',''],
['sales','Sales ledger','Sales Account'],['purchase','Purchase ledger','Purchase Account'],['salesRet','Sales Return ledger','Sales Return'],['purRet','Purchase Return ledger','Purchase Return'],
['outCGST','Output CGST','Output CGST'],['outSGST','Output SGST','Output SGST'],['outIGST','Output IGST','Output IGST'],['inCGST','Input CGST','Input CGST'],['inSGST','Input SGST','Input SGST'],['inIGST','Input IGST','Input IGST'],
['godown','Godown','Main Location'],['billwise','Party bill-wise on hai? (yes / khali)','yes']];
const load=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(e){return f}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
let cfg=Object.fromEntries(FIELDS.map(f=>[f[0],f[2]]));Object.assign(cfg,load('cfg',{}));
let transcript='',busy=false,seq=0;const waiting={};
const http=(url,headers,body)=>new Promise(res=>{waiting[++seq]=res;Android.post(seq,url,JSON.stringify(headers),body)});
window.onHttp=(id,status,text,sent)=>{waiting[id]({status,text,sent});delete waiting[id]};
window.onSpeech=t=>{$('cmd').value=t;reset()};
window.onSpeechError=()=>say('Phone mein Google speech service nahi mili. Type karein.');
const say=m=>$('msg').textContent=m;
function log(e){const l=load('log',[]);l.unshift({time:new Date().toISOString(),...e});store('log',l.slice(0,100))}
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
function opts(sel,list,val){sel.innerHTML='';[['','-- chuno --'],...list].forEach(([v,n])=>sel.add(new Option(n,v)));sel.value=val}
const names=a=>a.map((m,i)=>[String(i),m.name]);
function addItem(it={}){
  const stock=parseItems(cfg.items),idx=it.name?match(it.name,stock):-1,d=document.createElement('div');d.className='card item';
  d.innerHTML='<small></small><select class="it"></select>Qty<input class="q" type="number" step="any">Rate (bina GST)<input class="r" type="number" step="any">GST %<input class="g" type="number" step="any"><button>Item hatayein</button>';
  const q=c=>d.querySelector(c);q('small').textContent=it.name?'Suna: '+it.name:'';
  opts(q('.it'),names(stock),idx<0?'':String(idx));q('.q').value=it.qty??'';q('.r').value=it.rate??'';
  q('.g').value=it.gst_percent??(stock[idx]?.gst??'');
  q('.it').onchange=()=>{const m=stock[q('.it').value];if(m&&!q('.g').value)q('.g').value=m.gst;refresh()};
  q('button').onclick=()=>{d.remove();refresh()};$('items').append(d);
}
const draft=()=>({type:$('type').value,party:$('party').value,date:$('date').value,ref:$('ref').value.trim(),refDate:$('refDate').value,narration:transcript,
  items:[...document.querySelectorAll('.item')].map(d=>({item:d.querySelector('.it').value,qty:d.querySelector('.q').value,rate:d.querySelector('.r').value,gst:d.querySelector('.g').value}))});
function refresh(){
  const c=compute(draft(),cfg);$('err').textContent=c.errors.join(' • ');
  $('sum').textContent=c.items.map(i=>`${i.name}  ${i.qty} x ${i.rate} = ${i.amount.toFixed(2)}`).join('\n')+`\nSubtotal: ${c.subtotal.toFixed(2)}\n`+Object.entries(c.taxes).map(([k,v])=>`${k}: ${v.toFixed(2)}\n`).join('')+`TOTAL: ${c.total.toFixed(2)}`;
  $('send').disabled=busy||c.errors.length>0;return c;
}
function reset(){$('form').hidden=true;$('items').innerHTML='';say('')}
async function understand(){
  const text=$('cmd').value.trim();if(!text)return say('Pehle command bolein ya likhein');
  reset();transcript=text;$('go').disabled=true;say('Samajh raha hoon...');
  const prompt=`Convert this Hindi/Hinglish accounting command to JSON only. Today is ${today()}.
{"voucher_type":"Sales|Purchase|Debit Note|Credit Note|Unclear","party_name":"","date":"YYYY-MM-DD","ref_number":"","ref_date":"","items":[{"name":"","qty":null,"rate":null,"gst_percent":null}]}
becho=Sales, kharido=Purchase, customer return=Credit Note, supplier ko wapas=Debit Note. Never guess: not spoken means null or "". rate is per unit. ref_number is the bill number. Names in Roman letters.
Command: ${text}`;
  try{
    const g=cfg.gemini.trim();
    const res=g?await http(`https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`,{'Content-Type':'application/json','x-goog-api-key':g},JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}}))
      :await http(cfg.ollama.replace(/\/$/,'')+'/api/generate',{'Content-Type':'application/json'},JSON.stringify({model:cfg.omodel,prompt,stream:false,format:'json'}));
    if(res.status!==200)throw new Error(`AI error ${res.status}: ${res.text.slice(0,200)}`);
    const o=JSON.parse(res.text),p=JSON.parse(g?o.candidates[0].content.parts[0].text:o.response);
    log({status:'PARSED',transcript,parsed:p});
    opts($('type'),TYPES.map(t=>[t,t]),TYPES.includes(p.voucher_type)?p.voucher_type:'');
    const pi=match(p.party_name,parseParties(cfg.parties));opts($('party'),names(parseParties(cfg.parties)),pi<0?'':String(pi));
    $('date').value=p.date||today();$('ref').value=p.ref_number||'';$('refDate').value=p.ref_date||'';
    (Array.isArray(p.items)&&p.items.length?p.items:[{}]).forEach(addItem);
    $('form').hidden=false;say('Suna party: '+(p.party_name||'-')+'. Neeche sab check karein.');refresh();
  }catch(e){say(e.message);log({status:'ERROR',transcript,error:e.message})}
  $('go').disabled=false;
}
async function send(){
  if(busy)return;const d=draft(),c=refresh();if(c.errors.length)return;
  const key=[cfg.company,d.type,c.party.name,d.ref,d.date,c.total].join('|');
  const dup=load('sent',[]).includes(key)?'⚠ Aisa hi voucher pehle bheja ja chuka hai!\n':'';
  if(!confirm(`${dup}${d.type}\nParty: ${c.party.name}\nDate: ${d.date}\n${$('sum').textContent}\n\nPost karein?`))return log({status:'CANCELLED',transcript});
  busy=true;$('send').disabled=true;say('Tally ko bhej raha hoon...');
  const xml=buildXml(d,c,{...cfg,billwise:cfg.billwise.trim().toLowerCase()==='yes'});
  const res=await http(cfg.tally,{'Content-Type':'text/xml; charset=utf-8'},xml);
  const st=tallyStatus(res.status,res.text,res.sent);
  log({status:st,transcript,xml,response:res.text});busy=false;
  if(st!=='FAILED')store('sent',[key,...load('sent',[])].slice(0,500));
  if(st==='SUCCESS'){reset();$('cmd').value='';say('✅ Voucher ban gaya')}
  else if(st==='UNKNOWN'){reset();say('⚠ Jawab nahi aaya. Dobara bhejne se PEHLE Tally Day Book check karein.')}
  else{refresh();say('❌ Post nahi hua: '+res.text.slice(0,300))}
}
$('fields').innerHTML=FIELDS.map(f=>`${f[1]}${['parties','items'].includes(f[0])?`<textarea rows="4" id="s_${f[0]}"></textarea>`:`<input id="s_${f[0]}" ${f[0]==='gemini'?'type="password"':''}>`}`).join('');
FIELDS.forEach(f=>$('s_'+f[0]).value=cfg[f[0]]);
$('save').onclick=()=>{FIELDS.forEach(f=>cfg[f[0]]=$('s_'+f[0]).value.trim());store('cfg',cfg);reset();say('Settings save ho gayi')};
$('test').onclick=async()=>{say('Test...');const r=await http($('s_tally').value.trim(),{'Content-Type':'text/xml'},'');say(r.status?'Tally se connection ho gaya':'Connect nahi hua: '+r.text)};
$('mic').onclick=()=>Android.listen(cfg.lang);$('go').onclick=understand;$('send').onclick=send;$('cancel').onclick=reset;
$('add').onclick=()=>{addItem();refresh()};$('cmd').oninput=reset;
$('form').oninput=refresh;$('form').onchange=refresh;
$('showlog').onclick=()=>$('log').value=JSON.stringify(load('log',[]),null,1);
if(!cfg.company)$('set').open=true;
