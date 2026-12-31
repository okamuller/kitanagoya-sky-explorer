/* Canvas perspective renderer for browsers without WebGL. */
class CityCanvas {
 constructor(el, data, onUpdate){
  this.canvas=document.createElement('canvas');this.canvas.className='software-map';
  el.replaceChildren(this.canvas);this.ctx=this.canvas.getContext('2d');this.onUpdate=onUpdate;
  this.origin=[136.875,35.25];this.buildings=new Map();this.ground=[];
  this.cache=new Map();this.last=null;this.pending=false;
  for(const [layer,type,kind,xy] of data){
   let x=0,y=0,n=xy.length/2;for(let i=0;i<xy.length;i+=2){x+=xy[i];y+=xy[i+1]}x/=n;y/=n;
   const f={layer,type,kind,xy,x,y};
   if(layer==='building'){const k=Math.floor(x/200)+','+Math.floor(y/200);if(!this.buildings.has(k))this.buildings.set(k,[]);this.buildings.get(k).push(f)}
   else this.ground.push(f);
  }
  new ResizeObserver(()=>{if(this.last)this.render(...this.last)}).observe(el);
 }
 xy(lon,lat){return [(lon-this.origin[0])*111320*Math.cos(this.origin[1]*Math.PI/180),(lat-this.origin[1])*111132]}
 render(pose,theme,aerial,labels,landmarks){
  this.last=[{...pose},theme,aerial,labels,landmarks];
  if(this.pending)return;this.pending=true;requestAnimationFrame(()=>{this.pending=false;this.draw(...this.last)});
 }
 draw(pose,theme,aerial,labels,landmarks){
  const c=this.canvas,ctx=this.ctx,dpr=Math.min(devicePixelRatio||1,1.5),w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return;
  if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const [cx,cy]=this.xy(pose.lon,pose.lat),p=pose.pitch*Math.PI/180,b=pose.bearing*Math.PI/180;
  const sb=Math.sin(b),cb=Math.cos(b),sp=Math.sin(p),cp=Math.cos(p),f=h*.92,zcam=pose.alt;
  const horizon=h/2-f*cp/Math.max(sp,.01);
  const grad=ctx.createLinearGradient(0,0,0,Math.max(horizon,1));grad.addColorStop(0,'#8cc2e4');grad.addColorStop(1,'#e7e9e5');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);ctx.fillStyle='#c3d1bc';ctx.fillRect(0,Math.max(horizon,0),w,h);
  const proj=(x,y,z=0)=>{const dx=x-cx,dy=y-cy,dz=z-zcam,fw=dx*sb+dy*cb;
   const depth=fw*sp-dz*cp;if(depth<4)return null;
   return [w/2+f*(dx*cb-dy*sb)/depth,h/2-f*(fw*cp+dz*sp)/depth,depth]};
  const poly=(xy,z=0)=>{let out=[];for(let i=0;i<xy.length;i+=2){let a=proj(xy[i],xy[i+1],z);if(!a)return null;out.push(a)}return out};
  const path=(pts,close=true)=>{ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);if(close)ctx.closePath()};
  const radius=Math.min(6500,Math.max(1900,zcam*16)), visible=(x,y)=>Math.hypot(x-cx,y-cy)<radius;
  const terrainColors={'water':'#87b4c7','park':'#a9c5a0','landuse':'#b7c9ae'};
  const ordered=this.ground.filter(g=>visible(g.x,g.y));
  for(const g of ordered){if(!terrainColors[g.layer]||g.type!==3)continue;let pts=poly(g.xy);if(!pts)continue;ctx.fillStyle=terrainColors[g.layer];path(pts);ctx.fill()}
  if(aerial)this.aerial(ctx,proj,pose,w,h);
  if(!aerial)for(const g of ordered){if(!['transportation','waterway'].includes(g.layer)||g.type!==2)continue;
   for(let i=2;i<g.xy.length;i+=2){let a=proj(g.xy[i-2],g.xy[i-1]),b=proj(g.xy[i],g.xy[i+1]);if(!a||!b)continue;const depth=(a[2]+b[2])/2;
    if(depth>radius)continue;let rw=g.layer==='waterway'?3:({motorway:15,trunk:11,primary:10,secondary:8,tertiary:6,minor:4,service:2,rail:3}[g.kind]||2.4);
    ctx.lineWidth=Math.max(.5,Math.min(28,f*rw/depth));ctx.strokeStyle=g.layer==='waterway'?'#91bfce':g.kind==='rail'?'#8e9699':'#f2eee2';ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
   }
  }
  let buildings=[];
  for(let xx=Math.floor((cx-radius)/200);xx<=Math.floor((cx+radius)/200);xx++)for(let yy=Math.floor((cy-radius)/200);yy<=Math.floor((cy+radius)/200);yy++){
   const cell=this.buildings.get(xx+','+yy);if(!cell)continue;
   for(const g of cell){const a=proj(g.x,g.y,0);if(!a||a[0]<-120||a[0]>w+120||a[1]<-80||a[1]>h+120||a[2]>radius)continue;
    if(a[2]>1500&&g.xy.length<10&&Math.abs(Math.floor(g.x+g.y))%3!==0)continue;
    buildings.push([a[2],g]);
   }
  }
  buildings.sort((a,b)=>b[0]-a[0]);
  for(const [dep,g] of buildings){if(dep>2000&&g.kind<8&&Math.abs(Math.round(g.x))%2)continue;
    const height=Math.max(4,g.kind||7);let bottom=poly(g.xy,0),top=poly(g.xy,height);if(!bottom||!top||top.length<3)continue;
    const shade=Math.min(.55,dep/8000);
    for(let i=0;i<top.length-1;i++){const j=i+1;ctx.fillStyle=i%2?'#9da4a8':'#b9bdc1';path([bottom[i],bottom[j],top[j],top[i]]);ctx.fill();}
    ctx.fillStyle=height>25?'#c7cfd2':'#dedbd3';path(top);ctx.fill();
    if(dep<900){ctx.strokeStyle='#8a8e8c88';ctx.lineWidth=.55;ctx.stroke()}
    if(shade>.13){ctx.fillStyle='rgba(211,222,222,'+shade*.35+')';path(top);ctx.fill()}
  }
  if(labels)for(const lm of landmarks){const [x,y]=this.xy(lm.lon,lm.lat),a=proj(x,y,22);if(!a||a[0]<20||a[0]>w-20||a[1]<20||a[1]>h-20||a[2]>3000)continue;
   ctx.font='600 12px sans-serif';const width=ctx.measureText(lm.name).width+20;ctx.fillStyle='#143844e8';ctx.beginPath();ctx.roundRect(a[0]-width/2,a[1]-26,width,22,5);ctx.fill();ctx.fillStyle='#e6fff9';ctx.textAlign='center';ctx.fillText(lm.name,a[0],a[1]-11);
  }
 }
 aerial(ctx,project,pose,w,h){
  // Project live GSI imagery onto the flat reference plane in small affine triangles.
  const z=15,N=2**z;
  const tx=(lon)=>(lon+180)/360*N,ty=(lat)=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*N/2;
  const ll=(x,y)=>[x/N*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/N)))*180/Math.PI];
  const pcx=Math.floor(tx(pose.lon)),pcy=Math.floor(ty(pose.lat)),r=pose.alt>450?3:2;
  for(let x=pcx-r;x<=pcx+r;x++)for(let y=pcy-r;y<=pcy+r;y++){
   const point=(a,b)=>{let [lon,lat]=ll(x+a,y+b),[xx,yy]=this.xy(lon,lat);return project(xx,yy,0)};
   const mid=point(.5,.5);if(!mid||mid[0]<-w*3||mid[0]>w*4||mid[1]<-h||mid[1]>h*3)continue;
   const k=x+'/'+y;let im=this.cache.get(k);if(!im){im=new Image();im.src='https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/'+z+'/'+x+'/'+y+'.jpg';im.onload=()=>{if(this.last)this.render(...this.last)};this.cache.set(k,im)}
   if(!im.complete||!im.naturalWidth)continue;
   const g=4,S=256/g;
   for(let i=0;i<g;i++)for(let j=0;j<g;j++){
    const a=point(i/g,j/g),b=point((i+1)/g,j/g),c=point(i/g,(j+1)/g),d=point((i+1)/g,(j+1)/g);
    if(a&&b&&c)this.tri(ctx,im,[[i*S,j*S],[(i+1)*S,j*S],[i*S,(j+1)*S]],[a,b,c]);
    if(d&&c&&b)this.tri(ctx,im,[[(i+1)*S,(j+1)*S],[i*S,(j+1)*S],[(i+1)*S,j*S]],[d,c,b]);
   }
  }
 }
 tri(ctx,img,s,d){const [s0,s1,s2]=s,[d0,d1,d2]=d,ax=s1[0]-s0[0],ay=s1[1]-s0[1],bx=s2[0]-s0[0],by=s2[1]-s0[1],det=ax*by-ay*bx;
  const A=((d1[0]-d0[0])*by-(d2[0]-d0[0])*ay)/det,C=(-(d1[0]-d0[0])*bx+(d2[0]-d0[0])*ax)/det,B=((d1[1]-d0[1])*by-(d2[1]-d0[1])*ay)/det,D=(-(d1[1]-d0[1])*bx+(d2[1]-d0[1])*ax)/det;
  ctx.save();ctx.beginPath();ctx.moveTo(d0[0],d0[1]);ctx.lineTo(d1[0],d1[1]);ctx.lineTo(d2[0],d2[1]);ctx.closePath();ctx.clip();ctx.transform(A,B,C,D,d0[0]-A*s0[0]-C*s0[1],d0[1]-B*s0[0]-D*s0[1]);ctx.drawImage(img,0,0);ctx.restore()
 }
}
