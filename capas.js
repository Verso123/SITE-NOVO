import {esc} from "./ui-utils.js";
const PLACEHOLDER='./cover-placeholder.png';
const RAWG_PROXY='https://meus-jogos-api.luanfx18.workers.dev/';
const cache=new Map(), waiting=[];
let inFlight=0;
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const e of entries) if(e.isIntersecting){observer.unobserve(e.target);loadCover(e.target);}
},{rootMargin:'220px'}):null;

export function coverURL(value){
  const s=String(value??'').trim();
  if(/^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(s)&&s.length<3000000)return s.replace(/\s/g,'');
  try{
    const u=new URL(s.startsWith('//')?'https:'+s:s);
    if(u.protocol==='http:')u.protocol='https:';
    if(u.protocol!=='https:'||u.username||u.password)return '';
    return u.href;
  }catch{return '';}
}
export function coverCandidates(value){
  const url=coverURL(value);
  if(!url)return [];
  // Use URLs reais e preserve a original como fallback; não aceita SVG de dados.
  let small=url.replace(/^(https:\/\/media\.rawg\.io\/media\/)(?!resize|crop)/,'$1resize/420/-/')
    .replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d)/,'$1w_240,c_limit,q_auto,f_auto/');
  return [...new Set([small,url])];
}
const normalized=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function exactCover(results,name,rawgId,release){
  const list=Array.isArray(results)?results:[];
  if(rawgId){
    const exact=list.find(r=>String(r.id)===String(rawgId));
    return exact?coverURL(exact.imagem||exact.background_image):'';
  }
  let match=list.filter(r=>normalized(r.nome||r.name)===normalized(name));
  if(release && match.length>1){
    match=match.filter(r=>String(r.lancamento||r.released||'')===String(release));
  }
  return match.length===1?coverURL(match[0].imagem||match[0].background_image):'';
}
function queued(fn){
  return new Promise(resolve=>{
    waiting.push({fn,resolve});
    pump();
  });
}
function pump(){
  while(inFlight<3&&waiting.length){
    const item=waiting.shift();inFlight++;
    Promise.resolve().then(item.fn).then(item.resolve,()=>item.resolve('')).finally(()=>{inFlight--;pump();});
  }
}
function lookup(name,id,release){
  if(!name||name.length<2||name.length>180)return Promise.resolve('');
  const key=JSON.stringify([normalized(name),id||'',release||'']);
  if(cache.has(key))return cache.get(key);
  const promise=queued(async()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch(RAWG_PROXY+'?search='+encodeURIComponent(name),{headers:{Accept:'application/json'},signal:controller.signal});
      if(!response.ok)return '';
      const data=await response.json();
      return exactCover(data.resultados||data.results,name,id,release);
    }catch{return '';}finally{clearTimeout(timer);}
  });
  cache.set(key,promise);return promise;
}
export function coverMarkup(game){
  return `<img class="game-cover" src="${PLACEHOLDER}" alt="Capa de ${esc(game.nome||'jogo')}" data-cover="${esc(coverURL(game.imagem||''))}" data-game="${esc(game.nome||'')}" data-rawg="${esc(game.rawgId||'')}" data-release="${esc(game.rawgReleased||'')}" decoding="async">`;
}
function tryImage(img,url){
  return new Promise(resolve=>{
    let settled=false;
    const done=ok=>{if(settled)return;settled=true;clearTimeout(timer);img.removeEventListener('load',loaded);img.removeEventListener('error',failed);resolve(ok);};
    const loaded=()=>done(img.naturalWidth>0);
    const failed=()=>done(false);
    const timer=setTimeout(()=>done(false),9000);
    img.addEventListener('load',loaded);img.addEventListener('error',failed);
    img.src=url;
    // Browsers may already have completed a cached load.
    if(img.complete&&img.naturalWidth>0)done(true);
  });
}
async function loadCover(img){
  if(!img.isConnected)return;
  for(const url of coverCandidates(img.dataset.cover)){
    if(await tryImage(img,url)){img.classList.remove('no-cover');return;}
    if(!img.isConnected)return;
  }
  img.classList.add('no-cover');img.src=PLACEHOLDER;
  const found=await lookup(img.dataset.game,img.dataset.rawg,img.dataset.release);
  if(found&&img.isConnected){
    for(const url of coverCandidates(found)){
      if(await tryImage(img,url)){img.classList.remove('no-cover');return;}
      if(!img.isConnected)return;
    }
  }
  if(img.isConnected)img.src=PLACEHOLDER;
}
export function wireCovers(root=document){
  root.querySelectorAll('img.game-cover:not([data-cover-wired])').forEach(img=>{
    img.dataset.coverWired='true';
    if(observer)observer.observe(img); else loadCover(img);
  });
}
