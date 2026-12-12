// Regras das pendências: criar, alterar, concluir (repetição), ordenar, trazer atrasadas
import {data} from './store.js';
import {uid,nowISO,today,addDays,parseDate,localDate,norm,prefs,P,REPEATS,TIME_RE} from './util.js';

export const isManual=()=>prefs.get(P.SORT)==='manual';
const alpha=(a,b)=>a.title.localeCompare(b.title,'pt-BR',{sensitivity:'base',numeric:true});
const base=(a,b)=>(!!b.important-!!a.important)||alpha(a,b);
export function sorter(){
  if(!isManual())return base;
  return (a,b)=>{const oa=Number.isFinite(a.order),ob=Number.isFinite(b.order);
    if(oa&&ob)return a.order-b.order||base(a,b);if(oa!==ob)return oa?-1:1;return base(a,b)};
}

export const findItem=id=>data.items.find(i=>i.id===id);
export const lateItems=date=>data.items.filter(x=>x.date<date&&!x.done);
export const isDuplicate=(f,exceptId)=>data.items.some(i=>i.id!==exceptId&&!i.done&&i.date===f.date&&i.category===f.category&&norm(i.title)===norm(f.title));

export function nextDate(s,rule,anchor){
  const d=parseDate(s);
  if(rule==='daily')d.setDate(d.getDate()+1);
  else if(rule==='weekdays'){do d.setDate(d.getDate()+1);while(d.getDay()===0||d.getDay()===6)}
  else if(rule==='weekly')d.setDate(d.getDate()+7);
  else if(rule==='monthly'){const day=anchor||d.getDate();d.setDate(1);d.setMonth(d.getMonth()+1);
    d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}
  return localDate(d);
}

const setOpt=(o,k,v)=>{if(v===undefined)delete o[k];else o[k]=v};
function applyFields(it,f){
  it.title=f.title;it.category=f.category;it.date=f.date;
  setOpt(it,'important',f.important?true:undefined);
  setOpt(it,'notes',f.notes?.trim()?f.notes.trim().slice(0,2000):undefined);
  setOpt(it,'remind',TIME_RE.test(f.remind||'')?f.remind:undefined);
  if(REPEATS[f.repeat]){it.repeat=f.repeat;it.seriesId=it.seriesId||it.id;setOpt(it,'anchor',f.repeat==='monthly'?parseDate(it.date).getDate():undefined)}
  else{delete it.repeat;delete it.seriesId;delete it.anchor}
  it.updatedAt=nowISO();
}
function nextOrder(date){const o=data.items.filter(i=>i.date===date&&Number.isFinite(i.order)).map(i=>i.order);return o.length?Math.max(...o)+1:undefined}

export function addTask(f){
  const now=nowISO(),it={id:uid(),date:f.date,title:'',category:'',done:false,createdAt:now,updatedAt:now};
  applyFields(it,f);if(isManual())setOpt(it,'order',nextOrder(it.date));data.items.push(it);return it;
}
export function updateTask(it,f){
  const newDay=f.date!==it.date;if(f.date>it.date)it.moves=(it.moves||0)+1;
  applyFields(it,f);if(newDay&&isManual()){delete it.order;setOpt(it,'order',nextOrder(it.date))}
}
export const removeTask=id=>{data.items=data.items.filter(i=>i.id!==id)};

// Concluir: se a pendência se repete, cria a próxima ocorrência (a partir de hoje). Devolve a nova, se criada.
export function setDone(it,done){
  it.done=done;it.updatedAt=nowISO();
  if(!done){delete it.doneAt;
    // Correção V14.8: desmarcar remove a próxima ocorrência criada ao concluir, se ela ainda não foi mexida
    if(it.nextId){const n=data.items.find(x=>x.id===it.nextId);
      if(n&&!n.done&&n.updatedAt===n.createdAt)data.items=data.items.filter(x=>x!==n);delete it.nextId}
    return null}
  it.doneAt=it.updatedAt;if(!it.repeat)return null;
  let n=nextDate(it.date,it.repeat,it.anchor);const t=today();while(n<t)n=nextDate(n,it.repeat,it.anchor);
  if(data.items.some(x=>x.seriesId===it.seriesId&&!x.done&&x.date>=n))return null;
  const c={...it,id:uid(),date:n,done:false,createdAt:it.updatedAt,updatedAt:it.updatedAt};
  delete c.doneAt;delete c.moves;delete c.order;delete c.nextId;if(isManual())setOpt(c,'order',nextOrder(n));
  data.items.push(c);it.nextId=c.id;return c;
}

// Exclusão automática: apaga concluídas há mais de N dias (conta a partir do dia da conclusão).
export const PURGE_OPTIONS=[['30','30 dias'],['60','60 dias'],['90','90 dias'],['0','Nunca']];
export const purgeDays=()=>{const v=prefs.get(P.PURGE_DAYS);return v===null?30:Number(v)||0};
export function oldDone(days){if(!days)return [];const lim=addDays(today(),-days);
  return data.items.filter(x=>x.done&&(x.doneAt?localDate(new Date(x.doneAt)):x.date)<lim)}
export function purgeDone(days){const old=new Set(oldDone(days));if(old.size)data.items=data.items.filter(x=>!old.has(x));return old.size}

// Trazer atrasadas para o dia: move e remove duplicadas
export function bringForward(date){
  const key=x=>norm(x.title)+'|'+x.category.toLowerCase();
  const cand=lateItems(date).sort((a,b)=>b.date.localeCompare(a.date));
  const existing=new Set(data.items.filter(x=>x.date===date&&!x.done).map(key)),drop=new Set();let moved=0;
  for(const x of cand){const k=key(x);if(existing.has(k))drop.add(x.id);else{x.date=date;x.moves=(x.moves||0)+1;x.updatedAt=nowISO();delete x.order;existing.add(k);moved++}}
  data.items=data.items.filter(x=>!drop.has(x.id));return {moved,dropped:drop.size};
}

// Ordem manual: fixa a ordem atual da lista e troca com o vizinho
export const fixOrder=list=>list.forEach((x,i)=>{x.order=i});
export function moveOrder(it,dir,list){fixOrder(list);const i=list.indexOf(it),j=i+dir;if(i<0||j<0||j>=list.length)return false;
  [list[i].order,list[j].order]=[list[j].order,list[i].order];return true}
