// Desenho da tela: semana, lista, atrasadas, busca, ordem manual, categorias, resumo, cópias
import {$,el,opt,today,addDays,parseDate,localDate,daysBetween,shortDate,longDate,prefs,P,buzz} from './util.js';
import {data,readSnaps,migrate,setData,commit} from './store.js';
import {ui,hooks,withUndo,openModal} from './ui.js';
import {openTask,toggleTask,deleteTask} from './taskform.js';
import {sorter,lateItems,isManual,moveOrder,bringForward} from './tasks.js';
import {catColor,renameCategory,deleteCategory,cycleColor} from './cats.js';

// ---------- Deslizar para revelar ações ----------
let openRow=null;
export function closeSwipe(){if(openRow){openRow.style.transform='';openRow.closest('.itemwrap')?.classList.remove('open-left','open-right');openRow=null}}
hooks.beforeModal=closeSwipe;
export const swipeOpen=()=>!!openRow;
document.addEventListener('touchstart',e=>{if(openRow&&!e.target.closest('.itemwrap.open-left, .itemwrap.open-right'))closeSwipe()},{passive:true});
function enableSwipe(wrap,row){const REVEAL=92;let sx=0,sy=0,dx=0,mode=null,base=0;
  row.addEventListener('touchstart',e=>{if(e.target.closest('button'))return;sx=e.touches[0].clientX;sy=e.touches[0].clientY;dx=0;mode='wait';base=openRow===row?(wrap.classList.contains('open-right')?REVEAL:-REVEAL):0;row.style.transition='none'},{passive:true});
  row.addEventListener('touchmove',e=>{if(!mode)return;const mx=e.touches[0].clientX-sx,my=e.touches[0].clientY-sy;
    if(mode==='wait'){if(Math.abs(mx)<8&&Math.abs(my)<8)return;mode=Math.abs(mx)>Math.abs(my)*1.2?'h':null;if(!mode)return;if(openRow&&openRow!==row)closeSwipe()}
    dx=mx;const pos=Math.max(-REVEAL*1.3,Math.min(REVEAL*1.3,base+dx));row.style.transform=`translateX(${pos}px)`;wrap.classList.toggle('dir-right',pos>0);wrap.classList.toggle('dir-left',pos<0)},{passive:true});
  const end=()=>{row.style.transition='';if(mode!=='h'){mode=null;return}mode=null;const pos=base+dx;
    if(pos>REVEAL/2){row.style.transform=`translateX(${REVEAL}px)`;wrap.classList.add('open-right');wrap.classList.remove('open-left');openRow=row}
    else if(pos<-REVEAL/2){row.style.transform=`translateX(${-REVEAL}px)`;wrap.classList.add('open-left');wrap.classList.remove('open-right');openRow=row}
    else{row.style.transform='';wrap.classList.remove('open-left','open-right');if(openRow===row)openRow=null}};
  row.addEventListener('touchend',end,{passive:true});row.addEventListener('touchcancel',end,{passive:true})}

