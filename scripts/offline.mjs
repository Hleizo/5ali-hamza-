import { readdirSync, writeFileSync } from "node:fs";
const assets = readdirSync("out", { recursive: true })
  .map((s) => "/" + s.replaceAll("\\", "/"))
  .filter(
    (s) =>
      /\.(html|css|js|mjs|svg|png|woff2|ttf|pfb|wasm|gz|webmanifest)$/.test(
        s,
      ) &&
      !s.startsWith("/404") &&
      s !== "/sw.js" &&
      !s.includes("_not-found"),
  )
  .map((s) => (s.endsWith("/index.html") ? s.slice(0, -10) : s));
writeFileSync(
  "out/sw.js",
  `const name='daftari-${Date.now()}', assets=${JSON.stringify(assets)}
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('daftari-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(url.origin!==location.origin||e.request.method!=='GET')return; const key=e.request.mode==='navigate'?url.pathname.replace(/\\/?$/,'/'):url.pathname;if(assets.includes(key)) e.respondWith(caches.open(name).then(c=>c.match(key)).then(r=>r||fetch(e.request)))})`,
);
