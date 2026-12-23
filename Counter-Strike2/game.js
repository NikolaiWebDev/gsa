/* CS2 Web — Mirage. Боты, бомба C4, закупка, раунды. */
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rand=(a,b)=>a+Math.random()*(b-a);
const randi=(a,b)=>Math.floor(rand(a,b+1));
const choice=a=>a[Math.floor(Math.random()*a.length)];
const dist2d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function angleLerp(a,b,t){let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return a+d*clamp(t,0,1);}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
/* Сенсорное устройство? На телефоне — кнопки и стик, на ПК — классическое управление */
const IS_TOUCH=(window.matchMedia&&matchMedia('(pointer: coarse)').matches)||(('ontouchstart' in window)&&navigator.maxTouchPoints>0&&!window.matchMedia);
document.body.classList.add(IS_TOUCH?'touch':'pc');
function updatePortraitHint(){document.body.classList.toggle('portrait',IS_TOUCH&&innerHeight>innerWidth);}
addEventListener('resize',updatePortraitHint);updatePortraitHint();
if(IS_TOUCH){const sw=document.getElementById('sensWord'),sw2=document.getElementById('sens2Word');if(sw)sw.textContent='ОБЗОР ПАЛЬЦЕМ';if(sw2)sw2.textContent='ОБЗОР ПАЛЬЦЕМ';}

/* ============ КАРТА MIRAGE (сетка 48x48 = 96м, ячейка 2м) ============ */
/* Открытые зоны: [col1,row1,col2,row2] */
const GRID=48,CELL=2,HALF=GRID*CELL/2;
const OPEN_RECTS=[
 [34,3,44,11],[3,3,13,11],              // A и B сайты
 [37,12,44,15],[34,12,36,15],           // A рампа + лестница
 [31,8,33,16],[28,12,33,17],            // дворец-аллея + джунгли
 [27,18,33,23],[29,18,31,26],           // дворец нижний + коннектор вертикаль
 [22,24,31,26],                         // коннектор горизонталь
 [19,16,27,23],                         // CT база
 [22,12,25,36],                         // мид
 [14,13,19,18],[14,14,21,16],           // маркет / CT апарты + окно в мид
 [10,14,10,15],[11,12,14,18],           // окно B + B короткая
 [3,12,9,20],[3,21,16,24],              // B апарты верх и середина
 [6,25,11,37],[10,25,28,27],            // апарты низ + туннели
 [40,16,44,37],                         // A мейн (лонг)
 [14,37,44,40],                         // нижняя улица
 [3,38,17,45]                           // T база
];
const openSet=new Set();
OPEN_RECTS.forEach(r=>{for(let c=r[0];c<=r[2];c++)for(let rr=r[1];rr<=r[3];rr++)openSet.add(c+','+rr);});
const isOpenCell=(c,r)=>openSet.has(c+','+r);
const cellX=c=>(c-(GRID-1)/2)*CELL, cellZ=r=>(r-(GRID-1)/2)*CELL;
const worldCell=(x,z)=>[clamp(Math.floor((x+HALF)/CELL),0,GRID-1),clamp(Math.floor((z+HALF)/CELL),0,GRID-1)];
const P=(c,r)=>({x:cellX(c),z:cellZ(r)});
const SITE_A={x1:20,x2:42,z1:-42,z2:-24}, SITE_B={x1:-42,x2:-20,z1:-42,z2:-24};
function siteAt(pos){if(pos.x>=SITE_A.x1&&pos.x<=SITE_A.x2&&pos.z>=SITE_A.z1&&pos.z<=SITE_A.z2)return'A';if(pos.x>=SITE_B.x1&&pos.x<=SITE_B.x2&&pos.z>=SITE_B.z1&&pos.z<=SITE_B.z2)return'B';return null;}

/* Навигационные узлы */
const NODES=[];const NIDX={};
function defNode(name,c,r){const n={id:NODES.length,name,x:cellX(c),z:cellZ(r)};NODES.push(n);NIDX[name]=n;return n;}
defNode('tSpawn',8,42);defNode('tSpawnE',15,42);defNode('tSpawnN',9,38);defNode('bMainLow',9,33);
defNode('bMainMid',6,22);defNode('bMainTop',6,16);defNode('bWindow',10,14);defNode('tunWest',11,27);defNode('tunMid',19,26);
defNode('midTun',23,25);defNode('midMid',23,31);defNode('midBottom',23,38);defNode('bottomMid',18,38);
defNode('bottomEast',33,38);defNode('aMainBottom',41,38);defNode('aMainLow',42,33);defNode('aMainMid',42,24);defNode('aMainTop',42,17);
defNode('aRamp',40,13);defNode('aSiteMain',42,6);defNode('aSite',39,5);defNode('aSiteWest',35,6);defNode('palaceTop',32,10);
defNode('jungle',30,14);defNode('aStairs',35,13);defNode('palaceMid',30,20);defNode('connEast',30,25);defNode('connMid',26,25);
defNode('ctSpawn',23,19);defNode('ctWest',19,17);defNode('market',16,15);defNode('bWinMid',19,15);defNode('midTop',23,13);defNode('bShort',12,16);
defNode('bShortTop',12,12);defNode('bSite',7,6);defNode('bSiteWest',4,5);
const ADJ=NODES.map(()=>[]);
function addEdge(a,b){if(!NIDX[a]||!NIDX[b])return;ADJ[NIDX[a].id].push(NIDX[b].id);ADJ[NIDX[b].id].push(NIDX[a].id);}
[['tSpawn','tSpawnE'],['tSpawnE','bottomMid'],['tSpawn','tSpawnN'],['tSpawnN','bottomMid'],['tSpawnN','bMainLow'],
 ['bMainLow','bMainMid'],['bMainMid','bMainTop'],['bMainMid','tunWest'],['bMainTop','bWindow'],['bWindow','bShort'],
 ['bMainTop','bSite'],['bShort','bShortTop'],['bShortTop','bSite'],['bSite','bSiteWest'],['bShort','market'],
 ['market','bWinMid'],['bWinMid','midTop'],['bWinMid','ctWest'],['market','ctWest'],['ctWest','ctSpawn'],
 ['ctSpawn','midTop'],['ctSpawn','midTun'],['midTop','midTun'],['midTun','tunMid'],['tunMid','tunWest'],['tunWest','bMainLow'],
 ['midTun','midMid'],['midMid','midBottom'],['midBottom','bottomMid'],['bottomMid','bottomEast'],['bottomEast','aMainBottom'],
 ['aMainBottom','aMainLow'],['aMainLow','aMainMid'],['aMainMid','aMainTop'],['aMainTop','aRamp'],['aRamp','aSiteMain'],
 ['aSiteMain','aSite'],['aSite','aSiteWest'],['aSiteWest','palaceTop'],['palaceTop','jungle'],['jungle','aStairs'],
 ['aStairs','aRamp'],['aStairs','aSiteWest'],['jungle','palaceMid'],['palaceMid','ctSpawn'],['palaceMid','connEast'],
 ['connEast','connMid'],['connMid','midTun']
].forEach(e=>addEdge(e[0],e[1]));
function nearestNode(pos){let best=null,bd=1e9;for(const n of NODES){const d=(n.x-pos.x)**2+(n.z-pos.z)**2;if(d<bd){bd=d;best=n;}}return best;}
function bfsPath(fromId,toId){if(fromId===toId)return[fromId];const prev=new Array(NODES.length).fill(-1);const q=[fromId];prev[fromId]=fromId;while(q.length){const cur=q.shift();for(const nb of ADJ[cur]){if(prev[nb]===-1){prev[nb]=cur;if(nb===toId){const path=[toId];let c=toId;while(c!==fromId){c=prev[c];path.unshift(c);}return path;}q.push(nb);}}}return[fromId];}

/* ============ ОРУЖИЕ ============ */
const WEAPONS={
 knife:{name:'Нож',slot:3,dmg:60,rpm:450,mag:Infinity,reserve:0,reload:0,auto:false,spread:0,range:2.3,recoil:0,price:0,len:.45,desc:'мили'},
 glock:{name:'Glock-18',slot:2,dmg:24,head:3,rpm:400,mag:20,reserve:120,reload:1.9,auto:false,spread:1.1,range:60,recoil:.012,price:200,len:.24,desc:'пистолет T',sound:'glock'},
 usp:{name:'USP-S',slot:2,dmg:25,head:3,rpm:380,mag:12,reserve:100,reload:2.1,auto:false,spread:.8,range:60,recoil:.010,price:200,len:.26,desc:'пистолет CT · глушитель',sound:'usp'},
 deagle:{name:'Desert Eagle',slot:2,dmg:54,head:3.5,rpm:270,mag:7,reserve:35,reload:2.2,auto:false,spread:1.4,range:70,recoil:.035,price:700,len:.3,desc:'пистолет · большой урон',sound:'deagle'},
 mp9:{name:'MP9',slot:1,dmg:27,head:2.5,rpm:850,mag:30,reserve:120,reload:2.0,auto:true,spread:2.0,range:55,recoil:.014,price:1250,len:.42,desc:'ПП CT · быстрый',sound:'mp9'},
 mac10:{name:'MAC-10',slot:1,dmg:28,head:2.5,rpm:850,mag:30,reserve:120,reload:2.0,auto:true,spread:2.2,range:55,recoil:.016,price:1250,len:.4,desc:'ПП T · быстрый',sound:'mac10'},
 ak47:{name:'AK-47',slot:1,dmg:37,head:4,rpm:600,mag:30,reserve:90,reload:2.4,auto:true,spread:1.5,range:90,recoil:.022,price:2700,len:.85,desc:'винтовка T',sound:'ak47'},
 m4a4:{name:'M4A4',slot:1,dmg:34,head:3.5,rpm:666,mag:30,reserve:90,reload:2.3,auto:true,spread:1.2,range:90,recoil:.017,price:2900,len:.82,desc:'винтовка CT',sound:'m4a4'},
 scout:{name:'SSG 08',slot:1,dmg:88,head:2.2,rpm:50,mag:10,reserve:90,reload:2.8,auto:false,spread:.4,range:120,recoil:.05,price:1700,len:.95,desc:'снайперка · лёгкая',sound:'ssg08',scope:true},
 awp:{name:'AWP',slot:1,dmg:118,head:2,rpm:41,mag:5,reserve:30,reload:3.4,auto:false,spread:.15,range:140,recoil:.09,price:4750,len:1.15,desc:'снайперка · 1 выстрел — фраг',sound:'awp',scope:true}
};
const GRENADES={
 he:{name:'Осколочная граната',icon:'💥',price:300,color:0x4a5d23,desc:'взрыв, урон по площади'},
 flash:{name:'Световая граната',icon:'⚡',price:200,color:0xd8d8d8,desc:'ослепляет врага'},
 smoke:{name:'Дымовая граната',icon:'🌫️',price:300,color:0x8a8f96,desc:'дым на 14 сек'}
};
const pistolFor=t=>t==='CT'?'usp':'glock';
const rifleFor=t=>t==='CT'?'m4a4':'ak47';
const smgFor=t=>t==='CT'?'mp9':'mac10';

/* ============ НАСТРОЙКИ / СОСТОЯНИЕ ============ */
const SET={side:'CT',mode:5,diff:1,firstTo:9,primary:'m4a4',name:'Player',sens:1,friendlyFire:false};
const DIFFS=[
 {name:'Новобранец',skill:.25,reaction:.95,speed:.92,burstMin:5,burstMax:9,pauseMul:1.5,infoDelay:2.2,util:0,fake:.08,crouch:.05,settle:.7},
 {name:'Ветеран',skill:.55,reaction:.6,speed:1,burstMin:3,burstMax:6,pauseMul:1,infoDelay:.7,util:.55,fake:.35,crouch:.2,settle:1.1},
 {name:'Элита',skill:.85,reaction:.35,speed:1.06,burstMin:2,burstMax:4,pauseMul:.7,infoDelay:.15,util:.92,fake:.6,crouch:.4,settle:1.6}
];
const G={state:'menu',paused:false,buyOpen:false,locked:false,round:0,scoreCT:0,scoreT:0,
 roundTime:0,freezeT:0,endT:0,winner:null,winReason:'',matchWinner:null,teamRoute:'A',
 bomb:{planted:false,carrier:null,pos:new THREE.Vector3(),timer:0,site:null,dropped:false,dropPos:new THREE.Vector3(),mesh:null,beepT:0},
 info:{CT:null,T:null},infoSeq:0,
 time:0,flashPlayer:0,intentionalUnlock:false};
let entities=[],player=null,projectiles=[],smokes=[];
const BOT_NAMES=['Viper','Ghost','Reaper','Nova','Blitz','Echo','Fenix','Rogue','Havoc','Sable','Onyx','Kobra','Talon','Mira','Dagger','Wolf'];

/* ============ АУДИО (синтез) ============ */
let AC=null,masterGain=null,masterFilter=null,noiseBuf=null,lastSfx=0;
function initAudio(){if(AC)return;try{AC=new(window.AudioContext||window.webkitAudioContext)();masterGain=AC.createGain();masterGain.gain.value=.55;masterFilter=AC.createBiquadFilter();masterFilter.type='lowpass';masterFilter.frequency.value=18000;masterGain.connect(masterFilter);masterFilter.connect(AC.destination);
 noiseBuf=AC.createBuffer(1,AC.sampleRate*.5,AC.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;loadWeaponSounds();}catch(e){}}
/* Настоящие звуки CS2 (sounds.js, base64 MP3 из pak01): выстрелы + голос анонсера */
const shotBuffers={},announceBuffers={},sfxBuffers={};let _shotLoadStarted=false;
function _decodeInto(store,obj){
 if(!obj)return;
 for(const kind in obj){
  for(const b64 of obj[kind]){
   try{
    const bin=atob(b64);const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    AC.decodeAudioData(bytes.buffer).then(buf=>{(store[kind]=store[kind]||[]).push(buf);}).catch(()=>{});
   }catch(e){}
  }
 }
}
function loadWeaponSounds(){
 if(!AC||_shotLoadStarted)return;_shotLoadStarted=true;
 _decodeInto(shotBuffers,window.WEAPON_SOUNDS);
 _decodeInto(announceBuffers,window.ANNOUNCE_SOUNDS);
 _decodeInto(sfxBuffers,window.SFX_SOUNDS);
}
function playAnnounce(kind){
 if(!AC)return false;
 const bufs=announceBuffers[kind];if(!bufs||!bufs.length)return false;
 try{
  const src=AC.createBufferSource();src.buffer=bufs[0];
  const g=AC.createGain();g.gain.value=1.0;
  src.connect(g);g.connect(masterGain);src.start();return true;
 }catch(e){return false;}
}
function noiseHit(dur,freq,vol,type='lowpass'){if(!AC)return;const t=AC.currentTime;const src=AC.createBufferSource();src.buffer=noiseBuf;src.playbackRate.value=rand(.85,1.15);
 const f=AC.createBiquadFilter();f.type=type;f.frequency.value=freq;const g=AC.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
 src.connect(f);f.connect(g);g.connect(masterGain);src.start(t,rand(0,.3));src.stop(t+dur+.02);}
function tone(freq,dur,vol,type='sine',slideTo){if(!AC)return;const t=AC.currentTime;const o=AC.createOscillator();o.type=type;o.frequency.setValueAtTime(freq,t);
 if(slideTo)o.frequency.exponentialRampToValueAtTime(slideTo,t+dur);const g=AC.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
 o.connect(g);g.connect(masterGain);o.start(t);o.stop(t+dur+.02);}
function playSfx(kind,vol=0.9,rate=1){
 if(!AC)return false;
 const bufs=sfxBuffers[kind];if(!bufs||!bufs.length)return false;
 try{
  const src=AC.createBufferSource();src.buffer=bufs[Math.floor(Math.random()*bufs.length)];src.playbackRate.value=rate;
  const g=AC.createGain();g.gain.value=clamp(vol,0,1);
  src.connect(g);g.connect(masterGain);src.start();return true;
 }catch(e){return false;}
}
function sfxShot(kind,vol=1){if(!AC||vol<=0)return;const now=performance.now();if(now-lastSfx<25)return;lastSfx=now;
 /* настоящий сэмпл CS2, синтез — только запасной вариант */
 const bufs=shotBuffers[kind];
 if(bufs&&bufs.length){
  try{
   const src=AC.createBufferSource();src.buffer=bufs[Math.floor(Math.random()*bufs.length)];
   src.playbackRate.value=rand(.97,1.03);
   const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=900+2600*clamp(vol,0,1);
   const g=AC.createGain();g.gain.value=clamp(vol,0,1)*.9;
   src.connect(f);f.connect(g);g.connect(masterGain);src.start();
   return;
  }catch(e){}
 }
 if(kind==='awp'){noiseHit(.5,900,.9*vol);tone(120,.35,.5*vol,'sine',40);}
 else if(kind==='deagle'){noiseHit(.22,1400,.7*vol);tone(180,.15,.3*vol,'sine',60);}
 else if(kind==='silenced'){noiseHit(.09,1800,.3*vol,'highpass');}
 else if(kind==='pistol'){noiseHit(.13,2200,.45*vol);}
 else if(kind==='smg'){noiseHit(.09,2400,.4*vol);}
 else{noiseHit(.16,1600,.6*vol);tone(160,.1,.25*vol,'sine',70);}}
function sfxReload(){tone(900,.05,.12,'square');setTimeout(()=>tone(600,.05,.12,'square'),180);setTimeout(()=>tone(1200,.06,.15,'square'),420);}
function sfxHit(head){tone(head?2400:1800,.05,.18,'square');}
function sfxBeep(final){if(!playSfx('beep',.85,final?1.3:1))tone(final?1400:1100,.09,.22,'square');}
function sfxExplosion(big){
 if(big){if(playSfx('c4boom',1))return;}
 else if(playSfx('he',.95))return;
 noiseHit(big?1.6:.7,big?500:800,big?1:.7);tone(big?90:120,big?1.2:.6,.7,'sine',30);
}
function sfxStep(vol=.12){if(!playSfx('step',clamp(vol*3.2,.1,.6)))noiseHit(.06,500,vol);}
function sfxWin(){[440,554,659].forEach((f,i)=>setTimeout(()=>tone(f,.35,.2,'triangle'),i*140));}
function sfxLose(){[330,262,196].forEach((f,i)=>setTimeout(()=>tone(f,.35,.2,'triangle'),i*160));}

/* ============ THREE: СЦЕНА ============ */
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputEncoding=THREE.sRGBEncoding;
$('game').appendChild(renderer.domElement);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9fc4de);
scene.fog=new THREE.Fog(0xdcc49c,80,240);
const camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.08,300);
camera.rotation.order='YXZ';scene.add(camera);
scene.add(new THREE.HemisphereLight(0xcfe6ff,0x9a7f55,.85));
const sun=new THREE.DirectionalLight(0xffe3b3,1.15);
sun.position.set(35,55,25);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-58;sun.shadow.camera.right=58;sun.shadow.camera.top=58;sun.shadow.camera.bottom=-58;sun.shadow.camera.far=160;
scene.add(sun);
const muzzleLight=new THREE.PointLight(0xffb45e,0,12);scene.add(muzzleLight);
const boomLight=new THREE.PointLight(0xff7a33,0,40);scene.add(boomLight);

function canvasTex(w,h,draw,rx=1,ry=1){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.encoding=THREE.sRGBEncoding;return t;}
const groundTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#c2a273';g.fillRect(0,0,w,h);
 for(let i=0;i<2600;i++){g.fillStyle=`rgba(${randi(120,180)},${randi(90,130)},${randi(50,80)},.25)`;g.fillRect(rand(0,w),rand(0,h),rand(1,3),rand(1,3));}
 g.strokeStyle='rgba(90,70,40,.35)';g.lineWidth=2;for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*64,0);g.lineTo(i*64,h);g.stroke();g.beginPath();g.moveTo(0,i*64);g.lineTo(w,i*64);g.stroke();}},36,36);
const wallTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#bfa075';g.fillRect(0,0,w,h);
 for(let y=0;y<h;y+=32){for(let x=0;x<w;x+=64){const ox=(y/32%2)*32;g.fillStyle=`rgba(${randi(150,195)},${randi(120,160)},${randi(80,115)},.5)`;g.fillRect(x+ox-32,y,62,30);}}
 for(let i=0;i<1500;i++){g.fillStyle=`rgba(80,60,35,${rand(.03,.12)})`;g.fillRect(rand(0,w),rand(0,h),2,2);}
 g.strokeStyle='rgba(100,80,50,.5)';for(let y=0;y<h;y+=32){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}},2,1);
const woodTex=canvasTex(128,128,(g,w,h)=>{g.fillStyle='#9a743f';g.fillRect(0,0,w,h);
 for(let i=0;i<7;i++){g.fillStyle=i%2?'#a87f47':'#8d6836';g.fillRect(0,i*19,w,17);}
 g.strokeStyle='#5d4420';g.lineWidth=4;g.strokeRect(2,2,w-4,h-4);g.beginPath();g.moveTo(0,0);g.lineTo(w,h);g.moveTo(w,0);g.lineTo(0,h);g.stroke();});

const colliders=[],wallMeshes=[];
function hash2(a,b){let x=Math.sin(a*127.1+b*311.7)*43758.5453;return x-Math.floor(x);}
function addCollider(x1,x2,z1,z2,h){colliders.push({x1,x2,z1,z2,h});}
function collide(e,radius,axis,dir){
 /* AABB против AABB: выталкиваем только по оси движения и только от той грани,
    в которую вошли. Раньше толчок мог срабатывать вбок до края длинного здания — отсюда дёргание у стен. */
 const rr=radius-0.001;
 for(const c of colliders){
  if(c.h!==undefined&&e.pos.y!==undefined&&c.h<e.pos.y+.4)continue;
  if(e.pos.x+rr>c.x1&&e.pos.x-rr<c.x2&&e.pos.z+rr>c.z1&&e.pos.z-rr<c.z2){
   if(axis==='x'&&dir>0)e.pos.x=c.x1-radius;
   else if(axis==='x'&&dir<0)e.pos.x=c.x2+radius;
   else if(axis==='z'&&dir>0)e.pos.z=c.z1-radius;
   else if(axis==='z'&&dir<0)e.pos.z=c.z2+radius;
  }
 }
 e.pos.x=clamp(e.pos.x,-HALF+1.4,HALF-1.4);e.pos.z=clamp(e.pos.z,-HALF+1.4,HALF-1.4);
}
function moveEntity(e,dx,dz,radius){
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.25));
 const sx=Math.sign(dx),sz=Math.sign(dz);
 for(let i=0;i<steps;i++){
  e.pos.x+=dx/steps;collide(e,radius,'x',sx);
  e.pos.z+=dz/steps;collide(e,radius,'z',sz);
 }
}

/* Земля и сайты */
{
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(GRID*CELL,GRID*CELL),new THREE.MeshLambertMaterial({map:groundTex}));
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
 const siteMatA=new THREE.MeshBasicMaterial({color:0xe8862e,transparent:true,opacity:.22});
 const siteMatB=new THREE.MeshBasicMaterial({color:0xe8b02e,transparent:true,opacity:.22});
 function sitePlane(site,mat){const m=new THREE.Mesh(new THREE.PlaneGeometry(site.x2-site.x1,site.z2-site.z1),mat);m.rotation.x=-Math.PI/2;m.position.set((site.x1+site.x2)/2,0.02,(site.z1+site.z2)/2);scene.add(m);}
 sitePlane(SITE_A,siteMatA);sitePlane(SITE_B,siteMatB);
 function floorLetter(letter,x,z,color){const tex=canvasTex(128,128,g=>{g.clearRect(0,0,128,128);g.font='900 100px Arial';g.textAlign='center';g.textBaseline='middle';g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=10;g.strokeText(letter,64,68);g.fillStyle=color;g.globalAlpha=.75;g.fillText(letter,64,68);});
  const m=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshBasicMaterial({map:tex,transparent:true}));m.rotation.x=-Math.PI/2;m.position.set(x,.04,z);scene.add(m);}
 floorLetter('A',(SITE_A.x1+SITE_A.x2)/2,(SITE_A.z1+SITE_A.z2)/2,'#ff9a2e');floorLetter('B',(SITE_B.x1+SITE_B.x2)/2,(SITE_B.z1+SITE_B.z2)/2,'#ffb62e');
 /* знаки CT/T спавна */
 function baseSign(text,x,z,color){const tex=canvasTex(256,96,g=>{g.fillStyle='rgba(12,18,28,.9)';g.beginPath();g.roundRect?g.roundRect(2,2,252,92,12):g.rect(2,2,252,92);g.fill();g.strokeStyle=color;g.lineWidth=5;g.stroke();g.font='900 52px Arial';g.textAlign='center';g.fillStyle=color;g.fillText(text,128,64);});
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));s.scale.set(5,1.9,1);s.position.set(x,3.4,z);scene.add(s);}
 baseSign('CT',NIDX.ctSpawn.x,NIDX.ctSpawn.z-5,'#6db9f2');baseSign('T',NIDX.tSpawn.x,NIDX.tSpawn.z+5,'#f5bc63');
}

/* Здания: пробеги по строкам твёрдых клеток */
const wallMats=[0xc9ad7e,0xb99a68,0xd2b98c,0xa98a5c,0xbf9c72].map(c=>new THREE.MeshLambertMaterial({map:wallTex,color:c}));
const windowMat=new THREE.MeshBasicMaterial({color:0x24344a});
const windowGeo=new THREE.PlaneGeometry(.9,1.2);
{
 for(let r=0;r<GRID;r++){
  let c=0;
  while(c<GRID){
   if(isOpenCell(c,r)){c++;continue;}
   let c2=c;while(c2+1<GRID&&!isOpenCell(c2+1,r))c2++;
   const w=(c2-c+1)*CELL,x=cellX(c)+(w-CELL)/2,z=cellZ(r);
   const h=3.4+hash2(c*3+1,r*7+c2)*3.4+(hash2(c,r)>0.85?1.6:0);
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,CELL),choice(wallMats));
   mesh.position.set(x,h/2,z);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);wallMeshes.push(mesh);
   addCollider(x-w/2,x+w/2,z-CELL/2,z+CELL/2,h);
   /* окна на фасадах, выходящих в открытые клетки */
   for(let cc=c;cc<=c2;cc++){
    if(hash2(cc,r*3)>.45){
     if(r+1<GRID&&isOpenCell(cc,r+1)){const win=new THREE.Mesh(windowGeo,windowMat);win.position.set(cellX(cc),rand(1.6,h-1),z+CELL/2+0.02);scene.add(win);}
     if(r-1>=0&&isOpenCell(cc,r-1)){const win=new THREE.Mesh(windowGeo,windowMat);win.position.set(cellX(cc),rand(1.6,h-1),z-CELL/2-0.02);win.rotation.y=Math.PI;scene.add(win);}
    }
   }
   c=c2+1;
  }
 }
}
/* Ящики, бочки, пальмы, навесы */
const crateMat=new THREE.MeshLambertMaterial({map:woodTex});
const barrelMat=new THREE.MeshLambertMaterial({color:0x5d7a3a});
const barrelMat2=new THREE.MeshLambertMaterial({color:0x8a4f2c});
function addBoxProp(x,z,w,h,d,mat,yBase=0){
 const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat||crateMat);
 m.position.set(x,yBase+h/2,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);wallMeshes.push(m);
 addCollider(x-w/2,x+w/2,z-d/2,z+d/2,h+yBase);return m;
}
function addBarrel(x,z){
 const g=new THREE.Group();g.position.set(x,0,z);
 const variants=[0x7a4a2c,0x5d6b3a,0x54626e];
 const baseCol=choice(variants);
 const tex=canvasTex(128,128,c=>{
  c.fillStyle='#'+baseCol.toString(16).padStart(6,'0');c.fillRect(0,0,128,128);
  for(let i=0;i<40;i++){c.fillStyle=`rgba(60,35,18,${rand(.08,.3)})`;const sx=rand(0,128);c.fillRect(sx,rand(0,60),rand(1,4),rand(20,70));}
  for(let i=0;i<300;i++){c.fillStyle=`rgba(30,20,12,${rand(.05,.2)})`;c.fillRect(rand(0,128),rand(0,128),rand(1,3),rand(1,3));}
  c.fillStyle='rgba(230,225,210,.75)';c.font='900 15px Arial';c.textAlign='center';
  c.fillText(baseCol===0x7a4a2c?'FLAMMABLE':'SUPPLY',64,58);
  c.font='700 9px Arial';c.fillText('▲ ▲ ▲',64,74);
 });
 const bodyMat=new THREE.MeshStandardMaterial({map:tex,metalness:.45,roughness:.62});
 const bandMat=new THREE.MeshStandardMaterial({color:0x3a352c,metalness:.6,roughness:.5});
 const body=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,1.05,16),bodyMat);
 body.position.y=.525;body.castShadow=true;body.receiveShadow=true;g.add(body);wallMeshes.push(body);
 for(const by of [.28,.72]){
  const band=new THREE.Mesh(new THREE.CylinderGeometry(.465,.465,.05,16),bandMat);
  band.position.y=by;band.castShadow=true;g.add(band);wallMeshes.push(band);
 }
 const lid=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.035,16),bandMat);
 lid.position.y=1.05;g.add(lid);wallMeshes.push(lid);
 const rim=new THREE.Mesh(new THREE.TorusGeometry(.44,.018,8,20),bandMat);
 rim.rotation.x=Math.PI/2;rim.position.y=1.06;g.add(rim);
 scene.add(g);addCollider(x-.45,x+.45,z-.45,z+.45,1.05);
 return body;
}