// ---------- Linha de pendência ----------
function chip(c){const s=el('span','chip');const dot=el('i');dot.style.background=catColor(c);s.append(dot,document.createTextNode(c));return s}
function itemRow(x,{showDate=false,order=null,bring=false}={}){
  const wrap=el('div','itemwrap'+(x.done?' done':'')+(order?' reorder':''));
  const row=el('div','item'+(x.done?' done':''));
  const lab=el('label','check');const check=document.createElement('input');check.type='checkbox';check.checked=!!x.done;
  check.setAttribute('aria-label',(x.done?'Reabrir ':'Concluir ')+x.title);check.addEventListener('change',()=>toggleTask(x,check.checked));lab.append(check);
  const text=el('div','text');
  const tl=el('div','title'+(x.important?' imp':''));if(x.important)tl.append(el('span','star','★ '));tl.append(document.createTextNode(x.title));
  const meta=el('div','meta');meta.append(chip(x.category));
  if(showDate)meta.append(el('span','tag datetag'+(!x.done&&x.date<today()?' late':''),shortDate(x.date)));
  if(x.remind)meta.append(el('span','tag','⏰ '+x.remind));
  if(x.repeat)meta.append(el('span','tag','🔁'));
  if(x.notes)meta.append(el('span','tag','📝'));
  if((x.moves||0)>=3&&!x.done)meta.append(el('span','tag moved',`adiada ${x.moves}×`));
  text.append(tl,meta);
  if(order){
    const mv=el('div','move');
    for(const [lbl,dir,aria] of [['▲',-1,'Subir'],['▼',1,'Descer']]){const b=el('button',null,lbl);b.type='button';b.setAttribute('aria-label',aria+' '+x.title);
      b.disabled=(dir<0&&order.i===0)||(dir>0&&order.i===order.list.length-1);b.addEventListener('click',()=>{if(moveOrder(x,dir,order.list))commit()});mv.append(b)}
    row.append(lab,text,mv);wrap.append(row);return wrap;
  }
  text.setAttribute('role','button');text.tabIndex=0;text.setAttribute('aria-label','Editar '+x.title);
  text.addEventListener('click',()=>{if(openRow){closeSwipe();return}openTask(x)});
  text.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openTask(x)}});
  const bg=el('div','swipebg');const bEdit=el('button','bgedit','✎ Editar');bEdit.type='button';bEdit.addEventListener('click',()=>{closeSwipe();openTask(x)});
  const bDel=el('button','bgdel','🗑 Excluir');bDel.type='button';bDel.addEventListener('click',()=>{closeSwipe();deleteTask(x)});bg.append(bEdit,bDel);
  const actions=el('div','actions');const e1=el('button',null,'Editar');e1.type='button';e1.addEventListener('click',()=>openTask(x));
  const e2=el('button','danger','Excluir');e2.type='button';e2.addEventListener('click',()=>deleteTask(x));actions.append(e1,e2);
  if(bring&&x.date!==today()){const b=el('button','bringone','↪ Hoje');b.type='button';b.setAttribute('aria-label','Trazer para hoje: '+x.title);
    b.addEventListener('click',e=>{e.stopPropagation();bringToToday(x)});row.classList.add('hasbring');row.append(lab,text,b,actions)}
  else row.append(lab,text,actions);wrap.append(bg,row);enableSwipe(wrap,row);return wrap;
}

// ---------- Arrastar a semana para os lados (← próxima semana, → semana anterior) ----------
let weekDragged=false;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function shiftWeek(dir){
  const w=$('week'),W=w.offsetWidth||320;
  const go=()=>{$('date').value=addDays($('date').value,7*dir);render();buzz()};
  if(reduceMotion)return go();
  w.style.transition='transform .16s ease-in, opacity .16s';w.style.transform=`translateX(${-dir*W*0.6}px)`;w.style.opacity='0';
  setTimeout(()=>{go();w.style.transition='none';w.style.transform=`translateX(${dir*W*0.6}px)`;void w.offsetWidth;
    w.style.transition='transform .22s ease-out, opacity .22s';w.style.transform='';w.style.opacity=''},160);
}
(function weekSwipe(){
  const w=$('week');let sx=0,sy=0,dx=0,t0=0,mode=null;
  w.addEventListener('touchstart',e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY;dx=0;t0=Date.now();mode='wait';w.style.transition='none'},{passive:true});
  w.addEventListener('touchmove',e=>{if(!mode)return;const mx=e.touches[0].clientX-sx,my=e.touches[0].clientY-sy;
    if(mode==='wait'){if(Math.abs(mx)<8&&Math.abs(my)<8)return;mode=Math.abs(mx)>Math.abs(my)?'h':null;if(!mode)return}
    dx=mx;w.style.transform=`translateX(${dx}px)`;w.style.opacity=String(1-Math.min(Math.abs(dx)/w.offsetWidth,1)*0.5)},{passive:true});
  const end=()=>{if(mode!=='h'){mode=null;return}mode=null;weekDragged=true;setTimeout(()=>{weekDragged=false},80);
    const flick=Math.abs(dx)>30&&Date.now()-t0<300;
    if(Math.abs(dx)>w.offsetWidth*0.22||flick)shiftWeek(dx<0?1:-1);
    else{w.style.transition='transform .2s, opacity .2s';w.style.transform='';w.style.opacity=''}};
  w.addEventListener('touchend',end,{passive:true});w.addEventListener('touchcancel',end,{passive:true});
})();

