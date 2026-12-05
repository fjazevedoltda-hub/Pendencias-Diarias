"use strict";
// Pendências Diárias V13
const APP_VERSION='V13';
const KEY='pendencias-pwa-v1',THEME='pendencias-theme',LAST_BACKUP='pendencias-last-backup',DONE_COLLAPSED='pendencias-done-collapsed',LATE_COLLAPSED='pendencias-late-collapsed';
const $=id=>document.getElementById(id);
const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,today=()=>localDate(new Date());
const parseDate=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const daysBetween=(a,b)=>Math.round((parseDate(b)-parseDate(a))/86400000);
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};

let data;try{data=JSON.parse(localStorage.getItem(KEY))}catch{}
if(!data||!Array.isArray(data.items)||!Array.isArray(data.categories))data={items:[],categories:['Pessoal','Trabalho','Outras']};
const PALETTE=['#2f80ed','#27ae60','#e67e22','#9b51e0','#eb5757','#00a3a3','#c9a400','#d6338a','#6c7a89'];
// V13: cor fica gravada em cada categoria (não muda ao excluir/reordenar outras)
function nextColor(){const used=new Set(Object.values(data.colors));return PALETTE.find(c=>!used.has(c))||PALETTE[data.categories.length%PALETTE.length]}
function normalize(){data.categories=[...new Set(data.categories.filter(x=>typeof x==='string'&&x.trim()))];if(!data.categories.length)data.categories=['Pessoal','Trabalho','Outras'];
  const old=data.colors&&typeof data.colors==='object'?data.colors:{};data.colors={};
  data.categories.forEach((c,i)=>{if(typeof old[c]==='string'&&/^#[0-9a-f]{6}$/i.test(old[c]))data.colors[c]=old[c]});
  data.categories.forEach((c,i)=>{if(!data.colors[c])data.colors[c]=PALETTE[i%PALETTE.length]})}
normalize();

let statusFilter='all';
const UA=navigator.userAgent||'';const IS_ANDROID=/Android/i.test(UA);const IS_IOS=/iPhone|iPad|iPod/i.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1);
let doneCollapsed=store.get(DONE_COLLAPSED)!=='0';
const uid=()=>globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random();
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data));return true}catch{toast('Falha ao salvar no armazenamento local.');return false}};
const opt=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};

// ---------- Cores das categorias (pela posição na lista) ----------
const catColor=c=>data.colors[c]||PALETTE[PALETTE.length-1];
const buzz=()=>{try{navigator.vibrate?.(12)}catch{}};
const shortDate=s=>{const t=parseDate(s).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'});return t.charAt(0).toUpperCase()+t.slice(1)};
const IS_TOUCH=matchMedia('(pointer:coarse)').matches;
function chip(c){const s=el('span','chip');const dot=el('i');dot.style.background=catColor(c);s.append(dot,document.createTextNode(c));return s}

// ---------- Aviso flutuante com "Desfazer" ----------
let toastTimer;
function toast(msg,action,action2){const t=$('toast');$('toastMsg').textContent=msg;
  for(const [id,a] of [['toastAction',action],['toastAction2',action2]]){const b=$(id);
    if(a){b.textContent=a.label;b.onclick=()=>{hideToast();a.run()};b.classList.remove('hidden')}else{b.onclick=null;b.classList.add('hidden')}}
  t.classList.remove('hidden');document.body.classList.add('toast-open');clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,action?6000:3500)}
function hideToast(){$('toast').classList.add('hidden');document.body.classList.remove('toast-open')}
const undoAction=snapshot=>({label:'Desfazer',run:()=>{data=JSON.parse(snapshot);save();render();toast('Ação desfeita.')}});
function withUndo(msg,change){const snapshot=JSON.stringify(data);change();save();render();toast(msg,undoAction(snapshot))}

