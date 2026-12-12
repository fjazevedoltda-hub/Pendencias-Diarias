// Dados: carregar, validar/migrar, salvar, cópias automáticas e proteção do armazenamento
import {uid,nowISO,today,DATE_RE,TIME_RE,PALETTE,REPEATS} from './util.js';

export const KEY='pendencias-pwa-v1',SNAP_KEY='pendencias-snapshots',SCHEMA=2,SNAP_DAYS=7;
export let data;
export let loadProblem=null;
const listeners=[];let onError=null;
export let changeCount=0; // aumenta a cada alteração salva (usado pelo Desfazer)
export const onChange=f=>listeners.push(f);
export const onSaveError=f=>{onError=f};
export const notify=()=>listeners.forEach(f=>f());

// Aceita dados de qualquer versão (V1 a V14) e devolve no formato atual (schemaVersion 2).
export function migrate(obj){
  if(!obj||typeof obj!=='object'||!Array.isArray(obj.items)||!Array.isArray(obj.categories))throw Error('formato inválido');
  const now=nowISO(),cats=[],seen=new Set();
  const addCat=c=>{const n=String(c).trim().slice(0,45);if(n&&!seen.has(n.toLowerCase())){seen.add(n.toLowerCase());cats.push(n)}return n};
  obj.categories.forEach(c=>{if(typeof c==='string')addCat(c)});
  const items=[],ids=new Set();
  for(const i of obj.items){
    if(!i||typeof i.title!=='string'||!i.title.trim()||!DATE_RE.test(i.date)||typeof i.category!=='string'||!i.category.trim())continue;
    const id=typeof i.id==='string'&&i.id&&!ids.has(i.id)?i.id:uid();ids.add(id);
    const category=cats.find(c=>c.toLowerCase()===i.category.trim().toLowerCase())||addCat(i.category);
    const it={id,date:i.date,title:i.title.slice(0,250),category,done:!!i.done,
      createdAt:typeof i.createdAt==='string'?i.createdAt:now,updatedAt:typeof i.updatedAt==='string'?i.updatedAt:(i.createdAt||now)};
    if(it.done&&typeof i.doneAt==='string')it.doneAt=i.doneAt;
    if(i.important)it.important=true;
    if(typeof i.notes==='string'&&i.notes.trim())it.notes=i.notes.slice(0,2000);
    if(REPEATS[i.repeat]){it.repeat=i.repeat;it.seriesId=String(i.seriesId||id);if(Number.isInteger(i.anchor))it.anchor=i.anchor}
    if(TIME_RE.test(i.remind||''))it.remind=i.remind;
    if(Number.isFinite(i.order))it.order=i.order;
    if(typeof i.nextId==='string')it.nextId=i.nextId;
    if(Number.isInteger(i.moves)&&i.moves>0)it.moves=i.moves;
    items.push(it)}
  if(obj.items.length&&!items.length)throw Error('nenhuma atividade válida no arquivo');
  if(!cats.length)['Pessoal','Trabalho','Outras'].forEach(addCat);
  const old=obj.colors&&typeof obj.colors==='object'?obj.colors:{},colors={};
  cats.forEach((c,i)=>{colors[c]=/^#[0-9a-f]{6}$/i.test(old[c]||'')?old[c]:PALETTE[i%PALETTE.length]});
  return {schemaVersion:SCHEMA,categories:cats,colors,items};
}
const defaults=()=>migrate({categories:['Pessoal','Trabalho','Outras'],items:[]});

export function load(){
  let raw=null;try{raw=localStorage.getItem(KEY)}catch{}
  if(!raw){data=defaults();return}
  try{data=migrate(JSON.parse(raw))}
  catch{loadProblem='Os dados salvos estavam danificados. Restaure uma cópia automática (aba Categorias e Backup) ou um backup.';
    try{localStorage.setItem('pendencias-danificado-'+Date.now(),raw)}catch{}data=defaults()}
}

// Cópias automáticas: guarda como os dados estavam no início de cada dia (últimos 7 dias).
export function readSnaps(){try{const o=JSON.parse(localStorage.getItem(SNAP_KEY)||'{}');return o&&typeof o==='object'?o:{}}catch{return {}}}
export function snapshotIfNeeded(){
  const t=today(),snaps=readSnaps();if(snaps[t])return;
  let cur=null;try{cur=localStorage.getItem(KEY)}catch{}if(!cur)return;
  snaps[t]=cur;for(const k of Object.keys(snaps).sort().reverse().slice(SNAP_DAYS))delete snaps[k];
  while(true){try{localStorage.setItem(SNAP_KEY,JSON.stringify(snaps));return}catch{const ks=Object.keys(snaps).sort();if(ks.length<=1)return;delete snaps[ks[0]]}}
}

export function commit(){changeCount++;snapshotIfNeeded();try{localStorage.setItem(KEY,JSON.stringify(data))}catch{onError?.()}notify()}
export const snapshot=()=>JSON.stringify(data);
export function restore(str){data=JSON.parse(str);commit()}
export function setData(d){data=d}

// Pede ao sistema para não apagar os dados do app quando faltar espaço.
export async function protectStorage(){
  try{if(!navigator.storage?.persist)return 'unsupported';if(await navigator.storage.persisted())return 'yes';return (await navigator.storage.persist())?'yes':'no'}
  catch{return 'unsupported'}
}