// ---------- Cabeçalho do dia e semana ----------
function renderDay(date){
  const diff=daysBetween(today(),date),rel=diff===0?'Hoje':diff===-1?'Ontem':diff===1?'Amanhã':'';
  $('dateLabel').replaceChildren(document.createTextNode(longDate(date).replace('-feira','')+' ▾'));if(rel)$('dateLabel').append(' ',el('span','relbadge',rel));
  $('today').classList.toggle('hidden',diff===0);
  const mon=addDays(date,-((parseDate(date).getDay()+6)%7)),w=$('week'),t=today();w.replaceChildren();
  ['S','T','Q','Q','S','S','D'].forEach((wd,i)=>{const s=addDays(mon,i);
    const pend=data.items.filter(x=>x.date===s&&!x.done).length,late=s<t&&pend>0;
    const b=el('button','wday'+(s===date?' sel':'')+(s===t?' tod':'')+(pend?' has':'')+(late?' late':''));b.type='button';
    b.setAttribute('aria-label',`${longDate(s)}: ${pend} pendente${pend===1?'':'s'}`);if(s===date)b.setAttribute('aria-current','date');
    b.append(el('span','wd',wd),el('strong',null,String(parseDate(s).getDate())),el('span','cnt',pend?String(pend):''));
    b.addEventListener('click',()=>{if(weekDragged)return;$('date').value=s;render()});w.append(b)});
  // Legenda: mês da semana mostrada e dica de arrastar
  const fim=addDays(mon,6),m1=parseDate(mon).toLocaleDateString('pt-BR',{month:'short'}),m2=parseDate(fim).toLocaleDateString('pt-BR',{month:'short',year:'numeric'});
  const off=Math.round(daysBetween(addDays(t,-((parseDate(t).getDay()+6)%7)),mon)/7);
  $('weekCap').textContent=`‹ ${parseDate(mon).getDate()} ${m1===m2.split(' ')[0]?'':m1+' '}a ${parseDate(fim).getDate()} ${m2}${off===0?' · esta semana':off===1?' · próxima semana':off===-1?' · semana passada':''} ›`;
}

