// Modelo compartilhado: uma relação por par; uma conversa por geração de amizade.
export const validUid=uid=>typeof uid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(uid);
export function pairMembers(a,b){
  if(!validUid(a)||!validUid(b)||a===b)throw new Error('Usuário inválido.');
  return [a,b].sort();
}
export const pairKey=(a,b)=>pairMembers(a,b).join('~');
export const otherMember=(pair,uid)=>pair.members.find(x=>x!==uid);
export const nameKey=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
export const timestampMS=t=>t?.toMillis?.()||0;
export function presence(profile,now=Date.now()){
  const seen=timestampMS(profile?.lastSeen);
  if(!seen||now-seen>180000)return {label:'Offline',color:'offline'};
  const status=profile?.status;
  return status==='Ocupado'?{label:'Ocupado',color:'busy'}:status==='Ausente'?{label:'Ausente',color:'away'}:{label:'Online',color:'online'};
}
export function publicProfile(user,source={}){
  const nome=String(source.nome||user.displayName||'Jogador').trim().slice(0,80)||'Jogador';
  let fotoURL='';
  try{const url=new URL(String(source.fotoURL||user.photoURL||''));if(url.protocol==='https:'&&url.href.length<=2048)fotoURL=url.href;}catch{}
  return {nome,nameKey:nameKey(nome),fotoURL,status:['Online','Ausente','Ocupado'].includes(source.status)?source.status:'Online'};
}