// ---------- Janela (modal) genérica ----------
let modalResolve=null;
function openModal({title,message,fields=[],ok='Salvar',danger=false,validate,onDelete=false,autofocus=true}){
  closeSwipe();
  $('modalTitle').textContent=title;const body=$('modalBody');body.replaceChildren();$('modalError').textContent='';
  if(message)body.append(el('p','modalmsg',message));
  const inputs={};
  for(const f of fields){const id='mf_'+f.id;const lab=el('label',null,f.label);lab.htmlFor=id;let input;
    if(f.type==='check'){input=document.createElement('input');input.type='checkbox';input.id=id;input.checked=!!f.value;inputs[f.id]=input;
      const l=el('label','checkfield');l.htmlFor=id;l.append(input,document.createTextNode(' '+f.label));body.append(l);continue}
    if(f.type==='select'){input=document.createElement('select');input.append(...f.options.map(o=>opt(o,o)));}
    else{input=document.createElement('input');input.autocomplete='off';if(f.type)input.type=f.type;if(f.maxlength)input.maxLength=f.maxlength}
    input.id=id;input.value=f.value??'';inputs[f.id]=input;body.append(lab,input)}
  const okBtn=$('modalOk');okBtn.textContent=ok;okBtn.classList.toggle('dangerbtn',danger);
  $('modalDelete').classList.toggle('hidden',!onDelete);$('modalForm').querySelector('.modalactions').classList.toggle('has-del',!!onDelete);
  $('modal').classList.remove('hidden');document.body.classList.add('modal-open');pushBack('modal');
  const first=autofocus&&fields.length&&!['select','check','date'].includes(fields[0].type)?inputs[fields[0].id]:null;
  if(first){first.focus();try{first.setSelectionRange(first.value.length,first.value.length)}catch{}}else if(!IS_TOUCH)okBtn.focus();
  return new Promise(res=>{modalResolve=vals=>{res(vals)};$('modalForm').onsubmit=e=>{e.preventDefault();
    const vals={};for(const k in inputs)vals[k]=inputs[k].type==='checkbox'?inputs[k].checked:inputs[k].value;
    const err=validate?.(vals);if(err){$('modalError').textContent=err;return}closeModal(vals)}})}
function closeModal(vals=null,fromBack=false){if(!fromBack)popBack('modal');if(document.activeElement)document.activeElement.blur();$('modal').classList.add('hidden');document.body.classList.remove('modal-open');const r=modalResolve;modalResolve=null;r?.(vals)}
$('modalCancel').addEventListener('click',()=>closeModal());
$('modalDelete').addEventListener('click',()=>closeModal('delete'));
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modalResolve)closeModal()});

// ---------- Ações sobre pendências ----------
async function editItem(x){
  const cats=data.categories.includes(x.category)?data.categories:[x.category,...data.categories];
  const v=await openModal({title:'Editar pendência',autofocus:!IS_TOUCH,onDelete:true,fields:[{id:'title',label:'Descrição da atividade',value:x.title,maxlength:250},{id:'date',label:'Data',type:'date',value:x.date},{id:'category',label:'Categoria',type:'select',options:cats,value:x.category},{id:'important',label:'⭐ Importante (fica no topo da lista)',type:'check',value:x.important}],
    validate:v=>!v.title.trim()?'A atividade não pode ficar vazia.':!/^\d{4}-\d{2}-\d{2}$/.test(v.date)?'Informe uma data válida.':null});
  if(!v)return;if(v==='delete')return deleteItem(x);
  const item=data.items.find(i=>i.id===x.id);if(!item)return;
  const snapshot=JSON.stringify(data),moved=v.date!==item.date;
  item.title=v.title.trim().slice(0,250);item.category=v.category;item.date=v.date;if(v.important)item.important=true;else delete item.important;
  save();render();
  if(moved)toast(`Movida para ${shortDate(v.date)}.`,undoAction(snapshot),{label:'Ver dia',run:()=>{$('search').value='';$('date').value=v.date;render()}});
  else toast('Pendência atualizada.',undoAction(snapshot))}
function deleteItem(x){buzz();withUndo('Pendência excluída.',()=>{data.items=data.items.filter(i=>i.id!==x.id)})}
function toggleDone(x,done){const item=data.items.find(i=>i.id===x.id);if(!item)return;item.done=done;if(done)buzz();save();render()}