function addPalm(x,z){
 const g=new THREE.Group();
 const barkTex=canvasTex(64,128,c=>{
  c.fillStyle='#8a6b42';c.fillRect(0,0,64,128);
  for(let i=0;i<70;i++){c.fillStyle=`rgba(${randi(60,90)},${randi(42,62)},${randi(20,34)},${rand(.2,.5)})`;c.fillRect(rand(0,64),rand(0,128),rand(1,3),rand(6,20));}
  c.fillStyle='rgba(210,180,130,.35)';
  for(let y=8;y<128;y+=16)c.fillRect(0,y,64,2);
 });
 const barkMat=new THREE.MeshStandardMaterial({map:barkTex,roughness:.9});
 const leafMat=new THREE.MeshStandardMaterial({color:0x3d7a34,roughness:.8,side:THREE.DoubleSide});
 const leafMat2=new THREE.MeshStandardMaterial({color:0x55963f,roughness:.8,side:THREE.DoubleSide});
 /* изогнутый ствол из трёх сегментов */
 let px=0,py=0;const lean=rand(.1,.3)*(Math.random()<.5?-1:1);
 for(let i=0;i<3;i++){
  const segH=1.3,seg=new THREE.Mesh(new THREE.CylinderGeometry(.17-i*.02,.2-i*.02,segH,9),barkMat);
  seg.position.set(px+lean*i*.18,py+segH/2,0);seg.rotation.z=-lean*.55;seg.castShadow=true;g.add(seg);
  if(i===0)wallMeshes.push(seg);
  px+=lean*.36;py+=segH*.94;
 }
 const topX=px+lean*.18,topY=py+.18;
 /* крона: изогнутые листья (плоскости с изгибом и сужением к концу) */
 function frond(angle,len,mat){
  const geo=new THREE.PlaneGeometry(.34,len,1,7);
  const posA=geo.attributes.position;
  for(let i=0;i<posA.count;i++){
   const yv=posA.getY(i);const t=(yv+len/2)/len;
   posA.setX(i,posA.getX(i)*(1-t*.75));
   posA.setZ(i,-Math.pow(t,2)*len*.42);
  }
  geo.computeVertexNormals();
  const m=new THREE.Mesh(geo,mat);
  m.position.set(topX,topY,0);
  m.rotation.set(0,angle,0);
  m.rotateX(-Math.PI/2.6);
  m.translateY(len/2);
  m.castShadow=true;g.add(m);return m;
 }
 const nFronds=9;
 for(let i=0;i<nFronds;i++)frond(i/nFronds*Math.PI*2+rand(-.15,.15),rand(2.0,2.7),i%2?leafMat:leafMat2);
 /* орехи у основания кроны */
 const nutMat=new THREE.MeshStandardMaterial({color:0x6b4e2a,roughness:.85});
 for(let i=0;i<3;i++){
  const nut=new THREE.Mesh(new THREE.SphereGeometry(.09,8,8),nutMat);
  nut.position.set(topX+rand(-.12,.12),topY-.08,rand(-.12,.12));nut.castShadow=true;g.add(nut);
 }
 /* сухая юбка листьев под кроной */
 const skirt=new THREE.Mesh(new THREE.ConeGeometry(.34,.5,10,1,true),new THREE.MeshStandardMaterial({color:0x8a6b42,roughness:.95,side:THREE.DoubleSide}));
 skirt.position.set(topX,topY-.3,0);skirt.rotation.x=Math.PI;skirt.castShadow=true;g.add(skirt);
 g.position.set(x,0,z);g.rotation.y=rand(0,Math.PI*2);scene.add(g);
 addCollider(x-.3,x+.3,z-.3,z+.3,3.6);
 return g;
}

[[38,8,0,-2],[42,10,2,0],[35,4,0,-2],[10,8,0,-2],[6,10,-2,0],[12,4,0,-2],
 [30,14,3,1],[30,17,-3,0],[24,17,2.5,0],[23,20,2.5,0],[28,25,0,-2.5],[42,28,-3,0],[8,30,2.5,0],[12,42,0,2.5],
 [21,20,-2,0],[16,17,0,-2],[30,38,0,-2]
].forEach((p,i)=>{const base=P(p[0],p[1]);const s=i%2?1.5:1.8;addBoxProp(base.x+p[2],base.z+p[3],s,s,s);if(i%3===0)addBoxProp(base.x+p[2],base.z+p[3],s*.8,s*.8,s*.8,crateMat,s);});
/* фургон на B-сайте */
{const vp=P(5,4);const vanMat=new THREE.MeshLambertMaterial({color:0x39526b});
 addBoxProp(vp.x,vp.z-1,3.4,2.1,1.8,vanMat);addBoxProp(vp.x+1.9,vp.z-1,1.2,1.5,1.7,vanMat);}
[[40,8,-2,2],[36,10,2,-2],[8,8,-4.5,0],[12,9,-2,2],[24,24,2.5,-2],[42,20,-2.5,0],[42,36,-3.5,0],[6,28,5.5,0],[11,15,-2.5,0],[6,40,0,-2.5],[25,17,2.5,0]
].forEach(p=>{const bp=P(p[0],p[1]);addBarrel(bp.x+p[2],bp.z+p[3]);});
[[43,4],[4,4],[4,44],[43,38],[24,36]].forEach(p=>{const pp=P(p[0],p[1]);addPalm(pp.x,pp.z);});
/* мешки с песком у входов на сайты */
[[4,11],[43,11],[25,15]].forEach(p=>{const sp=P(p[0],p[1]);for(let i=0;i<3;i++)addBoxProp(sp.x+i*1.1,sp.z,1.05,.5,.7,new THREE.MeshLambertMaterial({color:0x8f8555}));});
/* рыночные навесы */
function addAwning(x,z,color,ry){const g=new THREE.Group();
 const top=new THREE.Mesh(new THREE.PlaneGeometry(4.4,3),new THREE.MeshLambertMaterial({color,side:THREE.DoubleSide}));
 top.rotation.x=-Math.PI/2+.28;top.position.y=3;top.castShadow=true;g.add(top);wallMeshes.push(top);
 [[-2,-1.3],[2,-1.3],[-2,1.3],[2,1.3]].forEach(p=>{const pole=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,3,6),new THREE.MeshLambertMaterial({color:0x6b4e2e}));pole.position.set(p[0],1.5,p[1]);g.add(pole);});
 g.position.set(x,0,z);g.rotation.y=ry||0;scene.add(g);addCollider(x-2,x+2,z-1.3,z+1.3,0.1);}
[[24,21,0xc94f38,.3],[17,16,0x63a03d,-.3],[10,41,0x3d7ab8,.4],[41,38,0xc9a227,.2]].forEach(a=>{const ap=P(a[0],a[1]);addAwning(ap.x,ap.z,a[2],a[3]);});

/* ============ ЧАСТИЦЫ / ТРАССЕРЫ ============ */
const particles=[];
for(let i=0;i<260;i++){const m=new THREE.Mesh(new THREE.BoxGeometry(.07,.07,.07),new THREE.MeshBasicMaterial({transparent:true}));
 m.visible=false;scene.add(m);particles.push({m,vel:new THREE.Vector3(),life:0,maxLife:1,grav:0});}
function spawnParticles(pos,color,count,speed,life,size=1,grav=-3){
 let spawned=0;
 for(const p of particles){if(p.life>0)continue;
  p.life=p.maxLife=rand(life*.5,life);p.grav=grav;p.m.visible=true;p.m.material.color.set(color);p.m.material.opacity=1;
  p.m.position.copy(pos);p.m.scale.setScalar(size*rand(.6,1.5));
  p.vel.set(rand(-1,1),rand(-.4,1.2),rand(-1,1)).normalize().multiplyScalar(speed*rand(.3,1));
  if(++spawned>=count)break;}
}
function updateParticles(dt){for(const p of particles){if(p.life<=0)continue;p.life-=dt;
 if(p.life<=0){p.m.visible=false;continue;}
 p.vel.y+=p.grav*dt;p.m.position.addScaledVector(p.vel,dt);
 if(p.m.position.y<.05){p.m.position.y=.05;p.vel.y*=-.3;}
 p.m.material.opacity=clamp(p.life/p.maxLife,0,1);}}
/* ============ КРОВЬ (капли + дымка + декали на поверхностях) ============ */
const mistTex=canvasTex(128,128,g=>{const gr=g.createRadialGradient(64,64,4,64,64,62);gr.addColorStop(0,'rgba(150,16,16,.85)');gr.addColorStop(.55,'rgba(130,10,10,.4)');gr.addColorStop(1,'rgba(120,8,8,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);});
const bloodMists=[];
for(let i=0;i<36;i++){const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:mistTex,transparent:true,opacity:0,depthWrite:false}));spr.visible=false;scene.add(spr);bloodMists.push({spr,vel:new THREE.Vector3(),life:0,maxLife:1,startS:1,endS:2});}
const decalGeo=new THREE.CircleGeometry(.34,14);
const bloodDecals=[];
for(let i=0;i<44;i++){const m=new THREE.Mesh(decalGeo,new THREE.MeshBasicMaterial({color:0x5f0707,transparent:true,opacity:0,depthWrite:false}));m.visible=false;m.renderOrder=2;scene.add(m);bloodDecals.push({m,life:0,maxLife:1});}
function spawnBloodMist(pos,dir,big=false){
 for(const m of bloodMists){if(m.life>0)continue;
  m.life=m.maxLife=big?.55:.38;m.spr.visible=true;m.spr.position.copy(pos);
  m.vel.copy(dir).multiplyScalar(big?1.4:.9);m.vel.y+=rand(.2,.7);
  m.startS=big?.7:.45;m.endS=big?2.4:1.5;
  m.spr.scale.set(m.startS,m.startS,1);m.spr.material.opacity=.5;return;}
}
function spawnBlood(pos,dir,opt={}){
 const count=opt.count||10,head=!!opt.head;
 let spawned=0;
 for(const p of particles){if(p.life>0)continue;
  p.life=p.maxLife=rand(.35,.75)*(head?1.25:1);p.grav=-7;
  p.m.visible=true;p.m.material.color.set(choice([0x8a0f0f,0xa31616,0x6e0a0a,0xb81f1f]));p.m.material.opacity=1;
  p.m.position.copy(pos);
  const sp=(head?rand(2.5,5.5):rand(1.5,4));
  p.vel.copy(dir).multiplyScalar(sp*rand(.5,1));
  p.vel.x+=rand(-1.3,1.3);p.vel.z+=rand(-1.3,1.3);p.vel.y+=rand(-.4,head?2.2:1.2);
  const sc=rand(.5,1.3)*(head?1.35:1);
  p.m.scale.set(sc*.55,sc*.55,sc*1.9);
  p.m.lookAt(pos.x+p.vel.x,pos.y+p.vel.y,pos.z+p.vel.z);
  if(++spawned>=count)break;}
 spawnBloodMist(pos,dir,head);
}
function spawnDecal(point,normal,scale=1){
 for(const d of bloodDecals){if(d.life>0)continue;
  d.life=d.maxLife=rand(18,30);d.m.visible=true;
  d.m.position.copy(point).addScaledVector(normal,0.03);
  d.m.lookAt(point.x+normal.x,point.y+normal.y,point.z+normal.z);
  d.m.rotateZ(rand(0,Math.PI*2));
  d.m.scale.setScalar(scale*rand(.8,1.5));
  d.m.material.opacity=.85;return;}
}
function updateBlood(dt){
 for(const m of bloodMists){if(m.life<=0)continue;m.life-=dt;
  if(m.life<=0){m.spr.visible=false;continue;}
  m.spr.position.addScaledVector(m.vel,dt);m.vel.multiplyScalar(Math.max(0,1-2.2*dt));m.vel.y+=.5*dt;
  const t=1-m.life/m.maxLife;const s=m.startS+(m.endS-m.startS)*t;m.spr.scale.set(s,s,1);
  m.spr.material.opacity=.5*(1-t);}
 for(const d of bloodDecals){if(d.life<=0)continue;d.life-=dt;
  if(d.life<=0){d.m.visible=false;continue;}
  d.m.material.opacity=.85*clamp(d.life/5,0,1);}
}
const tracers=[];
for(let i=0;i<40;i++){const m=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,1,5),new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));
 m.visible=false;scene.add(m);tracers.push({m,life:0});}
const _up=new THREE.Vector3(0,1,0),_dir=new THREE.Vector3(),_mid=new THREE.Vector3();
function spawnTracer(a,b,color=0xffd27a){for(const t of tracers){if(t.life>0)continue;
 t.life=.07;t.m.visible=true;t.m.material.color.set(color);t.m.material.opacity=.95;
 _dir.subVectors(b,a);const len=_dir.length();if(len<.1)return;
 _mid.addVectors(a,b).multiplyScalar(.5);t.m.position.copy(_mid);
 t.m.quaternion.setFromUnitVectors(_up,_dir.normalize());t.m.scale.set(1,len,1);return;}}
function updateTracers(dt){for(const t of tracers){if(t.life<=0)continue;t.life-=dt;t.m.material.opacity=Math.max(0,t.life/.07)*.95;if(t.life<=0)t.m.visible=false;}}

/* ============ МОДЕЛИ БОТОВ ============ */
const MAT={
 ct:new THREE.MeshLambertMaterial({color:0x2e6db0}),ctDark:new THREE.MeshLambertMaterial({color:0x1d3d5f}),
 t:new THREE.MeshLambertMaterial({color:0xb5893d}),tDark:new THREE.MeshLambertMaterial({color:0x4a3a20}),
 vest:new THREE.MeshLambertMaterial({color:0x333a35}),gun:new THREE.MeshLambertMaterial({color:0x22252a}),
 gunWood:new THREE.MeshLambertMaterial({color:0x7a4f24}),skin:new THREE.MeshLambertMaterial({color:0xd9a678}),
 black:new THREE.MeshLambertMaterial({color:0x1c1e22})
};
function gunMesh(key,mat){
 const g=new THREE.Group();const def=WEAPONS[key];const L=def?def.len:.5;
 const wood=MAT.gunWood, blk=MAT.gun, dark=MAT.black;
 const B=(w,h,d,x,y,z,m,rx=0,rz=0)=>{const q=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);q.position.set(x,y,z);q.rotation.x=rx;q.rotation.z=rz;q.castShadow=true;g.add(q);return q;};
 const C=(r,len,x,y,z,m)=>{const q=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,8),m);q.rotation.x=Math.PI/2;q.position.set(x,y,z);q.castShadow=true;g.add(q);return q;};
 const seg=(x1,y1,z1,x2,y2,z2,r,m)=>{const a=new THREE.Vector3(x1,y1,z1),b=new THREE.Vector3(x2,y2,z2);const dir=b.clone().sub(a);const len=dir.length();const q=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,8),m);q.position.copy(a).addScaledVector(dir,.5);q.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());q.castShadow=true;g.add(q);return q;};
 if(key==='knife'){
  B(.05,.07,.2,0,-.02,.1,dark,.3);
  const bl=B(.014,.05,.34,0,.01,.4,MAT.gun);bl.castShadow=true;
  return g;
 }
 if(def&&def.slot===2){ /* пистолеты */
  const lm=key==='deagle'?MAT.gun:dark;
  const sl=B(.075,.075,.3,0,.02,.12,lm);
  B(.06,.05,.26,0,-.03,.12,lm);
  C(.018,.06,0,.02,.3,dark);
  B(.055,.17,.09,0,-.13,.05,dark,.35);
  B(.012,.04,.012,0,.075,.25,dark);
  if(key==='usp'){C(.034,.22,0,.02,.4,dark);C(.037,.02,0,.02,.31,lm);C(.037,.02,0,.02,.5,lm);}
  if(key==='deagle')B(.03,.05,.03,0,.06,-.03,dark,-.5);
  return g;
 }
 /* длинноствольные */
 const isSniper=(key==='awp'||key==='scout');
 const isSMG=(key==='mp9'||key==='mac10');
 const stockMat=key==='ak47'?wood:(key==='awp'?MAT.gunWood:(key==='mac10'?dark:MAT.gun));
 B(.085,isSniper?.13:.13,L*.42,0,0,L*.3,stockMat);                 /* ствольная коробка */
 B(.07,.1,L*.22,0,-.1,L*.3,dark);                                  /* нижняя часть */
 if(key==='ak47'){
  B(.07,.07,L*.24,0,.01,L*.62,wood);                              /* деревянное цевьё */
  C(.016,.1,0,.055,L*.78,wood);                                   /* газоотвод сверху */
  C(.017,L*.3,0,.03,L*.85,dark);                                  /* ствол */
  C(.026,.07,0,.03,L*1.0,dark);                                   /* дульная гайка */
  B(.05,.045,.22,0,-.1,L*.38,dark,.3);B(.05,.045,.22,0,-.16,L*.42,dark,.55); /* изогнутый магазин */
  B(.06,.11,.3,0,-.01,-.04,wood,.12);                            /* приклад */
  B(.05,.14,.08,0,-.11,.02,wood,.45);                             /* рукоять */
  B(.01,.06,.01,-.018,.09,L*.86,dark);B(.01,.06,.01,.018,.09,L*.86,dark);
 }else if(key==='m4a4'){
  B(.09,.1,L*.3,0,.01,L*.66,MAT.gun);                             /* цевьё */
  for(let i=0;i<4;i++)B(.095,.02,.025,0,.065,L*.56+i*.07,dark);
  C(.016,L*.3,0,.03,L*.92,dark);
  C(.024,.1,0,.03,L*1.06,dark);
  B(.01,.08,.01,0,.1,L*.78,dark);
  B(.055,.18,.09,0,-.15,L*.36,dark,.18);                          /* магазин */
  C(.018,.22,0,.02,-.02,dark);                                    /* труба приклада */
  B(.06,.12,.24,0,-.01,-.22,MAT.gun);                              /* приклад */
  B(.05,.14,.08,0,-.11,.02,dark,.5);
 }else if(isSniper){
  const sm=key==='awp'?MAT.gunWood:MAT.gun;
  B(.08,.14,.34,0,-.02,-.05,sm);                                   /* приклад */
  B(.08,.04,.16,0,.06,-.1,sm);                                   /* гребень */
  C(key==='awp'?.028:.02,L*.42,0,.03,L*.72,dark);                 /* ствол */
  C(key==='awp'?.038:.026,.12,0,.03,L*.98,dark);                  /* дульный тормоз */
  const sc=C(key==='awp'?.032:.026,L*.3,0,.14,L*.38,dark);        /* прицел */
  B(.03,.07,.03,0,.09,L*.28,dark);B(.03,.07,.03,0,.09,L*.48,dark); /* кольца крепления прицела */
  C(key==='awp'?.045:.033,.09,0,.14,L*.55,dark);                  /* объектив */
  B(.055,.13,.15,0,-.12,L*.42,sm,.1);                             /* магазин */
  B(.055,.06,.07,0,-.005,L*.82,dark);
  seg(-.02,.01,L*.82,-.13,-.2,L*.92,.007,dark);seg(.02,.01,L*.82,.13,-.2,L*.92,.007,dark);
 }else if(key==='mp9'){
  B(.075,.1,L*.24,0,.01,L*.62,MAT.gun);
  C(.015,.16,0,.03,L*.88,dark);C(.024,.08,0,.03,L*.98,dark);
  B(.05,.16,.08,0,-.14,L*.34,dark,.35);                           /* магазин в рукояти */
  B(.05,.12,.07,0,-.1,L*.66,dark,.3);                             /* передняя рукоять */
  C(.007,.2,-.028,.02,-.04,dark);C(.007,.2,.028,.02,-.04,dark);
  B(.09,.06,.02,0,.02,-.15,MAT.gun);
 }else if(key==='mac10'){
  B(.08,.13,L*.34,0,.01,L*.34,dark);
  C(.025,.16,0,.03,L*.68,dark);
  B(.055,.22,.09,0,-.16,L*.3,dark,.15);
  C(.006,.2,-.03,.02,-.02,dark);C(.006,.2,.03,.02,-.02,dark);
  B(.09,.05,.018,0,.02,-.13,dark);
 }else{ /* запасной вариант */
  C(.02,L*.35,0,.03,L*.85,dark);
 }
 return g;
}

function nameSprite(name,team){
 const c=document.createElement('canvas');c.width=256;c.height=56;const g=c.getContext('2d');
 g.fillStyle='rgba(8,12,18,.62)';g.beginPath();if(g.roundRect)g.roundRect(8,8,240,40,10);else g.rect(8,8,240,40);g.fill();
 g.strokeStyle=team==='CT'?'#6db9f2':'#f5bc63';g.lineWidth=3;g.stroke();
 g.font='700 26px Arial';g.textAlign='center';g.textBaseline='middle';
 g.strokeStyle='rgba(0,0,0,.8)';g.lineWidth=5;g.strokeText(name,128,29);
 g.fillStyle=team==='CT'?'#bfe1ff':'#ffe1ae';g.fillText(name,128,29);
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));
 sp.scale.set(2.1,.46,1);sp.position.y=2.32;return sp;
}
function buildBotMesh(team,name,skinColor){
 const group=new THREE.Group();group.rotation.order='YXZ';
 const upperG=new THREE.Group();upperG.position.set(0,.98,0);upperG.rotation.order='YXZ';group.add(upperG);
 const std=(c,m,r)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r});
 const isCT=team==='CT';
 const cloth=std(isCT?0x3d4c5e:0x8a7248,.05,.85);
 const clothDark=std(isCT?0x2c3846:0x6b573a,.05,.88);
 const vestM=std(isCT?0x2b3644:0x4c3d28,.1,.7);
 const packM=std(isCT?0x46536a:0x77683f,.05,.85);
 const skinM=std(skinColor,0,.55);
 const bootM=std(0x1f1d1a,.1,.8);
 const gloveM=std(0x24211d,.05,.9);
 const helmM=std(isCT?0x33455c:0xa68d5f,.35,.5);
 function part(geo,mat,x,y,z,nm,parent,rx=0,ry=0,rz=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;if(nm)m.name=nm;((parent&&parent.isObject3D)?parent:upperG).add(m);return m;}
 const BG=new THREE.BoxGeometry(1,1,1);
 function bx(w,h,d,x,y,z,m,nm,parent,rx=0,ry=0,rz=0){const q=part(BG,m,x,y,z,nm,parent,rx,ry,rz);q.scale.set(w,h,d);return q;}
 function cy(r,len,x,y,z,m,nm,parent,rx=0,ry=0,rz=0){return part(new THREE.CylinderGeometry(r,r,len,10),m,x,y,z,nm,parent,rx,ry,rz);}
 /* ноги с коленями: бедро (hip) + голень с ботинком (knee) */
 function makeLeg(side){
  const hip=new THREE.Group();hip.position.set(.17*side,.98,0);group.add(hip);
  bx(.23,.5,.26,0,-.25,0,clothDark,'leg',hip);
  const knee=new THREE.Group();knee.position.set(0,-.48,0);hip.add(knee);
  bx(.2,.2,.06,0,-.02,.14,vestM,'leg',knee);
  bx(.19,.42,.22,0,-.24,0,cloth,'leg',knee);
  bx(.22,.13,.36,0,-.48,.05,bootM,'leg',knee);
  bx(.2,.09,.1,0,-.5,.21,bootM,'leg',knee);
  bx(.23,.04,.4,0,-.5,.05,std(0x141311,.1,.9),'leg',knee);
  return {hip,knee};
 }
 const _ll=makeLeg(-1),_lr=makeLeg(1);
 const legL=_ll.hip,legR=_lr.hip,kneeL=_ll.knee,kneeR=_lr.knee;
 bx(.07,.2,.12,.16,-.35,.02,std(0x1c1e22,.3,.6),'leg',legR); /* кобура на правом бедре */
 /* торс (в группе корпуса, Y относительно бёдер): таз, грудь, плитоноска с подсумками, ремни */
 bx(.54,.3,.34,0,.04,0,clothDark,'torso');
 bx(.56,.09,.36,0,.2,0,vestM,'torso');
 bx(.07,.07,.03,0,.2,.19,std(0x8b939c,.8,.35),'torso');
 bx(.64,.52,.38,0,.47,0,cloth,'torso');
 bx(.52,.42,.06,0,.47,.21,vestM,'torso');
 bx(.52,.42,.06,0,.47,-.21,vestM,'torso');
 bx(.15,.18,.08,-.18,.38,.26,vestM,'torso');bx(.15,.18,.08,0,.38,.26,vestM,'torso');bx(.15,.18,.08,.18,.38,.26,vestM,'torso');
 bx(.12,.05,.4,-.18,.72,0,vestM,'torso');bx(.12,.05,.4,.18,.72,0,vestM,'torso');
 cy(.13,.09,0,.72,0,clothDark,'torso');
 bx(.24,.13,.3,-.43,.68,0,clothDark,'torso');bx(.24,.13,.3,.43,.68,0,clothDark,'torso');
 bx(.02,.09,.14,-.565,.66,.05,isCT?std(0x3d9be9,0,.6):std(0xe8862e,0,.6),'torso');
 /* рюкзак со спальником */
 bx(.44,.52,.2,0,.44,-.3,packM,'torso');
 bx(.4,.12,.18,0,.74,-.3,clothDark,'torso');
 cy(.085,.42,0,.84,-.3,packM,'torso',undefined,0,0,Math.PI/2);
 bx(.1,.24,.16,-.27,.32,-.3,packM,'torso');bx(.1,.24,.16,.27,.32,-.3,packM,'torso');
 /* ножны на груди слева */
 bx(.05,.22,.03,-.25,.49,.25,std(0x1c1e22,.3,.6),'torso',undefined,.2,0,0);
 /* голова на шейной группе */
 const headG=new THREE.Group();headG.position.set(0,.74,0);upperG.add(headG);
 cy(.07,.12,0,0,0,skinM,'head',headG);
 const headBox=bx(.34,.36,.34,0,.2,0,isCT?skinM:std(0x1d1b18,.05,.92),'head',headG);
 /* лицо: текстура с глазами на передней плоскости */
 const faceTex=canvasTex(128,128,g=>{
  if(isCT){g.fillStyle='#cdb49c';g.fillRect(0,0,128,128);
   g.fillStyle='#2b2119';g.fillRect(28,52,22,7);g.fillRect(78,52,22,7);
   g.fillStyle='#191512';g.fillRect(34,64,9,9);g.fillRect(85,64,9,9);
   g.fillStyle='rgba(90,60,40,.8)';g.fillRect(60,96,20,5);}
  else{g.fillStyle='#191817';g.fillRect(0,0,128,128);
   g.fillStyle='#c9a582';g.beginPath();g.ellipse(64,62,38,26,0,0,7);g.fill();
   g.fillStyle='#16130f';g.fillRect(36,56,18,6);g.fillRect(76,56,18,6);
   g.fillStyle='#0e0d0c';g.fillRect(41,65,8,8);g.fillRect(81,65,8,8);}
 });
 const face=new THREE.Mesh(new THREE.PlaneGeometry(.3,.3),new THREE.MeshStandardMaterial({map:faceTex,roughness:.6}));
 face.position.set(0,.2,.176);face.name='head';headG.add(face);
 if(isCT){
  const dome=new THREE.Mesh(new THREE.SphereGeometry(.27,14,10,0,Math.PI*2,0,Math.PI/2),helmM);
  dome.scale.set(1,.8,1.08);dome.position.y=.3;dome.castShadow=true;dome.name='head';headG.add(dome);
  cy(.275,.07,0,.3,0,helmM,'head',headG);
  bx(.13,.07,.06,0,.38,.24,helmM,'head',headG);
  bx(.02,.09,.16,-.27,.28,.02,helmM,'head',headG);bx(.02,.09,.16,.27,.28,.02,helmM,'head',headG);
  const band=new THREE.Mesh(new THREE.TorusGeometry(.21,.018,8,16,Math.PI),std(0x1c1e22,.3,.6));
  band.rotation.y=Math.PI/2;band.position.y=.34;band.name='head';headG.add(band);
  cy(.065,.045,-.2,.22,0,std(0x1c1e22,.3,.6),'head',headG,0,0,Math.PI/2);
  cy(.065,.045,.2,.22,0,std(0x1c1e22,.3,.6),'head',headG,0,0,Math.PI/2);
  const mic=cy(.011,.2,-.15,.12,.16,std(0x1c1e22,.3,.6),'head',headG,1.1,0,.5);
  const micTip=new THREE.Mesh(new THREE.SphereGeometry(.022,8,8),gloveM);micTip.position.set(-.09,.06,.22);micTip.name='head';headG.add(micTip);
 }else{
  const wrap=new THREE.Mesh(new THREE.TorusGeometry(.22,.07,10,18),helmM);
  wrap.rotation.x=Math.PI/2;wrap.scale.set(1,1.1,1);wrap.position.y=.34;wrap.castShadow=true;wrap.name='head';headG.add(wrap);
  bx(.16,.1,.05,0,.3,-.2,helmM,'head',headG);
  bx(.18,.3,.03,.1,.12,-.19,helmM,'head',headG,.25,0,0);
 }
 /* руки: плечевые суставы + сегменты-плечо/предплечье + кисти (позы ставит updateBotVisual, всё в пространстве корпуса) */
 const segGeo=new THREE.CylinderGeometry(1,1,1,10);
 function armSeg(mat){const m=new THREE.Mesh(segGeo,mat);m.castShadow=true;m.name='arm';upperG.add(m);return m;}
 const sph=(r,m)=>{const q=new THREE.Mesh(new THREE.SphereGeometry(r,10,8),m);q.castShadow=true;q.name='arm';upperG.add(q);return q;};
 const shL=new THREE.Vector3(-.42,.60,0),shR=new THREE.Vector3(.42,.60,0);
 const elbL=sph(.075,clothDark);elbL.position.copy(shL).add(new THREE.Vector3(-.15,-.2,0));
 const elbR=sph(.075,clothDark);elbR.position.copy(shR).add(new THREE.Vector3(.15,-.2,0));
 const upL=armSeg(cloth),foL=armSeg(clothDark),upR=armSeg(cloth),foR=armSeg(clothDark);
 const handL=bx(.09,.07,.14,-.44,-.06,0,gloveM,'arm');
 const handR=bx(.09,.07,.14,.44,-.06,0,gloveM,'arm');
 {const _iER=new THREE.Vector3(.45,.34,.15),_iEL=new THREE.Vector3(-.37,.32,.21),_iHR=new THREE.Vector3(.14,.29,.35),_iHL=new THREE.Vector3(.08,.35,.42);
  _setSeg(upR,shR,_iER,.085);elbR.position.copy(_iER);_setSeg(foR,_iER,_iHR,.068);
  _setSeg(upL,shL,_iEL,.085);elbL.position.copy(_iEL);_setSeg(foL,_iEL,_iHL,.068);}
 const gunGroup=new THREE.Group();gunGroup.position.set(.14,.42,.30);upperG.add(gunGroup);
 /* рюкзак с бомбой C4 за спиной (виден поверх обычного рюкзака) */
 const bombPack=new THREE.Group();
 const bpBody=new THREE.Mesh(new THREE.BoxGeometry(.44,.5,.17),std(0x3f4a2c,.15,.75));bpBody.castShadow=true;bpBody.name='torso';bombPack.add(bpBody);
 const bpPanel=new THREE.Mesh(new THREE.BoxGeometry(.36,.3,.02),std(0x23262a,.4,.5));bpPanel.position.set(0,0,-.095);bpPanel.name='torso';bombPack.add(bpPanel);
 const bpScreen=new THREE.Mesh(new THREE.PlaneGeometry(.22,.13),new THREE.MeshBasicMaterial({color:0x1d3a2a}));
 bpScreen.rotation.y=Math.PI;bpScreen.position.set(-.05,-.04,-.107);bpScreen.name='torso';bombPack.add(bpScreen);
 const blight=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshBasicMaterial({color:0xff3020}));blight.position.set(.13,.1,-.11);blight.name='torso';bombPack.add(blight);
 const bpAnt=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.3,6),std(0x8b939c,.8,.35));bpAnt.position.set(.18,.38,0);bpAnt.rotation.z=-.25;bpAnt.name='torso';bombPack.add(bpAnt);
 const bpHandle=new THREE.Mesh(new THREE.TorusGeometry(.12,.02,8,16,Math.PI),std(0x23262a,.4,.5));bpHandle.position.set(0,.26,0);bpHandle.rotation.y=Math.PI/2;bpHandle.name='torso';bombPack.add(bpHandle);
 bombPack.position.set(0,.44,-.46);bombPack.visible=false;upperG.add(bombPack);
 const nameSp=nameSprite(name,team);group.add(nameSp);
 group.traverse(o=>{if(o.isMesh)o.userData.part=o.name||'torso';});
 return {group,upper:upperG,legL,legR,hipL:legL,hipR:legR,kneeL,kneeR,armL:foL,armR:foR,upL,foL,handL,elbL,upR,foR,handR,elbR,shL,shR,_hL:new THREE.Vector3(.08,.35,.42),_hR:new THREE.Vector3(.14,.29,.35),gunGroup,head:headG,bombPack,bombLight:blight,nameSprite:nameSp,walkPhase:0};
}

