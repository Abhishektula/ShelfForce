// Cache public application shell only. No API, identity, employee or project response is cached.
const NAME='shelfforce-shell-v2-1',ASSETS=['/','/app.js','/styles.css','/manifest.webmanifest','/icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('shelfforce-shell-')&&k!==NAME).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!ASSETS.includes(u.pathname)||u.search)return;e.respondWith(fetch(e.request).then(r=>{if(r.ok&&r.type==='basic'){const copy=r.clone();e.waitUntil(caches.open(NAME).then(c=>c.put(e.request,copy)));}return r;}).catch(()=>caches.match(e.request)));});
