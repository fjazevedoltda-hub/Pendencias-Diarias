// Componentes de interface: aviso flutuante, janela (modal), botão Voltar
import {$,el,opt,IS_TOUCH} from './util.js';
import {snapshot,restore,commit,changeCount,onChange} from './store.js';

export const ui={statusFilter:'all',reorder:false,view:'day'};
export const hooks={beforeModal:null,afterModal:null};

// ---------- Aviso flutuante (até 2 botões) ----------
let toastTimer,toastAt=-1,toastUndo=false;
export function toast(msg,a1,a2){
  toastAt=changeCount;toastUndo=!!(a1&&a1.undo);
  $('toastMsg').textContent=msg;
  for(const [id,a] of [['toastAction',a1],['toastAction2',a2]]){const b=$(id);
    if(a){b.textContent=a.label;b.onclick=()=>{hideToast();a.run()};b.classList.remove('hidden')}else{b.onclick=null;b.classList.add('hidden')}}
  $('toast').classList.remove('hidden');document.body.classList.add('toast-open');
  clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,a1?6000:3500);
}
export function hideToast(){toastUndo=false;$('toast').classList.add('hidden');document.body.classList.remove('toast-open')}
// Correção V14.8: o Desfazer só restaura se nada mais foi alterado depois do aviso.
export const undoAction=s=>{const at=changeCount;return {label:'Desfazer',undo:true,run:()=>{
  if(changeCount!==at)return toast('Não dá para desfazer: houve outra alteração depois.');restore(s);toast('Ação desfeita.')}}};
// Qualquer nova alteração esconde um aviso de Desfazer que ainda esteja na tela.
onChange(()=>{if(toastUndo&&changeCount!==toastAt&&!$('toast').classList.contains('hidden'))hideToast()});
export function withUndo(msg,change){const s=snapshot();const r=change();commit();toast(typeof msg==='function'?msg(r):msg,undoAction(s));return r}

// ---------- Botão Voltar (Android / gesto) ----------
const stack=[];let ignore=0;
export const backHandlers={};
export function pushBack(k){stack.push(k);history.pushState({pend:k},'')}
export function popBack(k){const i=stack.lastIndexOf(k);if(i<0)return;stack.splice(i,1);ignore++;history.back()}
addEventListener('popstate',()=>{if(ignore>0){ignore--;return}const k=stack.pop();(backHandlers[k]||backHandlers.none)?.()});

// ---------- Janela (modal) ----------
let resolver=null,lastSoft=null;
export const modalOpen=()=>!!resolver;
export const setModalError=msg=>{$('modalError').textContent=msg};

function buildField(f,inputs){
  const id='mf_'+f.id;let input;
  if(f.type==='check'){input=document.createElement('input');input.type='checkbox';input.id=id;input.checked=!!f.value;inputs[f.id]=input;
    const l=el('label','checkfield');l.htmlFor=id;l.append(input,document.createTextNode(' '+f.label));return [l]}
  const lab=el('label',null,f.label);lab.htmlFor=id;
  if(f.type==='select'){input=document.createElement('select');for(const o of f.options){const [v,t]=Array.isArray(o)?o:[o,o];input.append(opt(v,t))}}
  else if(f.type==='textarea'){input=document.createElement('textarea');input.rows=3}
  else{input=document.createElement('input');input.type=f.type||'text';input.autocomplete='off';if(!f.type||f.type==='text')input.enterKeyHint='done'}
  if(f.maxlength)input.maxLength=f.maxlength;if(f.placeholder)input.placeholder=f.placeholder;
  input.id=id;input.value=f.value??'';inputs[f.id]=input;
  return f.hint?[lab,input,el('p','fieldhint',f.hint)]:[lab,input];
}

// iPhone: com o teclado aberto, a janela ocupa só a área visível e o campo em edição fica à vista.
const vv=window.visualViewport;
function fitModal(){if(!vv||!resolver)return;const m=$('modal');m.style.top=vv.offsetTop+'px';m.style.height=vv.height+'px';m.style.bottom='auto'}
function unfitModal(){const m=$('modal');m.style.top=m.style.height=m.style.bottom=''}
vv?.addEventListener('resize',fitModal);vv?.addEventListener('scroll',fitModal);
$('modal').addEventListener('focusin',e=>{const t=e.target;if(!t.matches('input:not([type=checkbox]),textarea,select'))return;
  setTimeout(()=>{fitModal();const m=$('modal'),r=t.getBoundingClientRect(),mr=m.getBoundingClientRect();
    if(r.top<mr.top+8||r.bottom>mr.bottom-8)m.scrollTop+=r.top-mr.top-56},350)});

