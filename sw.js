const key='midijc-v2', files=['./','./index.html','./style.css','./app.js','./engine.mjs','./worklet.js','./app.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(x=>Promise.all(x.filter(v=>v.startsWith('midijc-')&&v!==key).map(v=>caches.delete(v)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  e.respondWith(caches.match(e.request).then(v=>v||fetch(e.request)));
});