/* ============ ВЬЮМОДЕЛЬ ИГРОКА ============ */
const viewGroup=new THREE.Group();viewGroup.position.set(.27,-.26,-.5);camera.add(viewGroup);
let viewGun=null,viewMuzzle=null,viewFlash=null,viewGrenade=null;
function vBox(parent,w,h,d,x,y,z,mat,rx=0,ry=0,rz=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);parent.add(m);return m;}
function vCyl(parent,r,len,x,y,z,mat,rx=Math.PI/2){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,10),mat);m.position.set(x,y,z);m.rotation.x=rx;parent.add(m);return m;}
/* Текстуры и модели гранат CS2: у каждого типа своя форма и своя текстура */
let _grenTex=null;
function grenadeTextures(){
 if(_grenTex)return _grenTex;
 const mk=(base,bands,label,sub)=>canvasTex(256,256,g=>{
  g.fillStyle=base;g.fillRect(0,0,256,256);
  for(let i=0;i<900;i++){g.fillStyle=`rgba(${randi(0,40)},${randi(0,40)},${randi(0,40)},${rand(.03,.1)})`;g.fillRect(rand(0,256),rand(0,256),rand(1,3),rand(1,3));}
  g.fillStyle=bands;
  for(let x=0;x<256;x+=32)g.fillRect(x,0,3,256);
  for(let y=28;y<256;y+=42)g.fillRect(0,y,256,4);
  g.font='900 30px Arial';g.textAlign='center';g.fillStyle='rgba(240,240,230,.92)';
  g.fillText(label,128,118);
  g.font='700 15px Arial';g.fillStyle='rgba(240,220,160,.85)';
  g.fillText(sub,128,142);
  g.fillStyle='rgba(200,60,40,.9)';g.fillRect(88,158,80,5);
 });
 _grenTex={
  he:mk('#4c5527','rgba(30,36,16,.55)','FRAG','M67 · HE'),
  flash:mk('#b9bec4','rgba(90,96,104,.5)','FLASHBANG','MK3A2'),
  smoke:mk('#3f4a44','rgba(22,28,24,.55)','SMOKE','HC · M18')
 };
 return _grenTex;
}
function makeGrenadeModel(type){
 const g=new THREE.Group();const tex=grenadeTextures()[type];
 const bodyMat=new THREE.MeshStandardMaterial({map:tex,metalness:type==='flash'?.65:.35,roughness:type==='flash'?.35:.55});
 const steelM=new THREE.MeshStandardMaterial({color:0x8b939c,metalness:.85,roughness:.35});
 const darkM=new THREE.MeshStandardMaterial({color:0x2c2f33,metalness:.5,roughness:.5});
 function bx(w,h,d,x,y,z,m,rx=0,ry=0,rz=0){const q=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);q.position.set(x,y,z);q.rotation.set(rx,ry,rz);q.castShadow=true;g.add(q);return q;}
 function cy2(r,h,x,y,z,m,rx=0,rz=0){const q=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,14),m);q.position.set(x,y,z);q.rotation.x=rx;q.rotation.z=rz;q.castShadow=true;g.add(q);return q;}
 function addRing(x,y,z){const ring=new THREE.Mesh(new THREE.TorusGeometry(.028,.006,8,18),steelM);ring.position.set(x,y,z);ring.rotation.y=.5;ring.castShadow=true;g.add(ring);}
 if(type==='he'){
  const body=new THREE.Mesh(new THREE.SphereGeometry(.075,18,14),bodyMat);
  body.scale.set(1,.88,1);body.castShadow=true;g.add(body);
  cy2(.028,.045,0,.072,0,darkM);
  cy2(.02,.03,0,.1,0,steelM);
  bx(.016,.17,.045,.075,.01,0,steelM,0,0,-.12);
  addRing(.045,.12,0);
 }else if(type==='flash'){
  cy2(.056,.17,0,-.01,0,bodyMat);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(.056,16,10,0,Math.PI*2,0,Math.PI/2),bodyMat);
  dome.position.y=.075;dome.castShadow=true;g.add(dome);
  cy2(.02,.045,0,.13,0,darkM);
  bx(.014,.16,.04,.062,.01,0,steelM,0,0,-.08);
  addRing(.04,.16,0);
 }else{
  cy2(.06,.18,0,-.01,0,bodyMat);
  cy2(.062,.025,0,.085,0,darkM);
  cy2(.063,.02,0,-.085,0,darkM);
  bx(.05,.05,.05,0,.115,0,darkM);
  bx(.014,.15,.035,.068,0,0,steelM,0,0,-.08);
  addRing(.04,.155,0);
 }
 return g;
}
function buildViewGun(key){
 while(viewGroup.children.length)viewGroup.remove(viewGroup.children[0]);
 viewGun=new THREE.Group();viewGroup.add(viewGun);
 const std=(c,m,r,e)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r,emissive:e||0x000000});
 const M={
  black:std(0x24262a,.6,.45), poly:std(0x2f3237,.2,.72), poly2:std(0x3d4046,.15,.8),
  steel:std(0x8b939c,.9,.32), darkSteel:std(0x4a4f55,.8,.4), wood:std(0x96612f,0,.68),
  woodDark:std(0x6e4520,0,.75), tan:std(0xa68d5f,.1,.7), green:std(0x44513a,.25,.6),
  grip:std(0x1e1f22,.05,.92), blade:std(0xb8bfc7,.92,.28), bladeEdge:std(0xd9dee4,.95,.18),
  glass:new THREE.MeshStandardMaterial({color:0x14333f,metalness:.9,roughness:.12,emissive:0x0a2e3a,emissiveIntensity:.7})
 };
 const B=(w,h,d,x,y,z,mat,rx=0,ry=0,rz=0)=>vBox(viewGun,w,h,d,x,y,z,mat,rx,ry,rz);
 const C=(r,len,x,y,z,mat,rx=Math.PI/2)=>vCyl(viewGun,r,len,x,y,z,mat,rx);
 const seg=(x1,y1,z1,x2,y2,z2,r,mat)=>{const a=new THREE.Vector3(x1,y1,z1),b=new THREE.Vector3(x2,y2,z2);const dir=b.clone().sub(a);const len=dir.length();const q=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,8),mat);q.position.copy(a).addScaledVector(dir,.5);q.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());viewGun.add(q);return q;};
 function serrations(z0,dir,n,mat,w,y){
  for(let i=0;i<n;i++)B(w,.05,.013,0,y,z0+dir*i*.026,mat);
 }
 function sights(frontZ,rearZ,postY){
  B(.05,.022,.03,0,postY+.012,rearZ,M.black);
  B(.012,.035,.014,-.016,postY+.02,rearZ,M.black);B(.012,.035,.014,.016,postY+.02,rearZ,M.black);
  B(.01,.045,.012,0,postY+.018,frontZ,M.black);
 }
 function buildPistol(o){
  const L=o.len;
  B(.068,.072,L,0,.045,-L/2+.04,o.slideMat);                       /* затвор */
  B(.028,.016,L*.92,0,.088,-L/2+.04,o.topMat||M.darkSteel);        /* верхняя планка затвора */
  serrations(.005,-1,4,o.topMat||M.darkSteel,.072,.045);          /* задние насечки */
  serrations(-L+.13,-1,3,o.topMat||M.darkSteel,.072,.045);        /* передние насечки */
  C(.017,.05,0,.045,-L-.005,M.black);                              /* ствол */
  C(.01,.012,0,.045,-L-.032,M.grip);                               /* канал ствола */
  B(.058,.05,L*.88,0,-.008,-L/2+.07,o.frameMat);                   /* рамка */
  B(.05,.028,.16,0,-.042,-L+.13,o.frameMat);                       /* планка/пылезащитная часть */
  B(.02,.018,.12,0,-.088,-.155,M.black);                           /* низ спусковой скобы */
  B(.02,.075,.018,0,-.05,-.21,M.black);                            /* передняя стойка скобы */
  B(.012,.06,.016,0,-.075,-.13,M.darkSteel,.5,0,0);                /* спусковой крючок */
  const gripX=.3;
  B(.056,.2,.098,0,-.135,.015,o.gripMat,gripX,0,0);                /* рукоять */
  B(.06,.17,.07,0,-.125,.012,o.panelMat,gripX,0,0);                /* накладка рукояти */
  B(.066,.024,.112,0,-.232,.078,M.darkSteel,gripX,0,0);            /* основание магазина */
  C(.012,.02,.034,-.095,.045,M.black,0).rotation.z=Math.PI/2;      /* кнопка сброса магазина */
  sights(-L+.07,.045,.082);
  if(o.hammer)B(.03,.05,.03,0,.075,.075,M.darkSteel,-.55,0,0);     /* курок (Deagle) */
  if(o.suppressor){
   C(.034,.24,0,.045,-L-.13,M.black);                              /* глушитель */
   C(.038,.022,0,.045,-L-.045,M.darkSteel);C(.038,.022,0,.045,-L-.215,M.darkSteel);
   C(.014,.014,0,.045,-L-.252,M.grip);
  }
 }
 if(key==='knife'){
  /* Клинок по профилю CS2: Shape -> Extrude, острие вперёд (-Z) */
  const s=new THREE.Shape();
  s.moveTo(-.026,0);s.lineTo(-.028,.24);s.quadraticCurveTo(-.026,.33,-.002,.375);s.lineTo(.02,.35);
  s.quadraticCurveTo(.027,.3,.024,.2);s.lineTo(.022,0);s.lineTo(-.026,0);
  const bladeGeo=new THREE.ExtrudeGeometry(s,{depth:.009,bevelEnabled:true,bevelThickness:.002,bevelSize:.002,bevelSegments:1});
  const blade=new THREE.Mesh(bladeGeo,M.blade);
  blade.rotation.set(-Math.PI/2,0,.1);blade.position.set(.004,.018,-.045);viewGun.add(blade);
  B(.05,.012,.3,0,.026,-.2,M.bladeEdge,-.03,0,0);                   /* режущая кромка сверху профиля */
  B(.048,.09,.17,0,-.035,.04,M.grip,.28,0,0);                      /* рукоять */
  for(let i=0;i<3;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(.042,.009,8,18),M.poly2);ring.position.set(0,-.028-i*.012,.005+i*.045);ring.rotation.x=.28;ring.scale.set(1,1.35,1);viewGun.add(ring);} /* пазы пальцев */
  B(.07,.085,.024,0,-.004,-.06,M.darkSteel);                       /* гарда */
  C(.033,.028,0,-.052,.125,M.steel);                               /* навершие */
  const lanyard=new THREE.Mesh(new THREE.TorusGeometry(.024,.006,8,16),M.darkSteel);
  lanyard.position.set(0,-.07,.145);lanyard.rotation.x=.9;viewGun.add(lanyard);
 }else if(key==='he'||key==='flash'||key==='smoke'){
  const gm=makeGrenadeModel(key);gm.position.set(0,-.03,-.02);gm.rotation.set(.18,-.15,.08);viewGun.add(gm);
 }else if(key==='glock'||key==='usp'||key==='deagle'){
  if(key==='glock')buildPistol({len:.28,slideMat:M.black,topMat:M.darkSteel,frameMat:M.poly,gripMat:M.poly,panelMat:M.grip});
  else if(key==='usp')buildPistol({len:.3,slideMat:M.black,topMat:M.darkSteel,frameMat:M.poly,gripMat:M.poly,panelMat:M.grip,suppressor:true});
  else buildPistol({len:.34,slideMat:M.steel,topMat:M.darkSteel,frameMat:M.darkSteel,gripMat:M.grip,panelMat:M.poly2,hammer:true});
 }else{
  const L=WEAPONS[key].len;
  if(key==='ak47'){
   B(.075,.11,.5,0,0,-.22,M.black);                                /* ствольная коробка */
   B(.07,.03,.4,0,.068,-.2,M.darkSteel);                           /* крышка */
   for(let i=0;i<3;i++)B(.078,.026,.012,0,.058,-.02-i*.09,M.black);/* винтики/штырьки поверх */
   B(.07,.09,.3,0,.005,-.58,M.wood);                               /* цевьё деревянное */
   B(.062,.035,.28,0,.068,-.58,M.woodDark);                        /* верхняя накладка газоотвода */
   C(.016,.34,0,.04,-.82,M.darkSteel);                             /* ствол */
   C(.026,.07,0,.04,-1.02,M.black);                                /* дульная гайка */
   C(.006,.3,0,-.012,-.82,M.steel);                                /* шомпол под стволом */
   B(.055,.07,.05,0,.055,-.68,M.darkSteel);                        /* газблок */
   B(.012,.07,.012,-.02,.1,-.86,M.black);B(.012,.07,.012,.02,.1,-.86,M.black); /* мушка: стойки */
   C(.005,.05,0,.11,-.86,M.black,0);                               /* мушка: штырёк */
   B(.04,.025,.09,0,.095,-.4,M.black,-.35,0,0);                    /* прицельная планка */
   B(.06,.13,.3,0,-.03,.17,M.wood,.14,0,0);                        /* приклад */
   B(.065,.14,.03,0,-.055,.315,M.darkSteel,.14,0,0);               /* затыльник */
   B(.055,.16,.09,0,-.125,.02,M.woodDark,.45,0,0);                 /* пистолетная рукоять */
   B(.05,.15,.09,0,-.16,-.29,M.darkSteel,.28,0,0);                 /* магазин: сегменты изогнутого */
   B(.05,.15,.09,0,-.225,-.335,M.darkSteel,.52,0,0);
   B(.048,.13,.085,0,-.27,-.375,M.black,.78,0,0);
   B(.02,.018,.12,0,-.085,-.17,M.black);                            /* низ скобы */
   C(.009,.11,.05,.02,-.18,M.steel).rotation.z=Math.PI/2;          /* рукоятка затвора */
  }else if(key==='m4a4'){
   B(.07,.09,.48,0,.01,-.2,M.poly);                                /* верхняя коробка */
   B(.065,.08,.34,0,-.055,-.12,M.poly2);                           /* нижняя коробка */
   for(let i=0;i<8;i++)B(.05,.024,.03,0,.068,.0-i*.056,M.black);   /* планка Пикатинни */
   B(.032,.03,.1,.042,.0,-.24,M.black);                            /* окно выброса (бок) */
   B(.085,.1,.34,0,.005,-.55,M.poly2);                             /* цевьё */
   for(let i=0;i<6;i++){B(.09,.02,.03,0,.058,-.42-i*.045,M.black);B(.09,.02,.03,0,-.048,-.42-i*.045,M.black);} /* рёбра цевья */
   C(.016,.3,0,.035,-.85,M.darkSteel);                             /* ствол */
   B(.05,.07,.06,0,.06,-.66,M.black);                              /* газблок */
   C(.024,.1,0,.035,-1.02,M.black);                                /* дульный тормоз */
   for(let i=0;i<3;i++)C(.027,.014,0,.035,-.98-i*.035,M.darkSteel);
   B(.01,.09,.012,-.02,.1,-.68,M.black);B(.01,.09,.012,.02,.1,-.68,M.black);C(.005,.06,0,.115,-.68,M.black,0); /* мушка */
   B(.045,.04,.05,0,.085,.0,M.black);                              /* задний прицел */
   C(.02,.16,0,.02,.1,M.darkSteel);                                /* труба приклада */
   B(.06,.12,.22,0,-.01,.26,M.poly);B(.065,.15,.03,0,-.015,.385,M.black); /* приклад + затыльник */
   B(.03,.03,.08,0,-.085,.3,M.black);                              /* рычажок приклада */
   B(.055,.16,.09,0,-.13,.03,M.poly2,.5,0,0);                      /* рукоять */
   B(.055,.2,.09,0,-.17,-.28,M.poly2,.18,0,0);                     /* магазин */
   B(.06,.025,.1,0,-.275,-.3,M.black,.18,0,0);                     /* основание магазина */
   B(.12,.018,.03,0,.055,.06,M.darkSteel);                         /* рукоятка заряжания */
  }else if(key==='awp'||key==='scout'){
   const sniper=key==='awp';
   const stockMat=sniper?M.green:M.tan, barrelR=sniper?.028:.02, scopeR=sniper?.032:.026, scopeL=sniper?.3:.24;
   B(.08,.13,.55,0,-.01,-.26,stockMat);                            /* ложа */
   B(.075,.16,.26,0,-.02,.13,stockMat);                             /* задняя часть приклада */
   B(.07,.04,.18,0,.055,.15,stockMat);                             /* гребень */
   B(.08,.155,.035,0,-.025,.27,M.black);                          /* затыльник */
   B(.016,.11,.18,.046,-.03,-.05,stockMat);B(.016,.11,.18,-.046,-.03,-.05,stockMat); /* боковые пластины (имитация окна рукояти) */
   B(.055,.15,.09,0,-.125,.0,stockMat,.4,0,0);                     /* рукоять */
   B(.07,.045,.3,0,.062,-.3,M.black);                              /* планка ствольной коробки */
   for(let i=0;i<4;i++)B(.05,.02,.028,0,.088,-.2-i*.07,M.darkSteel);
   C(scopeR,scopeL,0,.14,-.34,M.black);                            /* труба прицела */
   C(scopeR*1.35,.09,0,.14,-.34-scopeL/2-.02,M.black);             /* объектив спереди */
   C(scopeR*.32,.01,0,.14,-.34-scopeL/2-.07,M.glass);              /* передняя линза */
   C(scopeR*1.2,.07,0,.14,-.34+scopeL/2+.02,M.black);              /* окуляр */
   C(scopeR*.8,.008,0,.14,-.34+scopeL/2+.06,M.glass);              /* глазная линза */
   const tur=C(.02,.035,0,.185,-.34,M.darkSteel,0);                /* барабанчик высоты */
   const wind=C(.018,.04,.045,.14,-.34,M.darkSteel,0);wind.rotation.z=Math.PI/2; /* барабанчик ветра */
   B(.03,.05,.03,0,.1,-.26,M.black);B(.03,.05,.03,0,.1,-.46,M.black); /* кольца прицела */
   C(barrelR,.62,0,.035,-.8,M.darkSteel);                         /* ствол */
   if(sniper){C(.038,.13,0,.035,-1.16,M.black);for(let i=0;i<3;i++)C(.041,.016,0,.035,-1.1-i*.04,M.darkSteel);}
   else C(.026,.08,0,.035,-1.14,M.black);
   B(.06,.11,.16,0,-.12,-.3,sniper?M.green:M.tan,.08,0,0);         /* коробчатый магазин */
   B(.03,.04,.06,0,.055,-.18,M.darkSteel);                         /* затворная группа */
   C(.011,.1,.055,.03,-.14,M.steel).rotation.z=Math.PI/2;          /* рукоятка затвора */
   const knob=new THREE.Mesh(new THREE.SphereGeometry(.024,10,8),M.black);knob.position.set(.105,.03,-.14);viewGun.add(knob);
   /* сошки */
   B(.055,.055,.075,0,-.002,-.98,M.black);
   seg(-barrelR*.55,.035-barrelR*.85,-.98,-.11,-.17,-1.04,.008,M.black);seg(barrelR*.55,.035-barrelR*.85,-.98,.11,-.17,-1.04,.008,M.black);
   B(.05,.02,.04,-.11,-.175,-1.04,M.black);B(.05,.02,.04,.11,-.175,-1.04,M.black);
  }else if(key==='mp9'){
   B(.07,.11,.42,0,0,-.2,M.poly);
   for(let i=0;i<7;i++)B(.05,.022,.028,0,.066,-.02-i*.05,M.black);
   B(.075,.09,.2,0,.005,-.48,M.poly2);
   B(.05,.05,.16,-.045,-.02,-.48,M.black);B(.05,.05,.16,.045,-.02,-.48,M.black);
   C(.015,.22,0,.03,-.69,M.darkSteel);
   C(.024,.08,0,.03,-.79,M.black);
   B(.05,.14,.08,0,-.11,-.5,M.poly2,.3,0,0);                       /* передняя рукоять */
   B(.055,.17,.09,0,-.13,.0,M.grip,.35,0,0);                       /* рукоять с магазином */
   B(.05,.2,.08,.0,-.2,.015,M.poly2,.35,0,0);                      /* длинный магазин */
   C(.008,.18,-.028,.025,.1,M.steel);C(.008,.18,.028,.025,.1,M.steel); /* прутья складного приклада */
   B(.09,.07,.02,0,.025,.2,M.poly2);                               /* затыльник приклада */
   B(.012,.05,.012,0,.095,-.6,M.black);                            /* мушка */
   B(.04,.03,.04,0,.085,-.02,M.black);                             /* целик */
  }else if(key==='mac10'){
   B(.075,.13,.4,0,.01,-.18,M.darkSteel);                          /* стальная коробка */
   B(.08,.03,.34,0,.082,-.18,M.black);                             /* верхняя крышка */
   C(.012,.1,0,.105,-.28,M.steel);                                 /* ручка взведения */
   const k1=new THREE.Mesh(new THREE.SphereGeometry(.02,10,8),M.black);k1.position.set(0,.105,-.34);viewGun.add(k1);
   C(.025,.17,0,.035,-.47,M.black);                                /* насадка ствола */
   C(.028,.02,0,.035,-.55,M.darkSteel);
   B(.015,.16,.03,-.045,-.06,-.5,M.darkSteel,0,0,.35);B(.015,.16,.03,.045,-.06,-.5,M.darkSteel,0,0,-.35); /* ремень-стойки спереди */
   B(.055,.24,.09,0,-.17,-.06,M.black,.15,0,0);                    /* магазин в рукояти */
   B(.05,.14,.08,0,-.11,.03,M.poly2,.4,0,0);                       /* рукоять */
   C(.007,.16,-.03,.02,.08,M.steel);C(.007,.16,.03,.02,.08,M.steel); /* проволочный приклад */
   B(.09,.05,.018,0,.02,.17,M.darkSteel);
   B(.012,.04,.012,0,.115,-.36,M.black);B(.03,.025,.03,0,.105,-.02,M.black); /* прицелы */
  }
 }
 viewMuzzle=new THREE.Object3D();
 const mzl=key==='knife'||GRENADES[key]?0:(WEAPONS[key].slot===1?WEAPONS[key].len*1.0:WEAPONS[key].len*.75);
 viewMuzzle.position.set(0,key==='awp'||key==='scout'?.03:0,-.1-mzl*.62);viewGun.add(viewMuzzle);
 const flashTex=canvasTex(64,64,g=>{const gr=g.createRadialGradient(32,32,2,32,32,30);gr.addColorStop(0,'rgba(255,240,180,1)');gr.addColorStop(.4,'rgba(255,160,50,.9)');gr.addColorStop(1,'rgba(255,120,20,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);});
 viewFlash=new THREE.Mesh(new THREE.PlaneGeometry(.34,.34),new THREE.MeshBasicMaterial({map:flashTex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
 viewFlash.position.copy(viewMuzzle.position);viewFlash.visible=false;viewGun.add(viewFlash);
 viewGrenade=null;
}

function refreshViewGun(){if(player)buildViewGun(currentKey(player));}

/* ============ СУЩНОСТИ ============ */
function makeWeaponState(key){const d=WEAPONS[key];return{key,mag:d.mag===Infinity?Infinity:d.mag,reserve:d.reserve};}
function ensureAmmo(ent,key){if(!ent.ammo[key])ent.ammo[key]=makeWeaponState(key);return ent.ammo[key];}
function currentKey(ent){if(ent.slot===1)return ent.primary||ent.pistol;if(ent.slot===2)return ent.pistol;if(ent.slot===3)return'knife';return ent.grenadeType||'he';}
function currentDef(ent){const k=currentKey(ent);return WEAPONS[k]||{name:GRENADES[k].name,slot:4};}
function resetAmmo(ent){for(const k in ent.ammo){const d=WEAPONS[k];if(d&&d.mag!==Infinity){ent.ammo[k].mag=d.mag;ent.ammo[k].reserve=d.reserve;}}}
function giveWeapon(ent,key){const d=WEAPONS[key];if(d.slot===1)ent.primary=key;else ent.pistol=key;ensureAmmo(ent,key);ent.ammo[key]=makeWeaponState(key);}
const SPAWN_OFF=[[0,2.5],[-2.2,.5],[2.2,.5],[-3.4,3.4],[3.4,3.4]];
function spawnPosFor(team,idx){
 const base=team==='CT'?NIDX.ctSpawn:NIDX.tSpawn;
 const o=SPAWN_OFF[idx%SPAWN_OFF.length];
 return{x:base.x+o[0],z:base.z+o[1]};
}
function createEntities(){
 for(const e of entities)if(e.mesh)scene.remove(e.mesh.group);
 entities=[];projectiles.forEach(p=>scene.remove(p.mesh));projectiles=[];smokes.forEach(releaseSmoke);smokes=[];
 player={
  isPlayer:true,name:SET.name||'Player',team:SET.side,pos:new THREE.Vector3(),yaw:0,pitch:0,
  velY:0,hp:100,armor:0,alive:true,hasKit:false,hasBomb:false,money:800,kills:0,deaths:0,
  primary:null,pistol:pistolFor(SET.side),slot:2,ammo:{},grenades:{he:0,flash:0,smoke:0},grenadeType:'he',
  nextShot:0, reloading:false,reloadEnd:0,switchT:0,burst:0,walkCycle:0,speedNow:0,plantP:0,defuseP:0,
  mesh:null,skill:.6,reaction:0,survived:false,flashT:0,lastSeenBy:null,minimapPing:0,spawnIdx:0
 };
 ensureAmmo(player,player.pistol);
 entities.push(player);
 const names=shuffle([...BOT_NAMES]);
 let ni=0;
 const mkBot=(team,idx)=>{
  const name=names[ni++%names.length];const skin=choice([0xd9a678,0xc98d5f,0xa86f45,0xe8b98a]);
  const mesh=buildBotMesh(team,name,skin);scene.add(mesh.group);
  const diff=DIFFS[SET.diff];
  const bot={
   isPlayer:false,name,team,pos:mesh.group.position,yaw:Math.PI,mesh,hp:100,armor:0,alive:true,
   hasKit:false,hasBomb:false,money:800,kills:0,deaths:0,pistol:pistolFor(team),primary:null,slot:2,ammo:{},
   grenades:{he:Math.random()<.5?1:0,flash:Math.random()<.4?1:0,smoke:Math.random()<.3?1:0},grenadeType:'he',
   nextShot:0,reloading:false,reloadEnd:0,switchT:0,speedNow:0,plantP:0,defuseP:0,survived:false,velY:0,velYSpeed:0,
   skill:clamp(diff.skill+rand(-.18,.18),0,1),reaction:diff.reaction,speedMul:diff.speed*rand(.93,1.05),diff:DIFFS[SET.diff],aimSettle:0,forceCrouchT:0,usedUtil:false,role:null,peekFlip:false,
   path:[],destQueue:[],finalDest:null,plan:null,post:null,lookYaw:team==='CT'?0:Math.PI,
   target:null,targetSeenAt:0,reactionT:0,burstLeft:0,burstPause:0,strafeT:0,strafeDir:1,
   losT:rand(0,.2),stuckT:0,lastPos:new THREE.Vector3(),brainT:rand(0,.5),pingT:0,flashT:0,
   throwCd:rand(4,10),isDefuser:false,bombPickup:null,peekT:rand(2,5),spawnIdx:idx,deathT:0,walkPhase:0
  };
  ensureAmmo(bot,bot.pistol);
  mesh.group.traverse(o=>{if(o.isMesh)o.userData.bot=bot;});
  entities.push(bot);return bot;
 };
 for(let i=1;i<SET.mode;i++)mkBot(SET.side,i);
 for(let i=0;i<SET.mode;i++)mkBot(SET.side==='CT'?'T':'CT',i);
}
function aliveBots(team){return entities.filter(e=>!e.isPlayer&&e.alive&&e.team===team);}
function teamAlive(team){return entities.filter(e=>e.alive&&e.team===team).length;}
function placeAtSpawn(ent){
 const p=spawnPosFor(ent.team,ent.isPlayer?0:ent.spawnIdx||0);
 ent.pos.set(p.x,0,p.z);ent.hp=100;ent.alive=true;ent.reloading=false;ent.plantP=0;ent.defuseP=0;ent.flashT=0;
 ent.hasBomb=false;ent.path=[];ent.destQueue=[];ent.finalDest=null;ent.target=null;ent.burstLeft=0;ent.burstPause=0;ent.usedUtil=false;ent.aimSettle=0;ent.forceCrouchT=0;ent.peekFlip=false;ent.velY=0;
 if(ent.isPlayer){ent.yaw=0;ent.pitch=0;ent.velY=0;try{yaw=0;pitch=0;}catch(e){}camera.fov=75;camera.updateProjectionMatrix();}
 else{ent.mesh.group.rotation.set(0,Math.PI,0);ent.yaw=Math.PI;ent.deathT=0;ent.mesh.group.scale.y=1;ent.mesh.bombPack.visible=false;ent.mesh.group.position.y=0;ent.mesh.group.visible=true;ent.mesh.head.rotation.set(0,0,0);ent.mesh.gunGroup.rotation.set(0,0,0);ent.mesh.gunGroup.position.set(.14,.42,.30);ent.mesh.upper.position.set(0,.98,0);ent.mesh.upper.rotation.set(0,0,0);ent.mesh.hipL.position.y=.98;ent.mesh.hipR.position.y=.98;ent.mesh.hipL.rotation.set(0,0,0);ent.mesh.hipR.rotation.set(0,0,0);ent.mesh.kneeL.rotation.set(0,0,0);ent.mesh.kneeR.rotation.set(0,0,0);ent._crouchAmt=0;}
 resetAmmo(ent);
 /* броня выжившим */
 if(!ent.survived)ent.armor=0;
}
function botChooseWeapon(bot){
 if(bot.survived&&(bot.primary||bot.pistol))return;
 bot.primary=null;
 const diff=DIFFS[SET.diff];
 if(G.round<=1){bot.pistol=pistolFor(bot.team);ensureAmmo(bot,bot.pistol);bot.slot=2;return;}
 const roll=Math.random();
 const isAWPer=bot.spawnIdx===(SET.mode-1)&&bot.money>=4750&&Math.random()<.45;
 if(isAWPer){giveWeapon(bot,'awp');bot.slot=1;bot.speedMul*=.93;}
 else if(bot.money>=2700&&roll<.78){giveWeapon(bot,rifleFor(bot.team));bot.slot=1;}
 else if(bot.money>=1250&&roll<.9){giveWeapon(bot,smgFor(bot.team));bot.slot=1;}
 else{if(bot.money>=700&&Math.random()<.4)giveWeapon(bot,'deagle');else{bot.pistol=pistolFor(bot.team);ensureAmmo(bot,bot.pistol);}bot.slot=2;}
 if(bot.money>=650&&Math.random()<.7){bot.armor=100;bot.money-=650;}
 if(bot.team==='CT'&&bot.money>=400&&Math.random()<.5){bot.hasKit=true;bot.money-=400;}
}
const POSTS={
 A:[{c:'aSite',look:.2},{c:'aSiteWest',look:.7},{c:'jungle',look:2.6},{c:'palaceTop',look:.5},{c:'aSiteMain',look:0}],
 B:[{c:'bSite',look:.2},{c:'bShortTop',look:2.4},{c:'bSiteWest',look:.4},{c:'bShort',look:-2.2},{c:'bMainTop',look:0}],
 MID:[{c:'midTop',look:Math.PI},{c:'ctSpawn',look:Math.PI},{c:'connMid',look:1.4}]
};
const ROUTES={
 A:['bottomMid','bottomEast','aMainLow','aMainMid','aMainTop','aSiteMain','aSite'],
 AmainLowPlant:null,
 B:['tSpawnN','bMainLow','bMainMid','bMainTop','bSite'],
 MidA:['midBottom','midMid','midTun','connMid','connEast','palaceMid','jungle','palaceTop','aSiteWest','aSite'],
 MidB:['midBottom','midMid','tunMid','tunWest','bMainMid','bMainTop','bSite'],
 ShortB:['midBottom','midMid','midTun','midTop','ctWest','bShort','bShortTop','bSite']
};
const PLANT_SPOTS={A:[P(40,6),P(36,9),P(42,9)],B:[P(7,6),P(10,9),P(5,9)]};
const POSTPLANT={A:[P(32,10),P(35,13),P(42,17),P(35,6)],B:[P(12,12),P(6,16),P(12,16),P(4,5)]};
const CT_GUARD={A:[P(35,13),P(32,10),P(42,17)],B:[P(12,12),P(6,16),P(12,16)]};
const EXEC_SMOKE={A:P(31,13),B:P(13,13)};
const EXEC_FLASH={A:P(39,7),B:P(7,7)};

function setDestination(bot,tx,tz){
 const start=nearestNode(bot.pos),end=nearestNode({x:tx,z:tz});
 const pathIds=bfsPath(start.id,end.id);
 bot.path=[];
 for(const id of pathIds){const n=NODES[id];if(Math.hypot(n.x-bot.pos.x,n.z-bot.pos.z)>0.4)bot.path.push({x:n.x,z:n.z,node:n.name});}
 if(Math.hypot(tx-(bot.path.length?bot.path[bot.path.length-1].x:end.x),tz-(bot.path.length?bot.path[bot.path.length-1].z:end.z))>0.8)
  bot.path.push({x:tx,z:tz,node:'final'});
 bot.finalDest={x:tx,z:tz};
}
function setDestByNode(bot,name){const n=NIDX[name];setDestination(bot,n.x,n.z);}
function queueRoute(bot,nodes,finalPoint){
 bot.destQueue=nodes.slice();bot.finalPoint=finalPoint||null;
 advanceQueue(bot);
}
function advanceQueue(bot){
 if(!bot.destQueue.length){if(bot.finalPoint){setDestination(bot,bot.finalPoint.x,bot.finalPoint.z);bot.finalPoint=null;}else bot.path=[];return;}
 const name=bot.destQueue.shift();setDestByNode(bot,name);
}
/* Командная информация: бот сообщил своей команде, где враг (видел / получил урон / убил тиммейта).
   Сложность влияет на задержку: новобранец узнаёт позже, элита — почти сразу. */
function shareInfo(fromEnt,enemyPos,kind){
 if(!fromEnt||!enemyPos)return;
 G.infoSeq=(G.infoSeq||0)+1;
 G.info[fromEnt.team]={id:G.infoSeq,x:enemyPos.x,z:enemyPos.z,site:siteAt(enemyPos),kind:kind||'see',t:G.time,from:fromEnt.name};
}
/* Слух: выстрел слышат вражеские боты в радиусе 26м — запомнят источник */
function hearShot(shooter){
 if(!shooter)return;
 for(const b of entities){
  if(b.isPlayer||!b.alive||b.team===shooter.team)continue;
  if((b.flashT||0)>0.5)continue; /* оглушён флешкой — выстрелов не слышит */
  if(dist2d(b.pos,shooter.pos)>26)continue;
  b.lastHeard={x:shooter.pos.x,z:shooter.pos.z,t:G.time,from:shooter};
  b.lastAttacker=shooter;
 }
}
function postSiteOf(nodeName){
 if(!nodeName)return null;
 if(/^aSite|^palace|^jungle|^aStairs|^aRamp/.test(nodeName))return'A';
 if(/^bSite|^bShort|^bMain|^bWindow/.test(nodeName))return'B';
 return'MID';
}
function assignBotPlans(){
 const ctBots=entities.filter(e=>!e.isPlayer&&e.team==='CT');
 const tBots=entities.filter(e=>!e.isPlayer&&e.team==='T');
 const diff=DIFFS[SET.diff];
 /* --- CT: якоря на сайтах, мид-холдер, ротаторы; снайпер держит длинный угол --- */
 const ctPosts=shuffle([...POSTS.A,...POSTS.B,...POSTS.MID]);
 const usedPosts=new Set();
 const seenSite={A:false,B:false};
 ctBots.forEach((b,i)=>{
  let post=ctPosts[i%ctPosts.length];
  if(b.primary==='awp'){const _ap=[{c:'midTop',look:Math.PI},{c:'aSiteMain',look:0},{c:'bShortTop',look:2.4}].filter(p=>!usedPosts.has(p.c));if(_ap.length)post=choice(_ap);}
  usedPosts.add(post.c);
  const ps=postSiteOf(post.c);
  b.post=post;b.lookYaw=post.look;
  b.plan={kind:'hold'};
  b.role=b.primary==='awp'?'awper':(ps==='MID'?'mid':((ps==='A'||ps==='B')&&!seenSite[ps]?'anchor':'rotator'));
  if(ps==='A'||ps==='B')seenSite[ps]=true;
  queueRoute(b,[post.c]);
 });
 /* --- T: маршрут команды, носитель, вход, поддержка и возможный фейк/люркер --- */
 const routes=['A','B','MidA','MidB','ShortB'];
 G.teamRoute=choice(routes);
 const siteOfRoute=r=>(r==='A'||r==='MidA')?'A':'B';
 const teamSite=siteOfRoute(G.teamRoute);
 tBots.forEach((b,i)=>{
  const r=(i===0)?G.teamRoute:(Math.random()<.72?G.teamRoute:choice(routes));
  const site=siteOfRoute(r);
  b.plan={kind:'attack',route:r,site};
  b.role=b.hasBomb?'planter':(b.primary==='awp'?'awper':(i===0?'entry':'support'));
  const plantSpot=b.hasBomb?PLANT_SPOTS[site][0]:PLANT_SPOTS[site][i%PLANT_SPOTS[site].length];
  queueRoute(b,ROUTES[r].slice(),plantSpot);
 });
 /* Фейк: один не-носитель шумит к противоположному сайту, затем поворачивает на основной */
 const diffFake=Math.random()<diff.fake;
 if(diffFake&&tBots.length>1){
  const cands=tBots.filter(b=>!b.hasBomb);
  if(cands.length){
   const lurker=choice(cands);
   const fakeRoute=teamSite==='A'?'ShortB':'A';
   const fakeNodes=fakeRoute==='ShortB'?ROUTES.ShortB.slice(0,ROUTES.ShortB.indexOf('bShortTop')+1):ROUTES.A.slice(0,ROUTES.A.indexOf('aMainTop')+1);
   const fakeEntry=fakeRoute==='ShortB'?P(12,12):P(42,17);
   lurker.plan={kind:'attack',route:fakeRoute,site:teamSite,realRoute:G.teamRoute,lurker:true};
   lurker.role='lurker';
   lurker.path=[];lurker.destQueue=[];lurker.finalPoint=null;
   queueRoute(lurker,fakeNodes,fakeEntry);
  }
 }
}
function resetRound(first=false){
 G.round++;
 projectiles.forEach(p=>scene.remove(p.mesh));projectiles=[];
 smokes.forEach(releaseSmoke);smokes=[];
 G.bomb.planted=false;G.bomb.carrier=null;G.bomb.dropped=false;G.bomb.timer=0;G.bomb.site=null;
 if(G.bomb.mesh)G.bomb.mesh.visible=false;
 possessed=null;specIndex=0;specBot=null;$('specTag').classList.add('hidden');resetTouchToggles();
 G.info.CT=null;G.info.T=null;
 for(const e of entities){
  const wasSurvived=e.survived;
  placeAtSpawn(e);
  if(!wasSurvived&&e.isPlayer){e.primary=null;e.pistol=pistolFor(e.team);ensureAmmo(e,e.pistol);e.armor=0;e.hasKit=false;e.grenades={he:0,flash:0,smoke:0};}
  if(e.isPlayer&&first&&SET.primary&&WEAPONS[SET.primary])giveWeapon(e,SET.primary);
  if(!e.isPlayer){botChooseWeapon(e);botWeaponVisual(e);}
  if(e.isPlayer)e.slot=e.primary?1:2;
  if(!e.isPlayer)e.slot=e.primary?1:2;
  e.survived=false;
 }
 /* носитель бомбы */
 if(player.team==='T'){player.hasBomb=true;G.bomb.carrier=player;}
 else{const tbs=entities.filter(e=>!e.isPlayer&&e.team==='T');const carrier=choice(tbs);if(carrier){carrier.hasBomb=true;G.bomb.carrier=carrier;carrier.mesh.bombPack.visible=true;}}
 assignBotPlans();
 refreshViewGun();updateWeaponSlots();updateAliveBars();
 if(player.mesh)player.mesh.bombPack.visible=false;
}
function startMatch(){
 initAudio();if(AC&&AC.state==='suspended')AC.resume();
 createEntities();
 G.scoreCT=0;G.scoreT=0;G.round=0;G.matchWinner=null;
 resetRound(true);
 G.state='freeze';G.freezeT=4;G.roundTime=0;G.paused=false;
 $('menu').classList.add('hidden');$('matchEnd').classList.add('hidden');$('pause').classList.add('hidden');
 $('hud').classList.remove('hidden');
 showCenter('РАУНД 1','Закупка · B — купить оружие и броню',2500);
 lockPointer();
}
function nextRound(){resetRound(false);G.state='freeze';G.freezeT=4;G.roundTime=0;showCenter('РАУНД '+G.round,'',1800);updateScoreboard();}

/* ============ ВВОД ============ */
const keys={};let mouseDown=false,triggerDown=false,aimDown=false;
let yaw=0,pitch=0;
addEventListener('keydown',e=>{
 if(e.code==='Tab'){e.preventDefault();if(G.state==='freeze'||G.state==='live'){updateScoreboard();$('scoreboard').classList.remove('hidden');}return;}
 if(e.code==='Space')e.preventDefault();
 keys[e.code]=true;
 if(!player)return;
 if(G.state!=='freeze'&&G.state!=='live')return;
 if(!e.repeat){
  if(e.code==='KeyQ')cycleSpectate(-1);
  if(e.code==='KeyE')cycleSpectate(1);
  if(e.code==='KeyF')togglePossess();
 }
 const ce=controlledEntity();
 if(e.code==='Digit1'&&ce)switchSlot(ce,1);
 if(e.code==='Digit2'&&ce)switchSlot(ce,2);
 if(e.code==='Digit3'&&ce)switchSlot(ce,3);
 if(e.code==='Digit4'&&ce)switchSlot(ce,4);
 if(e.code==='KeyG'&&ce)cycleGrenadeType(ce,1);
 if(e.code==='KeyR'&&ce)startReload(ce);
 if(e.code==='KeyB')toggleBuy();
});
addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='Tab')$('scoreboard').classList.add('hidden');});
addEventListener('mousemove',e=>{
 if(!G.locked||!player)return;
 if(G.state!=='freeze'&&G.state!=='live'&&G.state!=='roundEnd')return;
 const _dce=controlledEntity();if(_dce&&(_dce.defuseP>0||_dce.plantP>0))return; /* плант/дефьюз: обзор заблокирован */
 const s=.0021*SET.sens;
 yaw-=e.movementX*s;pitch-=e.movementY*s;pitch=clamp(pitch,-1.45,1.45);
 player.yaw=yaw;player.pitch=pitch;
});
renderer.domElement.addEventListener('mousedown',e=>{
 if(IS_TOUCH)return; /* на телефоне нет pointer lock: тапы не должны дёргать паузу */
 if(G.state==='menu')return;
 if(!G.locked&&!G.buyOpen&&!G.paused){lockPointer();return;}
 if(!G.locked)return;
 if(e.button===0){mouseDown=true;triggerDown=true;}
 if(e.button===2)aimDown=true;
});
addEventListener('mouseup',e=>{if(e.button===0){mouseDown=false;triggerDown=false;}if(e.button===2)aimDown=false;});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('wheel',e=>{
 if(!player||!G.locked||(G.state!=='live'&&G.state!=='freeze'))return;
 const dir=e.deltaY>0?1:-1;
 const ce=controlledEntity();if(!ce)return;
 if(ce.slot===4){cycleGrenadeType(ce,dir>0?1:-1);return;} /* колесо в слоте гранат листает типы */
 let s=ce.slot;
 for(let i=0;i<3;i++){s=((s-1+dir+4)%4)+1;if(slotAvailable(ce,s)){switchSlot(ce,s);break;}}
},{passive:true});
/* ============ СЕНСОРНОЕ УПРАВЛЕНИЕ ============ */
let joyId=null,joyVec={x:0,y:0},joyActive=false;
let touchCrouch=false,touchAds=false;
function resetTouchToggles(){
 touchCrouch=false;touchAds=false;aimDown=false;throwChargeStart=null;keys['ControlLeft']=false;
 const c=$('tCrouch'),a=$('tAds');if(c)c.classList.remove('on');if(a)a.classList.remove('on');
}
const JOY_R=44;
function setJoyVec(x,y){
 joyVec.x=x;joyVec.y=y;
 const knob=$('joyKnob');
 if(knob)knob.style.transform=`translate(${x*JOY_R*0.82}px,${y*JOY_R*0.82}px)`;
}
function applyLookDelta(dx,dy){
 if(!player)return;
 const _ce=controlledEntity();if(_ce&&(_ce.defuseP>0||_ce.plantP>0))return; /* плант/дефьюз: пальцем тоже не повернуть */
 const s=0.0042*SET.sens;
 yaw-=dx*s;pitch-=dy*s;pitch=clamp(pitch,-1.45,1.45);
 player.yaw=yaw;player.pitch=pitch;
}
function cycleGrenadeType(ent,dir=1){
 const owned=['he','flash','smoke'].filter(t=>ent.grenades[t]>0);
 if(!owned.length)return;
 let i=owned.indexOf(ent.grenadeType);if(i<0)i=0;
 ent.grenadeType=owned[((i+dir)%owned.length+owned.length)%owned.length];
 if(ent.isPlayer||ent===possessed){buildViewGun(currentKey(ent));updateWeaponSlots();updateHudAmmo();}
}
function selectGrenadeType(t){
 const ce=controlledEntity();if(!ce||ce.grenades[t]<=0)return;
 if(ce.plantP>0||ce.defuseP>0)return;
 ce.grenadeType=t;ce.slot=4;ce.reloading=false;ce.switchT=G.time+.3;
 buildViewGun(t);updateWeaponSlots();updateHudAmmo();
}
function cycleWeaponTouch(){
 const ce=controlledEntity();if(!ce)return;
 if(ce.slot===4){cycleGrenadeType(ce,1);return;} /* в слоте гранат кнопка листает типы */
 let s=ce.slot;
 for(let i=0;i<4;i++){s=(s%4)+1;if(slotAvailable(ce,s)){switchSlot(ce,s);break;}}
}
function initTouchControls(){
 if(!IS_TOUCH)return;
 const joy=$('joyBase');
 function joyMove(t){
  const r=joy.getBoundingClientRect();
  const cx=r.left+r.width/2,cy=r.top+r.height/2;
  let dx=(t.clientX-cx)/JOY_R,dy=(t.clientY-cy)/JOY_R;
  const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}
  setJoyVec(dx,dy);
 }
 joy.addEventListener('touchstart',e=>{e.preventDefault();const t=e.changedTouches[0];joyId=t.identifier;joyActive=true;joyMove(t);},{passive:false});
 joy.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches)if(t.identifier===joyId)joyMove(t);},{passive:false});
 const joyEnd=e=>{for(const t of e.changedTouches)if(t.identifier===joyId){joyId=null;joyActive=false;setJoyVec(0,0);}};
 joy.addEventListener('touchend',joyEnd);joy.addEventListener('touchcancel',joyEnd);
 /* обзор пальцем по холсту */
 let lookId=null,lastLX=0,lastLY=0;
 const cv=renderer.domElement;
 cv.addEventListener('touchstart',e=>{
  if(G.state==='menu')return;
  for(const t of e.changedTouches){if(lookId===null){lookId=t.identifier;lastLX=t.clientX;lastLY=t.clientY;}}
 },{passive:true});
 cv.addEventListener('touchmove',e=>{
  e.preventDefault();
  for(const t of e.changedTouches){if(t.identifier===lookId){applyLookDelta(t.clientX-lastLX,t.clientY-lastLY);lastLX=t.clientX;lastLY=t.clientY;}}
 },{passive:false});
 const lookEnd=e=>{for(const t of e.changedTouches)if(t.identifier===lookId)lookId=null;};
 cv.addEventListener('touchend',lookEnd);cv.addEventListener('touchcancel',lookEnd);
 /* экранные кнопки */
 const bindHold=(id,down,up)=>{
  const el=$(id);if(!el)return;
  el.addEventListener('touchstart',e=>{e.preventDefault();if(down)down();},{passive:false});
  el.addEventListener('mousedown',e=>{e.preventDefault();if(down)down();});
  if(up){
   const release=e=>{if(e)e.preventDefault();up();};
   el.addEventListener('touchend',release,{passive:false});
   el.addEventListener('touchcancel',()=>up());
   el.addEventListener('mouseup',release);
  }
 };
 bindHold('tFire',()=>{mouseDown=true;triggerDown=true;},()=>{mouseDown=false;triggerDown=false;});
 bindHold('tAds',()=>{touchAds=!touchAds;aimDown=touchAds;const el=$('tAds');if(el)el.classList.toggle('on',touchAds);});
 bindHold('tJump',()=>{keys['Space']=true;},()=>{keys['Space']=false;});
 bindHold('tCrouch',()=>{touchCrouch=!touchCrouch;keys['ControlLeft']=touchCrouch;const el=$('tCrouch');if(el)el.classList.toggle('on',touchCrouch);});
 bindHold('tInteract',()=>{if(player&&!player.alive&&!possessed)cycleSpectate(1);else keys['KeyE']=true;},()=>{keys['KeyE']=false;});
 bindHold('tReload',()=>{const ce=controlledEntity();if(ce)startReload(ce);});
 bindHold('tWeapon',()=>cycleWeaponTouch());
 bindHold('tBuy',()=>toggleBuy(true));
 bindHold('tSpecPrev',()=>cycleSpectate(-1));
 bindHold('tPossess',()=>togglePossess());
 bindHold('tPause',()=>{if(G.state==='live'||G.state==='freeze'){resetTouchToggles();const s2=$('sens2');if(s2)s2.value=SET.sens;G.paused=true;$('pause').classList.remove('hidden');}});
 bindHold('tFull',()=>toggleFullscreen());
 bindHold('tFireZone',()=>{mouseDown=true;triggerDown=true;},()=>{mouseDown=false;triggerDown=false;});
 const _gp=$('grenadePicker');
 if(_gp)_gp.querySelectorAll('.gp-btn').forEach(_b=>{
  const _sel=e=>{e.preventDefault();selectGrenadeType(_b.dataset.type);};
  _b.addEventListener('touchstart',_sel,{passive:false});
  _b.addEventListener('mousedown',_sel);
 });
 /* тап по слоту оружия внизу — выбрать именно его */
 const ws=$('weaponSlots');
 if(ws){
  const pickSlot=e=>{
   const slotEl=e.target.closest?e.target.closest('.wslot'):null;
   if(!slotEl)return;
   const ce=controlledEntity();if(!ce)return;
   switchSlot(ce,+slotEl.dataset.n);
  };
  ws.addEventListener('touchstart',e=>{e.preventDefault();pickSlot(e);},{passive:false});
  ws.addEventListener('mousedown',e=>{e.preventDefault();pickSlot(e);});
 }
}
function slotAvailable(ent,s){
 if(s===1)return !!ent.primary;
 if(s===2)return true;
 if(s===3)return true;
 if(s===4)return ent.grenades.he>0||ent.grenades.flash>0||ent.grenades.smoke>0;
 return false;
}
function switchSlot(ent,s){
 if(ent.plantP>0||ent.defuseP>0)return; /* руки заняты бомбой */
 if(!ent.isPlayer&&ent!==possessed){ent.slot=s===1&&ent.primary?1:2;return;}
 if(!slotAvailable(ent,s)&&s!==2){/* пустойprimary -> пистолет */ if(s===1)s=2;else return;}
 if(s===4){ /* цикл по типам гранат */
  const owned=['he','flash','smoke'].filter(k=>ent.grenades[k]>0);
  if(!owned.length)return;
  if(ent.slot===4){const i=owned.indexOf(ent.grenadeType);ent.grenadeType=owned[(i+1)%owned.length];}
  else ent.grenadeType=owned[0];
 }
 ent.slot=s;throwChargeStart=null;ent.reloading=false;ent.switchT=G.time+.3;ent.burst=0;
 buildViewGun(currentKey(ent));updateWeaponSlots();
}
function lockPointer(){if(IS_TOUCH)return;try{const p=renderer.domElement.requestPointerLock&&renderer.domElement.requestPointerLock();if(p&&p.catch)p.catch(()=>{});}catch(e){}}
function tryFullscreen(){
 try{
  if(document.fullscreenElement)return Promise.resolve();
  const el=document.documentElement;
  const req=el.requestFullscreen||el.webkitRequestFullscreen;
  if(req){const p=req.call(el);return (p&&p.catch)?p.catch(()=>{}):Promise.resolve();}
 }catch(e){}
 return Promise.resolve();
}
function toggleFullscreen(){
 try{
  if(document.fullscreenElement){const ex=document.exitFullscreen||document.webkitExitFullscreen;if(ex)ex.call(document);}
  else tryFullscreen();
 }catch(e){}
}
document.addEventListener('pointerlockchange',()=>{
 if(IS_TOUCH){G.locked=false;return;} /* на телефоне пауза — только кнопкой, не от тапов по экрану */
 G.locked=document.pointerLockElement===renderer.domElement;
 if(G.locked){$('pause').classList.add('hidden');G.paused=false;}
 else{
  mouseDown=false;aimDown=false;
  if((G.state==='live'||G.state==='freeze')&&!G.buyOpen&&!G.intentionalUnlock){
   const s2=$('sens2');if(s2)s2.value=SET.sens;
   G.paused=true;$('pause').classList.remove('hidden');
  }
  G.intentionalUnlock=false;
 }
});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