// ---------- Lista ----------
// V15.1: trazer uma pendência futura para hoje (com Desfazer)
function bringToToday(x){withUndo(`“${x.title}” trazida para hoje.`,()=>{const it=data.items.find(i=>i.id===x.id);if(it){it.date=today();it.updatedAt=new Date().toISOString();delete it.order}})}
// V15.0: Próximas pendências (de amanhã em diante). Período em Categorias e Backup; padrão: todas.
export const nextDays=()=>Number(prefs.get(P.NEXT_DAYS)||0);
const nextLimit=()=>{const n=nextDays();return n?addDays(today(),n):'9999-12-31'};
function renderNext(){
  const t=today(),lim=nextLimit(),n=nextDays(),catF=$('catFilter').value,q=$('search').value.trim().toLocaleLowerCase('pt-BR'),sortFn=sorter(),list=$('list');list.replaceChildren();
  const match=x=>(!catF||x.category===catF)&&(!q||(x.title+' '+x.category+' '+(x.notes||'')).toLocaleLowerCase('pt-BR').includes(q));
  const fut=data.items.filter(x=>!x.done&&x.date>=t&&x.date<=lim&&match(x)).sort((a,b)=>a.date.localeCompare(b.date)||sortFn(a,b));
  // V15.2: atrasadas aparecem no topo de Próximas (o período escolhido não as limita)
  const late=lateItems(t).filter(match).sort((a,b)=>a.date.localeCompare(b.date)||sortFn(a,b));
  const pl=k=>`${k} pendência${k===1?'':'s'}`;
  list.append(el('p','resultcount',(n?`Próximos ${n} dias · ${pl(fut.length)}`:`Todas as futuras · ${pl(fut.length)}`)+(late.length?` · ${late.length} atrasada${late.length===1?'':'s'}`:'')));
  if(late.length){
    const h=el('div','dayhead latehead2');h.append(el('span',null,`⚠ Atrasadas · ${late.length}`));
    const all=el('button','bringall','↪ Todas para hoje');all.type='button';
    all.addEventListener('click',()=>withUndo(r=>`${r.moved} pendência(s) trazida(s) para hoje`+(r.dropped?`, ${r.dropped} duplicada(s) removida(s).`:'.'),()=>bringForward(t)));
    h.append(all);list.append(h);late.forEach(x=>list.append(itemRow(x,{showDate:true,bring:true})))}
  if(!fut.length){list.append(el('p','empty',n?`Nenhuma pendência nos próximos ${n} dias.`:'Nenhuma pendência futura.'));return}
  let cur=null;
  for(const x of fut){
    if(x.date!==cur){cur=x.date;const n=fut.filter(i=>i.date===cur).length,diff=daysBetween(t,cur);
      const h=el('button','dayhead');h.type='button';h.append(el('span',null,(diff===0?'Hoje · ':diff===1?'Amanhã · ':'')+shortDate(cur)),el('span','dhcount',`${n} pendência${n===1?'':'s'} ›`));
      const d=cur;h.addEventListener('click',()=>{ui.view='day';$('date').value=d;render()});list.append(h)}
    list.append(itemRow(x,{bring:true}))}
}
function renderList(date,items){
  const catF=$('catFilter').value,q=$('search').value.trim().toLocaleLowerCase('pt-BR'),sortFn=sorter(),list=$('list');list.replaceChildren();
  const showPending=ui.statusFilter!=='done',showDone=ui.statusFilter!=='pending',okStatus=x=>x.done?showDone:showPending;
  const dayPending=items.filter(x=>!x.done).sort(sortFn);
  if(ui.statusFilter==='future'&&!q){ // V15.3: futuras a partir do dia seguinte ao mostrado
    const fut=data.items.filter(x=>!x.done&&x.date>date&&(!catF||x.category===catF)).sort((a,b)=>a.date.localeCompare(b.date)||sortFn(a,b));
    if(!fut.length){list.append(el('p','empty','Nenhuma pendência futura.'));return}
    let cur=null;const t=today();
    for(const x of fut){if(x.date!==cur){cur=x.date;const k=fut.filter(i=>i.date===cur).length,diff=daysBetween(t,cur);
        const h=el('button','dayhead');h.type='button';h.append(el('span',null,(diff===1?'Amanhã · ':'')+shortDate(cur)),el('span','dhcount',`${k} pendência${k===1?'':'s'} ›`));
        const d=cur;h.addEventListener('click',()=>{ui.statusFilter='all';$('date').value=d;render()});list.append(h)}
      list.append(itemRow(x,{bring:true}))}
    return}
  if(ui.reorder&&!q){ // modo ordenar
    const bar=el('div','reorderbar');bar.append(el('span',null,'Use ▲ ▼ para ordenar.'));
    const az=el('button',null,'A–Z');az.type='button';az.addEventListener('click',()=>{prefs.set(P.SORT,'alpha');ui.reorder=false;render()});
    const ok=el('button','primary','✓ Pronto');ok.type='button';ok.addEventListener('click',()=>{ui.reorder=false;render()});
    bar.append(az,ok);list.append(bar);dayPending.forEach((x,i)=>list.append(itemRow(x,{order:{list:dayPending,i}})));
    if(!dayPending.length)list.append(el('p','empty','Nenhuma pendência para ordenar.'));return;
  }
  if(q){ // busca em todos os dias
    const res=data.items.filter(x=>(!catF||x.category===catF)&&okStatus(x)&&(x.title+' '+x.category+' '+(x.notes||'')).toLocaleLowerCase('pt-BR').includes(q))
      .sort((a,b)=>(a.done-b.done)||b.date.localeCompare(a.date)||sortFn(a,b));
    list.append(el('p','resultcount',res.length?`${res.length} resultado${res.length===1?'':'s'} em todos os dias`:'Nenhuma pendência encontrada.'));
    res.slice(0,200).forEach(x=>list.append(itemRow(x,{showDate:true})));return;
  }
  const byCat=items.filter(x=>!catF||x.category===catF);
  const pending=byCat.filter(x=>!x.done).sort(sortFn),finished=byCat.filter(x=>x.done).sort(sortFn);
  const late=date===today()&&showPending?lateItems(date).filter(x=>!catF||x.category===catF).sort((a,b)=>a.date.localeCompare(b.date)||sortFn(a,b)):[];
  if(late.length){const lc=prefs.get(P.LATE_COLLAPSED)==='1';const head=el('div','latehead');
    const t=el('button','donetoggle latetoggle',`${lc?'▸':'▾'} ⚠ Atrasadas (${late.length})`);t.type='button';t.setAttribute('aria-expanded',!lc);
    t.addEventListener('click',()=>{prefs.set(P.LATE_COLLAPSED,lc?'0':'1');render()});
    const bring=el('button','bringbtn','↪ Trazer para hoje');bring.type='button';bring.id='copy';
    bring.addEventListener('click',()=>withUndo(r=>`${r.moved} pendência(s) trazida(s) para hoje`+(r.dropped?`, ${r.dropped} duplicada(s) removida(s).`:'.'),()=>bringForward(date)));
    head.append(t,bring);list.append(head);if(!lc)late.forEach(x=>list.append(itemRow(x,{showDate:true})));
    if(pending.length||finished.length)list.append(el('div','sep','Hoje'))}
  if(showPending)pending.forEach(x=>list.append(itemRow(x)));
  if(showDone&&finished.length){
    if(ui.statusFilter==='all'){const dc=prefs.get(P.DONE_COLLAPSED)!=='0';const t=el('button','donetoggle',`${dc?'▸':'▾'} Concluídas (${finished.length})`);t.type='button';t.setAttribute('aria-expanded',!dc);
      t.addEventListener('click',()=>{prefs.set(P.DONE_COLLAPSED,dc?'0':'1');render()});list.append(t);if(!dc)finished.forEach(x=>list.append(itemRow(x)))}
    else finished.forEach(x=>list.append(itemRow(x)))}
  if(!((showPending?pending.length:0)+(showDone?finished.length:0)+late.length)){
    const msg=!items.length?'Nada para este dia. Toque em + para adicionar.':ui.statusFilter==='pending'&&!catF?'Tudo concluído por hoje! 🎉':'Nenhuma atividade neste filtro.';
    list.append(el('p','empty',msg))}
}