// validate pode devolver texto (bloqueia) ou {soft:true,msg} (avisa; tocar de novo confirma).
export function openModal({title,message,fields=[],quick=[],more=null,moreOpen=false,extras=[],ok='Salvar',danger=false,validate,onDelete=false,autofocus=true}){
  hooks.beforeModal?.();
  $('modalTitle').textContent=title;const body=$('modalBody');body.replaceChildren();setModalError('');lastSoft=null;
  if(message)body.append(el('p','modalmsg',message));
  const form=$('modalForm'),submit=()=>form.requestSubmit?form.requestSubmit():form.dispatchEvent(new Event('submit',{cancelable:true}));
  const inputs={};fields.forEach((f,i)=>{body.append(...buildField(f,inputs));
    if(i===0&&quick.length){const q=el('div','quickrow');q.append(el('span',null,'Adiar para:'));
      for(const x of quick){const b=el('button',null,x.label);b.type='button';b.addEventListener('click',()=>x.run(inputs,submit));q.append(b)}body.append(q)}});
  if(more){const d=el('details','more');d.open=moreOpen;d.append(el('summary',null,'Mais opções'));for(const f of more)d.append(...buildField(f,inputs));body.append(d)}
  const ex=$('modalExtras');ex.replaceChildren();
  for(const x of extras){const b=el('button',x.cls||null,x.label);b.type='button';b.addEventListener('click',()=>x.run(inputs,submit));ex.append(b)}
  ex.classList.toggle('hidden',!extras.length);
  const okBtn=$('modalOk');okBtn.textContent=ok;okBtn.classList.toggle('dangerbtn',danger);
  $('modalDelete').classList.toggle('hidden',!onDelete);form.querySelector('.modalactions').classList.toggle('has-del',!!onDelete);
  $('modal').classList.remove('hidden');$('modal').scrollTop=0;fitModal();document.body.classList.add('modal-open');pushBack('modal');
  const first=autofocus&&fields[0]&&(!fields[0].type||fields[0].type==='text')?inputs[fields[0].id]:null;
  if(first){first.focus();try{first.setSelectionRange(first.value.length,first.value.length)}catch{}}else if(!IS_TOUCH)okBtn.focus();
  return new Promise(res=>{resolver=res;form.onsubmit=e=>{e.preventDefault();
    const vals={};for(const k in inputs)vals[k]=inputs[k].type==='checkbox'?inputs[k].checked:inputs[k].value;
    const err=validate?.(vals);
    if(err){const soft=typeof err==='object'&&err.soft,key=JSON.stringify(vals);
      if(!(soft&&lastSoft===key)){setModalError(soft?err.msg:err);lastSoft=soft?key:null;return}}
    closeModal(vals)}});
}
export function closeModal(vals=null,fromBack=false){
  if(!resolver)return;if(!fromBack)popBack('modal');document.activeElement?.blur();
  $('modal').classList.add('hidden');document.body.classList.remove('modal-open');unfitModal();const r=resolver;resolver=null;r(vals);
  setTimeout(()=>hooks.afterModal?.(),400);
}
backHandlers.modal=()=>closeModal(null,true);
$('modalCancel').addEventListener('click',()=>closeModal());
$('modalDelete').addEventListener('click',()=>closeModal('delete'));
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
// Teclado: Esc fecha; Tab fica preso dentro da janela (acessibilidade)
document.addEventListener('keydown',e=>{if(!resolver)return;
  if(e.key==='Escape')return closeModal();
  if(e.key!=='Tab')return;
  const f=[...$('modal').querySelectorAll('button,input,select,textarea,summary')].filter(x=>x.offsetParent!==null&&!x.disabled);if(!f.length)return;
  const a=f[0],b=f[f.length-1];
  if(e.shiftKey&&document.activeElement===a){e.preventDefault();b.focus()}else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a.focus()}});