/* ============ СТРЕЛЬБА ИГРОКА ============ */
let recoilPitch=0,bloom=0,viewKick=0,reloadAnim=0,knifeAnim=0,throwAnim=0;
let throwChargeStart=null;
const raycaster=new THREE.Raycaster();
function startReload(ent){
 if(ent.reloading||!ent.alive)return;
 const k=currentKey(ent);const d=WEAPONS[k];if(!d||d.mag===Infinity)return;
 const st=ensureAmmo(ent,k);
 if(st.mag>=d.mag||st.reserve<=0)return;
 ent.reloading=true;ent.reloadEnd=G.time+d.reload;
 if(ent.isPlayer||ent===possessed){
  reloadAnim=0;
  if(playSfx('relOut_'+k,.85)){
   const _rk=k,_re=ent;
   setTimeout(()=>{if(_re.reloading&&currentKey(_re)===_rk&&!playSfx('relIn_'+_rk,.85))playSfx('relOut_'+_rk,.55,.8);},Math.max(0,(d.reload-.4)*1000));
  }else sfxReload();
 }else if(player){
  const _rd=dist2d(ent.pos,player.pos);
  if(_rd<30)playSfx('relOut_'+k,clamp(1-_rd/30,.08,.5));
 }
}
function finishReload(ent){
 const k=currentKey(ent);const d=WEAPONS[k];if(!d)return;
 const st=ensureAmmo(ent,k);
 const need=d.mag-st.mag,take=Math.min(need,st.reserve);
 st.mag+=take;st.reserve-=take;ent.reloading=false;
}
function scopedNow(ent){if(!ent)return false;const d=WEAPONS[currentKey(ent)];return (ent.isPlayer||ent===possessed)&&aimDown&&ent.alive&&!!d&&!!d.scope;}
function adsNow(ent){if(!ent)return false;const d=WEAPONS[currentKey(ent)];return (ent.isPlayer||ent===possessed)&&aimDown&&d&&d.slot===1&&!d.scope;}
function playerShoot(now,shooter){
 const ent=shooter||player;const k=currentKey(ent);
 if(ent.slot===4){throwGrenade(ent,k==='he'||k==='flash'||k==='smoke'?k:'he');triggerDown=false;return;}
 const d=WEAPONS[k];if(!d)return;
 if(k==='knife'){
  if(now<ent.nextShot)return;
  ent.nextShot=now+.45;triggerDown=false;
  knifeAnim=0.0001;if(!playSfx('knifeSwing',.8))noiseHit(.12,1200,.15,'highpass');
  let best=null,bd=2.4;
  for(const e of entities){if(e.isPlayer||!e.alive||e.team===ent.team)continue;
   const dd=dist2d(ent.pos,e.pos);if(dd>bd)continue;
   const ang=Math.atan2(-(e.pos.x-ent.pos.x),-(e.pos.z-ent.pos.z));
   let diff=Math.abs(((ang-yaw+Math.PI*3)%(Math.PI*2))-Math.PI);
   if(diff<1.1){best=e;bd=dd;}}
  if(best){damageEntity(best,60,ent,k,'chest',true);playSfx('knifeHit',.9);showHitmarker(false);}
  return;
 }
 const st=ensureAmmo(ent,k);
 if(ent.reloading||now<ent.switchT)return;
 if(st.mag<=0){triggerDown=false;sfxReload();startReload(ent);return;}
 if(now<ent.nextShot)return;
 if(!d.auto&&!triggerDown)return;
 triggerDown=false; /* выстрел потребляет клик: полуавтомат не станет автоматическим */
 ent.nextShot=now+60/d.rpm;
 st.mag--;
 /* направление с разбросом */
 const speed=ent.speedNow;
 let spreadDeg=d.spread*(1+bloom*.7)+(speed>1?spreadDegMove(speed):0)+(ent.velYSpeed>1?2:0);
 if(keys['ControlLeft']||keys['KeyC'])spreadDeg*=.65;
 if(isAiming(ent))spreadDeg*= d.scope?.25:.55;
 const dir=new THREE.Vector3();camera.getWorldDirection(dir);
 const right=new THREE.Vector3().crossVectors(dir,camera.up).normalize();
 const up2=new THREE.Vector3().crossVectors(right,dir).normalize();
 const sr=spreadDeg*Math.PI/180;
 dir.addScaledVector(right,rand(-sr,sr)).addScaledVector(up2,rand(-sr,sr)).normalize();
 function spreadDegMove(s){return clamp((s-2)*.8,0,3);}
 raycaster.set(camera.position.clone(),dir);raycaster.far=d.range;
 const targets=[];
 for(const m of wallMeshes)targets.push(m);
 for(const e of entities)if(!e.isPlayer&&e.alive&&(e.team!==ent.team||SET.friendlyFire)){e.mesh.group.traverse(o=>{if(o.isMesh&&!o.userData.gun)targets.push(o);});}
 const hits=raycaster.intersectObjects(targets,false);
 viewKick=1;viewFlash.visible=true;viewFlash.rotation.z=rand(0,Math.PI*2);viewFlash.scale.setScalar(rand(.8,1.3));
 setTimeout(()=>{if(viewFlash)viewFlash.visible=false;},45);
 recoilPitch+=d.recoil*(isAiming(ent)?1.4:1);bloom=Math.min(1,bloom+.18);
 sfxShot(d.sound,1);hearShot(ent);
 const endPos=hits.length?hits[0].point:camera.position.clone().addScaledVector(dir,d.range);
 /* трассер от ствола */
 const mp=new THREE.Vector3();if(viewMuzzle)viewMuzzle.getWorldPosition(mp);else mp.copy(camera.position);
 spawnTracer(clampTracerStart(mp,endPos),endPos,0xffc96b); /* из ствола, но не изнутри стены */
 muzzleLight.position.copy(mp);muzzleLight.intensity=2.2;
 if(hits.length){
  const h=hits[0];const bot=h.object.userData.bot;
  if(bot&&(bot.team!==ent.team||SET.friendlyFire)&&bot.alive){
   const part=h.object.userData.part||'torso';
   let dmg=d.dmg;const fall=1-clamp(.35*(h.distance/d.range),0,.35);
   dmg*=fall;
   if(part==='head')dmg*=d.head||3;else if(part==='leg')dmg*=.8;else if(part==='arm')dmg*=.9;
   damageEntity(bot,dmg,ent,k,part);
   /* брызги крови на стене позади цели */
   raycaster.set(h.point.clone().addScaledVector(dir,0.3),dir);raycaster.far=4;
   const wh=raycaster.intersectObjects(wallMeshes,false);
   if(wh.length&&wh[0].face){const wn=wh[0].face.normal.clone().transformDirection(wh[0].object.matrixWorld);spawnDecal(wh[0].point,wn,part==='head'?1.6:1.05);}
   if(bot.alive)showHitmarker(part==='head');
  }else{
   spawnParticles(h.point,0xd8c9a3,5,1.6,.35,.8);
   if(bot&&bot.team===ent.team)showHitmarker(false);
  }
 }
 if(st.mag===0)setTimeout(()=>{if(ent.alive&&currentKey(ent)===k)startReload(ent);},250);
 updateHudAmmo();
}
function isAiming(e){const t=e||controlledEntity()||player;return t?(adsNow(t)||scopedNow(t)):false;}
function showHitmarker(head){const el=$('hitmarker');el.className='show'+(head?' head':'');setTimeout(()=>{el.className='';},110);sfxHit(head);}

