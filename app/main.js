import {tokens,difficult,dailyName,memoizeRequest} from './learning.js';
import {readCSV} from './csv.js';
import {words} from './words.js';
import * as pdfjs from './pdf/pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc='./pdf/pdf.worker.min.mjs';
const $=id=>document.getElementById(id);
function node(tag,text='',cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;return n}
function btn(label,fn,primary=false){const b=node('button',label,primary?'primary':'');b.onclick=()=>Promise.resolve().then(fn).catch(e=>say(e.message));return b}
let timer;
function say(t){$('toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',3500)}
function dialog(title,...children){$('dialogTitle').textContent=title;$('dialogBody').replaceChildren(...children);if(!document.querySelector('dialog').open)document.querySelector('dialog').showModal()}
$('close').onclick=()=>document.querySelector('dialog').close();
const defaults={cards:[],log:[],marks:[],hidden:[],books:{},settings:{theme:'paper',size:100,spacing:1.8,mode:'original',online:false,goal:10,speed:1,readerToolsCollapsed:false}};
const profileDB=await new Promise((resolve,reject)=>{
 const req=indexedDB.open('LeafStudy-profile',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('state');
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
});
function profile(value){
 return new Promise((ok,no)=>{const tx=profileDB.transaction('state',value?'readwrite':'readonly');
 const store=tx.objectStore('state'),r=value?store.put(value,'profile'):store.get('profile');
 tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=()=>no(tx.error)});
}
let data=await profile()||JSON.parse(localStorage.getItem('leaf.v1')||JSON.stringify(defaults));
data.settings={palette:'graphite',font:'system',align:'left',measure:'76',layout:'paged',...defaults.settings,...data.settings};
data.daily??=[];
function ensureDay(){const d=dailyName();if(!data.daily.includes(d)){data.daily.push(d);save();return true}return false}

const settings=()=>data.settings;
function save(){return profile(data).catch(e=>say('Không thể lưu hồ sơ: '+e.message))}
function norm(s){return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[1-5]/g,'').replace(/\s+/g,' ').trim()}
function matches(q){const hits=words.filter(w=>norm(w.term)===norm(q));for(const card of data.cards){if(norm(card.term)===norm(q)&&!hits.some(w=>w.meaning===card.meaning))hits.push({term:card.term,meaning:card.meaning,language:card.lang})}return hits}
function fmt(d){return new Date(d).toLocaleDateString('vi-VN')}
let tab='home',doc=null,book='',pg=1,renderId=0,fileId=0,db;
const names={home:'Hôm nay',reader:'Đọc PDF',lookup:'Tra từ',cards:'Bộ từ',review:'Ôn tập',prefs:'Cài đặt'};
for(const [id,label] of Object.entries(names))document.querySelector('nav').append(btn(label,()=>go(id)));
function go(id){tab=id;hide();for(const k in names)$(k).hidden=k!==id;document.querySelector('h1').textContent=names[id];[...document.querySelector('nav').children].forEach((b,i)=>b.classList.toggle('active',Object.keys(names)[i]===id));applyReaderTools();({home,lookup,reader,review,cards,prefs}[id])()}
function due(){return data.cards.filter(c=>c.due<=Date.now()).sort((a,b)=>a.due-b.due)}
function home(){const hero=node('div','','hero');hero.append(node('h2',due().length+' thẻ đến lượt ôn'),node('p','Đã ôn '+data.log.filter(r=>fmt(r.time)===fmt(Date.now())).length+' / '+settings().goal+' lượt hôm nay.'),btn('Bắt đầu ôn',()=>go('review'),true));const grid=node('div','','grid');for(const [title,hint,id] of [['Đọc tài liệu','Chọn một cụm từ ngay trên trang PDF để tra và lưu.','reader'],['Tra từ nhanh','Tra tiếng Anh, chữ Hán hoặc pinyin.','lookup']]){const a=node('article');a.append(node('h3',title),node('p',hint),btn('Mở '+title.toLowerCase(),()=>go(id)));grid.append(a)}const p=node('article');p.append(node('h3','Bảy ngày qua'));for(const lang of ['EN','ZH'])p.append(node('p',lang+' · '+data.log.filter(r=>r.lang===lang&&Date.now()-r.time<7*86400000).length+' lượt ôn'));$('home').replaceChildren(hero,grid,p)}
function langOf(q){return /\p{Script=Han}/u.test(q)?'ZH':'EN'}
function speak(text,lang){const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith(lang==='ZH'?'zh':'en'));if(!voice)return say('Hãy cài giọng English hoặc Chinese trong Windows Settings → Speech.');speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.rate=Number(settings().speed);speechSynthesis.speak(u)}
window.speechSynthesis?.getVoices();
function storeCard(term,meaning,example='',deck=dailyName()){if(!meaning)return;ensureDay();const old=data.cards.find(c=>c.term===term&&c.meaning===meaning&&c.deck===deck);if(old){if(example&&!old.examples.includes(example))old.examples.push(example)}else data.cards.push({id:crypto.randomUUID(),term,meaning,examples:example?[example]:[],deck,note:'',lang:langOf(term),due:0,days:0});save();say(old?'Đã có thẻ ghi nghĩa này':'Đã lưu vào bộ từ')}
function lookup(){const personal=data.cards.filter(c=>!words.some(w=>norm(w.term)===norm(c.term)&&w.meaning===c.meaning)).map(c=>({term:c.term,meaning:c.meaning,language:c.lang,pron:'',examples:c.examples.map(e=>[e,'']),personal:true}));const query=norm($('q').value),lang=$('language').value;const rows=[...words,...personal].filter(w=>(!lang||lang===w.language)&&(!query||[w.term,w.pron].some(s=>norm(s).replaceAll(' ','').includes(query.replaceAll(' ',''))))).sort((a,b)=>Number(norm(b.term)===query)-Number(norm(a.term)===query));$('results').replaceChildren();if(!rows.length)$('results').append(node('p','Chưa có mục từ trong gói offline.'),btn('Tra bản dịch trực tuyến',async()=>{const q=$('q').value.trim();const m=await translate(q);dialog(q,node('p',m),btn('Lưu bản dịch',()=>storeCard(q,m)))}));for(const w of rows){const a=node('article'),ex=node('p'),vi=node('p'),label=node('small','Ví dụ từ mẫu song ngữ · LeafStudy');if(w.personal)label.textContent='Từ bộ thẻ cá nhân';let idx=0;const show=()=>{ex.textContent=w.examples[idx]?.[0]||'';vi.textContent=w.examples[idx]?.[1]||''};show();const actions=node('div','','actions');actions.append(btn('Nghe',()=>speak(w.term,w.language)),btn('Câu khác',()=>{if(!w.examples.length)return say('Chưa lưu câu cho từ này.');idx=(idx+1)%w.examples.length;show()}),btn('Lưu thẻ',()=>storeCard(w.term,w.meaning,ex.textContent)),btn('Tạo câu AI',()=>aiExample(w)));a.append(node('h3',w.term+'  '+w.pron),node('p',w.meaning),label,ex,vi,actions);$('results').append(a)}}
$('q').oninput=$('language').onchange=lookup;
const translate=memoizeRequest(requestTranslation);
async function requestTranslation(q){if(!settings().online)throw Error('Bật dịch trực tuyến trong Cài đặt để tra ngoài gói.');if(new TextEncoder().encode(q).length>500)throw Error('Hãy chọn một cụm ngắn hơn (tối đa 500 byte).');const url=new URL('https://api.mymemory.translated.net/get');url.searchParams.set('q',q);url.searchParams.set('langpair',(langOf(q)==='ZH'?'zh-CN':'en')+'|vi');const r=await fetch(url,{signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||Number(j.responseStatus)!==200||!j.responseData?.translatedText)throw Error('Dịch vụ dịch chưa trả được kết quả.');return j.responseData.translatedText}
async function aiExample(w){if(aiRunning)return say('Đang xử lý một yêu cầu tạo câu.');if(!settings().model)return say('Nhập tên mô hình AI trong Cài đặt trước.');const topic=prompt('Tình huống và trình độ mong muốn','Giao tiếp hằng ngày, sơ cấp');if(!topic)return;say('Đang tạo câu…');const instruction=JSON.stringify({task:'Write one natural example using the exact term with the given Vietnamese meaning. Return JSON with sentence and Vietnamese translation (vi).',term:w.term,meaning:w.meaning,language:w.language,topic});
const key=JSON.stringify([settings().endpoint,settings().model,instruction]);
if(aiRunning)return say('Đang xử lý một yêu cầu tạo câu.');
aiRunning=true;let j;
try{j=await getExample(key,w,instruction)}finally{aiRunning=false}
if(!j)return;
if(data.hidden.includes(j.sentence))return say('Câu này đã bị ẩn. Hãy đổi tình huống.');
dialog('AI gợi ý · chưa biên tập',node('p',j.sentence),node('p',j.vi),btn('Lưu vào thẻ',()=>storeCard(w.term,w.meaning,j.sentence)),btn('Báo lỗi và ẩn',()=>{data.hidden.push(j.sentence);save();$('close').click()}))}
let aiRunning=false;
const getExample=memoizeRequest(async(_key,w,instruction)=>{let j;
if(settings().endpoint){
 const u=new URL(settings().endpoint);
 if(u.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(u.hostname))throw Error('Endpoint bên ngoài cần dùng HTTPS.');
 if(!['127.0.0.1','localhost'].includes(u.hostname)&&!confirm('Gửi từ, nghĩa và chủ đề đến '+u.host+' để tạo câu?'))return undefined;
 const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json',...(apiKey?{Authorization:'Bearer '+apiKey}:{})},body:JSON.stringify({model:settings().model,messages:[{role:'user',content:instruction}]}),signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw Error(({401:'Khóa API chưa hợp lệ.',403:'Dịch vụ từ chối truy cập. Kiểm tra quyền của khóa.',404:'Kiểm tra tên mô hình và endpoint.',429:'Đã chạm hạn mức của dịch vụ AI. Hãy dùng câu mẫu hoặc thử lại sau.'})[r.status]||'Dịch vụ AI trả mã '+r.status);const out=await r.json();j=JSON.parse(out.choices[0].message.content.replace(/^```(?:json)?|```$/g,'').trim());
}else{const r=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',body:JSON.stringify({model:settings().model,stream:false,format:'json',prompt:instruction}),signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error('Kiểm tra Ollama, tên mô hình và OLLAMA_ORIGINS.');j=JSON.parse((await r.json()).response)}
if(typeof j.sentence!=='string'||typeof j.vi!=='string'||!j.vi.trim()||!norm(j.sentence).includes(norm(w.term))||data.hidden.includes(j.sentence))throw Error('Câu tạo ra chưa đạt kiểm tra. Hãy dùng ví dụ trong gói.');return j;});
let deckFilter='',langFilter='';
function cards(){ensureDay();const box=$('cards');const toolbar=node('div','','bar'),ds=node('select'),ls=node('select');
ds.add(new Option('Tất cả bộ từ',''));for(const d of new Set([...data.daily].reverse().concat(data.cards.map(c=>c.deck))))ds.add(new Option(d,d));ds.value=deckFilter;ds.onchange=()=>{deckFilter=ds.value;cards()};
for(const [l,v] of [['Cả hai ngôn ngữ',''],['Tiếng Anh','EN'],['Tiếng Trung','ZH']])ls.add(new Option(l,v));ls.value=langFilter;ls.onchange=()=>{langFilter=ls.value;cards()};toolbar.append(ds,ls);
box.replaceChildren(btn('Bộ từ hôm nay · '+dailyName(),()=>{deckFilter=dailyName();cards()}),toolbar,node('p',data.cards.filter(c=>(!deckFilter||c.deck===deckFilter)&&(!langFilter||c.lang===langFilter)).length+' thẻ trong danh sách'));for(const c of data.cards.filter(c=>(!deckFilter||c.deck===deckFilter)&&(!langFilter||c.lang===langFilter))){const a=node('article');a.append(node('h3',c.term+' · '+c.meaning),node('small',c.deck+' · '+(c.due?'Ôn '+fmt(c.due):'Thẻ mới')),node('p',c.examples.join('\n')),node('p',c.note),btn('Sửa thẻ',()=>{const m=prompt('Nghĩa tiếng Việt',c.meaning);if(!m?.trim())return;const d=prompt('Tên bộ từ',c.deck),n=prompt('Ghi chú',c.note);if(d===null||n===null)return;c.meaning=m.trim();c.note=n;c.deck=d||c.deck;save();cards()}),btn('Xóa',()=>{if(confirm('Xóa thẻ này?')){data.cards=data.cards.filter(x=>x.id!==c.id);save();cards()}}));box.append(a)}}
function review(){const box=$('review'),c=due()[0];box.replaceChildren();if(!c){box.append(node('p','Bạn đã ôn hết thẻ đến hạn.'),btn('Tra và lưu từ mới',()=>go('lookup')));return}const a=node('article');box.append(a);const source=matches(c.term).find(w=>w.meaning===c.meaning);const clue=source?.examples?.[0]?.[0].replace(c.term,'_____');a.append(node('small',c.deck+' · '+due().length+' thẻ đến hạn'),node('h2',c.term));if(clue)a.append(btn('Luyện điền từ',()=>{const answer=prompt(clue);if(answer!==null)say(norm(answer)===norm(c.term)?'Chính xác':'Đáp án: '+c.term)}));const reveal=btn('Xem đáp án',()=>{reveal.remove();a.append(node('h3',c.meaning),node('p',c.examples[0]||''));for(const [i,label] of ['Quên','Khó','Nhớ','Dễ'].entries()){const days=[0,1,Math.max(2,Math.round(c.days*2)),Math.max(4,c.days*3)][i];a.append(btn(label+' · '+(days?days+' ngày':'10 phút'),()=>{if(!a.isConnected)return;c.days=days;c.due=Date.now()+(days*86400000||600000);data.log.push({id:c.id,time:Date.now(),lang:c.lang,grade:i});save();review()}))}});a.append(reveal)}
const openDB=indexedDB.open('leafstudy-files',1);openDB.onupgradeneeded=()=>openDB.result.createObjectStore('pdf');const ready=new Promise((ok,no)=>{openDB.onsuccess=()=>{db=openDB.result;ok()};openDB.onerror=()=>no(openDB.error)});
async function fileStore(key,blob){await ready;return new Promise((ok,no)=>{const tx=db.transaction('pdf',blob?'readwrite':'readonly');const os=tx.objectStore('pdf'),r=blob?os.put(blob,key):os.get(key);tx.oncomplete=()=>ok(r.result);tx.onerror=tx.onabort=()=>no(tx.error)})}
$('open').onclick=()=>$('file').click();$('file').onchange=async()=>{const f=$('file').files[0];$('file').value='';if(f)await loadBook(f)};
async function loadBook(blob,key){const ticket=++fileId;try{const bytes=await blob.arrayBuffer();const imported=!key;if(!key)key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');const task=pdfjs.getDocument({data:bytes,cMapUrl:'./pdf/cmaps/',cMapPacked:true,standardFontDataUrl:'./pdf/standard_fonts/',wasmUrl:'./pdf/wasm/',iccUrl:'./pdf/iccs/',isEvalSupported:false});task.onPassword=update=>{const p=prompt('Nhập mật khẩu PDF');if(p===null)task.destroy();else update(p)};const next=await task.promise;if(ticket!==fileId){await next.destroy();return}if(imported)await fileStore(key,blob);if(!data.books[key]){data.books[key]={name:blob.name||'PDF',page:1}}const old=doc;doc=next;book=key;pg=Math.min(doc.numPages,data.books[key].page);save();reader();if(old)old.destroy()}catch(e){say('Không mở được PDF: '+e.message)}}
function reader(){applyReaderTools();for(const id of ['mode','theme','size','spacing','layout','font','align','measure'])$(id).value=settings()[id];$('recent').replaceChildren(new Option('Tài liệu gần đây',''));for(const [key,b] of Object.entries(data.books))$('recent').add(new Option(b.name,key));$('recent').value=book;if(doc)render();else $('readerMsg').textContent='Mở tài liệu PDF trên máy để bắt đầu đọc.'}
function applyReaderTools(){const collapsed=!!settings().readerToolsCollapsed;$('readerTools').hidden=collapsed;const button=$('toggleReaderTools');button.hidden=tab!=='reader';button.textContent=collapsed?'☰ Hiện thanh công cụ':'⌃ Ẩn thanh công cụ';button.title=collapsed?'Hiện thanh công cụ':'Ẩn thanh công cụ';button.setAttribute('aria-expanded',String(!collapsed));document.body.classList.toggle('reader-tools-collapsed',tab==='reader'&&collapsed)}
$('toggleReaderTools').onclick=()=>{settings().readerToolsCollapsed=!settings().readerToolsCollapsed;applyReaderTools();save()}
$('recent').onchange=async()=>{const k=$('recent').value;if(k){const b=await fileStore(k);if(b)await loadBook(b,k);else say('Mở lại PDF gốc để đọc tài liệu.')}};
function setPage(n){if(!doc)return;pg=Math.max(1,Math.min(doc.numPages,Number(n)||1));data.books[book].page=pg;save();if(settings().layout==='scroll'&&jump(pg))return;render()}
$('prev').onclick=()=>setPage(pg-1);$('next').onclick=()=>setPage(pg+1);$('pageNo').onchange=()=>setPage(Math.floor($('pageNo').value));
for(const id of ['mode','theme','size','spacing','layout','font','align','measure'])$(id).onchange=()=>{settings()[id]=$(id).value;save();if(doc)render()};
let pageObserver,selected,scrollTimer;
const pageRoots=new Map();
function hide(){$('bubble').hidden=true;selected=null}
function syncPage(){
 $('pageNo').value=pg;$('total').textContent='/ '+doc.numPages;
 $('prev').disabled=pg===1;$('next').disabled=pg===doc.numPages;
}
function jump(number){
 const slot=$('sheet').querySelector('[data-page="'+number+'"]');
 if(!slot)return false;
 $('viewport').scrollTop+=slot.getBoundingClientRect().top-$('viewport').getBoundingClientRect().top-10;
 syncPage();return true;
}
function render(){
 const ticket=++renderId;hide();pageObserver?.disconnect();pageRoots.clear();
 const sheet=$('sheet'),continuous=settings().layout==='scroll';
 sheet.replaceChildren();sheet.className=continuous?'continuous':'';syncPage();
 for(const id of ['spacing','font','align','measure'])$(id).disabled=settings().mode==='original';
 $('readerMsg').textContent=continuous?'Cuộn để đọc tiếp.':'Dùng ← ↑ và → ↓ để chuyển trang.';
 const fragment=document.createDocumentFragment();
 for(let number=continuous?1:pg;number<=(continuous?doc.numPages:pg);number++){
  const slot=node('div','','page-slot');slot.dataset.page=number;slot.style.height='700px';fragment.append(slot);
 }
 sheet.append(fragment);
 if(!continuous){$('viewport').scrollTop=0;paintPage(sheet.firstChild,ticket);return}
 pageObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
   const slot=entry.target;if(!slot.isConnected)continue;
   if(entry.isIntersecting){if(!slot.dataset.paint)paintPage(slot,ticket)}
   else if(slot.dataset.paint){
    slot.style.height=slot.offsetHeight+'px';delete slot.dataset.paint;
    slot.replaceChildren();pageRoots.delete(Number(slot.dataset.page));
   }
  }
 },{root:$('viewport'),rootMargin:'700px 0px'});
 for(const slot of sheet.children)pageObserver.observe(slot);
 jump(pg);
}
async function paintPage(slot,ticket){
 const key=crypto.randomUUID(),number=Number(slot.dataset.page),s={...settings()};
 slot.dataset.paint=key;
 const live=()=>ticket===renderId&&slot.dataset.paint===key&&slot.isConnected;
 try{
  const page=await doc.getPage(number),text=await page.getTextContent();if(!live())return;
  const pageBox=node('div','','pdf-page '+s.theme),layer=node('div');
  const has=text.items.some(item=>item.str?.trim());
  if(s.mode==='flow'&&has){
   layer.className='flow';Object.assign(layer.style,{fontFamily:({system:'Segoe UI, sans-serif',serif:'Georgia, serif',mono:'Consolas, monospace'})[s.font],textAlign:s.align,maxWidth:s.measure+'ch',fontSize:(18*s.size/100)+'px',lineHeight:s.spacing,margin:'auto'});
   const items=text.items.filter(item=>item.str!==undefined);
   for(let i=0;i<items.length;i++){
    const item=items[i],next=items[i+1];layer.append(node('span',item.str));
    if(!item.hasEOL||!next)continue;
    const gap=Math.abs(item.transform[5]-next.transform[5]),h=Math.max(item.height,next.height,1);
    if(gap>h*1.6||!item.str.trim()){layer.append(node('br'),node('br'));continue}
    if(!/\s$|[\p{Script=Han}-]$/u.test(item.str)&&!/^\s|^\p{Script=Han}/u.test(next.str))layer.append(node('span',' ','flow-sep'));
   }
   pageBox.append(layer);
  }else{
   const base=page.getViewport({scale:1});
   const scale=Math.min(1100,Math.max(240,$('viewport').clientWidth-40))/base.width*s.size/100;
   const v=page.getViewport({scale}),canvas=node('canvas');
   const ratio=Math.min(devicePixelRatio||1,1.5,Math.sqrt(8000000/(v.width*v.height)));
   Object.assign(pageBox.style,{width:v.width+'px',height:v.height+'px'});pageBox.style.setProperty('--total-scale-factor',scale*page.userUnit);
   canvas.width=Math.ceil(v.width*ratio);canvas.height=Math.ceil(v.height*ratio);
   Object.assign(canvas.style,{width:v.width+'px',height:v.height+'px'});layer.className='textLayer';pageBox.append(canvas,layer);
   if(!has&&s.layout==='paged')$('readerMsg').textContent='Trang ảnh chưa có lớp chữ để chọn.';
   slot.replaceChildren(pageBox);
   await Promise.all([page.render({canvasContext:canvas.getContext('2d'),viewport:v,transform:[ratio,0,0,ratio,0,0]}).promise,new pdfjs.TextLayer({textContentSource:text,container:layer,viewport:v}).render()]);
   if(!live())return;
  }
  slot.replaceChildren(pageBox);slot.style.height='auto';
  const overlay=node('div','','overlay');pageBox.append(overlay);
  pageRoots.set(number,{layer,pageBox,overlay});drawMarks(number);
 }catch(err){if(live())slot.replaceChildren(node('p','Không hiển thị được trang '+number+' · '+err.message))}
}
function rangeFor(root,a,b){
 let pos=0,started=false;const r=document.createRange(),walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 while(walk.nextNode()){const n=walk.currentNode;if(n.parentElement.closest('.flow-sep'))continue;const end=pos+n.length;
  if(!started&&a<end){r.setStart(n,Math.max(0,a-pos));started=true}
  if(started&&b<=end){r.setEnd(n,b-pos);return r}pos=end;
 }return null;
}
function drawMarks(number){
 for(const [n,{layer,pageBox,overlay}] of pageRoots){
  if(number&&number!==n)continue;overlay.replaceChildren();const base=pageBox.getBoundingClientRect();
  for(const m of data.marks.filter(x=>x.book===book&&x.pg===n)){
   const r=rangeFor(layer,m.a,m.b);if(!r)continue;
   for(const rect of r.getClientRects()){const el=node('i');Object.assign(el.style,{background:m.color,left:rect.left-base.left+'px',top:rect.top-base.top+'px',width:rect.width+'px',height:rect.height+'px'});overlay.append(el)}
  }
 }
}
async function definition(term){
 const hits=matches(term);
 if(hits.length)return hits.map(h=>h.meaning).join(' • ');
 for(const w of words)for(const [line,vi] of w.examples)if(norm(line)===norm(term))return vi;
 return translate(term);
}
function canonicalLength(r){const copy=r.cloneContents();for(const sep of copy.querySelectorAll('.flow-sep'))sep.remove();return copy.textContent.length}
function popup(){
 const sel=getSelection();if(!sel.rangeCount||sel.isCollapsed)return;
 const r=sel.getRangeAt(0),el=r.startContainer.parentElement,slot=el?.closest('.page-slot');
 const page=Number(slot?.dataset.page),root=pageRoots.get(page)?.layer;
 if(!root||!$('sheet').contains(r.commonAncestorContainer))return;
 const txt=sel.toString().trim(),parts=tokens(txt);if(!parts.length)return;
 
 const segments=[];
 for(const [n,{layer}] of pageRoots){
  if(!r.intersectsNode(layer))continue;
  const part=r.cloneRange();
  if(!layer.contains(r.startContainer))part.setStart(layer,0);
  if(!layer.contains(r.endContainer))part.setEnd(layer,layer.childNodes.length);
  const pre=part.cloneRange();pre.selectNodeContents(layer);pre.setEnd(part.startContainer,part.startOffset);
  const a=canonicalLength(pre),b=a+canonicalLength(part);
  if(a<b)segments.push({a,b,term:part.toString().trim(),book,pg:n});
 }
 const snapshot={segments};selected=snapshot;
 const pop=$('bubble'),actions=node('div','','actions'),result=node('div','','translation'),tools=node('div','','actions');
 const single=parts.length===1;
 const doWork=fn=>async()=>{
  for(const b of actions.children)b.disabled=true;
  try{await fn()}catch(e){result.textContent=e.message}finally{for(const b of actions.children)b.disabled=false;position()}
 };
 function row(term,meaning){
  const line=node('div','','translated');line.append(node('span',term+' — '+meaning),btn('Lưu',()=>storeCard(term,meaning,txt===term?'':txt)));result.append(line);
 }
 actions.append(btn(single?'Dịch từ vựng':'Dịch cả câu',doWork(async()=>{
  result.textContent='Đang tra…';const m=await definition(single?parts[0]:txt);result.replaceChildren();row(single?parts[0]:txt,m);
 }),true));
 if(!single)actions.append(btn('Dịch các từ vựng khó trong câu',doWork(async()=>{
  const learned=data.cards.filter(c=>c.days>=4).map(c=>c.term).concat(settings().easyWords||[]);
  const terms=difficult(txt,learned);result.textContent=terms.length?'':'Đoạn này chỉ có từ cơ bản hoặc từ đã thuộc.';
  for(const term of terms){if(selected!==snapshot)return;
   try{row(term,await definition(term))}catch(e){result.append(node('p',term+' — '+e.message))}
  }
 })));
 tools.append(btn('Sao chép',async()=>{await navigator.clipboard.writeText(txt);say('Đã sao chép')}),btn('Lưu thủ công',()=>{const m=prompt('Nghĩa tiếng Việt');if(m)storeCard(txt,m)}));
 for(const [name,color] of [['Vàng','#f5ce31'],['Xanh','#72cc92'],['Hồng','#ff98ac']])tools.append(btn('Tô '+name.toLowerCase(),()=>{data.marks.push(...segments.map(m=>({...m,color})));save();getSelection().removeAllRanges();hide();drawMarks()}));
 tools.append(btn('Tìm trên mạng',()=>window.open('https://www.google.com/search?q='+encodeURIComponent(txt),'_blank','noopener')),btn('Đóng',hide));
 const rect=r.getBoundingClientRect();
 function position(){if(selected!==snapshot)return;pop.style.left=Math.min(Math.max(4,rect.left),innerWidth-pop.offsetWidth-6)+'px';pop.style.top=Math.max(4,Math.min(rect.bottom+7,innerHeight-pop.offsetHeight-8))+'px'}
 pop.replaceChildren(node('strong',txt.slice(0,160)),actions,result,tools);pop.hidden=false;position();
}
$('sheet').addEventListener('pointerup',()=>setTimeout(popup,15));$('sheet').addEventListener('keyup',popup);
document.addEventListener('pointerdown',e=>{if(!$('bubble').contains(e.target))hide()});
$('viewport').onscroll=()=>{
 hide();clearTimeout(scrollTimer);
 if(settings().layout==='scroll')scrollTimer=setTimeout(()=>{
  if(tab!=='reader'||!doc||settings().layout!=='scroll')return;
  const rect=$('viewport').getBoundingClientRect();
  const found=document.elementFromPoint(Math.min(innerWidth-8,rect.left+rect.width/2),rect.top+Math.min(100,rect.height/2))?.closest('.page-slot');
  if(found){pg=Number(found.dataset.page);syncPage();if(data.books[book].page!==pg){data.books[book].page=pg;save()}}
 },100);
};
document.addEventListener('keydown',e=>{
 if(tab!=='reader'||!doc||settings().layout==='scroll'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||e.target.closest('input,select,textarea,[contenteditable="true"]'))return;
 if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.key)){e.preventDefault();setPage(pg+(['ArrowUp','ArrowLeft'].includes(e.key)?-1:1))}
});
$('marks').onclick=()=>{const ms=data.marks.filter(m=>m.book===book);dialog('Đoạn đã tô',...(!ms.length?[node('p','Chưa có đoạn đã tô.')]:ms.map(m=>{const a=node('p');a.append(btn('Trang '+m.pg+' · '+m.term.slice(0,55),()=>{$('close').click();setPage(m.pg)}),btn('Bỏ tô',()=>{data.marks=data.marks.filter(x=>x!==m);save();drawMarks();$('marks').click()}));return a})))};
let apiKey='';
function applyShell(){
 document.body.dataset.palette=settings().palette;
 document.body.classList.toggle('collapsed',!!settings().collapsed);
 const action=settings().collapsed?'Hiện thanh bên':'Ẩn thanh bên';
 $('toggle').setAttribute('aria-label',action);$('toggle').title=action;
 $('toggle').setAttribute('aria-expanded',String(!settings().collapsed));
}
$('toggle').onclick=()=>{settings().collapsed=!settings().collapsed;applyShell();save();if(tab==='reader'&&doc)render()};
function prefs(){
 const p=$('prefs');p.replaceChildren();
 function section(title){const a=node('article','','setting-section');a.append(node('h2',title));p.append(a);return a}
 function field(box,title,control,hint=''){
  const label=node('label','','setting-row'),copy=node('span');copy.append(node('strong',title));if(hint)copy.append(node('small',hint));
  label.append(copy,control);box.append(label);return control;
 }
 function input(type,value){const el=node('input');el.type=type;el.value=value??'';return el}
 function select(entries,value){const el=node('select');for(const [v,l] of entries)el.add(new Option(l,v));el.value=value;return el}
 const appearance=section('Giao diện');
 const palette=select([['graphite','Than chì · VS Code'],['ocean','Xanh biển đêm'],['leaf','Lá sáng'],['linen','Giấy ấm']],settings().palette);
 field(appearance,'Bảng màu ứng dụng',palette);palette.onchange=()=>{settings().palette=palette.value;applyShell();save()};
 const navigation=input('checkbox','');navigation.checked=!settings().collapsed;
 field(appearance,'Hiện thanh điều hướng',navigation);navigation.onchange=()=>{settings().collapsed=!navigation.checked;applyShell();save()};
 const learning=section('Học tập'),goal=input('number',settings().goal);goal.min=1;goal.max=500;
 field(learning,'Mục tiêu ôn mỗi ngày',goal,'Số lượt ôn dùng để theo dõi tiến độ.');goal.onchange=()=>{if(!goal.value||!goal.reportValidity())return;settings().goal=Number(goal.value);save()};
 const rate=select([.5,.75,1,1.25,1.5,1.75,2].map(n=>[String(n),n+'×']),String(settings().speed));
 field(learning,'Tốc độ phát âm',rate);rate.onchange=()=>{settings().speed=Number(rate.value);save()};
 const familiar=node('textarea');familiar.rows=3;familiar.placeholder='Ví dụ: passport, 学习';familiar.value=(settings().easyWords||[]).join(', ');
 field(learning,'Từ bạn thấy dễ',familiar,'Các từ này sẽ được bỏ qua khi dịch từ khó. Phân cách bằng dấu phẩy hoặc xuống dòng.');
 familiar.onchange=()=>{settings().easyWords=[...new Set(familiar.value.split(/[,，\n]/).map(x=>x.trim().toLowerCase()).filter(Boolean))];save()};
 const services=section('Dịch thuật và AI');
 const online=input('checkbox','');online.checked=settings().online;
 field(services,'Dịch trực tuyến qua MyMemory',online,'Chỉ gửi nội dung sau khi bạn bấm dịch và từ điển trên máy chưa có nghĩa.');online.onchange=()=>{settings().online=online.checked;save()};
 const model=input('text',settings().model);model.placeholder='Ví dụ: qwen2.5:3b';
 const endpoint=input('url',settings().endpoint);endpoint.placeholder='https://…/v1/chat/completions';
 const key=input('password',apiKey);key.autocomplete='off';endpoint.addEventListener('input',()=>{key.value=''});
 field(services,'Tên mô hình AI',model);field(services,'Endpoint tương thích OpenAI',endpoint,'Để trống để dùng Ollama trên máy.');field(services,'Khóa API',key,'Chỉ giữ trong phiên hiện tại.');
 services.append(btn('Lưu kết nối AI',()=>{
  const value=endpoint.value.trim();if(value){const u=new URL(value);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('Endpoint cần HTTPS hoặc localhost.')}
  settings().endpoint=value.replace(/\/v1\/?$/,'/v1/chat/completions');settings().model=model.value.trim();apiKey=key.value;save();say('Đã lưu kết nối AI');
 },true));
 const storage=section('Dữ liệu học'),actions=node('div','','actions');actions.append(btn('Xuất bản sao JSON',()=>download(data)),btn('Khôi phục từ JSON',restore),btn('Nhập từ CSV',importCards));storage.append(actions);
}
function download(obj){const url=URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'})),link=node('a');link.href=url;link.download='LeafStudy-'+Date.now()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function restore(){const f=node('input');f.type='file';f.accept='.json';f.onchange=async()=>{try{const obj=JSON.parse(await f.files[0].text());if(!['cards','marks','log','hidden'].every(k=>Array.isArray(obj[k]))||!obj.settings||!obj.books||obj.cards.some(c=>typeof c.term!=='string'||typeof c.meaning!=='string'||!Array.isArray(c.examples)))throw Error('Cấu trúc bản sao không hợp lệ');if(!confirm('Khôi phục '+obj.cards.length+' thẻ và '+obj.marks.length+' dấu tô? Bản hiện tại sẽ được xuất trước.'))return;download(data);await profile(obj);location.reload()}catch(e){say(e.message)}};f.click()}
window.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();go('lookup');$('q').focus()}if(e.key==='Escape')hide()});applyShell();ensureDay();go('home');
function rollover(){if(ensureDay()&&tab==='cards')cards()}
setInterval(rollover,30000);window.addEventListener('focus',rollover);
setInterval(()=>fetch('./health.txt',{cache:'no-store'}).catch(()=>{}),30000);

