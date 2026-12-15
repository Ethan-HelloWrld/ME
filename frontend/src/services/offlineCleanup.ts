/** Retire the old app-shell worker; authenticated API responses must never be cached. */
export function isLegacyAppWorker(scriptURL:string,scope:string,origin:string):boolean {
  try { const url=new URL(scriptURL); return url.origin===origin && scope===`${origin}/` && ['/sw.js','/dev-sw.js'].includes(url.pathname); } catch { return false; }
}
export async function clearAppCaches(storage:CacheStorage,origin:string) {
  for(const name of await storage.keys()) {
    if(name.startsWith('deego-')) {await storage.delete(name);continue;}
    if(!name.startsWith('workbox-'))continue;
    const cache=await storage.open(name);
    const requests=await cache.keys();
    if(requests.some(request=>{const url=new URL(request.url);return url.origin===origin && (url.pathname==='/index.html'||url.pathname==='/src/main.tsx'||url.pathname.startsWith('/assets/index-'));})) await storage.delete(name);
  }
}
export async function retireLegacyOfflineState():Promise<boolean> {
  if(typeof window==='undefined')return false;
  let retiredController=false;
  try {
    if('serviceWorker' in navigator) {
      const controller=navigator.serviceWorker.controller;
      for(const registration of await navigator.serviceWorker.getRegistrations()) {
        const script=registration.active?.scriptURL||registration.waiting?.scriptURL||registration.installing?.scriptURL;
        if(script&&isLegacyAppWorker(script,registration.scope,location.origin)) {
          const removed=await registration.unregister();
          if(removed && controller?.scriptURL===script)retiredController=true;
        }
      }
    }
    if('caches' in window)await clearAppCaches(window.caches,location.origin);
  } catch { /* Browsers may disable storage; HTTP requests still use no-store. */ }
  try {window.localStorage.removeItem('deego_sahara_state_v3');}catch { /* No runtime seed reads. */ }
  return retiredController;
}