/* ============ ГРАНАТЫ ============ */
function throwGrenade(ent,type,power=1,skipPin=false){
 if(ent.grenades[type]<=0)return;
 ent.grenades[type]--;ent.nextShot=G.time+.5;
 /* тип кончился — сразу на следующий имеющийся, а не висяк на нуле */
 if(ent.grenades[ent.grenadeType]<=0){
  const nxt=['he','flash','smoke'].find(t=>ent.grenades[t]>0);
  if(nxt)ent.grenadeType=nxt;
  else if((ent.isPlayer||ent===possessed)&&ent.slot===4){ent.slot=2;buildViewGun(currentKey(ent));}
 }
 const dir=new THREE.Vector3();
 if(ent.isPlayer){camera.getWorldDirection(dir);throwAnim=.0001;}
 else{dir.set(Math.sin(ent.yaw),.55,Math.cos(ent.yaw)).normalize();}
 const start=ent.pos.clone();start.y+=1.55;
 spawnProjectile(ent,type,start,ent.yaw,dir,power,skipPin);
 if(ent.isPlayer)updateWeaponSlots();
}
function spawnProjectile(owner,type,start,yaw,dir,power=1,skipPin=false){
 const mesh=makeGrenadeModel(type);mesh.scale.setScalar(.62);
 mesh.position.copy(start);scene.add(mesh);
 const vel=dir.clone();vel.normalize().multiplyScalar(owner.isPlayer?(8+13*power):16);
 if(owner.isPlayer)vel.y+=2.2;
 projectiles.push({mesh,vel,type,owner,fuse:type==='he'?3:type==='flash'?2.2:1.6,rest:false,active:true});
 if(!skipPin&&!playSfx('pin',.7))tone(500,.08,.1,'triangle');
}
function pointInCollider(p,rad){
 for(const c of colliders){if(p.x>c.x1-rad&&p.x<c.x2+rad&&p.z>c.z1-rad&&p.z<c.z2+rad&&p.y<c.h)return c;}
 return null;
}
function updateProjectiles(dt){
 for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i];if(!p.active)continue;
  p.fuse-=dt;
  if(!p.rest){
   p.vel.y-=12*dt;
   const prev=p.mesh.position.clone();
   p.mesh.position.addScaledVector(p.vel,dt);p.mesh.rotation.x+=dt*7;p.mesh.rotation.y+=dt*3;
   const hit=pointInCollider(p.mesh.position,.12);
   if(hit){
    const dx1=Math.abs(p.mesh.position.x-(hit.x1-.12)),dx2=Math.abs(p.mesh.position.x-(hit.x2+.12));
    const dz1=Math.abs(p.mesh.position.z-(hit.z1-.12)),dz2=Math.abs(p.mesh.position.z-(hit.z2+.12));
    const m=Math.min(dx1,dx2,dz1,dz2);
    if(m===dx1||m===dx2)p.vel.x*=-.5;else p.vel.z*=-.5;
    p.vel.multiplyScalar(.72);p.mesh.position.copy(prev).addScaledVector(p.vel,dt*.4);
   }
   if(p.mesh.position.y<=.12){p.mesh.position.y=.12;if(Math.abs(p.vel.y)>1.2)p.vel.y*=-.4;else{p.vel.y=0;p.vel.x*=.6;p.vel.z*=.6;p.rest=true;}}
  }
  if(p.fuse<=0){
   p.active=false;const pos=p.mesh.position.clone();scene.remove(p.mesh);
   projectiles.splice(i,1);
   if(p.type==='he')explodeHE(pos,p.owner);
   else if(p.type==='flash')explodeFlash(pos,p.owner);
   else spawnSmoke(pos,p.owner);
  }
 }
}
function losBlocked(a,b){
 raycaster.set(a.clone(),_dir.subVectors(b,a).normalize());raycaster.far=dist2d(a,b)+a.distanceTo(b)*0;
 raycaster.far=a.distanceTo(b)-.35;if(raycaster.far<=0)raycaster.far=.1;
 const hits=raycaster.intersectObjects(wallMeshes,false);
 return hits.length>0;
}
function smokeBlocks(a,b){
 for(const s of smokes){if(G.time>s.end)continue;
  const p1=new THREE.Vector3(a.x,a.y,a.z),p2=new THREE.Vector3(b.x,b.y,b.z);
  const ab=new THREE.Vector3().subVectors(p2,p1);const t=clamp(new THREE.Vector3().subVectors(s.pos,p1).dot(ab)/ab.lengthSq(),0,1);
  const closest=p1.clone().addScaledVector(ab,t);
  if(closest.distanceTo(s.pos)<s.radius)return true;}
 return false;
}
function canSee(aEnt,bEnt,eyeH=1.55){
 if(!bEnt.alive)return false;
 const a=aEnt.pos.clone();a.y+=eyeH;
 const b=bEnt.pos.clone();b.y+=1.25;
 const d=a.distanceTo(b);
 if(d>95)return false;
 if(smokeBlocks(a,b))return false;
 /* быстрый тест: стена между — по сегменту через raycaster */
 raycaster.set(a,_dir.subVectors(b,a).normalize());raycaster.far=d-.35;
 if(raycaster.far<=0)return true;
 const hits=raycaster.intersectObjects(wallMeshes,false);
 return hits.length===0;
}
function explodeHE(pos,owner){
 spawnParticles(pos,0xff8a33,26,5,.7,2.2,-2);
 spawnParticles(pos,0x555555,16,3,1.1,2.6,-1);
 sfxExplosion(false);boomLight.position.copy(pos);boomLight.intensity=3;
 if(player&&player.pos.distanceTo(pos)<16)playerShake=Math.max(playerShake,.5*(1-player.pos.distanceTo(pos)/16));
 for(const e of entities){if(!e.alive)continue;
  const dd=e.pos.distanceTo(pos);if(dd>8)continue;
  const eye=e.pos.clone();eye.y+=1.2;
  if(losBlocked(pos,eye)&&dd>2)continue;
  const dmg=clamp(95*(1-dd/8),8,95);
  damageEntity(e,dmg,owner,'he','torso');
  if(owner&&owner.isPlayer&&e.team!==owner.team)showHitmarker(false);
 }
}
function explodeFlash(pos,owner){
 spawnParticles(pos,0xffffff,18,4,.4,1.6,0);if(!playSfx('flash',.95))tone(3000,.25,.2,'square',800);
 for(const e of entities){if(!e.alive)continue;
  const dd=e.pos.distanceTo(pos);if(dd>17)continue;
  const eye=e.pos.clone();eye.y+=1.5;
  if(losBlocked(pos,eye))continue;
  let lookDot=1;
  if(e.isPlayer){const dir=new THREE.Vector3();camera.getWorldDirection(dir);
   const to=new THREE.Vector3().subVectors(pos,camera.position).normalize();lookDot=dir.dot(to);}
  else{const f={x:Math.sin(e.yaw),z:Math.cos(e.yaw)};const dx=pos.x-e.pos.x,dz=pos.z-e.pos.z;const l=Math.hypot(dx,dz)||1;lookDot=(f.x*dx+f.z*dz)/l;}
  if(lookDot>.1){const amt=clamp((1-dd/17)*(lookDot+.4)*3.4,.4,3.2);
   if(e.isPlayer){G.flashPlayer=Math.max(G.flashPlayer,amt);if(amt>0.25)playSfx('ring',clamp(amt/3,.2,.9));}else e.flashT=Math.max(e.flashT,amt);}
 }
}
/* Дым CS2: слои мягких спрайтов, рост облака от хлопка канистры, плотный центр */
const smokeTex=canvasTex(128,128,g=>{
 g.clearRect(0,0,128,128);
 const _base=g.createRadialGradient(64,64,4,64,64,64);
 _base.addColorStop(0,'rgba(222,224,228,.5)');_base.addColorStop(1,'rgba(222,224,228,0)');
 g.fillStyle=_base;g.fillRect(0,0,128,128);
 for(let i=0;i<34;i++){
  const x=rand(24,104),y=rand(24,104),r=rand(12,34);
  const gr=g.createRadialGradient(x,y,1,x,y,r);
  gr.addColorStop(0,'rgba(226,228,232,.34)');gr.addColorStop(1,'rgba(226,228,232,0)');
  g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill();
 }
});
const smokePool=[];
for(let i=0;i<140;i++){
 const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,opacity:0,depthWrite:false}));
 spr.visible=false;spr.renderOrder=5;scene.add(spr);
 smokePool.push({spr,life:0,dx:0,dz:0,dy:0,baseScale:1,baseOp:.2,delay:0,rotSp:0,seed:0});
}
function releaseSmoke(s){
 if(s.sprites)for(const sp of s.sprites){sp.spr.visible=false;sp.life=0;}
 if(s.can)scene.remove(s.can);
}
function spawnSmoke(pos,owner){
 const can=makeGrenadeModel('smoke');can.scale.setScalar(.62);can.position.copy(pos);can.position.y=.07;can.rotation.set(Math.PI/2.3,rand(0,3),0);scene.add(can);
 const sm={can,pos:pos.clone().setY(1.5),radius:3.6,startT:G.time,end:G.time+14,owner,sprites:[]};
 let assigned=0;
 for(const sp of smokePool){
  if(sp.life>0)continue;
  sp.life=1;
  const ang=rand(0,Math.PI*2),isCore=assigned<6,rr=isCore?rand(0,1.1):3.3*Math.pow(Math.random(),0.55);
  sp.dx=Math.cos(ang)*rr;sp.dz=Math.sin(ang)*rr;sp.dy=rand(.35,2.7);
  sp.baseScale=rand(1.9,3.6)*(1.15-rr/3.6*0.45);
  sp.baseOp=(isCore?rand(.45,.6):rand(.34,.52))*(1.15-rr/3.6*.55);
  sp.delay=rand(0,.4);sp.rotSp=rand(-.25,.25);sp.seed=rand(0,100);
  sp.spr.visible=true;sp.spr.material.rotation=rand(0,Math.PI*2);
  sp.spr.position.set(pos.x+sp.dx,sp.dy,pos.z+sp.dz);
  sp.spr.scale.set(sp.baseScale*0.25,sp.baseScale*0.25,1);
  sp.spr.material.opacity=0;
  sm.sprites.push(sp);
  if(++assigned>=30)break;
 }
 smokes.push(sm);
 if(!playSfx('smokepop',.8))tone(700,.1,.08,'triangle');
}
function updateSmokes(){
 for(let i=smokes.length-1;i>=0;i--){
  const s=smokes[i];const age=G.time-s.startT;const left=s.end-G.time;
  if(left<=0){releaseSmoke(s);smokes.splice(i,1);continue;}
  const fadeOut=clamp(left/2.5,0,1);
  const growGlobal=1-Math.pow(1-clamp(age/0.9,0,1),3);
  const expand=1+0.13*Math.min(age,6)/6;
  for(const sp of s.sprites){
   const lt=age-sp.delay;
   if(lt<=0){sp.spr.material.opacity=0;continue;}
   const gr=1-Math.pow(1-clamp(lt/0.75,0,1),3);
   const drift=0.12*Math.sin(G.time*0.5+sp.seed);
   const sc=sp.baseScale*gr*growGlobal*expand;
   sp.spr.scale.set(sc,sc,1);
   sp.spr.position.set(s.pos.x+sp.dx+drift*Math.cos(sp.seed),sp.dy+0.08*Math.sin(G.time*0.4+sp.seed*2)+Math.min(age*0.03,0.25),s.pos.z+sp.dz+drift*Math.sin(sp.seed));
   sp.spr.material.rotation+=sp.rotSp*0.016;
   sp.spr.material.opacity=sp.baseOp*gr*fadeOut*(0.75+0.25*Math.min(1,age/0.5));
  }
 }
}

/* ============ УРОН / СМЕРТЬ ============ */
let playerShake=0;
function addKillfeed(attacker,victim,wpKey){
 const feed=$('killfeed');
 const div=document.createElement('div');div.className='kf';
 const an=attacker?attacker.name:'МИР';
 const ac=attacker?(attacker.team==='CT'?'n-ct':'n-t'):'';
 const vc=victim.team==='CT'?'n-ct':'n-t';
 let wp=WEAPONS[wpKey]?WEAPONS[wpKey].name:(GRENADES[wpKey]?GRENADES[wpKey].name:wpKey);
 if(wpKey==='he')wp='HE 💥';if(wpKey==='bomb')wp='C4 💣';
 div.innerHTML=`<span class="${ac}">${an}</span> <span class="k">✕</span> <span class="wp">${wp}</span> <span class="v ${vc}">${victim.name}</span>`;
 feed.prepend(div);
 while(feed.children.length>6)feed.removeChild(feed.lastChild);
 setTimeout(()=>{if(div.parentNode)div.remove();},5200);
}
function damageEntity(target,dmg,attacker,wpKey='rifle',part='torso',isKnife=false){
 if(!target||!target.alive||dmg<=0)return;
 if(attacker&&attacker.team===target.team&&attacker!==target&&wpKey!=='he'&&wpKey!=='bomb'&&!SET.friendlyFire)return; /* френдли-огонь только если включён в меню */
 let hpDmg=dmg;
 if(target.armor>0){const absorbed=Math.min(target.armor,dmg*.5);target.armor-=absorbed;hpDmg=dmg-absorbed*0.0;hpDmg=dmg*.5+(dmg*.5-absorbed>0?(dmg*.5-absorbed):0);hpDmg=dmg-absorbed;}
 target.hp-=hpDmg;
 target.lastAttacker=attacker||null;target.lastDamageT=G.time;
 if(!target.isPlayer&&attacker&&attacker.team!==target.team)shareInfo(target,attacker.pos,'damaged');
 if(target.isPlayer||target===possessed){
  $('damageVignette').style.opacity=.85;
  if(attacker&&attacker!==target){
   const angTo=Math.atan2(-(attacker.pos.x-target.pos.x),-(attacker.pos.z-target.pos.z));
   let rel=angTo-(target===possessed?target.yaw-Math.PI:target.yaw); /* индикатор направления */
   const el=document.createElement('div');el.className='arrow';
   el.style.transform=`rotate(${(-rel*57.3-90)}deg) translateX(30px)`;
   const dd=$('dmgDir');dd.innerHTML='';dd.appendChild(el);setTimeout(()=>el.remove(),800);
  }
 }
 const chest=target.pos.clone();chest.y+=part==='head'?1.75:1.3;
 const bdir=attacker?new THREE.Vector3(target.pos.x-attacker.pos.x,0.25,target.pos.z-attacker.pos.z).normalize():new THREE.Vector3(rand(-1,1),.3,rand(-1,1)).normalize();
 target.lastDamageDir={x:bdir.x,z:bdir.z};
 spawnBlood(chest,bdir,{count:part==='head'?16:10,head:part==='head'});
 if(target.hp<=0)killEntity(target,attacker,wpKey,part);
}
function killEntity(target,attacker,wpKey,part){
 target.alive=false;target.hp=0;target.deaths++;
 if(target===possessed){possessed=null;resetTouchToggles();}
 if(!target.isPlayer){
  const dd=target.lastDamageDir||{x:0,z:1};
  const fwd={x:Math.sin(target.yaw),z:Math.cos(target.yaw)};
  const dot=dd.x*fwd.x+dd.z*fwd.z; /* >0 — выстрел сзади (падение вперёд), <0 — спереди (назад) */
  const pitch=(dot>=0?1:-1)*clamp(1.38+rand(0,.14)+(1-clamp(Math.abs(dot),0,1))*.1,1.38,1.57); /* всегда почти плашмя, иначе тело висит в воздухе */
  target.deathAnim={pitch,roll:rand(-.18,.18),legL:rand(-.14,.14),legR:rand(-.14,.14),armL:rand(.6,1.25),armR:rand(.6,1.25),headP:rand(-.7,.7),headR:rand(-.9,.9)};
  const cp=target.pos.clone();cp.y+=1.3;
  spawnBlood(cp,new THREE.Vector3(dd.x,.35,dd.z),{count:26,head:true});
  spawnDecal(new THREE.Vector3(target.pos.x,.03,target.pos.z),new THREE.Vector3(0,1,0),2.3);
 }
 if(attacker&&attacker!==target){attacker.kills++;attacker.money=clamp((attacker.money||0)+300,0,16000);
  if(attacker.isPlayer||attacker===possessed){showHitmarker(part==='head');tone(660,.12,.2,'triangle');if(attacker===possessed)player.kills++;}}
 addKillfeed(attacker,target,wpKey);
 if(attacker&&attacker.team!==target.team)shareInfo(target,attacker.pos,'kill');
 /* бомба выпала */
 if(target.hasBomb&&G.bomb.carrier===target&&!G.bomb.planted){
  target.hasBomb=false;G.bomb.dropped=true;G.bomb.dropPos.copy(target.pos);
  if(G.bomb.mesh){G.bomb.mesh.visible=true;G.bomb.mesh.position.set(target.pos.x,.25,target.pos.z);}
  G.bomb.carrier=null;
  if(!target.isPlayer)target.mesh.bombPack.visible=false;
  /* ближайший T-бот пойдёт за бомбой (носителем станет только подобрав её) */
  assignBombRetriever();
 }else if(target.hasBomb){target.hasBomb=false;if(!target.isPlayer)target.mesh.bombPack.visible=false;}
 if(target.bombPickup){target.bombPickup=null;assignBombRetriever();}
 if(target.isPlayer){
  $('scope').classList.remove('on');$('specTag').classList.remove('hidden');resetTouchToggles();
  viewGroup.visible=false;
 }
 if(!target.isPlayer){target.deathT=.0001;}
 updateAliveBars();updateScoreboard();
}
function showCenterSmall(txt){const h=$('hint');h.textContent=txt;h.classList.remove('hidden');setTimeout(()=>{if(!G.bomb.planted)h.classList.add('hidden');},2600);}

/* ============ БОМБА ============ */
/* Назначить ближайшего живого T-бота забрать выпавшую бомбу.
   hasBomb у него НЕ выставляется: носителем он станет только подобрав её (без дублей на земле и на спине). */