// ---------- Deslizar para revelar ações ----------
let openRow=null;
function closeSwipe(){if(openRow){openRow.style.transform='';openRow.closest('.itemwrap')?.classList.remove('open-left','open-right');openRow=null}}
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

// ---------- Renderização ----------
function itemRow(x,showDate=false){
  const wrap=el('div','itemwrap'+(x.done?' done':''));
  const bg=el('div','swipebg');const bEdit=el('button','bgedit','✎ Editar');bEdit.type='button';bEdit.addEventListener('click',()=>{closeSwipe();editItem(x)});
  const bDel=el('button','bgdel','🗑 Excluir');bDel.type='button';bDel.addEventListener('click',()=>{closeSwipe();deleteItem(x)});bg.append(bEdit,bDel);
  const row=el('div','item'+(x.done?' done':''));
  const lab=el('label','check');const check=document.createElement('input');check.type='checkbox';check.checked=!!x.done;check.setAttribute('aria-label',(x.done?'Reabrir ':'Concluir ')+x.title);check.addEventListener('change',()=>toggleDone(x,check.checked));lab.append(check);
  const text=el('div','text');text.setAttribute('role','button');text.tabIndex=0;text.setAttribute('aria-label','Editar '+x.title);
  const tl=el('div','title'+(x.important?' imp':''));if(x.important)tl.append(el('span','star','★ '));tl.append(document.createTextNode(x.title));
  const meta=el('div','meta');meta.append(chip(x.category));if(showDate){const d=el('span','datetag'+(!x.done&&x.date<today()?' late':''),shortDate(x.date));meta.append(d)}
  text.append(tl,meta);
  text.addEventListener('click',()=>{if(openRow){closeSwipe();return}editItem(x)});
  text.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();editItem(x)}});
  const actions=el('div','actions');const e1=el('button',null,'Editar');e1.type='button';e1.addEventListener('click',()=>editItem(x));const e2=el('button','danger','Excluir');e2.type='button';e2.addEventListener('click',()=>deleteItem(x));actions.append(e1,e2);
  row.append(lab,text,actions);wrap.append(bg,row);enableSwipe(wrap,row);return wrap}

function dateLabel(date){const d=parseDate(date);const diff=daysBetween(today(),date);
  const rel=diff===0?'Hoje':diff===-1?'Ontem':diff===1?'Amanhã':'';
  let s=d.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});s=s.charAt(0).toUpperCase()+s.slice(1);
  $('dateLabel').replaceChildren(document.createTextNode(s));if(rel){const b=el('span','relbadge',rel);$('dateLabel').append(' ',b)}}

function previousCandidates(date){return data.items.filter(x=>x.date<date&&!x.done)}

