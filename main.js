// Pendências Diárias — inicialização e eventos da tela
import {filesButton,$,today,addDays,parseDate,localDate,pad,prefs,P,IS_IOS,IS_ANDROID} from './util.js';
import {load,data,loadProblem,onChange,onSaveError,commit,migrate,setData,snapshotIfNeeded,protectStorage,saveFailed} from './store.js';
const saveFailedNow=()=>saveFailed;
import {ui,hooks,modalOpen,toast,hideToast,withUndo,openModal,backHandlers,pushBack,popBack} from './ui.js';
import {render,renderBackup,closeSwipe,swipeOpen} from './render.js';
import {openTask,goDay} from './taskform.js';
import {sorter,bringForward,fixOrder,purgeDone,purgeDays,oldDone,PURGE_OPTIONS} from './tasks.js';
import {addCategory} from './cats.js';

const VERSION=self.APP_VERSION||'?';
load();snapshotIfNeeded();
onChange(render);
onSaveError(kind=>{if(kind==='freed')toast('Espaço cheio: as cópias automáticas foram apagadas para salvar.');
  $('saveBanner').classList.toggle('hidden',kind!=='failed')});
onChange(()=>{if(!saveFailedNow())$('saveBanner').classList.add('hidden')});
$('appVersion').textContent=VERSION;$('appVersionFooter').textContent=VERSION;

// ---------- Datas e filtros ----------
for(const [id,delta] of [['prev',-1],['next',1]])$(id).addEventListener('click',()=>{$('date').value=addDays($('date').value,delta);render()});
$('today').addEventListener('click',()=>{$('date').value=today();render()});
$('date').addEventListener('change',()=>{if(!$('date').value)$('date').value=today();render()});
$('date').addEventListener('click',e=>{try{e.target.showPicker?.()}catch{}});
$('catFilter').addEventListener('change',render);
$('search').addEventListener('input',render);
$('search').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur()});
document.querySelectorAll('.stat').forEach(b=>b.addEventListener('click',()=>{ui.statusFilter=b.dataset.filter;render()}));
$('fab').addEventListener('click',()=>openTask(null));
{const sel=$('nextDaysSel');sel.value=prefs.get(P.NEXT_DAYS)||'0';
  sel.addEventListener('change',()=>{prefs.set(P.NEXT_DAYS,sel.value);render();toast(sel.value==='0'?'Próximas: mostrando todas as futuras.':`Próximas: mostrando os próximos ${sel.value} dias.`)})}
$('viewDay').addEventListener('click',()=>{ui.view='day';render()});
$('viewNext').addEventListener('click',()=>{ui.view='next';ui.reorder=false;render()});
$('sortBtn').addEventListener('click',()=>{const date=$('date').value;
  const list=data.items.filter(x=>x.date===date&&!x.done).sort(sorter()); // mantém a ordem que já aparece
  prefs.set(P.SORT,'manual');fixOrder(list);ui.reorder=true;commit()});

// ---------- Categorias ----------
$('catForm').addEventListener('submit',e=>{e.preventDefault();if(addCategory($('newCat').value))$('newCat').value=''});

// ---------- Tema: automático (segue o iPhone), claro ou escuro ----------
const mq=matchMedia('(prefers-color-scheme: dark)');
const THEMES={auto:'🌓 Auto',light:'☀️ Claro',dark:'🌙 Escuro'};
function applyTheme(){const mode=prefs.get(P.THEME)||'auto',dark=mode==='dark'||(mode==='auto'&&mq.matches);
  document.body.classList.toggle('dark',dark);$('theme').textContent=THEMES[mode]||THEMES.auto;$('theme').setAttribute('aria-label','Tema: '+(THEMES[mode]||'').slice(3));
  document.querySelector('meta[name=theme-color]').content=dark?'#101925':'#1769aa'}
$('theme').addEventListener('click',()=>{const order=['auto','light','dark'],cur=prefs.get(P.THEME)||'auto';prefs.set(P.THEME,order[(order.indexOf(cur)+1)%3]);applyTheme()});
mq.addEventListener?.('change',applyTheme);applyTheme();

