'use strict';
const $ = id => document.getElementById(id);
const landmarks=[
 {name:'徳重・名古屋芸大駅',sub:'名鉄犬山線',icon:'▰',lon:136.8733955,lat:35.2560608,bearing:173},
 {name:'西春駅',sub:'名鉄犬山線',icon:'▰',lon:136.87129,lat:35.24478,bearing:0},
 {name:'北名古屋市役所 西庁舎',sub:'西之保',icon:'▦',lon:136.865906,lat:35.24567,bearing:30},
 {name:'北名古屋市役所 東庁舎',sub:'熊之庄',icon:'▦',lon:136.886211,lat:35.2503096,bearing:245},
 {name:'名古屋芸術大学 東キャンパス',sub:'音楽・芸術',icon:'◇',lon:136.8810773,lat:35.2563348,bearing:220},
 {name:'名古屋芸術大学 西キャンパス',sub:'美術・デザイン',icon:'◇',lon:136.8621284,lat:35.2552464,bearing:130},
 {name:'文化の森',sub:'文化勤労会館 周辺',icon:'✳',lon:136.859722,lat:35.252222,bearing:80}
];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const rad=x=>x*Math.PI/180;
function offset(lon,lat,east,north){return [lon+east/(111320*Math.cos(rad(lat))),lat+north/111132]}
const home={lat:35.248,lon:136.8696,alt:310,bearing:10,pitch:60};
let pose={...home}, ready=false, direction=1, tour=false, tourIndex=0, flight=null, theme='day', labels=true, aerial=false, active=-1, noticeTimer, errorCount=0;
const keys=new Set();
let software, map, markerList=[], refresh=0, lastTime=0, speed=0;
function toast(msg){$('notice').textContent=msg;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,3500)}
function updateHUD(){
 $('alt').textContent=Math.round(pose.alt);
 $('speed').textContent=Math.round(speed*3.6);
 const heading=(pose.bearing%360+360)%360;
 $('heading').textContent=['N','NE','E','SE','S','SW','W','NW'][Math.round(heading/45)%8];
 $('needle').style.transform='rotate('+heading+'deg)';
 $('coordinates').textContent=pose.lat.toFixed(5)+'°N '+pose.lon.toFixed(5)+'°E';
}
function setPose(){
 if(!ready)return;
 if(software){software.render(pose,theme,aerial,labels,landmarks);updateHUD();return;}
 const range=pose.alt*Math.tan(rad(pose.pitch));
 const [lon,lat]=offset(pose.lon,pose.lat,range*Math.sin(rad(pose.bearing)),range*Math.cos(rad(pose.bearing)));
 try{
  const options=map.calculateCameraOptionsFromTo([pose.lon,pose.lat],pose.alt,[lon,lat],0);
  map.jumpTo({...options,duration:0});
 }catch(e){
  map.jumpTo({center:[lon,lat],bearing:pose.bearing,pitch:pose.pitch,zoom:clamp(18.1-Math.log2(pose.alt/100),12,19.5)});
 }
 updateHUD();
}
function selectPlace(i){active=i;document.querySelectorAll('#places button').forEach((b,j)=>b.classList.toggle('active',i===j));$('location').textContent=i<0?'北名古屋市':landmarks[i].name;}
function stopTour(){tour=false;$('tour').textContent='▶ 自動遊覧を開始';$('tour').classList.remove('running')}
function cancelFlight(){flight=null;stopTour();}
function flyToPlace(i,auto=false){
 if(!ready){toast('地図の読み込みをお待ちください');return}
 if(!auto)stopTour();
 const p=landmarks[i]; const altitude=145, pitch=57, range=altitude*Math.tan(rad(pitch));
 const [lon,lat]=offset(p.lon,p.lat,-range*Math.sin(rad(p.bearing)),-range*Math.cos(rad(p.bearing)));
 const end={lon,lat,alt:altitude,pitch,bearing:p.bearing}; let distance=Math.hypot((lon-pose.lon)*91000,(lat-pose.lat)*111132);
 flight={from:{...pose},end,start:performance.now(),duration:clamp(distance*2.8,1800,5700),index:i,auto,waitUntil:0};
 selectPlace(i);
}
function startTour(){if(!ready)return toast('地図の読み込みをお待ちください');if(tour){cancelFlight();return;}tour=true;tourIndex=active<0?0:(active+1)%landmarks.length;$('tour').textContent='■ 自動遊覧を停止';$('tour').classList.add('running');flyToPlace(tourIndex,true)}
function setTheme(t){
 theme=t;document.querySelectorAll('#times button').forEach(b=>b.classList.toggle('active',b.dataset.theme===t));
 $('skyTint').style.background=t==='dusk'?'rgba(222,132,91,.38)':t==='night'?'rgba(23,47,85,.58)':'transparent';
 if(!ready)return;
 if(software){setPose();return;}
 const b=t==='night'?'#71829d':t==='dusk'?'#dfc2a7':'#d9d4c6';
 if(map.getLayer('building-3d'))map.setPaintProperty('building-3d','fill-extrusion-color',b);
 if(typeof map.setLight==='function')map.setLight({anchor:'map',color:t==='night'?'#acc7ff':t==='dusk'?'#ffbd89':'#ffffff',intensity:t==='night'?.34:.65,position:[1.2, t==='dusk'?240:145,45]});
}
function switchAerial(){
 if(!ready)return; aerial=!aerial;
 if(!software)map.setLayoutProperty('aerial','visibility',aerial?'visible':'none');
 $('view').textContent=aerial?'地図表示':'航空写真';
 if(!software&&map.getLayer('building-3d'))map.setPaintProperty('building-3d','fill-extrusion-opacity',aerial?.7:.94);
 if(software)setPose();
}
function switchLabels(){
 labels=!labels;$('labels').textContent='地名 '+(labels?'ON':'OFF');$('labels').setAttribute('aria-pressed',String(labels));
 markerList.forEach(m=>m.getElement().style.display=labels?'':'none');
 if(software){setPose();return;}if(ready){map.getStyle().layers.filter(l=>l.type==='symbol').forEach(l=>map.setLayoutProperty(l.id,'visibility',labels?'visible':'none'))}
}
function loop(t){
 requestAnimationFrame(loop);
 if(!ready){lastTime=t;return}
 const dt=Math.min((t-(lastTime||t))/1000,.08);lastTime=t;
 let changed=false;
 if(keys.size){cancelFlight();selectPlace(-1);const rate=Number($('rateSlider').value), fast=keys.has('shift')?3:1, v=35*rate*fast;
  const f=(keys.has('w')?1:0)-(keys.has('s')?1:0),s=(keys.has('d')?1:0)-(keys.has('a')?1:0);
  let n=Math.hypot(s,f); if(n){const b=rad(pose.bearing);let [lon,lat]=offset(pose.lon,pose.lat,(f*Math.sin(b)+s*Math.cos(b))*v*dt/n,(f*Math.cos(b)-s*Math.sin(b))*v*dt/n);pose.lon=clamp(lon,136.841,136.909);pose.lat=clamp(lat,35.223,35.277);speed=v;changed=true}else speed=0;
  if(keys.has('e')||keys.has('arrowup')){pose.alt=clamp(pose.alt+40*rate*fast*dt,35,1600);changed=true}
  if(keys.has('q')||keys.has('arrowdown')){pose.alt=clamp(pose.alt-40*rate*fast*dt,35,1600);changed=true}
  if(keys.has('arrowleft')){pose.bearing-=75*dt;changed=true}
  if(keys.has('arrowright')){pose.bearing+=75*dt;changed=true}
 }else if(flight){
  let f=flight,p=Math.min(1,(t-f.start)/f.duration),e=p*p*(3-2*p);
  for(const k of ['lon','lat','alt','pitch'])pose[k]=f.from[k]+(f.end[k]-f.from[k])*e;
  pose.alt+=Math.sin(Math.PI*p)*100;
  let delta=((f.end.bearing-f.from.bearing+540)%360)-180;
  pose.bearing=f.from.bearing+delta*e;
  speed=Math.hypot((f.end.lon-f.from.lon)*91000,(f.end.lat-f.from.lat)*111132)/(f.duration/1000)*6*p*(1-p);changed=true;
  if(p>=1){pose={...f.end};speed=0;flight=null;if(tour){refresh=t+3500}}
 }else if(tour&&refresh&&t>=refresh){refresh=0;tourIndex=(tourIndex+1)%landmarks.length;flyToPlace(tourIndex,true)}
 else if(speed){speed=0;updateHUD()}
 if(changed)setPose();
}
function reset(){cancelFlight();pose={...home};selectPlace(-1);speed=0;setPose();}
const keyset=new Set(['w','a','s','d','q','e','shift','arrowleft','arrowright','arrowup','arrowdown']);
window.addEventListener('keydown',e=>{if(['INPUT','BUTTON','TEXTAREA'].includes(document.activeElement.tagName)&&e.key===' ')return;const k=e.key.toLowerCase();if(keyset.has(k)&&!(document.activeElement.tagName==='INPUT'&&k.startsWith('arrow'))){e.preventDefault();keys.add(k)}});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
document.querySelectorAll('[data-key]').forEach(b=>{
 const k=b.dataset.key; const end=()=>{keys.delete(k);b.classList.remove('held')};
 b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(k);b.classList.add('held')});
 b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end);b.addEventListener('lostpointercapture',end);
 b.addEventListener('click',e=>{if(e.detail===0){keys.add(k);setTimeout(()=>keys.delete(k),180)}});
});
landmarks.forEach((p,i)=>{const b=document.createElement('button');b.innerHTML='<span class="place-icon">'+p.icon+'</span><span><span class="place-title">'+p.name+'</span><span class="place-sub">'+p.sub+'</span></span><span class="go">›</span>';b.onclick=()=>flyToPlace(i);$('places').append(b)});
$('tour').onclick=startTour;$('home').onclick=reset;$('view').onclick=switchAerial;$('labels').onclick=switchLabels;$('rateSlider').oninput=e=>$('rate').textContent=Number(e.target.value).toFixed(1)+'×';
document.querySelectorAll('#times button').forEach(b=>b.onclick=()=>setTheme(b.dataset.theme));
$('collapse').onclick=()=>{const list=$('places');list.hidden=!list.hidden;list.style.display=list.hidden?'none':'grid';$('collapse').textContent=list.hidden?'+':'−';$('collapse').setAttribute('aria-expanded',String(!list.hidden))};
if(innerWidth<600){$('collapse').click()}
$('retry').onclick=()=>location.reload();
function fail(msg){$('loading').querySelector('p').textContent=msg;$('loading').querySelector('small').textContent='通信状況またはブラウザのWebGL設定を確認してください。';$('retry').hidden=false;}
function attachSurface(surface){
 let drag=null;
 surface.addEventListener('pointerdown',e=>{if(e.button!==0)return;cancelFlight();selectPlace(-1);drag={x:e.clientX,y:e.clientY};surface.setPointerCapture(e.pointerId)});
 surface.addEventListener('pointermove',e=>{if(!drag)return;pose.bearing-=(e.clientX-drag.x)*.23;pose.pitch=clamp(pose.pitch+(e.clientY-drag.y)*.14,10,78);drag={x:e.clientX,y:e.clientY};setPose()});
 const end=()=>drag=null;surface.addEventListener('pointerup',end);surface.addEventListener('pointercancel',end);surface.addEventListener('lostpointercapture',end);
 surface.addEventListener('wheel',e=>{e.preventDefault();cancelFlight();pose.alt=clamp(pose.alt*Math.exp(e.deltaY*.0015),35,1600);setPose()},{passive:false});
}
async function fallback(){
 try{
  const response=await fetch('./city-data.json');if(!response.ok)throw new Error('City data '+response.status);
  software=new CityCanvas($('map'),await response.json());ready=true;
  $('status').classList.add('ready');$('status').innerHTML='<i></i> 簡易3D';
  $('loading').classList.add('done');setTimeout(()=>$('loading').hidden=true,350);
  attachSurface(software.canvas);setPose();
 }catch(e){console.error(e);fail('地図を読み込めませんでした')}
}
requestAnimationFrame(loop);
try{
 map=new maplibregl.Map({container:'map',style:'./map-style.json',center:[home.lon,home.lat],zoom:15.6,pitch:home.pitch,bearing:home.bearing,maxPitch:82,minZoom:11,maxZoom:20,attributionControl:{compact:true},interactive:false,canvasContextAttributes:{antialias:true}});
 map.on('error',e=>{console.warn('Map data:',e.error);errorCount++;if(ready&&errorCount===1)toast('一部の地図データを取得できませんでした。')});
 map.on('load',()=>{
  map.addSource('gsi-aerial',{type:'raster',tiles:['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'],tileSize:256,maxzoom:18,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>'});
  const first=map.getLayer('building')?'building':(map.getStyle().layers.find(l=>l.type==='symbol')||{}).id;
  map.addLayer({id:'aerial',type:'raster',source:'gsi-aerial',layout:{visibility:'none'},paint:{'raster-opacity':1}},first);
  if(map.getLayer('building-3d')){
   map.setPaintProperty('building-3d','fill-extrusion-height',['max',5,['coalesce',['get','render_height'],7]]);
   map.setPaintProperty('building-3d','fill-extrusion-base',['coalesce',['get','render_min_height'],0]);
   map.setPaintProperty('building-3d','fill-extrusion-opacity',.94);
  }
  for(const [i,p] of landmarks.entries()){
   const button=document.createElement('button');button.className='landmark';button.innerHTML='<span>◆</span>'+p.name;button.onclick=e=>{e.stopPropagation();flyToPlace(i)};
   markerList.push(new maplibregl.Marker({element:button,anchor:'bottom'}).setLngLat([p.lon,p.lat]).addTo(map));
  }
  ready=true;setTheme('day');setPose();$('status').classList.add('ready');$('status').innerHTML='<i></i> 3D地図';$('loading').classList.add('done');setTimeout(()=>$('loading').hidden=true,350);
  attachSurface(map.getCanvas());
 });
 setTimeout(()=>{if(!ready){try{map.remove()}catch{} fallback()}},18000);
}catch(e){console.warn('WebGL unavailable, using software renderer',e);fallback()}
