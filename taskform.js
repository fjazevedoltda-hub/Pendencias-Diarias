// Janela de nova/editar pendência, concluir, excluir e lembrete no Calendário
import {$,today,addDays,nextMonday,shortDate,prefs,P,IS_TOUCH,IS_IOS,REPEATS,DATE_RE,buzz,uid,pad,parseDate,localDate} from './util.js';
import {data,commit,snapshot,notify} from './store.js';
import {openModal,toast,undoAction,withUndo,setModalError} from './ui.js';
import {addTask,updateTask,findItem,isDuplicate,setDone,removeTask} from './tasks.js';

export const goDay=d=>{$('search').value='';$('date').value=d;notify()};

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
  const extras=[];
  if(!isNew)extras.push(
    {label:'⏭ Amanhã',run:(i,submit)=>{i.date.value=addDays(today(),1);submit()}},
    {label:'⏩ Próx. semana',run:(i,submit)=>{i.date.value=nextMonday(today());submit()}});
  extras.push({label:'📅 Calendário',run:i=>addToCalendar({title:i.title.value.trim(),date:i.date.value,remind:i.remind.value,notes:i.notes.value,repeat:i.repeat.value})});

  const v=await openModal({title:isNew?'Nova pendência':'Editar pendência',ok:isNew?'Adicionar':'Salvar',fields,more,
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
function addToCalendar(t){
  if(!t.title)return setModalError('Descreva a atividade antes de criar o lembrete.');
  if(!DATE_RE.test(t.date))return setModalError('Informe uma data válida.');
  const ics=buildICS(t);
  // iPhone: o Safari abre a tela "Adicionar ao Calendário" ao abrir um arquivo .ics
  if(IS_IOS&&window.open('data:text/calendar;charset=utf-8,'+encodeURIComponent(ics),'_blank'))return;
  const url=URL.createObjectURL(new Blob([ics],{type:'text/calendar'})),a=document.createElement('a');
  a.href=url;a.download='lembrete-'+t.date+'.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
