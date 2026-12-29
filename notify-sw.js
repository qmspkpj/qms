// Notifikasi lokal sahaja. Tiada cache laman atau Web Push.
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const url=new URL("index.html",self.registration.scope).href;
 event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async clients=>{
   const match=clients.find(c=>c.url===url||c.url===self.registration.scope);
   if(match){await match.focus();return;}
   await self.clients.openWindow(url);
 }));
});
