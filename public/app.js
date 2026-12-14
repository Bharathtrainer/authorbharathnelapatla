const $=id=>document.getElementById(id);
const BOOKS=[
 {id:'book1',title:'THE ANSWER IS YES',subtitle:'A Long Story',description:'A childhood of questions, discoveries and beginnings.',symbol:'☀',c1:'#f2d69e',c2:'#d7a489',status:'Reading edition'},
 {id:'book2',title:'UNKNOWN TO KNOWN',subtitle:'A Long Story Continues...',description:'From uncertainty to the doors of engineering college.',symbol:'✦',c1:'#dfd9a9',c2:'#a1baaa',status:'Reading edition'},
 {id:'book3',title:'LIGHTS, CAMERA AND ENGINEERING',subtitle:'A Long Story Continues...',description:'College, cinema, industrial journeys and teaching.',symbol:'⚙',c1:'#e8c6ae',c2:'#b4b7c1',status:'Editorial review draft'},
 {id:'book4',title:'KANNE SAAMI',subtitle:'A Journey to Ayyappa',description:'A spiritual journey of devotion and personal discovery.',symbol:'❀',c1:'#e8ce91',c2:'#c6a57f',status:'Reading edition'}
];
const progressKey=id=>'bn-reader-page-'+id;
let fallbackUrl=null, activeIndex=0;
let db=null, flip=null, pdf=null, pages=[], book=null, job=0, zoom=1, pdfjs=null;
const running=new Map();
function notice(message){const e=$('loginError');e.textContent=message;}
async function request(url,opts={}){
 const r=await fetch(url,{credentials:'same-origin',...opts,headers:{'Content-Type':'application/json',...(opts.headers||{})}});
 if(!r.ok){let m='Request failed';try{m=(await r.json()).error||m;}catch{}throw Error(m);}
 return r.json();
}
function visible(id){$('login').classList.toggle('hidden',id!=='login');$('site').classList.toggle('hidden',id==='login');}
async function start(){
 try{const s=await request('/api/session');visible(s.authenticated?'site':'login');if(s.authenticated)await showShelf();}
 catch{visible('login');}
}
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();notice('');
 try{await request('/api/login',{method:'POST',body:JSON.stringify({password:$('password').value})});$('password').value='';visible('site');await showShelf();}
 catch(err){notice(err.message);}
});
$('lock').addEventListener('click',async()=>{try{await request('/api/logout',{method:'POST'});}catch{}closeBook();visible('login');});
function storage(){
 if(db)return Promise.resolve(db);
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open('bharath-private-books-v1',1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('pdfs'))r.result.createObjectStore('pdfs');};
  r.onerror=()=>reject(r.error||Error('Browser storage unavailable'));
  r.onsuccess=()=>{db=r.result;resolve(db);};
 });
}
async function stored(id){
 const d=await storage();
 return new Promise((resolve,reject)=>{const t=d.transaction('pdfs','readonly').objectStore('pdfs').get(id);t.onsuccess=()=>resolve(t.result||null);t.onerror=()=>reject(t.error);});
}
async function save(id,file){
 const d=await storage();
 return new Promise((resolve,reject)=>{const tx=d.transaction('pdfs','readwrite');tx.objectStore('pdfs').put(file,id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||Error('Not enough browser storage'));});
}
async function showShelf(){
 closeBook();$('shelf').classList.remove('hidden');$('reader').classList.add('hidden');
 const grid=$('books');grid.textContent='';
 for(let n=0;n<BOOKS.length;n++){
  const b=BOOKS[n], loaded=await stored(b.id).catch(()=>null);
  const a=document.createElement('article');a.className='book-card';
  const art=document.createElement('div');art.className='book-art';art.style.setProperty('--c1',b.c1);art.style.setProperty('--c2',b.c2);
  const vol=document.createElement('span');vol.className='vol';vol.textContent='BOOK 0'+(n+1);
  const head=document.createElement('h3');head.textContent=b.title;const sym=document.createElement('span');sym.className='symbol';sym.textContent=b.symbol;
  const auth=document.createElement('span');auth.className='author';auth.textContent='Bharath Nelapatla';
  art.append(vol,head,sym,auth);
  const detail=document.createElement('div');detail.className='card-details';
  const h=document.createElement('h4');h.textContent=b.title;
  const d=document.createElement('p');d.className='desc';d.textContent=b.description;
  const meta=document.createElement('div');meta.className='card-meta';
  const m1=document.createElement('span');m1.textContent=loaded?'PDF saved on this device':'PDF not yet imported';
  const m2=document.createElement('span');m2.textContent=b.id==='book3'?'REVIEW DRAFT':'VOLUME '+(n+1);
  meta.append(m1,m2);
  const buttons=document.createElement('div');buttons.className='card-actions';
  const read=document.createElement('button');read.className='read';read.textContent=loaded?'Read now →':'Import to read';
  const imp=document.createElement('button');imp.className='import';imp.textContent=loaded?'Replace PDF':'Import PDF';
  read.addEventListener('click',()=>loaded?openBook(b):pickFile(b.id));
  imp.addEventListener('click',()=>pickFile(b.id));
  buttons.append(read,imp);detail.append(h,d,meta,buttons);a.append(art,detail);grid.append(a);
 }
}
function pickFile(id){const input=$('pdfInput');input.dataset.book=id;input.value='';input.click();}
$('pdfInput').addEventListener('change',async e=>{
 const f=e.target.files?.[0],id=e.target.dataset.book;if(!f||!id)return;
 if(!f.name.toLowerCase().endsWith('.pdf') || f.size>150*1024*1024){alert('Choose a PDF smaller than 150 MB.');return;}
 try{await save(id,f);await showShelf();const b=BOOKS.find(x=>x.id===id);if(b)await openBook(b);}
 catch(err){alert('Could not store this PDF: '+err.message);}
});
function closeBook(){
 job++;running.clear();if(fallbackUrl){URL.revokeObjectURL(fallbackUrl);fallbackUrl=null;} flip=null; activeIndex=0;
 try{pdf?.destroy();}catch{}pdf=null;pages=[];book=null;
 $('flip').replaceChildren();$('flip').style.transform='scale(1)';zoom=1;$('zoomLabel').textContent='100%';
}
$('back').addEventListener('click',showShelf);
$('replacePdf').addEventListener('click',()=>{if(book)pickFile(book.id);});
async function getPdfJs(){
 if(!pdfjs){pdfjs=await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';}
 return pdfjs;
}
async function drawPage(i,token){
 if(i<0||!pdf||i>=pages.length||pages[i].firstChild||running.has(i))return running.get(i);
 const work=(async()=>{
  const p=await pdf.getPage(i+1);if(token!==job)return;
  const original=p.getViewport({scale:1}),view=p.getViewport({scale:Math.min(2,740/original.width)});
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
  await p.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:view}).promise;
  if(token!==job)return;pages[i].appendChild(canvas);
 })();
 running.set(i,work);
 try{await work;}finally{running.delete(i);}
}
async function near(index,token){
 const indices=[];for(let k=Math.max(0,index-3);k<Math.min(pages.length,index+7);k++)indices.push(k);
 await Promise.all(indices.map(k=>drawPage(k,token)));
 if(token!==job)return;
 for(let k=0;k<pages.length;k++)if(Math.abs(k-index)>11){const c=pages[k].querySelector('canvas');if(c)c.remove();}
}
function pageChanged(index){
 if(!pdf||!book)return;
 $('currentPage').textContent=index+1;
 $('totalPages').textContent=pdf.numPages;
 $('prev').disabled=index===0;
 $('next').disabled=index>=pdf.numPages-1;
 localStorage.setItem(progressKey(book.id),String(index+1));
 near(index,job).catch(console.error);
}
async function openBook(b){
 closeBook();book=b;$('shelf').classList.add('hidden');$('reader').classList.remove('hidden');
 $('readerTitle').textContent=b.title;$('readerSubtitle').textContent=b.subtitle.toUpperCase();
 $('loading').classList.remove('hidden');$('loading').innerHTML='<span class="spinner"></span><p>Preparing the pages…</p>';
 $('currentPage').textContent='1';$('totalPages').textContent='—';
 const token=++job;
 try{
  const blob=await stored(b.id);if(!blob)throw Error('No PDF imported for this book.');
  fallbackUrl=URL.createObjectURL(blob); const lib=await getPdfJs();if(token!==job)return;
  pdf=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
  if(token!==job)return;
  pages=Array.from({length:pdf.numPages},(_,i)=>{
   const div=document.createElement('div');div.className='page';div.dataset.density='soft';
   div.setAttribute('aria-label','Page '+(i+1));return div;
  });
  const saved=Math.max(0,Math.min(pdf.numPages-1,Number(localStorage.getItem(progressKey(b.id))||1)-1));
  await drawPage(saved,token);if(token!==job)return;
  activeIndex=saved;
  await displayPage(saved);
  $('loading').classList.add('hidden');
 }catch(err){if(token===job){
  $('loading').classList.add('hidden');
  const host=$('flip');host.replaceChildren();
  const msg=document.createElement('p');msg.textContent='Animated reader unavailable: '+err.message;host.append(msg);
  if(fallbackUrl){const link=document.createElement('a');link.href=fallbackUrl;link.target='_blank';link.rel='noopener';link.textContent='Open PDF in browser reader';host.append(link);}
 }}
}
async function displayPage(i){
 if(!pdf||!book)return;
 const token=job;activeIndex=Math.max(0,Math.min(pdf.numPages-1,i));
 const index=activeIndex;
 await drawPage(index,token);
 if(token!==job||index!==activeIndex)return;
 const host=$('flip');host.replaceChildren(pages[index]);
 pages[index].animate([{opacity:.45,transform:'perspective(1200px) rotateY(-12deg)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'});
 $('currentPage').textContent=index+1;$('totalPages').textContent=pdf.numPages;
 $('prev').disabled=index===0;$('next').disabled=index===pdf.numPages-1;
 localStorage.setItem(progressKey(book.id),String(index+1));
}
function move(delta){displayPage(activeIndex+delta).catch(err=>{alert(err.message);});}
$('prev').addEventListener('click',()=>move(-1));
$('next').addEventListener('click',()=>move(1));

function changeZoom(d){zoom=Math.min(1.35,Math.max(.7,Math.round((zoom+d)*100)/100));$('flip').style.transform='scale('+zoom+')';$('zoomLabel').textContent=Math.round(zoom*100)+'%';}
$('zoomIn').addEventListener('click',()=>changeZoom(.1));$('zoomOut').addEventListener('click',()=>changeZoom(-.1));
$('fullscreen').addEventListener('click',async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();else await $('reader').requestFullscreen?.();
});
document.addEventListener('keydown',e=>{
 if($('reader').classList.contains('hidden')||e.target.closest('input,textarea'))return;
 if(e.key==='ArrowRight')move(1);else if(e.key==='ArrowLeft')move(-1);
});
start();
