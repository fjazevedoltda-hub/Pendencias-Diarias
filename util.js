// Utilitários gerais (datas, DOM, preferências, aparelho)
export const $=id=>document.getElementById(id);
export const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
export const opt=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o};

export const pad=n=>String(n).padStart(2,'0');
export const localDate=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const today=()=>localDate(new Date());
export const parseDate=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
export const addDays=(s,n)=>{const d=parseDate(s);d.setDate(d.getDate()+n);return localDate(d)};
export const daysBetween=(a,b)=>Math.round((parseDate(b)-parseDate(a))/864e5);
export const nextMonday=s=>{let d=addDays(s,1);while(parseDate(d).getDay()!==1)d=addDays(d,1);return d};
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
export const shortDate=s=>cap(parseDate(s).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}));
export const longDate=s=>cap(parseDate(s).toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}));

export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export const nowISO=()=>new Date().toISOString();
export const norm=s=>String(s).trim().toLocaleLowerCase('pt-BR');
export const DATE_RE=/^\d{4}-\d{2}-\d{2}$/,TIME_RE=/^\d{2}:\d{2}$/;

export const PALETTE=['#2f80ed','#27ae60','#e67e22','#9b51e0','#eb5757','#00a3a3','#c9a400','#d6338a','#6c7a89'];
export const REPEATS={daily:'Todo dia',weekdays:'Dias úteis (seg. a sex.)',weekly:'Toda semana',monthly:'Todo mês'};

// Preferências do aparelho (não vão para o backup)
export const P={THEME:'pendencias-theme',LAST_BACKUP:'pendencias-last-backup',DONE_COLLAPSED:'pendencias-done-collapsed',
  LATE_COLLAPSED:'pendencias-late-collapsed',SORT:'pendencias-sort',LAST_CAT:'pendencias-last-category',REMINDED:'pendencias-reminded',PURGE_DAYS:'pendencias-purge-days',NEXT_DAYS:'pendencias-next-days',PURGED:'pendencias-purged'};
export const prefs={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};

const UA=navigator.userAgent||'';
export const IS_ANDROID=/Android/i.test(UA);
export const IS_IOS=/iPhone|iPad|iPod/i.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1);
export const IS_TOUCH=matchMedia('(pointer:coarse)').matches;
// Abre o app Arquivos (iPhone) ou a pasta Downloads (Android). Não abre um arquivo específico.
export const FILES_LINK=IS_IOS?{href:'shareddocuments://',label:'📂 Abrir app Arquivos'}
  :IS_ANDROID?{href:'intent:#Intent;action=android.intent.action.VIEW_DOWNLOADS;end',label:'📂 Abrir Downloads'}:null;
export function filesButton(){if(!FILES_LINK)return null;const a=document.createElement('a');a.className='btnlink';a.href=FILES_LINK.href;a.textContent=FILES_LINK.label;return a}
export const buzz=()=>{try{navigator.vibrate?.(12)}catch{}};
