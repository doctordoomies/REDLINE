# fetch Poly Haven files listed by its API, checking each published MD5
import json,sys,os,hashlib,subprocess,concurrent.futures as c
def get(u): return subprocess.run(['curl','-sfL','--retry','2','-m','150',u],capture_output=True,check=True).stdout
def save(url,md5,path):
  os.makedirs(os.path.dirname(path),exist_ok=True)
  if os.path.exists(path) and hashlib.md5(open(path,'rb').read()).hexdigest()==md5:return
  b=get(url);assert hashlib.md5(b).hexdigest()==md5,url;open(path,'wb').write(b)
jobs=[]
for spec in sys.argv[1:]:
  kind,id,res=spec.split(':');d=json.loads(get('https://api.polyhaven.com/files/'+id))
  if kind=='t':
    for m in('Diffuse','nor_gl','arm'):f=d[m][res]['jpg'];jobs.append((f['url'],f['md5'],f'tex/{id}/{os.path.basename(f["url"])}'))
  if kind=='h':f=d['hdri'][res]['hdr'];jobs.append((f['url'],f['md5'],f'{id}_{res}.hdr'.join(['hd/',''])))
  if kind=='m':
    f=d['gltf'][res]['gltf'];jobs.append((f['url'],f['md5'],f'mod/{id}/{id}.gltf'))
    for p,i in f['include'].items():jobs.append((i['url'],i['md5'],f'mod/{id}/{p}'))
with c.ThreadPoolExecutor(8) as x:list(x.map(lambda j:save(*j),jobs))
print(len(jobs),'files ok')