// ---------- Aba Categorias e Backup ----------
function renderCategories(){
  const box=$('categories');box.replaceChildren();
  data.categories.forEach(c=>{const row=el('div','catrow');const name=el('span');name.append(chip(c));const actions=el('div','actions');
    const cb=el('button','colorbtn');cb.type='button';cb.setAttribute('aria-label','Trocar cor de '+c);cb.title='Trocar cor';const sw=el('i');sw.style.background=catColor(c);cb.append(sw);cb.addEventListener('click',()=>cycleColor(c));
    const ed=el('button',null,'Renomear');ed.type='button';ed.addEventListener('click',()=>renameCategory(c));
    const del=el('button','danger','Excluir');del.type='button';del.addEventListener('click',()=>deleteCategory(c));
    actions.append(cb,ed,del);row.append(name,actions);box.append(row)});
}
function renderStats(){
  const t=today(),days=[...Array(7)].map((_,i)=>addDays(t,i-6));
  const doneOn=d=>data.items.filter(x=>x.done&&x.doneAt&&localDate(new Date(x.doneAt))===d).length;
  const counts=days.map(doneOn),max=Math.max(1,...counts),total7=counts.reduce((a,b)=>a+b,0);
  const bars=$('bars');bars.replaceChildren();
  days.forEach((d,i)=>{const b=el('div','bar'+(d===t?' tod':''));b.setAttribute('aria-label',`${shortDate(d)}: ${counts[i]} concluída(s)`);
    const col=el('i');col.style.height=Math.round(counts[i]/max*100)+'%';
    b.append(el('span','n',String(counts[i])),col,el('span','d',['D','S','T','Q','Q','S','S'][parseDate(d).getDay()]));bars.append(b)});
  const pend=data.items.filter(x=>!x.done).length,late=lateItems(t).length;
  $('kpiDone').textContent=total7;$('kpiPend').textContent=pend;$('kpiLate').textContent=late;
  const top=data.items.filter(x=>!x.done&&(x.moves||0)>=2).sort((a,b)=>b.moves-a.moves).slice(0,3),box=$('mostMoved');box.replaceChildren();
  if(top.length){box.append(el('p','small strong','Mais adiadas'));top.forEach(x=>{const r=el('div','movedrow');const s=el('span',null,x.title);s.addEventListener('click',()=>openTask(x));r.append(s,el('b',null,x.moves+'×'));box.append(r)})}
}
function renderSnaps(){
  const snaps=readSnaps(),box=$('snapList');box.replaceChildren();
  const keys=Object.keys(snaps).sort().reverse();
  if(!keys.length){box.append(el('p','small','Ainda não há cópias. Elas são criadas automaticamente a cada dia de uso.'));return}
  for(const k of keys){let n='?';try{n=JSON.parse(snaps[k]).items.length}catch{}
    const r=el('div','snaprow');r.append(el('span',null,`Início de ${shortDate(k)} · ${n} atividade${n===1?'':'s'}`));
    const b=el('button',null,'Restaurar');b.type='button';b.addEventListener('click',()=>restoreSnap(k,snaps[k]));r.append(b);box.append(r)}
}
async function restoreSnap(k,str){
  let d;try{d=migrate(JSON.parse(str))}catch{return}
  const ok=await openModal({title:'Restaurar cópia?',message:`Os dados voltarão a como estavam no início de ${shortDate(k)} (${d.items.length} atividades). Dá para desfazer logo em seguida.`,ok:'Restaurar',danger:true});
  if(ok)withUndo('Cópia restaurada.',()=>setData(d));
}
export function renderBackup(){
  const last=prefs.get(P.LAST_BACKUP),days=last?daysBetween(last,today()):null;
  $('lastBackup').textContent=last?`Último backup: ${parseDate(last).toLocaleDateString('pt-BR')}${days===0?' (hoje)':days===1?' (ontem)':` (há ${days} dias)`}`:'Nenhum backup feito neste aparelho.';
  $('backupBanner').classList.toggle('hidden',!(data.items.length>0&&(days===null||days>=7))||$('backupBanner').dataset.later===today());
  $('backupMsg').textContent=days===null?'Você ainda não fez backup.':`Último backup há ${days} dias.`;
}