// ---------- Backup ----------
function markBackup(msg){prefs.set(P.LAST_BACKUP,today());renderBackup();toast(msg)}
function downloadBackup(json,name){const url=URL.createObjectURL(new Blob([json],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);markBackup('Backup exportado.')}
function backupFile(json,name){if(!(navigator.share&&navigator.canShare&&typeof File==='function'))return null;for(const type of ['application/json','text/plain']){try{const f=new File([json],name,{type});if(navigator.canShare({files:[f]}))return f}catch{}}return null}
async function shareBackup(file,json,name){try{await navigator.share({files:[file],title:'Backup Pendências Diárias'});markBackup('Backup salvo.')}catch(err){if(err?.name==='AbortError')toast('Backup cancelado.');else downloadBackup(json,name)}}
function exportBackup(){const json=JSON.stringify(data,null,2),name='backup-pendencias-'+today()+'.json',file=backupFile(json,name);
  if(IS_IOS&&file)return shareBackup(file,json,name);
  downloadBackup(json,name);if(IS_ANDROID&&file)toast('Backup salvo em Downloads.',{label:'Compartilhar',run:()=>shareBackup(file,json,name)})}
$('export').addEventListener('click',exportBackup);$('saveBackup').addEventListener('click',exportBackup);$('bannerBackup').addEventListener('click',exportBackup);
$('bannerLater').addEventListener('click',()=>{$('backupBanner').dataset.later=today();$('backupBanner').classList.add('hidden')});
$('backupHint').innerHTML=IS_IOS?'No iPhone, toque em <b>Salvar em Arquivos</b> e escolha a pasta <b>Downloads</b>. Também dá para enviar por e-mail, WhatsApp ou Drive.':IS_ANDROID?'No Android, o arquivo vai para a pasta <b>Downloads</b>. Use <b>Compartilhar</b> no aviso para enviar ao Drive, e-mail ou WhatsApp.':'O arquivo será salvo na pasta de downloads do navegador.';
{const fb=filesButton();if(fb)$('filesSlot').append(fb)}
$('import').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;
  try{const skipped=[];const d=migrate(JSON.parse(await file.text()),skipped);
    const ok=await openModal({title:'Importar backup?',message:`O arquivo tem ${d.items.length} atividade(s) válida(s) e ${d.categories.length} categoria(s). Todos os dados atuais serão substituídos.`+(skipped.length?`\n\n⚠️ ${skipped.length} atividade(s) com defeito serão ignoradas:\n• ${skipped.slice(0,5).join('\n• ')}${skipped.length>5?`\n• … e mais ${skipped.length-5}`:''}`:''),ok:'Substituir',danger:true});
    if(ok)withUndo(skipped.length?`Backup importado (${skipped.length} ignorada${skipped.length===1?'':'s'}).`:'Backup importado.',()=>setData(d))}
  catch(err){toast('Não foi possível importar: '+(err.message||'arquivo inválido'))}finally{e.target.value=''}});

