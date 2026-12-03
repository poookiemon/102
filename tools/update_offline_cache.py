"""Build an isolated /102/ offline cache from the files this application serves."""
from pathlib import Path
import hashlib,json
R=Path(__file__).resolve().parents[1]
assets=['./']+[p.name for p in R.iterdir()if p.suffix in ['.html','.js','.css','.webmanifest']and p.name!='sw.js']
for folder in ['assets','data','vendor','pdf']:
 assets += [p.relative_to(R).as_posix()for p in sorted((R/folder).rglob('*'))if p.is_file()and p.suffix not in ['.md'] and 'lectures' not in p.relative_to(R).parts]
assets += [name for name in ['anki/collection.anki2','anki/CVS102-All.apkg','anki/media-index.json','audit/COVERAGE.md','audit/coverage.json','audit/course-notes-coverage.json'] if (R/name).is_file()]
assets=sorted(set(assets));h=hashlib.sha256()
for name in assets:
 if name!='./':h.update(name.encode());h.update((R/name).read_bytes())
s="""const BASE=new URL('./',self.location.href),PREFIX='cvs102-'+encodeURIComponent(BASE.pathname)+'-',CACHE=PREFIX+'__VERSION__',ASSETS=__ASSETS__;
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(path=>new Request(new URL(path,BASE),{cache:'reload'}))))));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))),self.clients.claim()])));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname))return;event.respondWith((async()=>{const cache=await caches.open(CACHE),saved=await caches.match(event.request);if(saved)return saved;try{const response=await fetch(event.request);if(response.ok&&url.pathname.includes('/assets/lectures/')){const pages=await caches.open('cvs102-course-pages-v1');await pages.put(event.request,response.clone());}return response;}catch(error){if(event.request.mode==='navigate')return cache.match(new URL('index.html',BASE));throw error;}})());});
""".replace('__VERSION__',h.hexdigest()[:16]).replace('__ASSETS__',json.dumps(assets))
(R/'sw.js').write_text(s);print('Offline cache includes',len(assets),'files; version',h.hexdigest()[:16])