function importCards(){
 const input=node('input');input.type='file';input.accept='.csv';
 input.onchange=async()=>{try{
 const rows=readCSV(await input.files[0].text()),head=rows.shift()||[];
 const ti=head.indexOf('term'),mi=head.indexOf('meaning'),di=head.indexOf('deck');
 if(ti<0||mi<0)throw Error('CSV cần hai cột term,meaning. Có thể thêm cột deck.');
 const good=[],bad=[],seen=new Set(data.cards.map(c=>JSON.stringify([c.term,c.meaning,c.deck])));let dup=0;
 rows.forEach((r,i)=>{if(!r[ti]||!r[mi]){bad.push(i+2);return}const entry=[r[ti],r[mi],r[di]||dailyName()],key=JSON.stringify(entry);if(seen.has(key)){dup++;return}seen.add(key);good.push(entry)});
 dialog('Xem trước CSV',node('p',good.length+' thẻ mới · '+dup+' dòng trùng'),node('p',bad.length?'Thiếu dữ liệu tại dòng '+bad.join(', '):'Các dòng đều đủ từ và nghĩa.'),node('p',good.slice(0,5).map(x=>x.slice(0,2).join(' — ')).join(' • ')),btn('Nhập thẻ',()=>{for(const [term,meaning,deck] of good)data.cards.push({id:crypto.randomUUID(),term,meaning,deck,examples:[],note:'',lang:langOf(term),due:0,days:0});save();$('close').click();go('cards')}));
 }catch(e){say(e.message)}};input.click();
}
new ResizeObserver(()=>{if(tab==='reader')drawMarks()}).observe($('sheet'));
