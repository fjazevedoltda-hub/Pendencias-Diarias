// Janela de nova/editar pendência, concluir, excluir e lembrete no Calendário
import {filesButton,$,today,addDays,nextMonday,shortDate,prefs,P,IS_TOUCH,IS_IOS,REPEATS,DATE_RE,buzz,uid,pad,parseDate,localDate} from './util.js';
import {data,commit,snapshot,notify} from './store.js';
import {ui,openModal,toast,undoAction,withUndo,setModalError} from './ui.js';
import {addTask,updateTask,findItem,isDuplicate,setDone,removeTask} from './tasks.js';

export const goDay=d=>{ui.view='day';$('search').value='';$('date').value=d;notify()};

export async function openTask(x){
  const isNew=!x;
  const cats=x&&!data.categories.includes(x.category)?[x.category,...data.categories]:data.categories;
  const lastCat=prefs.get(P.LAST_CAT);
  const b=x||{title:'',date:$('date').value||today(),category:cats.includes(lastCat)?lastCat:cats[0]};
  const fields=[
    {id:'title',label:'Descrição da atividade',value:b.title,maxlength:250,placeholder:'O que precisa ser feito?'},
    {id:'date',label:'Data',type:'date',value:b.date},
    {id:'category',label:'Categoria',type:'select',options:cats,value:b.category},
    {id:'important',label:'⭐ Importante (fica no topo)',type:'check',value:b.important}];
  const more=[
    {id:'notes',label:'Observações',type:'textarea',value:b.notes||'',maxlength:2000,placeholder:'Detalhes, telefone, endereço…'},
    {id:'repeat',label:'Repetir',type:'select',options:[['','Não repete'],...Object.entries(REPEATS)],value:b.repeat||''},
    {id:'remind',label:'Lembrete (horário)',type:'time',value:b.remind||'',hint:'O app avisa no horário quando estiver aberto. Para alerta com o app fechado, toque em “📅 Calendário”.'}];
  const quick=isNew?[]:[
    {label:'Amanhã',run:(i,submit)=>{i.date.value=addDays(today(),1);submit()}},
    {label:'Próx. segunda',run:(i,submit)=>{i.date.value=nextMonday(today());submit()}}];
  const extras=[{label:'📅 Calendário',run:i=>calendarPanel(i)}];

  const v=await openModal({title:isNew?'Nova pendência':'Editar pendência',ok:isNew?'Adicionar':'Salvar',fields,quick,more,
    moreOpen:!!(x&&(x.notes||x.repeat||x.remind)),extras,onDelete:!isNew,autofocus:isNew||!IS_TOUCH,
    validate:v=>!v.title.trim()?'Descreva a atividade.':!DATE_RE.test(v.date)?'Informe uma data válida.'
      :isDuplicate({...v,title:v.title.trim()},x?.id)?{soft:true,msg:'Já existe uma pendência igual neste dia. Toque de novo para salvar mesmo assim.'}:null});
  if(!v)return;if(v==='delete')return deleteTask(x);
  const f={...v,title:v.title.trim().slice(0,250)},s=snapshot(),viewing=$('date').value;
  if(isNew){
    addTask(f);prefs.set(P.LAST_CAT,f.category);commit();
    if(f.date===viewing)toast('Pendência adicionada.',undoAction(s));
    else toast(`Adicionada em ${shortDate(f.date)}.`,undoAction(s),{label:'Ver dia',run:()=>goDay(f.date)});
  }else{
    const it=findItem(x.id);if(!it)return;const moved=f.date!==it.date;updateTask(it,f);commit();
    if(moved)toast(`Movida para ${shortDate(f.date)}.`,undoAction(s),{label:'Ver dia',run:()=>goDay(f.date)});
    else toast('Pendência atualizada.',undoAction(s));
  }
}

export function deleteTask(x){buzz();withUndo(x.repeat?'Excluída (a repetição termina aqui).':'Pendência excluída.',()=>removeTask(x.id))}

export function toggleTask(x,done){
  const it=findItem(x.id);if(!it)return;const s=snapshot();const next=setDone(it,done);commit();if(done)buzz();
  if(next)toast(`🔁 Próxima: ${shortDate(next.date)}.`,undoAction(s));
}