function render(){
  openRow=null;
  const date=$('date').value,items=data.items.filter(x=>x.date===date);
  dateLabel(date);
  const pend=items.filter(x=>!x.done).length,done=items.length-pend;
  $('total').textContent=items.length;$('pending').textContent=pend;$('completed').textContent=done;
  document.querySelectorAll('.stat').forEach(b=>{const a=b.dataset.filter===statusFilter;b.classList.toggle('active',a);b.setAttribute('aria-pressed',a)});
  // selects de categoria
  const selected=$('category').value;$('category').replaceChildren(...data.categories.map(c=>opt(c,c)));if(data.categories.includes(selected))$('category').value=selected;
  const cat=$('catFilter').value;$('catFilter').replaceChildren(opt('','Todas'),...data.categories.map(c=>opt(c,c)));$('catFilter').value=data.categories.includes(cat)?cat:'';
  // lista
  const catF=$('catFilter').value,q=$('search').value.trim().toLocaleLowerCase('pt-BR');
  const sortFn=(a,b)=>(!!b.important-!!a.important)||a.title.localeCompare(b.title,'pt-BR',{sensitivity:'base',numeric:true});
  const list=$('list');list.replaceChildren();
  const showPending=statusFilter!=='done',showDone=statusFilter!=='pending';
  const okStatus=x=>x.done?showDone:showPending;
  if(q){ // V13: busca em todos os dias
    const res=data.items.filter(x=>(!catF||x.category===catF)&&okStatus(x)&&(x.title+' '+x.category).toLocaleLowerCase('pt-BR').includes(q))
      .sort((a,b)=>(a.done-b.done)||b.date.localeCompare(a.date)||sortFn(a,b));
    list.append(el('p','resultcount',res.length?`${res.length} resultado${res.length===1?'':'s'} em todos os dias`:'Nenhuma pendência encontrada.'));
    res.slice(0,200).forEach(x=>list.append(itemRow(x,true)));
  }else{
    const byCat=items.filter(x=>!catF||x.category===catF);
    const pending=byCat.filter(x=>!x.done).sort(sortFn),finished=byCat.filter(x=>x.done).sort(sortFn);
    // V13: atrasadas aparecem no dia de hoje
    const late=date===today()&&showPending?previousCandidates(date).filter(x=>!catF||x.category===catF).sort((a,b)=>a.date.localeCompare(b.date)||sortFn(a,b)):[];
    if(late.length){const lc=store.get(LATE_COLLAPSED)==='1';const t=el('button','donetoggle latetoggle',`${lc?'▸':'▾'} ⚠ Atrasadas (${late.length})`);t.type='button';t.setAttribute('aria-expanded',!lc);
      t.addEventListener('click',()=>{store.set(LATE_COLLAPSED,lc?'0':'1');render()});list.append(t);if(!lc)late.forEach(x=>list.append(itemRow(x,true)));
      if(pending.length||finished.length)list.append(el('div','sep','Hoje'))}
    if(showPending)pending.forEach(x=>list.append(itemRow(x)));
    if(showDone&&finished.length){
      if(statusFilter==='all'){const t=el('button','donetoggle',`${doneCollapsed?'▸':'▾'} Concluídas (${finished.length})`);t.type='button';t.setAttribute('aria-expanded',!doneCollapsed);
        t.addEventListener('click',()=>{doneCollapsed=!doneCollapsed;store.set(DONE_COLLAPSED,doneCollapsed?'1':'0');render()});list.append(t);if(!doneCollapsed)finished.forEach(x=>list.append(itemRow(x)))}
      else finished.forEach(x=>list.append(itemRow(x)))}
    const visible=(showPending?pending.length:0)+(showDone?finished.length:0)+late.length;
    if(!visible){const msg=!items.length?'Nada para este dia. Toque em + para adicionar.':statusFilter==='pending'&&!catF?'Tudo concluído por hoje! 🎉':'Nenhuma atividade neste filtro.';list.append(el('p','empty',msg))}
  }
  // botão trazer
  const n=previousCandidates(date).length;$('copy').classList.toggle('hidden',!n||!!q);
  $('copy').textContent=`↪ Trazer ${n} pendência${n===1?'':'s'} anterior${n===1?'':'es'}`;
  // categorias (ajustes)
  const cats=$('categories');cats.replaceChildren();
  data.categories.forEach(c=>{const row=el('div','catrow');const name=el('span');name.append(chip(c));const actions=el('div','actions');
    const cb=el('button','colorbtn');cb.type='button';cb.setAttribute('aria-label','Trocar cor de '+c);cb.title='Trocar cor';const sw=el('i');sw.style.background=catColor(c);cb.append(sw);
    cb.addEventListener('click',()=>{const i=PALETTE.indexOf(data.colors[c]);data.colors[c]=PALETTE[(i+1)%PALETTE.length];save();render()});
    const ed=el('button',null,'Renomear');ed.type='button';ed.addEventListener('click',()=>renameCategory(c));
    const del=el('button','danger','Excluir');del.type='button';del.addEventListener('click',()=>deleteCategory(c));
    actions.append(cb,ed,del);row.append(name,actions);cats.append(row)});
  renderBackup()}

