// Pendências Diárias — cache offline. A versão vem de version.js (não edite aqui).
const VERSION=new URL(self.location).searchParams.get('v')||(importScripts('./version.js'),self.APP_VERSION);
const CACHE='pendencias-diarias-'+VERSION;
const FILES=['./','./index.html','./styles.css','./version.js','./manifest.webmanifest',
  './main.js','./util.js','./store.js','./ui.js','./tasks.js','./taskform.js','./cats.js','./render.js',
  './icon-192.png','./apple-touch-icon.png','./icon-512.png','./icon-maskable-192.png','./icon-maskable-512.png'];

// Instala e fica aguardando: o app mostra "Nova versão disponível" e só troca quando o usuário toca em Atualizar.
// Se for a mesma versão já instalada (apenas reinstalação), troca sozinho.
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const had=await caches.has(CACHE);
  const c=await caches.open(CACHE);await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
  if(had)self.skipWaiting();
})()));
self.addEventListener('message',e=>{if(e.data==='skipWaiting')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==self.location.origin)return;
  if(url.searchParams.has('check'))return; // verificação de versão: sempre pela rede
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