// ---------- Lembrete no Calendário do aparelho (.ics com alarme) ----------
const esc=s=>String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const RRULE={daily:'FREQ=DAILY',weekdays:'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',weekly:'FREQ=WEEKLY',monthly:'FREQ=MONTHLY'};
export function buildICS(t){
  const [h,m]=(t.remind||'09:00').split(':').map(Number);
  const st=parseDate(t.date);st.setHours(h,m);const en=new Date(st.getTime()+30*60000);
  const fmt=d=>localDate(d).replace(/-/g,'')+'T'+pad(d.getHours())+pad(d.getMinutes())+'00';
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Pendencias Diarias//PT-BR','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT',
    'UID:'+uid()+'@pendencias','DTSTAMP:'+stamp,'DTSTART:'+fmt(st),'DTEND:'+fmt(en),'SUMMARY:'+esc(t.title),
    t.notes?.trim()?'DESCRIPTION:'+esc(t.notes.trim()):null,RRULE[t.repeat]?'RRULE:'+RRULE[t.repeat]:null,
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+esc(t.title),'TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR'].filter(Boolean).join('\r\n');
}
// Mostra, dentro da janela, as duas formas de criar o lembrete na agenda.
function calendarPanel(i){
  const ex=$('modalExtras');let p=$('calPanel');if(p){p.remove();return}
  const t={title:i.title.value.trim(),date:i.date.value,remind:i.remind.value,notes:i.notes.value,repeat:i.repeat.value};
  if(!t.title)return setModalError('Descreva a atividade antes de criar o lembrete.');
  if(!DATE_RE.test(t.date))return setModalError('Informe uma data válida.');
  setModalError('');
  p=document.createElement('div');p.id='calPanel';p.className='calpanel';
  const hora=t.remind||'09:00';
  p.innerHTML=`<p>Criar evento com alarme em <b>${shortDate(t.date)} às ${hora}</b>${t.remind?'':' (sem lembrete definido; altere em Mais opções)'}:</p>`;
  const b1=document.createElement('button');b1.type='button';b1.textContent='📱 Agenda do iPhone';
  b1.addEventListener('click',()=>shareICS(t));
  const b2=document.createElement('button');b2.type='button';b2.textContent='🗓 Google Agenda';
  b2.addEventListener('click',()=>window.open(googleCalendarUrl(t),'_blank'));
  const tip=document.createElement('p');tip.className='fieldhint';
  tip.textContent=IS_IOS?'Agenda do iPhone: no menu que abrir, toque em “Calendário” se aparecer; se não, escolha “Salvar em Arquivos”. Depois toque em “Abrir app Arquivos”, abra o arquivo .ics e toque em “Adicionar ao Calendário”.'
    :IS_ANDROID?'Agenda do aparelho: o arquivo vai para Downloads. Toque em “Abrir Downloads” e abra o arquivo .ics. No Android, o Google Agenda costuma ser mais prático.':'Agenda do aparelho: abra o arquivo baixado para adicionar o evento.';
  p.append(b1,b2);const fb=filesButton();if(fb)p.append(fb);p.append(tip);ex.append(p);
}
async function shareICS(t){
  const ics=buildICS(t),name='lembrete-'+t.date+'.ics';
  try{const file=new File([ics],name,{type:'text/calendar'});
    if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:t.title});return}}
  catch(e){if(e?.name==='AbortError')return}
  const url=URL.createObjectURL(new Blob([ics],{type:'text/calendar'})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
const GRULE={daily:'FREQ=DAILY',weekdays:'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',weekly:'FREQ=WEEKLY',monthly:'FREQ=MONTHLY'};
export function googleCalendarUrl(t){
  const [h,m]=(t.remind||'09:00').split(':').map(Number),st=parseDate(t.date);st.setHours(h,m);const en=new Date(st.getTime()+30*60000);
  const fmt=d=>localDate(d).replace(/-/g,'')+'T'+pad(d.getHours())+pad(d.getMinutes())+'00';
  const q=new URLSearchParams({action:'TEMPLATE',text:t.title,dates:fmt(st)+'/'+fmt(en),ctz:Intl.DateTimeFormat().resolvedOptions().timeZone||'America/Sao_Paulo'});
  if(t.notes?.trim())q.set('details',t.notes.trim());if(GRULE[t.repeat])q.set('recur','RRULE:'+GRULE[t.repeat]);
  return 'https://calendar.google.com/calendar/render?'+q.toString();
}