function assignBombRetriever(){
 if(!G.bomb.dropped||G.bomb.planted)return;
 const alive=entities.filter(e=>!e.isPlayer&&e.alive&&e.team==='T'&&!e.hasBomb&&!e.bombPickup);
 if(!alive.length)return;
 alive.sort((a,b)=>dist2d(a.pos,G.bomb.dropPos)-dist2d(b.pos,G.bomb.dropPos));
 alive[0].bombPickup={x:G.bomb.dropPos.x,z:G.bomb.dropPos.z};
}
function tryBombPickup(){
 const ce=controlledEntity();
 if(!ce||ce.team!=='T'||!G.bomb.dropped||ce.hasBomb)return;
 if(dist2d(ce.pos,G.bomb.dropPos)>=1.5)return;
 ce.hasBomb=true;G.bomb.dropped=false;G.bomb.carrier=ce;
 if(!ce.isPlayer)ce.mesh.bombPack.visible=true;
 for(const b of entities)if(!b.isPlayer&&b!==ce&&b.bombPickup){b.bombPickup=null;b.hasBomb=false;b.mesh.bombPack.visible=false;}
 if(G.bomb.mesh)G.bomb.mesh.visible=false;
}
function plantBomb(ent,site,pos){
 G.bomb.planted=true;G.bomb.site=site;G.bomb.timer=40;G.bomb.pos.copy(pos);G.bomb.pos.y=.25;
 G.bomb.carrier=null;ent.hasBomb=false;ent.money=clamp(ent.money+800,0,16000);
 if(!ent.isPlayer){ent.mesh.bombPack.visible=false;ent.slot=ent.primary?1:2;}
 if(G.bomb.mesh){G.bomb.mesh.visible=true;G.bomb.mesh.position.copy(G.bomb.pos);}
 const _ann=playAnnounce('planted');if(!playSfx('c4plant',.6)&&!_ann){tone(880,.15,.25,'square');setTimeout(()=>tone(880,.15,.25,'square'),220);setTimeout(()=>tone(1174,.25,.3,'square'),440);}
 /* T-боты занимают пост-планты, CT выдвигаются */
 const _cts=entities.filter(e=>e.alive&&e.team==='CT'&&!e.isPlayer);_cts.sort((a,b)=>dist2d(a.pos,pos)-dist2d(b.pos,pos));const _def=_cts[0];
 let _ppIdx=0,_cgIdx=0;
 for(const b of entities){if(b.isPlayer)continue;b.path=[];b.destQueue=[];b.finalPoint=null;b.bombPickup=null;
  if(b.team==='T'){const pts=POSTPLANT[site];const pt=pts[(_ppIdx++)%pts.length];queueRoute(b,[nearestNode(pt).name],pt);}
  else if(b===_def){queueRoute(b,[nearestNode(pos).name],pos);}
  else{const _gp=CT_GUARD[site][(_cgIdx++)%3];queueRoute(b,[nearestNode(_gp).name],_gp);}
 }
}
function defuseBomb(ent,timed=false){
 G.bomb.planted=false;G.bomb.timer=0;
 if(G.bomb.mesh)G.bomb.mesh.visible=false;
 playSfx('disarmFinish',.9);
 G._defuseAnnounceT=G.time+0.5;
 setTimeout(()=>playAnnounce('defused'),450);
 endRound('CT','Бомба обезврежена'+(ent.hasKit?' (дефьюз-кит)':''));
}
function explodeBomb(){
 const pos=G.bomb.pos.clone();
 spawnParticles(pos,0xff7a22,60,9,1.2,3.4,-1.5);
 spawnParticles(pos,0xffb84d,40,6,1.6,2.6,-2);
 spawnParticles(pos,0x3a3a3a,30,4,2.4,4,-.7);
 sfxExplosion(true);boomLight.position.copy(pos);boomLight.intensity=6;
 if(player.pos.distanceTo(pos)<22)playerShake=Math.max(playerShake,1-player.pos.distanceTo(pos)/22);
 for(const e of entities){if(!e.alive)continue;
  const dd=e.pos.distanceTo(pos);if(dd>21)continue;
  const eye=e.pos.clone();eye.y+=1.2;
  if(losBlocked(pos,eye)&&dd>3)continue;
  damageEntity(e,clamp(160*(1-dd/21),15,160),null,'bomb','torso');
 }
 G.bomb.planted=false;
 if(G.bomb.mesh)G.bomb.mesh.visible=false;
 G._explodeT=G.time;
 endRound('T','Бомба взорвалась');
}
function updateBombScreen(){
 const scr=G.bomb.mesh&&G.bomb.mesh.userData?G.bomb.mesh.userData.screen:null;
 if(!scr||!G.bomb.planted)return;
 const shown=Math.ceil(G.bomb.timer*10)/10;
 if(shown!==scr.lastShown){scr.lastShown=shown;scr.draw(shown);}
}
function buildBombProp(){
 const g=new THREE.Group();
 const olive=new THREE.MeshStandardMaterial({color:0x3f4a2c,metalness:.15,roughness:.75});
 const darkM=new THREE.MeshStandardMaterial({color:0x23262a,metalness:.5,roughness:.5});
 const steelM=new THREE.MeshStandardMaterial({color:0x8b939c,metalness:.85,roughness:.35});
 function bx(w,h,d,x,y,z,m,rx=0,ry=0,rz=0){const q=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);q.position.set(x,y,z);q.rotation.set(rx,ry,rz);q.castShadow=true;g.add(q);return q;}
 function cy(r,len,x,y,z,m,rx=Math.PI/2){const q=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,10),m);q.position.set(x,y,z);q.rotation.x=rx;q.castShadow=true;g.add(q);return q;}
 /* children[0]=корпус, children[1]=LED (мигает кодом таймера) */
 bx(.58,.3,.42,0,-.06,0,olive);
 bx(.6,.05,.44,0,-.19,0,darkM);                                   /* нижняя пластина */
 bx(.07,.32,.44,-.18,-.06,0,darkM);bx(.07,.32,.44,.18,-.06,0,darkM); /* ремни-стяжки */
 const led=new THREE.Mesh(new THREE.SphereGeometry(.035,10,8),new THREE.MeshBasicMaterial({color:0xff2010}));
 led.position.set(.21,.1,.1);g.add(led);
 /* верхняя панель с экраном и клавиатурой */
 bx(.52,.035,.36,0,.105,0,darkM);
 const scrCanvas=document.createElement('canvas');scrCanvas.width=128;scrCanvas.height=72;
 const sctx=scrCanvas.getContext('2d');const scrTex=new THREE.CanvasTexture(scrCanvas);
 function drawBombScreen(t){
  const c=sctx;c.fillStyle='#0d2417';c.fillRect(0,0,128,72);
  c.strokeStyle='#3aff8a';c.lineWidth=3;c.strokeRect(4,4,120,64);
  const mm=Math.floor(t/60),ss=t-mm*60;
  c.font='900 32px monospace';c.textAlign='center';c.fillStyle=t<10?'#ff5a3c':'#57ffa4';
  c.fillText(mm+':'+ss.toFixed(1).padStart(4,'0'),64,44);
  c.font='700 11px monospace';c.fillStyle='#2a9d63';c.fillText('C4 · TERROR',64,16);
  const lit=Math.max(1,Math.round(clamp(t/40,0,1)*4));
  for(let i=0;i<4;i++){c.fillStyle=i<lit?'#57ffa4':'rgba(87,255,164,.18)';c.fillRect(16+i*26,54,20,10);}
  scrTex.needsUpdate=true;
 }
 drawBombScreen(40);
 g.userData.screen={ctx:sctx,tex:scrTex,draw:drawBombScreen,lastShown:40};
 const scr=new THREE.Mesh(new THREE.PlaneGeometry(.26,.15),new THREE.MeshBasicMaterial({map:scrTex}));
 scr.rotation.x=-Math.PI/2;scr.position.set(-.1,.125,-.02);g.add(scr);
 for(let r=0;r<4;r++)for(let cc=0;cc<3;cc++){
  const red=(r===3&&cc===1);
  bx(.05,.016,.045,.13+cc*.062,.12,-.11+r*.07,red?new THREE.MeshStandardMaterial({color:0xb02020,roughness:.5}):darkM);
 }
 /* антенна и ручка */
 cy(.008,.34,.24,.3,-.14,steelM,0).rotation.z=-.25;
 const tip=new THREE.Mesh(new THREE.SphereGeometry(.016,8,8),darkM);tip.position.set(.28,.46,-.14);g.add(tip);
 const handle=new THREE.Mesh(new THREE.TorusGeometry(.13,.022,8,18,Math.PI),darkM);
 handle.position.set(-.05,.12,-.16);handle.castShadow=true;g.add(handle);
 /* провода к детонатору */
 const det=new THREE.Group();
 const db=new THREE.Mesh(new THREE.BoxGeometry(.2,.12,.12),new THREE.MeshStandardMaterial({color:0x2b2f36,metalness:.4,roughness:.55}));
 db.castShadow=true;det.add(db);
 const plunger=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.07,10),steelM);
 plunger.rotation.x=Math.PI/2;plunger.position.set(0,.03,.09);det.add(plunger);
 det.position.set(.5,-.14,.22);det.rotation.y=-.5;g.add(det);
 const wireCols=[0xb02020,0xd8b62a,0x222222];
 wireCols.forEach((col,i)=>{
  const pts=[new THREE.Vector3(-.08+i*.07,.1,.14),new THREE.Vector3(-.02+i*.1,.02,.3),new THREE.Vector3(.24+i*.06,-.08,.3),new THREE.Vector3(.42,-.1,.22)];
  const tube=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),20,.014,6),new THREE.MeshStandardMaterial({color:col,roughness:.55,metalness:.1}));
  g.add(tube);
 });
 g.visible=false;scene.add(g);return g;
}

/* ============ РАУНДЫ ============ */
function endRound(winner,reason){
 if(G.state==='roundEnd'||G.state==='matchEnd')return;
 G.winner=winner;G.winReason=reason;
 if(winner==='CT')G.scoreCT++;else G.scoreT++;
 for(const e of entities){e.survived=e.alive;
  e.money=clamp((e.money||0)+(e.team===winner?3000:1400),0,16000);}
 G.state='roundEnd';G.endT=4.5;
 const banner=$('roundBanner');
 $('roundBannerTitle').textContent=(winner==='CT'?'ПОБЕДА СПЕЦНАЗА':'ПОБЕДА ТЕРРОРИСТОВ');
 $('roundBannerTitle').className=winner==='CT'?'ct':'t';
 $('roundBannerSub').textContent=reason+'  ·  CT '+G.scoreCT+' : '+G.scoreT+' T';
 banner.classList.remove('hidden');
 /* голос победителя: после дефьюза/взрыва — с задержкой, чтобы реплики не перебивали друг друга */
 const _winKind=winner==='CT'?'ctwin':'twin';
 let _winDelay=0;
 if(winner==='CT'&&G._defuseAnnounceT&&G.time-G._defuseAnnounceT<2)_winDelay=1900;
 else if(G._explodeT&&G.time-G._explodeT<1.5)_winDelay=1000;
 setTimeout(()=>{if(!playAnnounce(_winKind)){if(player.team===winner)sfxWin();else sfxLose();}},_winDelay);
 aimDown=false;$('scope').classList.remove('on');
 updateScoreboard();
 if(G.scoreCT>=SET.firstTo||G.scoreT>=SET.firstTo)G.matchWinner=winner;
}
function finishMatch(){
 G.state='matchEnd';G.intentionalUnlock=true;document.exitPointerLock&&document.exitPointerLock();
 $('roundBanner').classList.add('hidden');$('hud').classList.add('hidden');
 const win=G.matchWinner===player.team;
 $('matchTitle').textContent=win?'🏆 ПОБЕДА В МАТЧЕ':'ПОРАЖЕНИЕ';
 $('matchTitle').style.color=win?'#7dffb0':'#ff8a7d';
 $('matchStats').innerHTML=`Mirage · ${player.team==='CT'?'Спецназ':'Террористы'}<br>Счёт <b>CT ${G.scoreCT} : ${G.scoreT} T</b><br>Твоя статистика: ${player.kills} убийств · ${player.deaths} смертей`;
 $('matchEnd').classList.remove('hidden');
}

/* ============ ИИ БОТОВ ============ */
const rayTmp=new THREE.Raycaster();
function botEye(e){const v=e.pos.clone();v.y+=1.5;return v;}
function botChest(e){const v=e.pos.clone();v.y+=1.25;return v;}
function visibleEnemies(bot){
 const out=[];
 for(const e of entities){if(e.team===bot.team||!e.alive)continue;
  const d=dist2d(bot.pos,e.pos);if(d>85)continue;
  /* поле зрения, если не встревожен */
  const fwd={x:Math.sin(bot.yaw),z:Math.cos(bot.yaw)};
  const dx=e.pos.x-bot.pos.x,dz=e.pos.z-bot.pos.z;const l=Math.hypot(dx,dz)||1;
  const dot=(fwd.x*dx+fwd.z*dz)/l;
  const alerted=(bot.target&&bot.target===e&&G.time-bot.targetSeenAt<2)||(bot.lastAttacker===e&&G.time-(bot.lastDamageT||0)<3)||(bot.lastHeard&&bot.lastHeard.from===e&&G.time-bot.lastHeard.t<2.5);
  if(dot<0.15&&d>7&&!alerted&&!e.isPlayer)continue;
  if(dot<-0.5&&d>5&&!alerted)continue;
  if(canSee(bot,e))out.push({e,d});}
 out.sort((a,b)=>a.d-b.d);return out;
}
function botBrain(bot,dt){
 bot.brainT-=dt;
 if(bot.peekT>0)bot.peekT-=dt;
 if(bot.forceCrouchT>0)bot.forceCrouchT-=dt;
 const planted=G.bomb.planted;
 if(planted){
  if(bot.team==='CT'&&bot.alive){
   /* ближайший CT — дефьюзер */
   const cts=entities.filter(e=>e.alive&&e.team==='CT'&&!e.isPlayer);
   cts.sort((a,b)=>dist2d(a.pos,G.bomb.pos)-dist2d(b.pos,G.bomb.pos));
   const isDef=cts[0]===bot&&!(player.alive&&player.defuseP>0);
   bot.isDefuser=isDef;
   if(isDef&&!bot.path.length&&!bot.destQueue.length&&dist2d(bot.pos,G.bomb.pos)>1.6)
    setDestination(bot,G.bomb.pos.x,G.bomb.pos.z);
   else if(!isDef&&!bot.path.length&&!bot.destQueue.length&&!bot.finalPoint){
    const _gp=CT_GUARD[G.bomb.site][bot.spawnIdx%3];queueRoute(bot,[nearestNode(_gp).name],_gp);
   }
  }
  return;
 }
 if(bot.brainT>0)return;
 bot.brainT=rand(.7,1.3);
 /* если бомба на земле и никто не назначен — ближайший T-бот берёт самовыдвижением */
 if(G.bomb.dropped&&bot.team==='T'&&!bot.hasBomb&&!bot.bombPickup&&!entities.some(e=>!e.isPlayer&&e.alive&&e.bombPickup))assignBombRetriever();
 /* подбор бомбы: носителем становится только дойдя до неё */
 if(bot.bombPickup){
  if(dist2d(bot.pos,bot.bombPickup)<1.6){bot.bombPickup=null;bot.hasBomb=true;bot.mesh.bombPack.visible=true;G.bomb.dropped=false;G.bomb.carrier=bot;if(G.bomb.mesh)G.bomb.mesh.visible=false;}
  else if(!bot.path.length)setDestination(bot,bot.bombPickup.x,bot.bombPickup.z);
  return;
 }
 if(bot.hasBomb&&bot.team==='T'&&!bot.isPlayer){
  /* носитель идёт по маршруту к сайту (маршрут уже задан) */
  if(!bot.path.length&&!bot.destQueue.length&&!bot.finalPoint){
   const site=bot.plan?bot.plan.site:'A';
   queueRoute(bot,ROUTES[site==='A'?'A':'B'].slice(),PLANT_SPOTS[site][0]);
  }
  return;
 }
 /* фейк-люркер: дошёл до точки шума — поворачивает на основной сайт */
 if(bot.plan&&bot.plan.lurker&&bot.team==='T'){
  if(!bot.path.length&&!bot.destQueue.length&&!bot.finalPoint&&G.roundTime>16){
   bot.plan.lurker=false;
   queueRoute(bot,(ROUTES[bot.plan.realRoute]||ROUTES.A).slice(),choice(PLANT_SPOTS[bot.plan.site]));
  }
  return;
 }
 if(bot.team==='T'&&player.team==='T'&&player.alive&&!planted){
  const pSite=siteAt(player.pos);
  const playerDeep=player.pos.z<-12||pSite;
  if(!playerDeep&&G.roundTime<55){
   /* эскорт игрока */
   const idx=entities.indexOf(bot);
   const off=[[-2.5,2],[2.5,2],[-4,4],[4,4],[-2,5]][idx%5];
   const tx=player.pos.x+off[0],tz=player.pos.z+off[1];
   const cur=bot.finalDest;
   if(!cur||Math.hypot(tx-cur.x,tz-cur.z)>4||!bot.path.length){
    if(bot.path.length||bot.destQueue.length){bot.destQueue=[];bot.finalPoint=null;}
    setDestination(bot,tx,tz);
   }
   return;
  }else{ /* игрок у сайта или время эскорта вышло */
   /* игрок у сайта — бот атакует тот же сайт */
   const site=pSite||(player.pos.x>0?'A':'B');
   if(!bot.path.length&&!bot.destQueue.length)
    queueRoute(bot,site==='A'?ROUTES.A.slice():ROUTES.B.slice(),choice(PLANT_SPOTS[site]));
   return;
  }
 }
 if(bot.team==='T'&&player.team==='T'&&!player.alive){
  /* игрок мёртв — бот идёт за бомбой или атакует ближайший сайт */
  if(player.hasBomb===false&&G.bomb.carrier===player&&G.bomb.dropped){}
  if(!bot.path.length&&!bot.destQueue.length){
   const site=player.pos.x>10?'A':(player.pos.x<-10?'B':choice(['A','B']));
   queueRoute(bot,site==='A'?ROUTES.A.slice():ROUTES.B.slice(),choice(PLANT_SPOTS[site]));
  }
  return;
 }
 /* получил урон — разворачиваемся к стрелку и идём на него (особенно важно при выстреле в спину) */
 if(bot.lastAttacker&&bot.lastAttacker.alive&&bot.lastAttacker.team!==bot.team&&G.time-(bot.lastDamageT||0)<3){
  const atk=bot.lastAttacker;
  if(canSee(bot,atk))bot.yaw=angleLerp(bot.yaw,Math.atan2(atk.pos.x-bot.pos.x,atk.pos.z-bot.pos.z),dt*8);
  if(!bot.path.length&&!bot.destQueue.length&&!bot.finalPoint)setDestination(bot,atk.pos.x,atk.pos.z);
  return;
 }
 /* CT: ротация по командной информации (якорь чужого сайта остаётся) */
 if(bot.team==='CT'){
  const info=G.info.CT;
  if(info&&G.time-info.t<7&&G.time-info.t>bot.diff.infoDelay){
   const mySite=bot.post?postSiteOf(bot.post.c):null;
   const stayAnchor=mySite&&(mySite==='A'||mySite==='B')&&info.site&&mySite!==info.site&&bot.role==='anchor';
   if(!stayAnchor){
    let destName='midTop';
    if(info.site==='A')destName=(bot.post&&bot.post.c==='jungle')?'jungle':(bot.role==='anchor'?'aSiteMain':'palaceTop');
    else if(info.site==='B')destName=(bot.role==='anchor'?'bSite':'bShortTop');
    const n=NIDX[destName];
    if(Math.hypot(n.x-bot.pos.x,n.z-bot.pos.z)>5){
     const cur=bot.finalDest;
     if(!cur||Math.hypot(cur.x-n.x,cur.z-n.z)>3){bot.destQueue=[];bot.finalPoint=null;setDestination(bot,n.x,n.z);}
    }
    return;
   }
  }
 }
 /* обычный план: преследовать очередь, если пусто — перевыдать */
 if(!bot.path.length&&!bot.destQueue.length&&!bot.finalPoint){
  if(bot.plan&&bot.plan.kind==='hold'&&bot.post){
   /* пост: попеременно выглядывать в сторону обзора и возвращаться в укрытие */
   const n=NIDX[bot.post.c];
   let alt={x:n.x,z:n.z};
   if(bot.peekFlip){bot.peekFlip=false;}
   else{const lx=Math.sin(bot.lookYaw||0),lz=Math.cos(bot.lookYaw||0);
    const cand={x:n.x+lx*2.2,z:n.z+lz*2.2};const cc=worldCell(cand.x,cand.z);
    if(isOpenCell(cc[0],cc[1])){alt=cand;bot.peekFlip=true;}}
   queueRoute(bot,[bot.post.c],alt);
  }
 }
}
/* конец трасера бота не должен уходить сквозь стену за целью */
function clampToWall(from,to){
 _dir.subVectors(to,from);const dist=_dir.length();if(dist<0.1)return to;
 raycaster.set(from.clone(),_dir.normalize());raycaster.far=dist;
 const hits=raycaster.intersectObjects(wallMeshes,false);
 return hits.length?hits[0].point:to;
}
/* начало трасера у ствола, но не внутри стены: если сегмент ствол->цель пересекает стену, начинаем у её грани */
function clampTracerStart(from,to){
 _dir.subVectors(to,from);const dist=_dir.length();if(dist<0.15)return from;
 raycaster.set(from.clone(),_dir.normalize());raycaster.far=dist;
 const hits=raycaster.intersectObjects(wallMeshes,false);
 if(hits.length&&hits[0].distance<dist-0.05)return hits[0].point.clone().addScaledVector(_dir,0.04);
 return from;
}
function botCombat(bot,dt){
 const vis=visibleEnemies(bot);
 let target=null;
 if(vis.length)target=vis[0].e;
 if(target){
  if(bot.target!==target){bot.reactionT=bot.reaction*rand(.7,1.25)*(target.isPlayer?1.15:1);bot.burstLeft=0;bot.burstPause=0;bot.aimSettle=0;shareInfo(bot,target.pos,'see');}
  bot.target=target;bot.targetSeenAt=G.time;bot.lastKnown={x:target.pos.x,z:target.pos.z,t:G.time};
  if(target.isPlayer)target.minimapPing=Math.max(target.minimapPing||0,0);
  bot.pingT=2;
 }else if(bot.target&&G.time-bot.targetSeenAt>1.2){bot.target=null;bot.burstLeft=0;bot.aimSettle=0;}
 const tgt=bot.target;
 if(tgt&&(bot.flashT||0)>0)return;
 if(!tgt||!tgt.alive)return;
 const d=dist2d(bot.pos,tgt.pos);
 /* прицел «успокаивается», пока цель непрерывно видна: первые выстрелы грубее, дальше точнее */
 bot.aimSettle=Math.min(1,(bot.aimSettle||0)+dt*(0.5+bot.diff.settle));
 /* повернуться к врагу */
 const wantYaw=Math.atan2(tgt.pos.x-bot.pos.x,tgt.pos.z-bot.pos.z);
 bot.yaw=angleLerp(bot.yaw,wantYaw,dt*7);
 /* бросок гранаты по дальной цели */
 bot.throwCd-=dt;
 if(bot.throwCd<=0&&d>11){
  const types=['he','flash','smoke'].filter(k=>bot.grenades[k]>0);
  if(types.length&&Math.random()<.5){const tp=choice(types);bot.grenadeType=tp;
   const throwYaw=Math.atan2(tgt.pos.x-bot.pos.x,tgt.pos.z-bot.pos.z);bot.yaw=throwYaw;
   throwGrenade(bot,tp);
   /* кинуть прицельнее: правим вектор */
   const p=projectiles[projectiles.length-1];
   if(p){const dir=new THREE.Vector3(tgt.pos.x-bot.pos.x,.4,tgt.pos.z-bot.pos.z).normalize();p.vel.copy(dir).multiplyScalar(15);p.vel.y+=3.5;}
  }
  bot.throwCd=rand(9,18);
 }
 if(bot.reloading||bot.plantP>0||bot.defuseP>0)return;
 bot.reactionT-=dt;
 if(bot.reactionT>0)return;
 const key=currentKey(bot);const def=WEAPONS[key];if(!def||def.slot===3)return;
 const st=ensureAmmo(bot,key);
 if(st.mag<=0){startReload(bot);return;}
 bot.burstPause-=dt;
 if(bot.burstPause>0)return;
 if(bot.burstLeft<=0){bot.burstLeft=key==='awp'?1:randi(bot.diff.burstMin,bot.diff.burstMax);bot.burstPause=0;if(Math.random()<bot.diff.crouch)bot.forceCrouchT=rand(.7,1.4);}
 if(G.time<bot.nextShot)return;
 bot.nextShot=G.time+60/def.rpm*(key==='awp'?1:rand(.9,1.25));
 bot.burstLeft--;st.mag--;
 if(bot.burstLeft<=0)bot.burstPause=key==='awp'?rand(1.2,2):rand(.35,.95)*bot.diff.pauseMul*(1.25-bot.skill);
 /* выстрел */
 const from=botEye(bot);from.add(new THREE.Vector3(Math.sin(bot.yaw)*.7,-.1,Math.cos(bot.yaw)*.7));
 const targetAim=botChest(tgt);
 const vol=clamp(1-d/45,.08,1);
 sfxShot(def.sound,vol*.8);hearShot(bot);
 /* шанс попадания */
 let hitChance=.14+.34*bot.skill;
 hitChance+=clamp((18-d)*.008,-.14,.16);
 if(tgt.speedNow>3.4)hitChance-=.07;
 if(tgt.isPlayer&&(keys['ControlLeft']||keys['KeyC']))hitChance-=.05;
 if((tgt.flashT||0)>0)hitChance-=.25;
 if(bot.speedNow>1)hitChance-=.05;
 hitChance*=0.45+0.65*(bot.aimSettle||0);
 hitChance=clamp(hitChance,.03,.78);
 const hit=Math.random()<hitChance;
 let endPoint;
 if(hit){
  endPoint=targetAim.clone();
  spawnTracer(clampTracerStart(from,endPoint),endPoint,bot.team==='CT'?0x9fd0ff:0xffc96b);
  let dmg=def.dmg*rand(.85,1.15)*(tgt.isPlayer?.82:1);
  const head=Math.random()<.12;
  if(head)dmg*=def.head||3;
  damageEntity(tgt,dmg,bot,key,head?'head':'torso');
  if(tgt.isPlayer&&tgt.alive)showHitmarker(false);
 }else{
  endPoint=targetAim.clone();endPoint.x+=rand(-1.6,1.6);endPoint.y+=rand(-.7,1.1);endPoint.z+=rand(-1.6,1.6);endPoint.y=Math.max(.2,endPoint.y);endPoint=clampToWall(from,endPoint);
  spawnTracer(clampTracerStart(from,endPoint),endPoint,bot.team==='CT'?0x9fd0ff:0xffc96b);
  spawnParticles(endPoint,0xd8c9a3,2,1,.3,.7);
 }
 if(st.mag<=0)startReload(bot);
 bot.mesh.gunGroup.position.z=.34-.12;
}
function botMove(bot,dt){
 if(!bot.alive)return;
 let mx=0,mz=0,speed=3.95*bot.speedMul;
 const planted=G.bomb.planted;
 /* плант / дефьюз неподвижно */
 let busy=false;
 if(bot.team==='T'&&bot.hasBomb&&!planted){
  const site=siteAt(bot.pos);
  if(site&&bot.plan&&bot.plan.site===site||site&&!bot.plan){
   /* ставим бомбу, если дошли до точки планта */
   const spot=PLANT_SPOTS[site].find(s=>Math.hypot(s.x-bot.pos.x,s.z-bot.pos.z)<2.2);
   if(spot||site&&dist2d(bot.pos,PLANT_SPOTS[site][0])<3){
    if(bot.plantP===0)playSfx('c4plant',clamp(1-dist2d(bot.pos,player.pos)/30,.08,.6));
     busy=true;bot.plantP+=dt/3;
    if(bot.plantP>=1){bot.plantP=0;plantBomb(bot,site,bot.pos.clone());}
   }
  }
 }
 if(planted&&bot.team==='CT'&&bot.isDefuser&&dist2d(bot.pos,G.bomb.pos)<2.1){
  if(bot.defuseP===0)playSfx('disarmStart',clamp(1-dist2d(bot.pos,player.pos)/30,.08,.7));
   busy=true;bot.defuseP+=dt/(bot.hasKit?5:10);
  bot.yaw=Math.atan2(G.bomb.pos.x-bot.pos.x,G.bomb.pos.z-bot.pos.z);
  if(bot.defuseP>=1){plantedDefuse(bot);}
 }
 if(!busy){
  if(bot.plantP>0)bot.plantP=Math.max(0,bot.plantP-dt*2);
  if(bot.defuseP>0)bot.defuseP=Math.max(0,bot.defuseP-dt*2);
 }
 if(bot.flashT>0){bot.flashT-=dt;speed*=.35;}
 /* выход на сайт: дым в точку CT или флеш в сайт — по сложности, один раз за раунд */
 if(bot.team==='T'&&!planted&&!bot.hasBomb&&bot.plan&&bot.plan.kind==='attack'&&!bot.usedUtil&&!bot.plan.lurker){
  const entryNodes=bot.plan.site==='A'?['aMainTop','palaceTop','aRamp']:['bMainTop','bShortTop'];
  if(entryNodes.includes(nearestNode(bot.pos).name)){
   bot.usedUtil=true;
   if(Math.random()<bot.diff.util){
    const tp=bot.grenades.smoke>0?'smoke':(bot.grenades.flash>0?'flash':null);
    if(tp){
     const tgt=tp==='smoke'?EXEC_SMOKE[bot.plan.site]:EXEC_FLASH[bot.plan.site];
     bot.yaw=Math.atan2(tgt.x-bot.pos.x,tgt.z-bot.pos.z);
     throwGrenade(bot,tp);
     const p=projectiles[projectiles.length-1];
     if(p){const dd=Math.max(7,Math.hypot(tgt.x-bot.pos.x,tgt.z-bot.pos.z));const dir=new THREE.Vector3(tgt.x-bot.pos.x,0,tgt.z-bot.pos.z).normalize();p.vel.copy(dir).multiplyScalar(clamp(dd*1.12,10,19));p.vel.y+=clamp(dd*.32,2.5,6);}
    }
   }
  }
 }
 /* боевое движение */
 const combatTarget=bot.target&&bot.alive&&G.time-bot.targetSeenAt<1?bot.target:null;
 if(!busy&&combatTarget){
  const d=dist2d(bot.pos,combatTarget.pos);
  const toX=(combatTarget.pos.x-bot.pos.x)/(d||1),toZ=(combatTarget.pos.z-bot.pos.z)/(d||1);
  bot.strafeT-=dt;
  if(bot.strafeT<=0){bot.strafeT=rand(.7,1.6);bot.strafeDir=Math.random()<.5?-1:1;}
  let vx=0,vz=0;
  if(d>16&&(bot.plan&&bot.plan.kind==='attack'||planted&&bot.team==='CT')){vx=toX*.8;vz=toZ*.8;}
  if(d<5){vx=-toX*.6;vz=-toZ*.6;}
  if(bot.reloading){vx=-toX*.9;vz=-toZ*.9;} /* перезарядка — шаг назад от линии огня */
  else{vx+=-toZ*bot.strafeDir*.7;vz+=toX*bot.strafeDir*.7;}
  speed=2.4*bot.speedMul;
  mx=vx;mz=vz;
 }else if(!busy){
  /* навигация по путям */
  if(!bot.path.length&&bot.destQueue.length)advanceQueue(bot);
  if(bot.path.length){
   const wp=bot.path[0];
   const dx=wp.x-bot.pos.x,dz=wp.z-bot.pos.z;const dd=Math.hypot(dx,dz);
   if(dd<.75){bot.path.shift();if(!bot.path.length&&bot.destQueue.length)advanceQueue(bot);}
   else{mx=dx/dd;mz=dz/dd;
    if(G.roundTime<20&&bot.team==='T')speed=4.8*bot.speedMul;
    else if(planted)speed=4.6*bot.speedMul;
    /* носитель не убегает от эскорта у входа на сайт */
    if(bot.hasBomb&&bot.team==='T'&&bot.pos.z<-12){
     let behind=false;
     for(const o of entities){if(o!==bot&&!o.isPlayer&&o.alive&&o.team==='T'&&dist2d(o.pos,bot.pos)>10)behind=true;}
     if(behind)speed*=0.6;
    }
   }
  }else if(bot.lastAttacker&&bot.lastAttacker.alive&&bot.lastAttacker.team!==bot.team&&G.time-(bot.lastDamageT||0)<2&&canSee(bot,bot.lastAttacker)){
   bot.yaw=angleLerp(bot.yaw,Math.atan2(bot.lastAttacker.pos.x-bot.pos.x,bot.lastAttacker.pos.z-bot.pos.z),dt*8);
  }else if(bot.lastHeard&&G.time-bot.lastHeard.t<2){
   bot.yaw=angleLerp(bot.yaw,Math.atan2(bot.lastHeard.x-bot.pos.x,bot.lastHeard.z-bot.pos.z),dt*5);
  }else if(bot.post&&bot.team==='CT'&&!planted){
   bot.yaw=angleLerp(bot.yaw,bot.lookYaw,dt*3);
  }
 }
 /* расталкивание: не собираемся кучей в одной точке */
 {
  let _sx=0,_sz=0;
  for(const o of entities){
   if(o===bot||o.isPlayer||!o.alive)continue;
   let _dx=bot.pos.x-o.pos.x,_dz=bot.pos.z-o.pos.z;let _dd=Math.hypot(_dx,_dz);
   if(_dd<0.05){const _ang=(bot.spawnIdx*2.39+o.spawnIdx*1.71)%(Math.PI*2);_dx=Math.sin(_ang);_dz=Math.cos(_ang);_dd=0.05;}
   if(_dd<1.3){const _w=(1-_dd/1.3)*1.6;_sx+=_dx/_dd*_w;_sz+=_dz/_dd*_w;}
  }
  if(_sx||_sz){if(Math.hypot(mx,mz)>0.01){mx+=_sx;mz+=_sz;}else{mx=_sx;mz=_sz;}}
 }
 const ml=Math.hypot(mx,mz);
 bot.speedNow=ml>0?speed:0;
 if(ml>0){
  mx/=ml;mz/=ml;
  const beforeX=bot.pos.x,beforeZ=bot.pos.z;
  moveEntity(bot,mx*speed*dt,mz*speed*dt,.38);
  const moved=Math.hypot(bot.pos.x-beforeX,bot.pos.z-beforeZ);
  if(!combatTarget)bot.yaw=angleLerp(bot.yaw,Math.atan2(mx,mz),dt*6);
  bot.walkPhase+=dt*speed*2.6;
  /* застревание */
  bot.stuckT+=dt;
  if(bot.stuckT>1){
   if(moved<speed*dt*.25&&bot.path.length){
    bot.stuckT=0;
    const px=-mz*(Math.random()<.5?-1:1),pz=mx*(Math.random()<.5?-1:1);
    moveEntity(bot,px*1.6,pz*1.6,.38); /* широкий шаг в сторону — выход из-за ящика */
    if(bot.finalDest)setDestination(bot,bot.finalDest.x,bot.finalDest.z);
   }else bot.stuckT=0;
  }
 }else bot.stuckT=0;
}
function plantedDefuse(bot){bot.defuseP=0;defuseBomb(bot,true);}
const _sv1=new THREE.Vector3(),_sv2=new THREE.Vector3(),_sv3=new THREE.Vector3();
const _tR=new THREE.Vector3(),_tL=new THREE.Vector3(),_eR=new THREE.Vector3(),_eL=new THREE.Vector3();
const _upY=new THREE.Vector3(0,1,0);
function _setSeg(mesh,from,to,r){
 _sv1.subVectors(to,from);const len=Math.max(_sv1.length(),0.001);
 mesh.position.copy(from).addScaledVector(_sv1,0.5);
 mesh.scale.set(r,len,r);
 mesh.quaternion.setFromUnitVectors(_upY,_sv1.normalize());
}
function _poseArms(m,dt,tR,tL,eR,eL,aiming){
 const k=Math.min(1,dt*11);
 m._hR.lerp(tR,k);m._hL.lerp(tL,k);
 _sv2.copy(m.shR).add(m._hR).multiplyScalar(0.5).add(eR);
 _setSeg(m.upR,m.shR,_sv2,0.085);m.elbR.position.copy(_sv2);
 _setSeg(m.foR,_sv2,m._hR,0.068);
 _sv3.copy(m.shL).add(m._hL).multiplyScalar(0.5).add(eL);
 _setSeg(m.upL,m.shL,_sv3,0.085);m.elbL.position.copy(_sv3);
 _setSeg(m.foL,_sv3,m._hL,0.068);
 m.handR.position.copy(m._hR);m.handL.position.copy(m._hL);
 m.handR.rotation.set(aiming?0.9:0.15,0,aiming?0:0.25);
 m.handL.rotation.set(aiming?0.7:0.15,0,aiming?0:-0.25);
}
function updateBotVisual(bot,dt){
 const m=bot.mesh;if(!m)return;
 if(!bot.alive){
  if(bot.deathT>0&&bot.deathT<1){
   bot.deathT=Math.min(1,bot.deathT+dt*1.6);
   const a=bot.deathAnim||{pitch:-1.5,roll:.2,legL:.1,legR:-.1,armL:.9,armR:.9,headP:.3,headR:.4};
   const t=bot.deathT;
   const ease=1-Math.pow(1-t,3);
   const settle=ease+Math.sin(Math.min(1,t*1.15)*Math.PI)*.06*(1-t);
   m.group.rotation.y=bot.yaw;
   m.group.rotation.x=a.pitch*settle;
   m.group.rotation.z=a.roll*ease;
   m.group.position.y=.24*ease;
   m.group.scale.y=1-.16*Math.sin(Math.min(1,t*2.2)*Math.PI)*(1-t*.6);
   m.legL.rotation.x=a.legL*ease;m.legR.rotation.x=a.legR*ease;
   if(m.kneeL)m.kneeL.rotation.x=-a.legL*ease*.5;
   if(m.kneeR)m.kneeR.rotation.x=-a.legR*ease*.5;
   if(m.head)m.head.rotation.set(a.headP*ease,0,a.headR*ease);
   /* оружие не висит на груди: падает из руки на землю рядом с телом */
   const _gs=Math.min(1,t*1.8);
   m.gunGroup.rotation.x=-a.pitch*settle;
   m.gunGroup.position.set(0.14+(0.45-0.14)*_gs,0.42+(-0.43-0.42)*_gs,0.30+(Math.sign(a.pitch)*0.17-0.30)*_gs);
   _tR.set(.58,-.43,Math.sign(a.pitch)*0.17);_tL.set(-.58,-.43,Math.sign(a.pitch)*0.17); /* обе руки в плоскости тела у земли */
   _eR.set(.1,-.05,0);_eL.set(-.1,-.05,0);
   _poseArms(m,dt*1.4,_tR,_tL,_eR,_eL,false);
  }
  return;
 }
 const moving=bot.speedNow>.3;
 const sw=moving?Math.sin(bot.walkPhase)*.65:0;
 /* присед без сплющивания: колени гнутся, бёдра опускаются, корпус наклоняется */
 const crouch=(bot.reloading||bot.plantP>0||bot.defuseP>0||bot.forceCrouchT>0);
 bot._crouchAmt=((bot._crouchAmt||0)+(((crouch?1:0)-(bot._crouchAmt||0))*Math.min(1,dt*10)));
 const _amt=bot._crouchAmt||0;
 m.legL.rotation.x=sw-0.8*_amt;m.legR.rotation.x=-sw-0.8*_amt;
 if(m.kneeL)m.kneeL.rotation.x=0.7*_amt;
 if(m.kneeR)m.kneeR.rotation.x=0.7*_amt;
 if(m.hipL){m.hipL.position.y=.98-.14*_amt;m.hipR.position.y=.98-.14*_amt;}
 if(m.upper){m.upper.position.y=.98-.14*_amt;m.upper.rotation.x=.35*_amt;}
 m.group.rotation.y=bot.yaw;
 /* оружие всегда в руках — опущенные руки оставляли ствол висеть в воздухе */
 const aiming=true;
 const key=currentKey(bot);
 if(bot.plantP>0||bot.defuseP>0){_tR.set(.18,.02,.55);_tL.set(-.18,.02,.58);}
 else if(key==='knife'){_tR.set(.14,.32,.44);_tL.set(-.44,-.06,.05);}
 else if(WEAPONS[key]&&WEAPONS[key].slot===2){_tR.set(.14,.29,.35);_tL.set(.08,.35,.42);}
 else if(key==='awp'||key==='scout'){_tR.set(.14,.31,.32);_tL.set(.07,.37,.78);}
 else if(key==='mp9'||key==='mac10'){_tR.set(.14,.30,.34);_tL.set(.08,.38,.66);}
 else{_tR.set(.14,.31,.32);_tL.set(.08,.40,.82);}
 _eR.set(.17,-.10,-.03);_eL.set(-.20,-.16,0);
 _poseArms(m,dt,_tR,_tL,_eR,_eL,aiming);
 m.gunGroup.position.z+= (.30-m.gunGroup.position.z)*dt*10;
 m.gunGroup.position.y=.42+(moving?Math.sin(m.walkPhase*2)*0.015:0);
 m.gunGroup.rotation.x=moving?Math.sin(m.walkPhase)*0.03:0;
 if(bot.plantP>0||bot.defuseP>0){const _bp=Math.max(bot.plantP,bot.defuseP);m.gunGroup.rotation.x=-0.85*_bp;m.gunGroup.position.y=.42-0.25*_bp;}
 if(bot.hasBomb&&!G.bomb.planted)m.bombLight.material.color.setHex(Math.sin(G.time*6)>0?0xff3020:0x551008);
}

