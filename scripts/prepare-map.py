import json, math, subprocess, concurrent.futures, os, gzip, struct
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
BASE=json.loads(subprocess.check_output(['curl','-fsSL','https://tiles.openfreemap.org/planet']))['tiles'][0]
def vi(b,i):
 v=0;s=0
 while True:
  c=b[i];i+=1;v|=(c&127)<<s
  if not c&128:return v,i
  s+=7
def fields(b):
 i=0
 while i<len(b):
  n,i=vi(b,i);f=n>>3;w=n&7
  if w==0:v,i=vi(b,i)
  elif w==2:
   l,i=vi(b,i);v=b[i:i+l];i+=l
  elif w==5:v=struct.unpack('<f',b[i:i+4])[0];i+=4
  elif w==1:v=struct.unpack('<d',b[i:i+8])[0];i+=8
  else:raise ValueError(w)
  yield f,v
def packed(b):
 i=0
 while i<len(b):
  v,i=vi(b,i);yield v
def zz(n):return (n>>1)^(-(n&1))
def geom(b):
 a=list(packed(b));i=0;x=y=0;path=[];out=[]
 while i<len(a):
  c=a[i];i+=1;cmd=c&7;n=c>>3
  if cmd==7:
   if path and path[-1]!=path[0]:path.append(path[0])
  elif cmd in (1,2):
   for _ in range(n):
    x+=zz(a[i]);y+=zz(a[i+1]);i+=2
    if cmd==1:
     if path:out.append(path)
     path=[]
    path.append((x,y))
  else:break
 if path:out.append(path)
 return out
def tx(lon):return (lon+180)/360*2**14
def ty(lat):return (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**14
lon0,lat0=136.875,35.25
def tile(x,y):
 url=BASE.format(z=14,x=x,y=y)
 p=subprocess.run(['curl','-fsSL','--max-time','20',url],capture_output=True)
 if p.returncode:return (x,y,[],p.stderr.decode()[:200])
 b=p.stdout
 if b[:2]==b'\x1f\x8b':b=gzip.decompress(b)
 result=[]
 for f,layer in fields(b):
  if f!=3:continue
  lf=list(fields(layer)); name=next(v.decode() for k,v in lf if k==1)
  if name not in ('building','transportation','water','landuse','park','waterway'):continue
  keys=[v.decode() for k,v in lf if k==3]; values=[]
  for k,v in lf:
   if k==4:
    vv=list(fields(v));typ,val=vv[0];values.append(val.decode() if typ==1 else zz(val) if typ==6 else val)
  extent=next((v for k,v in lf if k==5),4096)
  for k,v in lf:
   if k!=2:continue
   ff=dict(fields(v));pairs=list(packed(ff.get(2,b''))); attrs={keys[a]:values[b] for a,b in zip(pairs[::2],pairs[1::2])}; g=ff.get(4)
   if not g:continue
   typ=ff.get(3);height=attrs.get('render_height') or 7
   if name=='building' and attrs.get('hide_3d'):continue
   for path in geom(g):
    if len(path)<2:continue
    pts=[]
    for px,py in path:
     lon=(x+px/extent)/2**14*360-180
     lat=math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+py/extent)/2**14))))
     east=round((lon-lon0)*111320*math.cos(math.radians(lat0)),1); north=round((lat-lat0)*111132,1)
     pts += [east,north]
    # omit small duplicate interior rings and features beyond region
    if name=='building' and len(path)<4:continue
    result.append([name,typ,round(float(height),1) if name=='building' else attrs.get('class',''),pts])
 return x,y,result,''
tiles=[(x,y) for x in range(int(tx(136.824)),int(tx(136.93))+1) for y in range(int(ty(35.288)),int(ty(35.213))+1)]
out=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
 for x,y,res,err in ex.map(lambda t:tile(*t),tiles):
  print(x,y,len(res),err,flush=True);out+=res
from collections import Counter
out2=[]
for l,t,c,xy in out:
 if not any(-3500<=x<=3500 and -3200<=y<=3200 for x,y in zip(xy[::2],xy[1::2])):continue
 q=[]
 for x,y in zip(xy[::2],xy[1::2]):
  pt=[round(x),round(y)]
  if q[-2:]!=pt:q.extend(pt)
 if len(q)>=4 and (l!='building' or len(q)>=8):out2.append([l,t,c,q])
out=out2
print('TOTAL',len(out),Counter(v[0] for v in out))
(ROOT/'dist'/'city-data.json').write_text(json.dumps(out,separators=(',',':')))
