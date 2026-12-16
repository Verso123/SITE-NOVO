import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {doc,onSnapshot,setDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import {publicProfile,validUid} from "./social-core.js";

// Apenas publica os campos de perfil que são destinados à comunidade. Não publica e-mail.
export function startSocialPresence(auth,db){
  let active=null,source={},profileUnsub=null,lastWrite=0,reported=false,writes=Promise.resolve(),version=0;
  const beat=(force=false)=>{
    if(!active||!validUid(active.uid)||(!force&&(document.hidden||Date.now()-lastWrite<60000)))return;
    const u=active,gen=version,p=publicProfile(u,source);
    lastWrite=Date.now();
    writes=writes.catch(()=>{}).then(async()=>{
      if(active?.uid!==u.uid||version!==gen)return;
      try{
        await setDoc(doc(db,'socialProfiles',u.uid),{...p,lastSeen:serverTimestamp()});
        reported=false;
      }catch(e){if(!reported){console.info('Perfil social: aguardando configuração das regras.', e.code);reported=true;}}
    });
  };
  const stop=()=>{profileUnsub?.();profileUnsub=null;active=null;source={};lastWrite=0;version++;};
  const off=onAuthStateChanged(auth,u=>{
    stop();if(!u)return;
    active=u;
    // Cria o perfil social assim que o perfil existente carregar, mesmo para contas antigas.
    const gen=version;
    profileUnsub=onSnapshot(doc(db,'usuarios',u.uid),s=>{
      if(gen!==version)return;
      source=s.exists()?s.data():{};beat(true);
    },()=>{if(gen===version)beat(true);});
  });
  const timer=setInterval(()=>beat(),75000);
  const visible=()=>{if(!document.hidden)beat();};
  document.addEventListener('visibilitychange',visible);
  window.addEventListener('pageshow',visible);
  return ()=>{stop();off();clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener('pageshow',visible)};
}