// ---------- Tela inteira ----------
export function render(){
  openRow=null;
  const date=$('date').value,items=data.items.filter(x=>x.date===date),q=$('search').value.trim();
  const nextMode=ui.view==='next';
  document.querySelectorAll('.dayrow,#week,#weekCap,.seg').forEach(e=>e.classList.toggle('hidden',nextMode));
  $('viewDay').classList.toggle('active',!nextMode);$('viewNext').classList.toggle('active',nextMode);
  const lim=nextLimit(),nfut=data.items.filter(x=>!x.done&&x.date<=lim&&x.date!==today()).length;/* V15.4: atrasadas + futuras (hoje já aparece no modo Dia) */$('nextCount').textContent=nfut||'';
  renderDay(date);
  const pend=items.filter(x=>!x.done).length;
  $('futureCount').textContent=data.items.filter(x=>!x.done&&x.date>date).length;
  $('total').textContent=items.length;$('pending').textContent=pend;$('completed').textContent=items.length-pend;
  document.querySelectorAll('.stat').forEach(b=>{const a=b.dataset.filter===ui.statusFilter;b.classList.toggle('active',a);b.setAttribute('aria-pressed',a)});
  const cat=$('catFilter').value;$('catFilter').replaceChildren(opt('','Todas'),...data.categories.map(c=>opt(c,c)));$('catFilter').value=data.categories.includes(cat)?cat:'';
  if(nextMode)renderNext();else renderList(date,items);
  $('listTitle').textContent=nextMode?'Próximas pendências':'Atividades';
  $('sortBtn').classList.toggle('hidden',nextMode||ui.statusFilter==='future'||ui.reorder||!!q||pend<2);$('sortBtn').textContent=isManual()?'⇅ Ordem manual':'⇅ Ordenar';
  $('swipeHint').classList.toggle('hidden',ui.reorder);
  renderCategories();renderStats();renderSnaps();renderBackup();
}
