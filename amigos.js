import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {getFirestore,collection,doc,updateDoc,deleteDoc,addDoc,writeBatch,query,where,orderBy,startAt,endAt,limit,onSnapshot,getDocs,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import {pairKey,pairMembers,otherMember,nameKey,presence,timestampMS,validUid} from './social-core.js';
import {startSocialPresence} from './social-presence.js';
import {setAvatar} from './ui-utils.js';

const app=initializeApp({
  apiKey:'AIzaSyAaIxroCAMOvDxg5aLUr2P8jweygemm1uM',authDomain:'lista-de-jogos-f1874.firebaseapp.com',
  projectId:'lista-de-jogos-f1874',storageBucket:'lista-de-jogos-f1874.firebasestorage.app',
  messagingSenderId:'692334284655',appId:'1:692334284655:web:a55db647b5f8b39d00a29a'
});
const auth=getAuth(app),db=getFirestore(app);
startSocialPresence(auth,db);
const $=id=>document.getElementById(id);
const names={friends:'Meus amigos',requests:'Solicitações',find:'Encontrar jogadores',blocked:'Bloqueados'};
let me=null,tab='friends',pairs=new Map(),blocks=new Set(),profiles=new Map(),profileSubs=new Map();
let unsubPairs=null,unsubBlocks=null,unsubChat=null,pairsReady=false,blocksReady=false,chat=null,searchIds=[],searchSeq=0,searching=false,searched=false;
let feedbackTimer=null,chatSeq=0,inviteSeq=0;
const create=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
function feedback(text,error=false,persistent=false){
  clearTimeout(feedbackTimer);const box=$('feedback');box.hidden=!text;box.textContent=text;box.classList.toggle('error',error);
  if(text&&!persistent)feedbackTimer=setTimeout(()=>box.hidden=true,5500);
}
function readableError(e){
  if(e?.code==='permission-denied')return 'A operação não foi autorizada. Verifique as regras do Firebase, ou se o jogador bloqueou a interação.';
  if(e?.code==='unavailable')return 'Sem conexão com o servidor. Tente novamente.';
  return 'Não foi possível concluir. Tente novamente.';
}
const pairFor=uid=>me&&validUid(uid)&&uid!==me.uid?pairs.get(pairKey(me.uid,uid)):null;
const pairRef=uid=>doc(db,'socialPairs',pairKey(me.uid,uid));
const peerName=uid=>profiles.get(uid)?.nome||'Jogador';
const initials=n=>String(n||'J').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'J';
const ready=()=>!!me&&pairsReady&&blocksReady;
function person(uid){
  const p=profiles.get(uid)||{},row=create('div','person-head'),av=create('div','avatar'),meta=create('div','person-meta');
  setAvatar(av,p.fotoURL,initials(p.nome));
  const status=presence(p),label=create('div','status');
  label.append(create('i','dot '+status.color),create('span','',status.label));
  meta.append(create('div','person-name',peerName(uid)),label);row.append(av,meta);return row;
}
function button(label,cls,action){
  const b=create('button',cls,label);b.type='button';b.addEventListener('click',()=>action(b));return b;
}
function link(label,url){const a=create('a','',label);a.href=url;return a}
async function perform(btn,work,success){
  if(!ready()||btn.disabled)return;
  btn.disabled=true;
  try{await work();feedback(success);}
  catch(e){console.warn('Social:',e.code||e.message);feedback(readableError(e),true);}
  finally{btn.disabled=false;}
}
function addRequest(uid,btn){
  return perform(btn,async()=>{
    if(!validUid(uid)||uid===me.uid||pairFor(uid)||blocks.has(uid))throw new Error('Solicitação indisponível.');
    const threadId=doc(collection(db,'socialThreadTokens')).id,pid=pairKey(me.uid,uid),batch=writeBatch(db);
    batch.set(doc(db,'socialThreadTokens',threadId),{pairId:pid,createdAt:serverTimestamp()});
    batch.set(pairRef(uid),{members:pairMembers(me.uid,uid),requester:me.uid,recipient:uid,status:'pending',
      threadId,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    await batch.commit();
  },'Solicitação enviada.');
}
function accept(uid,btn){
  return perform(btn,async()=>{
    const p=pairFor(uid);if(!p||p.status!=='pending'||p.recipient!==me.uid)throw new Error('Solicitação indisponível.');
    await updateDoc(pairRef(uid),{status:'accepted',updatedAt:serverTimestamp()});
  },'Amizade aceita!');
}
function remove(uid,btn,question,label){
  if(question&&!confirm(question))return;
  return perform(btn,()=>deleteDoc(pairRef(uid)),label);
}
function block(uid,btn){
  if(!confirm('Bloquear '+peerName(uid)+'? A amizade e a conversa ficarão inacessíveis e novas solicitações serão impedidas.'))return;
  return perform(btn,async()=>{
    const batch=writeBatch(db);
    batch.set(doc(db,'socialBlocks',me.uid,'users',uid),{createdAt:serverTimestamp()});
    if(pairFor(uid))batch.delete(pairRef(uid));
    await batch.commit();
  },'Jogador bloqueado.');
}
function unblock(uid,btn){
  return perform(btn,()=>deleteDoc(doc(db,'socialBlocks',me.uid,'users',uid)),'Jogador desbloqueado. Uma nova amizade deverá ser solicitada.');
}
function card(uid){
  const item=create('article','person-card'),actions=create('div','person-actions');
  item.append(person(uid));
  if(blocks.has(uid)){
    actions.append(button('Desbloquear','',b=>unblock(uid,b)));
  }else{
    const p=pairFor(uid);
    if(p?.status==='accepted'){
      actions.append(button('Mensagem','primary',()=>openChat(uid)),link('Ver jogos','comunidade.html?uid='+encodeURIComponent(uid)),
        button('Convidar para voz','',()=>{openChat(uid);openInvite();}),
        button('Remover','subtle',b=>remove(uid,b,'Remover '+peerName(uid)+' da lista de amigos? O histórico ficará inacessível.','Amizade removida.')));
    }else if(p?.status==='pending'){
      if(p.recipient===me.uid){
        actions.append(button('Aceitar','primary',b=>accept(uid,b)),button('Recusar','subtle',b=>remove(uid,b,null,'Solicitação recusada.')));
      }else{
        actions.append(button('Cancelar solicitação','subtle',b=>remove(uid,b,null,'Solicitação cancelada.')));
      }
    }else{actions.append(button('Adicionar amigo','primary',b=>addRequest(uid,b)));}
    actions.append(button('Bloquear','danger',b=>block(uid,b)));
  }
  item.append(actions);return item;
}
function sectionLabel(root,txt){root.append(create('h3','section-label',txt))}
function renderPeople(){
  const root=$('people-list');root.replaceChildren();
  $('section-title').textContent=names[tab];$('search-box').hidden=tab!=='find';
  const list=[...pairs.values()].filter(p=>!blocks.has(otherMember(p,me?.uid)));
  const friends=list.filter(p=>p.status==='accepted');
  const incoming=list.filter(p=>p.status==='pending'&&p.recipient===me?.uid);
  const outgoing=list.filter(p=>p.status==='pending'&&p.requester===me?.uid);
  $('friends-count').textContent=String(friends.length);$('requests-count').textContent=String(incoming.length);
  if(!ready()){root.append(create('p','empty','Carregando dados de amizades. Se não avançar, verifique as regras do Firebase.'));return;}
  const sortIds=ids=>ids.sort((a,b)=>peerName(a).localeCompare(peerName(b),'pt-BR'));
  const appendIds=ids=>sortIds(ids).forEach(uid=>{if(validUid(uid)&&uid!==me.uid)root.append(card(uid));});
  if(tab==='friends'){
    if(!friends.length)root.append(create('p','empty','Você ainda não tem amigos. Abra Encontrar para adicionar jogadores.'));
    else appendIds(friends.map(p=>otherMember(p,me.uid)));
  }else if(tab==='requests'){
    sectionLabel(root,'Recebidas');
    if(incoming.length)appendIds(incoming.map(p=>otherMember(p,me.uid)));else root.append(create('p','empty','Nenhuma solicitação recebida.'));
    sectionLabel(root,'Enviadas');
    if(outgoing.length)appendIds(outgoing.map(p=>otherMember(p,me.uid)));else root.append(create('p','empty','Nenhuma solicitação enviada.'));
  }else if(tab==='find'){
    if(searching)root.append(create('p','empty','Buscando jogadores...'));
    else if(!searched)root.append(create('p','empty','Busque pelo começo do nome de outro jogador.'));
    else if(!searchIds.length)root.append(create('p','empty','Nenhum jogador encontrado. Ele precisa ter aberto a versão atual do site.'));
    else appendIds([...searchIds]);
  }else{
    if(!blocks.size)root.append(create('p','empty','Nenhum jogador bloqueado.'));
    else appendIds([...blocks]);
  }
  if(chat)$('chat-person').replaceChildren(person(chat.uid));
}
function syncProfiles(){
  if(!me)return;
  const ids=new Set([...pairs.values()].map(p=>otherMember(p,me.uid)).concat([...blocks]).filter(validUid));
  for(const [uid,unsub] of profileSubs)if(!ids.has(uid)){unsub();profileSubs.delete(uid);}
  for(const uid of ids){
    if(profileSubs.has(uid))continue;
    profileSubs.set(uid,onSnapshot(doc(db,'socialProfiles',uid),s=>{
      if(s.exists())profiles.set(uid,s.data());else profiles.delete(uid);
      renderPeople();
    },e=>console.info('Perfil indisponível',e.code)));
  }
}
function checkChat(){
  if(!chat)return;
  const p=pairFor(chat.uid);
  if(!p||p.status!=='accepted'||p.threadId!==chat.threadId||blocks.has(chat.uid)){
    closeChat();feedback('Esta conversa não está mais disponível.');
  }
}
function closeChat(){
  chatSeq++;inviteSeq++;unsubChat?.();unsubChat=null;chat=null;
  $('chat-open').hidden=true;$('chat-empty').hidden=false;
  $('messages').replaceChildren();$('message-input').value='';
  $('send').disabled=false;$('message-input').disabled=false;
  if($('invite-dialog').open)$('invite-dialog').close('cancel');
  document.body.classList.remove('chat-focus');
}
function messageBox(s){
  const m=s.data(),mine=m.sender===me.uid,outer=create('div','message'+(mine?' mine':'')),bubble=create('div','bubble',String(m.text||''));
  if(m.type==='invite'){
    const room=typeof m.roomId==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(m.roomId)?'voz.html?room='+encodeURIComponent(m.roomId):'voz.html';
    const a=link('Entrar na sala de voz',room);a.className='invite-link';bubble.append(a);
  }
  const ms=timestampMS(m.createdAt),time=create('div','message-time',ms?new Date(ms).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'Enviando...');
  outer.append(bubble,time);return outer;
}
const messagesRef=c=>collection(db,'socialPairs',c.pairId,'threads',c.threadId,'messages');
function openChat(uid){
  const p=pairFor(uid);
  if(!ready()||!p||p.status!=='accepted'||blocks.has(uid))return;
  if(chat?.uid===uid&&chat.threadId===p.threadId){document.body.classList.add('chat-focus');return;}
  closeChat();chat={uid,pairId:pairKey(me.uid,uid),threadId:p.threadId};
  const gen=chatSeq;$('chat-empty').hidden=true;$('chat-open').hidden=false;
  document.body.classList.add('chat-focus');$('chat-person').replaceChildren(person(uid));
  $('messages').replaceChildren(create('p','empty','Carregando mensagens...'));
  unsubChat=onSnapshot(query(messagesRef(chat),orderBy('createdAt','desc'),limit(80)),snapshot=>{
    if(gen!==chatSeq)return;
    const root=$('messages'),nearBottom=root.scrollHeight-root.scrollTop-root.clientHeight<120;
    const atStart=root.querySelector('.empty')!==null;
    root.replaceChildren(...snapshot.docs.slice().reverse().map(messageBox));
    if(!snapshot.size)root.append(create('p','empty','Esta conversa está começando. Envie uma mensagem!'));
    if(nearBottom||atStart)root.scrollTop=root.scrollHeight;
  },e=>{
    if(gen!==chatSeq)return;
    $('messages').replaceChildren(create('p','empty',readableError(e)));$('send').disabled=true;$('message-input').disabled=true;
  });
}
async function sendMessage(c,text,type='text',roomId=''){
  if(!c||!chat||c.threadId!==chat.threadId||pairFor(c.uid)?.status!=='accepted')throw new Error('Conversa encerrada.');
  const message=String(text).trim();if(!message||message.length>1000)throw new Error('Mensagem inválida.');
  await addDoc(messagesRef(c),{sender:me.uid,type,text:message,roomId,createdAt:serverTimestamp()});
}
$('message-form').addEventListener('submit',async e=>{
  e.preventDefault();if($('send').disabled||!chat)return;
  const c={...chat},input=$('message-input'),value=input.value.trim();
  if(!value)return;$('send').disabled=true;
  try{await sendMessage(c,value);if(chat?.threadId===c.threadId&&input.value.trim()===value)input.value='';}
  catch(e){feedback(readableError(e),true);alert(readableError(e));}
  finally{if(chat?.threadId===c.threadId)$('send').disabled=false;}
});
$('message-input').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('message-form').requestSubmit();}
});
$('close-chat').addEventListener('click',closeChat);
async function openInvite(){
  if(!chat)return;const gen=++inviteSeq;
  const dialog=$('invite-dialog'),select=$('invite-room');
  select.replaceChildren(new Option('Lobby de voz',''));$('invite-status').textContent='Carregando salas...';
  if(!dialog.showModal){if(confirm('Enviar convite para o lobby de voz?'))await sendMessage(chat,'🎧 Convite para o lobby de voz.','invite','');return;}
  if(!dialog.open)dialog.showModal();
  try{
    const snap=await getDocs(collection(db,'salasFixas'));
    if(gen!==inviteSeq||!dialog.open)return;
    for(const d of snap.docs){
      if(!/^[A-Za-z0-9_-]{1,120}$/.test(d.id))continue;
      const room=d.data();select.add(new Option((room.privada?'🔒 ':'')+String(room.nome||d.id).slice(0,80),d.id));
    }
    $('invite-status').textContent='O convite não elimina a senha de uma sala privada.';
  }catch{if(gen===inviteSeq)$('invite-status').textContent='Não foi possível listar as salas. O convite para o lobby continua disponível.';}
}
$('invite').addEventListener('click',openInvite);
$('invite-dialog').addEventListener('close',async()=>{
  const dialog=$('invite-dialog');inviteSeq++;
  if(dialog.returnValue!=='send'||!chat)return;
  const selected=$('invite-room').selectedOptions[0],id=selected?.value||'',c={...chat};
  try{await sendMessage(c,id?'🎧 Convite para '+selected.textContent:'🎧 Convite para o lobby de voz.','invite',id);feedback('Convite enviado.');}
  catch(e){alert(readableError(e));}
});
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{
  tab=b.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-selected',String(x===b));});
  renderPeople();
}));
$('search-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!ready())return;
  const term=nameKey($('search').value);if(term.length<2){feedback('Digite pelo menos 2 caracteres.',true);return;}
  const seq=++searchSeq;searching=true;searched=true;searchIds=[];renderPeople();
  try{
    const snapshot=await getDocs(query(collection(db,'socialProfiles'),orderBy('nameKey'),startAt(term),endAt(term+'\uf8ff'),limit(25)));
    if(seq!==searchSeq)return;
    searchIds=snapshot.docs.filter(d=>d.id!==me.uid&&validUid(d.id)).map(d=>{profiles.set(d.id,d.data());return d.id;});
  }catch(e){if(seq===searchSeq)feedback(readableError(e),true);}
  finally{if(seq===searchSeq){searching=false;renderPeople();}}
});
function clearSession(){
  closeChat();unsubPairs?.();unsubBlocks?.();profileSubs.forEach(fn=>fn());profileSubs.clear();
  pairs.clear();blocks.clear();profiles.clear();searchIds=[];searchSeq++;searching=false;searched=false;pairsReady=false;blocksReady=false;me=null;
}
const failure=e=>{feedback('Não foi possível carregar as amizades. Publique primeiro as regras sociais do Firestore. ('+(e.code||'erro')+')',true,true);renderPeople();};
onAuthStateChanged(auth,u=>{
  clearSession();
  if(!u){location.replace('login.html');return;}
  me=u;
  unsubPairs=onSnapshot(query(collection(db,'socialPairs'),where('members','array-contains',u.uid)),s=>{
    pairs=new Map(s.docs.map(d=>[d.id,d.data()]));pairsReady=true;syncProfiles();checkChat();renderPeople();
  },failure);
  unsubBlocks=onSnapshot(collection(db,'socialBlocks',u.uid,'users'),s=>{
    blocks=new Set(s.docs.map(d=>d.id));blocksReady=true;syncProfiles();checkChat();renderPeople();
  },failure);
});
setInterval(()=>{if(me)renderPeople();},30000);