// ---------- Categorias ----------
async function renameCategory(c){const v=await openModal({title:'Renomear categoria',fields:[{id:'name',label:'Novo nome',value:c,maxlength:45}],
  validate:v=>{const n=v.name.trim();return !n?'Informe um nome.':data.categories.some(a=>a.toLowerCase()===n.toLowerCase()&&a!==c)?'Já existe uma categoria com esse nome.':null}});
  if(!v)return;const n=v.name.trim().slice(0,45);if(n===c)return;
  data.categories=data.categories.map(a=>a===c?n:a);data.colors[n]=data.colors[c];delete data.colors[c];data.items.forEach(i=>{if(i.category===c)i.category=n});save();render();toast('Categoria renomeada.')}
async function deleteCategory(c){if(data.categories.length<=1)return toast('Mantenha pelo menos uma categoria.');
  const others=data.categories.filter(a=>a!==c);const count=data.items.filter(i=>i.category===c).length;
  const v=await openModal({title:`Excluir “${c}”?`,message:count?`${count} atividade(s) desta categoria serão movidas para:`:'Nenhuma atividade usa esta categoria.',
    fields:count?[{id:'to',label:'Mover para',type:'select',options:others,value:others[0]}]:[],ok:'Excluir',danger:true});
  if(!v)return;const to=v.to||others[0];
  withUndo('Categoria excluída.',()=>{data.items.forEach(i=>{if(i.category===c)i.category=to});data.categories=others;delete data.colors[c]})}
$('catForm').addEventListener('submit',e=>{e.preventDefault();const c=$('newCat').value.trim().slice(0,45);if(!c||data.categories.some(x=>x.toLowerCase()===c.toLowerCase()))return toast('Categoria inválida ou já existente.');data.colors[c]=nextColor();data.categories.push(c);$('newCat').value='';save();render();toast('Categoria criada.')});

// ---------- Cadastro ----------
$('addForm').addEventListener('submit',e=>{e.preventDefault();const title=$('title').value.trim();if(!title)return;data.items.push({id:uid(),date:$('date').value,title:title.slice(0,250),category:$('category').value,done:false});if(save()){$('title').value='';$('title').blur();render();toast('Pendência adicionada.');requestAnimationFrame(()=>{document.body.classList.remove('keyboard-open');window.scrollTo({left:0,top:window.scrollY,behavior:'instant'})})}});

// ---------- Trazer pendências anteriores ----------
$('copy').addEventListener('click',()=>{const date=$('date').value;const key=x=>x.title.trim().toLowerCase()+'|'+x.category.toLowerCase();
  const candidates=previousCandidates(date).sort((a,b)=>b.date.localeCompare(a.date));if(!candidates.length)return;
  let moved=0,dropped=0;
  withUndo('',()=>{const existing=new Set(data.items.filter(x=>x.date===date).map(key));const drop=new Set();
    for(const x of candidates){const k=key(x);if(existing.has(k))drop.add(x.id);else{x.date=date;existing.add(k);moved++}}
    dropped=drop.size;data.items=data.items.filter(x=>!drop.has(x.id))});
  $('toastMsg').textContent=`${moved} pendência(s) trazida(s)`+(dropped?`, ${dropped} duplicada(s) removida(s).`:'.')});

// ---------- Navegação de datas e filtros ----------
for(const [id,delta] of [['prev',-1],['next',1]])$(id).addEventListener('click',()=>{const d=parseDate($('date').value);$('date').value=localDate(new Date(d.getFullYear(),d.getMonth(),d.getDate()+delta));render()});
$('today').addEventListener('click',()=>{$('date').value=today();render()});
$('date').addEventListener('change',()=>{if(!$('date').value)$('date').value=today();render()});
$('catFilter').addEventListener('change',render);
$('search').addEventListener('input',render);
$('search').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur()});
document.querySelectorAll('.stat').forEach(b=>b.addEventListener('click',()=>{statusFilter=b.dataset.filter;render()}));