/* смена оружия бота при завершении перезарядки и т.д. */
function botWeaponVisual(bot){
 const key=currentKey(bot);
 while(bot.mesh.gunGroup.children.length)bot.mesh.gunGroup.remove(bot.mesh.gunGroup.children[0]);
 const gm=gunMesh(key);bot.mesh.gunGroup.add(gm);
 gm.traverse(o=>{if(o.isMesh){o.userData.bot=bot;o.userData.part='torso';o.userData.gun=true;}});
}
function updateBots(dt){
 for(const b of entities){
  if(b.isPlayer)continue;
  if(b.reloading&&G.time>=b.reloadEnd)finishReload(b);
  if(b===possessed){updateBotVisual(b,dt);continue;} /* им управляет игрок */
  if(b.alive){
   b.losT-=dt;
   if(b.losT<=0){b.losT=rand(.1,.22);botCombat(b,0);}
   botBrain(b,dt);
   botCombat(b,dt);
   botMove(b,dt);
  }
  updateBotVisual(b,dt);
  if(b.pingT>0)b.pingT-=dt;
 }
}

/* ============ ИГРОК: движение ============ */
let bobPhase=0,landDip=0,deadT=0;
let specBot=null;
let possessed=null; /* союзный бот, в которого вселился игрок (null — не вселился) */
let specIndex=0;   /* кого смотрим в режиме наблюдения */
function controlledEntity(){return (possessed&&possessed.alive)?possessed:((player&&player.alive)?player:null);}
function aliveTeammates(){return entities.filter(e=>e.alive&&e.team===player.team&&!e.isPlayer);}
let _bombCamActive=false;const _bombCamPos=new THREE.Vector3();
function updateSpectate(){
 $('scope').classList.remove('on');
 if(Math.abs(camera.fov-75)>0.1){camera.fov=75;camera.updateProjectionMatrix();} /* смерть в прицеле не должна оставлять зум */
 const mates=aliveTeammates();
 /* союзников не осталось, а бомба заложена — камера высоко в углу сайта с видом на весь плент */
 if(!mates.length&&G.bomb.planted){
  for(const e of entities){if(!e.isPlayer&&e.mesh)e.mesh.group.visible=true;}
  specBot=null;viewGroup.visible=false;
  const site=G.bomb.site==='A'?SITE_A:SITE_B;const bp=G.bomb.pos;
  if(!_bombCamActive){
   _bombCamActive=true;
   const cx=bp.x>(site.x1+site.x2)/2?site.x1+2.5:site.x2-2.5;
   const cz=bp.z>(site.z1+site.z2)/2?site.z1+2.5:site.z2-2.5;
   _bombCamPos.set(cx,6.5,cz);
   camera.position.copy(_bombCamPos);
   const dx=bp.x-cx,dz=bp.z-cz;
   yaw=Math.atan2(-dx,-dz);pitch=-Math.atan2(6.5-bp.y,Math.hypot(dx,dz));
   player.yaw=yaw;player.pitch=pitch;
  }else camera.position.copy(_bombCamPos);
  camera.rotation.set(pitch,yaw,0);
  return;
 }
 _bombCamActive=false;
 if(mates.length)specIndex=clamp(specIndex,0,mates.length-1);else specIndex=0;
 const focus=mates.length?mates[specIndex]:null;
 for(const e of entities){if(!e.isPlayer&&e.mesh)e.mesh.group.visible=(focus!==e);}
 specBot=focus;
 viewGroup.visible=false;
 if(focus){camera.position.copy(focus.pos);camera.position.y+=1.62;camera.rotation.set(pitch,yaw,0);}
}
function cycleSpectate(dir){
 if(possessed||!player||player.alive)return;
 const mates=aliveTeammates();if(!mates.length)return;
 specIndex=((specIndex+dir)%mates.length+mates.length)%mates.length;
 updateSpectate();
}
function possessBot(bot){
 if(!bot||!bot.alive||bot.isPlayer)return;
 possessed=bot;
 bot.path=[];bot.destQueue=[];bot.finalPoint=null;bot.target=null;bot.burstLeft=0;bot.burstPause=0;bot.reactionT=0;bot.plantP=0;bot.defuseP=0;bot.isDefuser=false;
 bot.velY=0;bot.nextShot=G.time+.35;resetTouchToggles();
 bot.mesh.group.visible=false; /* вид от первого лица: своя модель скрыта */
 yaw=bot.yaw-Math.PI;pitch=0;
 buildViewGun(currentKey(bot));updateWeaponSlots();updateHudAmmo();
}
function releasePossession(){
 if(!possessed)return;
 const bot=possessed;possessed=null;
 bot.path=[];bot.destQueue=[];bot.finalPoint=null;bot.target=null;bot.burstLeft=0;bot.burstPause=0;bot.reactionT=0;bot.plantP=0;bot.defuseP=0;
 const mates=aliveTeammates();const idx=mates.indexOf(bot);if(idx>=0)specIndex=idx;
 if(bot.alive&&G.bomb.planted){
  if(bot.team==='T'){const pt=POSTPLANT[G.bomb.site][0];queueRoute(bot,[nearestNode(pt).name],pt);}
  else setDestination(bot,G.bomb.pos.x,G.bomb.pos.z);
 }else if(bot.alive&&bot.team==='T'&&bot.plan&&bot.plan.kind==='attack'){
  queueRoute(bot,(ROUTES[bot.plan.route]||ROUTES.A).slice(),bot.hasBomb?PLANT_SPOTS[bot.plan.site][0]:choice(PLANT_SPOTS[bot.plan.site]));
 }
 viewGroup.visible=false;
}
function togglePossess(){
 if(!player||player.alive)return;
 if(possessed){releasePossession();return;}
 const mates=aliveTeammates();if(!mates.length)return;
 possessBot(mates[clamp(specIndex,0,mates.length-1)]);
}
function refreshSpecTag(){
 const el=$('specTag');if(!el||!player)return;
 if(player.alive||possessed){el.classList.add('hidden');return;}
 el.textContent=(!aliveTeammates().length&&G.bomb.planted)?'ТЫ МЁРТВ — наблюдение за заложенной бомбой':'ТЫ МЁРТВ — [Q] / [E] — другой союзный бот · [F] — вселиться в него и играть за него';
 el.classList.remove('hidden');
}
function updatePlayer(dt){
 let ent=null;
 if(possessed&&possessed.alive)ent=possessed;
 else if(player.alive)ent=player;
 if(!ent){updateSpectate();return;}
 const isCtrlBot=ent===possessed;
 viewGroup.visible=G.state==='live'||G.state==='freeze';
 const frozen=G.state==='freeze';
 let fwdInput=(keys['KeyW']?1:0)-(keys['KeyS']?1:0);
 let strafeInput=(keys['KeyD']?1:0)-(keys['KeyA']?1:0);
 if(joyActive){fwdInput=-joyVec.y;strafeInput=joyVec.x;} /* сенсорный стик */
 const sprint=((keys['ShiftLeft']||keys['ShiftRight'])||(joyActive&&Math.hypot(joyVec.x,joyVec.y)>0.92))&&fwdInput>0&&!isAiming(ent)&&!keys['ControlLeft'];
 const crouch=keys['ControlLeft']||keys['KeyC'];
 const plantingOrDefusing=(ent.plantP>0||ent.defuseP>0);
 const def=currentDef(ent);
 let speed=4.15;
 if(def.slot===3)speed*=1.12;else if(def.slot===2)speed*=1.02;else if(def.slot===1)speed*=currentKey(ent)==='awp'?.86:.95;
 if(sprint)speed*=1.28;
 if(crouch)speed*=.55;
 if(plantingOrDefusing)speed*=.4;
 if(isAiming(ent))speed*=.55;
 if(frozen)speed=0;
 ent.speedNow=(fwdInput||strafeInput)&&!frozen?speed:0;
 const sinY=Math.sin(yaw),cosY=Math.cos(yaw);
 let mx=(-sinY*fwdInput+cosY*strafeInput);
 let mz=(-cosY*fwdInput-sinY*strafeInput);
 const ml=Math.hypot(mx,mz);
 if(ml>0&&!frozen){
  mx/=ml;mz/=ml;
  const beforeX=ent.pos.x,beforeZ=ent.pos.z;
  moveEntity(ent,mx*speed*dt,mz*speed*dt,.38);
  ent.velYSpeed=0;
  const moved=Math.hypot(ent.pos.x-beforeX,ent.pos.z-beforeZ);
  if(moved>.001&&ent.pos.y<=0.001){
   ent.walkCycle+=moved;
   bobPhase+=moved*1.4;
   if(isCtrlBot)ent.walkPhase+=moved*2.4;
   if(ent.walkCycle>2.3){ent.walkCycle=0;sfxStep(crouch?.03:.12);}
  }
 }else ent.velYSpeed=0;
 /* прыжок / гравитация */
 if(!frozen){
  if(keys['Space']&&ent.pos.y<=0.001){ent.velY=4.3;ent.pos.y=.02;}
  if(ent.pos.y>0||ent.velY>0){
   ent.velY-=11*dt;ent.pos.y+=ent.velY*dt;
   if(ent.pos.y<=0){if(ent.velY<-3)landDip=.12;ent.pos.y=0;ent.velY=0;}
  }
 }
 ent.velYSpeed=ent.velY;
 /* камера */
 const eyeH=crouch?1.18:1.62;
 const bobY=Math.sin(bobPhase*2)*.028*(ent.speedNow>0?1:0);
 const bobX=Math.cos(bobPhase)*.018*(ent.speedNow>0?1:0);
 landDip*=Math.pow(.001,dt);
 playerShake*=Math.pow(.01,dt);
 const shx=playerShake>0.01?rand(-1,1)*playerShake*.12:0;
 const shy=playerShake>0.01?rand(-1,1)*playerShake*.12:0;
 camera.position.set(ent.pos.x+Math.cos(yaw)*bobX,ent.pos.y+eyeH+bobY-landDip+shy,ent.pos.z-Math.sin(yaw)*bobX);
 camera.rotation.set(pitch+recoilPitch+shx,yaw,Math.sin(bobPhase)*.004*(ent.speedNow>0?1:0));
 if(isCtrlBot)ent.yaw=yaw+Math.PI;
 recoilPitch*=Math.pow(.0005,dt);bloom*=Math.pow(.03,dt);
 /* FOV и скоп */
 const scoped=scopedNow(ent);
 $('scope').classList.toggle('on',!!scoped);
 let targetFov=75;
 if(scoped)targetFov=16;else if(isAiming(ent))targetFov=58;else if(sprint)targetFov=79;
 if(Math.abs(camera.fov-targetFov)>.1){camera.fov+=(targetFov-camera.fov)*Math.min(1,dt*11);camera.updateProjectionMatrix();}
 viewGroup.visible=!scoped;
 const ads=isAiming(ent)&&!scoped;
 /* позиция вьюмодели */
 const baseX=ads?0:.27,baseY=ads?-.175:-.26;
 viewGroup.position.x+=(baseX-viewGroup.position.x)*Math.min(1,dt*14);
 viewGroup.position.y+=(baseY+Math.sin(bobPhase*2)*.006*(ent.speedNow>0?1:0)-viewKick*.03-viewGroup.position.y)*Math.min(1,dt*14)+ (baseY-viewGroup.position.y)*0;
 viewKick*=Math.pow(.0001,dt);
 if(ent.reloading){
  reloadAnim=Math.min(1,reloadAnim+dt*2.2);
  const _rd=WEAPONS[currentKey(ent)]||{};const _p=clamp(1-(ent.reloadEnd-G.time)/(_rd.reload||2),0,1);
  const _sin=Math.sin(_p*Math.PI);
  viewGroup.rotation.x=0.55*_sin;
  viewGroup.rotation.z=-0.38*_sin;
  viewGroup.position.y-=0.07*_sin*dt*8;
  let _jerk=0;const _ck=currentKey(ent);
  if(_rd.slot===2){if(_p<0.22)_jerk=Math.sin(_p/0.22*Math.PI)*0.05;else if(_p>0.82)_jerk=Math.sin((_p-0.82)/0.18*Math.PI)*0.05;}
  else if(_ck==='awp'||_ck==='scout'){if(_p>0.3&&_p<0.55)_jerk=Math.sin((_p-0.3)/0.25*Math.PI)*0.06;}
  else if(_p>0.8&&_p<0.97)_jerk=Math.sin((_p-0.8)/0.17*Math.PI)*0.045;
  viewGroup.position.z=-0.5+0.05*_sin+_jerk;
 }else{viewGroup.rotation.x*=.8;viewGroup.rotation.z*=.7;viewGroup.position.z+=(-0.5-viewGroup.position.z)*0.3;reloadAnim=0;}
 if(knifeAnim>0){knifeAnim+=dt*7;if(knifeAnim>=1)knifeAnim=0;}
 if(knifeAnim>0&&viewGun){const t=knifeAnim;viewGun.rotation.set(-Math.sin(t*Math.PI)*.85,-Math.sin(t*Math.PI)*.55,Math.sin(t*Math.PI)*.45);viewGun.position.z=-Math.sin(t*Math.PI)*.32;}
 else if(viewGun){viewGun.rotation.set(0,0,0);viewGun.position.z=0;}
 if(throwAnim>0){throwAnim+=dt*5;if(throwAnim>=1)throwAnim=0;}
 if(throwAnim>0&&viewGun){const t=throwAnim;viewGun.rotation.x=-Math.sin(t*Math.PI)*1.2;}
 if(G.time<ent.switchT&&viewGun){viewGun.position.y=-Math.sin((1-clamp((ent.switchT-G.time)/.3,0,1))*Math.PI)*.25;}
 else if(viewGun)viewGun.position.y=0;
 /* стрельба */
 if(G.state==='live'){
  const d=WEAPONS[currentKey(ent)];
  if(ent.slot===4){
   if(mouseDown&&!(ent.defuseP>0)&&!(ent.plantP>0)){
    if(throwChargeStart===null){throwChargeStart=G.time;if(!playSfx('pin',.8))tone(500,.08,.1,'triangle');}
    const _ch=clamp((G.time-throwChargeStart)/0.9,0,1);
    if(viewGun){viewGun.position.z=0.1*_ch;viewGun.rotation.x=-0.35*_ch;}
   }else if(throwChargeStart!==null){
    const _pw=clamp((G.time-throwChargeStart)/0.9,0.35,1);
    throwChargeStart=null;
    if(!(ent.defuseP>0||ent.plantP>0))throwGrenade(ent,currentKey(ent),_pw,true);
   }
  }else if(mouseDown&&!(ent.defuseP>0)&&!(ent.plantP>0)&&(d?(d.auto||triggerDown):triggerDown))playerShoot(G.time,ent); /* при планте/дефьюзе стрелять нельзя */
 }
 if(ent.reloading&&G.time>=ent.reloadEnd){finishReload(ent);updateHudAmmo();}
 /* взаимодействие E */
 if(ent.plantP>0){
  aimDown=false;touchAds=false;const _ta2=$('tAds');if(_ta2)_ta2.classList.remove('on');
  viewGroup.visible=false;plantView.visible=true;
  const _pp=ent.plantP;
  plantView.position.set(0,-0.30-0.10*_pp,-0.72+0.18*_pp);
  plantView.rotation.set(0.35-0.25*_pp,0.15,0);
 }else plantView.visible=false;
 updateInteraction(dt);
 if(ent.reloading&&ent.plantP===0&&ent.defuseP===0){const _rd2=WEAPONS[currentKey(ent)]||{};showProgress('ПЕРЕЗАРЯДКА',clamp(1-(ent.reloadEnd-G.time)/(_rd2.reload||2),0,1));}
}
function updateInteraction(dt){
 const ent=controlledEntity();$('progressWrap').classList.add('hidden');
 if(!ent||!ent.alive||G.state!=='live')return;
 const holdingE=keys['KeyE'];
 const site=siteAt(ent.pos);
 if(ent.team==='T'&&ent.hasBomb&&!G.bomb.planted&&site){

  if(holdingE&&ent.speedNow<2.6){
   ent.plantP+=dt/3;
   showProgress('ПЛАНТ БОМБЫ…',ent.plantP);
   if(ent.plantP>0&&Math.floor(ent.plantP*9)!==Math.floor((ent.plantP-dt/3)*9))sfxBeep(false);
   if(ent.plantP>=1){ent.plantP=0;plantBomb(ent,site,ent.pos.clone());}
  }else ent.plantP=Math.max(0,ent.plantP-dt*1.5);
  return;
 }
 if(G.bomb.planted&&ent.team==='CT'){
  const d=dist2d(ent.pos,G.bomb.pos);
  if(d<2.3){
   $('hint').textContent=holdingE?'Дефьюз бомбы…':'Держи E — обезвредить бомбу';
   $('hint').classList.remove('hidden');
   if(holdingE){
    if(ent.defuseP===0&&(ent.isPlayer||ent===possessed))playSfx('disarmStart',.7);
     ent.defuseP+=dt/(ent.hasKit?5:10);
    showProgress(ent.hasKit?'ДЕФЬЮЗ (КИТ)…':'ДЕФЬЮЗ БОМБЫ…',ent.defuseP);
    if(ent.defuseP>=1){ent.defuseP=0;defuseBomb(ent,true);}
   }else ent.defuseP=Math.max(0,ent.defuseP-dt*2);
   return;
  }
 }
 ent.plantP=Math.max(0,ent.plantP-dt*2);ent.defuseP=Math.max(0,ent.defuseP-dt*2);
 if(!G.bomb.planted)$('hint').classList.add('hidden');
}
function showProgress(label,p){$('progressWrap').classList.remove('hidden');$('progressLabel').textContent=label;$('progressBar').style.width=(clamp(p,0,1)*100)+'%';}

