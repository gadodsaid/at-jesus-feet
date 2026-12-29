const C='at-jesus-feet-v5';
const ASSETS=['.','index.html','styles.css?v=5','app.js?v=5','manifest.webmanifest','OneSignalSDKWorker.js','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 // لا نتدخل إلا بطلبات GET من نفس الموقع؛ طلبات قاعدة البيانات تمر مباشرة بلا تخزين
 if(e.request.method!=='GET'||url.origin!==self.location.origin)return;
 e.respondWith(fetch(e.request).then(res=>{
  if(res.ok){const cl=res.clone();caches.open(C).then(c=>c.put(e.request,cl)).catch(()=>{})}
  return res;
 }).catch(async()=>{
  const cached=await caches.match(e.request,{ignoreSearch:true});
  if(cached)return cached;
  if(e.request.mode==='navigate')return caches.match('index.html');
  return Response.error();
 }));
});