// ---------- Tema ----------
function theme(v){document.body.classList.toggle('dark',v==='dark');$('theme').textContent=v==='dark'?'☀️ Claro':'🌙 Escuro';store.set(THEME,v)}
$('theme').addEventListener('click',()=>theme(document.body.classList.contains('dark')?'light':'dark'));
theme(store.get(THEME)||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));

// ---------- Backup ----------
function renderBackup(){const last=store.get(LAST_BACKUP);const days=last?daysBetween(last,today()):null;
  $('lastBackup').textContent=last?`Último backup: ${parseDate(last).toLocaleDateString('pt-BR')}${days===0?' (hoje)':days===1?' (ontem)':` (há ${days} dias)`}`:'Nenhum backup feito neste aparelho.';
  const need=data.items.length>0&&(days===null||days>=7);$('backupBanner').classList.toggle('hidden',!need);
  $('backupMsg').textContent=days===null?'Você ainda não fez backup.':`Último backup há ${days} dias.`}
function markBackup(msg){store.set(LAST_BACKUP,today());renderBackup();toast(msg)}
function downloadBackup(json,name){const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);markBackup('Backup exportado.')}
function backupFile(json,name){if(!(navigator.share&&navigator.canShare&&typeof File==='function'))return null;for(const type of ['application/json','text/plain']){try{const f=new File([json],name,{type});if(navigator.canShare({files:[f]}))return f}catch{}}return null}
async function shareBackup(file,json,name){try{await navigator.share({files:[file],title:'Backup Pendências Diárias'});markBackup('Backup salvo.')}catch(err){if(err&&err.name==='AbortError')toast('Backup cancelado.');else downloadBackup(json,name)}}
// V11: iPhone abre o menu Compartilhar (Salvar em Arquivos → Downloads); Android e computador baixam direto em Downloads (Android oferece "Compartilhar" no aviso).
function exportBackup(){const json=JSON.stringify(data,null,2),name='backup-pendencias-'+today()+'.json';const file=backupFile(json,name);
  if(IS_IOS&&file)return shareBackup(file,json,name);
  downloadBackup(json,name);
  if(IS_ANDROID&&file)toast('Backup salvo em Downloads.',{label:'Compartilhar',run:()=>shareBackup(file,json,name)})}
function backupHint(){$('backupHint').innerHTML=IS_IOS?'No iPhone, toque em <b>Salvar em Arquivos</b> e escolha a pasta <b>Downloads</b>. Também dá para enviar por e-mail, WhatsApp ou Drive.':IS_ANDROID?'No Android, o arquivo vai para a pasta <b>Downloads</b>. Use <b>Compartilhar</b> no aviso para enviar ao Drive, e-mail ou WhatsApp.':'O arquivo será salvo na pasta de downloads do navegador.'}
$('export').addEventListener('click',exportBackup);$('bannerBackup').addEventListener('click',exportBackup);
$('import').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const obj=JSON.parse(await file.text());
  if(!obj||!Array.isArray(obj.categories)||!Array.isArray(obj.items)||!obj.categories.length||!obj.categories.every(c=>typeof c==='string')||!obj.items.every(i=>typeof i.id==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(i.date)&&typeof i.title==='string'&&typeof i.category==='string'&&typeof i.done==='boolean'))throw Error('Formato inválido');
  const ok=await openModal({title:'Importar backup?',message:`O arquivo tem ${obj.items.length} atividade(s) e ${obj.categories.length} categoria(s). Todos os dados atuais serão substituídos.`,ok:'Substituir',danger:true});if(!ok)return;
  withUndo('Backup importado.',()=>{data={categories:[...new Set(obj.categories)],items:obj.items,colors:obj.colors};normalize()})}catch(err){toast('Não foi possível importar: '+err.message)}finally{e.target.value=''}});

// ---------- Botão Voltar (Android) ----------
const backStack=[];let ignorePops=0;
function pushBack(kind){backStack.push(kind);history.pushState({pend:kind},'')}
function popBack(kind){const i=backStack.lastIndexOf(kind);if(i<0)return;backStack.splice(i,1);ignorePops++;history.back()}
window.addEventListener('popstate',()=>{if(ignorePops>0){ignorePops--;return}const kind=backStack.pop();
  if(kind==='modal'&&modalResolve)closeModal(null,true);else if(kind==='settings')tab('agenda',true);else if(openRow)closeSwipe()});