/* ============ HUD ============ */
function fmtTime(s){s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function updateHudAmmo(){
 const ent=controlledEntity()||player;if(!ent)return;
 let k=currentKey(ent);const d=WEAPONS[k];
 if(ent.slot===4&&ent.grenades[k]<=0){const _nxt=['he','flash','smoke'].find(t=>ent.grenades[t]>0);if(_nxt){ent.grenadeType=_nxt;k=_nxt;if(ent.isPlayer||ent===possessed)buildViewGun(_nxt);}}
 if(ent.slot===4){$('ammoMag').textContent=ent.grenades[k];$('ammoRes').textContent='гранат';$('weaponName').textContent=GRENADES[k].name;return;}
 if(!d)return;
 const st=ensureAmmo(ent,k);
 $('ammoMag').textContent=d.mag===Infinity?'∞':st.mag;
 $('ammoMag').className=st.mag<=Math.ceil(d.mag*.25)&&d.mag!==Infinity?'low':'';
 $('ammoRes').textContent=d.mag===Infinity?'':('/ '+st.reserve);
 $('weaponName').textContent=d.name;
}
let aliveHash='';
function updateAliveBars(){
 const mk=t=>entities.filter(e=>e.team===t).map(e=>`<div class="alive-dot ${t.toLowerCase()} ${e.alive?'':'dead'}"></div>`).join('');
 $('aliveCT').innerHTML=mk('CT');$('aliveT').innerHTML=mk('T');
}
function updateWeaponSlots(){
 const ce=controlledEntity()||player;if(!ce)return;
 const items=[
  {n:1,label:ce.primary?WEAPONS[ce.primary].name:'—',empty:!ce.primary},
  {n:2,label:WEAPONS[ce.pistol].name,empty:false},
  {n:3,label:'Нож',empty:false},
  {n:4,label:Object.entries(ce.grenades).filter(([k,v])=>v>0).map(([k,v])=>`${GRENADES[k].icon}${v}`).join(' ')||'—',empty:!(ce.grenades.he||ce.grenades.flash||ce.grenades.smoke)}
 ];
 $('weaponSlots').innerHTML=items.map(i=>`<div class="wslot ${ce.slot===i.n?'active':''} ${i.empty?'empty':''}" data-n="${i.n}"><span class="num">[${i.n}]</span>${i.label}</div>`).join('');
}
function showCenter(txt,sub='',ms=2000){
 const el=$('centerMsg');el.innerHTML=txt+(sub?`<div style="font-size:15px;font-weight:700;letter-spacing:1px;margin-top:6px;color:#ffd23d">${sub}</div>`:'');
 el.classList.remove('hidden');
 clearTimeout(showCenter._t);showCenter._t=setTimeout(()=>el.classList.add('hidden'),ms);
}
function updateScoreboard(){
 if(!player)return;
 const row=e=>`<tr class="${e.team.toLowerCase()} ${e.isPlayer?'me':''} ${e.alive?'':'deadrow'}"><td>${e.isPlayer?'★ ':''}${e.name} ${e.hasBomb?'💣':''}</td><td>${e.kills}</td><td>${e.deaths}</td><td>$${e.money||0}</td><td>${e.alive?Math.ceil(e.hp)+' HP':'—'}</td><td>${WEAPONS[currentKey(e)]?WEAPONS[currentKey(e)].name:''}</td></tr>`;
 const tb=t=>entities.filter(e=>e.team===t).sort((a,b)=>b.kills-a.kills).map(row).join('');
 $('sbBody').innerHTML=`<div style="text-align:center;font-size:18px;margin-bottom:8px"><b style="color:#6db9f2">CT ${G.scoreCT}</b> — <b style="color:#f5bc63">${G.scoreT} T</b> · Раунд ${G.round}</div>
 <table><tr><th>ИГРОК</th><th>K</th><th>D</th><th>$</th><th>HP</th><th>ОРУЖИЕ</th></tr>${tb('CT')}${tb('T')}</table>`;
}
function updateHUD(){
 if(!player)return;
 updateHudAmmo();
 $('scoreCT').textContent=G.scoreCT;$('scoreT').textContent=G.scoreT;
 $('roundLabel').textContent='РАУНД '+G.round;
 const bombOn=G.bomb.planted;
 $('timerBox').style.opacity=1;
 if(bombOn){
  /* после планта таймер раунда больше не идёт: только пульсирующая C4, быстрее к взрыву */
  $('timer').style.display='none';$('roundLabel').style.display='none';
  const bt=$('bombTimer');bt.classList.remove('hidden');
  bt.style.animationDuration=(0.28+(Math.max(0,G.bomb.timer)/40)*0.95)+'s';
  bt.classList.toggle('hot',G.bomb.timer<10);
 }else{
  $('timer').style.display='';$('roundLabel').style.display='';
  $('bombTimer').classList.add('hidden');$('bombTimer').classList.remove('hot');
  const t=G.state==='freeze'?G.freezeT:Math.max(0,105-G.roundTime); /* обратный отсчёт 1:45 -> 0:00, как в CS2 */
  $('timer').textContent=fmtTime(t);$('timer').className=t<11&&G.state==='live'?'low':'';}
 const ce=controlledEntity()||player;
 $('hpNum').textContent=Math.max(0,Math.ceil(ce.hp));
 $('hpBar').style.width=clamp(ce.hp,0,100)+'%';$('hpBar').className=ce.hp<35?'low':'';
 $('armorNum').textContent=Math.ceil(ce.armor);
 $('armorBar').style.width=clamp(ce.armor,0,100)+'%';
 $('kitTag').classList.toggle('hidden',!ce.hasKit);
 $('money').textContent='$'+Math.floor(ce.money);
 const _bc=$('bombCarried');if(_bc)_bc.classList.toggle('hidden',!(ce.team==='T'&&ce.hasBomb&&!G.bomb.planted));
 $('reloadHint').classList.toggle('hidden',!ce.reloading);
 if(ce.reloading)$('reloadHint').textContent='ПЕРЕЗАРЯДКА… '+(currentDef(ce).name||'');
 refreshSpecTag();
 const tpBtn=$('tPossess');
 if(tpBtn){tpBtn.classList.toggle('hiddenT',!(player&&!player.alive));tpBtn.textContent=possessed?'ВЫЙТИ [F]':'ВСЕЛИТЬСЯ [F]';tpBtn.classList.toggle('exitPos',!!possessed);}
 /* Контекстные кнопки: показываем только когда действие реально доступно */
 const deadSpec=!!(player&&!player.alive&&!possessed);
 const buyShow=!!(player&&player.alive&&(G.state==='freeze'||(G.state==='live'&&G.roundTime<15)));
 const _tb=$('tBuy');if(_tb)_tb.classList.toggle('hiddenT',!buyShow);
 const _tsp=$('tSpecPrev');if(_tsp)_tsp.classList.toggle('hiddenT',!deadSpec);
 const showInteract=deadSpec||!!(ce&&ce.alive&&((ce.team==='T'&&ce.hasBomb&&!G.bomb.planted&&siteAt(ce.pos))||(ce.team==='CT'&&G.bomb.planted&&dist2d(ce.pos,G.bomb.pos)<3)));
 const _ti=$('tInteract');if(_ti)_ti.classList.toggle('hiddenT',!showInteract);
 const _dCur=ce?WEAPONS[currentKey(ce)]:null;
 const _ta=$('tAds');if(_ta)_ta.classList.toggle('hiddenT',!(ce&&ce.alive&&_dCur&&_dCur.slot===1));
 const _gp2=$('grenadePicker');
 if(_gp2){const _show=!!(ce&&ce.slot===4&&(ce.grenades.he+ce.grenades.flash+ce.grenades.smoke)>0);_gp2.classList.toggle('hiddenT',!_show);
  if(_show)for(const _b of _gp2.querySelectorAll('.gp-btn')){const _t=_b.dataset.type;_b.classList.toggle('on',ce.grenadeType===_t);_b.classList.toggle('dim',ce.grenades[_t]<=0);_b.textContent=(_t==='he'?'💥 ОСКОЛ':_t==='flash'?'⚡ СВЕТ':'🌫️ ДЫМ')+' ×'+ce.grenades[_t];}}
 /* вспышка */
 if(G.flashPlayer>0){$('flashbang').style.opacity=clamp(G.flashPlayer/1.4,0,1);}
 else $('flashbang').style.opacity=0;
 /* пока слепой от флешки — всё глохнет, как в CS2 */
 if(masterFilter&&AC){const _ft=G.flashPlayer>0.05?(450+(1-Math.min(1,G.flashPlayer/3))*3500):18000;masterFilter.frequency.setTargetAtTime(_ft,AC.currentTime,0.06);}
 /* виньетка урона */
 const v=$('damageVignette');const cur=parseFloat(v.style.opacity||0);
 if(cur>0)v.style.opacity=Math.max(0,cur-0.016);
 if(G.flashPlayer>0)G.flashPlayer=Math.max(0,G.flashPlayer-1/60*(G.flashPlayer>1.5?.55:.8));
 updateWeaponSlots();
}
/* миникарта */
const mmBase=document.createElement('canvas');mmBase.width=mmBase.height=170;
{
 const g=mmBase.getContext('2d');const s=170/GRID;
 g.fillStyle='#20262e';g.fillRect(0,0,170,170);
 for(let r=0;r<GRID;r++)for(let c=0;c<GRID;c++){
  if(isOpenCell(c,r)){g.fillStyle='#5b5348';g.fillRect(c*s,r*s,s+.5,s+.5);}
  else{g.fillStyle='#8a7550';g.fillRect(c*s,r*s,s+.5,s+.5);}
 }
 g.fillStyle='rgba(232,134,46,.75)';
 for(let r=3;r<=11;r++)for(let c=34;c<=44;c++)g.fillRect(c*s,r*s,s,s);
 for(let r=3;r<=11;r++)for(let c=3;c<=13;c++)g.fillRect(c*s,r*s,s,s);
 g.fillStyle='#fff';g.font='900 12px Arial';g.textAlign='center';
 g.fillText('A',39*s,7.5*s);g.fillText('B',8*s,7.5*s);
 g.font='700 6px Arial';g.fillStyle='#ffd9a0';g.fillText('MID',23.5*s,28*s);g.fillText('CT',23*s,19.5*s);g.fillText('T',8*s,42*s);
}
function drawMinimap(){
 const cv=$('minimap');if(!cv)return;const g=cv.getContext('2d');
 g.drawImage(mmBase,0,0);
 const W=v=> (v+HALF)/(2*HALF)*170;
 for(const e of entities){
  if(!e.alive)continue;
  const isMate=e.team===player.team;
  let show=isMate||e.pingT>0||(e.lastAttacker===player&&G.time-(e.lastDamageT||0)<3);
  if(e.isPlayer)continue;
  if(!show){
   /* виден ли враг игроку сейчас (грубо: дистанция и прямая видимость) */
   if(!e.isPlayer&&e.team!==player.team&&player.alive&&dist2d(player.pos,e.pos)<45&&canSee(player,e))show=true;
  }
  if(!show)continue;
  g.fillStyle=isMate?(e.team==='CT'?'#4db2ff':'#ffb84d'):'#ff4d4d';
  g.beginPath();g.arc(W(e.pos.x),W(e.pos.z),3.2,0,7);g.fill();
  g.strokeStyle='rgba(0,0,0,.6)';g.stroke();
 }
 if(G.bomb.planted){g.strokeStyle='#ff3020';g.lineWidth=2.5;const bx=W(G.bomb.pos.x),bz=W(G.bomb.pos.z);
  g.beginPath();g.moveTo(bx-6,bz-6);g.lineTo(bx+6,bz+6);g.moveTo(bx+6,bz-6);g.lineTo(bx-6,bz+6);g.stroke();}
 /* выпавшая бомба видна на миникарте у всех, пока её не подберут */
 if(G.bomb.dropped&&!G.bomb.planted){
  const bx2=W(G.bomb.dropPos.x),bz2=W(G.bomb.dropPos.z);
  const pr=5+2*Math.sin(G.time*6);
  g.strokeStyle='#ffb84d';g.lineWidth=1.6;g.beginPath();g.arc(bx2,bz2,pr,0,7);g.stroke();
  g.fillStyle='#ff8a2a';g.beginPath();g.arc(bx2,bz2,3.2,0,7);g.fill();
  g.font='9px Arial';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText('💣',bx2,bz2+0.5);
 }
 const _mp=(possessed&&possessed.alive)?possessed:player;
 if(_mp&&_mp.alive){
  const px=W(_mp.pos.x),pz=W(_mp.pos.z);
  g.save();g.translate(px,pz);g.rotate(-yaw);
  g.fillStyle='#fff';g.beginPath();g.moveTo(0,-7);g.lineTo(4.5,5);g.lineTo(-4.5,5);g.closePath();g.fill();
  g.strokeStyle='#000';g.stroke();g.restore();
 }
}

/* ============ ЗАКУПКА ============ */
function buyGrenadeType(t){
 player.grenades[t]++;
 if(player.slot===4||player.grenades[player.grenadeType]<=0)player.grenadeType=t;
}
function buyItems(){
 const team=player.team;const items=[];
 items.push({key:'deagle',name:'Desert Eagle',desc:'пистолет · мощный',price:700,owned:player.pistol==='deagle',apply:()=>giveWeapon(player,'deagle')});
 items.push({key:smgFor(team),name:WEAPONS[smgFor(team)].name,desc:'ПП · быстрый огонь',price:1250,owned:player.primary===smgFor(team),apply:()=>{giveWeapon(player,smgFor(team));player.slot=1;}});
 items.push({key:rifleFor(team),name:WEAPONS[rifleFor(team)].name,desc:'винтовка · база CS',price:team==='CT'?2900:2700,owned:player.primary===rifleFor(team),apply:()=>{giveWeapon(player,rifleFor(team));player.slot=1;}});
 items.push({key:'scout',name:'SSG 08',desc:'снайперка · лёгкая и дешёвая',price:1700,owned:player.primary==='scout',apply:()=>{giveWeapon(player,'scout');player.slot=1;}});
 items.push({key:'awp',name:'AWP',desc:'снайперка · один выстрел',price:4750,owned:player.primary==='awp',apply:()=>{giveWeapon(player,'awp');player.slot=1;}});
 items.push({key:'armor',name:'Броня + шлем',desc:'снижает входящий урон',price:650,owned:player.armor>=100,apply:()=>{player.armor=100;}});
 if(team==='CT')items.push({key:'kit',name:'Дефьюз-кит',desc:'разминирование за 5 сек',price:400,owned:player.hasKit,apply:()=>{player.hasKit=true;}});
 items.push({key:'he',name:'Осколочная граната',desc:GRENADES.he.desc,price:300,owned:false,apply:()=>buyGrenadeType('he')});
 items.push({key:'flash',name:'Световая граната',desc:GRENADES.flash.desc,price:200,owned:false,apply:()=>buyGrenadeType('flash')});
 items.push({key:'smoke',name:'Дымовая граната',desc:GRENADES.smoke.desc,price:300,owned:false,apply:()=>buyGrenadeType('smoke')});
 items.push({key:'ammo',name:'Полный боезапас',desc:'патроны для текущего оружия',price:100,owned:false,apply:()=>{const d=WEAPONS[currentKey(player)];if(d){const st=ensureAmmo(player,currentKey(player));st.reserve=d.reserve;st.mag=d.mag;}}});
 return items;
}
function populateBuy(){
 $('buyMoney').textContent='$'+Math.floor(player.money);
 const grid=$('buyGrid');grid.innerHTML='';
 for(const it of buyItems()){
  const b=document.createElement('button');b.className='buy-item'+(it.owned?' owned':'');
  b.innerHTML=`<b>${it.name}</b><span>${it.desc}</span><div class="price">$${it.price} ${it.owned?'· КУПЛЕНО':''}</div>`;
  b.disabled=it.owned||player.money<it.price;
  b.onclick=()=>{
   if(player.money<it.price||it.owned)return;
   player.money-=it.price;it.apply();tone(1200,.08,.15,'square');
   buildViewGun(currentKey(player));updateWeaponSlots();updateHudAmmo();populateBuy();
  };
  grid.appendChild(b);
 }
}
function toggleBuy(force){
 const open=force!==undefined?force:!G.buyOpen;
 if(open){
  if(!player||!player.alive||!(G.state==='freeze'||(G.state==='live'&&G.roundTime<15))){showCenterSmall('Закупка — только в начале раунда на спавне');return;}
  G.buyOpen=true;populateBuy();$('buyMenu').classList.remove('hidden');
  G.intentionalUnlock=true;document.exitPointerLock&&document.exitPointerLock();
 }else{
  G.buyOpen=false;$('buyMenu').classList.add('hidden');lockPointer();
 }
}

/* ============ ГЛАВНЫЙ ЦИКЛ ============ */
let _frameErrShown=false;
function showFrameError(err){
 console.error(err);
 if(_frameErrShown)return;_frameErrShown=true;
 const h=$('hint');if(h){h.textContent='Ошибка в кадре (игра продолжит работу): '+(err&&err.message||err);h.classList.remove('hidden');
 setTimeout(()=>h.classList.add('hidden'),5000);}
}
const clock=new THREE.Clock();
let menuAngle=0;
function animate(){
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),.05);
 if(G.state==='menu'){
  menuAngle+=dt*.07;
  camera.position.set(Math.sin(menuAngle)*54,33,Math.cos(menuAngle)*54);
  camera.lookAt(0,0,0);
  for(const e of entities){if(!e.isPlayer)updateBotVisual(e,dt);}
  renderer.render(scene,camera);return;
 }
 if(G.paused||G.buyOpen||G.state==='matchEnd'){renderer.render(scene,camera);return;}
 G.time+=dt;
 scene.updateMatrixWorld(true); /* свежие матрицы для рейкастов этого кадра */
 try{
 if(G.state==='freeze'){
  G.freezeT-=dt;
  for(const e of entities)if(!e.isPlayer)updateBotVisual(e,dt); /* в заморозке боты уже с оружием в руках */
  if(G.freezeT<=0){G.state='live';G.roundTime=0;showCenter('РАУНД '+G.round+' — В БОЙ','',1200);tone(880,.12,.2,'square');}
 }
 if(G.state==='live'){
  G.roundTime+=dt;
  updatePlayer(dt);
  updateBots(dt);
  updateProjectiles(dt);updateSmokes();
  /* таймеры ботов */
  for(const b of entities){
   if(b.isPlayer)continue;
   if(b.reloading&&G.time>=b.reloadEnd)finishReload(b);
  }
  /* бомба */
  if(G.bomb.planted){
   G.bomb.timer-=dt;G.bomb.beepT-=dt;
   const interval=G.bomb.timer<10?.35:G.bomb.timer<25?.55:.9;
   if(G.bomb.beepT<=0){G.bomb.beepT=interval;const d=player.alive?player.pos.distanceTo(G.bomb.pos):30;sfxBeep(G.bomb.timer<5);if(d>28){} }
   if(G.bomb.mesh){const blink=Math.sin(G.time*(G.bomb.timer<10?18:8))>0;G.bomb.mesh.children[1].material.color.setHex(blink?0xff2010:0x550800);}
  updateBombScreen();
   if(G.bomb.timer<=0)explodeBomb();
  }
  if(G.bomb.dropped&&G.bomb.mesh){const blink2=Math.sin(G.time*6)>0;G.bomb.mesh.children[1].material.color.setHex(blink2?0xff2010:0x550800);}
  /* подбор бомбы игроком (T) */
  tryBombPickup();
  /* таймер раунда */
  if(!G.bomb.planted&&G.roundTime>=105)endRound('CT','Время вышло — террористы не успели заложить бомбу');
  /* проверка победы по составу */
  if(G.state==='live'){
   const ctAlive=teamAlive('CT'),tAlive=teamAlive('T');
   if(tAlive===0&&ctAlive>0&&!G.bomb.planted)endRound('CT','Террористы перебиты'); /* после планта раунд идёт до взрыва/дефьюза — как в CS */
   else if(ctAlive===0&&tAlive>0)endRound('T','Спецназ перебит');
   else if(ctAlive===0&&tAlive===0)endRound('CT','Взаимное уничтожение — победа CT');
  }
 }
 if(G.state==='roundEnd'){
  G.endT-=dt;
  updatePlayer(dt*.0+0); /* камера спектра/игрока без движения: просто держим кадр */
  for(const b of entities)if(!b.isPlayer)updateBotVisual(b,dt);
  updateParticles(dt);updateProjectiles(dt);updateSmokes();
  if(G.endT<=0){
   $('roundBanner').classList.add('hidden');
   if(G.matchWinner)finishMatch();
   else{nextRound();}
  }
 }
 }catch(err){showFrameError(err);}
 updateParticles(dt);updateTracers(dt);updateBlood(dt);
 boomLight.intensity*=Math.pow(.001,dt);muzzleLight.intensity*=Math.pow(.0001,dt);
 try{if(G.state==='freeze'||G.state==='live'||G.state==='roundEnd')updatePlayerCameraOnly(dt);}catch(err){showFrameError(err);}
 updateHUD();drawMinimap();
 renderer.render(scene,camera);
}
/* во freeze/roundEnd игрок не двигается, но камера и вьюмодель обновляются через updatePlayer с frozen-флагом;
   здесь — только камера в live уже выставлена updatePlayer. Для freeze вызываем лёгкий путь: */
let _freezeInit=false;
function updatePlayerCameraOnly(dt){
 if(G.state==='freeze'){
  /* камера на спавне, можно осматриваться */
  const ent=player;if(!ent||!ent.alive)return;
  camera.position.set(ent.pos.x,ent.pos.y+1.62,ent.pos.z);
  camera.rotation.set(pitch+recoilPitch,yaw,0);
  viewGroup.visible=true;
  if(Math.abs(camera.fov-75)>.1){camera.fov+=(75-camera.fov)*dt*8;camera.updateProjectionMatrix();}
  viewGroup.position.x+=(.27-viewGroup.position.x)*dt*8;viewGroup.position.y+=(-.26-viewGroup.position.y)*dt*8;
  if(ent.reloading&&G.time>=ent.reloadEnd)finishReload(ent);
 }
 if(G.state==='roundEnd'&&player&&!player.alive&&!possessed)updateSpectate();
}
/* ============ МЕНЮ: ПРИВЯЗКА UI ============ */
function renderWeaponOptions(){
 const grid=$('weaponGrid');grid.innerHTML='';
 const opts=[];
 if(SET.side==='CT'){opts.push({k:'m4a4',icon:'🎯'},{k:'awp',icon:'🔭'},{k:'mp9',icon:'🌪️'},{k:null,icon:'🔫',label:'Только пистолет',desc:'USP-S'});}
 else{opts.push({k:'ak47',icon:'🎯'},{k:'awp',icon:'🔭'},{k:'mac10',icon:'🌪️'},{k:null,icon:'🔫',label:'Только пистолет',desc:'Glock-18'});}
 for(const o of opts){
  const b=document.createElement('button');b.className='weapon-card'+((SET.primary===o.k)?' active':'');
  b.innerHTML=`<div class="w-ico">${o.icon}</div><b>${o.label||WEAPONS[o.k].name}</b><span>${o.desc||WEAPONS[o.k].desc}</span>`;
  b.onclick=()=>{SET.primary=o.k;renderWeaponOptions();};
  grid.appendChild(b);
 }
}
function bindMenu(){
 document.querySelectorAll('.side-card').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.side-card').forEach(x=>x.classList.remove('active'));b.classList.add('active');
  SET.side=b.dataset.side;SET.primary=SET.side==='CT'?'m4a4':'ak47';renderWeaponOptions();});
 document.querySelectorAll('#modeRow button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('#modeRow button').forEach(x=>x.classList.remove('active'));b.classList.add('active');
  SET.mode=+b.dataset.mode;
  $('modeHint').textContent=SET.mode===1?'Один на один против бота — только ты и враг':`${SET.mode} на ${SET.mode}: ты + ${SET.mode-1} бота-союзника против ${SET.mode} ботов`;});
 document.querySelectorAll('#diffRow button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('#diffRow button').forEach(x=>x.classList.remove('active'));b.classList.add('active');SET.diff=+b.dataset.diff;});
 document.querySelectorAll('#firstRow button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('#firstRow button').forEach(x=>x.classList.remove('active'));b.classList.add('active');SET.firstTo=+b.dataset.first;});
 const sens=$('sens'),sens2=$('sens2');
 sens.oninput=()=>{SET.sens=+sens.value;sens2.value=sens.value;$('sensVal').textContent=(+sens.value).toFixed(1);};
 sens2.oninput=()=>{SET.sens=+sens2.value;sens.value=sens2.value;$('sensVal').textContent=(+sens2.value).toFixed(1);};
 $('playerName').oninput=e=>{SET.name=e.target.value.trim()||'Player';};
 $('ffToggle').onchange=e=>{SET.friendlyFire=e.target.checked;};
 $('playBtn').onclick=async()=>{SET.name=($('playerName').value.trim()||'Player');SET.sens=+$('sens').value;await tryFullscreen();startMatch();};
 $('fsBtnMenu').onclick=()=>toggleFullscreen();
 $('fsBtnPause').onclick=()=>toggleFullscreen();
 $('resumeBtn').onclick=()=>{if(IS_TOUCH){G.paused=false;$('pause').classList.add('hidden');}else lockPointer();};
 $('restartBtn').onclick=()=>{G.paused=false;$('pause').classList.add('hidden');startMatch();};
 $('quitBtn').onclick=toMenu;
 $('menuBtn2').onclick=toMenu;
 $('againBtn').onclick=async()=>{await tryFullscreen();startMatch();};
 $('buyClose').onclick=()=>toggleBuy(false);
 $('buyMenu').addEventListener('click',e=>{if(e.target.id==='buyMenu')toggleBuy(false);});
}
function toMenu(){
 G.state='menu';G.paused=false;G.buyOpen=false;
 G.intentionalUnlock=true;document.exitPointerLock&&document.exitPointerLock();
 $('pause').classList.add('hidden');$('buyMenu').classList.add('hidden');$('matchEnd').classList.add('hidden');
 $('roundBanner').classList.add('hidden');$('hud').classList.add('hidden');$('scoreboard').classList.add('hidden');
 $('menu').classList.remove('hidden');
 /* пересобираем ботов для фона, если изменился режим в меню */
 createEntities();resetRound(true);G.round=0;
 viewGroup.visible=false;
}
function drawPreview(){
 const cv=$('previewMap');const g=cv.getContext('2d');const s=320/GRID;
 g.fillStyle='#141a24';g.fillRect(0,0,320,320);
 for(let r=0;r<GRID;r++)for(let c=0;c<GRID;c++){
  g.fillStyle=isOpenCell(c,r)?'#6b5f49':'#3a3428';g.fillRect(c*s,r*s,s-.5,s-.5);}
 g.fillStyle='rgba(232,134,46,.9)';
 for(let r=3;r<=11;r++)for(let c=34;c<=44;c++)g.fillRect(c*s,r*s,s,s);
 for(let r=3;r<=11;r++)for(let c=3;c<=13;c++)g.fillRect(c*s,r*s,s,s);
 g.fillStyle='#fff';g.font='900 16px Arial';g.textAlign='center';
 g.fillText('A',39*s,7.6*s);g.fillText('B',8*s,7.6*s);
 g.font='700 7px Arial';g.fillStyle='#ffd9a0';g.fillText('MID',23.5*s,28*s);g.fillText('CT',23*s,19.5*s);g.fillText('T',8*s,42*s);
}

/* ============ ИНИТ ============ */
G.bomb.mesh=buildBombProp();
/* C4 от первого лица на время планта */
const plantView=buildBombProp();scene.remove(plantView);plantView.visible=false;plantView.position.set(0,-0.38,-0.72);plantView.rotation.set(0.35,0.15,0);plantView.scale.setScalar(0.85);camera.add(plantView);
createEntities();
resetRound(true);G.round=0;G.state='menu';
for(const b of entities)if(!b.isPlayer)botWeaponVisual(b);
viewGroup.visible=false;
renderWeaponOptions();bindMenu();drawPreview();updateWeaponSlots();initTouchControls();
/* Авто-fullscreen по первому жесту уже в меню (браузер требует жест пользователя) */
let _fsAutoTried=false;
document.addEventListener('pointerdown',()=>{if(!_fsAutoTried){_fsAutoTried=true;tryFullscreen();}});
animate();
