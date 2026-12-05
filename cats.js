// Categorias: criar, renomear, excluir, trocar cor
import {PALETTE} from './util.js';
import {data,commit} from './store.js';
import {openModal,toast,withUndo} from './ui.js';

export const catColor=c=>data.colors[c]||PALETTE[PALETTE.length-1];
const nextColor=()=>{const used=new Set(Object.values(data.colors));return PALETTE.find(c=>!used.has(c))||PALETTE[data.categories.length%PALETTE.length]};

export function addCategory(name){
  const c=name.trim().slice(0,45);
  if(!c||data.categories.some(x=>x.toLowerCase()===c.toLowerCase())){toast('Categoria inválida ou já existente.');return false}
  data.colors[c]=nextColor();data.categories.push(c);commit();toast('Categoria criada.');return true;
}
export async function renameCategory(c){
  const v=await openModal({title:'Renomear categoria',fields:[{id:'name',label:'Novo nome',value:c,maxlength:45}],
    validate:v=>{const n=v.name.trim();return !n?'Informe um nome.':data.categories.some(a=>a.toLowerCase()===n.toLowerCase()&&a!==c)?'Já existe uma categoria com esse nome.':null}});
  if(!v)return;const n=v.name.trim().slice(0,45);if(n===c)return;
  data.categories=data.categories.map(a=>a===c?n:a);data.colors[n]=data.colors[c];delete data.colors[c];
  data.items.forEach(i=>{if(i.category===c)i.category=n});commit();toast('Categoria renomeada.');
}
export async function deleteCategory(c){
  if(data.categories.length<=1)return toast('Mantenha pelo menos uma categoria.');
  const others=data.categories.filter(a=>a!==c),count=data.items.filter(i=>i.category===c).length;
  const v=await openModal({title:`Excluir “${c}”?`,message:count?`${count} atividade(s) desta categoria serão movidas para:`:'Nenhuma atividade usa esta categoria.',
    fields:count?[{id:'to',label:'Mover para',type:'select',options:others,value:others[0]}]:[],ok:'Excluir',danger:true});
  if(!v)return;const to=v.to||others[0];
  withUndo('Categoria excluída.',()=>{data.items.forEach(i=>{if(i.category===c)i.category=to});data.categories=others;delete data.colors[c]});
}
export function cycleColor(c){const i=PALETTE.indexOf(data.colors[c]);data.colors[c]=PALETTE[(i+1)%PALETTE.length];commit()}