// ---------- Abas ----------
function tab(name,fromBack=false){closeSwipe();const onSettings=document.body.classList.contains('on-settings');if(name==='settings'&&!onSettings)pushBack('settings');else if(name==='agenda'&&onSettings&&!fromBack)popBack('settings');$('agenda').classList.toggle('hidden',name!=='agenda');$('settings').classList.toggle('hidden',name!=='settings');document.body.classList.toggle('on-settings',name==='settings');
  for(const [id,isActive] of [['tabAgenda',name==='agenda'],['tabSettings',name==='settings']]){$(id).classList.toggle('active',isActive);if(isActive)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')}hideToast();window.scrollTo(0,0)}
$('tabAgenda').addEventListener('click',()=>tab('agenda'));$('tabSettings').addEventListener('click',()=>tab('settings'));
$('bannerLater').addEventListener('click',()=>$('backupBanner').classList.add('hidden'));

// ---------- Botão flutuante "+" ----------
$('fab').addEventListener('click',()=>{const t=$('title');t.focus({preventScroll:true});$('addSection').scrollIntoView({block:'end',behavior:'smooth'})});
if('IntersectionObserver'in window)new IntersectionObserver(([en])=>document.body.classList.toggle('form-visible',en.isIntersecting),{threshold:.6}).observe($('addSection'));

$('appVersion').textContent=APP_VERSION;$('appVersionFooter').textContent=APP_VERSION;
$('date').value=today();render();backupHint();
// V13: ao voltar para o app, atualiza "Hoje" se virou o dia e procura versão nova
let shownToday=today(),swReg=null;
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;const t=today();
  if(t!==shownToday){if($('date').value===shownToday)$('date').value=t;shownToday=t;render()}swReg?.update().catch(()=>{})});
// V13: aviso "Nova versão disponível"
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
  const offer=w=>{$('updateBanner').classList.remove('hidden');$('updateNow').onclick=()=>{$('updateNow').disabled=true;w.postMessage('skipWaiting')}};
  let reloading=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloading){reloading=true;location.reload()}});
  navigator.serviceWorker.register('./sw.js').then(reg=>{swReg=reg;if(reg.waiting&&navigator.serviceWorker.controller)offer(reg.waiting);
    reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)offer(w)})})})
  .catch(()=>toast('Não foi possível ativar o cache offline.'))}

// iOS Safari: mantém o formulário visível com o teclado aberto e restaura a tela ao fechar.
(function(){const input=$('title'),section=$('addSection');let baseHeight=window.visualViewport?.height||window.innerHeight;let focused=false;let timer;
function reposition(){if(!focused)return;const vv=window.visualViewport;const height=vv?.height||window.innerHeight;const keyboard=baseHeight-height>110;document.body.classList.toggle('keyboard-open',keyboard);if(keyboard){clearTimeout(timer);timer=setTimeout(()=>{const r=section.getBoundingClientRect();const visibleBottom=(vv?.offsetTop||0)+height;if(r.bottom>visibleBottom-10)window.scrollBy({top:r.bottom-visibleBottom+12,left:0,behavior:'smooth'});},100)}}
input.addEventListener('focus',()=>{focused=true;baseHeight=Math.max(baseHeight,window.visualViewport?.height||window.innerHeight);setTimeout(reposition,250)});
input.addEventListener('blur',()=>{focused=false;clearTimeout(timer);setTimeout(()=>{document.body.classList.remove('keyboard-open');window.scrollTo(window.scrollX,window.scrollY)},180)});
window.visualViewport?.addEventListener('resize',reposition);window.visualViewport?.addEventListener('scroll',reposition);
window.addEventListener('resize',()=>{if(!focused)baseHeight=window.visualViewport?.height||window.innerHeight});
})();