// ---------- Abas e botão Voltar ----------
function tab(name,fromBack=false){closeSwipe();const onSettings=document.body.classList.contains('on-settings');
  if(name==='settings'&&!onSettings)pushBack('settings');else if(name==='agenda'&&onSettings&&!fromBack)popBack('settings');
  if(name==='agenda'&&ui.reorder){ui.reorder=false;render()}
  $('agenda').classList.toggle('hidden',name!=='agenda');$('settings').classList.toggle('hidden',name!=='settings');document.body.classList.toggle('on-settings',name==='settings');
  for(const [id,on] of [['tabAgenda',name==='agenda'],['tabSettings',name==='settings']]){$(id).classList.toggle('active',on);if(on)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')}
  hideToast();window.scrollTo(0,0)}
$('tabAgenda').addEventListener('click',()=>tab('agenda'));$('tabSettings').addEventListener('click',()=>tab('settings'));
backHandlers.settings=()=>tab('agenda',true);
backHandlers.none=()=>{if(swipeOpen())closeSwipe()};

// ---------- Lembretes (com o app aberto) ----------
function checkReminders(){
  if(modalOpen())return; // Correção V14.8: espera a janela fechar
  const t=today(),now=new Date(),hm=pad(now.getHours())+':'+pad(now.getMinutes());
  let seen;try{seen=JSON.parse(prefs.get(P.REMINDED)||'{}')}catch{seen={}}if(seen.date!==t)seen={date:t,ids:[]};
  const key=x=>x.id+'@'+x.remind; // mudar o horário gera um novo aviso
  const mins=s=>{const [h,m]=s.split(':').map(Number);return h*60+m},agora=mins(hm);
  // V14.9: só avisa se o horário passou há no máximo 15 minutos (não dispara lembretes antigos ao abrir o app)
  const due=data.items.filter(x=>x.date===t&&!x.done&&x.remind&&agora>=mins(x.remind)&&agora-mins(x.remind)<=15&&!seen.ids.includes(key(x)));if(!due.length)return;
  seen.ids.push(...due.map(key));prefs.set(P.REMINDED,JSON.stringify(seen));
  toast(due.length===1?`⏰ ${due[0].title}`:`⏰ ${due.length} lembretes para agora`,{label:'Ver',run:()=>goDay(t)});
}
setInterval(()=>{if(!document.hidden)checkReminders()},30000);
hooks.afterModal=checkReminders;

// ---------- Exclusão automática de concluídas antigas ----------
function autoPurge(){const t=today();if(prefs.get(P.PURGED)===t)return;prefs.set(P.PURGED,t);
  const days=purgeDays(),n=purgeDone(days);
  if(n){commit();toast(`${n} concluída${n===1?'':'s'} com mais de ${days} dias ${n===1?'foi apagada':'foram apagadas'}.`)}}
{const sel=$('purgeDays');PURGE_OPTIONS.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;sel.append(o)});
  sel.value=String(purgeDays());
  sel.addEventListener('change',async()=>{const days=Number(sel.value),old=oldDone(days).length;
    if(old){const ok=await openModal({title:'Apagar concluídas antigas?',message:`${old} concluída${old===1?'':'s'} com mais de ${days} dias ${old===1?'será apagada':'serão apagadas'} agora. Dá para desfazer logo em seguida.`,ok:'Apagar',danger:true});
      if(!ok){sel.value=String(purgeDays());return}
      prefs.set(P.PURGE_DAYS,String(days));withUndo(`${old} concluída${old===1?'':'s'} apagada${old===1?'':'s'}.`,()=>purgeDone(days))}
    else{prefs.set(P.PURGE_DAYS,String(days));toast(days?`Concluídas serão apagadas após ${days} dias.`:'Concluídas não serão mais apagadas.')}})}

// ---------- Armazenamento protegido ----------
protectStorage().then(r=>{$('storageStatus').textContent=r==='yes'?'🔒 Armazenamento protegido pelo sistema.':r==='no'?'⚠️ O sistema não garantiu a proteção dos dados. No iPhone, use o app instalado na Tela de Início e faça backups.':''});

// ---------- Atualizações do app ----------
let swReg=null,updating=false;
async function latestVersion(){try{const t=await (await fetch('./version.js?check='+Date.now(),{cache:'no-store'})).text();return /APP_VERSION\s*=\s*'([^']+)'/.exec(t)?.[1]||VERSION}catch{return VERSION}}
function offer(w){$('updateBanner').classList.remove('hidden');$('updateNow').onclick=()=>{updating=true;$('updateNow').disabled=true;w.postMessage('skipWaiting')}}
async function checkUpdate(){
  if(!('serviceWorker'in navigator)||!location.protocol.startsWith('http'))return;
  try{const v=await latestVersion();const reg=await navigator.serviceWorker.register('./sw.js?v='+encodeURIComponent(v));
    if(swReg!==reg){swReg=reg;
      reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)setTimeout(()=>{if(reg.waiting===w)offer(w)},600)})})}
    if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting);
    reg.update().catch(()=>{})}catch{}
}
if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating)location.reload()});

// ---------- Ao voltar para o app ----------
let shownToday=today();
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;const t=today();
  if(t!==shownToday){if($('date').value===shownToday)$('date').value=t;shownToday=t;snapshotIfNeeded();autoPurge()}
  render();checkReminders();checkUpdate()});

// ---------- Início ----------
$('date').value=today();render();autoPurge();checkReminders();checkUpdate();
if(loadProblem)toast(loadProblem);
window.__appOk=true;
