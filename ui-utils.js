// Funções de interface compartilhadas. Não dependem do Firebase.
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
// Produz um argumento JavaScript já escapado para atributos HTML legados.
export function arg(value) {
  return esc(JSON.stringify(String(value ?? '')));
}
export function imageURL(value) {
  try {
    const u = new URL(String(value ?? ''));
    return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
  } catch (_) { return ''; }
}
export function setAvatar(element, url, initials, allowPreview=false) {
  const safe = imageURL(url) || (allowPreview && String(url).startsWith('blob:') ? url : '');
  if (!safe) { element.textContent=initials; return; }
  const img=document.createElement('img');
  img.alt='Foto de perfil';
  img.src=safe;
  img.onerror=()=>{ if (element.contains(img)) element.textContent=initials; };
  element.replaceChildren(img);
}
export function hours(value) {
  const s=String(value??'').trim().toLowerCase().replace(/,/g,'.');
  if (!s || s==='—') return 0;
  const colon=s.match(/^(\d+):(\d{1,2})$/);
  if(colon && +colon[2]<60) return +colon[1]+(+colon[2])/60;
  const h=s.match(/(\d+(?:\.\d+)?)\s*h(?:oras?)?/);
  const m=s.match(/(\d+(?:\.\d+)?)\s*m(?:in(?:utos?)?)?/);
  if(h||m) return (h?+h[1]:0)+(m?+m[1]/60:0);
  const n=Number(s);
  return Number.isFinite(n)&&n>=0?n:0;
}
