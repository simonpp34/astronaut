/* ---------- graphics quality: Low, Medium or High ---------- */
// Picked from the device unless the player chose one in Navigate → Graphics.
// Mid-range phone and tablet GPUs (Mali G-series such as the Tecno MegaPad's, PowerVR, Adreno 6xx and older) and
// devices with little memory start on Low; other phones and tablets on Medium; computers on High.
const QUAL=(()=>{let saved=null;try{saved=localStorage.getItem('astro.q');}catch(_){}
 const touch=matchMedia('(pointer: coarse)').matches;let gpu='';
 try{const c=document.createElement('canvas'),g=c.getContext('webgl');const e=g&&g.getExtension('WEBGL_debug_renderer_info');gpu=e?String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)):'';const lc=g&&g.getExtension('WEBGL_lose_context');if(lc)lc.loseContext();}catch(_){}
 const weakGPU=/Mali-?(G[0-9]{2}\b|T)|PowerVR|Adreno[^0-9]*([1-5][0-9]{2}|6[0-4][0-9])\b|Vivante|VideoCore|SwiftShader|llvmpipe/i.test(gpu);
 const weakDev=(navigator.deviceMemory&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4);
 const auto=touch?(weakGPU||weakDev?'low':'med'):(weakGPU?'med':'high');
 return{lvl:['low','med','high'].includes(saved)?saved:auto,auto,gpu,touch};})();
const QSET={
 low:{name:'Low (fastest)',pix:.72e6,shadow:0,dens:.45,lod:.55,firNear:3,fir:'nat-fir-lo',clouds:false,terrainN:128,shadowEvery:0},
 med:{name:'Medium',pix:1.05e6,shadow:1024,dens:.7,lod:.75,firNear:6,fir:'nat-fir-lo',clouds:true,terrainN:160,shadowEvery:2},
 high:{name:'High',pix:QUAL.touch?1.6e6:2.8e6,shadow:QUAL.touch?1024:2048,dens:1,lod:1,firNear:QUAL.touch?12:24,fir:'nat-fir',clouds:true,terrainN:QUAL.touch?176:256,shadowEvery:1}};
let Q=QSET[QUAL.lvl];
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const TOUCH=document.documentElement.classList.contains('touch');
if(!window.THREE){$('go').textContent="Couldn't load the 3D engine. Reload to try again.";return;}
const V3=THREE.Vector3,QT=THREE.Quaternion,PI=Math.PI;

/* ---------- maths ---------- */
function hash(x,z,s){let h=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(s|0,1274126177);h=Math.imul(h^(h>>>13),1103515245);h^=h>>>16;return(h>>>0)/4294967296;}
function vn(x,z,s){const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi,u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf),a=hash(xi,zi,s),b=hash(xi+1,zi,s),c=hash(xi,zi+1,s),d=hash(xi+1,zi+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function fbm(x,z,s,o){o=o||4;let t=0,a=.5,f=1,n=0;for(let i=0;i<o;i++){t+=a*vn(x*f,z*f,s+i*31);n+=a;a*=.5;f*=2.03;}return t/n;}
// periodic value noise for seamless tiling textures
function pvn(x,z,P,s){const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi,u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf),m=q=>((q%P)+P)%P,a=hash(m(xi),m(zi),s),b=hash(m(xi+1),m(zi),s),c=hash(m(xi),m(zi+1),s),d=hash(m(xi+1),m(zi+1),s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
function pfbm(x,z,P,s,o){let t=0,a=.5,n=0;for(let i=0;i<o;i++){t+=a*pvn(x,z,P,s+i*31);n+=a;a*=.5;x*=2;z*=2;P*=2;}return t/n;}
function rng(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const lerp=(a,b,t)=>a+(b-a)*t;
const cl=(x,a,b)=>Math.min(b,Math.max(a,x));
const rnd=(a,b)=>a+Math.random()*(b-a);
const box=(x0,y0,z0,x1,y1,z1)=>({x0,y0,z0,x1,y1,z1,on:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- renderer, scenes, cameras ---------- */
const canvas=$('c');
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){$('go').textContent="This browser couldn't start 3D graphics. Try Chrome or Safari, or turn on hardware acceleration.";$('go').disabled=true;return;}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('The 3D view paused. Reload the page to continue.',9000);});
renderer.autoClear=false;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.3;
const DPR=Math.min(devicePixelRatio||1,TOUCH?1.6:2);
renderer.setPixelRatio(DPR);
const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0x000000,1e5,2e5);
const camera=new THREE.PerspectiveCamera(70,1,.1,7000);camera.rotation.order='YXZ';scene.add(camera);
const farScene=new THREE.Scene();
const farCam=new THREE.PerspectiveCamera(70,1,5,4e6);
const hemi=new THREE.HemisphereLight(0xffffff,0x333333,.5);scene.add(hemi);
const sunL=new THREE.DirectionalLight(0xffffff,1);scene.add(sunL);scene.add(sunL.target);
sunL.castShadow=Q.shadow>0;{const SM=Q.shadow||1024,sc=sunL.shadow.camera;sunL.shadow.mapSize.set(SM,SM);sc.left=sc.bottom=-40;sc.right=sc.top=40;sc.near=1;sc.far=340;sunL.shadow.bias=-.0004;sunL.shadow.normalBias=.04;}
// helmet flashlight
const torch=new THREE.SpotLight(0xfff1dc,0,70,.52,.55,1.2);torch.position.set(.15,-.1,0);camera.add(torch);torch.target.position.set(0,0,-1);camera.add(torch.target);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=farCam.aspect=w/h;camera.fov=farCam.fov=w<h?84:70;camera.updateProjectionMatrix();farCam.updateProjectionMatrix();}
addEventListener('resize',resize);resize();

/* ---------- GLSL noise ---------- */
const NOISE=`
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p,int o){float t=0.,a=.5;for(int i=0;i<9;i++){if(i>=o)break;t+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return t;}
`;

/* ---------- canvas textures ---------- */
const KEEP=new Set();
function ctex(w,h,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.anisotropy=4;if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep[0],rep[1]);}KEEP.add(t);return t;}
const panelT=ctex(128,128,(x,w,h)=>{x.fillStyle='#e9ebef';x.fillRect(0,0,w,h);x.strokeStyle='#c4c9d2';x.lineWidth=3;x.strokeRect(1.5,1.5,w-3,h-3);x.fillStyle='#b3bac5';[[8,8],[w-8,8],[8,h-8],[w-8,h-8]].forEach(([a,b])=>{x.beginPath();x.arc(a,b,2.5,0,7);x.fill();});});
const floorT=ctex(128,128,(x,w,h)=>{x.fillStyle='#3b414c';x.fillRect(0,0,w,h);x.strokeStyle='#262a32';x.lineWidth=4;x.strokeRect(0,0,w,h);x.fillStyle='#4a515e';for(let i=8;i<w;i+=16)for(let j=8;j<h;j+=16){x.save();x.translate(i,j);x.rotate(((i+j)/16)%2?.7:-.7);x.fillRect(-4,-1.2,8,2.4);x.restore();}},[3,8]);
const screenT=ctex(512,192,(x,w,h)=>{x.fillStyle='#061420';x.fillRect(0,0,w,h);x.strokeStyle='rgba(111,227,255,.16)';x.lineWidth=1;for(let i=0;i<w;i+=32){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke();}for(let j=0;j<h;j+=32){x.beginPath();x.moveTo(0,j);x.lineTo(w,j);x.stroke();}
 x.strokeStyle='rgba(111,227,255,.65)';x.lineWidth=2;[40,70,100].forEach(r=>{x.beginPath();x.ellipse(380,100,r*1.2,r*.62,0,0,7);x.stroke();});
 x.fillStyle='#ffd27a';x.beginPath();x.arc(380,100,10,0,7);x.fill();
 [['#c4693b',380+84,100],['#d8dadc',380-40,100+38],['#4f8f4a',380+24,100-42],['#d39a62',380-118,100-16]].forEach(([c,a,b])=>{x.fillStyle=c;x.beginPath();x.arc(a,b,7,0,7);x.fill();});
 x.fillStyle='#6fe3ff';x.font='700 36px sans-serif';x.fillText('Navigation',22,52);x.font='500 21px sans-serif';x.fillStyle='#cfefff';x.fillText('Fly or pick a destination',22,88);x.fillStyle='#ff8a5c';x.font='700 24px sans-serif';x.fillText(TOUCH?'Tap Use':'Press E',22,156);});
const signT=ctex(256,64,(x,w,h)=>{x.fillStyle='#1d2129';x.fillRect(0,0,w,h);x.fillStyle='#ff5a1f';x.fillRect(0,0,10,h);x.fillRect(w-10,0,10,h);x.fillStyle='#fff';x.font='700 34px sans-serif';x.textAlign='center';x.fillText('Airlock',w/2,45);});
const nameT=ctex(512,128,(x,w,h)=>{x.clearRect(0,0,w,h);x.fillStyle='#1d2129';x.font='700 84px sans-serif';x.fillText('ASTRA-1',10,96);x.fillStyle='#ff5a1f';x.fillRect(400,40,100,46);});
const glowT=ctex(128,128,(x,w)=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.22,'rgba(255,250,235,.9)');g.addColorStop(.5,'rgba(255,240,210,.25)');g.addColorStop(1,'rgba(255,240,210,0)');x.fillStyle=g;x.fillRect(0,0,w,w);});
const grainT=ctex(256,256,(x,w,h)=>{x.fillStyle='#e4e4e4';x.fillRect(0,0,w,h);for(let i=0;i<700;i++){const cx=Math.random()*w,cy=Math.random()*h,r=.6+Math.random()*3.5,v=170+Math.random()*85|0;x.fillStyle=`rgba(${v},${v},${v},.45)`;for(const ox of[-w,0,w])for(const oy of[-h,0,h]){x.beginPath();x.arc(cx+ox,cy+oy,r,0,7);x.fill();}}const im=x.getImageData(0,0,w,h),d=im.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*26;d[i]+=n;d[i+1]+=n;d[i+2]+=n;}x.putImageData(im,0,0);},[1,1]);
// tiling detail normal map for ground and water
function normalTex(N,P,s,amp){return ctex(N,N,(x,w,h)=>{const H=new Float32Array(w*h);for(let j=0;j<h;j++)for(let i=0;i<w;i++)H[j*w+i]=pfbm(i/w*P,j/h*P,P,s,5);const im=x.createImageData(w,h),d=im.data,g=(i,j)=>H[((j+h)%h)*w+((i+w)%w)];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){let nx=(g(i-1,j)-g(i+1,j))*amp,nz=(g(i,j-1)-g(i,j+1))*amp,l=Math.hypot(nx,nz,1);const o=(j*w+i)*4;d[o]=(nx/l*.5+.5)*255;d[o+1]=(nz/l*.5+.5)*255;d[o+2]=(1/l*.5+.5)*255;d[o+3]=255;}x.putImageData(im,0,0);},[1,1]);}
const rockN=normalTex(256,8,71,28);
const waterN=normalTex(256,6,93,14);
// soft tiling cloud noise
const cloudT=ctex(256,256,(x,w,h)=>{const im=x.createImageData(w,h),d=im.data;for(let j=0;j<h;j++)for(let i=0;i<w;i++){const v=pfbm(i/w*4,j/h*4,4,57,6);const o=(j*w+i)*4;d[o]=d[o+1]=d[o+2]=v*255;d[o+3]=255;}x.putImageData(im,0,0);},[1,1]);


// world-scale UVs so panel textures keep their size on any box
function wuv(g,ts){const uv=g.attributes.uv,pp=g.parameters,w=pp.width,h=pp.height,d=pp.depth,F=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];for(let i=0;i<uv.count;i++){const f=F[Math.floor(i/4)];uv.setXY(i,uv.getX(i)*f[0]/ts,uv.getY(i)*f[1]/ts);}return g;}
// padded wall cushions with stitching
const padT=ctex(256,256,(x,w,h)=>{x.fillStyle='#d9dde3';x.fillRect(0,0,w,h);
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){const X=i*128,Y=j*128,g=x.createRadialGradient(X+64,Y+58,8,X+64,Y+64,92);g.addColorStop(0,'#fbfcfd');g.addColorStop(.7,'#eceef2');g.addColorStop(1,'#c6ccd5');x.fillStyle=g;x.beginPath();x.roundRect?x.roundRect(X+5,Y+5,118,118,16):x.rect(X+5,Y+5,118,118);x.fill();
  x.strokeStyle='rgba(120,130,145,.55)';x.setLineDash([5,4]);x.lineWidth=1.5;x.beginPath();x.roundRect?x.roundRect(X+13,Y+13,102,102,10):x.rect(X+13,Y+13,102,102);x.stroke();x.setLineDash([]);}
 const im=x.getImageData(0,0,w,h),d=im.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*7;d[i]+=n;d[i+1]+=n;d[i+2]+=n;}x.putImageData(im,0,0);},[1,1]);
// ceiling: vents and light frames
const ceilT=ctex(256,256,(x,w,h)=>{x.fillStyle='#cfd4db';x.fillRect(0,0,w,h);x.strokeStyle='#aab2bd';x.lineWidth=3;x.strokeRect(2,2,w-4,h-4);x.fillStyle='#9aa3ae';for(let i=0;i<9;i++)x.fillRect(40,60+i*14,176,5);x.fillStyle='#b8c0ca';[[14,14],[w-14,14],[14,h-14],[w-14,h-14]].forEach(([a,b])=>{x.beginPath();x.arc(a,b,4,0,7);x.fill();});},[1,1]);
// rubber floor with grip studs and wear
const floor2T=ctex(256,256,(x,w,h)=>{x.fillStyle='#3a3f48';x.fillRect(0,0,w,h);for(let i=0;i<16;i++)for(let j=0;j<16;j++){const cx=i*16+8+(j%2)*8,cy=j*16+8;x.fillStyle='#4c535e';x.beginPath();x.arc(cx%w,cy,3.2,0,7);x.fill();x.fillStyle='#2c3038';x.beginPath();x.arc(cx%w+1,cy+1,3.2,0,3.14);x.fill();}
 x.strokeStyle='#22262d';x.lineWidth=5;x.strokeRect(0,0,w,h);const im=x.getImageData(0,0,w,h),d=im.data;for(let i=0;i<d.length;i+=4){const n=(Math.random()-.5)*10;d[i]+=n;d[i+1]+=n;d[i+2]+=n;}x.putImageData(im,0,0);},[1,1]);
// exterior hull plating: panel lines, rivets, light grime
const hullT=ctex(512,512,(x,w,h)=>{x.fillStyle='#e8eaed';x.fillRect(0,0,w,h);const r=rng(9);
 for(let k=0;k<26;k++){const px=Math.floor(r()*8)*64,py=Math.floor(r()*8)*64,pw=64*(1+Math.floor(r()*3)),ph=64*(1+Math.floor(r()*2)),v=226+Math.floor(r()*22);x.fillStyle=`rgb(${v},${v+1},${v+3})`;x.fillRect(px,py,pw,ph);}
 x.strokeStyle='rgba(90,98,110,.75)';x.lineWidth=2;for(let i=0;i<=w;i+=128){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke();}for(let j=0;j<=h;j+=64){x.beginPath();x.moveTo(0,j);x.lineTo(w,j);x.stroke();}
 x.fillStyle='rgba(80,88,100,.6)';for(let i=0;i<=w;i+=128)for(let j=6;j<h;j+=12){x.beginPath();x.arc(i+5,j,1.3,0,7);x.fill();}
 for(let k=0;k<60;k++){const cx=r()*w,cy=r()*h,g=x.createLinearGradient(cx,cy,cx,cy+40+r()*80);g.addColorStop(0,'rgba(60,55,50,.07)');g.addColorStop(1,'rgba(60,55,50,0)');x.fillStyle=g;x.fillRect(cx,cy,3+r()*10,120);}
 x.fillStyle='rgba(40,44,52,.55)';for(let k=0;k<8;k++){const cx=Math.floor(r()*4)*128+20,cy=Math.floor(r()*8)*64+16;x.fillRect(cx,cy,26,10);}},[1,1]);
// the plating's seams and rivets as a normal map, so panels catch the light
const hullN=(()=>{const W=512,c=document.createElement('canvas');c.width=c.height=W;const x=c.getContext('2d'),H=new Float32Array(W*W);
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){let h=1;const di=i%128,dj=j%64;if(di<2||dj<2)h=0;else if(di<4||dj<4)h=.5;if(di>=4&&di<8&&(j%12)<3)h=1.4;H[j*W+i]=h;}
 const im=x.createImageData(W,W),d=im.data;for(let j=0;j<W;j++)for(let i=0;i<W;i++){const hx=H[j*W+((i+1)%W)]-H[j*W+((i-1+W)%W)],hy=H[((j+1)%W)*W+i]-H[((j-1+W)%W)*W+i];const n=new V3(-hx*1.6,-hy*1.6,1).normalize(),k=(j*W+i)*4;d[k]=(n.x*.5+.5)*255;d[k+1]=(n.y*.5+.5)*255;d[k+2]=(n.z*.5+.5)*255;d[k+3]=255;}
 x.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;KEEP.add(t);return t;})();
const winT=ctex(256,160,(x,w,h)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#5a4a36');g.addColorStop(.55,'#c9a878');g.addColorStop(1,'#8a6a48');x.fillStyle=g;x.fillRect(0,0,w,h);
 x.fillStyle='rgba(255,236,200,.55)';x.fillRect(0,8,w,14);x.fillStyle='rgba(30,26,22,.55)';for(const sx of[40,150]){x.fillRect(sx,70,36,90);x.beginPath();x.arc(sx+18,62,16,0,7);x.fill();}
 x.fillStyle='#1d2129';x.fillRect(w/2-4,0,8,h);x.fillRect(0,0,w,6);x.fillRect(0,h-6,w,6);});
const heatT=ctex(256,64,(x,w,h)=>{const g=x.createLinearGradient(0,0,w,0);g.addColorStop(0,'#8a8e96');g.addColorStop(.45,'#7a6a5a');g.addColorStop(.7,'#5a4a7a');g.addColorStop(1,'#3a3a5a');x.fillStyle=g;x.fillRect(0,0,w,h);
 x.strokeStyle='rgba(20,20,30,.35)';for(let i=0;i<w;i+=8){x.beginPath();x.moveTo(0,i/4);x.lineTo(w,i/4);x.stroke();}});
const airSignT=ctex(256,64,(x,w,h)=>{x.fillStyle='#1d2129';x.fillRect(0,0,w,h);x.fillStyle='#ffb020';x.font='700 38px sans-serif';x.textAlign='center';x.fillText('AIRLOCK',w/2,46);});
const hazT=ctex(128,32,(x,w,h)=>{x.fillStyle='#f0c020';x.fillRect(0,0,w,h);x.fillStyle='#1d2129';for(let i=-2;i<10;i++){x.beginPath();x.moveTo(i*16,h);x.lineTo(i*16+10,h);x.lineTo(i*16+26,0);x.lineTo(i*16+16,0);x.fill();}},[1,1]);
// soft studio environment for reflections on metal, glass and visors
const envT=ctex(256,128,(x,w,h)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#5a6a86');g.addColorStop(.42,'#c9d6e6');g.addColorStop(.5,'#f4f2ea');g.addColorStop(.56,'#6e6458');g.addColorStop(1,'#1a1816');x.fillStyle=g;x.fillRect(0,0,w,h);x.fillStyle='rgba(255,255,255,.9)';x.beginPath();x.ellipse(w*.3,h*.22,18,10,0,0,7);x.fill();});
envT.mapping=THREE.EquirectangularReflectionMapping;envT.encoding=THREE.sRGBEncoding;
// woven fabric: a fine basket weave, so suits and seats look like cloth instead of stone
const fabricN=ctex(128,128,(x,w,h)=>{const im=x.createImageData(w,h),d=im.data,P=4,hgt=(i,j)=>{const u=((i%w)+w)%w,v=((j%h)+h)%h,cu=Math.floor(u/P),cv=Math.floor(v/P),fu=(u%P)/P,fv=(v%P)/P;return(cu+cv)%2?Math.sin(fu*Math.PI)*.8+Math.sin(fv*Math.PI*2)*.1:Math.sin(fv*Math.PI)*.8+Math.sin(fu*Math.PI*2)*.1;};
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const nx=(hgt(i-1,j)-hgt(i+1,j))*1.2,nz=(hgt(i,j-1)-hgt(i,j+1))*1.2,l=Math.hypot(nx,nz,1),o=(j*w+i)*4;d[o]=(nx/l*.5+.5)*255;d[o+1]=(nz/l*.5+.5)*255;d[o+2]=(1/l*.5+.5)*255;d[o+3]=255;}x.putImageData(im,0,0);},[1,1]);

/* ---------- materials ---------- */
const std=(color,o)=>new THREE.MeshStandardMaterial(Object.assign({color,roughness:.6,metalness:.1},o||{}));
const M={
 hull:std(0xffffff,{map:panelT,roughness:.85,metalness:.05}),
 trim:std(0x2b303a,{metalness:.35}),
 floor:std(0xffffff,{map:floorT,roughness:.8,metalness:.2}),
 acc:std(0xff5a1f,{roughness:.5}),
 glass:new THREE.MeshBasicMaterial({color:0xa8d8ff,transparent:true,opacity:.07,side:THREE.DoubleSide,depthWrite:false}),
 lamp:new THREE.MeshBasicMaterial({color:0xfff7ea}),
 blue:std(0x3e6fb4,{roughness:.9}),
 locker:std(0x5d7f9f,{metalness:.3,roughness:.5}),
 crate:std(0xd8a23e,{roughness:.7}),
 seat:std(0x22262e,{roughness:.85}),
 leaf:std(0x3f8a3a,{roughness:.8,flatShading:true}),
 engine:new THREE.MeshBasicMaterial({color:0x7fdcff}),
 screen:new THREE.MeshBasicMaterial({map:screenT,toneMapped:false}),
 sign:new THREE.MeshBasicMaterial({map:signT}),
 name:new THREE.MeshBasicMaterial({map:nameT,transparent:true}),
 airSign:new THREE.MeshBasicMaterial({map:airSignT}),
};
const glowSprite=(col,op,s)=>{const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:col,transparent:true,opacity:op==null?1:op,blending:THREE.AdditiveBlending,depthWrite:false}));if(s)sp.scale.set(s,s,1);return sp;};

/* ---------- galaxies and planets ---------- */
// t: planet texture [kind, colour1, colour2, colour3, seed, frequency]. b: how the surface is built.
const E=(day,fog,fogDay,fogSet,sunC,sunI,setC,amb,ambN,nightL,atm)=>({day,fog,fogDay,fogSet,sunC,sunI,setC,amb,ambN,nightL,atm});
const GALS=[
 {name:'Milky Way',star:'the Sun',sun:0xfff4e0,glow:0xffd9a0,sunDir:[.82,.12,.56],bh:[-40000,25000,60000],arr:'earth',
  sky:{n:[.3,1,.5],c:[-.75,.1,-.65],band:[.42,.47,.62],core:[1,.82,.62],nA:[.75,.18,.32],nB:[.18,.38,.85],seed:0,og:[[.2,.35,-.9,.05],[-.6,-.2,.5,.02],[.7,.5,.3,.014]]},
  planets:[
  {k:'mercury',name:'Mercury',g:3.7,dot:'#8f857b',r:2440,p:[860000,140000,520000],t:[7,0x9a8f84,0x5e5650,0,11,1],desc:'Scorched grey craters and a Sun three times bigger than at home.',b:'alien',
   o:{seed:101,amp:30,f:1.2,crat:[220,52],col:{low:0x6e665e,high:0x9a9188,rock:0x57504a},rk:[0x847b72,700,2],sky:{zen:0,hor:0,aDay:.45,aNight:0,haze:0,gk:1.2,disk:1.6},
    e:E([300,.15,.3],null,0,0,0xffffff,1.9,0xffffff,[0x9a9088,0x2a2622,.45],[0x404a60,0x0c0c10,.16],[0x9ab4ff,.18],0)}},
  {k:'venus',name:'Venus',g:8.87,dot:'#d9bd7a',r:6050,p:[440000,30000,400000],t:[8,0xe8d29a,0xc9a86a,0xf6e6be,1.6,19],atm:0xffe0a0,ak:.8,desc:'The ground would crush and cook you, so you dock at a floating city 55 km up where the air feels like home.',b:'station',
   o:{deck:0xb8b0a0,acc:0xff8a3a,lo:[0xf2d6a0,0xa07a48],hi:[0xfff0c8,0xb89060],puff:[[.98,.9,.68],[.92,.78,.52],[.85,.68,.45],[1,.95,.8]],sky:{zen:0xc89a50,hor:0xf8e0a8,setc:0xe07a30,glow:0xfff0c0,aDay:1,aNight:.12,disk:.9},
    e:E([600,.05,.2],[60,1100],0xf0d49a,0xc07040,0xffe8c0,.8,0xff9a50,[0xffe0a8,0x8a6030,.9],[0x604a50,0x140c08,.2],[0xffd0a0,.14],1)}},
  {k:'earth',name:'Earth',g:9.81,dot:'#4f8f4a',r:6000,p:[0,0,0],t:[0],atm:0x5aa0ff,ak:.9,clouds:1,desc:'Forests, beaches and an ocean you can swim in. Your normal weight.',b:'earth'},
  {k:'moon',name:'The Moon',g:1.62,dot:'#b7b9bd',r:1740,p:[30000,2500,-22000],t:[1],desc:'Grey dust, deep craters and Earth hanging in a black sky.',b:'moon'},
  {k:'mars',name:'Mars',g:3.71,dot:'#c4693b',r:3400,p:[-110000,-9000,-80000],t:[2],atm:0xff9a66,ak:.45,desc:'Rust-red dunes, mesas and blue sunsets.',b:'mars'},
  {k:'jupiter',name:'Jupiter',g:24.79,dot:'#d39a62',r:36000,p:[150000,12000,-170000],t:[3],atm:0xffd7a8,ak:.5,desc:'No solid ground, so you land on a floating cloud-top station. Two and a half times your weight.',b:'station',
   o:{deck:0x8a9099,acc:0xff5a1f,lo:[0xf0c898,0x8a5030],hi:[0xffe0b8,0x9a6a48],puff:[[.95,.88,.74],[.88,.62,.4],[.7,.45,.3],[.97,.93,.85]],sky:{zen:0x6b4024,hor:0xe2a86a,setc:0xc05a30,glow:0xffd9a0,aDay:1,aNight:.1},storm:1,
    e:E([240,.1,.2],[40,900],0xd49a62,0x9a4a30,0xffd2a0,.7,0xff8a50,[0xf2b878,0x6a3a1c,.85],[0x604060,0x100808,.18],[0xffc090,.12],1)}},
  {k:'io',name:'Io',g:1.8,dot:'#e2cf5a',r:1820,p:[198000,6000,-120000],t:[7,0xe6d36a,0x9a5a22,0xf4f0c0,23,1],desc:'Yellow sulphur plains and glowing lava lakes. The most volcanic place in the Solar System.',b:'alien',
   o:{seed:107,amp:26,f:1,crat:[30,20],sea:-5,liq:'lava',col:{low:0xc8b04a,high:0xe8dc7a,rock:0x6a4a2a,beach:0x3a2a1a},rk:[0x8a6a32,500,2],sky:{zen:0,hor:0,aDay:.4,aNight:0,haze:0,gk:.5,disk:.3},bodies:[['jupiter',1800,[.4,.38,-1],4200,0]],
    e:E([360,.2,.6],null,0,0,0xfff4e0,1.2,0xfff4e0,[0xd8c890,0x3a2a10,.5],[0xd8a060,0x180c04,.22],[0xffd8a0,.3],0)}},
  {k:'europa',name:'Europa',g:1.31,dot:'#e6dccb',r:1560,p:[96000,16000,-146000],t:[4],desc:'Cracked ice plains under a giant Jupiter.',b:'europa'},
  {k:'saturn',name:'Saturn',g:10.44,dot:'#e4cf9a',r:30000,p:[-260000,45000,280000],t:[5],atm:0xffe6b8,ak:.35,rings:1,desc:'A cloud-top station under Saturn’s huge rings, which fill half the sky.',b:'station',
   o:{deck:0x9aa0a8,acc:0xf0c020,lo:[0xf6e0b0,0xa08a60],hi:[0xfff4d8,0xb0a080],puff:[[.97,.92,.78],[.9,.82,.62],[.8,.72,.52],[1,.97,.88]],sky:{zen:0x8a7a5a,hor:0xf0dcb0,setc:0xd08a50,glow:0xfff0d0,aDay:1,aNight:.08},rings:[0xe8d8b0,.35],
    e:E([300,.15,.4],[50,1100],0xe8d4a8,0xb07a50,0xfff0d8,.8,0xffa060,[0xf8e4c0,0x7a6440,.85],[0x505070,0x0c0c10,.18],[0xd8e0ff,.14],1)}},
  {k:'titan',name:'Titan',g:1.35,dot:'#d89a48',r:2575,p:[-200000,37000,250000],t:[8,0xd8a050,0xb88030,0xe8b868,1.2,7],atm:0xffb060,ak:1,desc:'Orange haze, dark methane lakes you can swim in, and Saturn glowing through the smog.',b:'alien',
   o:{seed:113,amp:22,f:.8,sea:-3,liq:'methane',liqC:[0x4a3a20,0x1a1408],col:{low:0x6a4a28,high:0x9a7040,rock:0x4a3420,beach:0x8a6a40},rk:[0x5a4024,400,1.6],sky:{zen:0x9a6a28,hor:0xe0a050,setc:0xa04a20,glow:0xffc070,aDay:1,aNight:.06,disk:.25,haze:1},cloud:[500,.45,0xf0b060,0x8a5a20,.7],
    bodies:[['saturn',900,[-.5,.3,-1],4200,0]],e:E([400,.1,.1],[30,700],0xc08040,0x804020,0xffc080,.55,0xff8040,[0xe0a060,0x4a3018,.9],[0x403040,0x0c0804,.2],[0xffb070,.12],1)}},
  {k:'uranus',name:'Uranus',g:8.69,dot:'#9fdde4',r:25000,p:[-460000,-60000,-180000],t:[8,0xa6e4ea,0x8ccfd8,0xc4f2f4,1.1,23],atm:0xaef0ff,ak:.6,rings:2,desc:'A pale blue-green ice giant tipped on its side. You land on a hovering platform.',b:'station',
   o:{deck:0xa8b0b8,acc:0x2fd5d0,lo:[0xc8f4f8,0x5a9aa8],hi:[0xe8ffff,0x7ab0b8],puff:[[.8,.95,.97],[.65,.88,.92],[.55,.78,.85],[.9,1,1]],sky:{zen:0x3a8a9a,hor:0xb8eef0,setc:0x6ab0d0,glow:0xe0ffff,aDay:1,aNight:.08,disk:.15},
    e:E([500,.9,.3],[60,1200],0xa8e0e8,0x5a90b0,0xf0ffff,.6,0xa0d8ff,[0xc0f0f8,0x3a6a78,.85],[0x405880,0x080c10,.2],[0xc0e0ff,.14],1)}},
  {k:'neptune',name:'Neptune',g:11.15,dot:'#3f63d6',r:24500,p:[380000,-90000,460000],t:[8,0x3a62d8,0x2a3e98,0x7a9cf4,2.2,29],atm:0x6a9aff,ak:.6,desc:'Deep blue storms and the fastest winds in the Solar System, seen from a storm-proof station.',b:'station',
   o:{deck:0x8a929e,acc:0x2f9bff,lo:[0x6a8ae8,0x1a2a6a],hi:[0xa8c0ff,0x3a4a8a],puff:[[.5,.6,.95],[.35,.45,.85],[.25,.32,.7],[.75,.82,1]],sky:{zen:0x0a1a5a,hor:0x5a7ad8,setc:0x3a3a9a,glow:0xc0d0ff,aDay:1,aNight:.1,disk:.12},storm:1,
    e:E([360,.4,.5],[40,900],0x4a64c0,0x2a2a7a,0xe0e8ff,.5,0x9ab0ff,[0x8aa0f0,0x1a2050,.9],[0x303a80,0x06081a,.22],[0xa0b0ff,.14],1)}},
  {k:'pluto',name:'Pluto',g:.62,dot:'#d9c6ad',r:1190,p:[-120000,140000,620000],t:[11,0xe8dccb,0x9a6a4a,0,31,1],desc:'Nitrogen ice plains, frozen mountains and huge jumps. Charon fills the sky.',b:'alien',
   o:{seed:131,amp:34,f:.9,ridge:20,crat:[60,30],col:{low:0xe8e2d8,high:0xd8c4a8,rock:0x8a6a52,snow:0xf8f6f2,snowH:14},rk:[0xc8b8a0,500,2.2],sky:{zen:0x0a0c14,hor:0x2a3048,aDay:.5,aNight:0,haze:.3,gk:.3,disk:.08},bodies:[['moon',420,[.3,.32,-1],3900,0]],
    e:E([600,.3,.9],null,0,0,0xf4f0ff,.75,0xd0d8ff,[0xb8c0d8,0x302a26,.5],[0x405080,0x08080c,.2],[0xa8b8ff,.24],0)}},
  {k:'ganymede',name:'Ganymede',g:1.43,dot:'#9a9284',r:2630,p:[205000,20000,-215000],t:[11,0xa8a090,0x5e5448,0,233,1],desc:'The largest moon in the Solar System: grooved ice, old craters and Jupiter filling the sky.',b:'alien',
   o:{seed:233,amp:28,f:1,ridge:12,crat:[80,26],col:{low:0x6a6052,high:0x9a9284,rock:0x4a443c,snow:0xd8d4cc,snowH:12},rk:[0x7a7266,500,2],sky:{zen:0,hor:0,aDay:.45,aNight:0,haze:0,gk:.6,disk:.4},bodies:[['jupiter',2600,[.35,.42,-1],4200,0]],
    e:E([420,.2,.4],null,0,0,0xfff6ea,1.3,0xfff6ea,[0xa8a090,0x2a2622,.45],[0x404a60,0x0c0c10,.16],[0xb0b8ff,.2],0)}},
  {k:'callisto',name:'Callisto',g:1.24,dot:'#5a524a',r:2410,p:[90000,-14000,-240000],t:[7,0x5a5048,0x2e2824,0xd8d0c0,239,1],desc:'The most cratered world we know: dark ancient ground splashed with bright ice.',b:'alien',
   o:{seed:239,amp:20,f:1.2,crat:[260,40],col:{low:0x3e3832,high:0x5a524a,rock:0x2a2622,snow:0xcfc8bc,snowH:8},rk:[0x4a443e,600,2.2],sky:{zen:0,hor:0,aDay:.45,aNight:0,haze:0,gk:.8,disk:.5},bodies:[['jupiter',1500,[-.4,.35,-1],4200,0]],
    e:E([480,.2,.2],null,0,0,0xfff6ea,1.3,0xfff6ea,[0x8a8278,0x221e1a,.45],[0x404a60,0x0c0c10,.16],[0xb0b8ff,.2],0)}},
  {k:'enceladus',name:'Enceladus',g:.113,dot:'#f2f6fb',r:252,p:[-300000,52000,230000],t:[11,0xf8fbff,0xb8d4f0,0,241,1],desc:'Brilliant white ice with geysers spraying from blue tiger-stripe cracks. Jumps of 45 metres.',b:'alien',
   o:{seed:241,amp:18,f:1,ridge:8,col:{low:0xe8f0f8,high:0xffffff,rock:0x9ab8d8,snow:0xffffff,snowH:6},rk:[0xd8e4f0,300,1.8],flora:[{t:'crystal',n:90,c1:0xd8f0ff,c2:0xffffff,glow:.5}],sky:{zen:0,hor:0,aDay:.45,aNight:0,haze:0,gk:.4,disk:.25},bodies:[['saturn',3600,[-.3,.38,-1],4200,0]],
    e:E([400,.2,.6],null,0,0,0xfffaf0,1.2,0xfffaf0,[0xd8e4f4,0x4a5a6a,.55],[0x405880,0x080c14,.2],[0xc0e0ff,.24],0)}},
  {k:'triton',name:'Triton',g:.78,dot:'#e0c8c0',r:1350,p:[430000,-80000,420000],t:[11,0xe8d0c8,0x9a7a70,0,251,1],desc:'Pink nitrogen frost, “cantaloupe” hills and dark geyser plumes, with Neptune overhead.',b:'alien',
   o:{seed:251,amp:22,f:1.3,ridge:10,crat:[30,16],col:{low:0xd8c0b8,high:0xeedcd4,rock:0x8a6a62,snow:0xfaf2ee,snowH:10},rk:[0xb8a098,400,2],flora:[{t:'spire',n:40,c1:0x3a3034,c2:0xc8d8ff}],
    sky:{zen:0x0a0c18,hor:0x3a3a58,aDay:.55,aNight:0,haze:.3,gk:.4,disk:.06},bodies:[['neptune',2200,[.45,.35,-1],4200,0]],
    e:E([520,.3,.8],null,0,0,0xf4f0ff,.75,0xd0d8ff,[0xd8c4c0,0x302a2a,.5],[0x405080,0x08080c,.2],[0xa8b8ff,.24],0)}},
  {k:'ceres',name:'Ceres',g:.28,dot:'#6a6660',r:470,p:[40000,-30000,-200000],t:[7,0x6a6660,0x3a3834,0xf4f4f0,263,1],desc:'The dwarf planet of the asteroid belt: grey craters with glittering salt deposits.',b:'alien',
   o:{seed:263,amp:16,f:1.4,crat:[180,30],col:{low:0x4a4844,high:0x6a6660,rock:0x34322e},rk:[0x5a5650,500,2],flora:[{t:'crystal',n:40,c1:0xf8f8f0,c2:0xffffff,glow:.4}],sky:{zen:0,hor:0,aDay:.45,aNight:0,haze:0,gk:.8,disk:.35},
    e:E([360,.2,.3],null,0,0,0xfff6ea,1.3,0xfff6ea,[0x9a968e,0x2a2826,.45],[0x404a60,0x0c0c10,.16],[0xb0b8ff,.2],0)}},
 ]},
 {name:'Andromeda',star:'Vela',sun:0xdfe8ff,glow:0xa8c4ff,sunDir:[-.4,.25,.88],bh:[-60000,-30000,80000],arr:'veyra',
  sky:{n:[-.2,1,.3],c:[.6,-.1,.8],band:[.4,.44,.72],core:[1,.9,.75],nA:[.3,.6,.9],nB:[.85,.3,.6],seed:5.3,og:[[-.5,.3,.8,.09],[.6,-.4,.2,.025],[.1,.8,-.5,.018]]},
  planets:[
  {k:'veyra',name:'Veyra',g:8.6,dot:'#3fb2c8',r:5200,p:[0,0,0],t:[9,0x0a5a7a,0x8a6ad0,0xe0c8a8,43,.6],atm:0x7ad0ff,ak:.9,clouds:1,desc:'An ocean world of turquoise lagoons and violet forests, under two moons.',b:'alien',
   o:{seed:141,amp:22,f:1,island:[16,240,-12],sea:-10,liq:'water',liqC:[0x1aa8a8,0x05306a],col:{low:0x2e5a40,high:0x3e6a2a,rock:0x5a5468,beach:0xe8d8b8},flora:[{t:'blob',n:500,c1:0x8a4ad8,c2:0x4a2a7a},{t:'shroom',n:90,c1:0xd060ff,c2:0xf0d8ff,glow:.6}],rk:[0x8a8898,160,1.4],
    sky:{zen:0x3a7ae0,hor:0xc8e8ff,setc:0xff70a0,glow:0xf0f4ff,aDay:1,aNight:.05},cloud:[620,.55,0xffffff,0x8a96c0,.9],bodies:[['glacia',140,[-.6,.45,.4],3600,1],['pyra',70,[.5,.3,-.6],3800,1]],
    e:E([420,.35,-.2],[150,2600],0xc0e0ff,0xe08ab0,0xf4f8ff,1.05,0xff90b0,[0xd0e8ff,0x3a2a6a,.75],[0x40508a,0x080a14,.2],[0xa8c0ff,.3],1)}},
  {k:'pyra',name:'Pyra',g:11.2,dot:'#c2431a',r:3800,p:[70000,-8000,-50000],t:[10,0x2a1e1a,0xff5a10,0,43,1],atm:0xff6a30,ak:.6,desc:'Black basalt, rivers of lava and an ash-red sky. Don’t fall in.',b:'alien',
   o:{seed:151,amp:30,f:1.1,ridge:14,sea:-4,liq:'lava',col:{low:0x2a2422,high:0x3e3632,rock:0x1a1614,beach:0x4a2a1a},rk:[0x2a2624,700,2.4],flora:[{t:'spire',n:70,c1:0x1e1a18,c2:0xff6a20,glow:.9}],
    sky:{zen:0x2a0a06,hor:0xa04020,setc:0xff5020,glow:0xffa060,aDay:1,aNight:.15,disk:.5},cloud:[400,.5,0x6a3a2a,0x1a0a08,.8],
    e:E([300,.25,.4],[40,1300],0x8a3a20,0x601a10,0xffc8a0,.8,0xff7040,[0xd0704a,0x3a0a04,.75],[0x8a2a10,0x100404,.35],[0xff6a3a,.3],1)}},
  {k:'glacia',name:'Glacia',g:6.1,dot:'#cfe0f6',r:4600,p:[-90000,20000,-60000],t:[11,0xdde8f8,0x6a8ab8,0,47,1],desc:'Endless blue ice, glowing crystal spires and green auroras at night.',b:'alien',
   o:{seed:161,amp:36,f:.9,ridge:26,col:{low:0xcfe0f4,high:0xeef4fc,rock:0x7a9ac8,snow:0xffffff,snowH:10},rk:[0xb8d0f0,500,2.2],flora:[{t:'crystal',n:160,c1:0x8ad8ff,c2:0xc8f0ff,glow:.8}],
    sky:{zen:0x1a4a9a,hor:0xc8e4ff,setc:0xffa8c8,glow:0xf0f8ff,aDay:1,aNight:.05,aur:1},cloud:[700,.62,0xffffff,0x9ab0d0,.6],bodies:[['veyra',220,[.5,.35,.6],3800,1]],
    e:E([480,.5,.8],[150,2400],0xd8e8ff,0xffc0d8,0xf4f8ff,1.1,0xffb0c8,[0xd8e8ff,0x5a6a8a,.7],[0x3a5a8a,0x080c14,.24],[0xa0ffd0,.3],1)}},
  {k:'thal',name:'Thal',g:17.5,dot:'#3aa89f',r:30000,p:[180000,30000,140000],t:[8,0x2aa8a0,0x6a3aa8,0x9ae0d8,2.6,53],atm:0x7af0e0,ak:.6,desc:'A teal and violet gas giant. A sky station rides its storms.',b:'station',
   o:{deck:0x7a8a98,acc:0xc061ff,lo:[0x8ae0d0,0x3a2a6a],hi:[0xc0fff0,0x5a4a8a],puff:[[.55,.9,.85],[.45,.3,.75],[.35,.7,.7],[.8,1,.95]],sky:{zen:0x2a1a5a,hor:0x6ad8c8,setc:0xc060ff,glow:0xe0fff8,aDay:1,aNight:.12},storm:1,
    e:E([260,.2,.9],[40,900],0x5ab8b0,0x6a3a9a,0xe8fff8,.7,0xd090ff,[0xa0f0e0,0x3a2a5a,.85],[0x503a80,0x08061a,.22],[0xc0a0ff,.16],1)}},
  {k:'verdara',name:'Verdara',g:9.3,dot:'#2f9a5a',r:4800,p:[-20000,-25000,140000],t:[9,0x0a5a4a,0x2a8a2a,0xe0e8c8,83,.6],atm:0x8af0c0,ak:.8,clouds:1,desc:'A steamy jungle world of giant trees, palms and warm turquoise rivers.',b:'alien',
   o:{seed:271,amp:26,f:1,sea:-6,liq:'water',liqC:[0x2a9a8a,0x0a3a4a],col:{low:0x2a6a2a,high:0x3a7a2a,rock:0x4a5a3a,beach:0xd8c89a},flora:[{t:'blob',n:600,c1:0x2a9a3a,c2:0x3a2a1a},{t:'palm',n:160,c1:0x3a9a2a,c2:0x6a4a2a},{t:'shroom',n:40,c1:0xff7a3a,c2:0xffe0b0,glow:.3}],rk:[0x5a6a4a,200,1.6],
    sky:{zen:0x2a8a7a,hor:0xd0f0d8,setc:0xffa040,glow:0xfff8e0,aDay:1,aNight:.05},cloud:[600,.6,0xffffff,0x8aa090,.9],bodies:[['glacia',180,[.5,.4,.6],3800,1]],
    e:E([400,.3,.2],[110,2200],0xc8f0d8,0xe0a060,0xfff8e8,1.05,0xffa050,[0xd0f0d8,0x2a4a2a,.8],[0x2a4a5a,0x06100a,.22],[0xa0ffc0,.3],1)}},
 ]},
 {name:'Whirlpool',star:'Kesh',sun:0xffd2a0,glow:0xffa860,sunDir:[.6,.3,-.74],bh:[50000,40000,-90000],arr:'sahr',
  sky:{n:[.5,1,-.2],c:[-.3,.2,.9],band:[.5,.45,.6],core:[1,.75,.5],nA:[.9,.35,.2],nB:[.3,.8,.6],seed:9.1,og:[[.6,.4,-.7,.14],[-.7,.1,-.3,.03],[.2,-.6,.7,.02]]},
  planets:[
  {k:'sahr',name:'Sahr',g:7.2,dot:'#d9944f',r:4300,p:[0,0,0],t:[12,0xd89050,0x8a4a28,0xf0c088,59,1],atm:0xffb070,ak:.6,desc:'Rolling orange dunes, stone arches and a huge companion galaxy in the sky.',b:'alien',
   o:{seed:171,amp:18,f:.8,dune:7,ridge:10,col:{low:0xd08a48,high:0xe8b070,rock:0x8a4a2a},rk:[0x9a5a34,300,2.6],flora:[{t:'arch',n:14,c1:0x9a5430}],
    sky:{zen:0x4a7ab8,hor:0xf0c8a0,setc:0xff6a30,glow:0xffe0b0,aDay:1,aNight:.06,disk:.7},bodies:[['prism',160,[-.5,.4,.5],3700,1]],
    e:E([360,.3,.3],[90,2200],0xf0c090,0xd07040,0xffe4c0,1.1,0xff8040,[0xffd0a0,0x6a3a1a,.75],[0x4a4a80,0x0c0806,.2],[0xb0b8ff,.3],1)}},
  {k:'prism',name:'Prism',g:3.4,dot:'#9a6ad8',r:2900,p:[-60000,15000,70000],t:[11,0x8a5ad8,0x3a1a6a,0,61,1],desc:'Violet ground covered in giant glowing crystals. Low gravity and long jumps.',b:'alien',
   o:{seed:181,amp:26,f:1.1,crat:[40,30],col:{low:0x4a2a7a,high:0x7a5ab0,rock:0x2a1a4a},rk:[0x5a3a8a,300,2],flora:[{t:'crystal',n:260,c1:0xc070ff,c2:0x70f0ff,glow:1}],
    sky:{zen:0x1a0a3a,hor:0x8a5ac8,setc:0xff60c0,glow:0xf0d0ff,aDay:.9,aNight:.05,disk:.5},
    e:E([300,.2,.2],[100,2000],0x8a6ac8,0xc060c0,0xffe8d0,1,0xff80c0,[0xc0a0ff,0x2a1a4a,.7],[0x5a3a9a,0x0a0618,.3],[0xc0a0ff,.3],1)}},
  {k:'myco',name:'Myco',g:9.1,dot:'#3a9a7a',r:5000,p:[90000,-20000,60000],t:[9,0x6aa83a,0x2a8a7a,0x8a6ad0,61,.45],atm:0xa0ff80,ak:.8,clouds:1,desc:'Teal moss, giant glowing mushrooms and acid lakes. Swimming stings.',b:'alien',
   o:{seed:191,amp:24,f:1,sea:-3,liq:'acid',liqC:[0x8ae03a,0x2a5a10],col:{low:0x2a7a6a,high:0x4a9a7a,rock:0x3a4a4a,beach:0x8a8a5a},flora:[{t:'shroom',n:220,c1:0xe0f040,c2:0xfff8c0,glow:.8},{t:'blob',n:400,c1:0x1a8a7a,c2:0x0a4a3a}],rk:[0x4a5a5a,200,1.6],
    sky:{zen:0x4a9a6a,hor:0xd8f0a8,setc:0xffb040,glow:0xf8ffe0,aDay:1,aNight:.06},cloud:[600,.5,0xf0ffe0,0x7a9a70,.85],
    e:E([420,.4,.1],[80,1800],0xb8e0a0,0xd09a50,0xfff8e0,1,0xffb050,[0xc0f0c0,0x2a4a2a,.8],[0x2a5a5a,0x040c0a,.24],[0xa0ffd0,.3],1)}},
  {k:'oro',name:'Oro',g:22,dot:'#d8a83a',r:33000,p:[-200000,40000,-180000],t:[8,0xe0b040,0xa87020,0xf8e0a0,1.8,67],atm:0xffe080,ak:.5,rings:1,desc:'A golden ringed giant. Its sky station hangs above an ocean of amber clouds.',b:'station',
   o:{deck:0x9a8a70,acc:0xffc531,lo:[0xf8d890,0x8a6020],hi:[0xfff0c0,0xa08040],puff:[[1,.88,.55],[.9,.7,.35],[.75,.55,.25],[1,.95,.75]],sky:{zen:0x8a5a1a,hor:0xf8d890,setc:0xff7030,glow:0xfff0c0,aDay:1,aNight:.1},rings:[0xf0d090,.4],
    e:E([280,.2,.7],[40,950],0xe0b060,0xa05020,0xfff0c8,.8,0xff9040,[0xffe0a0,0x7a5020,.85],[0x604a30,0x100c04,.2],[0xffd090,.14],1)}},
  {k:'tessar',name:'Tessar',g:6.4,dot:'#d0a050',r:4100,p:[-20000,30000,-120000],t:[12,0xc89048,0x5a3418,0xf0c070,87,1],atm:0xffd090,ak:.6,desc:'Amber plains, towering stone spires and the golden giant Oro hanging in the sky.',b:'alien',
   o:{seed:281,amp:20,f:.9,dune:4,ridge:8,col:{low:0xb08040,high:0xd8b060,rock:0x6a4a30},rk:[0x8a6a48,300,2.2],flora:[{t:'spire',n:60,c1:0x6a4a3a,c2:0xffb060},{t:'arch',n:10,c1:0x8a5a3a}],
    sky:{zen:0x5a7ab8,hor:0xf8d8a8,setc:0xff7a30,glow:0xfff0c8,aDay:1,aNight:.05,disk:.8},bodies:[['oro',700,[-.4,.45,.6],3900,1]],
    e:E([520,.3,.5],[100,2200],0xf0d0a0,0xd08040,0xfff0d0,1.05,0xff9040,[0xffe0b0,0x5a3a1a,.75],[0x4a4a80,0x0c0806,.2],[0xffc890,.28],1)}},
 ]},
 {name:'Sombrero',star:'Ruby',sun:0xff9a70,glow:0xff6a40,sunDir:[-.7,.2,-.68],bh:[30000,-50000,90000],arr:'nyx',
  sky:{n:[0,1,.1],c:[.9,0,.4],band:[.55,.5,.45],core:[1,.85,.6],nA:[.6,.2,.15],nB:[.4,.4,.8],seed:13.7,og:[[.3,-.2,-.9,.06],[-.8,.4,.4,.035],[.5,.7,.5,.02]]},
  planets:[
  {k:'nyx',name:'Nyx',g:2.6,dot:'#4c4a63',r:3000,p:[0,0,0],t:[7,0x4a4a5a,0x2a2a38,0x6a80ff,71,1],desc:'A dim world lit by a red sun and fields of glowing blue fungus.',b:'alien',
   o:{seed:201,amp:28,f:1,crat:[60,34],col:{low:0x3a3a48,high:0x5a5a6a,rock:0x2a2a34},rk:[0x4a4a58,500,2],flora:[{t:'shroom',n:260,c1:0x3a8aff,c2:0xa0e0ff,glow:1},{t:'crystal',n:60,c1:0x5a70ff,c2:0xa0b0ff,glow:.8}],
    sky:{zen:0x0a0814,hor:0x3a2030,setc:0xff4a30,glow:0xff9070,aDay:.7,aNight:0,disk:1.2,haze:.4},
    e:E([360,.2,1.2],[120,2200],0x3a2a3a,0x4a2020,0xffb090,.9,0xff6040,[0x8a6a8a,0x1a1420,.5],[0x2a3a8a,0x04060c,.3],[0x6a8aff,.34],0)}},
  {k:'aqua',name:'Aqua',g:9.5,dot:'#2a5ab8',r:6200,p:[80000,10000,-70000],t:[9,0x0a3a8a,0x8a9a5a,0xd8d0b0,73,.72],atm:0x6aa0ff,ak:.9,clouds:1,desc:'Almost all ocean. Your ship lands on one of the few sandy islands.',b:'alien',
   o:{seed:211,amp:16,f:.9,island:[14,170,-16],sea:-9,liq:'water',liqC:[0x2ad0c0,0x022a6a],col:{low:0x5a8a3a,high:0x7a9a4a,rock:0x6a6a60,beach:0xf2e2b8},flora:[{t:'palm',n:120,c1:0x3a8a2a,c2:0x7a5a3a}],rk:[0x8a8a80,90,1.4],
    sky:{zen:0x3a6ad0,hor:0xd0e4ff,setc:0xff5a3a,glow:0xffe0d0,aDay:1,aNight:.05,disk:1.4},cloud:[650,.55,0xffffff,0x8a96a8,.9],
    e:E([400,.3,.6],[150,2800],0xc8dcff,0xe07a60,0xffe0d0,1,0xff7050,[0xd0e4ff,0x3a5a3a,.75],[0x30407a,0x080a10,.2],[0x9ab4ff,.3],1)}},
  {k:'boreal',name:'Boreal',g:8,dot:'#cfe0e8',r:5600,p:[-100000,-15000,-40000],t:[9,0x1a4a6a,0xe8eef4,0xffffff,79,.48],atm:0x9ac8ff,ak:.8,clouds:1,desc:'Snowy pine forests, frozen lakes and dancing auroras.',b:'alien',
   o:{seed:221,amp:34,f:.9,ridge:16,col:{low:0xe8eef6,high:0xf4f8fc,rock:0x6a7080,snow:0xffffff,snowH:16},flora:[{t:'pine',n:700,c1:0x1a3a2a,c2:0xe8f0f4}],rk:[0x8a90a0,200,1.8],
    sky:{zen:0x2a4a8a,hor:0xd8e4f4,setc:0xff8a6a,glow:0xfff0e0,aDay:1,aNight:.05,aur:1},cloud:[650,.6,0xffffff,0x9aa4b8,.85],
    e:E([420,.4,.4],[120,2200],0xd8e4f4,0xffb090,0xfff0e0,1,0xff9060,[0xe0ecff,0x6a7080,.75],[0x3a5a8a,0x080c14,.26],[0x90ffc0,.32],1)}},
  {k:'kora',name:'Kora',g:7.8,dot:'#b8482a',r:4400,p:[40000,25000,110000],t:[12,0xb8482a,0x6a2418,0xe89060,89,1],atm:0xff8a60,ak:.5,desc:'Deep canyons of striped red rock under a crimson sun. Climb, fly or drive the rim.',b:'alien',
   o:{seed:291,amp:60,f:.8,ridge:30,col:{low:0x9a3a22,high:0xc8603a,rock:0x6a2414},rk:[0x8a3a22,500,2.4],flora:[{t:'arch',n:12,c1:0xa04a2a}],
    sky:{zen:0x3a1a2a,hor:0xd08060,setc:0xff4020,glow:0xffa080,aDay:.9,aNight:.04,disk:1.1},
    e:E([380,.3,.6],[120,2200],0xc07050,0x803020,0xffc0a0,.95,0xff6040,[0xe0a080,0x3a1410,.7],[0x5a2a4a,0x0c0408,.24],[0xff8a60,.28],1)}},
 ]},
];
// every planet by key, with its galaxy
const PLAN={};GALS.forEach((G0,gi)=>G0.planets.forEach(P=>{P.gi=gi;P.p=new V3(...P.p);P.atm=P.atm||0;P.ak=P.ak||0;PLAN[P.k]=P;}));
const ORBIT={k:'orbit',name:'Space',g:0,dot:'#141a2a',desc:'Fly the ship yourself, or open the airlock and float outside.'};
const dest=k=>k==='orbit'?ORBIT:PLAN[k]||ORBIT;
const LANDABLE=Object.keys(PLAN);
/* ---------- ship ---------- */
const ship=new THREE.Group();scene.add(ship);
const shipCols=[];
padT.repeat.set(.8,.8);ceilT.repeat.set(.5,.5);
const SM={
 wall:std(0xffffff,{map:padT,roughness:.92,metalness:0}),
 ceil:std(0xffffff,{map:ceilT,roughness:.8,metalness:.05}),
 floor:std(0xffffff,{map:floor2T,roughness:.85,metalness:.1}),
 trim:std(0x2b303a,{metalness:.55,roughness:.38,envMap:envT,envMapIntensity:.6}),
 acc:std(0xff5a1f,{roughness:.42,metalness:.1}),
 ext:std(0xf2f3f5,{map:hullT,normalMap:hullN,normalScale:new THREE.Vector2(.6,.6),roughness:.4,metalness:.3,envMap:envT,envMapIntensity:.85}),
 glass:std(0x0c1622,{roughness:.06,metalness:.9,envMap:envT,envMapIntensity:1.3}),
 metal:std(0xb8bec8,{metalness:.85,roughness:.28,envMap:envT,envMapIntensity:1}),
 haz:std(0xffffff,{map:hazT,roughness:.6}),
 belly:std(0x3a3f48,{map:hullT,normalMap:hullN,normalScale:new THREE.Vector2(.6,.6),roughness:.5,metalness:.35,envMap:envT,envMapIntensity:.7}),
 winLit:std(0x111824,{emissive:0xffffff,emissiveMap:winT,emissiveIntensity:1,roughness:.08,metalness:.7,envMap:envT,envMapIntensity:1.2}),
 heat:std(0xffffff,{map:heatT,roughness:.32,metalness:.85,envMap:envT,envMapIntensity:1}),
 lamp:new THREE.MeshBasicMaterial({color:0xfff2e2}),
 led:new THREE.MeshBasicMaterial({color:0xfff2e2}),
 seat:std(0x22262e,{roughness:.9,normalMap:fabricN,normalScale:new THREE.Vector2(.5,.5)}),
 blue:std(0x3e6fb4,{roughness:.92,normalMap:fabricN}),
 locker:std(0x5d7f9f,{metalness:.4,roughness:.45,envMap:envT,envMapIntensity:.5}),
};
function R(x0,x1,y0,y1,z0,z1,mat,col,par){const m=new THREE.Mesh(wuv(new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0),1),mat);m.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);(par||ship).add(m);if(col){const b=box(x0,y0,z0,x1,y1,z1);shipCols.push(b);m.userData.col=b;}return m;}
function plane(w,h,mat,x,y,z,ry,rx,par){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.set(rx||0,ry||0,0,'YXZ');(par||ship).add(m);return m;}
function cyl(rt,rb,h,mat,x,y,z,rx,rz,seg,par){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg||16),mat);m.position.set(x,y,z);m.rotation.set(rx||0,0,rz||0);(par||ship).add(m);return m;}
function sph(r,mat,x,y,z,par,sx,sy,sz){const m=new THREE.Mesh(new THREE.SphereGeometry(r,18,12),mat);m.position.set(x,y,z);if(sx)m.scale.set(sx,sy,sz);(par||ship).add(m);return m;}

/* cabin shell: 6 m wide, 3 m tall, 16 m long */
R(-3.0,3.0,1.3,1.5,-8.2,8.2,SM.floor,1);
R(-3.0,3.0,4.5,4.7,-8.2,8.2,SM.ceil,1);
R(-2.6,2.6,1.0,1.3,-7,7,SM.trim,1);
shipCols.push(box(-3.2,4.5,-8.2,3.2,5.15,8.2),box(-3.2,.85,-8.2,3.2,1.5,8.2));
for(const s of[-1,1]){
 const x0=s<0?-3.2:3.0,x1=s<0?-3.0:3.2;
 R(x0,x1,1.5,2.5,-8.2,8.2,SM.wall);R(x0,x1,3.7,4.5,-8.2,8.2,SM.wall);
 R(x0,x1,2.5,3.7,-8.2,-5,SM.wall);R(x0,x1,2.5,3.7,-3,1,SM.wall);R(x0,x1,2.5,3.7,3,8.2,SM.wall);
 shipCols.push(box(s<0?-3.85:3.0,.85,-8.2,s<0?-3.0:3.85,5.15,8.2));
 for(const zc of[-4,2]){plane(2,1.2,M.glass,s*3.1,3.1,zc,PI/2);
  const xi=s*2.99;R(xi-.03,xi+.03,2.42,2.52,zc-1.08,zc+1.08,SM.trim);R(xi-.03,xi+.03,3.68,3.78,zc-1.08,zc+1.08,SM.trim);R(xi-.03,xi+.03,2.42,3.78,zc-1.08,zc-.98,SM.trim);R(xi-.03,xi+.03,2.42,3.78,zc+.98,zc+1.08,SM.trim);}
 // angled ceiling corners make the cabin feel rounder
 const ch=R(-.39,.39,-.025,.025,-7.9,7.9,SM.wall);ch.position.set(s*2.7,4.25,0);ch.rotation.z=-s*.695;
 // skirting with a light strip
 R(s<0?-3.0:2.86,s<0?-2.86:3.0,1.5,1.62,-7.9,7.9,SM.trim);R(s<0?-2.87:2.86,s<0?-2.86:2.87,1.63,1.66,-7.8,7.8,SM.led);
}
// arched ribs
for(const z of[-6.4,-1,3.5,7.4]){R(-2.4,2.4,4.36,4.5,z-.07,z+.07,SM.trim);
 for(const s of[-1,1]){const rb=R(-.4,.4,-.06,.06,z-.07,z+.07,SM.trim);rb.position.set(s*2.68,4.22,z);rb.rotation.z=-s*.695;if(z!==7.4)R(s<0?-3.0:2.92,s<0?-2.92:3.0,1.6,4.0,z-.07,z+.07,SM.trim);}}
// front wall + cockpit window
R(-3.2,3.2,1.5,2.3,-8.2,-8,SM.wall);R(-3.2,3.2,4.1,4.5,-8.2,-8,SM.wall);R(-3.2,-2.2,2.3,4.1,-8.2,-8,SM.wall);R(2.2,3.2,2.3,4.1,-8.2,-8,SM.wall);
R(-.05,.05,2.3,4.1,-8.15,-8.05,SM.trim);
shipCols.push(box(-3.2,1.3,-8.2,3.2,4.7,-8));
plane(4.4,1.8,M.glass,0,3.2,-8.1,0);
// rear wall with the airlock
R(-3.2,-.8,1.5,4.5,8,8.2,SM.wall,1);R(.8,3.2,1.5,4.5,8,8.2,SM.wall,1);R(-.8,.8,3.9,4.5,8,8.2,SM.wall,1);
R(-.97,-.8,1.5,3.95,7.94,8.24,SM.haz);R(.8,.97,1.5,3.95,7.94,8.24,SM.haz);R(-.97,.97,3.9,4.04,7.94,8.24,SM.haz);
const doorCol=box(-.8,1.5,7.95,.8,3.9,8.35);shipCols.push(doorCol);
const signT2=ctex(256,64,(x,w,h)=>{x.fillStyle='#1d2129';x.fillRect(0,0,w,h);x.fillStyle='#f0c020';x.fillRect(0,0,10,h);x.fillRect(w-10,0,10,h);x.fillStyle='#fff';x.font='700 34px sans-serif';x.textAlign='center';x.fillText('Airlock',w/2,45);});
plane(1.4,.35,new THREE.MeshBasicMaterial({map:signT2}),0,4.25,7.97,PI);
{const pn=R(1.2,1.6,2.6,3.2,7.92,7.98,SM.trim);const b=new THREE.Mesh(new THREE.CircleGeometry(.08,16),new THREE.MeshBasicMaterial({color:0x3ccf6e}));b.position.set(1.4,2.95,7.91);b.rotation.y=PI;ship.add(b);ship.userData.doorLamp=b;}
const hatch=new THREE.Group();hatch.position.set(0,1.5,8.2);ship.add(hatch);
{const hm=new THREE.Mesh(wuv(new THREE.BoxGeometry(1.6,.12,3.2),1),[SM.ext,SM.ext,SM.floor,SM.ext,SM.ext,SM.ext]);hm.position.set(0,-.06,1.6);hatch.add(hm);
 for(const s of[-1,1]){const r=new THREE.Mesh(new THREE.BoxGeometry(.06,.1,3.2),SM.haz);r.position.set(s*.77,.03,1.6);hatch.add(r);}}

/* cockpit */
R(-2.6,2.6,1.5,2.4,-8,-6.9,SM.trim);
shipCols.push(box(-3,1.5,-8.2,3,4.5,-6.9));
plane(3.6,1.05,M.screen,0,2.72,-7.55,0,-.55);
const graphT=ctex(256,160,(x,w,h)=>{x.fillStyle='#061420';x.fillRect(0,0,w,h);x.strokeStyle='rgba(111,227,255,.25)';for(let i=0;i<w;i+=32){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke();}
 x.strokeStyle='#7cff9a';x.lineWidth=3;x.beginPath();for(let i=0;i<w;i+=4)x.lineTo(i,90+Math.sin(i*.06)*30+Math.sin(i*.17)*10);x.stroke();x.fillStyle='#ffd27a';x.font='700 22px sans-serif';x.fillText('ENGINES OK',14,30);x.fillStyle='#6fe3ff';x.fillRect(14,130,160,10);});
for(const s of[-1,1])plane(.9,.62,new THREE.MeshBasicMaterial({map:graphT,toneMapped:false}),s*2.25,2.75,-7.45,-s*.5,-.45);
R(-2.55,-1.9,2.4,2.46,-7.6,-7.0,SM.acc);R(1.9,2.55,2.4,2.46,-7.6,-7.0,SM.blue);
for(let i=0;i<8;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(.12,.04,.08),new THREE.MeshBasicMaterial({color:[0xff5a1f,0x6fe3ff,0xffd27a,0x7cff9a][i%4]}));b.position.set(-1.7+i*.48,2.43,-7.05);ship.add(b);}
const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0x6fe3ff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));halo.position.set(0,2.75,-7.3);halo.scale.set(2.6,1.2,1);ship.add(halo);
// overhead switch panel and the pilot's flight stick
R(-1.6,1.6,4.3,4.5,-7.9,-6.6,SM.trim);for(let i=0;i<10;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(.06,.03,.1),new THREE.MeshBasicMaterial({color:i%3?0xffd27a:0x7cff9a}));b.position.set(-1.3+i*.29,4.29,-7.2);ship.add(b);}
cyl(.035,.05,.55,SM.trim,-1.2,1.78,-6.45);sph(.06,SM.acc,-1.2,2.08,-6.45);
for(const s of[-1,1]){const x=s*1.2;
 R(x-.36,x+.36,1.5,1.82,-6.1,-5.4,SM.trim,1);R(x-.34,x+.34,1.82,1.98,-6.12,-5.38,SM.seat);
 const bk=R(x-.34,x+.34,0,1.0,-.08,.08,SM.seat);bk.position.set(x,2.48,-5.33);bk.rotation.x=-.12;shipCols.push(box(x-.35,1.98,-5.45,x+.35,3.0,-5.2));
 R(x-.2,x+.2,3.02,3.28,-5.36,-5.22,SM.seat);R(x-.35,x+.35,2.95,3.0,-5.38,-5.24,SM.acc);
 for(const t of[-1,1])R(x+t*.36-.04,x+t*.36+.04,1.95,2.2,-6.0,-5.5,SM.trim);}
const SEAT=new V3(-1.2,1.5,-5.3);

/* lighting */
R(-1.4,-1.0,4.44,4.5,-7,7,SM.lamp);R(1.0,1.4,4.44,4.5,-7,7,SM.lamp);
for(const s of[-1,1])cyl(.03,.03,13,SM.metal,s*2.55,4.05,.5,PI/2,0,8);
const shipLights=[];for(const z of[-4,3.5]){const p=new THREE.PointLight(0xfff2e2,.85,14,1.1);p.position.set(0,3.6,z);ship.add(p);shipLights.push(p);}
const conL=new THREE.PointLight(0x6fe3ff,.6,4.5,1.5);conL.position.set(0,2.9,-6.8);ship.add(conL);

/* wardrobe locker */
R(2.3,3,1.5,3.9,3.8,7.6,SM.locker,1);for(const z of[4.75,5.7,6.65])R(2.28,2.3,1.6,3.8,z-.01,z+.01,SM.trim);
for(const z of[4.3,5.2,6.15,7.1])R(2.26,2.3,2.6,2.9,z-.02,z+.02,SM.metal);
{const t=ctex(256,64,(x,w,h)=>{x.fillStyle='#1d2129';x.fillRect(0,0,w,h);x.fillStyle='#ff5a1f';x.fillRect(0,0,10,h);x.fillStyle='#fff';x.font='700 32px sans-serif';x.textAlign='center';x.fillText('Lockers',w/2,44);});plane(1.3,.32,new THREE.MeshBasicMaterial({map:t}),2.27,3.62,5.7,-PI/2);}

/* decor the crew can switch on and off */
const DECOR=[['plants','Plants'],['crates','Cargo crates'],['bunk','Bunk beds'],['sofa','Sofa'],['arcade','Arcade machine'],['fish','Fish tank'],['bike','Exercise bike'],['scope','Telescope'],['rug','Rug'],['disco','Disco ball'],['string','String lights'],['art','Posters'],['chair','Armchair'],['lamp','Table lamp'],['pouf','Pouf'],['fridge','Snack fridge'],['boombox','Boombox'],['heli','Ingenuity model']];
const decor={};DECOR.forEach(([k])=>{const g=new THREE.Group();ship.add(g);decor[k]={g,cols:[]};});
function DR(k,x0,x1,y0,y1,z0,z1,mat,col){const m=R(x0,x1,y0,y1,z0,z1,mat,col,decor[k].g);if(m.userData.col)decor[k].cols.push(m.userData.col);return m;}
{const g=decor.plants.g;DR('plants',2.2,3,1.5,2.4,-2.6,0,SM.trim,1);DR('plants',2.18,3,2.4,2.45,-2.62,0,SM.acc);
 const leaf=std(0x3f8a3a,{roughness:.8,flatShading:true}),leaf2=std(0x2f7a4a,{roughness:.8,flatShading:true}),pot=std(0xc8784a,{roughness:.7});
 [[2.6,-2.1,0],[2.6,-1.3,1],[2.6,-.5,2]].forEach(([x,z,t])=>{cyl(.15,.11,.28,pot,x,2.6,z,0,0,14,g);
  if(t===0)for(let i=0;i<7;i++){const l=new THREE.Mesh(new THREE.ConeGeometry(.07,.55,5),leaf);l.position.set(x+Math.cos(i)*.07,3.0,z+Math.sin(i)*.07);l.rotation.set(Math.sin(i*2)*.5,0,Math.cos(i*2)*.5);g.add(l);}
  else if(t===1){for(let i=0;i<9;i++){const l=sph(.09,leaf2,x+Math.cos(i*1.3)*.12,2.82+i*.035,z+Math.sin(i*1.3)*.12,g,1,.5,1.4);l.rotation.y=i;}}
  else{cyl(.012,.012,.5,std(0x5b8a3a),x,2.98,z,0,0,6,g);sph(.07,std(0xff6b8a,{roughness:.5}),x,3.25,z,g);sph(.05,std(0xffd27a),x+.1,3.15,z+.05,g);}});
 // hanging planter
 cyl(.005,.005,.5,SM.metal,0,4.25,-3.2,0,0,4,g);cyl(.14,.1,.18,pot,0,3.92,-3.2,0,0,12,g);for(let i=0;i<8;i++){const v=new THREE.Mesh(new THREE.ConeGeometry(.04,.45,4),leaf);v.position.set(Math.cos(i*.8)*.12,3.7,-3.2+Math.sin(i*.8)*.12);v.rotation.x=PI;g.add(v);}}
{DR('crates',-3,-2.2,1.5,2.2,-2.6,-1.8,M.crate,1);DR('crates',-3,-2.3,1.5,2.0,-1.7,-.9,M.crate,1);DR('crates',-2.9,-2.35,2.2,2.7,-2.5,-1.9,M.crate,1);
 for(const z of[-2.4,-2.0])DR('crates',-3.01,-2.19,1.5,2.21,z-.03,z+.03,SM.trim);}
{DR('bunk',-3,-1.9,1.5,2.05,3.6,7.6,SM.trim,1);DR('bunk',-2.95,-1.95,2.05,2.2,3.65,7.55,SM.blue);DR('bunk',-3,-1.9,2.9,3.05,3.6,7.6,SM.trim,1);DR('bunk',-2.95,-1.95,3.05,3.2,3.65,7.55,SM.blue);
 DR('bunk',-1.95,-1.9,1.5,3.05,3.6,3.66,SM.trim);DR('bunk',-1.95,-1.9,1.5,3.05,7.54,7.6,SM.trim);
 const pw=std(0xf4f4f0,{roughness:.95});sph(.2,pw,-2.45,2.28,7.2,decor.bunk.g,1.5,.45,.9);sph(.2,pw,-2.45,3.28,7.2,decor.bunk.g,1.5,.45,.9);}
{const fab=std(0x3a5a8a,{roughness:.95,normalMap:fabricN});DR('sofa',-3,-2.15,1.5,1.95,.3,2.9,fab,1);DR('sofa',-3,-2.72,1.95,2.62,.3,2.9,fab,1);DR('sofa',-3,-2.15,1.95,2.2,.3,.52,fab);DR('sofa',-3,-2.15,1.95,2.2,2.68,2.9,fab);
 const cu=std(0xff9a5a,{roughness:.95});sph(.18,cu,-2.6,2.2,.95,decor.sofa.g,.6,1,1);sph(.18,cu,-2.6,2.2,2.25,decor.sofa.g,.6,1,1);}
{const g=decor.arcade.g,cab=std(0x2a1a4a,{roughness:.5});DR('arcade',2.35,3,1.5,3.5,.45,1.45,cab,1);DR('arcade',2.2,2.4,2.35,2.45,.5,1.4,SM.trim);
 const at=ctex(256,200,(x,w,h)=>{x.fillStyle='#08051a';x.fillRect(0,0,w,h);x.fillStyle='#ff4f8b';x.font='700 30px sans-serif';x.textAlign='center';x.fillText('STAR',w/2,46);x.fillStyle='#2fd5d0';x.fillText('RUNNER',w/2,80);
  const px=(c,a,b,s)=>{x.fillStyle=c;x.fillRect(a,b,s,s);};for(let i=0;i<5;i++)for(let j=0;j<3;j++)px(['#ffc531','#3ccf6e','#c061ff'][j],40+i*38,104+j*22,14);px('#fff',120,176,14);px('#fff',112,184,30);});
 plane(.8,.62,new THREE.MeshBasicMaterial({map:at,toneMapped:false}),2.34,2.85,.95,-PI/2,0,g);const gl=glowSprite(0xc061ff,.5,1.6);gl.position.set(2.2,2.85,.95);g.add(gl);decor.arcade.glow=gl;
 const mq=new THREE.Mesh(new THREE.BoxGeometry(.06,.18,.9),new THREE.MeshBasicMaterial({color:0xff4f8b}));mq.position.set(2.34,3.38,.95);g.add(mq);
 for(const[z,c]of[[.8,0xff4040],[1.0,0x40c0ff],[1.12,0xffd040]])sph(.03,new THREE.MeshBasicMaterial({color:c}),2.3,2.48,z,g);}
{const g=decor.fish.g;DR('fish',2.3,3,1.5,2.2,1.7,3.4,SM.trim,1);
 const gm=new THREE.Mesh(new THREE.BoxGeometry(.66,.8,1.6),new THREE.MeshStandardMaterial({color:0x9ad8ff,transparent:true,opacity:.18,roughness:.05,metalness:.2,envMap:envT,depthWrite:false}));gm.position.set(2.65,2.6,2.55);g.add(gm);
 const wm=new THREE.Mesh(new THREE.BoxGeometry(.62,.66,1.56),new THREE.MeshBasicMaterial({color:0x1a8ac0,transparent:true,opacity:.35,depthWrite:false}));wm.position.set(2.65,2.54,2.55);g.add(wm);
 const sand=new THREE.Mesh(new THREE.BoxGeometry(.62,.08,1.56),std(0xe8d4a0));sand.position.set(2.65,2.24,2.55);g.add(sand);
 for(let i=0;i<5;i++){const s=new THREE.Mesh(new THREE.ConeGeometry(.012,.3+Math.random()*.2,4),std(0x3a9a4a));s.position.set(2.5+Math.random()*.3,2.4,1.9+i*.3);g.add(s);}
 decor.fish.fish=[];for(let i=0;i<6;i++){const f=new THREE.Group(),c=[0xff8a30,0xffd030,0x40c0ff,0xff5080][i%4],m=new THREE.MeshBasicMaterial({color:c});const b=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),m);b.scale.set(.6,1,1.6);f.add(b);const t=new THREE.Mesh(new THREE.ConeGeometry(.04,.06,4),m);t.rotation.x=-PI/2;t.position.z=.09;f.add(t);g.add(f);decor.fish.fish.push({f,ph:i*1.7,sp:.5+Math.random()*.6,y:2.4+Math.random()*.35});}
 const fl=new THREE.PointLight(0x40c0ff,.4,3,2);fl.position.set(2.5,2.7,2.55);g.add(fl);}
{const g=decor.bike.g;DR('bike',-2.95,-2.15,1.5,1.58,-4.8,-3.2,SM.trim,1);
 const wl=new THREE.Mesh(new THREE.TorusGeometry(.28,.05,8,24),SM.metal);wl.position.set(-2.55,1.9,-4.3);wl.rotation.y=PI/2;g.add(wl);decor.bike.wheel=wl;
 cyl(.03,.03,.9,SM.acc,-2.55,2.0,-3.9,.5,0,8,g);cyl(.03,.03,.7,SM.acc,-2.55,2.1,-4.4,-.3,0,8,g);R(-2.68,-2.42,2.42,2.48,-3.85,-3.55,SM.seat,0,g);cyl(.02,.02,.6,SM.metal,-2.55,2.5,-4.6,0,PI/2,8,g);}
{const g=decor.scope.g;for(let i=0;i<3;i++){const a=i/3*PI*2;const l=cyl(.015,.015,1.1,SM.metal,2.45+Math.cos(a)*.2,2.0,-4+Math.sin(a)*.2,Math.sin(a)*.2,-Math.cos(a)*.2,6,g);}
 const tb=cyl(.07,.09,.9,std(0xf4f4f0,{roughness:.3,metalness:.2,envMap:envT}),2.55,2.68,-4,0,-1.2,16,g);cyl(.095,.095,.06,SM.trim,2.92,2.83,-4,0,-1.2,16,g);decor.scope.cols.push(box(2.2,1.5,-4.3,2.75,2.6,-3.7));shipCols.push(decor.scope.cols[0]);}
{const rt=ctex(256,256,(x,w,h)=>{x.fillStyle='#7a2a2a';x.fillRect(0,0,w,h);x.strokeStyle='#e8c878';x.lineWidth=6;x.strokeRect(12,12,w-24,h-24);x.strokeStyle='#2a4a7a';x.lineWidth=10;x.strokeRect(30,30,w-60,h-60);x.fillStyle='#e8c878';for(let i=0;i<5;i++){x.beginPath();x.arc(w/2,h/2,18+i*16,0,7);x.lineWidth=4;x.strokeStyle=i%2?'#e8c878':'#c8603a';x.stroke();}});
 const r=new THREE.Mesh(new THREE.PlaneGeometry(2.6,3.8),std(0xffffff,{map:rt,roughness:1}));r.rotation.x=-PI/2;r.position.set(0,1.505,2.6);r.receiveShadow=true;decor.rug.g.add(r);}
{const g=decor.disco.g,mb=new THREE.Mesh(new THREE.IcosahedronGeometry(.24,2),std(0xffffff,{metalness:1,roughness:.12,flatShading:true,envMap:envT,envMapIntensity:1.6,emissive:0x333333}));mb.position.set(0,4.0,1.2);g.add(mb);decor.disco.ball=mb;
 cyl(.008,.008,.3,SM.metal,0,4.35,1.2,0,0,4,g);const dl=new THREE.PointLight(0xff40c0,0,9,1.4);dl.position.set(0,3.6,1.2);g.add(dl);decor.disco.light=dl;}
{const g=decor.string.g;for(const s of[-1,1])for(let i=0;i<26;i++){const z=-6.6+i*.56,b=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),new THREE.MeshBasicMaterial({color:[0xffd27a,0xff6b8a,0x6fe3ff,0x7cff9a][i%4]}));b.position.set(s*2.35,4.32-Math.abs(Math.sin(i*1.4))*.08,z);g.add(b);}}
{const g=decor.art.g,mk=(t,c1,c2)=>ctex(192,256,(x,w,h)=>{const gr=x.createLinearGradient(0,0,0,h);gr.addColorStop(0,c1);gr.addColorStop(1,'#05070d');x.fillStyle=gr;x.fillRect(0,0,w,h);x.fillStyle=c2;x.beginPath();x.arc(w/2,h*.42,52,0,7);x.fill();x.fillStyle='rgba(0,0,0,.35)';x.beginPath();x.arc(w/2+22,h*.42-10,50,0,7);x.fill();x.fillStyle='#fff';x.font='700 22px sans-serif';x.textAlign='center';x.fillText(t,w/2,h-28);});
 const frame=std(0x1d2129,{roughness:.5});
 [[-1,-1.9,mk('VISIT MARS','#7a3a2a','#e0703a')],[1,-.5,mk('SEE SATURN','#3a3a6a','#e8cf8a')],[1,-2.0,mk('EUROPA','#2a4a6a','#e6dccb')]].forEach(([s,z,t])=>{const x=s*2.97,y=3.6;const f=new THREE.Mesh(new THREE.BoxGeometry(.03,.9,.68),frame);f.position.set(x,y,z);g.add(f);plane(.6,.82,new THREE.MeshBasicMaterial({map:t}),x-s*.02,y,z,-s*PI/2,0,g);});}

const _ext0=ship.children.length,_col0=shipCols.length;
/* outer hull: one smooth lofted shape, seen from outside only so the cabin stays visible from inside */
function loft(secs,N,cls){const P=[],U=[],I=[[],[],[],[]],nS=secs.length;
 for(let j=0;j<nS;j++){const[z,cy,hw,hh,n]=secs[j],e=2/n;let arc=0,px=0,py=0;
  for(let i=0;i<=N;i++){const a=-PI/2+i/N*PI*2,c=Math.cos(a),s=Math.sin(a),x=hw*Math.sign(c)*Math.pow(Math.abs(c),e),y=cy+hh*Math.sign(s)*Math.pow(Math.abs(s),e);if(i)arc+=Math.hypot(x-px,y-py);px=x;py=y;P.push(x,y,z);U.push(arc/4,z/4);}}
 for(let j=0;j<nS-1;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i,b=a+1,c=a+N+1,d=c+1,k=a*3;const mx=(P[k]+P[(d)*3])/2,my=(P[k+1]+P[d*3+1])/2,mz=(P[k+2]+P[d*3+2])/2;I[cls(mx,my,mz,secs[j])].push(a,b,c,b,d,c);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));
 const idx=[];let st=0;I.forEach((a,m)=>{g.addGroup(st,a.length,m);st+=a.length;idx.push(...a);});g.setIndex(idx);g.computeVertexNormals();return g;}
const HULL=[[-14.5,2.12,.04,.03,2],[-14.1,2.16,.6,.34,2.2],[-13.3,2.27,1.4,.74,2.4],[-12.1,2.44,2.25,1.17,2.8],[-10.7,2.64,2.98,1.6,3.2],[-9.3,2.85,3.52,1.98,3.6],[-8.2,3,3.76,2.15,4],[-4,3,3.79,2.17,4],[2,3,3.79,2.17,4],[7.5,3,3.76,2.15,4],[8.22,3,3.62,2.06,4]];
const hullGeo=loft(HULL,64,(x,y,z,S)=>{const ry=(y-S[1])/S[3];if(z<-7.3&&z>-11.6&&ry>.22&&Math.abs(x)<S[2]*.74)return 1;if(z>-12&&ry<-.38&&ry>-.52)return 2;if(ry<-.52||z>-7&&ry>.9&&Math.abs(x)<1.1)return 3;return 0;});
const shell=new THREE.Mesh(hullGeo,[SM.ext,SM.glass,SM.acc,SM.belly]);shell.receiveShadow=true;ship.add(shell);
{// tail cap with the airlock door opening
 const sh=new THREE.Shape(),N=48,[,cy,hw,hh]=HULL[HULL.length-1];for(let i=0;i<=N;i++){const a=i/N*PI*2,c=Math.cos(a),s=Math.sin(a),x=hw*Math.sign(c)*Math.pow(Math.abs(c),.5),y=hh*Math.sign(s)*Math.pow(Math.abs(s),.5);i?sh.lineTo(x,y):sh.moveTo(x,y);}
 const h=new THREE.Path();h.moveTo(-.8,-1.5);h.lineTo(.8,-1.5);h.lineTo(.8,.9);h.lineTo(-.8,.9);h.lineTo(-.8,-1.5);sh.holes.push(h);
 const g=new THREE.ShapeGeometry(sh);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/4,uv.getY(i)/4);
 const m=new THREE.Mesh(g,SM.ext);m.position.set(0,cy,8.225);m.receiveShadow=true;ship.add(m);
 R(-.95,.95,1.42,1.5,8.2,8.3,SM.haz);}
// side windows and frames on the hull
for(const s of[-1,1])for(const zc of[-4,2]){plane(2.05,1.25,SM.winLit,s*3.8,3.1,zc,s*PI/2);R(s<0?-3.84:3.78,s<0?-3.78:3.84,2.42,2.5,zc-1.1,zc+1.1,SM.trim);R(s<0?-3.84:3.78,s<0?-3.78:3.84,3.7,3.78,zc-1.1,zc+1.1,SM.trim);}
for(const s of[-1,1])plane(2.2,.55,M.name,s*3.79,4.0,5.4,s*PI/2);
shipCols.push(box(-3.5,1.0,-11.6,3.5,4.9,-8.2),box(-2.3,1.5,-14.2,2.3,3.4,-11.6));
// swept wings with winglets and navigation lights
for(const s of[-1,1]){const sh=new THREE.Shape();sh.moveTo(0,-2.6);sh.lineTo(4.4,2.3);sh.lineTo(4.4,4.5);sh.lineTo(0,5.2);sh.lineTo(0,-2.6);
 const wg=new THREE.ExtrudeGeometry(sh,{depth:.16,bevelEnabled:true,bevelThickness:.05,bevelSize:.05,bevelSegments:2});const uv=wg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/4,uv.getY(i)/4);
 const w=new THREE.Mesh(wg,SM.ext);w.rotation.x=PI/2;w.position.set(s*3.35,1.9,0);w.scale.x=s;ship.add(w);
 const st=new THREE.Mesh(new THREE.BoxGeometry(.14,.22,2.2),SM.acc);st.position.set(s*7.6,1.82,3.4);ship.add(st);
 const wl=new THREE.Shape();wl.moveTo(0,0);wl.lineTo(2.2,0);wl.lineTo(2.3,1.1);wl.lineTo(1.4,1.1);wl.lineTo(0,0);const wlm=new THREE.Mesh(new THREE.ExtrudeGeometry(wl,{depth:.1,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:1}),SM.ext);wlm.rotation.set(0,-PI/2,0);wlm.position.set(s*7.75,1.86,2.3);ship.add(wlm);
 shipCols.push(box(s<0?-7.9:3.2,1.6,-2.6,s<0?-3.2:7.9,2.0,5.2));
 const tip=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:s<0?0xff3030:0x30ff70,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));tip.position.set(s*7.9,2.9,3.4);tip.scale.set(.9,.9,1);ship.add(tip);
 (ship.userData.glow=ship.userData.glow||[]).push(tip);}
// engines: lathed nacelles with exhaust bells
ship.userData.flames=[];
{const pr=[[.5,0],[.9,.15],[1.04,.6],[1.08,1.4],[1.08,5.4],[1.0,6.1],[.9,6.5],[.84,6.9],[.92,7.4]].map(([r,y])=>new THREE.Vector2(r,y));
 const ng=new THREE.LatheGeometry(pr,32);
 for(const s of[-1,1]){const x=s*4.45,y=2.35,z0=1.4;const n=new THREE.Mesh(ng,SM.ext);n.rotation.x=PI/2;n.position.set(x,y,z0);ship.add(n);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.07,.06,8,32),SM.acc);ring.position.set(x,y,z0+1.5);ship.add(ring);
  const ring2=new THREE.Mesh(new THREE.TorusGeometry(1.06,.05,8,32),SM.trim);ring2.position.set(x,y,z0+5.2);ship.add(ring2);
  const intake=new THREE.Mesh(new THREE.CircleGeometry(.62,28),SM.trim);intake.position.set(x,y,z0+.02);intake.rotation.y=PI;ship.add(intake);
  const fan=new THREE.Mesh(new THREE.ConeGeometry(.3,.4,16),SM.metal);fan.rotation.x=-PI/2;fan.position.set(x,y,z0+.15);ship.add(fan);
  const g=new THREE.Mesh(new THREE.CircleGeometry(.8,28),M.engine);g.position.set(x,y,z0+7.35);ship.add(g);
  R(s<0?x:3.5,s<0?-3.5:x,y-.25,y+.25,z0+1,z0+5.5,SM.ext);
  shipCols.push(box(x-1.1,y-1.1,z0,x+1.1,y+1.1,z0+7.5));
  const eg=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0x7fdcff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));eg.position.set(x,y,z0+7.8);eg.scale.set(4,4,1);ship.add(eg);ship.userData.glow.push(eg);
  const fl=new THREE.Mesh(new THREE.ConeGeometry(.75,5,20,1,true),new THREE.MeshBasicMaterial({color:0x8fe3ff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));fl.rotation.x=PI/2;fl.position.set(x,y,z0+10.2);ship.add(fl);ship.userData.flames.push(fl);}}
// tail fin, sensor dome, dish and roof details
{const sh=new THREE.Shape();sh.moveTo(0,0);sh.lineTo(4.8,0);sh.lineTo(5.3,2.8);sh.lineTo(4.1,2.8);sh.lineTo(0,0);const f=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.14,bevelEnabled:true,bevelThickness:.05,bevelSize:.05,bevelSegments:2}),SM.ext);f.rotation.y=-PI/2;f.position.set(.07,5.05,3.0);ship.add(f);
 const fs=new THREE.Mesh(new THREE.BoxGeometry(.26,.4,1.2),SM.acc);fs.position.set(0,7.55,7.6);ship.add(fs);
 const strobe=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));strobe.position.set(0,7.9,8.1);strobe.scale.set(1.2,1.2,1);ship.add(strobe);ship.userData.glow.push(strobe);
 const dome=new THREE.Mesh(new THREE.SphereGeometry(.45,20,12,0,PI*2,0,PI/2),SM.glass);dome.position.set(0,5.15,-5);ship.add(dome);
 cyl(.04,.04,.9,SM.metal,1.6,5.55,-2.5,0,0,8);const dish=new THREE.Mesh(new THREE.SphereGeometry(.45,16,8,0,PI*2,0,PI/3.2),SM.metal);dish.position.set(1.6,6.0,-2.5);dish.rotation.x=-.6;ship.add(dish);
 for(const[x,z]of[[-1.8,-6.8],[1.8,-6.8],[-1.9,6.6],[1.9,6.6]]){R(x-.25,x+.25,5.05,5.3,z-.25,z+.25,SM.trim);for(const t of[-1,1])cyl(.05,.07,.14,SM.metal,x+t*.3,5.18,z,0,PI/2,8);}
 for(let i=0;i<4;i++)R(-1.2,1.2,5.12,5.2,-1+i*.5,-.8+i*.5,SM.trim);}
// landing legs with struts and pads
for(const xs of[-2.7,2.7])for(const zs of[-6.0,6.0]){cyl(.13,.13,1.1,SM.metal,xs,.65,zs);cyl(.08,.08,1.3,SM.trim,xs*1.12,.75,zs,0,xs>0?-.45:.45);const pad=cyl(.48,.55,.12,SM.trim,xs,.06,zs);shipCols.push(box(xs-.35,0,zs-.35,xs+.35,1.0,zs+.35));}
/* ---------- exterior upgrade: plating, livery, lit windows, engine bells, wings, radiators, lights ---------- */
{const glowS=(x,y,z,c,s,blink)=>{const g=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:c,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));g.position.set(x,y,z);g.scale.set(s,s,1);ship.add(g);if(blink)ship.userData.glow.push(g);return g;};
 // engine bells: flared, heat-tinted nozzles with a glowing throat
 const bell=new THREE.LatheGeometry([[.86,0],[.9,.25],[1.02,.6],[1.2,1.0],[1.24,1.06],[1.12,1.06],[.98,.7],[.82,.2]].map(([r,y])=>new THREE.Vector2(r,y)),36);
 for(const s of[-1,1]){const x=s*4.45,y=2.35,z0=1.4;const b=new THREE.Mesh(bell,SM.heat);b.rotation.x=PI/2;b.position.set(x,y,z0+7.0);ship.add(b);
  const th=new THREE.Mesh(new THREE.CircleGeometry(.84,32),M.engine);th.position.set(x,y,z0+7.05);ship.add(th);
  for(let k=0;k<6;k++){const a=k/6*PI*2;R(x+Math.cos(a)*1.06-.05,x+Math.cos(a)*1.06+.05,y+Math.sin(a)*1.06-.05,y+Math.sin(a)*1.06+.05,z0+2.2,z0+4.8,SM.trim);}
  // pylon fairing and an intake lip
  const lip=new THREE.Mesh(new THREE.TorusGeometry(.98,.09,10,36),SM.metal);lip.position.set(x,y,z0+.06);ship.add(lip);}
 // wings: a leading-edge accent and a dark root fairing
 for(const s of[-1,1]){const le=new THREE.Mesh(new THREE.BoxGeometry(.24,.08,6.62),SM.acc);le.position.set(s*(3.35+2.2),1.93,-.15);le.rotation.y=Math.atan2(s*4.4,4.9);ship.add(le);
  R(s<0?-3.9:3.3,s<0?-3.3:3.9,1.7,2.15,-2.4,5.0,SM.belly);
  glowS(s*7.75,1.95,-.1,0xffffff,.55,true);}
 // radiator fins on the roof, a comms mast, docking and landing lights
 for(const s of[-1,1])for(let i=0;i<7;i++){const z=-.6+i*.42;R(s*1.25-.035,s*1.25+.035,5.15,5.5,z-.18,z+.18,SM.belly);R(s<0?-2.35:1.25,s<0?-1.25:2.35,5.12,5.17,z-.2,z+.2,SM.trim);}
 cyl(.03,.05,1.6,SM.metal,-1.4,5.9,-3.6,0,0,8);glowS(-1.4,6.72,-3.6,0xff3030,.6,true);
 for(const s of[-1,1]){glowS(s*1.3,1.35,-12.2,0xfff4e0,1.4);glowS(s*2.7,.55,-6,0xfff4e0,.8);glowS(s*2.7,.55,6,0xfff4e0,.8);}
 // the airlock: a hazard frame, its sign and two lamps
 const az=8.24;R(-.98,-.8,1.5,3.98,az,az+.08,SM.haz);R(.8,.98,1.5,3.98,az,az+.08,SM.haz);R(-.98,.98,3.9,4.08,az,az+.08,SM.haz);
 plane(1.5,.36,M.airSign,0,4.38,az+.06,0);glowS(-1.25,4.38,az+.15,0xffb020,.7,true);glowS(1.25,4.38,az+.15,0xffb020,.7,true);
 // canopy frame: arcs that follow the hull, and a spine down the middle
 const secAt=z=>{for(let i=0;i<HULL.length-1;i++){const a=HULL[i],b=HULL[i+1];if(z>=a[0]&&z<=b[0]){const t=(z-a[0])/(b[0]-a[0]);return a.map((v,k)=>v+(b[k]-v)*t);}}return HULL[HULL.length-1];};
 const onHull=(z,a,k)=>{const[,cy,hw,hh,n]=secAt(z),e=2/n,c=Math.cos(a),s=Math.sin(a);return new V3(hw*Math.sign(c)*Math.pow(Math.abs(c),e)*k,cy+hh*Math.sign(s)*Math.pow(Math.abs(s),e)*k,z);};
 for(const z of[-7.35,-8.8,-10.2,-11.5]){const pts=[];for(let i=0;i<=16;i++)pts.push(onHull(z,.35+i/16*(PI-.7),1.012));ship.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),24,.055,6),SM.trim));}
 {const pts=[];for(let z=-11.6;z<=-7.3;z+=.3)pts.push(onHull(z,PI/2,1.012));ship.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),20,.05,6),SM.trim));}
 // engine throats glow faintly even at rest; red tail lights
 for(const s of[-1,1]){const r=new THREE.Mesh(new THREE.TorusGeometry(.8,.05,8,36),M.engine);r.position.set(s*4.45,2.35,8.5);ship.add(r);glowS(s*3.3,2.1,8.3,0xff3020,.8);}
 // RCS thruster blocks at the nose and tail
 for(const[x,z]of[[-1.6,-12.2],[1.6,-12.2],[-3.3,7.2],[3.3,7.2]]){const b=R(x-.18,x+.18,2.7,3.1,z-.18,z+.18,SM.trim);for(const t of[-1,1])cyl(.045,.06,.1,SM.metal,x+t*.2,2.9,z,0,PI/2,8);}}
ship.traverse(o=>{if(o.isMesh&&!o.material.isMeshBasicMaterial&&o.material!==M.glass){o.castShadow=true;o.receiveShadow=true;}});
shell.castShadow=false;
// the Astra's outside, swapped out when another spacecraft is chosen
const astraExt=new THREE.Group();for(const o of ship.children.slice(_ext0))astraExt.add(o);ship.add(astraExt);const astraCols=shipCols.slice(_col0);

/* ---------- spacesuit gloves in view ---------- */
const hands=new THREE.Group();camera.add(hands);hands.visible=false;
const HM={gl:std(0xeef0f3,{roughness:.7,depthTest:false,transparent:true,normalMap:fabricN,normalScale:new THREE.Vector2(.15,.15)}),cf:std(0xff5a1f,{depthTest:false,transparent:true}),dk:std(0x2b303a,{depthTest:false,transparent:true})};
for(const s of[-1,1]){const g=new THREE.Group(),gl=HM.gl,cf=HM.cf,dk=HM.dk;
 const sl=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,.36,16),gl);sl.rotation.x=PI/2;sl.position.z=.2;g.add(sl);
 const c=new THREE.Mesh(new THREE.CylinderGeometry(.085,.085,.05,16),cf);c.rotation.x=PI/2;c.position.z=.02;g.add(c);
 const p=new THREE.Mesh(new THREE.SphereGeometry(.07,18,12),dk);p.scale.set(1.05,.72,1.3);p.position.z=-.07;g.add(p);
 const th=new THREE.Mesh(new THREE.SphereGeometry(.028,10,8),dk);th.scale.set(1,1,1.7);th.position.set(-s*.06,.01,-.08);g.add(th);
 const b=new THREE.Mesh(new THREE.BoxGeometry(.06,.025,.05),dk);b.position.set(0,.045,.15);g.add(b);
 g.position.set(s*.31,-.34,-.56);g.scale.setScalar(TOUCH?.62:.75);g.rotation.set(.12,-s*.16,s*.22);g.traverse(o=>{if(o.isMesh)o.renderOrder=999;});hands.add(g);(hands.userData[s<0?'L':'R']=g);}

/* ---------- floating items ---------- */
const items=[];
function item(geo,mat,r,extra){const m=new THREE.Mesh(geo,mat);if(extra)extra(m);m.position.set(rnd(-1.6,1.6),rnd(2.2,4),rnd(-4,6.5));m.rotation.set(rnd(0,6),rnd(0,6),rnd(0,6));ship.add(m);items.push({m,r,v:new V3(rnd(-.25,.25),rnd(-.1,.2),rnd(-.25,.25)),w:new V3(rnd(-1,1),rnd(-1,1),rnd(-1,1))});}
item(new THREE.BoxGeometry(.42,.42,.42),M.crate,.3);
item(new THREE.BoxGeometry(.32,.32,.32),M.hull,.24);
item(new THREE.SphereGeometry(.13,16,12),std(0xc8261e,{roughness:.4}),.13,m=>{const s=new THREE.Mesh(new THREE.CylinderGeometry(.01,.01,.07,5),std(0x5b3f2a));s.position.y=.14;m.add(s);});
item(new THREE.CylinderGeometry(.08,.065,.18,16),std(0xffffff,{roughness:.3}),.12);
item(new THREE.BoxGeometry(.34,.025,.24),M.trim,.21);
item(new THREE.CylinderGeometry(.012,.012,.3,6),std(0xf2c230),.15);
item(new THREE.SphereGeometry(.2,20,14),std(0x2f6fd0,{roughness:.5}),.2);
item(new THREE.BoxGeometry(.25,.05,.32),std(0xb0302a),.2);
item(new THREE.TorusGeometry(.08,.035,8,18),std(0x9aa2ae),.12);
item(new THREE.SphereGeometry(.24,20,14),std(0xf3f4f6,{roughness:.35}),.26,m=>{const v=new THREE.Mesh(new THREE.SphereGeometry(.2,18,12,0,PI*2,.9,1.2),std(0xd9a441,{metalness:.9,roughness:.15,envMap:envT}));v.position.z=.07;v.rotation.x=PI/2;m.add(v);});
item(new THREE.BoxGeometry(.04,.03,.3),std(0x9aa2ae,{metalness:.8,roughness:.3}),.15);
item(new THREE.BoxGeometry(.2,.2,.2),SM.acc,.15);
items.forEach(it=>{it.m.castShadow=true;});
const IB={x0:-1.85,x1:1.85,y0:1.5,y1:4.3,z0:-5.1,z1:7.5};

// hatch platform used as a porch when the airlock is open in space
const porchCol=box(-.8,1.32,8.2,.8,1.5,11.4);porchCol.on=false;shipCols.push(porchCol);

/* ---------- ship paint, lights and decor ---------- */
const HULLS=[['White',0xf2f3f5],['Graphite',0x50555e],['Navy',0x2a3d68],['Crimson',0x9a2228],['Olive',0x5e6a3a],['Sand',0xcdb48c],['Gold',0xc89a48],['Teal',0x1e7a7a]];
const STRIPES=[['Orange',0xff5a1f],['Blue',0x2f9bff],['Green',0x3ccf6e],['Yellow',0xffc531],['Purple',0xc061ff],['Pink',0xff4f8b],['Teal',0x2fd5d0],['White',0xe8e8e8]];
const LIGHTS=[['Warm',0xfff2e2],['Daylight',0xf2f6ff],['Ice blue',0xa8d4ff],['Red alert',0xff6050],['Violet',0xc8a0ff],['Green',0x9affb0]];
const WALLS=[['White',0xffffff],['Grey',0xa8aeb8],['Beige',0xeadcc0],['Charcoal',0x4a505a]];
const DEF_DECOR=['plants','crates','bunk','rug','art'];
const shipCfg={hull:0,stripe:0,light:0,wall:0,decor:new Set(DEF_DECOR),type:0};
const cfgStr=()=>[shipCfg.hull,shipCfg.stripe,shipCfg.light,shipCfg.wall,DECOR.reduce((m,[k],i)=>m|(shipCfg.decor.has(k)?1<<i:0),0),shipCfg.type].join('.');
function parseCfg(s){if(typeof s!=='string')return null;const a=s.split('.').map(Number);if((a.length!==5&&a.length!==6)||!a.every(Number.isInteger))return null;
 return{hull:cl(a[0],0,HULLS.length-1),stripe:cl(a[1],0,STRIPES.length-1),light:cl(a[2],0,LIGHTS.length-1),wall:cl(a[3],0,WALLS.length-1),decor:new Set(DECOR.filter((_,i)=>a[4]&(1<<i)).map(d=>d[0])),type:a.length>5?cl(a[5],0,12):0};}
function applyShipCfg(){if(typeof setShipType==='function'){setShipType(SHIPT[shipCfg.type]?SHIPT[shipCfg.type].k:'astra');tintHull(HULLS[shipCfg.hull][1],STRIPES[shipCfg.stripe][1]);}SM.ext.color.setHex(HULLS[shipCfg.hull][1]);SM.acc.color.setHex(STRIPES[shipCfg.stripe][1]);const lc=LIGHTS[shipCfg.light][1];
 SM.lamp.color.setHex(lc);SM.led.color.setHex(lc);shipLights.forEach(l=>l.color.setHex(lc));SM.wall.color.setHex(WALLS[shipCfg.wall][1]);SM.ceil.color.setHex(WALLS[shipCfg.wall][1]===0x4a505a?0x6a707a:0xffffff);
 for(const[k]of DECOR){const on=shipCfg.decor.has(k);decor[k].g.visible=on;decor[k].cols.forEach(b=>b.on=on);}
 nearAt.set(1e9,0,0);}
function updDecor(dt){if(decor.fish.g.visible)for(const f of decor.fish.fish){f.ph+=dt*f.sp;const z=2.55+Math.sin(f.ph)*.6,x=2.65+Math.sin(f.ph*1.7)*.18;f.f.position.set(x,f.y+Math.sin(f.ph*2.3)*.06,z);f.f.rotation.y=Math.cos(f.ph)>0?PI:0;}
 if(decor.disco.g.visible){decor.disco.ball.rotation.y+=dt*.8;decor.disco.light.intensity=.9;decor.disco.light.color.setHSL((time*.15)%1,1,.55);}
 if(decor.bike.g.visible)decor.bike.wheel.rotation.x+=dt*2;
 if(decor.arcade.g.visible)decor.arcade.glow.material.opacity=.35+.2*Math.sin(time*5);}

/* ---------- laser blaster (view model) ---------- */
const gun=new THREE.Group();camera.add(gun);gun.visible=false;
const GUN_REST=new V3(.21,-.2,-.56);
const muzzle=new THREE.Object3D();
const GM={cy:new THREE.MeshBasicMaterial({color:0x6fe3ff,depthTest:false,transparent:true})};
{const vm=(c,o)=>std(c,Object.assign({depthTest:false,transparent:true},o||{}));
 const body=vm(0x2b303a,{metalness:.6,roughness:.35,envMap:envT}),wh=vm(0xe9ebef,{roughness:.5}),or=vm(0xff5a1f);GM.or=or;
 const add=(g,m,x,y,z,rx)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);if(rx)o.rotation.x=rx;o.renderOrder=1000;gun.add(o);return o;};
 add(new THREE.BoxGeometry(.07,.085,.3),wh,0,0,0);
 add(new THREE.BoxGeometry(.075,.03,.24),body,0,.055,-.01);
 add(new THREE.CylinderGeometry(.022,.026,.2,14),body,0,.005,-.24,PI/2);
 add(new THREE.CylinderGeometry(.032,.032,.035,14),or,0,.005,-.33,PI/2);
 add(new THREE.BoxGeometry(.012,.02,.2),GM.cy,.04,.01,-.02);
 add(new THREE.BoxGeometry(.012,.02,.2),GM.cy,-.04,.01,-.02);
 add(new THREE.BoxGeometry(.05,.13,.07),body,0,-.09,.08,-.25);
 muzzle.position.set(0,.005,-.37);gun.add(muzzle);
 add(new THREE.SphereGeometry(.05,14,10),HM.dk,0,-.12,.1).scale.set(1,1.1,1.4);
 gun.position.copy(GUN_REST);gun.scale.setScalar(.72);}
const muzzleFlash=glowSprite(0xff6a3a,0,.35);muzzleFlash.material.depthTest=false;muzzleFlash.renderOrder=1001;muzzleFlash.position.set(0,.005,-.4);gun.add(muzzleFlash);
/* ---------- real-world 3D models (glTF) ---------- */
// Spacecraft, spacesuits, tools and rovers come from NASA 3D Resources (free of copyright; using them implies no NASA endorsement).
// Cabin furniture comes from the Khronos glTF Sample Assets: CC0, or CC BY 4.0 by Wayfair, Darmstadt Graphics Group and Sean Thomas.
const CABIN_L=1,HULL_L=2;camera.layers.enable(CABIN_L);
// soft fill from where you look, like earthshine, so the shadow side of craft in space isn't pitch black
const fillL=new THREE.DirectionalLight(0xc8d6ff,0);scene.add(fillL);scene.add(fillL.target);
const gltfL=THREE.GLTFLoader?new THREE.GLTFLoader():null,MODELS={};
function loadModel(n){return MODELS[n]||(MODELS[n]=new Promise((res,rej)=>{if(!gltfL)return rej(Error('no glTF loader'));
 gltfL.load((window.MODEL_URLS&&MODEL_URLS[n])||'models/'+n+'.glb',g=>{const s=g.scene;s.updateMatrixWorld(true);s.traverse(o=>{if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;
  for(const m of[].concat(o.material))if(m.isMeshStandardMaterial){m.envMap=envT;if(!m.metalnessMap)m.metalness=Math.min(m.metalness,.65);m.envMapIntensity=m.metalness>.4?1.1:.7;m.userData.c0=m.color.clone();}});res(s);},undefined,e=>{delete MODELS[n];rej(e);});}));}
const setLayer=(o,l)=>o.traverse(q=>{if(!q.isLight)q.layers.set(l);});
// the cabin is drawn on its own layer so it can be hidden from outside when a real spacecraft is its hull
for(const o of ship.children)if(o!==hatch&&o!==astraExt)setLayer(o,CABIN_L);
// raw vertex values of a (possibly quantized) attribute as floats
function deq(a){const s=a.array,n=a.count*a.itemSize,o=new Float32Array(n);let k=1;
 if(a.normalized)k=s instanceof Int16Array?1/32767:s instanceof Int8Array?1/127:s instanceof Uint16Array?1/65535:s instanceof Uint8Array?1/255:1;
 if(a.isInterleavedBufferAttribute){for(let i=0;i<a.count;i++)for(let c=0;c<a.itemSize;c++)o[i*a.itemSize+c]=a.data.array[i*a.data.stride+a.offset+c]*k;}
 else for(let i=0;i<n;i++)o[i]=s[i]*k;
 if(a.normalized&&(s instanceof Int16Array||s instanceof Int8Array))for(let i=0;i<n;i++)o[i]=Math.max(-1,o[i]);return o;}
// every vertex of a model in the frame of `root`
function eachVertex(obj,root,cb){root.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),m=new THREE.Matrix4(),v=new V3();
 obj.traverse(o=>{if(!o.isMesh)return;m.multiplyMatrices(inv,o.matrixWorld);const p=deq(o.geometry.attributes.position);for(let i=0;i<p.length;i+=3){v.set(p[i],p[i+1],p[i+2]).applyMatrix4(m);cb(v);}});}
// a copy turned, scaled and placed: o={rx,ry,size (largest side) or height, minH}
function fitModel(src,o){const g=new THREE.Group(),c=src.clone(true);g.add(c);c.rotation.set(o.rx||0,o.ry||0,o.rz||0);
 g.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(c),sz=b.getSize(new V3());
 const s=Math.max(o.height?o.height/sz.y:o.size/Math.max(sz.x,sz.y,sz.z),o.minH?o.minH/sz.y:0);c.scale.setScalar(s);
 g.updateMatrixWorld(true);b=new THREE.Box3().setFromObject(c);c.position.set(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);g.updateMatrixWorld(true);
 g.userData.box=new THREE.Box3().setFromObject(c);return g;}

/* ---------- the ship you fly: the original Astra or a real spacecraft ---------- */
const SHIPT=[
 {k:'astra',name:'Astra',desc:'The original: wings, twin engines and landing legs.'},
 {k:'shuttle',name:'Space Shuttle',f:'ship-shuttle',size:36,livery:'shuttle',desc:'Orbiter with its external tank and twin boosters.'},
 {k:'gemini',name:'Gemini',f:'ship-gemini',rx:-PI/2,size:20,desc:'The two-seat capsule of the 1960s.'},
 {k:'mercury',name:'Mercury Freedom 7',f:'ship-mercury',rx:-PI/2,size:20,livery:'mercury',desc:'America’s first crewed capsule.'},
 {k:'lm',name:'Apollo Lunar Module',f:'ship-lm',size:20,desc:'The spider-legged Moon lander.'},
 {k:'soyuz',name:'Apollo–Soyuz',f:'ship-soyuz',ry:PI/2,size:34,desc:'Apollo and Soyuz docked together.'},
 {k:'saturnv',name:'Saturn V',f:'ship-saturnv',rx:-PI/2,size:46,desc:'The giant Moon rocket.'},
 {k:'agena',name:'Agena',f:'ship-agena',size:28,desc:'The rocket stage Gemini crews docked with.'},
 {k:'skylab',name:'Skylab',f:'ship-skylab',size:36,desc:'America’s first space station.'},
 {k:'cassini',name:'Cassini–Huygens',f:'ship-cassini',size:30,desc:'The probe that orbited Saturn.'},
 {k:'dawn',name:'Dawn',f:'ship-dawn',size:36,desc:'Ion-engine probe with huge solar wings.'},
 {k:'stardust',name:'Stardust',f:'ship-stardust',size:26,desc:'It caught comet dust and brought it home.'},
 {k:'ds1',name:'Deep Space 1',f:'ship-ds1',size:30,desc:'The first ion-engine spacecraft.'},
];
const hullG=new THREE.Group();ship.add(hullG);
let shipModel=null,shipModelK='astra',hullCols=[],cabinInside=true,hullMats=[],modelFlames=[];
const doorFix=[doorCol,porchCol],cabinCols=shipCols.filter(c=>!astraCols.includes(c));
// the collision boxes in force: inside the cabin its walls, outside the hull of the chosen spacecraft
function shipColsNow(){return!shipModel?shipCols:cabinInside?cabinCols:hullCols.concat(doorFix);}
function clearHull(){for(const o of[...hullG.children]){hullG.remove(o);o.traverse(q=>{if(q.geometry&&q.userData.own)q.geometry.dispose();});}shipModel=null;hullCols=[];hullMats=[];modelFlames=[];}
let shipLoadN=0;
function setShipType(k){const T=SHIPT.find(t=>t.k===k)||SHIPT[0];if(T.k===shipModelK&&(shipModel||T.k==='astra'))return;shipModelK=T.k;const n=++shipLoadN;buildCockpit(T.k);
 astraExt.visible=T.k==='astra';if(T.k==='astra'){clearHull();refreshShipCols();return;}
 loadModel(T.f).then(src=>{if(n!==shipLoadN)return;clearHull();buildHull(T,src);refreshShipCols();applyShipCfg();}).catch(()=>{if(n!==shipLoadN)return;shipModelK='astra';astraExt.visible=true;clearHull();refreshShipCols();});}
function buildHull(T,src){const g=fitModel(src,{rx:T.rx,ry:T.ry,size:T.size,minH:4.6}),b=g.userData.box;
 // rear of the craft at the airlock door
 const dz=8.25-b.max.z;g.position.z=dz;b.min.z+=dz;b.max.z+=dz;hullG.add(g);shipModel=g;
 g.traverse(o=>{if(o.isMesh){o.material=[].concat(o.material).map(m=>{const c=m.clone();c.userData.c0=(m.userData.c0||m.color).clone();hullMats.push(c);return c;});if(o.material.length===1)o.material=o.material[0];}});
 // collision: the craft cut into slices along its length, each as tall and wide as the craft is there
 const N=10,len=b.max.z-b.min.z,sl=[];for(let i=0;i<N;i++)sl.push({x0:1e9,x1:-1e9,y0:1e9,y1:-1e9});
 let zs=b.max.z-10,td=1e9;const TG=new V3(0,2.7,b.max.z-10);eachVertex(g,ship,v=>{const i=Math.min(N-1,Math.max(0,Math.floor((v.z-b.min.z)/len*N))),s=sl[i];if(v.x<s.x0)s.x0=v.x;if(v.x>s.x1)s.x1=v.x;if(v.y<s.y0)s.y0=v.y;if(v.y>s.y1)s.y1=v.y;
  if(v.z<=8.3&&Math.abs(v.x)<2.5&&v.y>1.2){const d=Math.hypot(v.x*.5,Math.max(0,v.y-4.1)+Math.max(0,1.4-v.y),(8.25-v.z)*.8);if(d<td){td=d;TG.copy(v);}}});
 zs=TG.z;sl.forEach((s,i)=>{if(s.x0>s.x1)return;const z0=b.min.z+len*i/N,z1=b.min.z+len*(i+1)/N,sx=(s.x1-s.x0)*.06,sy=(s.y1-s.y0)*.06,B=[s.x0+sx,s.y0+sy,s.x1-sx,s.y1-sy];
  if(z1>zs-.5){// leave the doorway open
   const P=[[B[0],B[1],-1.1,B[3]],[1.1,B[1],B[2],B[3]],[-1.1,B[1],1.1,Math.min(B[3],1.3)],[-1.1,Math.max(B[1],4.25),1.1,B[3]]];
   for(const[x0,y0,x1,y1]of P)if(x1>x0+.05&&y1>y0+.05)hullCols.push(box(x0,y0,z0,x1,y1,z1));}
  else if(B[2]>B[0]&&B[3]>B[1])hullCols.push(box(B[0],B[1],z0,B[2],B[3],z1));});
 // boarding tunnel from the airlock into the craft
 zs=Math.min(8.05,Math.max(zs,8.25-12));const kit=new THREE.Group();hullG.add(kit);const L=8.3-zs,zc=(8.3+zs)/2,tm=std(0xd8dce2,{roughness:.6,metalness:.3,envMap:envT,map:hullT}),dk=std(0x1a1d23,{roughness:.9});hullMats.push(tm);tm.userData.c0=new THREE.Color(0xd8dce2);
 const add=(w,h,d,m,x,y,z)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;o.userData.own=1;kit.add(o);return o;};
 add(.3,3.1,L,tm,-1.1,2.75,zc);add(.3,3.1,L,tm,1.1,2.75,zc);add(2.5,.3,L,tm,0,4.3,zc);add(2.5,.25,L,tm,0,1.27,zc);add(2.0,2.6,.05,dk,0,2.75,zs+.1);
 // a boarding shaft up to a craft that sits high above the airlock
 if(TG.y>4.3){const sh=TG.y-4.2+.4,zz=Math.max(zs+1.3,Math.min(8.2-1.3,TG.z));add(2.5,sh,2.5,tm,0,4.15+sh/2,zz);hullCols.push(box(-1.25,4.15,zz-1.25,1.25,4.15+sh,zz+1.25));}
 add(.22,2.9,.16,SM.haz,-.92,2.75,8.24);add(.22,2.9,.16,SM.haz,.92,2.75,8.24);add(2.06,.22,.16,SM.haz,0,4.1,8.24);
 if(T.livery)paintLivery(g,b,T.livery);
 addWindscreen(g,kit);
 // engine flames behind the craft
 const w=b.max.x-b.min.x,h=b.max.y-b.min.y;for(const s of[-1,1]){const f=new THREE.Mesh(new THREE.ConeGeometry(Math.min(1.6,w*.08+.4),Math.min(9,h*1.2),20,1,true),new THREE.MeshBasicMaterial({color:0x8fe3ff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
  f.rotation.x=PI/2;f.position.set(s*Math.max(1.8,w*.22),Math.max(2.8,b.min.y+h*.5),8.3+Math.min(9,h*1.2)/2);f.userData.own=1;hullG.add(f);modelFlames.push(f);}
 setLayer(hullG,HULL_L);
 // shadows of the hull would darken the cabin through its windows
 g.traverse(o=>{if(o.isMesh)o.castShadow=true;});}
// colours painted by position: u across (-1..1), v up (0..1), t along from nose (0) to tail (1), ny the surface facing up or down
const LIVERY={
 shuttle:(u,v,t,ny)=>v<.47&&Math.abs(u)<.34?[.78,.4,.15]:v<.47?(t>.94?[.28,.28,.3]:[.94,.94,.92]):(ny<-.35||t<.035)?[.08,.08,.09]:t>.95?[.32,.32,.34]:[.96,.96,.95],
 mercury:(u,v,t)=>t<.13?[.8,.22,.16]:t<.3?[.8,.82,.85]:t>.9?[.6,.38,.18]:[.16,.17,.2]};
function paintLivery(g,b,kind){const F=LIVERY[kind];if(!F)return;const W=Math.max(1e-3,(b.max.x-b.min.x)/2),cx=(b.min.x+b.max.x)/2,H=Math.max(1e-3,b.max.y-b.min.y),L=Math.max(1e-3,b.max.z-b.min.z);
 g.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(hullG.matrixWorld).invert(),M=new THREE.Matrix4(),v=new V3(),n=new V3();
 g.traverse(o=>{if(!o.isMesh)return;o.geometry=o.geometry.clone();const geo=o.geometry,p=deq(geo.attributes.position),nn=geo.attributes.normal?deq(geo.attributes.normal):null,c=new Float32Array(p.length);M.multiplyMatrices(inv,o.matrixWorld);const nm=new THREE.Matrix3().getNormalMatrix(M);
  for(let i=0;i<p.length;i+=3){v.set(p[i],p[i+1],p[i+2]).applyMatrix4(M);const ny=nn?n.set(nn[i],nn[i+1],nn[i+2]).applyMatrix3(nm).normalize().y:0;const col=F((v.x-cx)/W,(v.y-b.min.y)/H,(v.z-b.min.z)/L,ny);c[i]=col[0];c[i+1]=col[1];c[i+2]=col[2];}
  geo.setAttribute('color',new THREE.BufferAttribute(c,3));for(const m of[].concat(o.material)){m.vertexColors=true;m.color.setRGB(1,1,1);m.userData.c0=new THREE.Color(1,1,1);m.roughness=Math.min(m.roughness,.55);m.needsUpdate=true;}});}
// a windscreen on the craft's nose, in line with the cockpit inside
function addWindscreen(g,kit){let best=null;eachVertex(g,ship,v=>{if(Math.abs(v.x)<2&&v.y>2.2&&v.y<4.4&&(!best||v.z<best.z))best=v.clone();});if(!best||best.z>-2)return;
 const frame=std(0x2a2e36,{metalness:.7,roughness:.35,envMap:envT}),glassM=std(0x0c1a2a,{metalness:.9,roughness:.05,envMap:envT,envMapIntensity:1.8});
 const w=new THREE.Group();w.position.set(0,cl(best.y,2.6,4),best.z-.06);kit.add(w);
 const sh=new THREE.Shape();sh.moveTo(-1.3,-.45);sh.lineTo(1.3,-.45);sh.lineTo(1.05,.5);sh.lineTo(-1.05,.5);sh.lineTo(-1.3,-.45);
 const gl=new THREE.Mesh(new THREE.ShapeGeometry(sh),glassM);gl.rotation.y=PI;w.add(gl);
 const fr=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.06,bevelEnabled:true,bevelThickness:.03,bevelSize:.06,bevelSegments:2}),frame);fr.rotation.y=PI;fr.position.z=.04;fr.scale.set(1.04,1.08,1);w.add(fr);
 const mul=new THREE.Mesh(new THREE.BoxGeometry(.06,.95,.05),frame);mul.position.z=-.03;w.add(mul);
 const glow=glowSprite(0x6fe3ff,.25,1.6);glow.position.z=.15;w.add(glow);}
function refreshShipCols(){nearAt.set(1e9,0,0);refreshShip();}
// called every frame: which part of the ship to draw depends on whether I'm in the cabin
function updHullView(ins,forPreview){const m=!!shipModel;
 if(m){camera.layers.enable(ins?CABIN_L:HULL_L);camera.layers.disable(ins?HULL_L:CABIN_L);}else{camera.layers.enable(CABIN_L);camera.layers.disable(HULL_L);}
 if(m&&ins!==cabinInside){cabinInside=ins;refreshShipCols();}else if(!m)cabinInside=true;
}
function tintHull(hex,stripe){const t=new THREE.Color(hex),k=new THREE.Color(1,1,1).lerp(t,.85);for(const m of hullMats){const c0=m.userData.c0||m.color;const lum=c0.r*.3+c0.g*.59+c0.b*.11;if(lum>.3||m.map)m.color.copy(c0).multiply(lum>.3?k:new THREE.Color(1,1,1).lerp(t,.4));}
 for(const f of modelFlames)f.material.color.setHex(stripe);}

/* ---------- real furniture and kit in the cabin ---------- */
// each entry: decor key, model, where, turn, size (largest side), and an optional collision box
const DECOR_M=[
 ['plants','deco-plant',[2.62,2.45,-1.9],0,.75],['plants','deco-flowers',[2.62,2.45,-.6],0,.5],
 ['sofa','deco-sofa',[-2.45,1.5,1.6],PI/2,2.5],
 ['crates','prop-bag',[-2.6,1.5,-2.2],PI/2,.75],['crates','prop-bag',[-2.6,2.25,-2.2],PI/2,.7],['crates','prop-oru',[-2.6,1.5,-1.2],PI/2,.85],['crates','prop-pgt',[-2.6,2.3,-1.2],1.2,.35],
 ['chair','deco-chair',[-1.1,1.5,3.1],-PI/2,.95,[-1.5,1.5,2.75,-.7,2.3,3.45]],
 ['lamp','deco-lamp',[2.55,2.45,.05],-PI/2,.5],
 ['pouf','deco-pouf',[.9,1.5,3.6],0,.75,[.55,1.5,3.25,1.25,1.75,3.95]],
 ['fridge','deco-fridge',[-2.55,1.5,-6.05],PI/2,1.95,[-3,1.5,-6.5,-2.05,3.45,-5.6]],
 ['boombox','deco-boombox',[2.6,2.45,-1.25],-PI/2,.42],
 ['heli','prop-ingenuity',[2.6,3.92,5.6],.6,.8],
];
// the fish tank gets real fish
const FISH_M='deco-fish';
const HIDE_ALL={sofa:1,crates:1};
function loadDecorModels(){
 for(const k of new Set(DECOR_M.map(e=>e[0])))if(decor[k])decor[k].stand=[...decor[k].g.children].filter(o=>HIDE_ALL[k]||!o.userData.col);
 for(const[k,f,p,ry,size,cb]of DECOR_M){const d=decor[k];if(!d)continue;
  if(cb&&!d.cbox){d.cbox=box(cb[0],cb[1],cb[2],cb[3],cb[4],cb[5]);d.cols.push(d.cbox);shipCols.push(d.cbox);cabinCols.push(d.cbox);d.cbox.on=shipCfg.decor.has(k);}
  loadModel(f).then(src=>{const g=fitModel(src,{ry,size});g.position.set(p[0],p[1],p[2]);setLayer(g,CABIN_L);d.g.add(g);
   // the model replaces the simple stand-in shapes for this item
   if(d.stand){d.stand.forEach(o=>o.visible=false);d.stand=null;}}).catch(()=>{});}
 loadModel(FISH_M).then(src=>{const d=decor.fish;if(!d||!d.fish)return;for(const f of d.fish){const g=fitModel(src,{ry:PI/2,size:.2});setLayer(g,CABIN_L);f.f.children.forEach(c=>c.visible=false);f.f.add(g);}}).catch(()=>{});}

/* ---------- real spacecraft and rovers standing on worlds ---------- */
const PROPS={mars:[['prop-ingenuity',-6,40,0,1.2],['prop-viking',-60,40,.8,4.5]],moon:[['ship-lm',-28,-22,.7,7]]};
function placeProps(k){const L=PROPS[k];if(!L)return;const myEnv=env;
 for(const[f,x,z,ry,size]of L)loadModel(f).then(src=>{if(env!==myEnv)return;const g=fitModel(src,{ry,size});g.position.set(x,cfg.at(x,z)-.05,z);env.add(g);
  const b=g.userData.box;envCols.push(box(x+b.min.x*.7,cfg.at(x,z),z+b.min.z*.7,x+b.max.x*.7,cfg.at(x,z)+b.max.y*.8,z+b.max.z*.7));refreshShip();}).catch(()=>{});}

/* ---------- real spacesuit gloves in first person ---------- */
let gloveM=null,gloveSrc=null;
loadModel('glove').then(src=>{gloveSrc=src;for(const s of[-1,1]){const g=fitModel(src,{size:.22});const w=new THREE.Group();w.add(g);g.position.set(-.06,-.04,0);
  w.position.set(s*.24,-.21,-.42);w.rotation.set(.35,s*(PI/2+.25),s*.2);if(s<0)w.scale.set(-1,1,1);
  w.traverse(o=>{if(o.isMesh){o.renderOrder=999;o.castShadow=false;o.material=std(0xf2f3f5,{roughness:.75,normalMap:fabricN,normalScale:new THREE.Vector2(.25,.25)});o.material.userData.c0=new THREE.Color(0xf2f3f5);o.material.side=THREE.DoubleSide;(gloveM=gloveM||[]).push(o.material);}});
  w.scale.multiplyScalar(TOUCH?.82:1);hands.add(w);hands.userData[s<0?'gL':'gR']=w;}
 for(const k of['L','R'])hands.userData[k].visible=false;
 hands.userData.R=hands.userData.gR;if(typeof equip==='function')equip(curW,true);}).catch(()=>{});

/* ---------- each craft's own cockpit: window shapes and instrument panels ---------- */
// Shuttle and Skylab use NASA photographs of real panels (Discovery's flight deck; space station panels).
// Gemini, Mercury, Apollo and the Lunar Module get panels painted in each craft's style; probes get a mission-operations console.
const CK={shuttle:{win:'shuttle',ph:['ck-shuttle2','ck-shuttle1','ck-shuttle3'],frame:'#3a3d42'},skylab:{win:'port',ph:['ck-iss2','ck-iss1','ck-iss2'],frame:'#c9cbc6'},
 gemini:{win:'gemini',st:'gemini',frame:'#17181b'},agena:{win:'gemini',st:'gemini',frame:'#17181b'},mercury:{win:'mercury',st:'mercury',frame:'#5a6460'},
 saturnv:{win:'apollo',st:'apollo',frame:'#8d9196'},soyuz:{win:'apollo',st:'apollo',frame:'#8d9196'},lm:{win:'lm',st:'lm',frame:'#7b7f84'},
 cassini:{win:'wide',st:'mission',frame:'#1b2230'},dawn:{win:'wide',st:'mission',frame:'#1b2230'},stardust:{win:'wide',st:'mission',frame:'#1b2230'},ds1:{win:'wide',st:'mission',frame:'#1b2230'}};
const ckG=new THREE.Group();ship.add(ckG);const CKTEX={};
const ckPhoto=(n,rep)=>CKTEX[n+(rep||'')]||(CKTEX[n+(rep||'')]=(()=>{const t=new THREE.TextureLoader().load('tex/'+n+'.jpg');t.encoding=THREE.sRGBEncoding;t.anisotropy=8;if(rep){t.wrapS=THREE.RepeatWrapping;t.repeat.set(rep,1);}return t;})());
// painted panels: switches, gauges, warning lights and keypads laid out the way each craft had them
function ckPaint(style,w,h,seed){return ctex(w,h,(x,W,H)=>{const r=rng(seed),S={gemini:['#1b1c1f','#2a2c31','#e8e8e8','#f2f2f2'],mercury:['#4f5a56','#5d6964','#f0f0e8','#ffffff'],apollo:['#8a8e93','#9a9ea3','#1b1b1b','#f4f4f4'],lm:['#7d8186','#8d9196','#1d1d1d','#f4f4f4'],mission:['#0d1420','#152034','#6fe3ff','#9ad8ff']}[style];
 x.fillStyle=S[0];x.fillRect(0,0,W,H);const cols=Math.max(2,Math.round(W/170)),rows=Math.max(1,Math.round(H/150)),pw=W/cols,ph=H/rows;
 for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){const X=i*pw+5,Y=j*ph+5,PW=pw-10,PH=ph-10;x.fillStyle=S[1];x.fillRect(X,Y,PW,PH);x.strokeStyle='rgba(0,0,0,.5)';x.lineWidth=2;x.strokeRect(X,Y,PW,PH);
  for(const[dx,dy]of[[6,6],[PW-6,6],[6,PH-6],[PW-6,PH-6]]){x.fillStyle='#bbb';x.beginPath();x.arc(X+dx,Y+dy,2,0,7);x.fill();}
  const kind=style==='mission'?'screen':(style==='apollo'||style==='lm')&&i===1&&j===0?'dsky':r()<.35?'gauges':r()<.5?'lights':'switches';
  if(kind==='screen'){x.fillStyle='#050a12';x.fillRect(X+8,Y+8,PW-16,PH-16);x.strokeStyle=S[2];x.lineWidth=2;x.beginPath();for(let k=0;k<PW-20;k+=4)x.lineTo(X+10+k,Y+PH/2+Math.sin(k*.05+r()*6)*PH*.18*r());x.stroke();x.fillStyle=S[3];x.font='bold 13px monospace';for(let k=0;k<4;k++)x.fillText(['TLM OK','DSN 70M','RANGE '+(r()*9e5|0),'SNR '+(r()*20).toFixed(1)][k],X+12,Y+22+k*15);}
  else if(kind==='dsky'){x.fillStyle='#1c1c1c';x.fillRect(X+8,Y+8,PW-16,PH*.38);x.fillStyle='#4dff7a';x.font='bold 20px monospace';x.fillText('+'+(r()*99999|0).toString().padStart(5,'0'),X+14,Y+30);x.fillText('NOUN 36',X+14,Y+50);
   for(let a=0;a<3;a++)for(let b=0;b<6;b++){x.fillStyle='#e6e6e0';x.fillRect(X+10+b*(PW-20)/6,Y+PH*.5+a*PH*.16,(PW-20)/6-4,PH*.13);x.fillStyle='#222';x.font='bold 10px sans-serif';x.fillText('VNE0123456789+-CK'[(a*6+b)%17],X+14+b*(PW-20)/6,Y+PH*.5+a*PH*.16+12);}}
  else if(kind==='gauges'){const n=PW>140?2:1;for(let k=0;k<n;k++){const cx=X+PW/(n*2)*(2*k+1),cy=Y+PH/2,R=Math.min(PW/n,PH)*.36;x.fillStyle='#0b0b0b';x.beginPath();x.arc(cx,cy,R,0,7);x.fill();x.strokeStyle=S[3];x.lineWidth=2;x.beginPath();x.arc(cx,cy,R*.9,0,7);x.stroke();
    for(let t=0;t<12;t++){const a=t/12*6.28;x.beginPath();x.moveTo(cx+Math.cos(a)*R*.72,cy+Math.sin(a)*R*.72);x.lineTo(cx+Math.cos(a)*R*.86,cy+Math.sin(a)*R*.86);x.stroke();}
    const a=r()*6.28;x.strokeStyle='#ffd27a';x.lineWidth=3;x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+Math.cos(a)*R*.7,cy+Math.sin(a)*R*.7);x.stroke();
    if(r()<.3){const g=x.createLinearGradient(0,cy-R,0,cy+R);g.addColorStop(0,'#e8e8e8');g.addColorStop(.5,'#e8e8e8');g.addColorStop(.5,'#222');g.addColorStop(1,'#222');x.fillStyle=g;x.beginPath();x.arc(cx,cy,R*.62,0,7);x.fill();}}}
  else if(kind==='lights'){const n=Math.floor(PW/38),m=Math.floor(PH/30);for(let a=0;a<n;a++)for(let b=0;b<m;b++){x.fillStyle=r()<.15?['#ff4a3a','#ffc531','#4dff7a'][(r()*3)|0]:'#3a3d42';x.fillRect(X+8+a*38,Y+8+b*30,32,22);x.fillStyle='rgba(255,255,255,.55)';x.font='8px sans-serif';x.fillText(['O2','H2O','PWR','RCS','CO2','FUEL'][(a+b)%6],X+11+a*38,Y+22+b*30);}}
  else{const n=Math.floor(PW/26),m=Math.max(1,Math.floor(PH/44));for(let a=0;a<n;a++)for(let b=0;b<m;b++){const cx=X+14+a*26,cy=Y+18+b*44;x.fillStyle=S[2];x.fillRect(cx-6,cy+10,12,3);x.fillStyle='#c9ccd0';x.beginPath();x.arc(cx,cy,5,0,7);x.fill();x.strokeStyle='#e9ecef';x.lineWidth=3;x.beginPath();x.moveTo(cx,cy);x.lineTo(cx,cy+(r()<.5?-12:12));x.stroke();}
   x.fillStyle=S[3];x.font='9px sans-serif';x.fillText(['MAIN BUS A','CABIN FAN','SPS','ECS','COMM','GUIDANCE'][(i+j)%6],X+8,Y+PH-6);}}});}
// the window wall, cut to the shape of the craft's real windows
function ckWindow(kind,frame){return ctex(880,360,(x,W,H)=>{x.fillStyle=frame;x.fillRect(0,0,W,H);x.globalCompositeOperation='destination-out';const P=pts=>{x.beginPath();pts.forEach(([a,b],i)=>i?x.lineTo(a*W,b*H):x.moveTo(a*W,b*H));x.closePath();x.fill();};
 if(kind==='shuttle'){for(let i=0;i<6;i++){const a=.04+i*.155,mid=i===2||i===3;P([[a,mid?.2:.3],[a+.14,mid?.2:.3],[a+.13+(i<3?-.02:.02),.88],[a+.01+(i<3?-.02:.02),.88]]);}}
 else if(kind==='gemini'){P([[.14,.25],[.42,.18],[.44,.85],[.2,.85]]);P([[.58,.18],[.86,.25],[.8,.85],[.56,.85]]);}
 else if(kind==='mercury'){P([[.4,.22],[.6,.22],[.57,.8],[.43,.8]]);}
 else if(kind==='apollo'){P([[.08,.35],[.2,.35],[.2,.65],[.08,.65]]);P([[.8,.35],[.92,.35],[.92,.65],[.8,.65]]);P([[.3,.75],[.4,.2],[.45,.75]]);P([[.55,.75],[.6,.2],[.7,.75]]);x.beginPath();x.arc(.5*W,.48*H,.1*H,0,7);x.fill();}
 else if(kind==='lm'){P([[.12,.82],[.42,.82],[.42,.18]]);P([[.58,.82],[.88,.82],[.58,.18]]);}
 else if(kind==='port'){x.beginPath();x.arc(.5*W,.5*H,.3*H,0,7);x.fill();}
 else if(kind==='wide'){x.beginPath();x.roundRect?x.roundRect(.2*W,.14*H,.6*W,.72*H,30):x.rect(.2*W,.14*H,.6*W,.72*H);x.fill();}
 x.globalCompositeOperation='source-over';
 if(kind==='none'||kind==='wide'){const sc=ckPaint('mission',880,360,7);x.globalCompositeOperation='source-atop';x.drawImage(sc.image,0,0);x.globalCompositeOperation='source-over';}});}
function buildCockpit(k){for(const o of[...ckG.children]){ckG.remove(o);o.traverse(q=>{if(q.geometry)q.geometry.dispose();if(q.material){if(q.material.map&&!Object.values(CKTEX).includes(q.material.map))q.material.map.dispose();q.material.dispose();}});}
 const C=CK[k];if(!C)return;const pl=(w,h,tex,x,y,z,ry,rx)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),std(0xffffff,{map:tex,roughness:.6,metalness:.1}));m.position.set(x,y,z);m.rotation.set(rx||0,ry||0,0,'YXZ');ckG.add(m);return m;};
 const tx=i=>C.ph?ckPhoto(C.ph[i]):ckPaint(C.st,[1024,640,640][i],[180,260,300][i],11+i*7);
 const wm=new THREE.Mesh(new THREE.PlaneGeometry(4.42,1.82),std(0xffffff,{map:ckWindow(C.win,C.frame),alphaTest:.5,roughness:.7,side:THREE.DoubleSide}));wm.position.set(0,3.2,-8.06);ckG.add(wm);
 pl(5.2,.88,C.ph?ckPhoto(C.ph[0],3):tx(0),0,1.95,-6.885,0,0);
 pl(3.1,1.25,tx(1),0,4.27,-7.25,0,PI/2);
 for(const s of[-1,1])pl(1.35,1.5,C.ph?ckPhoto(C.ph[s<0?2:1]):tx(2),s*2.965,3.15,-7.35,-s*PI/2);
 setLayer(ckG,CABIN_L);}

/* ---------- the Astra's outside, modelled in Blender to the same measurements ---------- */
// When it loads it takes the place of the shapes built in code; the cabin, collisions, hatch, flames and glowing lights stay.
loadModel('astra-hull').then(src=>{const keep=new Set(ship.userData.flames);
 astraExt.traverse(o=>{if(o.isMesh&&!keep.has(o))o.visible=false;});
 src.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;o.userData.noMerge=true;
  for(const m of[].concat(o.material)){m.clippingPlanes=astraClip;m.clipIntersection=true;if(/glass/.test(m.name)){m.metalness=.9;m.roughness=.05;m.envMapIntensity=1.6;}if(/engine_glow|nav_|lamp|window_lit/.test(m.name))m.toneMapped=false;}});
 astraExt.add(src);astraModel=src;}).catch(()=>{});
let astraModel=null;
// from inside the ship the hull that wraps the cabin is cut away (its nose sits in front of the windshield),
// so the windshield and windows look out into space while the wings and engines stay in view
const ASTRA_BOX=[[1,0,0,-4.05],[-1,0,0,-4.05],[0,1,0,-7.2],[0,-1,0,-.6],[0,0,1,-9.7],[0,0,-1,-15]].map(a=>new THREE.Plane(new V3(a[0],a[1],a[2]),a[3]));
const astraClip=ASTRA_BOX.map(p=>p.clone()),_v3c=new V3(),_m4c=new THREE.Matrix4();renderer.localClippingEnabled=true;
function updAstraClip(){if(!astraModel)return;const c=camera.getWorldPosition(_v3c);ship.updateMatrixWorld();c.applyMatrix4(_m4c.copy(ship.matrixWorld).invert());
 const ins=ship.visible&&astraExt.visible&&Math.abs(c.x)<3.9&&c.y>-.3&&c.y<6.2&&c.z>-14.6&&c.z<9.4;
 for(let i=0;i<6;i++){if(ins)astraClip[i].copy(ASTRA_BOX[i]).applyMatrix4(ship.matrixWorld);else astraClip[i].set(ASTRA_BOX[i].normal,1e9);}}

/* ---------- astronaut characters ---------- */
const COLS=[0xff5a1f,0x2f9bff,0x3ccf6e,0xffc531,0xc061ff,0xff4f8b,0x2fd5d0,0xe8e8e8];
const SUITS=[['White',0xf2f3f5],['Orange',0xf08a24],['Charcoal',0x454a54],['Blue',0x2f6fd0],['Red',0xc0392b],['Green',0x2e8b57],['Yellow',0xf2c230],['Purple',0x7a4fd0],['Black',0x1c1f25],['Pink',0xff6fb0],['Teal',0x1fb5a8],['Sky',0x6fc6ff]];
const VISORS=[['Gold',0xd9a441],['Silver',0xc8d0d8],['Cyan',0x3ab8f0],['Rose',0xff6b9a],['Smoke',0x22262e]];
const HELMS=['Classic','Bubble','Visor band'],PACKS=['Standard','Twin tanks','Jet wings'];
const ACCN=['Orange','Blue','Green','Yellow','Purple','Pink','Teal','White'];
const stStr=st=>[st.s,st.a,st.v,st.h,st.b,st.m||0].join('.');
function parseSt(s){if(typeof s!=='string')return null;const a=s.split('.').map(Number);if((a.length!==5&&a.length!==6)||!a.every(Number.isInteger))return null;return{s:cl(a[0],0,SUITS.length-1),a:cl(a[1],0,7),v:cl(a[2],0,4),h:cl(a[3],0,2),b:cl(a[4],0,2),m:a.length>5?cl(a[5],0,6):0};}
const _rr=(w,h,r)=>{const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;};
function tagTex(name,col){return ctex(256,64,(x,w,h)=>{x.fillStyle='rgba(17,20,27,.75)';x.beginPath();x.roundRect?x.roundRect(4,8,w-8,h-16,20):x.rect(4,8,w-8,h-16);x.fill();x.fillStyle='#'+new THREE.Color(col).getHexString();x.beginPath();x.arc(30,32,9,0,7);x.fill();x.fillStyle='#fff';x.font='600 26px system-ui,sans-serif';x.textBaseline='middle';x.fillText(name,48,33,w-60);});}
function makeAvatar(st,name,preview){
 if(st.m>0){needSuit(st.m);const R=rigAvatar(st,name,preview);if(R)return R;}
 const sc=SUITS[st.s][1],ac=COLS[st.a],vc=VISORS[st.v][1],g=new THREE.Group(),body=new THREE.Group();g.add(body);
 const suit=std(sc,{roughness:.82,normalMap:fabricN,normalScale:new THREE.Vector2(.1,.1)}),acc=std(ac,{roughness:.45}),dk=std(0x2b303a,{roughness:.6}),
  mt=std(0xb8bec8,{metalness:.85,roughness:.3,envMap:envT}),vis=std(vc,{metalness:.95,roughness:.07,envMap:envT,envMapIntensity:1.5}),pk=std(st.s===0?0xe4e7eb:sc,{roughness:.6});
 const add=(geo,m,x,y,z,par)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;(par||body).add(o);return o;};
 // torso, hips, belt, chest unit
 const tp=[[0,.88],[.17,.89],[.22,.95],[.245,1.08],[.258,1.22],[.272,1.34],[.252,1.43],[.18,1.49],[.07,1.51],[0,1.51]].map(([r,y])=>new THREE.Vector2(r,y));
 add(new THREE.LatheGeometry(tp,22),suit,0,0,0).scale.z=.78;
 add(new THREE.SphereGeometry(.2,16,10),suit,0,.93,0).scale.set(1.08,.55,.82);
 const belt=add(new THREE.TorusGeometry(.23,.032,8,26),dk,0,.99,0);belt.rotation.x=PI/2;belt.scale.set(1,.8,1);
 const band=add(new THREE.TorusGeometry(.262,.022,8,26),acc,0,1.31,0);band.rotation.x=PI/2;band.scale.set(1,.8,1);
 add(new THREE.BoxGeometry(.25,.14,.08),std(0xdfe2e6,{roughness:.5}),0,1.2,-.2);
 [0xff4040,0x40ff80,0x40c0ff].forEach((c,i)=>add(new THREE.SphereGeometry(.016,8,6),new THREE.MeshBasicMaterial({color:c}),-.07+i*.07,1.22,-.245));
 add(new THREE.BoxGeometry(.14,.03,.02),acc,0,1.15,-.243);
 const ring=add(new THREE.TorusGeometry(.135,.04,10,24),mt,0,1.51,0);ring.rotation.x=PI/2;
 // helmet
 const head=new THREE.Group();head.position.set(0,1.67,0);body.add(head);
 if(st.h===1){const gm=std(0xdff2ff,{transparent:true,opacity:.22,roughness:.02,metalness:.3,envMap:envT,envMapIntensity:1.6,depthWrite:false});add(new THREE.SphereGeometry(.235,28,20),gm,0,0,0,head).castShadow=false;
  add(new THREE.SphereGeometry(.118,18,14),std(0x2a2a30,{roughness:.9}),0,-.01,0,head).scale.set(1,1.15,1.05);
  const gg=add(new THREE.CylinderGeometry(.122,.122,.045,20,1,true,PI-1.2,2.4),new THREE.MeshBasicMaterial({color:vc,side:THREE.DoubleSide}),0,.02,0,head);
  for(const s of[-1,1])add(new THREE.SphereGeometry(.03,8,6),dk,s*.12,-.02,0,head);}
 else if(st.h===2){add(new THREE.IcosahedronGeometry(.215,1),std(sc,{roughness:.5,flatShading:true}),0,0,0,head).scale.set(1,1.06,1.1);
  add(new THREE.CylinderGeometry(.218,.218,.07,24,1,true,PI-1.15,2.3),new THREE.MeshBasicMaterial({color:vc,side:THREE.DoubleSide}),0,.01,0,head).scale.z=1.1;
  add(new THREE.BoxGeometry(.03,.09,.16),acc,0,.22,.02,head);for(const s of[-1,1])add(new THREE.BoxGeometry(.03,.07,.1),dk,s*.21,0,.02,head);}
 else{add(new THREE.SphereGeometry(.205,26,18),std(st.s===0?0xf4f5f7:sc,{roughness:.35,metalness:.1,envMap:envT,envMapIntensity:.4}),0,0,0,head);
  add(new THREE.SphereGeometry(.2085,30,18,PI*1.5-1.15,2.3,.72,1.24),dk,0,0,0,head).castShadow=false;const v=add(new THREE.SphereGeometry(.2125,30,18,PI*1.5-1.05,2.1,.8,1.08),vis,0,0,0,head);v.castShadow=false;
  for(const s of[-1,1]){add(new THREE.BoxGeometry(.04,.05,.07),dk,s*.2,.07,-.02,head);add(new THREE.CircleGeometry(.014,8),new THREE.MeshBasicMaterial({color:0xfff4d0}),s*.2,.07,-.057,head).rotation.y=PI;}}
 // life support pack
 if(st.b===1){for(const s of[-1,1]){add(new THREE.CylinderGeometry(.088,.088,.5,16),mt,s*.1,1.17,.3);add(new THREE.SphereGeometry(.088,14,8),mt,s*.1,1.42,.3);add(new THREE.SphereGeometry(.088,14,8),mt,s*.1,.92,.3);}
  add(new THREE.BoxGeometry(.32,.08,.1),dk,0,1.3,.24);add(new THREE.CylinderGeometry(.02,.02,.1,8),acc,0,1.47,.3);}
 else if(st.b===2){add(new THREE.ExtrudeGeometry(_rr(.34,.4,.06),{depth:.16,bevelEnabled:true,bevelThickness:.02,bevelSize:.02,bevelSegments:2}),pk,0,1.18,.2);
  for(const s of[-1,1]){const f=add(new THREE.BoxGeometry(.32,.03,.2),acc,s*.3,1.22,.32);f.rotation.z=s*.5;add(new THREE.CylinderGeometry(.045,.06,.12,12),dk,s*.09,.92,.34);}}
 else{add(new THREE.ExtrudeGeometry(_rr(.42,.52,.07),{depth:.17,bevelEnabled:true,bevelThickness:.025,bevelSize:.025,bevelSegments:2}),pk,0,1.19,.2);
  add(new THREE.BoxGeometry(.43,.04,.2),acc,0,1.3,.29);for(let i=0;i<3;i++)add(new THREE.BoxGeometry(.28,.015,.01),dk,0,1.08+i*.04,.4);}
 add(new THREE.CylinderGeometry(.006,.006,.34,5),mt,.14,1.58,.3);const tipG=glowSprite(ac,.9,.09);tipG.position.set(.14,1.76,.3);body.add(tipG);
 // limbs with knees and elbows
 const limb=(x,y,l1,l2,r1,r2,leg)=>{const p=new THREE.Group();p.position.set(x,y,0);body.add(p);
  add(new THREE.SphereGeometry(r1*1.1,12,8),suit,0,0,0,p);add(new THREE.CylinderGeometry(r1,r1*.9,l1,12),suit,0,-l1/2,0,p);
  const k=new THREE.Group();k.position.y=-l1;p.add(k);add(new THREE.SphereGeometry(r2*1.15,12,8),leg?acc:suit,0,0,0,k);add(new THREE.CylinderGeometry(r2,r2*.88,l2,12),suit,0,-l2/2,0,k);
  if(leg){add(new THREE.CylinderGeometry(r2*1.12,r2*1.12,.05,12),dk,0,-l2+.06,0,k);const b=add(new THREE.ExtrudeGeometry(_rr(.15,.3,.06),{depth:.11,bevelEnabled:true,bevelThickness:.02,bevelSize:.02,bevelSegments:2}),dk,0,-l2+.07,-.04,k);b.rotation.x=PI/2;}
  else{add(new THREE.CylinderGeometry(r2*1.1,r2*1.1,.05,12),acc,0,-l2+.02,0,k);add(new THREE.SphereGeometry(.058,12,10),dk,0,-l2-.05,0,k).scale.set(.85,1.1,1.1);}
  return{p,k};};
 const legL=limb(-.115,.9,.42,.4,.09,.078,1),legR=limb(.115,.9,.42,.4,.09,.078,1),armL=limb(-.315,1.38,.3,.28,.072,.063),armR=limb(.315,1.38,.3,.28,.072,.063);
 {const p=add(new THREE.CircleGeometry(.045,16),acc,-.39,1.28,0);p.rotation.y=-PI/2;}
 for(const a of[armL,armR])add(new THREE.SphereGeometry(.095,14,10),acc,0,.02,0,a.p).scale.set(1.05,.8,1);
 for(const l of[legL,legR]){add(new THREE.SphereGeometry(.07,12,8),acc,0,0,-.05,l.k).scale.set(1,.85,.6);add(new THREE.TorusGeometry(.082,.016,6,16),acc,0,-.31,0,l.k).rotation.x=PI/2;}
 add(new THREE.BoxGeometry(.16,.018,.01),new THREE.MeshBasicMaterial({color:ac}),0,1.265,-.242);
 // blaster in the right hand
 const bl=new THREE.Group();bl.position.set(0,-.34,0);armR.k.add(bl);
 add(new THREE.BoxGeometry(.06,.26,.08),std(0xe9ebef,{roughness:.5}),0,-.06,0,bl);add(new THREE.CylinderGeometry(.018,.022,.16,10),std(0x2b303a,{roughness:.6}),0,-.25,0,bl);// its own material: a skinned one can't be shared with an unskinned mesh
 add(new THREE.BoxGeometry(.012,.2,.02),new THREE.MeshBasicMaterial({color:ac}),.034,-.06,0,bl);
 const flame=glowSprite(0xffa040,0,0);flame.position.set(0,.85,.42);flame.scale.set(1.2,1.6,1);g.add(flame);
 const J=skinCartoon(body,[head,legL.p,legL.k,legR.p,legR.k,armL.p,armL.k,armR.p,armR.k],bl);
 let tag=null,hpBar=null;
 if(!preview){const tt=tagTex(name,ac);tt.__tag=1;tag=new THREE.Sprite(new THREE.SpriteMaterial({map:tt,transparent:true,depthWrite:false}));tag.position.y=2.2;tag.scale.set(1.7,.42,1);g.add(tag);
  hpBar=new THREE.Sprite(new THREE.SpriteMaterial({color:0x3ccf6e,depthWrite:false}));hpBar.position.y=1.98;hpBar.scale.set(.8,.06,1);g.add(hpBar);}
 if(J)return{g,body,legL:J[1],legR:J[3],kneeL:J[2],kneeR:J[4],armL:J[5],armR:J[7],elbL:J[6],elbR:J[8],flame,tag,hpBar,head:J[0],gunG:bl};
 return{g,body,legL:legL.p,legR:legR.p,kneeL:legL.k,kneeR:legR.k,armL:armL.p,armR:armR.p,elbL:armL.k,elbR:armR.k,flame,tag,hpBar,head,gunG:bl};}
// the cartoon astronaut as one skinned mesh per material: every piece rides the bone of the joint it hangs from,
// so a crewmate costs about ten draws instead of forty, with the same poses. The blaster stays separate (it gets swapped).
function skinCartoon(body,joints,keep){try{body.updateMatrixWorld(true);
 const bones=[],map=new Map(),root=new THREE.Bone();bones.push(root);map.set(body,0);
 const boneFor=o=>{if(map.has(o))return map.get(o);const par=boneFor(o.parent),b=new THREE.Bone();b.position.copy(o.position);b.quaternion.copy(o.quaternion);bones[par].add(b);bones.push(b);map.set(o,bones.length-1);return bones.length-1;};
 for(const j of joints)boneFor(j);
 const inv=new THREE.Matrix4().copy(body.matrixWorld).invert(),bins=new Map(),drop=[];
 body.traverse(o=>{if(!o.isMesh)return;for(let q=o;q;q=q.parent)if(q===keep)return;let own=o.parent;while(own&&!map.has(own))own=own.parent;if(!own)return;
  const M=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld),g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(M);if(M.determinant()<0){const p=g.attributes.position.array,n=g.attributes.normal&&g.attributes.normal.array;for(let i=0;i<p.length;i+=9)for(let k=0;k<3;k++){const t=p[i+3+k];p[i+3+k]=p[i+6+k];p[i+6+k]=t;if(n){const u=n[i+3+k];n[i+3+k]=n[i+6+k];n[i+6+k]=u;}}}
  for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal'&&k!=='uv')g.deleteAttribute(k);if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
  const bi=map.get(own),m=o.material;(bins.get(m)||bins.set(m,[]).get(m)).push({g,bi});drop.push(o);});
 for(const o of drop){o.parent.remove(o);}
 const groups=[...map.keys()].filter(o=>o!==body);
 body.add(root);
 for(const[m,list]of bins){let n=0;for(const e of list)n+=e.g.attributes.position.count;
  const P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),SI=new Uint16Array(n*4),SW=new Float32Array(n*4);let o=0;
  for(const e of list){const c=e.g.attributes.position.count;P.set(e.g.attributes.position.array,o*3);if(e.g.attributes.normal)N.set(e.g.attributes.normal.array,o*3);U.set(e.g.attributes.uv.array.subarray(0,c*2),o*2);for(let i=0;i<c;i++){SI[(o+i)*4]=e.bi;SW[(o+i)*4]=1;}o+=c;e.g.dispose();}
  const G2=new THREE.BufferGeometry();G2.setAttribute('position',new THREE.BufferAttribute(P,3));G2.setAttribute('normal',new THREE.BufferAttribute(N,3));G2.setAttribute('uv',new THREE.BufferAttribute(U,2));
  G2.setAttribute('skinIndex',new THREE.BufferAttribute(SI,4));G2.setAttribute('skinWeight',new THREE.BufferAttribute(SW,4));
  m.skinning=true;const sm=new THREE.SkinnedMesh(G2,m);sm.castShadow=true;sm.receiveShadow=true;sm.frustumCulled=false;body.add(sm);sm.userData.skin=1;}
 // keep anything that was not a mesh (the antenna glow, the blaster) on its joint's bone
 for(const gr of groups){for(const c of[...gr.children])if(!map.has(c)){bones[map.get(gr)].add(c);}gr.parent&&gr.parent.remove(gr);}
 body.updateMatrixWorld(true);const sk=new THREE.Skeleton(bones);body.traverse(o=>{if(o.isSkinnedMesh)o.bind(sk);});
 return joints.map(j=>bones[map.get(j)]);}catch(e){console.warn('skin',e);return null;}}
function disposeObj(o){o.traverse(q=>{if(q.geometry)q.geometry.dispose();if(q.material)[].concat(q.material).forEach(m=>{if(m.map&&m.map.__tag){KEEP.delete(m.map);m.map.dispose();}m.dispose();});});}
// pose: walking phase/speed, floating, aiming pitch, waving
function poseAvatar(a,o){const sw=o.float?0:Math.sin(o.ph)*.65*Math.min(1,o.sp/3);
 if(o.float){a.legL.rotation.x=.35+Math.sin(o.t*.8)*.15;a.legR.rotation.x=.18-Math.sin(o.t*.8)*.15;a.kneeL.rotation.x=-.5;a.kneeR.rotation.x=-.35;a.armL.rotation.set(.2,0,-.5);a.elbL.rotation.x=.5;}
 else{a.legL.rotation.x=sw;a.legR.rotation.x=-sw;a.kneeL.rotation.x=-Math.max(0,-sw)*1.1-.05;a.kneeR.rotation.x=-Math.max(0,sw)*1.1-.05;a.armL.rotation.set(-sw*.8,0,-.08);a.elbL.rotation.x=.25;}
 a.armR.rotation.set(o.ko?0:PI/2+o.pt,0,0);a.elbR.rotation.x=0;
 if(o.wave){a.armL.rotation.set(0,0,-2.6-Math.sin(o.t*12)*.35);a.elbL.rotation.x=0;}
 // crouched: hips drop, knees bend, feet stay on the ground
 const c=a.crK=(a.crK||0)+((o.cr&&!o.ko&&!o.float?1:0)-(a.crK||0))*.22;if(c>.01){a.legL.rotation.x=lerp(a.legL.rotation.x,1.25+sw*.35,c);a.legR.rotation.x=lerp(a.legR.rotation.x,.75-sw*.35,c);a.kneeL.rotation.x=lerp(a.kneeL.rotation.x,-1.75,c);a.kneeR.rotation.x=lerp(a.kneeR.rotation.x,-1.75,c);}
 a.body.position.y=-.36*c;
 a.head.rotation.x=cl(-o.pt*.5,-.5,.5);a.body.rotation.x=o.float?.12:0;if(a.rig)a.rig();}

/* ---------- wardrobe preview ---------- */
const wScene=new THREE.Scene(),wCam=new THREE.PerspectiveCamera(30,1,.1,60);
wScene.background=new THREE.Color(0x0d1119);
{wScene.add(new THREE.HemisphereLight(0xd8e4ff,0x2a2a36,.9));const k=new THREE.DirectionalLight(0xffffff,1.3);k.position.set(2,4,-3);wScene.add(k);const r=new THREE.DirectionalLight(0x6fb8ff,.9);r.position.set(-3,2,3);wScene.add(r);
 const d=new THREE.Mesh(new THREE.CylinderGeometry(.75,.8,.08,48),std(0x2b303a,{metalness:.6,roughness:.35,envMap:envT}));d.position.y=-.04;wScene.add(d);
 const rg=new THREE.Mesh(new THREE.TorusGeometry(.77,.015,8,64),new THREE.MeshBasicMaterial({color:0x6fe3ff}));rg.rotation.x=PI/2;wScene.add(rg);}
wCam.position.set(0,1.2,-4.8);wCam.lookAt(0,.97,0);
let wAv=null,wYaw=0;
function wardrobeAvatar(st){if(wAv){wScene.remove(wAv.g);disposeObj(wAv.g);}wAv=makeAvatar(st,'',true);wAv.g.rotation.y=wYaw;wScene.add(wAv.g);poseAvatar(wAv,{ph:0,sp:0,pt:-.3,t:0});}

/* ---------- real spacesuits (NASA models) with an automatic skeleton ---------- */
// joints measured on each suit, as fractions of its height: hip [x,y], knee y, shoulder/elbow/wrist [x,y], neck y
const SUITM=[
 {name:'Cartoon (classic)'},
 {name:'Spacewalk suit (EMU)',f:'suit-emu',ry:PI,j:{hip:[.10,.45],knee:.26,sh:[.17,.74],el:[.31,.71],wr:[.42,.68],neck:.80}},
 {name:'Shuttle EVA suit',f:'suit-eva',ry:PI,j:{hip:[.088,.44],knee:.235,sh:[.19,.75],el:[.23,.66],wr:[.22,.60],neck:.80}},
 {name:'Orange launch suit',f:'suit-aces',j:{hip:[.077,.45],knee:.26,sh:[.15,.81],el:[.19,.675],wr:[.175,.565],neck:.85}},
 {name:'Gemini suit',f:'suit-gemini',j:{hip:[.07,.45],knee:.26,sh:[.12,.82],el:[.185,.65],wr:[.225,.49],neck:.85}},
 {name:'Mercury suit',f:'suit-mercury',j:{hip:[.055,.45],knee:.26,sh:[.11,.81],el:[.187,.63],wr:[.22,.49],neck:.86}},
 // the crew's own suit, modelled in Blender (joint heights as built: hips .86 m, knees .48, shoulders 1.42, elbows 1.15, wrists .90, neck 1.52 of 1.86)
 {name:'Astra suit',f:'suit-astra',ry:PI,j:{hip:[.054,.462],knee:.258,sh:[.108,.763],el:[.148,.618],wr:[.175,.484],neck:.817}},
];
const SUITSRC={};let suitVer=0;
function needSuit(m){const S=SUITM[m];if(!S||!S.f||SUITSRC[S.f])return;SUITSRC[S.f]='loading';
 loadModel(S.f).then(src=>{SUITSRC[S.f]=src;suitVer++;if(typeof onSuitLoaded==='function')onSuitLoaded();}).catch(()=>{SUITSRC[S.f]=null;});}
const _sv=new V3(),_sa=new V3(),_sb=new V3();
function segDist(p,a,b){_sa.subVectors(b,a);const t=cl(_sb.subVectors(p,a).dot(_sa)/Math.max(1e-9,_sa.lengthSq()),0,1);return _sv.copy(a).addScaledVector(_sa,t).distanceTo(p);}
function rigAvatar(st,name,preview){const S=SUITM[st.m],src=S&&S.f?SUITSRC[S.f]:null;if(!src||src==='loading')return null;
 const H=1.86,J=S.j,root=new THREE.Group(),rq=new THREE.Quaternion().setFromAxisAngle(new V3(0,1,0),S.ry||0);src.updateMatrixWorld(true);
 // geometry of the suit, baked into one frame with feet on the ground
 const parts=[];const bb=new THREE.Box3();src.traverse(o=>{if(!o.isMesh)return;const g=o.geometry,p=deq(g.attributes.position),n=g.attributes.normal?deq(g.attributes.normal):null,nm=new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
  const pb=new THREE.Box3();for(let i=0;i<p.length;i+=3){_sv.set(p[i],p[i+1],p[i+2]).applyMatrix4(o.matrixWorld).applyQuaternion(rq);p[i]=_sv.x;p[i+1]=_sv.y;p[i+2]=_sv.z;pb.expandByPoint(_sv);}
  if(n)for(let i=0;i<n.length;i+=3){_sv.set(n[i],n[i+1],n[i+2]).applyMatrix3(nm).applyQuaternion(rq).normalize();n[i]=_sv.x;n[i+1]=_sv.y;n[i+2]=_sv.z;}
  parts.push({o,p,n,pb});bb.union(pb);});
 const h0=bb.max.y-bb.min.y;
 // drop loose props standing next to a suit (a ventilator case, say)
 const mx=(bb.min.x+bb.max.x)/2,keep=parts.filter(q=>!(q.pb.max.y-bb.min.y<.3*h0&&q.pb.max.x-q.pb.min.x>.12*h0&&Math.abs((q.pb.min.x+q.pb.max.x)/2-mx)>.06*h0));
 const kb=new THREE.Box3();keep.forEach(q=>kb.union(q.pb));const k=H/(kb.max.y-kb.min.y),cx=(kb.min.x+kb.max.x)/2,cz=(kb.min.z+kb.max.z)/2,y0=kb.min.y;
 const P=(x,y)=>new V3(x*H,y*H,0);
 const jt={hip:P(0,J.hip[1]),neck:P(0,J.neck),top:P(0,1),thL:P(-J.hip[0],J.hip[1]),thR:P(J.hip[0],J.hip[1]),knL:P(-J.hip[0],J.knee),knR:P(J.hip[0],J.knee),ftL:P(-J.hip[0],0),ftR:P(J.hip[0],0),
  shL:P(-J.sh[0],J.sh[1]),shR:P(J.sh[0],J.sh[1]),elL:P(-J.el[0],J.el[1]),elR:P(J.el[0],J.el[1]),wrL:P(-J.wr[0],J.wr[1]),wrR:P(J.wr[0],J.wr[1])};
 // some suits hold their arms bent forward: find how far forward each elbow and wrist really is
 for(const n of['elL','elR','wrL','wrR']){const j=jt[n],r=.045*H,zs=[];for(const q of keep){const p=q.p;for(let i=0;i<p.length;i+=3)if(Math.abs((p[i]-cx)*k-j.x)<r&&Math.abs((p[i+1]-y0)*k-j.y)<r)zs.push((p[i+2]-cz)*k);}
  if(zs.length>12){zs.sort((a,b)=>a-b);j.z=(zs[zs.length*.1|0]+zs[zs.length*.9|0])/2;}}
 const hand=s=>jt['wr'+s].clone().addScaledVector(jt['wr'+s].clone().sub(jt['el'+s]),.55);
 // bones, all unrotated in the bind pose
 const B={},mk=(n,par,at)=>{const b=new THREE.Bone();b.name=n;b.position.copy(at);if(par){b.position.sub(B[par].userData.at);B[par].add(b);}b.userData.at=at.clone();B[n]=b;return b;};
 mk('hips',null,jt.hip);mk('torso','hips',jt.hip);mk('head','torso',jt.neck);
 for(const s of['L','R']){mk('ua'+s,'torso',jt['sh'+s]);mk('fa'+s,'ua'+s,jt['el'+s]);mk('th'+s,'hips',jt['th'+s]);mk('sh'+s,'th'+s,jt['kn'+s]);}
 const SEG=[['torso',jt.hip,jt.neck,.13],['head',jt.neck,jt.top,.1]];
 for(const s of['L','R'])SEG.push(['ua'+s,jt['sh'+s],jt['el'+s],.05],['fa'+s,jt['el'+s],hand(s),.045],['th'+s,jt['th'+s],jt['kn'+s],.07],['sh'+s,jt['kn'+s],jt['ft'+s],.055]);
 const names=Object.keys(B),bones=names.map(n=>B[n]),bi=n=>names.indexOf(n);
 const body=new THREE.Group();root.add(body);body.add(B.hips);body.updateMatrixWorld(true);
 const skel=new THREE.Skeleton(bones);const tint=new THREE.Color(1,1,1).lerp(new THREE.Color(SUITS[st.s][1]),.7),vc=new THREE.Color(VISORS[st.v][1]);
 for(const q of keep){const g=new THREE.BufferGeometry(),src2=q.o.geometry,p=q.p,cnt=p.length/3,si=new Uint16Array(cnt*4),sw=new Float32Array(cnt*4);
  for(let i=0;i<p.length;i+=3){p[i]=(p[i]-cx)*k;p[i+1]=(p[i+1]-y0)*k;p[i+2]=(p[i+2]-cz)*k;}
  for(let i=0;i<cnt;i++){_sb.set(p[i*3],p[i*3+1],p[i*3+2]);let b1=0,b2=0,d1=1e9,d2=1e9;const pt=_sb.clone();
   for(const[n,a,b,r]of SEG){const d=segDist(pt,a,b)/H-r;if(d<d1){d2=d1;b2=b1;d1=d;b1=bi(n);}else if(d<d2){d2=d;b2=bi(n);}}
   const w1=d2-d1>.04?1:.5+(d2-d1)/.08;si[i*4]=b1;si[i*4+1]=b2;sw[i*4]=w1;sw[i*4+1]=1-w1;}
  g.setAttribute('position',new THREE.BufferAttribute(p,3));if(q.n)g.setAttribute('normal',new THREE.BufferAttribute(q.n,3));else g.computeVertexNormals();
  if(src2.attributes.uv)g.setAttribute('uv',src2.attributes.uv);if(src2.index)g.setIndex(src2.index);g.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4));
  const mats=[].concat(q.o.material).map(m=>{const c=m.clone();c.skinning=true;const c0=m.userData.c0||m.color,lum=c0.r*.3+c0.g*.59+c0.b*.11;
   // parts named 'accent' wear the player's own colour, and 'glow_accent' lights up in it
   if(/accent/i.test(m.name||'')){c.color.setHex(COLS[st.a]);if(/glow/i.test(m.name))c.emissive.setHex(COLS[st.a]);}
   else if(/glass|visor|gold/i.test(m.name||''))c.color.copy(vc);else if(lum>.45||m.map)c.color.copy(c0).multiply(tint);return c;});
  for(const gr of src2.groups)g.addGroup(gr.start,gr.count,gr.materialIndex);
  const sm=new THREE.SkinnedMesh(g,mats.length===1?mats[0]:mats);sm.castShadow=sm.receiveShadow=true;sm.frustumCulled=false;body.add(sm);sm.bind(skel);}
 // neutral pose: arms and legs hang straight down
 const down=new V3(0,-1,0),W0={},dirOf=(n,c)=>c.clone().sub(B[n].userData.at).normalize();
 const lim={uaL:dirOf('uaL',jt.elL),uaR:dirOf('uaR',jt.elR),faL:dirOf('faL',jt.wrL),faR:dirOf('faR',jt.wrR),thL:dirOf('thL',jt.knL),thR:dirOf('thR',jt.knR),shL:dirOf('shL',jt.ftL),shR:dirOf('shR',jt.ftR)};
 for(const n of names){W0[n]=lim[n]?new THREE.Quaternion().setFromUnitVectors(lim[n],down):new THREE.Quaternion();}
 const parentOf=n=>B[n].parent&&B[n].parent.isBone?B[n].parent.name:null;
 const prox={},PX=['head','legL','legR','kneeL','kneeR','armL','armR','elbL','elbR'],MAP={head:'head',legL:'thL',legR:'thR',kneeL:'shL',kneeR:'shR',armL:'uaL',armR:'uaR',elbL:'faL',elbR:'faR'};
 for(const p of PX)prox[p]=new THREE.Object3D();
 const _r=new THREE.Quaternion(),_w=new THREE.Quaternion();
 function rig(){for(const p of PX){const n=MAP[p],par=parentOf(n),wp=par?W0[par]:null;_r.setFromEuler(prox[p].rotation);
   // turn relative to the parent as if the parent stood in its neutral pose
   _w.copy(_r).multiply(W0[n]);if(wp)_w.premultiply(_q2.copy(wp).invert());B[n].quaternion.copy(_w);}
  for(const n of['hips','torso'])B[n].quaternion.identity();
  for(const n of names)if(!MAP_INV[n]&&W0[n]&&n!=='hips'&&n!=='torso'){const par=parentOf(n);B[n].quaternion.copy(W0[n]);if(par)B[n].quaternion.premultiply(_q2.copy(W0[par]).invert());}}
 const MAP_INV={};for(const p in MAP)MAP_INV[MAP[p]]=p;const _q2=new THREE.Quaternion();
 // blaster in the right glove
 const ac=COLS[st.a],bl=new THREE.Group(),hr=hand('R'),fd=hr.clone().sub(jt.elR);bl.position.copy(fd);bl.quaternion.setFromUnitVectors(down,fd.clone().normalize());B.faR.add(bl);
 const dk=std(0x2b303a,{roughness:.6});[[new THREE.BoxGeometry(.06,.26,.08),std(0xe9ebef,{roughness:.5}),-.02],[new THREE.CylinderGeometry(.018,.022,.16,10),dk,-.2],[new THREE.BoxGeometry(.012,.2,.02),new THREE.MeshBasicMaterial({color:ac}),-.02]].forEach(([geo,m,y],i)=>{const o=new THREE.Mesh(geo,m);o.position.set(i===2?.034:0,y,.05);bl.add(o);});
 const flame=glowSprite(0xffa040,0,0);flame.position.set(0,.9,.42);flame.scale.set(1.2,1.6,1);root.add(flame);
 let tag=null,hpBar=null;
 if(!preview){const tt=tagTex(name,ac);tt.__tag=1;tag=new THREE.Sprite(new THREE.SpriteMaterial({map:tt,transparent:true,depthWrite:false}));tag.position.y=2.2;tag.scale.set(1.7,.42,1);root.add(tag);
  hpBar=new THREE.Sprite(new THREE.SpriteMaterial({color:0x3ccf6e,depthWrite:false}));hpBar.position.y=1.98;hpBar.scale.set(.8,.06,1);root.add(hpBar);}
 rig();
 return Object.assign({g:root,body,flame,tag,hpBar,rig,gunG:bl},prox);}
/* ---------- fewer draw calls: static parts that share a material become one mesh ---------- */
// Phones and tablets slow down with hundreds of small draws. Within each group (so showing and hiding whole groups
// still works), solid parts with the same material, layer and shadow settings are baked together. Moving, see-through
// and animated parts are left alone.
const MERGE_ATTR=['position','normal','uv','uv2','color'];
function mergeGeos(list){const g0=list[0].geometry,keys=MERGE_ATTR.filter(k=>g0.attributes[k]),sz={};for(const k of keys)sz[k]=g0.attributes[k].itemSize;
 let nv=0,ni=0;for(const o of list){const g=o.geometry;nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count;}
 const out={};for(const k of keys)out[k]=new Float32Array(nv*sz[k]);const idx=nv>65535?new Uint32Array(ni):new Uint16Array(ni);
 let vo=0,io=0;const v=new V3(),nm=new THREE.Matrix3();
 for(const o of list){o.updateMatrix();const g=o.geometry,M=o.matrix,c=g.attributes.position.count,flip=M.determinant()<0;nm.getNormalMatrix(M);
  for(const k of keys){const d=deq(g.attributes[k]),dst=out[k];
   if(k==='position')for(let i=0;i<c;i++){v.set(d[i*3],d[i*3+1],d[i*3+2]).applyMatrix4(M);dst[(vo+i)*3]=v.x;dst[(vo+i)*3+1]=v.y;dst[(vo+i)*3+2]=v.z;}
   else if(k==='normal')for(let i=0;i<c;i++){v.set(d[i*3],d[i*3+1],d[i*3+2]).applyMatrix3(nm).normalize();dst[(vo+i)*3]=v.x;dst[(vo+i)*3+1]=v.y;dst[(vo+i)*3+2]=v.z;}
   else dst.set(d.subarray(0,c*sz[k]),vo*sz[k]);}
  const I=g.index?g.index.array:null,n=I?I.length:c;
  for(let t=0;t<n;t+=3){const a=I?I[t]:t,b=I?I[t+1]:t+1,e=I?I[t+2]:t+2;idx[io++]=a+vo;idx[io++]=(flip?e:b)+vo;idx[io++]=(flip?b:e)+vo;}
  vo+=c;}
 const G=new THREE.BufferGeometry();for(const k of keys)G.setAttribute(k,new THREE.BufferAttribute(out[k],sz[k]));G.setIndex(new THREE.BufferAttribute(idx,1));G.computeBoundingSphere();return G;}
function mergeOK(o){if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!o.visible||o.children.length||Array.isArray(o.material))return false;
 const m=o.material,g=o.geometry;if(m.transparent||m.userData.noMerge||o.userData.merged||o.userData.noMerge)return false;
 if(!g.isBufferGeometry||g.morphAttributes.position||!g.attributes.position)return false;
 if(Object.keys(g.attributes).some(k=>!MERGE_ATTR.includes(k)))return false;if(g.drawRange.count!==Infinity||g.drawRange.start)return false;return true;}
function mergeStatic(root,skip){let saved=0;
 const walk=gr=>{if(skip.has(gr)||!gr.visible)return;const bins=new Map();
  for(const o of gr.children.slice()){if(skip.has(o))continue;
   if(mergeOK(o)){const a=o.geometry.attributes,key=[o.material.uuid,o.layers.mask,o.castShadow,o.receiveShadow,o.renderOrder,o.frustumCulled,...MERGE_ATTR.map(k=>a[k]?k+a[k].itemSize:'')].join('|');(bins.get(key)||bins.set(key,[]).get(key)).push(o);}
   else if(o.children.length)walk(o);}
  for(const list of bins.values()){if(list.length<2)continue;const geo=mergeGeos(list),o0=list[0],m=new THREE.Mesh(geo,o0.material);
   m.layers.mask=o0.layers.mask;m.castShadow=o0.castShadow;m.receiveShadow=o0.receiveShadow;m.renderOrder=o0.renderOrder;m.frustumCulled=o0.frustumCulled;m.userData.merged=true;
   gr.add(m);for(const o of list)gr.remove(o);saved+=list.length-1;}};
 walk(root);return saved;}

/* ---------- deep sky: each galaxy is baked on the GPU into a sky texture ---------- */
const GALF=`uniform vec3 gN,gC,cB,cC,nA,nB;uniform float sd;uniform vec4 og[3];varying vec2 vUv;
vec3 farGal(vec3 v,vec4 o){vec3 c=normalize(o.xyz);if(dot(v,c)<.85)return vec3(0.);vec3 t1=normalize(cross(c,vec3(.3,1.,.2))),t2=cross(c,t1);vec2 q=vec2(dot(v,t1),dot(v,t2))/o.w;q=vec2(q.x*.8+q.y*.6,(-q.x*.6+q.y*.8)*2.2);
 float r=length(q),a=atan(q.y,q.x);float arms=.5+.5*cos(2.*a-r*7.);float i=exp(-r*r*2.5)*(.25+.75*arms*smoothstep(0.,.35,r))*.6+exp(-r*r*40.)*1.3;
 return mix(vec3(.55,.62,.95),vec3(1.,.85,.6),exp(-r*r*6.))*i;}
void main(){
 float phi=vUv.x*6.2831853,th=(1.-vUv.y)*3.14159265;vec3 v=vec3(-cos(phi)*sin(th),cos(th),sin(phi)*sin(th));
 vec3 gn=normalize(gN);vec3 gc=normalize(gC);gc=normalize(gc-gn*dot(gc,gn));
 float b=dot(v,gn),lon=dot(v,gc);vec3 w=v+vec3(sd,sd*.7,sd*1.3);
 float core=pow(max(lon,0.),5.);float wd=.1+.13*core;
 float n=fbm3(w*2.5,6),nn=fbm3(w*7.+3.,6),fine=fbm3(w*30.,4);
 float band=exp(-b*b/(wd*wd))*(.25+.75*smoothstep(.25,.75,n));
 float bulge=exp(-(1.-lon)*(1.-lon)/.025)*exp(-b*b/.025);
 float dust=smoothstep(.42,.66,fbm3(w*5.+7.,7))*exp(-b*b/(wd*wd*.2));
 vec3 col=cB*band*(.5+.9*fine);
 col+=cC*(bulge*.6+core*band*.4)*(.6+.8*nn);
 col*=1.-dust*.88;
 col+=nA*smoothstep(.62,.85,fbm3(w*3.+11.,5))*.2*(.4+band);
 col+=nB*smoothstep(.64,.88,fbm3(w*3.4+23.,5))*.16;
 for(int i=0;i<3;i++)col+=farGal(v,og[i]);
 float s1=pow(n3(v*420.),28.)*1.5,s2=pow(n3(v*900.+5.),40.);
 col+=vec3(s1+s2)*(.3+band*1.4);
 col+=vec3(.004,.006,.012);
 gl_FragColor=vec4(col*.6,1.);
}`;
const starG=new THREE.Group();farScene.add(starG);
const bakeScene=new THREE.Scene(),bakeCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),bakeQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));bakeQuad.frustumCulled=false;bakeScene.add(bakeQuad);
const BAKEV='void main(){gl_Position=vec4(position.xy,0.,1.);}';
const bakeFrag=f=>NOISE+'uniform vec2 res;\n'+f.replace('varying vec2 vUv;','').replace('void main(){','void main(){vec2 vUv=gl_FragCoord.xy/res;');
function bakeRT(W,H,mat,strips){const rt=new THREE.WebGLRenderTarget(W,H,{minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:true});rt.texture.anisotropy=8;
 mat.uniforms.res.value.set(W,H);bakeQuad.material=mat;rt.scissorTest=true;const gl=renderer.getContext();
 for(let i=0;i<strips;i++){const y0=Math.floor(H*i/strips),y1=Math.floor(H*(i+1)/strips);rt.scissor.set(0,y0,W,y1-y0);renderer.setRenderTarget(rt);renderer.render(bakeScene,bakeCam);gl.flush();}
 rt.scissorTest=false;renderer.setRenderTarget(null);rt.texture.__rt=rt;return rt.texture;}
const galMat=new THREE.ShaderMaterial({uniforms:{res:{value:new THREE.Vector2()},gN:{value:new V3()},gC:{value:new V3()},cB:{value:new V3()},cC:{value:new V3()},nA:{value:new V3()},nB:{value:new V3()},sd:{value:0},og:{value:[new THREE.Vector4(),new THREE.Vector4(),new THREE.Vector4()]}},vertexShader:BAKEV,fragmentShader:bakeFrag(GALF),depthTest:false,depthWrite:false});
const skyMesh=new THREE.Mesh(new THREE.SphereGeometry(2e6,96,48),new THREE.MeshBasicMaterial({side:THREE.BackSide,depthWrite:false,fog:false,toneMapped:false}));skyMesh.renderOrder=-100;skyMesh.frustumCulled=false;starG.add(skyMesh);
function bakeGalaxy(gi){const S=GALS[gi].sky,u=galMat.uniforms;u.gN.value.set(...S.n);u.gC.value.set(...S.c);u.cB.value.set(...S.band);u.cC.value.set(...S.core);u.nA.value.set(...S.nA);u.nB.value.set(...S.nB);u.sd.value=S.seed;S.og.forEach((o,i)=>u.og.value[i].set(...o));
 const W=TOUCH?2048:4096,old=skyMesh.material.map;skyMesh.material.map=bakeRT(W,W/2,galMat,16);skyMesh.material.needsUpdate=true;if(old)old.__rt.dispose();}
// point stars, drawn at "infinity" around the far camera
const GN0=new V3(.3,1,.5).normalize(),ptsG=new THREE.Group();starG.add(ptsG);
{const mk=(n,size,seed,bright)=>{const pos=new Float32Array(n*3),col=new Float32Array(n*3),r=rng(seed),q=new V3();
  for(let i=0;i<n;i++){
   if(i<n*.4){do{q.set(r()*2-1,r()*2-1,r()*2-1);}while(q.lengthSq()>1||q.lengthSq()<.01);q.normalize();const b=q.dot(GN0);q.addScaledVector(GN0,-b*.85).normalize();}
   else{const u=r()*2-1,t=r()*6.283,s=Math.sqrt(1-u*u);q.set(Math.cos(t)*s,u,Math.sin(t)*s);}
   pos.set([q.x*1e6,q.y*1e6,q.z*1e6],i*3);
   const b=bright*(.45+r()*.55),w=r();col.set([b*(w<.15?.75:1),b*(w<.15?.85:w>.85?.92:1),b*(w>.85?.72:1)],i*3);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));
  const p=new THREE.Points(g,new THREE.PointsMaterial({size:size*DPR,sizeAttenuation:false,vertexColors:true,fog:false,depthWrite:false}));p.frustumCulled=false;ptsG.add(p);};
 mk(TOUCH?3000:5000,1.3,3,.8);mk(TOUCH?500:800,2.4,5,1);}

/* ---------- star and planets (far scene, metres) ---------- */
const SUN_DIR=new V3(.82,.12,.56).normalize(),SUN_POS=SUN_DIR.clone().multiplyScalar(1.6e6);
const sunCore=glowSprite(0xffffff,1,6e4),sunGlow=glowSprite(0xffd9a0,.55,5e5);
sunCore.material.fog=sunGlow.material.fog=false;farScene.add(sunGlow,sunCore);
const SYS={};
const CRAT=`float crat(vec3 p){vec3 i=floor(p),f=fract(p);float m=1.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(float(x),float(y),float(z));vec3 o=vec3(h31(i+g),h31(i+g+17.),h31(i+g+31.));float r=.12+.3*h31(i+g+47.);float dd=length(g+o-f)/r;
  if(dd<1.)m*=mix(.72,1.,dd*dd*dd);else if(dd<1.6)m*=1.+.22*exp(-pow((dd-1.)/.14,2.));}
 return m;}`;
const PLANF=`uniform int kind;uniform vec3 c1,c2,c3;uniform float sd,fq;varying vec2 vUv;
void main(){
 float phi=vUv.x*6.2831853,th=(1.-vUv.y)*3.14159265;
 vec3 d=vec3(-cos(phi)*sin(th),cos(th),sin(phi)*sin(th));
 vec3 c=vec3(1.);float a=0.;float lat=abs(d.y);vec3 q=d+vec3(sd*.37,sd*.11,sd*.23);
 if(kind==0){
  float n=fbm3(d*2.1+4.,8),m=fbm3(d*6.+1.,6);
  float land=smoothstep(.5,.512,n);
  vec3 ocean=mix(vec3(.008,.04,.13),vec3(.02,.15,.28),smoothstep(.4,.5,n));
  vec3 grn=mix(vec3(.07,.17,.05),vec3(.19,.26,.09),m);
  float dry=smoothstep(.4,.62,fbm3(d*3.+9.,5))*(1.-smoothstep(.12,.45,abs(lat-.32)));
  vec3 lnd=mix(grn,vec3(.58,.47,.29),dry);
  lnd=mix(lnd,vec3(.36,.31,.27),smoothstep(.6,.72,n));
  c=mix(ocean,lnd,land);
  float ice=smoothstep(.8,.86,lat+(m-.5)*.14);
  c=mix(c,vec3(.9,.93,.96),ice);a=(1.-land)*(1.-ice);
 }else if(kind==1){
  float mare=smoothstep(.5,.57,fbm3(d*1.3+8.,5));
  c=vec3(.44+.24*fbm3(d*12.,6))*mix(1.,.58,mare);
  c*=crat(d*7.)*crat(d*19.+3.)*crat(d*45.+9.);
 }else if(kind==2){
  float n=fbm3(d*2.5+1.,7),dk=smoothstep(.45,.62,fbm3(d*1.6+5.,6));
  c=mix(vec3(.6,.28,.15),vec3(.8,.48,.28),n);c=mix(c,vec3(.3,.15,.1),dk*.7);
  float cn=1.-smoothstep(.0,.025,abs(d.y+.08+(fbm3(d*4.,4)-.5)*.08));c=mix(c,vec3(.33,.16,.1),cn*smoothstep(.1,.5,d.x)*.8);
  c*=mix(1.,crat(d*14.+2.),.6);
  c=mix(c,vec3(.95,.93,.9),smoothstep(.88,.92,lat+(n-.5)*.1));
 }else if(kind==3){
  float t=fbm3(d*3.,5);float la=d.y+(t-.5)*.1+(fbm3(d*14.,4)-.5)*.025;
  float b=sin(la*22.)*.5+.5,b2=sin(la*9.+1.)*.5+.5;
  c=mix(vec3(.78,.6,.45),vec3(.95,.9,.8),b);c=mix(c,vec3(.58,.36,.24),b2*.45);
  vec3 sp=normalize(vec3(.35,-.36,.86));vec3 q2=d-sp;float s=length(vec3(q2.x,q2.y*1.9,q2.z));
  c=mix(vec3(.74,.32,.2),c,smoothstep(.07,.13,s+(fbm3(d*20.,3)-.5)*.03));
 }else if(kind==4){
  float n=fbm3(d*3.,6);c=mix(vec3(.8,.79,.76),vec3(.94,.93,.9),n);
  float l=pow(1.-abs(fbm3(d*5.+2.,6)*2.-1.),12.),l2=pow(1.-abs(fbm3(d*11.+7.,5)*2.-1.),16.);
  c=mix(c,vec3(.55,.34,.24),clamp(l*1.2+l2*.7,0.,.85));
 }else if(kind==5){
  float la=d.y+(fbm3(d*4.,4)-.5)*.04;c=mix(vec3(.86,.78,.6),vec3(.95,.9,.76),sin(la*18.)*.5+.5);c=mix(c,vec3(.7,.6,.45),(sin(la*7.)*.5+.5)*.3);
 }else if(kind==7){
  float mare=smoothstep(.5,.58,fbm3(q*1.3+8.,5));c=mix(c1,c2,mare)*(.75+.5*fbm3(q*12.,6));
  if(length(c3)>.01)c=mix(c,c3,smoothstep(.6,.72,fbm3(q*4.,4))*.7);
  c*=crat(q*7.)*crat(q*19.+3.)*crat(q*45.+9.);
 }else if(kind==8){
  float t=fbm3(q*3.,5);float la=d.y+(t-.5)*.12+(fbm3(q*14.,4)-.5)*.03;
  float b=sin(la*11.*fq)*.5+.5,b2=sin(la*4.*fq+1.)*.5+.5;c=mix(c1,c3,b);c=mix(c,c2,b2*.5);
  vec3 sp=normalize(vec3(.4,-.3,.85));vec3 q2=d-sp;float s=length(vec3(q2.x,q2.y*1.8,q2.z));c=mix(c2*.85,c,smoothstep(.05,.1,s+(fbm3(d*20.,3)-.5)*.03));
 }else if(kind==9){
  float n=fbm3(q*2.1+4.,8),m=fbm3(q*6.+1.,6);float land=smoothstep(fq,fq+.012,n);
  vec3 oc=mix(c1*.45,c1,smoothstep(fq-.1,fq,n));vec3 ln=mix(c2,c2*.7+c3*.3,m);ln=mix(ln,c3,smoothstep(fq+.1,fq+.22,n));
  c=mix(oc,ln,land);float ice=smoothstep(.82,.88,lat+(m-.5)*.14);c=mix(c,vec3(.9,.93,.96),ice);a=(1.-land)*(1.-ice);
 }else if(kind==10){
  float n=fbm3(q*4.,6);c=c1*(.6+.8*n);float l=pow(1.-abs(fbm3(q*3.+2.,6)*2.-1.),9.),l2=pow(1.-abs(fbm3(q*9.+7.,5)*2.-1.),14.);
  a=clamp(l*1.3+l2*.8,0.,1.);c=mix(c,c2,a);c*=mix(1.,crat(q*12.),.5);
 }else if(kind==11){
  float n=fbm3(q*3.,6);c=mix(c1*.88,c1,n);
  float l=pow(1.-abs(fbm3(q*5.+2.,6)*2.-1.),12.),l2=pow(1.-abs(fbm3(q*11.+7.,5)*2.-1.),16.);
  c=mix(c,c2,clamp(l*1.1+l2*.6,0.,.8));c=mix(c,c2*.8+c1*.2,smoothstep(.55,.7,fbm3(q*1.5,4))*.5);
 }else if(kind==12){
  float n=fbm3(q*3.,6);c=mix(c1,c3,n);float dn=sin(dot(d,vec3(60.,8.,30.))+fbm3(q*6.,4)*12.)*.5+.5;c*=.9+.12*dn;
  c=mix(c,c2,smoothstep(.58,.7,fbm3(q*2.,5))*.8);c=mix(c,vec3(.95,.93,.9),smoothstep(.9,.95,lat));
 }else{
  float n=fbm3(d*2.6+vec3(0.,0.,5.),8),sw=fbm3(d*1.2+2.,4);
  a=smoothstep(.5,.72,n+(sw-.5)*.25)*(1.-smoothstep(.86,.98,lat)*.6);
 }
 gl_FragColor=vec4(c,a);
}`;
const bakeMat=new THREE.ShaderMaterial({uniforms:{kind:{value:0},c1:{value:new V3()},c2:{value:new V3()},c3:{value:new V3()},sd:{value:0},fq:{value:1},res:{value:new THREE.Vector2()}},vertexShader:BAKEV,fragmentShader:bakeFrag(CRAT+PLANF),depthTest:false,depthWrite:false});
const PTEX={};
const hx3=(h,v)=>{const c=new THREE.Color(h||0);return v.set(c.r,c.g,c.b);};
// real NASA maps of the planets and moons that have one; the others are painted by the shader above
const PREAL={},PMATS={},REALMAP={mars:'p-mars',jupiter:'p-jupiter',europa:'p-europa',io:'p-io',saturn:'p-saturn',titan:'p-titan',neptune:'p-neptune',pluto:'p-pluto',venus:'p-venus'};
{const tl=new THREE.TextureLoader();for(const k in REALMAP)PREAL[k]=tl.load('tex/'+REALMAP[k]+'.jpg',t=>{t.anisotropy=8;for(const m of PMATS[k]||[]){m.uniforms.map.value=t;m.uniforms.specK.value=0;}});}
function planetTex(k){if(PREAL[k]&&PREAL[k].image)return PREAL[k];if(PTEX[k])return PTEX[k];const P=PLAN[k],t=k==='clouds'?[6]:P.t,u=bakeMat.uniforms,big=k==='clouds'||P.r>=5000,W=big?(TOUCH?1024:2048):(TOUCH?512:1024);
 u.kind.value=t[0];hx3(t[1],u.c1.value);hx3(t[2],u.c2.value);hx3(t[3],u.c3.value);u.sd.value=t[4]||0;u.fq.value=t[5]||1;return PTEX[k]=bakeRT(W,W/2,bakeMat,8);}

const PLV='varying vec3 vN;varying vec3 vW;varying vec2 vUv;void main(){vUv=uv;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const PLF=`uniform sampler2D map;uniform vec3 sunPos,atm;uniform float atmK,amb,cloud,emis,specK;varying vec3 vN;varying vec3 vW;varying vec2 vUv;
void main(){vec3 N=normalize(vN),L=normalize(sunPos-vW),V=normalize(cameraPosition-vW);vec4 t=texture2D(map,vUv);float nl=dot(N,L);
 float lit=clamp(nl*1.05+.04,0.,1.);
 if(cloud>.5){gl_FragColor=vec4(vec3(1.)*(lit*1.5+.01),t.a*.95);}
 else{vec3 c=t.rgb*(lit*1.75+amb);
  if(emis>0.)c+=t.rgb*t.a*emis*(1.2-lit);else c+=vec3(1.,.93,.8)*t.a*specK*pow(max(dot(reflect(-L,N),V),0.),40.)*.8*lit;
  float fr=pow(1.-max(dot(N,V),0.),2.6);
  c=mix(c,atm*(lit*1.4+.02),fr*atmK);
  gl_FragColor=vec4(c,1.);}
 #include <tonemapping_fragment>
}`;
const HALOF=`uniform vec3 sunPos,atm;uniform float k;varying vec3 vN;varying vec3 vW;varying vec2 vUv;
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW),L=normalize(sunPos-vW);float i=smoothstep(0.,.34,-dot(N,V));i*=i;
 gl_FragColor=vec4(atm*i*k*smoothstep(-.35,.45,dot(N,L)),1.);}`;
function planetMat(k,cloud){const P=PLAN[k],m=new THREE.ShaderMaterial({uniforms:{map:{value:planetTex(cloud?'clouds':k)},sunPos:{value:SUN_POS.clone()},atm:{value:new THREE.Color(P.atm)},atmK:{value:P.ak},amb:{value:.025},cloud:{value:cloud?1:0},emis:{value:P.t[0]===10?1.6:0},specK:{value:PREAL[k]&&PREAL[k].image&&!cloud?0:1}},vertexShader:PLV,fragmentShader:PLF,transparent:!!cloud,depthWrite:!cloud});if(!cloud)(PMATS[k]=PMATS[k]||[]).push(m);return m;}
function haloMat(k){const P=PLAN[k];return new THREE.ShaderMaterial({uniforms:{sunPos:{value:SUN_POS.clone()},atm:{value:new THREE.Color(P.atm)},k:{value:1.5}},vertexShader:PLV,fragmentShader:HALOF,side:THREE.BackSide,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});}
const RINGF=NOISE+`uniform vec3 ctr,sunPos,col;uniform float R,thin;varying vec3 vW;void main(){float rr=length(vW-ctr)/R;float b=n3(vec3(rr*60.,0.,0.))*.6+n3(vec3(rr*230.,3.,0.))*.4;
 float a=smoothstep(1.3,1.36,rr)*(1.-smoothstep(2.22,2.3,rr))*(.25+.7*b);if(rr>1.93&&rr<2.0)a*=.12;if(thin>.5)a=(smoothstep(.0,.01,.012-abs(rr-1.7))+smoothstep(.0,.01,.008-abs(rr-1.9))*.7+smoothstep(0.,.01,.006-abs(rr-1.55))*.5)*.5;
 vec3 L=normalize(sunPos-vW);vec3 toC=ctr-vW;float t=dot(toC,L);float sh=(t>0.&&length(toC-L*t)<R)?.12:1.;
 gl_FragColor=vec4(col*(.9*sh+.05),a);
 #include <tonemapping_fragment>
}`;
// a planet mesh group, used in space and in the skies of other worlds
function makePlanet(k,R,seg){const P=PLAN[k],g=new THREE.Group(),s=seg||(TOUCH?64:96);
 const m=new THREE.Mesh(new THREE.SphereGeometry(R,s,s/2|0),planetMat(k));g.add(m);g.userData.mats=[m.material];
 if(P.clouds){const c=new THREE.Mesh(new THREE.SphereGeometry(R*1.007,s,s/2|0),planetMat(k,true));g.add(c);g.userData.mats.push(c.material);g.userData.clouds=c;}
 if(P.ak){const h=new THREE.Mesh(new THREE.SphereGeometry(R*1.045,s,s/2|0),haloMat(k));g.add(h);g.userData.mats.push(h.material);}
 if(P.rings){const thin=P.rings===2,rg=new THREE.RingGeometry(R*1.3,R*2.3,160,1),rm=new THREE.ShaderMaterial({uniforms:{ctr:{value:new V3()},R:{value:R},sunPos:{value:SUN_POS.clone()},col:{value:new THREE.Color(thin?0x8a9aa0:k==='oro'?0xf0d090:0xdccba4)},thin:{value:thin?1:0}},side:THREE.DoubleSide,transparent:true,depthWrite:false,
   vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:RINGF});
  const ring=new THREE.Mesh(rg,rm);ring.rotation.set(thin?.25:-PI/2+.42,thin?.3:0,.2);g.add(ring);g.userData.mats.push(rm);g.userData.ring=rm;}
 return g;}
const planets=new THREE.Group();farScene.add(planets);

/* ---------- black hole ---------- */
const BH={p:new V3(),r:420,GM:1.2e8,g:new THREE.Group()};farScene.add(BH.g);
{const hz=new THREE.Mesh(new THREE.SphereGeometry(1,48,24),new THREE.MeshBasicMaterial({color:0}));BH.g.add(hz);
 const dv='varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
 const dm=new THREE.ShaderMaterial({uniforms:{time:{value:0}},vertexShader:dv,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
  fragmentShader:NOISE+`uniform float time;varying vec3 vP;void main(){float r=length(vP.xy),a=atan(vP.y,vP.x);float t=smoothstep(9.,1.5,r);
   float s=n3(vec3(r*2.6,a*5.+time*(4./r),0.))*.6+n3(vec3(r*9.,a*14.+time*(7./r),2.))*.4;
   vec3 c=mix(vec3(1.,.32,.06),vec3(1.,.93,.8),pow(t,2.2));float i=pow(t,1.4)*(.35+.9*s)*(1.+.55*sin(a));
   float al=smoothstep(1.45,1.8,r)*smoothstep(9.,4.5,r);gl_FragColor=vec4(c*i*2.2,al);
   #include <tonemapping_fragment>
  }`});
 const disk=new THREE.Mesh(new THREE.RingGeometry(1.45,9,160,4),dm);disk.rotation.x=-PI/2+.32;BH.g.add(disk);BH.disk=dm;
 // light bent around the hole: a bright ring that always faces you
 const lm=new THREE.ShaderMaterial({uniforms:{time:{value:0}},vertexShader:dv,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  fragmentShader:`varying vec3 vP;void main(){float r=length(vP.xy);float i=exp(-pow((r-1.55)/.07,2.))*1.6+exp(-pow((r-1.9)/.5,2.))*.35;gl_FragColor=vec4(vec3(1.,.8,.55)*i,1.);
   #include <tonemapping_fragment>
  }`});
 const lens=new THREE.Mesh(new THREE.RingGeometry(1.02,3,96,2),lm);BH.g.add(lens);BH.lens=lens;
 const gl=glowSprite(0xffa060,.35,16);gl.material.fog=false;BH.g.add(gl);}

/* ---------- loading a galaxy ---------- */
let gal=0,sysG=-1;
GALS.forEach(G0=>{G0.bhV=new V3(...G0.bh);});
function disposeGroup(o){o.traverse(q=>{if(q.geometry)q.geometry.dispose();if(q.material)[].concat(q.material).forEach(m=>m.dispose());});}
function loadGalaxy(gi){if(sysG===gi)return;sysG=gi;const GG=GALS[gi];
 SUN_DIR.set(...GG.sunDir).normalize();SUN_POS.copy(SUN_DIR).multiplyScalar(1.6e6);sunCore.position.copy(SUN_POS);sunGlow.position.copy(SUN_POS);sunGlow.material.color.setHex(GG.glow);sunCore.material.color.setHex(GG.sun);
 bakeGalaxy(gi);ptsG.quaternion.setFromUnitVectors(GN0,new V3(...GG.sky.n).normalize());
 for(const k in SYS){planets.remove(SYS[k].mesh);disposeGroup(SYS[k].mesh);delete SYS[k];}
 for(const k in PTEX)if(k!=='clouds'&&PLAN[k].gi!==gi){PTEX[k].__rt.dispose();delete PTEX[k];}
 for(const P of GG.planets){const g=makePlanet(P.k,P.r);g.position.copy(P.p);if(g.userData.ring)g.userData.ring.uniforms.ctr.value.copy(P.p);planets.add(g);P.mesh=g;SYS[P.k]=P;}
 BH.p.copy(GG.bhV);BH.g.position.copy(BH.p);BH.g.scale.setScalar(BH.r);
 buildLabels();}

/* ---------- the ship: where it is, and how it sits in my frame ---------- */
// SH is shared with the crew: galaxy, location ('orbit' or a planet), hatch, paint and decor, and a version that orders changes.
const SH={g:0,at:'orbit',ver:0,by:'',hatch:0};
const SHIP={p:new V3(),q:new QT(),v:new V3(),w:new V3(),thr:0,tp:new V3(),tq:new QT(),tset:false};
// in space everything near me is drawn relative to REF. Inside the ship REF follows the ship; outside it stays put, so the ship can fly away.
const REF={p:new V3(),q:new QT()},_rqi=new QT();
let att=true,shipVis=true,shipXf=false,shipAnim=null,onboard=true;
const SXp=new V3(),SXq=new QT(),SXqi=new QT();
let piloting=false,steerX=0,steerY=0,nearPlanet=null,nearDist=1e9,inShadow=false;
const _m4=new THREE.Matrix4(),_v=new V3(),_v2=new V3(),_v3=new V3(),_q=new QT(),_e=new THREE.Euler();
const toShipP=v=>v.sub(SXp).applyQuaternion(SXqi),fromShipP=v=>v.applyQuaternion(SXq).add(SXp),toShipD=v=>v.applyQuaternion(SXqi),fromShipD=v=>v.applyQuaternion(SXq);
const toGlobal=v=>v.applyQuaternion(REF.q).add(REF.p),fromGlobal=v=>v.sub(REF.p).applyQuaternion(_rqi),fromGlobalD=v=>v.applyQuaternion(_rqi),toGlobalD=v=>v.applyQuaternion(REF.q);
function updShipXf(){
 if(world==='orbit'){if(att){REF.p.copy(SHIP.p);REF.q.copy(SHIP.q);}_rqi.copy(REF.q).invert();SXp.copy(SHIP.p).sub(REF.p).applyQuaternion(_rqi);SXq.copy(_rqi).multiply(SHIP.q);}
 else{SXp.set(0,shipAnim?shipAnim.y:0,0);SXq.identity();_rqi.identity();}
 SXqi.copy(SXq).invert();shipXf=SXp.lengthSq()>1e-8||Math.abs(SXq.w)<1-1e-9;
 ship.position.copy(SXp);ship.quaternion.copy(SXq);ship.visible=shipVis&&SXp.lengthSq()<6500*6500;}
function placeShipNear(k){const P=PLAN[k]||PLAN.earth,toSun=new V3(...GALS[P.gi].sunDir).normalize().multiplyScalar(1.6e6).sub(P.p).normalize(),up=new V3(0,1,0),side=up.clone().cross(toSun).normalize();
 const dir=toSun.clone().multiplyScalar(.5).addScaledVector(side,.85).addScaledVector(up,.25).normalize();
 SHIP.p.copy(P.p).addScaledVector(dir,P.r*2.4);
 const fwd=dir.clone().cross(up).normalize();
 const tgt=P.p.clone().addScaledVector(fwd,P.r*2.6).addScaledVector(dir,P.r*.9);
 _m4.lookAt(SHIP.p,tgt,up);SHIP.q.setFromRotationMatrix(_m4);SHIP.v.set(0,0,0);SHIP.w.set(0,0,0);SHIP.tp.copy(SHIP.p);SHIP.tq.copy(SHIP.q);}
// super speed: hold Boost and after a second the drive builds up to 300 km/s.
// It eases off by itself near planets and the black hole, so you arrive instead of flying straight past.
let supT=0,supOn=false;
const _sc=new V3();
// only what lies ahead counts: leaving a planet is never slowed, arriving always is
function superCap(p,v){let a=1e12;const mv=v.lengthSq()>1;
 for(const k in SYS){const P=SYS[k];_sc.subVectors(P.p,p);if(mv&&_sc.dot(v)<=0)continue;a=Math.min(a,_sc.length()-P.r);}
 _sc.subVectors(BH.p,p);if(!mv||_sc.dot(v)>0)a=Math.min(a,_sc.length()-BH.r*2);return cl(a*1.5,9000,3e5);}
let supLast=0;
function superK(boost,dt){if(time-supLast>.3)supT=0;supLast=time;supT=boost?supT+dt:0;const k=cl((supT-1)/1.5,0,1);if(k>0&&!supOn){supOn=true;sfx.warp();toast('Super speed!',1500);}else if(!k)supOn=false;return k;}
function bhPull(p,out){out.copy(BH.p).sub(p);const d=out.length();out.multiplyScalar(Math.min(600,BH.GM/(d*d))/Math.max(d,1));return d;}
function updFlight(dt,live){
 if(SH.at!=='orbit'||SH.g!==sysG)return;
 const s=SHIP,auth=piloting||shipAuthIdle();
 if(!auth){if(s.tset){if(s.tp.distanceTo(s.p)>2000)s.p.copy(s.tp);else s.p.lerp(s.tp,Math.min(1,dt*8));s.q.slerp(s.tq,Math.min(1,dt*8));}s.thr=remotePilot()?.5:0;nearPlanet=null;return;}
 let thrust=0,roll=0,boost=false;
 if(piloting&&live){thrust=(K.KeyW||K.ArrowUp?1:0)-(K.KeyS||K.ArrowDown?1:0)+joy.y;roll=(K.KeyD||K.ArrowRight?1:0)-(K.KeyA||K.ArrowLeft?1:0)+joy.x;boost=!!(K.ShiftLeft||K.ShiftRight||btn.jump);
  thrust=cl(thrust,-1,1);roll=cl(roll,-1,1);if(SH.br){thrust=0;boost=false;}}
 if(piloting){_v.set(-steerY,-steerX,-roll*1.3);s.w.lerp(_v,Math.min(1,dt*5));}else s.w.multiplyScalar(Math.exp(-dt*2));
 const k=Math.exp(-dt*7);steerX*=k;steerY*=k;
 const wl=s.w.length();if(wl>1e-5){_q.setFromAxisAngle(_v.copy(s.w).divideScalar(wl),wl*dt);s.q.multiply(_q).normalize();}
 const fwd=_v2.set(0,0,-1).applyQuaternion(s.q);
 if(piloting){const sk=superK(boost,dt),cap0=boost?9000:450,sc=sk>0?superCap(s.p,s.v):cap0,capS=cap0+(sc-cap0)*sk,acc=boost?Math.max(thrust,1)*(1600+(sk>0?sc*1.4:0)):thrust*90;s.v.addScaledVector(fwd,acc*dt);
  const along=s.v.dot(fwd);s.v.addScaledVector(_v.copy(s.v).addScaledVector(fwd,-along),-Math.min(1,dt*1.3));
  const sp=s.v.length(),cap=capS;if(sp>cap)s.v.multiplyScalar(Math.max(cap/sp,Math.exp(-dt*(sp>9500?4:1.2))));
  s.thr=boost?1:Math.max(0,thrust)*.6;}
 else{s.v.multiplyScalar(Math.exp(-dt*.9));s.thr=0;}
 // the black hole pulls a flown ship, and a parked one once it drifts too close
 const bd=bhPull(s.p,_v3);if(piloting||bd<2600)s.v.addScaledVector(_v3,dt);
 s.p.addScaledVector(s.v,dt);s.tp.copy(s.p);s.tq.copy(s.q);
 if(bd<BH.r*1.02){shipIntoBH();return;}
 nearPlanet=null;nearDist=1e9;
 for(const k in SYS){const P=SYS[k],d=s.p.distanceTo(P.p),alt=d-P.r;
  if(d<P.r*1.04+40){_v2.copy(s.p).sub(P.p).setLength(P.r*1.04+40);s.p.copy(P.p).add(_v2);s.v.multiplyScalar(.2);}
  if(alt/P.r<nearDist){nearDist=alt/P.r;nearPlanet=k;}}
}
const streak=(()=>{const N=150,pos=new Float32Array(N*6),geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 const m=new THREE.LineBasicMaterial({color:0xd8ecff,transparent:true,opacity:0,depthWrite:false,fog:false,blending:THREE.AdditiveBlending}),L=new THREE.LineSegments(geo,m);L.frustumCulled=false;L.visible=false;
 const seeds=[];for(let i=0;i<N;i++){const a=Math.random()*PI*2,r=1.5+Math.random()*12;seeds.push({x:Math.cos(a)*r,y:Math.sin(a)*r,z:-Math.random()*120});}camera.add(L);return{L,m,pos,seeds,geo};})();
function updStreaks(dt,sp){const k=cl((sp-12000)/80000,0,1);streak.L.visible=k>0;if(!k)return;streak.m.opacity=.25+k*.6;const len=3+k*45,v=80+k*500;
 for(let i=0;i<streak.seeds.length;i++){const q=streak.seeds[i],o=i*6;q.z+=v*dt;if(q.z>2)q.z-=122;streak.pos[o]=q.x;streak.pos[o+1]=q.y;streak.pos[o+2]=q.z;streak.pos[o+3]=q.x;streak.pos[o+4]=q.y;streak.pos[o+5]=q.z-len;}
 streak.geo.attributes.position.needsUpdate=true;}
const fmtSpd=v=>v<1000?`${Math.round(v)} m/s`:`${(v/1000).toFixed(v<1e4?1:0)} km/s`;
function shadowAt(p){inShadow=false;const toSun=_v.copy(SUN_POS).sub(p).normalize();for(const k in SYS){const P=SYS[k];_v2.copy(P.p).sub(p);const t=_v2.dot(toSun);if(t>0&&_v2.lengthSq()-t*t<P.r*P.r){inShadow=true;return;}}}

/* ---------- world building ---------- */
let env=null,cfg={},G=0,world='orbit',orbitOf='earth',groundAt=()=>-1e9,cols=shipCols.slice(),tod=.3,torchMode=0;
const rgb=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b];};
const envCols=[];
const Y=new V3(0,1,0),sunDir=new V3(.5,.6,.3),skyAxis=new V3(0,0,1),skyQ=new QT(),skyQi=new QT();
const RC=60000; // ground curvature radius, hides the edge of the map behind the horizon

const VW='varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const SKYF=`uniform vec3 sun,zen,hor,setc,glow;uniform float aDay,aNight,disk,haze,gk,aur,time;varying vec3 vW;
void main(){vec3 v=normalize(vW-cameraPosition),s=normalize(sun);float e=s.y;float day=smoothstep(-.2,.12,e);
 float up=max(v.y,0.);vec3 c=mix(hor,zen,pow(up,.55));
 float sd=max(dot(v,s),0.);float hz=pow(1.-up,4.);
 float setf=(1.-smoothstep(0.,.32,abs(e+.02)))*hz;
 c=mix(c,setc,setf*(.35+.65*pow(sd,2.))*haze);
 c*=mix(.012,1.,day);
 c+=glow*(pow(sd,6.)*.25*haze+pow(sd,48.)*.5)*smoothstep(-.1,.04,e)*gk;
 float dk=smoothstep(disk-.00035,disk,dot(v,s));
 c+=vec3(3.,2.8,2.4)*dk;
 if(v.y<0.)c=mix(c,hor*mix(.012,1.,day)*.75,smoothstep(0.,-.12,v.y)*haze);
 float az=atan(v.z,v.x),au=aur*(1.-day)*smoothstep(.04,.25,v.y)*(1.-smoothstep(.45,.85,v.y));
 float cur=pow(.5+.5*sin(az*7.+sin(az*3.+time*.15)*2.+time*.05),3.)*(.55+.45*sin(az*23.+time*.4));
 c+=mix(vec3(.1,1.,.45),vec3(.65,.2,1.),smoothstep(.2,.6,v.y))*au*cur*.45;
 float a=clamp(mix(aNight,aDay,day)+hz*.3*day*haze+dk+au*cur*.6,0.,1.);
 gl_FragColor=vec4(c,a);
 #include <tonemapping_fragment>
}`;
function skyDome(o){const m=new THREE.Mesh(new THREE.SphereGeometry(5000,48,24),new THREE.ShaderMaterial({uniforms:{sun:{value:sunDir},zen:{value:new THREE.Color(o.zen)},hor:{value:new THREE.Color(o.hor)},setc:{value:new THREE.Color(o.setc||o.hor)},glow:{value:new THREE.Color(o.glow||0xffffff)},
  aDay:{value:o.aDay},aNight:{value:o.aNight||0},disk:{value:Math.cos((o.disk||.6)*PI/180)},haze:{value:o.haze==null?1:o.haze},gk:{value:o.gk==null?1:o.gk},aur:{value:o.aur||0},time:{value:0}},vertexShader:VW,fragmentShader:SKYF,side:THREE.BackSide,transparent:true,depthWrite:false,fog:false}));
 m.renderOrder=-10;m.frustumCulled=false;env.add(m);cfgPart.sky=m;return m;}
const CLOUDF=`uniform sampler2D tex;uniform vec3 sunC,shade;uniform float cov,time,day,alpha,sc;uniform vec2 wind;varying vec3 vW;
void main(){vec2 p=vW.xz*sc;float n=texture2D(tex,p/2600.+wind*time).r*.62+texture2D(tex,p/900.-wind*time*1.7+.3).r*.38;
 float a=smoothstep(cov,cov+.2,n);float dist=length(vW.xz-cameraPosition.xz);a*=1.-smoothstep(2400.,5200.,dist);
 float th=smoothstep(cov,cov+.45,n);vec3 c=mix(sunC,shade,th*.75)*day+shade*.03;
 gl_FragColor=vec4(c,a*alpha);
 #include <tonemapping_fragment>
}`;
function cloudLayer(y,o){const m=new THREE.Mesh(new THREE.PlaneGeometry(11000,11000),new THREE.ShaderMaterial({uniforms:{tex:{value:cloudT},sunC:{value:new THREE.Color(o.c||0xffffff)},shade:{value:new THREE.Color(o.s||0x8a96a8)},cov:{value:o.cov},time:{value:0},day:{value:1},alpha:{value:o.a||1},sc:{value:o.sc||1},wind:{value:new THREE.Vector2(.004,.0015)}},
  vertexShader:VW,fragmentShader:CLOUDF,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false}));m.rotation.x=-PI/2;m.position.y=y;m.renderOrder=-8;m.frustumCulled=false;m.userData.base=new THREE.Color(o.c||0xffffff);env.add(m);(cfgPart.clouds=cfgPart.clouds||[]).push(m);return m;}
let cfgPart={};

const WATERF=`uniform float time,day,fogN,fogF,lava;uniform vec3 sun,sunC,zen,hor,fogC,shC,dpC;uniform sampler2D dep,nm;uniform float S;varying vec3 vW;
void main(){vec2 p=vW.xz;
 vec2 g=vec2(0.);
 g+=.06*vec2(.8,.6)*cos(dot(p,vec2(.8,.6))*.35+time*1.3);
 g+=.05*vec2(-.5,.86)*cos(dot(p,vec2(-.5,.86))*.52+time*1.7);
 g+=.035*vec2(.2,-.98)*cos(dot(p,vec2(.2,-.98))*.9+time*2.3);
 vec3 n1=texture2D(nm,p/9.+vec2(time*.02,time*.013)).xyz*2.-1.,n2=texture2D(nm,p/23.-vec2(time*.011,-time*.017)).xyz*2.-1.;
 vec3 N=normalize(vec3(-g.x+(n1.x+n2.x)*.12,1.,-g.y+(n1.y+n2.y)*.12));
 vec3 V=normalize(cameraPosition-vW);if(!gl_FrontFacing)N=-N;
 float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
 vec3 R=reflect(-V,N);R.y=abs(R.y);
 vec3 sky=mix(hor,zen,pow(R.y,.5))*mix(.012,1.,day);
 vec2 tuv=(p+S*.5)/S;float d=7.;if(tuv.x>0.&&tuv.y>0.&&tuv.x<1.&&tuv.y<1.)d=texture2D(dep,tuv).r*8.-1.;
 vec3 wc=mix(shC,dpC,smoothstep(0.,6.,d));
 vec3 L=normalize(sun);float lit=max(L.y,0.);
 wc*=(.35+.9*lit)*day+.01;
 vec3 c=mix(wc,sky,fr);
 float sp=pow(max(dot(R,L),0.),280.)*5.+pow(max(dot(R,L),0.),30.)*.25;
 c+=sunC*sp*smoothstep(-.02,.08,L.y);
 float foam=(1.-smoothstep(0.,.9,d))*smoothstep(.35,.7,texture2D(nm,p/4.+time*.03).z*.5+.5*sin(d*9.-time*2.));
 c=mix(c,vec3(.9)*(day*.9+.05),foam*.7*step(-.5,d));
 float a=mix(.45,.96,smoothstep(0.,2.2,d));a=max(a,fr);
 if(!gl_FrontFacing){c=dpC*1.5*(day+.05);a=.85;}
 if(lava>.5){float cr=texture2D(nm,p/14.+time*.006).z*.6+texture2D(nm,p/37.-time*.004).z*.4;vec3 hot=mix(vec3(1.,.3,.04),vec3(1.,.78,.3),smoothstep(.55,.8,cr));c=mix(vec3(.07,.03,.02),hot*2.4,smoothstep(.42,.62,cr+.08*sin(time*.7+p.x*.08)));a=1.;}
 float f=smoothstep(fogN,fogF,length(vW-cameraPosition));c=mix(c,fogC,f);
 gl_FragColor=vec4(c,a);
 #include <tonemapping_fragment>
}`;
function water(sea,H,n1,S){const d=new Uint8Array(n1*n1*4);for(let i=0;i<n1*n1;i++){const v=cl((sea-H[i]+1)/8,0,1)*255;d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=255;}
 const dt=new THREE.DataTexture(d,n1,n1,THREE.RGBAFormat);dt.magFilter=dt.minFilter=THREE.LinearFilter;dt.needsUpdate=true;
 const m=new THREE.Mesh(new THREE.PlaneGeometry(12000,12000),new THREE.ShaderMaterial({uniforms:{time:{value:0},day:{value:1},sun:{value:sunDir},sunC:{value:new THREE.Color(0xfff0d8)},zen:{value:new THREE.Color()},hor:{value:new THREE.Color()},fogC:{value:new THREE.Color()},fogN:{value:100},fogF:{value:2000},dep:{value:dt},nm:{value:waterN},S:{value:S},shC:{value:new THREE.Color(.04,.3,.32)},dpC:{value:new THREE.Color(.005,.05,.11)},lava:{value:0}},
  vertexShader:VW,fragmentShader:WATERF,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false}));
 m.rotation.x=-PI/2;m.position.y=sea;m.renderOrder=-5;m.frustumCulled=false;env.add(m);cfgPart.water=m;}

const AO_K=[[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,2],[2,-2],[-2,-2],[6,0],[-6,0],[0,6],[0,-6]];
function terrain(hf0,cf0,o){o=o||{};const h0=hf0(0,0),hf=(x,z)=>hf0(x,z)-h0,cf=(x,z,h,sl)=>cf0(x,z,h+h0,sl);if(o.sea!=null){o.sea-=h0;cfgPart.sea=o.sea;}const S=1100,N=Q.terrainN,n1=N+1,st=S/N,H=new Float32Array(n1*n1),curv=(x,z)=>(x*x+z*z)/(2*RC);
 for(let j=0;j<n1;j++)for(let i=0;i<n1;i++){const x=-S/2+i*st,z=-S/2+j*st;H[j*n1+i]=hf(x,z)*sm(12,55,Math.hypot(x,z))-curv(x,z);}
 const pos=new Float32Array(n1*n1*3),col=new Float32Array(n1*n1*3),uv=new Float32Array(n1*n1*2),slw=new Float32Array(n1*n1);
 for(let j=0;j<n1;j++)for(let i=0;i<n1;i++){const k=j*n1+i,x=-S/2+i*st,z=-S/2+j*st,h=H[k];
  const hx=H[j*n1+Math.min(N,i+1)]-H[j*n1+Math.max(0,i-1)],hz=H[Math.min(N,j+1)*n1+i]-H[Math.max(0,j-1)*n1+i];
  const sl0=Math.hypot(hx,hz)/(2*st),c=cf(x,z,h+curv(x,z),sl0);slw[k]=cl((sl0-.3)*2.6,0,1);pos[k*3]=x;pos[k*3+1]=h;pos[k*3+2]=z;uv[k*2]=x/6;uv[k*2+1]=z/6;
  // baked shading: hollows and crevices darker, ridges a touch lighter, and broad patches of tone so plains aren't one flat colour
  let av=0;for(const[di,dj]of AO_K){av+=H[cl(j+dj,0,N)*n1+cl(i+di,0,N)];}const occ=av/AO_K.length-h,ao=1-cl(occ*.045,0,.34)+cl(-occ*.015,0,.07),mv=1+(fbm(x*.0032,z*.0032,7.7)-.5)*.26,f=ao*mv;
  col[k*3]=c[0]*f;col[k*3+1]=c[1]*f;col[k*3+2]=c[2]*f;}
 const idx=[];for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*n1+i,b=a+n1,c=a+1,d=b+1;idx.push(a,b,c,c,b,d);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('slw',new THREE.BufferAttribute(slw,1));g.setIndex(idx);g.computeVertexNormals();
 const mat=groundMat(groundKind(world));
 const tm=new THREE.Mesh(g,mat);tm.receiveShadow=true;tm.castShadow=Q.lvl==='high';tm.userData.lod=1;env.add(tm);
 // low-detail ring out to the horizon
 {const S2=5600,N2=TOUCH?48:72,m1=N2+1,s2=S2/N2;const P=[],C=[],U=[],I=[],at=(x,z)=>hf(x,z)-curv(x,z)-(Math.abs(x)<S/2&&Math.abs(z)<S/2?3:0);
  for(let j=0;j<m1;j++)for(let i=0;i<m1;i++){const x=-S2/2+i*s2,z=-S2/2+j*s2,h=at(x,z),c=cf(x,z,h+curv(x,z),.1),mv=1+(fbm(x*.0032,z*.0032,7.7)-.5)*.26;P.push(x,h,z);C.push(c[0]*mv,c[1]*mv,c[2]*mv);U.push(x/6,z/6);}
  for(let j=0;j<N2;j++)for(let i=0;i<N2;i++){const x0=-S2/2+i*s2,z0=-S2/2+j*s2;if(Math.max(Math.abs(x0),Math.abs(x0+s2))<=S/2&&Math.max(Math.abs(z0),Math.abs(z0+s2))<=S/2)continue;const a=j*m1+i,b=a+m1;I.push(a,b,a+1,a+1,b,b+1);}
  const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g2.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g2.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g2.setAttribute('slw',new THREE.BufferAttribute(new Float32Array(P.length/3),1));g2.setIndex(I);g2.computeVertexNormals();
  const om=new THREE.Mesh(g2,mat);om.receiveShadow=true;env.add(om);}
 if(o.sea!=null)water(o.sea,H,n1,S);
 const at=(x,z)=>{const fx=(x+S/2)/st,fz=(z+S/2)/st,i=Math.floor(fx),j=Math.floor(fz);if(i<0||j<0||i>=N||j>=N)return hf(x,z)-curv(x,z);const u=fx-i,v=fz-j,A=H[j*n1+i],B=H[(j+1)*n1+i],C=H[j*n1+i+1],D=H[(j+1)*n1+i+1];return u+v<1?A+(C-A)*u+(B-A)*v:D+(B-D)*(1-u)+(C-D)*(1-v);};
 return at;}
function craters(seed,n,minD,maxD,maxR){const r=rng(seed),a=[];for(let i=0;i<n;i++){const t=r()*6.283,d=minD+Math.sqrt(r())*(maxD-minD);a.push([Math.cos(t)*d,Math.sin(t)*d,3+Math.pow(r(),2.2)*maxR]);}
 return(x,z)=>{let h=0;for(const[cx,cz,Rr]of a){const dx=x-cx,dz=z-cz,d2=dx*dx+dz*dz;if(d2>Rr*Rr*2.6)continue;const q=Math.sqrt(d2)/Rr,e=(q-1)/.22;if(q<1)h+=(q*q-1)*Rr*.22;h+=Rr*.09*Math.exp(-e*e);}return h;};}
// scattered positions avoiding the landing site
function scatter(r,rmin,rmax){const t=r()*6.283,d=Math.sqrt(rmin*rmin+r()*(rmax*rmax-rmin*rmin));return[Math.cos(t)*d,Math.sin(t)*d];}
function rockGeo(seed,det){const g=new THREE.IcosahedronGeometry(1,det),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=.72+.55*fbm(x*1.1+y*.7+seed,z*1.1-y*.6,seed,3);p.setXYZ(i,x*f,y*f*.85,z*f);}g.computeVertexNormals();return g;}
function rocks(at,n,color,mx,seed,rmin,rmax,o){o=o||{};if(NAT.ok)return realRocks(at,Math.round(n*(mx>.5?.45:.6)),color,mx,seed,rmin,rmax,o);const r=rng(seed),m=new THREE.InstancedMesh(rockGeo(seed%7,1),std(0xffffff,{flatShading:true,roughness:.95,metalness:0,normalMap:rockN}),n),ob=new THREE.Object3D(),c=new THREE.Color();let k=0;
 for(let i=0;i<n*3&&k<n;i++){const[x,z]=scatter(r,rmin||24,rmax||520),gh=at(x,z);if(o.above!=null&&gh<o.above)continue;const s=.15+Math.pow(r(),3)*mx,sx=s*(.8+r()*.6),sy=s*(.5+r()*.5),sz=s*(.8+r()*.6),y=gh-s*.25;
  ob.position.set(x,y,z);ob.scale.set(sx,sy,sz);ob.rotation.set(r()*.5,r()*6.3,r()*.5);ob.updateMatrix();m.setMatrixAt(k,ob.matrix);c.setHex(color).multiplyScalar(.7+r()*.45);m.setColorAt(k,c);
  if(s>.55&&!o.nocol)envCols.push(box(x-sx*.7,y-2,z-sz*.7,x+sx*.7,y+sy*.8,z+sz*.7));k++;}
 m.count=k;m.castShadow=m.receiveShadow=!o.noshadow;env.add(m);}
function trees(at,n,seed,sea,o){o=o||{};if(NAT.ok&&realTrees(at,Math.round(n*(TOUCH?.6:.8)),seed,sea,o))return;const hue=o.hue==null?.3:o.hue,r=rng(seed),ob=new THREE.Object3D(),c=new THREE.Color();
 const pine=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,8),std(0xffffff,{roughness:.9,metalness:0,flatShading:true}),n*3),
  trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.26,1,6),std(0x5b3f2a,{roughness:1,metalness:0}),n),
  leaf=new THREE.InstancedMesh(rockGeo(3,1),std(0xffffff,{roughness:.9,metalness:0,flatShading:true}),n*2);
 let kp=0,kt=0,kl=0;
 for(let t=0;t<n*6&&kt<n;t++){const[x,z]=scatter(r,30,540),y=at(x,z);if(y<sea+1.6||y>(o.maxH||34))continue;const sl=Math.abs(at(x+2,z)-at(x-2,z))+Math.abs(at(x,z+2)-at(x,z-2));if(sl>3.2)continue;
  const forest=fbm(x*.01,z*.01,77);if(r()>forest*1.6)continue;
  const h=5+r()*7;ob.rotation.set(0,r()*6,0);
  if(r()<.62){ob.position.set(x,y+h*.2,z);ob.scale.set(1,h*.4,1);ob.updateMatrix();trunk.setMatrixAt(kt++,ob.matrix);
   for(let q=0;q<3;q++){const w=h*(.27-q*.06),hh=h*(.42-q*.07);ob.position.set(x,y+h*(.38+q*.2)+hh*.3,z);ob.scale.set(w,hh,w);ob.updateMatrix();pine.setMatrixAt(kp,ob.matrix);if(o.snow)c.setHSL(.55,.12,q===2?.86:.55+r()*.15);else c.setHSL(hue+r()*.05,.45,.13+r()*.06);pine.setColorAt(kp++,c);}}
  else{const hh=h*.7;ob.position.set(x,y+hh*.3,z);ob.scale.set(1.2,hh*.6,1.2);ob.updateMatrix();trunk.setMatrixAt(kt++,ob.matrix);
   for(let q=0;q<2;q++){const w=h*(.3-q*.08);ob.position.set(x+(r()-.5)*1.4,y+hh*(.75+q*.25),z+(r()-.5)*1.4);ob.scale.set(w,w*.8,w);ob.updateMatrix();leaf.setMatrixAt(kl,ob.matrix);c.setHSL(hue-.06+r()*.07,.5,.17+r()*.08);leaf.setColorAt(kl++,c);}}
  envCols.push(box(x-.35,y-1,z-.35,x+.35,y+h,z+.35));}
 pine.count=kp;trunk.count=kt;leaf.count=kl;[pine,trunk,leaf].forEach(m=>{m.castShadow=m.receiveShadow=true;env.add(m);});}
function bushes(at,n,seed,sea){if(NAT.ok)return realPlants(at,TOUCH?1400:3200,seed,sea);const r=rng(seed),m=new THREE.InstancedMesh(rockGeo(5,1),std(0xffffff,{roughness:.95,metalness:0,flatShading:true}),n),ob=new THREE.Object3D(),c=new THREE.Color();let k=0;
 for(let t=0;t<n*4&&k<n;t++){const[x,z]=scatter(r,18,520),y=at(x,z);if(y<sea+1||y>30)continue;const s=.35+r()*.8;ob.position.set(x,y+s*.25,z);ob.scale.set(s*1.3,s*.8,s*1.3);ob.rotation.y=r()*6;ob.updateMatrix();m.setMatrixAt(k,ob.matrix);c.setHSL(.22+r()*.1,.45,.16+r()*.1);m.setColorAt(k++,c);}
 m.count=k;m.castShadow=true;m.receiveShadow=true;env.add(m);}
// a planet hanging in the sky of another world
function skyBody(k,R,dir,dist,rot){const g=makePlanet(k,R,TOUCH?48:64);g.traverse(o=>{if(o.material)o.material.fog=false;o.renderOrder=-9;o.frustumCulled=false;});env.add(g);(cfgPart.bodies=cfgPart.bodies||[]).push({g,dir:dir.clone().normalize(),dist,rot});return g;}


/* ---------- alien plants, crystals and rock features ---------- */
function okSpot(at,x,z,sea){const y=at(x,z);if(sea!=null&&y<sea+1.2)return null;const sl=Math.abs(at(x+2,z)-at(x-2,z))+Math.abs(at(x,z+2)-at(x,z-2));return sl>3.4?null:y;}
function blobTrees(at,n,seed,sea,c1,c2){n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),ob=new THREE.Object3D(),c=new THREE.Color(),base=new THREE.Color(c1);
 const tr=new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.3,1,7),std(c2,{roughness:1}),n),cp=new THREE.InstancedMesh(rockGeo(9,1),std(0xffffff,{roughness:.85,flatShading:true}),n*2);let kt=0,kc=0;
 for(let t=0;t<n*6&&kt<n;t++){const[x,z]=scatter(r,28,540),y=okSpot(at,x,z,sea);if(y==null||r()>fbm(x*.012,z*.012,seed)*1.7)continue;const h=4+r()*8,ln=r()*.4-.2;
  ob.position.set(x,y+h*.45,z);ob.rotation.set(ln,r()*6,ln*.5);ob.scale.set(1,h*.9,1);ob.updateMatrix();tr.setMatrixAt(kt++,ob.matrix);
  for(let q=0;q<2;q++){const w=h*(.32-q*.1);ob.position.set(x+(r()-.5)*1.5+ln*h*.6,y+h*(.88+q*.18),z+(r()-.5)*1.5);ob.rotation.set(r(),r()*6,r());ob.scale.set(w,w*.8,w);ob.updateMatrix();cp.setMatrixAt(kc,ob.matrix);c.copy(base).offsetHSL((r()-.5)*.06,0,(r()-.5)*.12);cp.setColorAt(kc++,c);}
  envCols.push(box(x-.35,y-1,z-.35,x+.35,y+h,z+.35));}
 tr.count=kt;cp.count=kc;[tr,cp].forEach(m=>{m.castShadow=m.receiveShadow=true;env.add(m);});}
function shrooms(at,n,seed,sea,c1,c2,glow){n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),ob=new THREE.Object3D(),c=new THREE.Color(),base=new THREE.Color(c1);
 const st=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.34,1,10),std(c2,{roughness:.8,emissive:c2,emissiveIntensity:glow*.12}),n),
  cap=new THREE.InstancedMesh(new THREE.SphereGeometry(1,18,8,0,PI*2,0,PI/2),std(0xffffff,{roughness:.55,emissive:c1,emissiveIntensity:glow*.55}),n),
  dots=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({color:c2}),n*3);let k=0,kd=0;
 for(let t=0;t<n*5&&k<n;t++){const[x,z]=scatter(r,22,540),y=okSpot(at,x,z,sea);if(y==null)continue;const h=1.5+Math.pow(r(),1.6)*9,w=h*(.35+r()*.25);
  ob.rotation.set(0,0,0);ob.position.set(x,y+h/2,z);ob.scale.set(h*.12+.2,h,h*.12+.2);ob.updateMatrix();st.setMatrixAt(k,ob.matrix);
  ob.position.set(x,y+h-w*.12,z);ob.scale.set(w,w*.42,w);ob.updateMatrix();cap.setMatrixAt(k,ob.matrix);c.copy(base).offsetHSL((r()-.5)*.08,0,(r()-.5)*.1);cap.setColorAt(k,c);
  for(let q=0;q<3;q++){const a=r()*6.28,rr=w*(.3+r()*.5);ob.position.set(x+Math.cos(a)*rr,y+h-w*.12+w*.42*Math.sqrt(1-(rr/w)**2)*.98,z+Math.sin(a)*rr);ob.scale.setScalar(w*.07);ob.updateMatrix();dots.setMatrixAt(kd++,ob.matrix);}
  if(h>2.5)envCols.push(box(x-h*.08-.2,y-1,z-h*.08-.2,x+h*.08+.2,y+h,z+h*.08+.2));k++;}
 st.count=cap.count=k;dots.count=kd;[st,cap].forEach(m=>{m.castShadow=m.receiveShadow=true;env.add(m);});env.add(dots);}
function crystals(at,n,seed,c1,c2,glow){n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),ob=new THREE.Object3D(),c=new THREE.Color(),a=new THREE.Color(c1),b=new THREE.Color(c2);
 const m=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),std(0xffffff,{roughness:.12,metalness:.25,flatShading:true,emissive:c1,emissiveIntensity:glow*.45,envMap:envT,envMapIntensity:.8}),n*4);let k=0;
 for(let t=0;t<n*4&&k<n*4-4;t++){const[x,z]=scatter(r,20,540),y=okSpot(at,x,z,null);if(y==null)continue;const S=.6+Math.pow(r(),2.2)*6,cnt=2+Math.floor(r()*3);
  for(let q=0;q<cnt;q++){const s=S*(1-q*.22);ob.position.set(x+(r()-.5)*S*.6,y+s*.9,z+(r()-.5)*S*.6);ob.rotation.set((r()-.5)*.8,r()*6,(r()-.5)*.8);ob.scale.set(s*.28,s*1.3,s*.28);ob.updateMatrix();m.setMatrixAt(k,ob.matrix);c.copy(a).lerp(b,r());m.setColorAt(k++,c);}
  if(S>1.6)envCols.push(box(x-S*.3,y-1,z-S*.3,x+S*.3,y+S*2,z+S*.3));}
 m.count=k;m.castShadow=true;m.receiveShadow=true;env.add(m);}
function spires(at,n,seed,c1,c2){n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),ob=new THREE.Object3D(),m=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,6),std(c1,{roughness:.95,flatShading:true,normalMap:rockN}),n);let k=0;
 for(let t=0;t<n*4&&k<n;t++){const[x,z]=scatter(r,40,540),y=okSpot(at,x,z,null);if(y==null)continue;const h=8+r()*30,w=h*(.12+r()*.1);ob.position.set(x,y+h/2-1,z);ob.rotation.set((r()-.5)*.15,r()*6,(r()-.5)*.15);ob.scale.set(w,h,w);ob.updateMatrix();m.setMatrixAt(k++,ob.matrix);
  envCols.push(box(x-w*.6,y-1,z-w*.6,x+w*.6,y+h*.6,z+w*.6));if(r()<.35){const g=glowSprite(c2,.7,w*3);g.material.fog=true;g.position.set(x,y+.5,z);env.add(g);}}
 m.count=k;m.castShadow=m.receiveShadow=true;env.add(m);}
function arches(at,n,seed,c1){const r=rng(seed),mat=std(c1,{roughness:.95,normalMap:rockN,flatShading:true});
 for(let i=0;i<n;i++){const[x,z]=scatter(r,70,520),y=at(x,z),R0=8+r()*12,t=1.6+r()*1.6,ry=r()*6;const g=new THREE.Mesh(new THREE.TorusGeometry(R0,t,7,22,PI),mat);g.position.set(x,y-1.5,z);g.rotation.y=ry;g.scale.set(1,1+r()*.4,1);g.castShadow=g.receiveShadow=true;env.add(g);
  for(const s of[-1,1]){const lx=x+Math.cos(ry)*R0*s,lz=z-Math.sin(ry)*R0*s;envCols.push(box(lx-t,y-2,lz-t,lx+t,y+R0*.5,lz+t));}}}
function palms(at,n,seed,sea,c1,c2){n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),ob=new THREE.Object3D(),c=new THREE.Color(),base=new THREE.Color(c1);
 const tr=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.24,1,7),std(c2,{roughness:1}),n),fr=new THREE.InstancedMesh(new THREE.ConeGeometry(.5,1,4),std(0xffffff,{roughness:.8,flatShading:true}),n*7);let k=0,kf=0;
 for(let t=0;t<n*8&&k<n;t++){const[x,z]=scatter(r,16,520),y=okSpot(at,x,z,sea);if(y==null||y>sea+7)continue;const h=5+r()*5,lx=(r()-.5)*.5,lz=(r()-.5)*.5;
  ob.position.set(x+lx*h*.5,y+h/2,z+lz*h*.5);ob.rotation.set(lz,0,-lx);ob.scale.set(1,h,1);ob.updateMatrix();tr.setMatrixAt(k++,ob.matrix);
  const tx=x+lx*h,tz=z+lz*h;for(let q=0;q<7;q++){const a=q/7*6.28+r()*.3;ob.position.set(tx+Math.cos(a)*1.4,y+h-.2,tz+Math.sin(a)*1.4);ob.rotation.set(0,-a,0);ob.rotateZ(-PI/2-.35);ob.scale.set(.6,3.2,.1);ob.updateMatrix();fr.setMatrixAt(kf,ob.matrix);c.copy(base).offsetHSL(0,0,(r()-.5)*.1);fr.setColorAt(kf++,c);}
  envCols.push(box(x-.3,y-1,z-.3,x+.3,y+h,z+.3));}
 tr.count=k;fr.count=kf;[tr,fr].forEach(m=>{m.castShadow=m.receiveShadow=true;env.add(m);});}
// Saturn-style rings filling half the sky
function skyRings(col,op){const t=ctex(512,512,(x,w)=>{x.clearRect(0,0,w,w);const r=rng(5);for(let i=0;i<140;i++){const rr=w/2*(.53+i/140*.47),a=(.15+r()*.85)*(i>98&&i<106?.1:1);x.strokeStyle=`rgba(255,255,255,${a})`;x.lineWidth=2;x.beginPath();x.arc(w/2,w/2,rr,0,7);x.stroke();}});
 const m=new THREE.Mesh(new THREE.RingGeometry(2200,4200,160,1),new THREE.MeshBasicMaterial({map:t,color:col,transparent:true,opacity:op,side:THREE.DoubleSide,depthWrite:false,fog:false}));m.renderOrder=-9;m.frustumCulled=false;m.userData.base=new THREE.Color(col);env.add(m);cfgPart.rings=m;}
const C=h=>new THREE.Color(h);
const envOf=e=>({day:{len:e.day[0],tilt:e.day[1],az:e.day[2]},fog:e.fog,fogDay:C(e.fogDay),fogSet:C(e.fogSet),sunC:C(e.sunC),sunI:e.sunI,setC:C(e.setC),amb:[C(e.amb[0]),C(e.amb[1]),e.amb[2]],ambN:[C(e.ambN[0]),C(e.ambN[1]),e.ambN[2]],nightL:[C(e.nightL[0]),e.nightL[1]],atm:!!e.atm});
function bodiesOf(o){(o.bodies||[]).forEach(([k,R,d,dist,rot])=>skyBody(k,R,new V3(...d),dist,!!rot));}

/* ---------- surfaces ---------- */
const BUILD={
 orbit(){return{at:()=>-1e9,limit:0,space:true};},
 moon(){const cr=craters(7,190,30,1500,46);
  const at=terrain((x,z)=>(fbm(x*.005,z*.005,1)-.5)*38+(fbm(x*.02,z*.02,2)-.5)*7+(fbm(x*.07,z*.07,3)-.5)*1.4+cr(x,z),(x,z,h,sl)=>{const v=.34+fbm(x*.03,z*.03,3)*.26+h*.003-sl*.12;return[v,v,v*1.03];});
  rocks(at,TOUCH?420:700,0x9a9a9e,1.9,11);if(NAT.ok)realCliffs(at,7,0x9a9a9e,31,.08);rocks(at,TOUCH?700:1400,0x8c8c90,.25,21,12,300,{nocol:1,noshadow:1});
  skyDome({zen:0,hor:0,aDay:.45,aNight:0,haze:0,gk:.6});skyBody('earth',150,new V3(.35,.42,-1),3600,false);
  return{at,limit:500,day:{len:600,tilt:.25,az:.5},sunC:C(0xffffff),sunI:1.55,setC:C(0xffffff),amb:[C(0x7a7f88),C(0x2a2a2e),.42],ambN:[C(0x4a5a80),C(0x101014),.2],nightL:[C(0x9ab4ff),.3]};},
 mars(){const cr=craters(21,40,40,1500,26);
  const hf=(x,z)=>(fbm(x*.0035,z*.0035,5)-.5)*70+sm(.58,.64,fbm(x*.004+9,z*.004,19))*30+Math.sin(x*.05+z*.02+fbm(x*.01,z*.01,6)*6)*2.2*fbm(x*.02,z*.02,8)+(fbm(x*.06,z*.06,7)-.5)*1.6+cr(x,z)*.7;
  const at=terrain(hf,(x,z,h,sl)=>{let c=mix([.58,.28,.15],[.78,.48,.28],fbm(x*.02,z*.02,9));if(h<-8)c=mix(c,[.4,.2,.12],cl((-8-h)/12,0,1));const band=.5+.5*Math.sin(h*1.3);c=mix(c,mix([.45,.22,.13],[.7,.42,.26],band),cl(sl*1.2-.2,0,.8));return c;});
  rocks(at,TOUCH?480:800,0x7a3b26,2.4,12);if(NAT.ok)realCliffs(at,16,0xc0785a,32,.55);rocks(at,TOUCH?700:1400,0x6a3020,.25,22,12,300,{nocol:1,noshadow:1});
  skyDome({zen:0xa8785a,hor:0xe6c09a,setc:0x7aa0d8,glow:0xbfd6ff,aDay:1,aNight:.05,disk:.4});
  cloudLayer(700,{cov:.62,c:0xf2d2b0,s:0xa07050,a:.5});
  return{at,limit:500,day:{len:420,tilt:.35,az:-.4},fog:[60,1500],fogDay:C(0xe0b58c),fogSet:C(0x8a7a90),sunC:C(0xffe6cc),sunI:1.05,setC:C(0xb8c8ff),amb:[C(0xf0c49a),C(0x5a2a18),.72],ambN:[C(0x506080),C(0x140a08),.18],nightL:[C(0xb0c0ff),.22],atm:true};},
 europa(){const rf=(x,z)=>Math.pow(1-Math.abs(fbm(x*.006,z*.006,9)*2-1),10),rf2=(x,z)=>Math.pow(1-Math.abs(fbm(x*.02+7,z*.02,13)*2-1),14);
  const at=terrain((x,z)=>rf(x,z)*7+rf2(x,z)*1.8+(fbm(x*.008,z*.008,10)-.5)*14+(fbm(x*.04,z*.04,12)-.5)*2,(x,z,h,sl)=>{let c=mix([.8,.85,.92],[.94,.94,.93],fbm(x*.03,z*.03,14));c=mix(c,[.58,.36,.27],cl(rf(x,z)*1.1+rf2(x,z)*.6,0,.85));return mix(c,[.5,.62,.78],cl(sl*.6,0,.45));});
  rocks(at,TOUCH?380:600,0xdfe8f2,1.7,13);rocks(at,TOUCH?600:1200,0xcfd8e6,.22,23,12,300,{nocol:1,noshadow:1});
  skyDome({zen:0,hor:0,aDay:.4,aNight:0,haze:0,gk:.5,disk:.25});skyBody('jupiter',1500,new V3(-.45,.36,-1),4200,false);
  return{at,limit:500,day:{len:480,tilt:.2,az:1.1},sunC:C(0xfff6e8),sunI:1.1,setC:C(0xfff6e8),amb:[C(0x9fb6d6),C(0x30384a),.5],ambN:[C(0xd8b48a),C(0x201810),.2],nightL:[C(0xffd8a8),.3]};},
 earth(){const SEA=-3;
  const hf=(x,z)=>{const c=x*.6+z*.8;return(fbm(x*.0016+3,z*.0016,11)-.5)*50+(fbm(x*.006,z*.006,12)-.5)*22+(fbm(x*.025,z*.025,16)-.5)*3+5-Math.max(0,c-120)*.12+Math.max(0,-c-220)*.14;};
  const at=terrain(hf,(x,z,h,sl)=>{let c=mix([.26,.34,.15],[.4,.46,.24],fbm(x*.02,z*.02,15));c=mix(c,[.18,.26,.1],cl(fbm(x*.01,z*.01,77)*1.6-.6,0,.7));
   if(h<SEA+2.2)c=mix(c,[.76,.68,.5],cl((SEA+2.2-h)/1.2,0,1));if(h<SEA)c=mix(c,[.5,.46,.36],cl((SEA-h)/3,0,1));
   c=mix(c,[.42,.38,.33],cl((sl-.45)*2.5,0,1));if(h>38)c=mix(c,[.5,.5,.5],cl((h-38)/6,0,1));if(h>52)c=mix(c,[.95,.96,.98],cl((h-52)/4,0,1));return c;},{sea:SEA});
  const sea=cfgPart.sea;trees(at,TOUCH?380:700,17,sea);bushes(at,TOUCH?300:600,18,sea);rocks(at,TOUCH?160:260,0x8b8b84,1.6,14,24,520,{above:sea});
  skyDome({zen:0x2f6fd0,hor:0xbad8f2,setc:0xff8a4a,glow:0xfff0d0,aDay:1,aNight:.04});
  cloudLayer(650,{cov:.5,c:0xffffff,s:0x8a96a8,a:.95});skyBody('moon',80,new V3(-.6,.5,.4),3500,true);
  return{at,limit:500,day:{len:420,tilt:.4,az:-.3},fog:[120,2600],fogDay:C(0xbad8f2),fogSet:C(0xe09a70),sunC:C(0xfff4e0),sunI:1.05,setC:C(0xff9a5a),amb:[C(0xcfe6ff),C(0x4a5a2a),.75],ambN:[C(0x40508a),C(0x0a0c10),.2],nightL:[C(0x9ab4ff),.3],atm:true,liq:'water'};},
 // gas giants and Venus: a floating platform above the clouds
 station(o){const R=90;
  const dk=new THREE.Mesh(new THREE.CylinderGeometry(R,R-12,5,96),std(o.deck,{metalness:.45,roughness:.6,normalMap:rockN,normalScale:new THREE.Vector2(.25,.25)}));dk.position.y=-2.5;dk.receiveShadow=true;env.add(dk);
  for(const[a,b,c]of[[12,13,o.acc],[R-2.4,R-1.6,0xf0c020]]){const r=new THREE.Mesh(new THREE.RingGeometry(a,b,96),std(c));r.rotation.x=-PI/2;r.position.y=.02;env.add(r);}
  for(let i=0;i<16;i++){const a=i/16*PI*2,l=new THREE.Mesh(new THREE.BoxGeometry(.2,.03,R-16),std(0x6b717a));l.position.set(Math.sin(a)*(R/2+6),.015,Math.cos(a)*(R/2+6));l.rotation.y=a;env.add(l);}
  const rail=new THREE.Mesh(new THREE.TorusGeometry(R-.6,.07,6,180),std(0xf0c020));rail.rotation.x=PI/2;rail.position.y=1.05;env.add(rail);
  const posts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.05,.05,1.05,6),std(0x9aa2ae),140),ob=new THREE.Object3D();for(let i=0;i<140;i++){const a=i/140*PI*2;ob.position.set(Math.cos(a)*(R-.6),.52,Math.sin(a)*(R-.6));ob.updateMatrix();posts.setMatrixAt(i,ob.matrix);}posts.castShadow=true;env.add(posts);
  for(const[x,z,Rr]of[[-45,-30,9],[40,-48,8],[55,25,7],[-20,58,10],[-64,30,6],[20,-75,5]]){const d=new THREE.Mesh(new THREE.SphereGeometry(Rr,32,16,0,PI*2,0,PI/2),M.hull);d.position.set(x,0,z);d.castShadow=d.receiveShadow=true;env.add(d);
   const w=glowSprite(0xffd27a,.9,2.2);w.position.set(x,Rr*.5,z+Rr*.82);env.add(w);envCols.push(box(x-Rr*.72,-1,z-Rr*.72,x+Rr*.72,Rr*.72,z+Rr*.72));}
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(.3,.5,32,10),M.trim);mast.position.set(-30,16,44);mast.castShadow=true;env.add(mast);envCols.push(box(-30.6,-1,43.4,-29.4,32,44.6));
  const blink=glowSprite(0xff3020,1,4);blink.position.set(-30,32.4,44);env.add(blink);
  {const r=rng(41),n=26,cm=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),std(0xffffff,{roughness:.6,metalness:.3}),n),c=new THREE.Color();let k=0;
   for(let i=0;i<n*4&&k<n;i++){const[x,z]=scatter(r,20,80);if(Math.hypot(x+30,z-44)<4)continue;const w=1.5+r()*2,h=1.2+r()*1.6,d=2+r()*4,ry=r()*3;ob.position.set(x,h/2,z);ob.rotation.set(0,ry,0);ob.scale.set(w,h,d);ob.updateMatrix();cm.setMatrixAt(k,ob.matrix);c.setHex([0xd8a23e,0x5d7f9f,0xe9ebef,o.acc][k%4]);cm.setColorAt(k++,c);const e=Math.max(w,d)*.5;envCols.push(box(x-e*.75,0,z-e*.75,x+e*.75,h,z+e*.75));}
   cm.castShadow=cm.receiveShadow=true;env.add(cm);ob.rotation.set(0,0,0);}
  const r=rng(31),n=TOUCH?200:340,cm=new THREE.InstancedMesh(new THREE.SphereGeometry(1,14,10),new THREE.MeshLambertMaterial({color:0xffffff}),n),c=new THREE.Color();
  for(let i=0;i<n;i++){const[x,z]=scatter(r,110,1600),s=12+r()*44;ob.position.set(x,-26-r()*40+(r()<.15?r()*40:0),z);ob.scale.set(s,s*(.45+r()*.3),s);ob.updateMatrix();cm.setMatrixAt(i,ob.matrix);c.setRGB(...o.puff[i%4]);cm.setColorAt(i,c);}env.add(cm);
  cloudLayer(-60,{cov:.25,c:o.lo[0],s:o.lo[1],a:1,sc:.6});cloudLayer(520,{cov:.55,c:o.hi[0],s:o.hi[1],a:.7});
  skyDome(o.sky);if(o.rings)skyRings(o.rings[0],o.rings[1]);bodiesOf(o);
  return Object.assign({at:(x,z)=>Math.hypot(x,z)<R?0:-1e9,limit:R-1.4,storm:!!o.storm,blink,station:true},envOf(o.e));},
 // rocky, icy, ocean and jungle worlds from a few settings
 alien(o){const s=o.seed,f=o.f||1,cr=o.crat?craters(s,o.crat[0],30,1500,o.crat[1]):null,I=o.island;
  const hf=(x,z)=>{let h=(fbm(x*.003*f,z*.003*f,s)-.5)*o.amp+(fbm(x*.012*f,z*.012*f,s+1)-.5)*o.amp*.32+(fbm(x*.05,z*.05,s+2)-.5)*1.4;
   if(o.ridge)h+=Math.pow(1-Math.abs(fbm(x*.004*f,z*.004*f,s+3)*2-1),3)*o.ridge;
   if(o.dune)h+=(Math.sin(x*.045+z*.02+fbm(x*.006,z*.006,s+4)*5)*.5+.5)*o.dune*fbm(x*.01,z*.01,s+5);
   if(I){const e=(x*x+z*z)/(I[1]*I[1]);h+=I[0]*Math.exp(-e)+I[2]*(1-Math.exp(-e*.4));}
   if(cr)h+=cr(x,z);return h;};
  const h0=hf(0,0),C0=o.col,LO=rgb(C0.low),HI=rgb(C0.high),RK=rgb(C0.rock),BE=C0.beach!=null?rgb(C0.beach):null,SN=C0.snow!=null?rgb(C0.snow):null,seaA=o.sea!=null?h0+o.sea:null;
  const cf=(x,z,h,sl)=>{const t=cl((h-h0)/(o.amp*.6)+.5+(fbm(x*.02,z*.02,s+6)-.5)*.5,0,1);let c=mix(LO,HI,t);c=mix(c,[c[0]*.82,c[1]*.82,c[2]*.82],cl(fbm(x*.08,z*.08,s+7)*1.4-.5,0,1));
   if(seaA!=null&&BE&&h<seaA+1.8)c=mix(c,BE,cl((seaA+1.8-h)/1.2,0,1));
   c=mix(c,RK,cl((sl-.42)*2.4,0,1));
   if(SN&&h>h0+C0.snowH)c=mix(c,SN,cl((h-h0-C0.snowH)/5,0,1)*(1-cl((sl-.7)*3,0,1)));
   return c;};
  const at=terrain(hf,cf,seaA!=null?{sea:seaA}:{}),sea=cfgPart.sea!=null?cfgPart.sea:null;
  if(cfgPart.water){const u=cfgPart.water.material.uniforms,L=o.liq;if(o.liqC){u.shC.value.setHex(o.liqC[0]);u.dpC.value.setHex(o.liqC[1]);}if(L==='lava'){u.lava.value=1;cfgPart.water.material.transparent=false;}}
  if(o.rk)rocks(at,TOUCH?Math.round(o.rk[1]*.6):o.rk[1],o.rk[0],o.rk[2],s+8,24,520,sea!=null?{above:sea}:{}),rocks(at,TOUCH?500:1000,o.rk[0],.22,s+9,12,300,{nocol:1,noshadow:1,above:sea!=null?sea:undefined});
  if(NAT.ok&&!I&&o.rk&&o.liq!=='lava')realCliffs(at,10,o.rk[0],s+40,groundKind(world)==='moon'?.1:.7,sea);
  if(NAT.ok&&o.dune)realQuivers(at,TOUCH?30:60,s+41,sea);
  for(const fl of o.flora||[]){const n=TOUCH?Math.round(fl.n*.6):fl.n;
   if(fl.t==='pine')trees(at,n,s+10,sea!=null?sea:-1e9,{snow:1,maxH:60});
   else if(fl.t==='blob')blobTrees(at,n,s+11,sea,fl.c1,fl.c2);
   else if(fl.t==='shroom')shrooms(at,n,s+12,sea,fl.c1,fl.c2,fl.glow||0);
   else if(fl.t==='crystal')crystals(at,n,s+13,fl.c1,fl.c2,fl.glow||0);
   else if(fl.t==='spire')spires(at,n,s+14,fl.c1,fl.c2);
   else if(fl.t==='arch')arches(at,fl.n,s+15,fl.c1);
   else if(fl.t==='palm')palms(at,n,s+16,sea,fl.c1,fl.c2);}
  skyDome(o.sky);if(o.cloud&&Q.clouds)cloudLayer(o.cloud[0],{cov:o.cloud[1],c:o.cloud[2],s:o.cloud[3],a:o.cloud[4]});bodiesOf(o);
  return Object.assign({at,limit:500,liq:o.liq||null},envOf(o.e));},
};
const rampH=(x,z)=>Math.abs(x)<.8&&z>8&&z<11.03?Math.min(1.5,1.5-(z-8.2)*(1.5/2.827)):-1e9;

const shipHereNow=()=>SH.g===gal&&SH.at===world;
function refreshShip(){shipVis=shipHereNow()||!!shipAnim;cols=(shipVis&&!shipAnim?shipColsNow():[]).concat(envCols);nearAt.set(1e9,0,0);}
function setWorld(k){
 if(env){scene.remove(env);env.traverse(o=>{if(o.geometry)o.geometry.dispose();[].concat(o.material||[]).forEach(m=>{if(m.uniforms&&m.uniforms.dep)m.uniforms.dep.value.dispose();if(m.map&&!KEEP.has(m.map)&&!Object.values(PTEX).includes(m.map))m.map.dispose();if(m!==M.hull&&m!==M.trim)m.dispose();});});}
 for(const R of relays){scene.remove(R.g);disposeObj(R.g);}relays.length=0;env=new THREE.Group();scene.add(env);envCols.length=0;cfgPart={};if(typeof clearWeaponFx==='function')clearWeaponFx();
 world=k;const P=dest(k);
 cfg=Object.assign(k==='orbit'?BUILD.orbit():BUILD[P.b](P.o||{},k),cfgPart);G=P.g;
 const space=!!cfg.space;planets.visible=sunCore.visible=sunGlow.visible=BH.g.visible=space;
 if(!space)tod=.3;
 shipAnim=null;refreshShip();
 groundAt=(x,z)=>Math.max(cfg.at(x,z),shipVis&&!shipAnim&&hatchP>.97&&!cfg.space?rampH(x,z):-1e9);
 scene.background=null;
 if(!cfg.fog){scene.fog.near=1e5;scene.fog.far=2e5;}
 if(!G){pl.v.y+=.35;pl.ground=false;items.forEach(it=>{it.v.set(rnd(-.3,.3),rnd(.15,.5),rnd(-.3,.3));it.w.set(rnd(-1.2,1.2),rnd(-1.2,1.2),rnd(-1.2,1.2));});}
 env.traverse(o=>{if(o.isInstancedMesh){o.frustumCulled=false;if(Q.shadow===0||Q.lvl!=='high'&&!o.userData.lod)o.castShadow=false;}else if(o.isMesh&&Q.shadow===0)o.castShadow=false;});natLodPos.set(1e9,0,0);
 updShipXf();updSky(0);placeSamples(k);placeProps(k);spawnVehicles(k);spawnScout(k);if(typeof spawnAliens==='function')spawnAliens();updHud();renderCrew();if(typeof onArrive==='function')onArrive(k);
}

/* ---------- day and night ---------- */
const _c1=new THREE.Color(),_c2=new THREE.Color(),_qa=new QT();
let dayF=1,baseHemi=.5,sunI=1;
function updSky(dt){
 if(cfg.space){
  shadowAt(REF.p);
  const sl=_v.copy(SUN_POS).sub(REF.p).normalize().applyQuaternion(_rqi);sunDir.copy(sl);
  sunI=inShadow?0:1.55;sunL.color.setHex(GALS[gal].sun);hemi.color.setHex(0x8494b0);hemi.groundColor.setHex(0x1a1d26);baseHemi=inShadow?.22:.4;dayF=inShadow?0:1;
  renderer.toneMappingExposure=1.3;scene.fog.near=1e5;scene.fog.far=2e5;
  for(const k in SYS)if(SYS[k].mesh.userData.clouds)SYS[k].mesh.userData.clouds.rotation.y+=dt*.004;
  BH.disk.uniforms.time.value=time;BH.lens.lookAt(farCam.position);
  return;}
 tod=(tod+dt/cfg.day.len)%1;
 const th=(tod-.25)*2*PI,t=cfg.day.tilt,az=cfg.day.az;
 sunDir.set(Math.cos(th),Math.sin(th)*Math.cos(t),Math.sin(th)*Math.sin(t)).applyAxisAngle(Y,az);
 skyAxis.set(0,-Math.sin(t),Math.cos(t)).applyAxisAngle(Y,az);skyQ.setFromAxisAngle(skyAxis,th);skyQi.copy(skyQ).invert();
 const e=sunDir.y;dayF=sm(-.2,.12,e);const lit=sm(-.03,.14,e);
 if(e>-.03){sunI=cfg.sunI*lit;sunL.color.copy(cfg.setC).lerp(cfg.sunC,sm(0,.3,e));}
 else{sunI=cfg.nightL[1]*sm(-.03,-.16,e);sunL.color.copy(cfg.nightL[0]);}
 hemi.color.copy(cfg.ambN[0]).lerp(cfg.amb[0],dayF);hemi.groundColor.copy(cfg.ambN[1]).lerp(cfg.amb[1],dayF);baseHemi=lerp(cfg.ambN[2],cfg.amb[2],dayF);
 renderer.toneMappingExposure=lerp(1.8,1.3,dayF);
 if(cfg.fog){const setf=1-sm(0,.3,Math.abs(e+.02));_c1.copy(cfg.fogDay).lerp(cfg.fogSet,setf*.6).multiplyScalar(lerp(.02,1,dayF));scene.fog.color.copy(_c1);scene.fog.near=cfg.fog[0];scene.fog.far=cfg.fog[1];}
 if(cfg.sky)cfg.sky.material.uniforms.time.value=time;
 if(cfg.clouds)for(const m of cfg.clouds){const u=m.material.uniforms;u.time.value=time;u.day.value=lerp(.03,1,dayF);u.sunC.value.copy(m.userData.base).lerp(cfg.setC,(1-sm(0,.3,e))*.7);m.position.x=camera.position.x;m.position.z=camera.position.z;}
 if(cfg.water){const u=cfg.water.material.uniforms,sk=cfg.sky;u.time.value=time;u.day.value=dayF;u.fogC.value.copy(scene.fog.color);u.fogN.value=scene.fog.near;u.fogF.value=scene.fog.far;if(sk){u.zen.value.copy(sk.material.uniforms.zen.value);u.hor.value.copy(sk.material.uniforms.hor.value);}u.sunC.value.copy(sunL.color);}
 if(cfg.bodies)for(const b of cfg.bodies){_v.copy(b.dir);if(b.rot)_v.applyQuaternion(skyQ);b.g.position.copy(camera.position).addScaledVector(_v,b.dist);b.g.rotation.y+=dt*.003;for(const m of b.g.userData.mats)if(m.uniforms.sunPos)m.uniforms.sunPos.value.copy(camera.position).addScaledVector(sunDir,1e7);}
 if(cfg.rings){const m=cfg.rings;m.position.copy(camera.position).add(_v.set(0,-2900,0));m.rotation.set(-PI/2+.42,0,.25);m.material.color.copy(m.userData.base).multiplyScalar(lerp(.05,1,dayF));}
 for(const o of env.children)if(o.renderOrder===-10)o.position.copy(camera.position);
}
/* ---------- real nature: photo-scanned rocks, cliffs, firs, ferns and grass ---------- */
// From Poly Haven's "Pine Forest" and nature collections (CC0), as packaged in the Babylon.js asset library.
const NAT={ok:false,m:{},parts:{}};
const NAT_FILES=['nat-fir','nat-fir-lo','nat-sapling','nat-fern1','nat-fern2','nat-grass1','nat-grass2','nat-rock1','nat-rock2','nat-rock3','nat-rockhd1','nat-rockhd2','nat-log','nat-deadtree','nat-cliff1','nat-cliff2','nat-cliff3','nat-quiver'];
// geometry baked into plain floats, standing on y=0, its largest side `size` (or height `height`)
function natParts(name,o){const key=name+JSON.stringify(o);if(NAT.parts[key])return NAT.parts[key];const src=NAT.m[name];if(!src)return null;
 const g=fitModel(src,o),out=[];g.updateMatrixWorld(true);
 g.traverse(m=>{if(!m.isMesh)return;const geo=m.geometry,mw=m.matrixWorld,nm=new THREE.Matrix3().getNormalMatrix(mw),p=deq(geo.attributes.position),G=new THREE.BufferGeometry(),v=new V3();
  for(let i=0;i<p.length;i+=3){v.set(p[i],p[i+1],p[i+2]).applyMatrix4(mw);p[i]=v.x;p[i+1]=v.y;p[i+2]=v.z;}G.setAttribute('position',new THREE.BufferAttribute(p,3));
  if(geo.attributes.normal){const n=deq(geo.attributes.normal);for(let i=0;i<n.length;i+=3){v.set(n[i],n[i+1],n[i+2]).applyMatrix3(nm).normalize();n[i]=v.x;n[i+1]=v.y;n[i+2]=v.z;}G.setAttribute('normal',new THREE.BufferAttribute(n,3));}
  if(geo.attributes.uv)G.setAttribute('uv',geo.attributes.uv.normalized?new THREE.BufferAttribute(deq(geo.attributes.uv),2):geo.attributes.uv);
  if(geo.attributes.tangent){const t=deq(geo.attributes.tangent);for(let i=0;i<t.length;i+=4){v.set(t[i],t[i+1],t[i+2]).transformDirection(mw);t[i]=v.x;t[i+1]=v.y;t[i+2]=v.z;}G.setAttribute('tangent',new THREE.BufferAttribute(t,4));}
  if(geo.attributes.color){const ca=geo.attributes.color;G.setAttribute('color',new THREE.BufferAttribute(deq(ca),ca.itemSize));}
  if(G.attributes.uv)G.setAttribute('uv2',G.attributes.uv);if(!G.attributes.normal)G.computeVertexNormals();
  if(geo.index)G.setIndex(geo.index);for(const gr of geo.groups)G.addGroup(gr.start,gr.count,gr.materialIndex);
  G.computeBoundingSphere();out.push({geo:G,mat:m.material});});
 return NAT.parts[key]=out;}
// greyer rocks for airless worlds: the photo colour is partly washed out before the tint
function natMat(mat,sat,key){if(sat>=1)return mat;const m=mat.clone();m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,'+sat.toFixed(2)+');');};m.customProgramCacheKey=()=>'sat'+sat.toFixed(2)+key;return m;}
// instanced copies of a model at the given matrices and colours
function natInst(name,o,list,sat,shadow){const parts=natParts(name,o);if(!parts||!list.length)return[];const out=[];
 for(const{geo,mat}of parts){const mats=[].concat(mat).map(m=>{if(m.alphaTest>.3&&/fir|sapling/.test(name))m.alphaTest=.28;return natMat(m,sat==null?1:sat,name);});const im=new THREE.InstancedMesh(geo,mats.length>1?mats:mats[0],list.length);
  list.forEach((e,i)=>{im.setMatrixAt(i,e.m);if(e.c)im.setColorAt(i,e.c);});im.castShadow=shadow!==false;im.receiveShadow=true;env.add(im);out.push(im);}
 const R=NAT_R[name];if(R&&out.length){for(const im of out)im.userData.lod=1;natLod.push({env,list:list.map(e=>({m:e.m,c:e.c,x:e.m.elements[12],z:e.m.elements[14]})),ims:out,R:R*Q.lod});}
 return out;}
// small things are drawn only near you (fog hides them further off); re-chosen as you move
const NAT_R={'nat-fern1':55,'nat-fern2':55,'nat-grass1':50,'nat-grass2':50,'nat-rock1':70,'nat-rock2':70,'nat-rock3':60,'nat-sapling':90,'nat-log':110,'nat-deadtree':130,'nat-rockhd1':230,'nat-rockhd2':230,'nat-quiver':260};
let natLod=[];const natLodPos=new V3(1e9,0,0);
function updNatLod(){natLod=natLod.filter(s=>s.env===env);if(!natLod.length)return;const px=pl.p.x,pz=pl.p.z;
 if((px-natLodPos.x)**2+(pz-natLodPos.z)**2<36)return;natLodPos.set(px,0,pz);
 for(const s of natLod){const R2=s.R*s.R;let k=0;for(const e of s.list){const dx=e.x-px,dz=e.z-pz;if(dx*dx+dz*dz>R2)continue;for(const im of s.ims){im.setMatrixAt(k,e.m);if(e.c)im.setColorAt(k,e.c);}k++;}
  for(const im of s.ims){im.count=k;im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;}}}
const _no=new THREE.Object3D();
const natM=(x,y,z,s,ry,rx,rz,sy)=>{_no.position.set(x,y,z);_no.rotation.set(rx||0,ry||0,rz||0);_no.scale.set(s,s*(sy||1),s);_no.updateMatrix();return _no.matrix.clone();};

/* rocks: small real stones everywhere, a few big scanned boulders */
function realRocks(at,n,color,mx,seed,rmin,rmax,o){o=o||{};n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),big=mx>.5,L={};const tint=new THREE.Color(color),k=Math.max(tint.r,tint.g,tint.b);
 const sat=o.sat!=null?o.sat:k>0&&Math.abs(tint.r-tint.b)<.06?.2:.75;
 const names=big?['nat-rockhd1','nat-rockhd2','nat-log','nat-rockhd1']:['nat-rock1','nat-rock2','nat-rock3'];
 let made=0;for(let i=0;i<n*3&&made<n;i++){const[x,z]=scatter(r,rmin||24,rmax||520),gh=at(x,z);if(o.above!=null&&gh<o.above)continue;
  const s=(.15+Math.pow(r(),3)*mx)*2.1,nm=names[(r()*names.length)|0],c=new THREE.Color(color).multiplyScalar((.85+r()*.4)/Math.max(.35,k)*.95);
  (L[nm]=L[nm]||[]).push({m:natM(x,gh-s*.12,z,s,r()*6.3,(r()-.5)*.4,(r()-.5)*.4,.7+r()*.5),c});
  if(s>1.1&&!o.nocol)envCols.push(box(x-s*.4,gh-2,z-s*.4,x+s*.4,gh+s*.45,z+s*.4));made++;}
 for(const nm in L)natInst(nm,{size:1},L[nm],sat,!o.noshadow);}

/* cliffs and mesas of scanned rock on barren and desert worlds */
function realCliffs(at,n,color,seed,sat,sea){n=Math.max(1,Math.round(n*Math.max(.6,Q.dens)));const r=rng(seed),L={};
 for(let i=0;i<n*4&&Object.values(L).reduce((a,b)=>a+b.length,0)<n;i++){const[x,z]=scatter(r,70,480),gh=at(x,z);if(sea!=null&&gh<sea+1)continue;
  const nm=['nat-cliff1','nat-cliff2','nat-cliff3'][(r()*3)|0],s=14+r()*30,c=new THREE.Color(color).multiplyScalar(.9+r()*.3);
  (L[nm]=L[nm]||[]).push({m:natM(x,gh-s*.12,z,s,r()*6.3,0,0,.55+r()*.5),c});envCols.push(box(x-s*.3,gh-3,z-s*.3,x+s*.3,gh+s*.25,z+s*.3));}
 for(const nm in L)natInst(nm,{size:1},L[nm],sat,true);}

/* forests: real firs near you, light flat cut-outs of the same tree further off */
let forest=null;
const firName=()=>NAT.m[Q.fir]?Q.fir:'nat-fir';
function makeImpostor(){const parts=natParts('nat-fir',{height:1});if(!parts)return null;const W=256,H=512,rt=new THREE.WebGLRenderTarget(W,H),sc=new THREE.Scene(),cam=new THREE.OrthographicCamera(-.28,.28,1.02,-.02,-5,5);cam.position.z=2;
 for(const{geo,mat}of parts){const m0=[].concat(mat)[0],mm=new THREE.MeshBasicMaterial({map:m0.map,alphaTest:.22,side:THREE.DoubleSide,color:0xffffff});sc.add(new THREE.Mesh(geo,mm));}
 const pc=new THREE.Color();renderer.getClearColor(pc);const pa=renderer.getClearAlpha();renderer.setRenderTarget(rt);renderer.setClearColor(0x2a3a1a,0);renderer.clear();renderer.render(sc,cam);renderer.setRenderTarget(null);renderer.setClearColor(pc,pa);
 const g=new THREE.BufferGeometry(),P=[],U=[],N=[],I=[];[0,PI/2].forEach((a,q)=>{const c=Math.cos(a)*.28,s=Math.sin(a)*.28,b=q*4;P.push(-c,-.02,-s,c,-.02,s,c,1.02,s,-c,1.02,-s);U.push(0,0,1,0,1,1,0,1);for(let i=0;i<4;i++)N.push(0,1,0);I.push(b,b+1,b+2,b,b+2,b+3);});
 g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setIndex(I);
 KEEP.add(rt.texture);return{geo:g,mat:std(0xffffff,{map:rt.texture,alphaTest:.35,side:THREE.DoubleSide,roughness:1,metalness:0}),rt};}
function realTrees(at,n,seed,sea,o){o=o||{};n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),T=[];
 for(let t=0;t<n*6&&T.length<n;t++){const[x,z]=scatter(r,30,540),y=at(x,z);if(y<sea+1.6||y>(o.maxH||34))continue;const sl=Math.abs(at(x+2,z)-at(x-2,z))+Math.abs(at(x,z+2)-at(x,z-2));if(sl>3.2)continue;
  if(r()>fbm(x*.01,z*.01,77)*1.6)continue;const h=10+r()*9;T.push({x,y,z,h,ry:r()*6.3});envCols.push(box(x-.4,y-1,z-.4,x+.4,y+h*.6,z+.4));}
 if(!NAT.imp)NAT.imp=makeImpostor();if(!NAT.imp)return false;
 const NEAR=Q.firNear,near=natInst(firName(),{height:1},T.slice(0,NEAR).map(e=>({m:natM(e.x,e.y,e.z,e.h,e.ry)})),1,true);
 for(const im of near)im.userData.lod=1;
 const far=new THREE.InstancedMesh(NAT.imp.geo,NAT.imp.mat,T.length);far.castShadow=true;far.receiveShadow=true;env.add(far);
 const tint=new THREE.Color();T.forEach((e,i)=>{far.setMatrixAt(i,natM(e.x,e.y,e.z,e.h,e.ry));far.setColorAt(i,tint.setHSL(.27,.2,.75+r()*.25));});
 forest={T,near,far,NEAR,env,t:0};updForest(true);return true;}
function updForest(force){const f=forest;if(!f||f.env!==env)return;if(!force&&(f.t-=1/60)>0)return;f.t=.5;
 const px=pl.p.x,pz=pl.p.z;f.T.forEach(e=>e.d=(e.x-px)*(e.x-px)+(e.z-pz)*(e.z-pz));const ord=f.T.map((e,i)=>i).sort((a,b)=>f.T[a].d-f.T[b].d);
 let k=0;for(let j=0;j<f.NEAR&&j<ord.length;j++){const e=f.T[ord[j]];if(e.d>90*90)break;const m=natM(e.x,e.y,e.z,e.h,e.ry);for(const im of f.near)im.setMatrixAt(k,m);k++;}
 for(const im of f.near){im.count=k;im.instanceMatrix.needsUpdate=true;}
 let q=0;for(let j=k;j<ord.length;j++){const e=f.T[ord[j]];f.far.setMatrixAt(q++,natM(e.x,e.y,e.z,e.h,e.ry));}f.far.count=q;f.far.instanceMatrix.needsUpdate=true;}

/* ferns, grass, saplings and fallen logs on the forest floor */
function realPlants(at,n,seed,sea){n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),L={};const add=(nm,e)=>(L[nm]=L[nm]||[]).push(e);
 for(let t=0;t<n*4;t++){const[x,z]=scatter(r,9,230),y=at(x,z);if(y<sea+1||y>30)continue;const sl=Math.abs(at(x+1,z)-at(x-1,z))+Math.abs(at(x,z+1)-at(x,z-1));if(sl>1.6)continue;
  const f=fbm(x*.02,z*.02,31),b=1.5+r()*.6,c=new THREE.Color(b*.95,b,b*.8),q=r();
  if(q<.42)add(f>.5?'nat-fern1':'nat-fern2',{m:natM(x,y-.05,z,.7+r()*.8,r()*6.3),c});
  else if(q<.9)add(r()<.5?'nat-grass1':'nat-grass2',{m:natM(x,y-.03,z,.5+r()*.7,r()*6.3),c});
  else if(q<.97)add('nat-sapling',{m:natM(x,y,z,1.2+r()*1.8,r()*6.3)});
  else add(r()<.5?'nat-log':'nat-deadtree',{m:natM(x,y-.1,z,1.4+r()*2.4,r()*6.3,0,0,r()<.5?.6:1)});}
 natInst('nat-fern1',{size:1},L['nat-fern1']||[],1,false);natInst('nat-fern2',{size:1},L['nat-fern2']||[],1,false);
 natInst('nat-grass1',{size:1},L['nat-grass1']||[],1,false);natInst('nat-grass2',{size:1},L['nat-grass2']||[],1,false);
 natInst('nat-sapling',{height:1},L['nat-sapling']||[],1,true);natInst('nat-log',{size:1},L['nat-log']||[],1,true);natInst('nat-deadtree',{size:1},L['nat-deadtree']||[],1,true);}

/* quiver trees on dry worlds */
function realQuivers(at,n,seed,sea){n=Math.max(1,Math.round(n*Q.dens));const r=rng(seed),L=[];for(let t=0;t<n*5&&L.length<n;t++){const[x,z]=scatter(r,25,480),y=at(x,z);if(sea!=null&&y<sea+1.5)continue;const h=3+r()*4;L.push({m:natM(x,y-.1,z,h,r()*6.3)});envCols.push(box(x-.4,y-1,z-.4,x+.4,y+h,z+.4));}
 natInst('nat-quiver',{height:1},L,1,true);}

/* photo ground textures, used as fine detail under each world's own colours */
const GTEX={};
{const tl=new THREE.TextureLoader(),mean=img=>{const c=document.createElement('canvas');c.width=c.height=8;const x=c.getContext('2d');x.drawImage(img,0,0,8,8);const d=x.getImageData(0,0,8,8).data;const m=[0,0,0];for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)m[k]+=Math.pow(d[i+k]/255,2.2);return new V3(...m.map(v=>1/Math.max(.02,v/64)));};
 const ld=(n,srgb,cb)=>tl.load('tex/'+n+'.jpg',t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;if(cb)cb(t);});
 const pair=(k,a,b)=>{const G={k:0};GTEX[k]=G;G.a=ld(a,1,t=>{G.ka=mean(t.image);G.k++;});G.an=a==='g-regolith'?rockN:ld(a+'-n');G.b=ld(b,1,t=>{G.kb=mean(t.image);G.k++;});for(const t of[G.a,G.b]){t.encoding=THREE.sRGBEncoding;t.repeat.set(2,2);}if(G.an!==rockN)G.an.repeat.set(2,2);};
 pair('forest','g-leaves','g-trail');pair('rock','g-trail','g-rock');pair('moon','g-regolith','g-rock');}
const GROUND={earth:'forest',boreal:'forest',veyra:'forest',aqua:'forest',myco:'forest',nyx:'forest',verdara:'forest',moon:'moon',mercury:'moon',pluto:'moon',europa:'moon',glacia:'moon',ganymede:'moon',callisto:'moon',enceladus:'moon',triton:'moon',ceres:'moon'};
const groundKind=k=>GROUND[k]||'rock';
function groundMat(kind){const G=GTEX[kind];
 if(!G||G.k<2)return new THREE.MeshStandardMaterial({vertexColors:true,map:grainT,normalMap:rockN,normalScale:new THREE.Vector2(.9,.9),roughness:1,metalness:0});
 const mat=new THREE.MeshStandardMaterial({vertexColors:true,map:G.a,normalMap:kind==='moon'?rockN:G.an,normalScale:new THREE.Vector2(.8,.8),roughness:1,metalness:0});
 mat.onBeforeCompile=sh=>{sh.uniforms.tB={value:G.b};sh.uniforms.kA={value:G.ka};sh.uniforms.kB={value:G.kb};
  sh.vertexShader='attribute float slw;varying float vSl;\n'+sh.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vSl=slw;');
  sh.fragmentShader='uniform sampler2D tB;uniform vec3 kA,kB;varying float vSl;\n'+sh.fragmentShader.replace('#include <map_fragment>',
   'vec3 ga=mapTexelToLinear(texture2D(map,vUv)).rgb*kA,gb=mapTexelToLinear(texture2D(tB,vUv*.61+.37)).rgb*kB,gf='+(kind==='moon'?'vec3(1.)':'mapTexelToLinear(texture2D(map,vUv*.093)).rgb*kA')+';\n float fd=smoothstep(40.,320.,length(vViewPosition));\n diffuseColor.rgb*=clamp(mix(mix(ga,gb,vSl),mix(gf,vec3(1.),.4),fd),0.,2.2)'+(kind==='moon'?'*.85+.15':'')+';');};
 mat.customProgramCacheKey=()=>'ground-'+kind;return mat;}

Promise.all(NAT_FILES.map(f=>loadModel(f).then(s=>{NAT.m[f]=s;}).catch(()=>{}))).then(()=>{NAT.ok=!!NAT.m['nat-fir'];});
function updNature(){if(forest)updForest(false);updNatLod();}
/* ---------- numbers that upgrades and survival perks change ---------- */
// upgrades last between games; perks last for one survival run
let dmgUp=1,cdUp=1,armUp=1,mvUp=1,fuelMax=2.5,regUp=0,shipUp=1,aimMv=1,sideMv=1;
const PK={dmg:1,cd:1,mv:1,arm:1,jet:0,boom:0,vamp:0,ice:0};
function resetPerks(){Object.assign(PK,{dmg:1,cd:1,mv:1,arm:1,jet:0,boom:0,vamp:0,ice:0});}
const fuelCap=()=>fuelMax+PK.jet;

/* ---------- player ---------- */
const PR=.3,EPS=1e-4,PH0=1.75,PHC=1.15;let PH=PH0;
const pl={p:new V3(0,2.2,1.5),v:new V3(),yaw:0,pitch:0,ground:false};
let nearCols=[],stepOK=false;const nearAt=new V3(1e9,0,0);
function refreshNear(force){if(!force&&Math.abs(pl.p.x-nearAt.x)<4&&Math.abs(pl.p.z-nearAt.z)<4)return;nearAt.copy(pl.p);const x=pl.p.x,z=pl.p.z;nearCols=cols.filter(b=>b.x1>x-12&&b.x0<x+12&&b.z1>z-12&&b.z0<z+12);}
const hit=(b,x,y,z)=>b.on&&x+PR>b.x0&&x-PR<b.x1&&z+PR>b.z0&&z-PR<b.z1&&y+PH>b.y0&&y<b.y1;
function anyHit(x,y,z){for(const b of nearCols)if(hit(b,x,y,z))return b;return null;}
// walking into a low ledge (the ramp lip, a step) lifts you onto it instead of stopping you
function moveH(ax,d){if(!d)return;const p=pl.p;p[ax]+=d;
 for(const b of nearCols){if(!hit(b,p.x,p.y,p.z))continue;const up=b.y1-p.y;
  if(G>0&&stepOK&&up>0&&up<=.55){const oy=p.y;p.y=b.y1+EPS;if(!anyHit(p.x,p.y,p.z)){pl.ground=true;continue;}p.y=oy;}
  p[ax]=d>0?b[ax+'0']-PR-EPS:b[ax+'1']+PR+EPS;pl.v[ax]=G>0?0:-pl.v[ax]*.3;}}
function moveV(d){if(!d)return;const p=pl.p;p.y+=d;
 for(const b of nearCols){if(!hit(b,p.x,p.y,p.z))continue;if(d<0){p.y=b.y1+EPS;if(G>0)pl.ground=true;}else p.y=b.y0-PH-EPS;pl.v.y=G>0?0:-pl.v.y*.3;}}
// caught inside a box (the hatch shutting on you, settling into the floor): out the shortest way,
// never shoved across the box and out through a wall
function depen(){const p=pl.p;for(const b of nearCols){if(!hit(b,p.x,p.y,p.z))continue;
  const pen=[[b.x1-(p.x-PR),'x',1],[(p.x+PR)-b.x0,'x',-1],[b.z1-(p.z-PR),'z',1],[(p.z+PR)-b.z0,'z',-1],[b.y1-p.y,'y',1],[(p.y+PH)-b.y0,'y',-1]];
  let m=pen[0];for(const q of pen)if(q[0]<m[0])m=q;p[m[1]]+=m[2]*(m[0]+EPS);}}
// crouching: lower, slower and a smaller target. You only stand up again where there is room
let crouch=false,crK=0;
const canCrouch=()=>started&&G>0&&!swimming&&!piloting&&!drv&&!ko&&!busy&&!menuOpen&&!panelOpen&&!PHO.on&&(pl.ground||airT<.3);
function headroom(){const p=_p0.copy(pl.p);if(shipXf&&shipVis)toShipP(p);const h=PH;PH=PH0;const b=nearCols.some(c=>hit(c,p.x,p.y+.02,p.z));PH=h;return!b;}
function crouchSet(on){if(on===crouch)return true;if(!on&&PH<PH0&&!headroom()){toast('No room to stand up here.',1500);return false;}crouch=on;PH=on?PHC:PH0;padKey='';return true;}
function crouchTap(){if(crouch){if(started&&!menuOpen&&!panelOpen)crouchSet(false);return true;}if(!canCrouch())return false;crouchSet(true);sfx.step();return true;}
function updCrouch(dt){if(crouch&&(!started||!G||swimming||piloting||drv||ko||busy||airT>.6)){crouch=false;PH=PH0;padKey='';}
 crK+=((crouch?1:0)-crK)*Math.min(1,dt*11);if(Math.abs(crK-(crouch?1:0))<.004)crK=crouch?1:0;}
// the cabin is airtight: you only get in or out through the open airlock at the back
const _p0=new V3();const viaDoor=p=>hatchP>.97&&Math.abs(p.x)<1.25&&p.z>7.3;
const _lp=new V3();
// my position in the ship's own frame
const lpos=()=>shipXf?toShipP(_lp.copy(pl.p)):_lp.copy(pl.p);
const inCabin=p=>Math.abs(p.x)<3.05&&p.z>-8.1&&p.z<8.05&&p.y>1.2&&p.y<4.6;
const inside=()=>shipVis&&!shipAnim&&inCabin(lpos());

let fuel=2.5,airT=0,jetting=false,lastJet=0,started=false,menuOpen=false,busy=false,hatchP=0,hatchTo=0,time=0,last=performance.now(),shake=0,shakeTo=0,bob=0,bobS=1,flash=0,stormT=4,roll=0,swimming=false,splashT=0,burnT=0;
const K={},btn={jump:false,down:false,fire:false},joy={id:null,x0:0,y0:0,x:0,y:0},look={id:null,lx:0,ly:0};
const _pv2=new V3(),_pg=new V3();
function updatePlayer(dt){
 updCrouch(dt);
 const live=started&&!menuOpen&&!busy&&!ko&&!panelOpen&&!PHO.on;
 if(piloting){pl.p.copy(SEAT);if(shipXf)fromShipP(pl.p);pl.v.set(0,0,0);pl.ground=false;jetting=false;swimming=false;return;}
 if(drv){jetting=false;swimming=false;return;}
 let ix=0,iy=0,jumpH=false,downH=false,run=false;
 if(live){ix=(K.KeyD||K.ArrowRight?1:0)-(K.KeyA||K.ArrowLeft?1:0)+joy.x;iy=(K.KeyW||K.ArrowUp?1:0)-(K.KeyS||K.ArrowDown?1:0)+joy.y;const l=Math.hypot(ix,iy);if(l>1){ix/=l;iy/=l;}
  jumpH=!!(K.Space||btn.jump);if(crouch&&jumpH&&!crouchSet(false))jumpH=false;downH=!!(K.KeyC||K.ShiftLeft||K.ShiftRight||btn.down);run=!!(K.ShiftLeft||K.ShiftRight)||Math.hypot(joy.x,joy.y)>.93;}
 const v=pl.v,cy=Math.cos(pl.yaw),sy=Math.sin(pl.yaw),p=pl.p;
 const wasG=pl.ground,wasSwim=swimming;stepOK=wasG||airT<.12;pl.ground=false;swimming=false;jetting=false;
 const liq=cfg.liq,inLiq=cfg.sea!=null&&p.y<cfg.sea-1.15;
 if(!G){const cp=Math.cos(pl.pitch),sp=Math.sin(pl.pitch),a=4.2;
  v.x+=(-sy*cp*iy+cy*ix)*a*dt;v.y+=(sp*iy+(jumpH?1:0)-(downH?1:0))*a*dt;v.z+=(-cy*cp*iy-sy*ix)*a*dt;
  // outside the ship in space: the black hole pulls you in
  if(world==='orbit'&&!att){toGlobal(_pg.copy(p));const d=bhPull(_pg,_pv2);fromGlobalD(_pv2);v.addScaledVector(_pv2,dt);if(d<BH.r){meIntoBH();return;}
   if(d<9000&&(time%5)<dt)toast(`The black hole is pulling you in · ${(d/1000).toFixed(1)} km`);}
  else v.multiplyScalar(Math.exp(-.55*dt));
  const s=v.length(),cap=att?4:60;if(s>cap)v.multiplyScalar(cap/s);
 }else if(inLiq&&liq!=='lava'){
  swimming=true;const spd=run?3:2,tx=(-sy*iy+cy*ix)*spd,tz=(-cy*iy-sy*ix)*spd,k=Math.min(1,2.5*dt);v.x+=(tx-v.x)*k;v.z+=(tz-v.z)*k;
  if(downH)v.y+=(-2.2-v.y)*Math.min(1,3*dt);else if(jumpH&&p.y>cfg.sea-1.6)v.y=Math.max(v.y,2.6);else v.y+=(((cfg.sea-1.4)-p.y)*3-v.y*1.8)*dt*3;
  fuel=Math.min(fuelCap(),fuel+dt);airT=0;
  if(!wasSwim){sfx.splash();if(liq==='acid')toast('Acid! Get out of the lake.');}
  if(liq==='acid'&&(burnT-=dt)<0){burnT=.5;hurt(5,'acid');}
  if((splashT-=dt)<0&&Math.hypot(v.x,v.z)>1){splashT=.7;sfx.swim();}
 }else{
  const wade=cfg.sea!=null&&p.y<cfg.sea-.2&&liq!=='lava'?.65:1;
  const heavy=G>9.81?Math.sqrt(9.81/G):1,spd=(crouch?1.75:run?5.6:3.2)*heavy*wade*evSpd*mvUp*PK.mv*aimMv*sideMv,tx=(-sy*iy+cy*ix)*spd,tz=(-cy*iy-sy*ix)*spd;
  const acc=wasG?11*cl(Math.sqrt(G/9.81)+.35,.5,1):(G<3?2.4:1.3),k=Math.min(1,acc*dt);
  v.x+=(tx-v.x)*k;v.z+=(tz-v.z)*k;
  if(wasG){airT=0;fuel=Math.min(fuelCap(),fuel+dt*.9);}else airT+=dt;
  jetting=!wasG&&jumpH&&airT>.25&&fuel>0&&live;
  if(jetting){v.y+=13*dt;fuel=Math.max(0,fuel-dt);if(time-lastJet>.13){lastJet=time;sfx.jet();}if(G>20&&fuel<.05)toast('A jetpack is too weak for this gravity.');}
  if(wasG&&jumpH){v.y=evG<1?4.2:3.2;sfx.jump();}
  else if(wasG&&G<2.5&&Math.hypot(v.x,v.z)>2.4)v.y=1;
  v.y=Math.max(-50,v.y-G*evG*dt);
  if(liq==='lava'&&cfg.sea!=null&&p.y<cfg.sea-.1){v.y=Math.max(v.y,6);if((burnT-=dt)<0){burnT=.35;hurt(18,'lava');sfx.hiss();}}
 }
 // move in the ship's frame when it sits at an angle or is flying past
 if(shipXf&&shipVis){toShipP(p);toShipD(v);refreshNear(true);}else refreshNear();
 const guard=shipVis&&!shipAnim,in0=guard&&inCabin(p);_p0.copy(p);depen();
 const n=Math.max(1,Math.ceil(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))*dt/.1)),h=dt/n;
 for(let i=0;i<n;i++){moveH('x',v.x*h);moveH('z',v.z*h);moveV(v.y*h);}
 if(guard&&inCabin(p)!==in0&&!viaDoor(p)&&!viaDoor(_p0)){p.copy(_p0);v.multiplyScalar(-.2);}
 if(shipXf&&shipVis){fromShipP(p);fromShipD(v);}
 if(G){const gh=groundAt(p.x,p.z);
  if(p.y<gh){p.y=gh;if(v.y<0)v.y=0;pl.ground=true;}
  else if(wasG&&!pl.ground&&v.y<=0&&p.y-gh<.35){p.y=gh;v.y=0;pl.ground=true;}}
 if(cfg.limit){const r=Math.hypot(p.x,p.z);if(r>cfg.limit){p.x*=cfg.limit/r;p.z*=cfg.limit/r;if(!cfg.station&&(time%4)<dt)toast('Too far from the landing site. Your suit only has air for this range.');}}
 if(G&&p.y<-60){if(shipVis)p.set(0,1.6,5);else p.set(0,cfg.at(0,4)+.2,4);v.set(0,0,0);toast('A rescue drone carried you back.');}
 const hs=Math.hypot(v.x,v.z);
 if(pl.ground&&hs>.5){bob+=dt*hs*2.1*cl(Math.sqrt(G/9.81),.5,1.25);const s=Math.sign(Math.sin(bob));if(s!==bobS){bobS=s;sfx.step();}}else bob*=.9;
 if(wasG===false&&pl.ground&&G)sfx.land();
}
function updItems(dt){
 const H=PI/2,lp=lpos();
 for(const it of items){const p=it.m.position,v=it.v,r=it.r,w=it.w;
  if(G)v.y-=G*dt;else v.multiplyScalar(Math.exp(-.04*dt));
  p.addScaledVector(v,dt);it.m.rotation.x+=w.x*dt;it.m.rotation.y+=w.y*dt;it.m.rotation.z+=w.z*dt;
  if(p.x<IB.x0+r){p.x=IB.x0+r;v.x=Math.abs(v.x)*.5;}if(p.x>IB.x1-r){p.x=IB.x1-r;v.x=-Math.abs(v.x)*.5;}
  if(p.z<IB.z0+r){p.z=IB.z0+r;v.z=Math.abs(v.z)*.5;}if(p.z>IB.z1-r){p.z=IB.z1-r;v.z=-Math.abs(v.z)*.5;}
  if(p.y>IB.y1-r){p.y=IB.y1-r;v.y=-Math.abs(v.y)*.5;}
  if(p.y<IB.y0+r){p.y=IB.y0+r;v.y=G?(Math.abs(v.y)>.8?Math.abs(v.y)*.3:0):Math.abs(v.y)*.5;
   if(G){const f=Math.exp(-6*dt);v.x*=f;v.z*=f;w.multiplyScalar(f);const rr=it.m.rotation,t=Math.min(1,dt*8);rr.x+=(Math.round(rr.x/H)*H-rr.x)*t;rr.z+=(Math.round(rr.z/H)*H-rr.z)*t;}}
  if(!shipVis)continue;
  const cy=cl(p.y,lp.y+.3,lp.y+1.5);let dx=p.x-lp.x,dy=p.y-cy,dz=p.z-lp.z;const d=Math.hypot(dx,dy,dz),Rr=r+.32;
  if(d<Rr){if(d<1e-3){dx=0;dy=1;dz=0;}else{dx/=d;dy/=d;dz/=d;}const push=Rr-d;p.x+=dx*push;p.y+=dy*push;p.z+=dz*push;
   const vn=(v.x-pl.v.x)*dx+(v.y-pl.v.y)*dy+(v.z-pl.v.z)*dz;if(vn<0){const imp=-vn*1.3+.3;v.x+=dx*imp;v.y+=dy*imp;v.z+=dz*imp;w.set(rnd(-3,3),rnd(-3,3),rnd(-3,3));}}}
}
// leaving the cabin in space: the outside stays where it is, even if the ship flies off
function checkAttach(){if(world!=='orbit'||drv)return;
 if(att){if(!piloting&&!inCabin(pl.p)){REF.p.copy(SHIP.p);REF.q.copy(SHIP.q);att=false;}return;}
 if(!shipVis)return;const lp=lpos();if(!inCabin(lp))return;
 // back inside: switch to the ship's frame, keeping where I look
 _e.set(pl.pitch,pl.yaw,0,'YXZ');_q.setFromEuler(_e).premultiply(SXqi);_e.setFromQuaternion(_q,'YXZ');pl.yaw=_e.y;pl.pitch=cl(_e.x,-1.5,1.5);
 pl.p.copy(lp);toShipD(pl.v);if(pl.v.length()>3)pl.v.setLength(3);att=true;}

/* ---------- laser blasters and health ---------- */
let acidT=-99,hp=100,ko=false,koT=0,hurtT=0,invT=0,fireT=0,kick=0,lastHurtAt=-99,myKOs=0,hitMarkT=0,pingT=0;
const BOLT_SPD=85,DMG=25,MAX_BOUNCE=100;
const boltGeo=new THREE.CylinderGeometry(.035,.035,1.3,6,1,true);boltGeo.rotateX(PI/2);
const bolts=[],sparks=[],ZAX=new V3(0,0,1);
function spawnBolt(o,d,col,mine,opt){opt=opt||{};const g=new THREE.Group(),sz=opt.size||1,k=opt.w!=null?WEAPONS[opt.w].k:'blaster';
 const add=(c,op,s)=>{const m=new THREE.Mesh(boltGeo,new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));m.scale.set(s*sz,s*sz,k==='scatter'?.5:1);g.add(m);};
 if(k==='bubble'){g.add(new THREE.Mesh(new THREE.SphereGeometry(.22,20,14),new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.28,metalness:.7,roughness:.05,envMap:envT,envMapIntensity:2})));const gl=glowSprite(0xffb8f0,.35,.8);g.add(gl);}
 else if(k==='blink'){const c=new THREE.Mesh(new THREE.OctahedronGeometry(.12,0),new THREE.MeshBasicMaterial({color:0x3affd8}));g.add(c);const gl=glowSprite(0x3affd8,.9,1.1);gl.material.fog=false;g.add(gl);}
 else{add(0xffffff,1,.6);add(col,.85,2.4);const gl=glowSprite(col,.75,1.3*sz);gl.material.fog=false;g.add(gl);}
 g.position.copy(o);g.quaternion.setFromUnitVectors(ZAX,d);scene.add(g);
 bolts.push({g,p:o.clone(),d:d.clone(),life:opt.life||2.2,mine,col,n:0,age:0,spd:opt.spd||BOLT_SPD,maxB:opt.maxB!=null?opt.maxB:MAX_BOUNCE,dmg:opt.dmg!=null?opt.dmg:DMG,fx:opt.fx||null,grav:!!opt.grav,wob:!!opt.wob,end:opt.end||null,k,v:d.clone().multiplyScalar(opt.spd||BOLT_SPD)});}
// what happens when a special shot finishes: I jump to where my blink orb landed
function boltEnd(b){if(b.end==='boom'){rocketEnd(b);return;}if(b.mine&&b.end==='blink')blinkTo(b);}
// back along the orb's path to the first place my whole body fits, on the same side of the hull as the orb
function blinkTo(b){const from=pl.p.clone(),near=shipVis&&!shipAnim,q=new V3(),l=new V3();q.copy(b.p);if(near&&shipXf)toShipP(q);const orbIn=near&&inShell(q);let ok=false;
 for(let k=.4;k<Math.max(.5,b.age*b.spd)&&!ok;k+=.25)for(const dy of[-.9,-.4,-1.5,0]){q.copy(b.p).addScaledVector(b.d,-k);
  if(near&&shipXf)toShipP(q);q.y+=dy;if(orbIn)q.y=cl(q.y,1.45,4.55-PH);
  if(!shipXf&&G)q.y=Math.max(q.y,groundAt(q.x,q.z)+.03);
  pl.p.copy(q);refreshNear(true);if(anyHit(q.x,q.y,q.z))continue;
  if(near){const f=inShell(q),h=inShell(l.copy(q).setY(q.y+PH));if(orbIn?!(f&&h):f||h)continue;}
  ok=true;break;}
 if(!ok){pl.p.copy(from);refreshNear(true);spark(b.p,0x3affd8,1.5);toast('No room to land there.',1600);return;}
 if(near&&shipXf)fromShipP(pl.p);pl.v.set(0,0,0);refreshNear(true);sfx.warp();spark(b.p,0x3affd8,3);flash=.4;}
function spark(p,col,s){const sp=glowSprite(col,1,s||1.4);sp.material.fog=false;sp.position.copy(p);scene.add(sp);sparks.push({sp,t:.35});}
function dropObj(o){scene.remove(o);o.traverse(q=>{if(q.material)q.material.dispose();});}
const _bp=new V3(),_bq=new V3(),_bl=new V3(),_bpl=new V3(),_bn=new V3(),_bd=new V3();
// where the segment pp->q first enters a box (slab test, so thin walls can't be skipped): the face normal, or null
function boxNormal(c,pp,q,out){if(!c.on)return null;let t0=0,t1=1,ax=-1,sg=0;
 for(let i=0;i<3;i++){const a=i===0?'x':i===1?'y':'z',lo=c[a+'0'],hi=c[a+'1'],o=pp[a],d=q[a]-o;
  if(Math.abs(d)<1e-9){if(o<=lo||o>=hi)return null;continue;}
  let ta=(lo-o)/d,tb=(hi-o)/d;if(ta>tb){const t=ta;ta=tb;tb=t;}
  if(ta>t0){t0=ta;ax=i;sg=d>0?-1:1;}if(tb<t1)t1=tb;if(t0>t1)return null;}
 if(ax<0)return null;// already inside: let it leave
 out.set(0,0,0);out.setComponent(ax,sg);return out;}
// the cabin is sealed for shots: nothing passes between inside and outside except through the open airlock,
// whatever gaps there are between the visible pieces
const SHELL={x0:-3.05,x1:3.05,y0:1.2,y1:4.6,z0:-8.1,z1:8.05};
const inShell=p=>p.x>SHELL.x0&&p.x<SHELL.x1&&p.y>SHELL.y0&&p.y<SHELL.y1&&p.z>SHELL.z0&&p.z<SHELL.z1;
const _sm=new V3();
function shellCross(a,b){const ia=inShell(a);if(ia===inShell(b))return -1;let lo=0,hi=1;
 for(let i=0;i<12;i++){const t=(lo+hi)/2;_sm.lerpVectors(a,b,t);if(inShell(_sm)===ia)lo=t;else hi=t;}
 _sm.lerpVectors(a,b,hi);if(hatchP>.97&&_sm.z>SHELL.z1-.3&&Math.abs(_sm.x)<1.25&&_sm.y<3.9)return -1;return lo;}
// the same test for two points in my current frame; with a normal to bounce off, facing the side the shot came from
const _sn=new V3();
function throughHull(a,b,nOut){if(!shipVis||shipAnim)return false;_bl.copy(a);_bpl.copy(b);if(shipXf){toShipP(_bl);toShipP(_bpl);}const from=inShell(_bl);if(shellCross(_bl,_bpl)<0)return false;
 if(nOut){const m=_sm,dd=[[Math.abs(m.x-SHELL.x0),-1,0,0],[Math.abs(m.x-SHELL.x1),1,0,0],[Math.abs(m.y-SHELL.y0),0,-1,0],[Math.abs(m.y-SHELL.y1),0,1,0],[Math.abs(m.z-SHELL.z0),0,0,-1],[Math.abs(m.z-SHELL.z1),0,0,1]].sort((p,q)=>p[0]-q[0])[0];
  nOut.set(dd[1],dd[2],dd[3]);if(from)nOut.negate();if(shipXf)fromShipD(nOut);}return true;}
function bounce(b,n,col){b.d.addScaledVector(n,-2*b.d.dot(n)).normalize();b.n++;if(b.grav){b.v.reflect(n).multiplyScalar(.55);}b.life=Math.max(b.life,1.6);b.g.quaternion.setFromUnitVectors(ZAX,b.d);
 if(b.n<=b.maxB&&(pingT<=0)){pingT=.05;const dist=b.p.distanceTo(camera.position);sfx.ping(cl(6/(3+dist),.02,.5));}
 if(b.n%3===1)spark(b.p,col,.7);}
function hitAvatar(r,p){const a=r.av.g.position;if(r.d.w==='orbit'){_bd.set(0,.9,0).applyQuaternion(r.av.g.quaternion).add(a);return _bd.distanceTo(p)<.62;}return p.y>a.y-.05&&p.y<a.y+(r.d.cr?1.35:1.95)&&Math.hypot(p.x-a.x,p.z-a.z)<.46;}
function updBolts(dt){pingT-=dt;
 for(let i=bolts.length-1;i>=0;i--){const b=bolts[i];let dead=false;b.age+=dt;
  if(b.grav){b.v.y-=(G||0)*dt;b.spd=b.v.length();b.d.copy(b.v).normalize();}
  if(b.wob){b.d.x+=Math.sin(b.age*7)*dt*.4;b.d.y+=Math.cos(b.age*5)*dt*.3;b.d.normalize();}
  const step=b.spd*dt,n=Math.max(1,Math.ceil(step/.25));
  for(let s=0;s<n&&!dead;s++){_bq.copy(b.p);b.p.addScaledVector(b.d,step/n);
   if(throughHull(_bq,b.p,_sn)){b.p.copy(_bq);if(b.maxB===0){dead=true;boltEnd(b);break;}bounce(b,_sn,b.col);continue;}
   // players
   if(b.mine)for(const[id,r]of remote){if(!r.vis||r.d.ko)continue;if(hitAvatar(r,b.p)){dead=true;if(b.end==='boom')hitNet(id,30,b.d,null,2);if(b.end)boltEnd(b);else hitNet(id,b.dmg,b.d,b.fx,b.k==='scatter'?1.5:1);spark(b.p,b.col,2);break;}}
   if(!dead&&b.mine&&aliens.length){const al=alienAt(b.p);if(al){dead=true;if(b.end)boltEnd(b);else alienHurt(al,b.dmg>0?b.dmg*gunUp(b.k)*critAt(al,b.p):0,b.d,b.fx);spark(b.p,b.col,2);}}
   if(dead)break;
   if(b.mine&&b.dmg>0&&!b.fx&&b.n>0&&b.age>.12&&!ko&&invT<=0&&b.p.y>pl.p.y-.05&&b.p.y<pl.p.y+1.9-.6*crK&&Math.hypot(b.p.x-pl.p.x,b.p.z-pl.p.z)<.4&&(G||b.p.distanceTo(_bpl.copy(pl.p).setY(pl.p.y+.9))<.6)){dead=true;spark(b.p,b.col,2);hurt(b.dmg,'self');pl.v.addScaledVector(b.d,G?2:3);break;}
   // ground, water and lava
   const gh=groundAt(b.p.x,b.p.z);
   if(b.p.y<gh){b.p.copy(_bq);const e=.6;_bn.set(groundAt(b.p.x-e,b.p.z)-groundAt(b.p.x+e,b.p.z),2*e,groundAt(b.p.x,b.p.z-e)-groundAt(b.p.x,b.p.z+e));if(!Number.isFinite(_bn.x+_bn.z)||_bn.x*_bn.x+_bn.z*_bn.z>1e6)_bn.set(0,1,0);bounce(b,_bn.normalize(),b.col);continue;}
   if(cfg.sea!=null&&b.p.y<cfg.sea&&_bq.y>=cfg.sea){if(cfg.liq==='lava'){dead=true;spark(b.p,0xff8a30,1.6);boltEnd(b);break;}b.p.copy(_bq);bounce(b,_bn.set(0,1,0),b.col);continue;}
   // boxes: the ship's in its own frame, the world's as they are
   let nrm=null;
   if(shipVis&&!shipAnim){_bl.copy(b.p);_bpl.copy(_bq);if(shipXf){toShipP(_bl);toShipP(_bpl);}
    for(const c of shipColsNow())if((nrm=boxNormal(c,_bpl,_bl,_bn)))break;
    if(nrm&&shipXf)fromShipD(nrm);
    if(!nrm){for(const it of items){const q=it.m.position;if(_bl.distanceTo(q)<it.r+.05){it.v.addScaledVector(shipXf?toShipD(_bd.copy(b.d)):_bd.copy(b.d),2.2);it.w.set(rnd(-6,6),rnd(-6,6),rnd(-6,6));nrm=_bn.copy(_bl).sub(q).normalize();if(shipXf)fromShipD(nrm);break;}}}}
   if(!nrm)for(const c of envCols)if((nrm=boxNormal(c,_bq,b.p,_bn)))break;
   if(nrm){b.p.copy(_bq);if(b.maxB===0){dead=true;boltEnd(b);break;}bounce(b,nrm,b.col);}}
  b.g.position.copy(b.p);
  if(b.k==='blink')b.g.rotation.y+=dt*4;else if(b.k==='fwork'&&(b.tr=(b.tr||0)-dt)<0){b.tr=.045;spark(b.p,0xffc060,.55);}
  if(dead||b.n>b.maxB||(b.life-=dt)<0){if(!dead){if(b.n>b.maxB&&!b.end)spark(b.p,b.col,1);boltEnd(b);}dropObj(b.g);bolts.splice(i,1);}}
 for(let i=sparks.length-1;i>=0;i--){const s=sparks[i];s.t-=dt;s.sp.material.opacity=Math.max(0,s.t/.35);s.sp.scale.multiplyScalar(1+dt*3);if(s.t<=0){dropObj(s.sp);sparks.splice(i,1);}}
 if(bolts.length>60){dropObj(bolts[0].g);bolts.shift();}}
function clearBolts(){bolts.forEach(b=>dropObj(b.g));bolts.length=0;sparks.forEach(s=>dropObj(s.sp));sparks.length=0;}
const r2=v=>Math.round(v*100)/100,r3=v=>Math.round(v*1000)/1000;
function hurt(dmg,by,kd,fx,km){
 if(ko||invT>0||!started)return;
 if(dmg>0&&!remote.has(by)&&by!=='self'&&by!=='acid'&&by!=='lava'&&sideBlock())return;
 if(fx)applyFx(fx,by);
 if(!remote.has(by))dmg*=armUp*PK.arm;
 if(dmg>0){hp=Math.max(0,hp-dmg);hurtT=.6;lastHurtAt=time;sfx.hurt();shake=.04;if(by!=='acid'&&by!=='self'&&by!=='lava')dmgDirFor(by,kd);}
 if(kd){const k=_bd.set(kd[0],kd[1],kd[2]);if(world==='orbit')fromGlobalD(k);if(k.lengthSq()>.5)pl.v.addScaledVector(k.normalize(),(G?3:6)*(km||1));if(G&&pl.ground)pl.v.y+=1.5*Math.sqrt(km||1);}
 if(dmg<=0)return;
 const r=remote.get(by),nm=by==='self'?'Your own ricochet':by==='alien'?'An alien':by==='lava'?'Lava':by==='acid'?'Toxic rain':by==='meteor'?'A meteor':by==='raider'?'A raider':r?r.d.n:'Someone';
 if(hp<=0){ko=true;koT=3.5;if(piloting)piloting=false;if(drv)exitVeh(true);releaseInputs();netEvent({k:'ko',by});$('koTxt').textContent=by==='raider'?'Raiders shot down your scout':by==='self'?'Your own laser bounced back and got you':by==='lava'||by==='acid'||by==='meteor'?`${nm} got you`:`${nm} knocked you out`;$('ko').classList.add('on');}
 else if(by!=='acid'||time-acidT>12){if(by==='acid')acidT=time;toast(`${nm} ${by==='self'||by==='lava'||by==='acid'||by==='meteor'?'hurt':'hit'} you · health ${Math.round(hp)}`,1600);}}
function respawn(){hp=100;ko=false;invT=2.5;$('ko').classList.remove('on');pl.v.set(0,0,0);pl.pitch=0;
 // in a fight on the ground you get up near it, not back in the ship
 if((WV.on||ST.on&&ST.rel)&&groundWorld()){const[cx,cz]=WV.on&&WV.bc?[WV.bx,WV.bz]:ST.rel?[ST.rel.x,ST.rel.z]:[pl.p.x,pl.p.z],s=alienSpot(cx,cz,6,14);if(s){pl.p.set(s[0],groundAt(s[0],s[1])+.1,s[1]);pl.yaw=Math.atan2(s[0]-cx,s[1]-cz);onboard=false;refreshNear(true);invT=3.5;toast('Back on your feet. Get to it!',1800);return;}}
 if(shipVis&&!shipAnim){pl.p.set(0,1.6,2.5);if(world==='orbit'&&!att){att=true;}else if(shipXf)fromShipP(pl.p);pl.yaw=0;toast('Back on your feet inside the ship.');}
 else if(world==='orbit')toast('Back on your feet. Your ship is somewhere else.');
 else{pl.p.set(0,cfg.at(0,4)+.1,4);toast('Back on your feet at the landing site.');}}
function updHealth(dt){
 fireT-=dt;invT-=dt;kick*=Math.exp(-dt*18);hurtT-=dt;hitMarkT-=dt;
 if(ko){if((koT-=dt)<=0)respawn();}
 else if(hp<100&&time-lastHurtAt>5-regUp*.6)hp=Math.min(100,hp+12*(1+regUp*.25)*dt);
 if(btn.fire)fire();
 muzzleFlash.material.opacity*=Math.exp(-dt*30);
 $('hurt').style.opacity=Math.max(0,hurtT/.6)*.85+(ko?.6:0);
 $('cross').classList.toggle('hit',hitMarkT>0);
 $('hpB').style.width=hp+'%';$('hpB').style.background=hp>50?'#3ccf6e':hp>25?'#ffc531':'#ff4040';}
/* ---------- weapons: ten kinds, each with its own model, shot and effect ---------- */
const WEAPONS=[
 {k:'blaster',name:'Ricochet blaster',desc:'Fast bolts that bounce off walls up to 100 times.',rate:.24,col:0xff6a3a},
 {k:'scatter',name:'Scatter cannon',desc:'Seven hot pellets in a spread. Brutal up close.',rate:.9,col:0xffb03a},
 {k:'rail',name:'Rail lance',desc:'An instant beam that pierces everyone in its line.',rate:2.2,col:0x8fd8ff},
 {k:'cryo',name:'Cryo ray',desc:'Freezes whoever it hits solid for a few seconds.',rate:1.2,col:0x9fe8ff},
 {k:'grav',name:'Graviton pusher',desc:'A shockwave that hurls people and loose things away.',rate:1.8,col:0xb07aff},
 {k:'bubble',name:'Bubble wand',desc:'Traps a crewmate in a floating soap bubble.',rate:1.6,col:0xffa8e8},
 {k:'blink',name:'Blink caster',desc:'Fire an orb and teleport to wherever it lands.',rate:3,col:0x3affd8},
 {k:'party',name:'Confetti popper',desc:'Harmless. Streamers for celebrating.',rate:.45,col:0xffd23a},
 {k:'burst',name:'Nova rifle',desc:'Three quick, accurate shots. Aim for the eyes.',rate:.62,col:0x7dff9a},
 {k:'fwork',name:'Firework launcher',desc:'Rockets that burst into colour and hurt every alien nearby.',rate:1.3,col:0xffc531},
];
let curW=0;try{const w=+localStorage.getItem('astro.wpn');if(w>=0&&w<WEAPONS.length)curW=w;}catch(_){}

/* models, built from turned, extruded and glowing parts; forward is -z, the grip at the origin */
function makeWeapon(i,acc){const g=new THREE.Group(),A=new THREE.Color(acc),W=WEAPONS[i];
 const metal=std(0x2a2e36,{metalness:.75,roughness:.32,envMap:envT}),shell=std(0xe8eaee,{roughness:.38,metalness:.1,envMap:envT,envMapIntensity:.5}),
  trim=std(acc,{roughness:.4,metalness:.2,emissive:A,emissiveIntensity:.25}),glow=new THREE.MeshBasicMaterial({color:W.col,toneMapped:false}),dark=std(0x14161a,{roughness:.6}),
  glass=std(0xbfeaff,{roughness:.05,metalness:.1,transparent:true,opacity:.35,envMap:envT,envMapIntensity:1.4});
 const add=(geo,m,x,y,z,rx,ry,rz)=>{const o=new THREE.Mesh(geo,m);o.position.set(x||0,y||0,z||0);o.rotation.set(rx||0,ry||0,rz||0);o.castShadow=true;g.add(o);return o;};
 // turned part along -z from z0, profile [[radius, length]]
 const lathe=(pr,m,z0,seg)=>{const geo=new THREE.LatheGeometry(pr.map(([r,l])=>new THREE.Vector2(r,l)),seg||20);geo.rotateX(-PI/2);const o=add(geo,m,0,0,z0);return o;};
 // side profile [[forward, up]] extruded to width w
 const body=(pts,w,m,bev)=>{const s=new THREE.Shape();pts.forEach(([u,v],k)=>k?s.lineTo(u,v):s.moveTo(u,v));const geo=new THREE.ExtrudeGeometry(s,{depth:w,bevelEnabled:true,bevelThickness:bev||.008,bevelSize:bev||.008,bevelSegments:3,curveSegments:6});geo.rotateY(PI/2);geo.translate(-w/2,0,0);return add(geo,m);};
 const grip=()=>{body([[.035,.0],[-.035,.0],[-.06,-.15],[-.01,-.16],[.02,-.03]],.038,dark,.01);for(let k=0;k<4;k++)add(new THREE.BoxGeometry(.046,.006,.012),metal,0,-.035-k*.028,.03-k*.008);};
 const core=(x,y,z,s,c)=>{const sp=glowSprite(c||W.col,.85,s);sp.position.set(x,y,z);g.add(sp);return sp;};
 let muz=new V3(0,.01,-.4);
 if(W.k==='blaster'){grip();body([[-.07,.035],[.16,.05],[.24,.03],[.25,-.012],[.2,-.035],[.03,-.035],[-.075,-.01]],.052,shell);
  add(new THREE.BoxGeometry(.012,.014,.17),trim,.031,.012,-.08);add(new THREE.BoxGeometry(.012,.014,.17),trim,-.031,.012,-.08);
  lathe([[.0,0],[.024,0],[.024,.02],[.019,.03],[.019,.13],[.026,.135],[.026,.15],[.017,.16],[.0,.16]],metal,-.24);
  for(let k=0;k<3;k++)add(new THREE.TorusGeometry(.023,.004,6,18),metal,0,.008,-.27-k*.03);
  add(new THREE.BoxGeometry(.02,.03,.06),dark,0,.07,-.02);add(new THREE.BoxGeometry(.03,.012,.12),metal,0,.06,-.05);
  add(new THREE.BoxGeometry(.054,.022,.05),glow,0,.008,-.02);core(0,.008,-.405,.07);muz.set(0,.008,-.41);}
 else if(W.k==='scatter'){grip();body([[-.09,.04],[.2,.055],[.22,.025],[.21,-.04],[-.09,-.03]],.1,metal,.012);
  for(let a=0;a<3;a++)for(let b=0;b<2;b++){const x=(a-1)*.028,y=b?.03:-.002;lathe([[.0,0],[.014,0],[.014,.1],[.016,.1],[.016,.11],[0,.11]],shell,-.21).position.set(x,y,-.21);add(new THREE.CircleGeometry(.011,12),glow,x,y,-.322,0,PI);}
  body([[.05,-.04],[.15,-.04],[.15,-.075],[.05,-.075]],.07,trim,.01);add(new THREE.BoxGeometry(.11,.012,.2),trim,0,.065,-.02);core(0,.014,-.33,.11);muz.set(0,.014,-.34);}
 else if(W.k==='rail'){grip();body([[-.14,.03],[.05,.04],[.06,-.03],[-.14,-.035]],.06,metal);
  for(const s of[-1,1])add(new THREE.BoxGeometry(.014,.02,.5),shell,s*.026,.012,-.28);
  for(let k=0;k<6;k++){add(new THREE.TorusGeometry(.03,.006,6,20),trim,0,.012,-.1-k*.075);add(new THREE.TorusGeometry(.018,.003,6,16),glow,0,.012,-.1-k*.075);}
  add(new THREE.CylinderGeometry(.02,.02,.09,14),glow,0,.0,.1,PI/2);add(new THREE.CylinderGeometry(.026,.026,.1,14),glass,0,.0,.1,PI/2);
  add(new THREE.BoxGeometry(.03,.04,.08),dark,0,.07,-.04);core(0,.012,-.55,.09);muz.set(0,.012,-.56);}
 else if(W.k==='cryo'){grip();body([[-.08,.03],[.08,.04],[.1,-.03],[-.08,-.03]],.056,shell);
  add(new THREE.SphereGeometry(.055,20,14),glass,0,.06,-.03);add(new THREE.SphereGeometry(.042,16,12),glow,0,.055,-.03);
  lathe([[.0,0],[.03,0],[.03,.03],[.018,.12],[.022,.13],[.012,.15],[0,.15]],metal,-.1);
  for(let k=0;k<4;k++){const f=add(new THREE.BoxGeometry(.005,.05,.05),trim,0,.0,-.15-k*.022);f.rotation.z=k*PI/4;}
  core(0,.006,-.26,.08);core(0,.055,-.03,.12);muz.set(0,.006,-.27);}
 else if(W.k==='grav'){grip();body([[-.1,.03],[.06,.04],[.08,-.03],[-.1,-.03]],.06,metal);
  lathe([[.02,0],[.03,0],[.035,.05],[.06,.12],[.1,.16],[.104,.17],[.09,.17],[.055,.13],[.02,.06]],shell,-.06,28);
  for(let k=0;k<3;k++)add(new THREE.TorusGeometry(.038+k*.022,.004,6,28),k===2?glow:trim,0,0,-.13-k*.03);
  add(new THREE.CircleGeometry(.085,28),new THREE.MeshBasicMaterial({color:W.col,transparent:true,opacity:.35,toneMapped:false,side:THREE.DoubleSide}),0,0,-.215);
  add(new THREE.CylinderGeometry(.01,.01,.1,8),dark,.07,.0,-.02,0,0,PI/2);core(0,0,-.22,.16);muz.set(0,0,-.24);}
 else if(W.k==='bubble'){add(new THREE.CylinderGeometry(.018,.022,.16,12),std(0xffd8f0,{roughness:.4}),0,-.07,.0);
  add(new THREE.SphereGeometry(.045,18,12),std(0xaef0ff,{transparent:true,opacity:.6,roughness:.1}),0,.01,0);
  add(new THREE.CylinderGeometry(.006,.006,.2,8),trim,0,.02,-.12,PI/2);add(new THREE.TorusGeometry(.055,.008,8,30),std(0xff8ad8,{roughness:.3,emissive:0xff4ab8,emissiveIntensity:.3}),0,.02,-.24);
  add(new THREE.CircleGeometry(.05,28),new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.22,metalness:.6,roughness:.05,envMap:envT,side:THREE.DoubleSide}),0,.02,-.24);
  for(let k=0;k<3;k++)add(new THREE.SphereGeometry(.012+k*.004,10,8),std(0xbfefff,{transparent:true,opacity:.5}),.04-k*.02,.06+k*.02,-.08);muz.set(0,.02,-.26);}
 else if(W.k==='blink'){grip();body([[-.08,.03],[.06,.04],[.08,-.03],[-.08,-.03]],.05,shell);
  for(const s of[-1,1]){const pr=add(new THREE.BoxGeometry(.01,.012,.18),metal,s*.03,.01,-.15);pr.rotation.y=-s*.18;}
  const cr=add(new THREE.OctahedronGeometry(.032,0),new THREE.MeshStandardMaterial({color:W.col,emissive:W.col,emissiveIntensity:.8,roughness:.1,flatShading:true}),0,.01,-.2);cr.scale.set(.8,1.3,.8);g.userData.spin=cr;
  core(0,.01,-.2,.14);muz.set(0,.01,-.24);}
 else if(W.k==='burst'){grip();body([[-.16,.02],[-.05,.045],[.2,.042],[.3,.02],[.3,-.016],[.06,-.035],[-.05,-.03],[-.16,-.05]],.05,shell);
  body([[.02,.045],[.22,.042],[.2,.062],[.04,.064]],.03,metal);lathe([[0,0],[.016,0],[.016,.2],[.022,.205],[.022,.25],[.012,.255],[0,.255]],metal,-.28);
  for(const s of[-1,1]){add(new THREE.BoxGeometry(.008,.012,.24),glow,s*.03,.016,-.1);add(new THREE.BoxGeometry(.01,.02,.07),trim,s*.03,-.012,.09);}
  lathe([[0,0],[.017,0],[.019,.01],[.014,.03],[.014,.09],[.02,.115],[.02,.125],[0,.125]],dark,.02).position.y=.088;add(new THREE.CircleGeometry(.017,16),glass,0,.088,-.106,0,PI);
  add(new THREE.BoxGeometry(.028,.075,.045),dark,0,-.055,-.08,.18);add(new THREE.BoxGeometry(.03,.012,.03),glow,0,-.092,-.087,.18);core(0,.008,-.54,.08);muz.set(0,.008,-.55);}
 else if(W.k==='fwork'){grip();const st=ctex(64,64,(x,w,h)=>{x.fillStyle='#c3202e';x.fillRect(0,0,w,h);x.fillStyle='#ffe9b0';for(let k=-4;k<8;k++){x.beginPath();x.moveTo(k*16,0);x.lineTo(k*16+8,0);x.lineTo(k*16+40,h);x.lineTo(k*16+32,h);x.fill();}});
  const gold=std(0xffc531,{metalness:.8,roughness:.25,envMap:envT});lathe([[.036,0],[.046,0],[.046,.3],[.054,.305],[.054,.33],[.04,.33],[.04,.02]],std(0xffffff,{map:st,roughness:.45}),.08,24).position.y=.03;
  for(const z of[.06,-.08,-.22])add(new THREE.TorusGeometry(.049,.007,8,24),gold,0,.03,z);
  add(new THREE.CylinderGeometry(.026,.026,.09,14),std(0x2fd5d0,{roughness:.4}),0,.03,-.24,PI/2);const tip=add(new THREE.ConeGeometry(.032,.07,14),gold,0,.03,-.32);tip.rotation.x=-PI/2;
  body([[-.05,.085],[.08,.085],[.07,.11],[-.03,.11]],.016,metal);core(0,.03,-.37,.1);muz.set(0,.03,-.38);}
 else{// confetti popper: a striped party cone
  const ct=ctex(64,64,(x,w,h)=>{for(let k=0;k<8;k++){x.fillStyle=['#ff4f8b','#ffd23a','#2fd5d0','#c061ff'][k%4];x.fillRect(0,k*8,w,8);}});
  add(new THREE.CylinderGeometry(.015,.02,.12,12),dark,0,-.06,0);lathe([[0,0],[.02,0],[.07,.2],[.075,.21],[0,.21]],std(0xffffff,{map:ct,roughness:.6}),-.03,24);
  for(let k=0;k<6;k++)add(new THREE.SphereGeometry(.008,6,4),new THREE.MeshBasicMaterial({color:[0xff4f8b,0xffd23a,0x2fd5d0][k%3]}),Math.cos(k)*.04,Math.sin(k)*.04,-.24);muz.set(0,0,-.25);}
 g.userData.muzzle=muz;return g;}

/* the first-person view model: its own lights and depth, drawn after the world so it never sinks into walls */
const vmScene=new THREE.Scene(),vmRoot=new THREE.Group();vmScene.add(vmRoot);
vmScene.add(new THREE.HemisphereLight(0xeef4ff,0x50545e,.85));{const d=new THREE.DirectionalLight(0xffffff,1.1);d.position.set(.6,1,.8);vmRoot.add(d);d.target.position.set(0,0,-1);vmRoot.add(d.target);}
camera.remove(gun);camera.remove(hands);vmRoot.add(gun);vmRoot.add(hands);
gun.children.slice().forEach(o=>{if(o!==muzzle&&o!==muzzleFlash)gun.remove(o);});
for(const m of[HM.gl,HM.cf,HM.dk]){m.depthTest=true;m.transparent=false;}
gun.scale.setScalar(.82);gun.rotation.order='YXZ';let gunM=null;
// the right glove closed around the grip: curled fingers in front, thumb along the side, the back of the hand, cuff and sleeve
function makeGripHand(k){const h=new THREE.Group(),gc=new THREE.Color(1,1,1).lerp(new THREE.Color(SUITS[myStyle.s][1]),.7),
  glove=std(0xf2f3f5,{roughness:.78,normalMap:fabricN,normalScale:new THREE.Vector2(.3,.3)}),cuff=std(COLS[myStyle.a],{roughness:.45}),sleeve=std(SUITS[myStyle.s][1],{roughness:.8,normalMap:fabricN,normalScale:new THREE.Vector2(.4,.4)});glove.color.copy(gc);
 const mesh=(geo,m)=>{const o=new THREE.Mesh(geo,m);h.add(o);return o;};
 const limb=(a,b,r0,r1,m,cap)=>{const d=new V3().subVectors(b,a),L=d.length(),o=mesh(new THREE.CylinderGeometry(r1,r0,L,14),m);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new V3(0,1,0),d.normalize());
  if(cap){const e=mesh(new THREE.SphereGeometry(r1,12,10),m);e.position.copy(b);}return o;};
 const slim=k==='bubble'||k==='party',R=slim?.03:.037;
 for(let i=0;i<4;i++){const r=.0115-i*.0007,geo=new THREE.TorusGeometry(R,r,8,22,4.0);geo.rotateZ(-.75);geo.rotateX(-PI/2);const f=mesh(geo,glove);f.position.y=.036-i*.026;
  const a=4.0-.75,tip=mesh(new THREE.SphereGeometry(r,10,8),glove);tip.position.set(Math.cos(a)*R,f.position.y,-Math.sin(a)*R);}
 const back=mesh(new THREE.SphereGeometry(1,20,14),glove);back.scale.set(.024,.058,.042);back.position.set(.024,-.004,.03);back.rotation.y=.35;
 limb(new V3(-.012,.05,.04),new V3(-.036,.062,-.012),.014,.0115,glove,true);
 const w=new V3(.016,-.058,.05),dir=new V3(.3,-.5,1).normalize(),c1=w.clone().addScaledVector(dir,.055),s1=w.clone().addScaledVector(dir,.5);
 limb(w,c1,.042,.044,cuff);limb(c1,s1,.047,.06,sleeve);
 if(slim)h.position.set(0,-.085,.0);else{h.position.set(0,-.095,.023);h.rotation.x=-.22;}
 h.traverse(o=>{o.castShadow=false;});return h;}
function equip(i,quiet){i=((i%WEAPONS.length)+WEAPONS.length)%WEAPONS.length;if(gunLocked(i)){if(!quiet){toast('The Firework launcher comes from a gift. Open yours from the main menu or Navigate.',3000);return;}i=0;}curW=i;shotQ.length=0;try{localStorage.setItem('astro.wpn',curW);}catch(_){}
 if(gunM){gun.remove(gunM);disposeObj(gunM);}gunM=makeWeapon(curW,COLS[myStyle.a]);gunM.add(makeGripHand(WEAPONS[curW].k));gunM.traverse(o=>{o.castShadow=false;});gunM.rotation.set(0,.26,-.05,'YXZ');gun.add(gunM);muzzle.position.copy(gunM.userData.muzzle).applyEuler(gunM.rotation);muzzleFlash.position.copy(muzzle.position);
 muzzleFlash.material.color.setHex(WEAPONS[curW].col);muzzleFlash.material.depthTest=true;
 if($('hotbar').children.length)updHotbar(true);lastPres='';if(!quiet){sfx.beep();drawT=1;}}

/* status effects on me */
let frozenT=0,bubbleT=0;const _wv=new V3(),_wv2=new V3();
function applyFx(fx,by){const r=remote.get(by),nm=r?r.d.n:'Someone';
 if(fx==='freeze'){frozenT=2.6;pl.v.multiplyScalar(.1);sfx.hiss();toast(`${nm} froze you solid!`,2000);}
 else if(fx==='bubble'){bubbleT=3.2;sfx.push();toast(`${nm} trapped you in a bubble!`,2000);}}
function updStatus(dt){frozenT-=dt;bubbleT-=dt;
 if(frozenT>0){pl.v.x*=.5;pl.v.z*=.5;if(!G)pl.v.multiplyScalar(.5);}
 if(bubbleT>0){pl.v.set(Math.sin(time*1.3)*.4,G?1.3:Math.sin(time)*.3,Math.cos(time*1.1)*.4);}
 const o=$('fxv');o.classList.toggle('frost',frozenT>0);o.classList.toggle('bubble',bubbleT>0);}

/* special shots */
const fxs=[];
function beam(o,e,col,w){const len=o.distanceTo(e),geo=new THREE.CylinderGeometry(w||.05,w||.05,len,8,1,true);geo.rotateX(PI/2);
 const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));m.position.copy(o).lerp(e,.5);m.lookAt(e);scene.add(m);
 const core=new THREE.Mesh(geo.clone().scale(.35,.35,1),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));core.position.copy(m.position);core.quaternion.copy(m.quaternion);scene.add(core);
 fxs.push({t:.35,T:.35,o:[m,core],up(k){m.material.opacity=.9*k;core.material.opacity=k;m.scale.set(1+(1-k)*2,1+(1-k)*2,1);}});spark(e,col,2.2);}
function ring(o,d,col){const m=new THREE.Mesh(new THREE.TorusGeometry(1,.12,8,40),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));m.position.copy(o);m.lookAt(_wv.copy(o).add(d));scene.add(m);
 fxs.push({t:.5,T:.5,o:[m],up(k){const s=1+(1-k)*9;m.scale.set(s,s,s);m.position.addScaledVector(d,.35);m.material.opacity=.8*k;}});}
function confetti(o,d){const cols=[0xff4f8b,0xffd23a,0x2fd5d0,0xc061ff,0x7cff9a,0xff8a3a],geo=new THREE.PlaneGeometry(.06,.1),list=[];
 for(let k=0;k<70;k++){const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:cols[k%6],side:THREE.DoubleSide}));m.position.copy(o);scene.add(m);
  const v=d.clone().multiplyScalar(6+Math.random()*7).add(new V3(rnd(-3,3),rnd(-1,4),rnd(-3,3)));list.push({m,v,w:new V3(rnd(-9,9),rnd(-9,9),rnd(-9,9))});}
 fxs.push({t:3,T:3,o:list.map(e=>e.m),geo,up(k,dt){for(const e of list){e.v.y-=(G||.4)*dt*.6;e.v.multiplyScalar(Math.exp(-dt*1.6));e.m.position.addScaledVector(e.v,dt);e.m.rotation.x+=e.w.x*dt;e.m.rotation.y+=e.w.y*dt;e.m.material.opacity=k;e.m.material.transparent=k<1;}}});
 for(let k=0;k<3;k++)setTimeout(()=>sfx.ping(.4),k*90);}
function clearWeaponFx(){for(const f of fxs)f.t=0;frozenT=bubbleT=0;}
function updFx(dt){for(let i=fxs.length-1;i>=0;i--){const f=fxs[i];f.t-=dt;f.up(Math.max(0,f.t/f.T),dt);if(f.t<=0){for(const o of f.o){scene.remove(o);if(o.geometry&&o.geometry!==f.geo)o.geometry.dispose();o.material.dispose();}if(f.geo)f.geo.dispose();fxs.splice(i,1);}}
 if(gunM&&gunM.userData.spin)gunM.userData.spin.rotation.y+=dt*3;}

/* where a shot goes, and what each weapon does with it */
function aimRay(){camera.updateMatrixWorld();vmRoot.position.copy(camera.position);vmRoot.quaternion.copy(camera.quaternion);vmRoot.updateMatrixWorld(true);
 const o=muzzle.getWorldPosition(new V3()),f=new V3(0,0,-1).applyQuaternion(camera.quaternion);return{o,d:camera.position.clone().addScaledVector(f,40).sub(o).normalize(),f};}
// a straight line against the world: how far it goes before hitting ground, walls or the ship
function rayLen(o,d,max){const p=new V3(),q=new V3(),b=new V3();for(let t=.3;t<max;t+=.35){p.copy(o).addScaledVector(d,t);q.copy(o).addScaledVector(d,t-.35);if(p.y<groundAt(p.x,p.z))return t;
  if(shipVis&&!shipAnim){b.copy(p);const a=q.clone();if(shipXf){toShipP(b);toShipP(a);}if(shellCross(a,b)>=0)return t-.35;for(const c of shipColsNow())if(boxNormal(c,a,b,_wv2))return t;}for(const c of envCols)if(boxNormal(c,q,p,_wv2))return t;}return max;}
const netV=(v,dir)=>{const ab=onboard&&shipVis,x=v.clone();if(ab){if(shipXf)dir?toShipD(x):toShipP(x);}else if(world==='orbit')dir?toGlobalD(x):toGlobal(x);return[dir?r3(x.x):r2(x.x),dir?r3(x.y):r2(x.y),dir?r3(x.z):r2(x.z)];};
const kdOf=v=>{const k=v.clone();if(world==='orbit')toGlobalD(k);return[r3(k.x),r3(k.y),r3(k.z)];};
function hitNet(id,dmg,dir,fx,km){netEvent({k:'h',t:id,d:dmg,kd:kdOf(dir),fx,km});hitMarkT=.18;sfx.hitOk();}
const PROJ={blaster:{spd:85,life:2.2,maxB:100,dmg:25,size:1},scatter:{spd:70,life:.5,maxB:2,dmg:9,size:.6},cryo:{spd:52,life:1.6,maxB:3,dmg:10,size:1.1,fx:'freeze'},
 burst:{spd:125,life:1.5,maxB:1,dmg:13,size:.75},fwork:{spd:42,life:1.5,maxB:0,dmg:0,size:1.3,end:'boom'},
 bubble:{spd:15,life:3,maxB:4,dmg:0,size:2.2,fx:'bubble',wob:1},blink:{spd:60,life:.9,maxB:0,dmg:0,size:1.4,end:'blink'}};
function shoot(w,o,d,mine,seed){const W=WEAPONS[w],P=PROJ[W.k],col=w===0?COLS[myStyle.a]:W.col;
 if(W.k==='burst'){for(let k=0;k<3;k++)if(!k)spawnBolt(o,d,col,mine,Object.assign({w},P));else shotQ.push({t:k*.075,mine,o:o.clone(),d:d.clone(),col,P:Object.assign({w},P)});return;}
 if(W.k==='scatter'){const r=rng(seed||1),sp=mine?1-.6*aimK:1;for(let k=0;k<7;k++){const dd=d.clone().add(new V3(rnd(-1,1)*.09*(k?sp:0),rnd(-1,1)*.07*(k?sp:0),rnd(-1,1)*.09*(k?sp:0))).normalize();dd.x+=(r()-.5)*.12*(k?sp:0);dd.y+=(r()-.5)*.08*(k?sp:0);dd.normalize();spawnBolt(o,dd,col,mine,Object.assign({w},P));}return;}
 if(P)spawnBolt(o,d,mine&&w===0?COLS[myStyle.a]:col,mine,Object.assign({w},P));}
function fire(){
 if(started&&spaceGuns()){spaceFire();return;}
 if(!started||menuOpen||busy||ko||piloting||drv||!weaponReady(curW)||panelOpen||frozenT>0||bubbleT>0||PHO.on)return;
 if(hbOpen)hbShow(false);const W=WEAPONS[curW],cd=Math.max(.08,W.rate*cdMul*cdUp*PK.cd*gunCd(W.k));fireT=cd;startCD(curW,cd);kick=W.k==='rail'?1.6:1;const{o,d}=aimRay();muzzleFlash.material.opacity=1;
 const ab=onboard&&shipVis,seed=(Math.random()*1e6)|0,ev={k:'s',w:curW,o:netV(o),d:netV(d,1),sl:ab?1:0,sd:seed};
 if(W.k==='rail'){const len=rayLen(o,d,260),e=o.clone().addScaledVector(d,len);beam(o,e,W.col,.06);sfx.laser(1.4);ev.l=r2(len);
  for(const[id,r]of remote){if(!r.vis||r.d.ko)continue;_wv.copy(r.av.g.position).add(_wv2.set(0,.95,0)).sub(o);const t=_wv.dot(d);if(t<0||t>len)continue;if(_wv.addScaledVector(d,-t).length()<.55)hitNet(id,55,d,null,2.5);}
  for(const a of aliens){if(a.dead)continue;_wv.set(a.x,alMid(a),a.z).sub(o);const t=_wv.dot(d);if(t<0||t>len)continue;if(_wv.addScaledVector(d,-t).length()<alRad(a)){_wv2.copy(o).addScaledVector(d,Math.max(0,t-.8*AT[a.ty].s));alienHurt(a,55*gunUp('rail')*critAt(a,_wv2),d);}}}
 else if(W.k==='grav'){ring(o,d,W.col);sfx.push();sfx.rumble(.5);
  for(const[id,r]of remote){if(!r.vis||r.d.ko)continue;_wv.copy(r.av.g.position).add(_wv2.set(0,.9,0)).sub(o);const dist=_wv.length();if(dist<16&&_wv.normalize().dot(d)>.72&&!throughHull(o,_wv2.copy(r.av.g.position).setY(r.av.g.position.y+.9)))hitNet(id,5,_wv.clone().add(_wv2.set(0,G?.35:0,0)).normalize(),null,G?4:6);}
  for(const a of aliens){if(a.dead)continue;_wv.set(a.x,alMid(a),a.z).sub(o);const dist=_wv.length();if(dist<16&&_wv.normalize().dot(d)>.72)alienHurt(a,5*gunUp('grav'),_wv.clone().multiplyScalar(3));}
  for(const it of items){_wv.copy(it.m.position);if(shipXf)fromShipP(_wv);_wv.sub(o);const dist=_wv.length();if(dist<12&&_wv.normalize().dot(d)>.6){const push=d.clone().multiplyScalar(14-dist);if(shipXf)toShipD(push);it.v.add(push);it.w.set(rnd(-8,8),rnd(-8,8),rnd(-8,8));}}
  if(!G)pl.v.addScaledVector(d,-3);}
 else if(W.k==='party'){confetti(o,d);}
 else{shoot(curW,o,d,true,seed);if(W.k==='fwork')sfx.whoosh();else sfx.laser(W.k==='bubble'?.35:1);}
 netEvent(ev);}
// what a crewmate's shot looks like on my screen
function remoteShot(e,o,dv,d){const w=Number.isInteger(e.w)&&e.w>=0&&e.w<WEAPONS.length?e.w:0,W=WEAPONS[w],near=o.distanceTo(pl.p);
 if(W.k==='rail')beam(o,o.clone().addScaledVector(dv,cl(+e.l||60,0,300)),W.col,.06);
 else if(W.k==='grav')ring(o,dv,W.col);
 else if(W.k==='party')confetti(o,dv);
 else{const P=PROJ[W.k];if(W.k==='scatter'||W.k==='burst')shoot(w,o,dv,false,e.sd|0);else spawnBolt(o,dv,w===0?COLS[d.st.a]:W.col,false,Object.assign({w},P,{end:P.end==='boom'?'boom':null}));}
 sfx.laser(cl(8/(4+near),.05,.8));}

/* equipping: number keys, the mouse wheel, or the weapon button */
function openPicker(){hbShow(!hbOpen);}
for(const id of['bWpn','wpnC'])$(id).addEventListener('click',e=>{e.currentTarget.blur();openPicker();});
addEventListener('keydown',e=>{if(!started||e.target&&e.target.tagName==='INPUT')return;if(hbOpen&&e.code==='Escape'){hbShow(false);return;}if(menuOpen||panelOpen||PHO.on)return;
 const m=/^Digit([0-9])$/.exec(e.code);if(m&&(+m[1]||10)<=WEAPONS.length){equip((+m[1]||10)-1);if(hbOpen)hbShow(false);}else if(e.code==='KeyR'&&!e.repeat)openPicker();});
let wheelT=0,drawT=0;// drawT: 1 just after switching, 0 once the new weapon is up
addEventListener('wheel',e=>{if(!started||menuOpen||panelOpen||piloting)return;const now=performance.now();if(now-wheelT<120)return;wheelT=now;cycleW(e.deltaY>0?1:-1);},{passive:true});
/* ---------- vehicles you can drive on any world with solid ground ---------- */
// The buggy is built here in the style of the Apollo lunar rover; the other two are NASA's models.
const VEH_T=[
 {k:'buggy',name:'Moon buggy',max:13,acc:6.5,turn:1.7,len:3.1,wid:2.2,clear:.02,seat:[-.45,1.05,.35],cam:[0,2.4,6.2],r:.42},
];
// the buggy: tube frame, wire-mesh wheels on swing arms, two seats, a dish and a camera on its mast
function makeBuggy(acc){const g=new THREE.Group(),body=new THREE.Group();g.add(body);const A=new THREE.Color(acc);
 const alu=std(0xc9ccd0,{metalness:.8,roughness:.35,envMap:envT}),dark=std(0x2a2d33,{roughness:.6,metalness:.3}),gold=std(0xd9a441,{metalness:.9,roughness:.25,envMap:envT}),seatM=std(0x4a5a7a,{roughness:.9,normalMap:fabricN}),fend=std(0x8f959c,{roughness:.5,metalness:.4}),paint=std(acc,{roughness:.45,metalness:.2});
 const tube=(a,b,r,m)=>{const d=new V3().subVectors(b,a),geo=new THREE.CylinderGeometry(r,r,d.length(),8);const o=new THREE.Mesh(geo,m||alu);o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(new V3(0,1,0),d.normalize());o.castShadow=true;body.add(o);return o;};
 const box=(w,h,d,m,x,y,z)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;body.add(o);return o;};
 const P=(x,y,z)=>new V3(x,y,z);
 for(const s of[-1,1]){tube(P(s*.75,.62,-1.45),P(s*.75,.62,1.45),.035);tube(P(s*.75,.62,-1.45),P(s*.62,.95,-1.6),.03);tube(P(s*.75,.62,1.45),P(s*.62,.95,1.6),.03);}
 for(const z of[-1.45,-.5,.5,1.45])tube(P(-.75,.62,z),P(.75,.62,z),.03);
 box(1.4,.04,2.8,std(0xd8dadc,{roughness:.6,metalness:.3}),0,.6,0);
 // seats
 for(const s of[-1,1]){box(.5,.08,.5,seatM,s*.45,.72,.35);const bk=box(.5,.6,.06,seatM,s*.45,1.0,.62);bk.rotation.x=-.18;tube(P(s*.2,.72,.62),P(s*.2,1.3,.67),.015,dark);tube(P(s*.7,.72,.62),P(s*.7,1.3,.67),.015,dark);}
 // console, hand controller, battery boxes, high-gain dish and camera
 box(.42,.42,.16,dark,0,1.02,-.35).rotation.x=-.35;box(.3,.24,.03,std(0x111111,{emissive:0x2266aa,emissiveIntensity:.4}),0,1.06,-.43).rotation.x=-.35;tube(P(0,.66,-.05),P(0,.95,-.05),.02,dark);
 box(.6,.22,.5,gold,0,.74,-1.15);box(.6,.18,.4,paint,0,.73,1.2);
 tube(P(.55,.66,-1.2),P(.55,1.75,-1.2),.02);const dish=new THREE.Mesh(new THREE.SphereGeometry(.45,24,10,0,PI*2,0,PI/2.6),std(0xe8e8e8,{side:THREE.DoubleSide,metalness:.3,roughness:.3,envMap:envT}));dish.position.set(.55,1.9,-1.2);dish.rotation.x=-1.1;body.add(dish);
 for(let k=0;k<10;k++){const a=k/10*PI*2;tube(P(.55,1.9,-1.2),P(.55+Math.cos(a)*.36,1.9+Math.sin(a)*.15,-1.2-.25),.006,dark);}
 tube(P(-.6,.66,-1.3),P(-.6,1.55,-1.3),.02);box(.18,.12,.22,dark,-.6,1.6,-1.3);box(.06,.06,.08,std(0x111111,{metalness:.9}),-.6,1.6,-1.42);
 const flag=new THREE.Mesh(new THREE.PlaneGeometry(.36,.22),std(acc,{side:THREE.DoubleSide,roughness:.8}));flag.position.set(-.62,2.05,1.48);body.add(flag);tube(P(-.8,.62,1.48),P(-.8,2.18,1.48),.008,alu);
 // wheels: wire mesh tyre with chevron treads, on swing arms
 const tyreT=ctex(256,64,(x,w,h)=>{x.fillStyle='#8a8f96';x.fillRect(0,0,w,h);x.strokeStyle='#5a5f66';x.lineWidth=2;for(let i=0;i<w;i+=8){x.beginPath();x.moveTo(i,0);x.lineTo(i+8,h);x.stroke();x.beginPath();x.moveTo(i+8,0);x.lineTo(i,h);x.stroke();}x.fillStyle='#3a3d42';for(let i=0;i<w;i+=32){x.beginPath();x.moveTo(i,4);x.lineTo(i+16,h/2);x.lineTo(i,h-4);x.lineTo(i+8,h-4);x.lineTo(i+24,h/2);x.lineTo(i+8,4);x.fill();}},[6,1]);
 const tyre=std(0xffffff,{map:tyreT,roughness:.8,metalness:.5}),wheels=[];
 for(const sx of[-1,1])for(const sz of[-1,1]){const wg=new THREE.Group();wg.position.set(sx*1.0,.42,sz*1.25);g.add(wg);
  const t=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.24,28,1,true),tyre);t.rotation.z=PI/2;t.castShadow=true;wg.add(t);
  for(const e of[-1,1]){const rim=new THREE.Mesh(new THREE.TorusGeometry(.41,.025,6,28),alu);rim.rotation.y=PI/2;rim.position.x=e*.12;wg.add(rim);}
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.3,14),dark);hub.rotation.z=PI/2;wg.add(hub);for(let k=0;k<6;k++){const sp=new THREE.Mesh(new THREE.BoxGeometry(.02,.78,.03),alu);sp.rotation.x=k*PI/6;wg.add(sp);}
  wheels.push(wg);const fd=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.32,20,1,true,-PI*.5,PI*.75),fend);fd.rotation.z=PI/2;fd.position.set(sx*1.0,.45,sz*1.25);body.add(fd);
  tube(P(sx*.75,.6,sz*1.1),P(sx*.9,.45,sz*1.25),.03);}
 g.userData.wheels=wheels;g.userData.body=body;return g;}

const vehicles=[];let drv=null,nearVeh=null,vcam=0,vehChk=0;const _vv=new V3(),_vq=new THREE.Quaternion(),_ve=new THREE.Euler(0,0,0,'YXZ');
function vehModel(ti,cb){const T=VEH_T[ti];if(T.k==='buggy'){cb(makeBuggy(COLS[(typeof myStyle!=='undefined'?myStyle.a:0)]));return;}
 loadModel(T.f).then(src=>{const g=new THREE.Group(),m=fitModel(src,{ry:T.ry,size:T.size});g.add(m);g.userData.body=m;g.userData.wheels=[];cb(g);}).catch(()=>{});}
// parked near the landing site on every world with ground (not the gas-giant platforms)
function spawnVehicles(k){vehicles.length=0;drv=null;if(world==='orbit'||cfg.station||cfg.space)return;const myEnv=env;
 const spots=[[-11,18,.5]];
 spots.forEach(([x,z,yaw],i)=>{const ti=i;vehModel(ti,g=>{if(env!==myEnv)return;const T=VEH_T[ti],V={ti,T,g,body:g.userData.body,wheels:g.userData.wheels,x,z,yaw,y:cfg.at(x,z),pitch:0,roll:0,vy:0,spd:0,air:false,i,lit:null};
  env.add(g);vehicles.push(V);settleVeh(V,0,true);
  if(!TOUCH){const L=new THREE.SpotLight(0xfff4e0,0,60,.5,.4,1.2);L.position.set(0,1.4,-T.len/2);L.target.position.set(0,.2,-T.len/2-10);g.add(L);g.add(L.target);V.lit=L;}});});}
// ground under each wheel gives the height, pitch and roll
function settleVeh(V,dt,snap){const T=V.T,s=Math.sin(V.yaw),c=Math.cos(V.yaw),h=(f,r)=>groundAt(V.x-s*f+c*r,V.z-c*f-s*r);
 const hf=h(T.len/2,0),hb=h(-T.len/2,0),hl=h(0,-T.wid/2),hr=h(0,T.wid/2),gy=Math.max((hf+hb+hl+hr)/4,Math.max(hf,hb,hl,hr)-.35)+T.clear;
 const tp=Math.atan2(hf-hb,T.len),tr=Math.atan2(hr-hl,T.wid);
 if(snap){V.y=gy;V.pitch=tp;V.roll=tr;V.vy=0;V.air=false;}
 else{const fall=V.vy-(G||1)*dt;if(V.air||gy<V.y+fall*dt-.02){V.vy=fall;V.y+=V.vy*dt;if(V.y<=gy){if(V.vy<-5){shake=Math.min(.08,-V.vy*.008);sfx.thud();}V.y=gy;V.vy=0;V.air=false;}else V.air=true;}
  else{V.vy=(gy-V.y)/Math.max(dt,1e-3);V.y=gy;V.air=false;}
  const k=Math.min(1,dt*(V.air?1.5:8));V.pitch+=(tp-V.pitch)*k;V.roll+=(tr-V.roll)*k;}
 V.g.position.set(V.x,V.y,V.z);V.g.rotation.set(0,V.yaw,0);if(V.body){V.body.rotation.set(V.pitch,0,-V.roll,'YXZ');}
 for(const w of V.wheels){w.rotation.x-=V.spd*dt/(T.r||.4);w.position.y=(T.r||.42)+Math.sin(V.pitch)*(w.position.z>0?-1:1)*.0;}}
function blockedAt(V,x,z){const r=V.T.len*.42,y=V.y;if(Math.hypot(x,z)>(cfg.limit||500)-2)return true;if(cfg.sea!=null&&groundAt(x,z)<cfg.sea-.5)return true;
 for(const b of cols){if(!b.on||b.y1<y+.4||b.y0>y+2.5)continue;const cx=cl(x,b.x0,b.x1),cz=cl(z,b.z0,b.z1);if((x-cx)*(x-cx)+(z-cz)*(z-cz)<r*r)return true;}return false;}
function driveVeh(V,dt){const T=V.T,live=started&&!menuOpen&&!busy&&!ko&&!panelOpen;let thr=0,st=0,boost=false,brake=false;
 if(live){thr=(K.KeyW||K.ArrowUp?1:0)-(K.KeyS||K.ArrowDown?1:0)+joy.y;st=(K.KeyA||K.ArrowLeft?1:0)-(K.KeyD||K.ArrowRight?1:0)-joy.x;boost=!!(K.ShiftLeft||K.ShiftRight||btn.jump);brake=!!(K.Space||btn.down);thr=cl(thr,-1,1);st=cl(st,-1,1);}
 const grip=V.air?0:Math.min(1,.35+(G||1)/9),max=T.max*(boost?1.45:1);
 if(thr)V.spd+=thr*T.acc*(boost?1.4:1)*grip*dt;else V.spd*=Math.exp(-dt*.9*grip);
 if(brake)V.spd*=Math.exp(-dt*4*grip);V.spd=cl(V.spd,-T.max*.45,max);
 // steering depends on speed, so a parked rover doesn't spin on the spot
 V.yaw+=st*T.turn*dt*cl(V.spd/4,-1,1)*(V.air?.2:1);
 const nx=V.x-Math.sin(V.yaw)*V.spd*dt,nz=V.z-Math.cos(V.yaw)*V.spd*dt;
 if(blockedAt(V,nx,nz)){if(Math.abs(V.spd)>3){sfx.thud();shake=.05;}V.spd*=-.25;}else{V.x=nx;V.z=nz;}
 settleVeh(V,dt);
 if(cfg.liq==='lava'&&cfg.sea!=null&&V.y<cfg.sea+.3&&(burnT-=dt)<0){burnT=.4;hurt(15,'lava');}
 // the driver rides in the seat
 _vv.set(...T.seat).applyEuler(_ve.set(V.pitch,V.yaw,-V.roll,'YXZ'));pl.p.set(V.x+_vv.x,V.y+_vv.y-.8,V.z+_vv.z);pl.v.set(0,0,0);pl.ground=true;
 if(ac&&humG)humG.gain.setTargetAtTime(.03+Math.abs(V.spd)/T.max*.09,ac.currentTime,.2);}
function enterVeh(V){if(drv||ko)return;for(const r of remote.values())if(r.d.vh&&r.d.vh[0]===V.i&&r.d.w===world&&r.d.g===gal){toast(`${r.d.n} is driving it`);return;}
 drv=V;pl.yaw=0;pl.pitch=-.12;vcam=0;releaseInputs();sfx.beep();sfx.rumble(1);padKey='';
 toast(TOUCH?`Driving the ${V.T.name}. Left stick drives, Up boosts, Down brakes, Use gets out.`:`Driving the ${V.T.name}. W/S drive · A/D steer · Shift boost · Space brake · V camera · E get out`,6000);}
function exitVeh(force){if(!drv)return;if(drv.fly){exitScout(force);return;}const V=drv,s=Math.sin(V.yaw),c=Math.cos(V.yaw),side=V.T.wid/2+1.2;let x=V.x-c*side,z=V.z+s*side;if(blockedAt(V,x,z)){x=V.x+c*side;z=V.z-s*side;}
 pl.p.set(x,groundAt(x,z)+.05,z);pl.v.set(0,0,0);pl.yaw=V.yaw;pl.pitch=0;drv=null;padKey='';sfx.beep();}
// the camera follows behind the vehicle; drag to look around it, V for the driver's seat
function vehCamera(){if(drv.fly){scoutCamera();return;}const V=drv,T=V.T;if(vcam===1){_vv.set(T.seat[0],T.seat[1]+.55,T.seat[2]);_vv.applyEuler(_ve.set(V.pitch,V.yaw,-V.roll,'YXZ'));camera.position.set(V.x+_vv.x,V.y+_vv.y,V.z+_vv.z);camera.rotation.set(pl.pitch+V.pitch,pl.yaw+V.yaw,-V.roll*.6,'YXZ');}
 else{const yaw=V.yaw+pl.yaw,pit=cl(pl.pitch,-.9,.5),d=T.cam[2];camera.position.set(V.x+Math.sin(yaw)*Math.cos(pit)*d,V.y+T.cam[1]-Math.sin(pit)*d*.6,V.z+Math.cos(yaw)*Math.cos(pit)*d);const gy=groundAt(camera.position.x,camera.position.z)+.6;if(camera.position.y<gy)camera.position.y=gy;
  camera.lookAt(V.x,V.y+1.2,V.z);}
 camera.updateMatrixWorld();}
function updVehicles(dt){
 if(drv&&!drv.fly){if(!vehicles.includes(drv)||world==='orbit'){drv=null;}else driveVeh(drv,dt);}
 // remote drivers move my copy of the vehicle they took
 for(const V of vehicles){let rd=null;for(const r of remote.values())if(r.d.vh&&r.d.vh[0]===V.i&&r.d.w===world&&r.d.g===gal)rd=r;
  if(rd&&V!==drv){const h=rd.d.vh,k=Math.min(1,dt*8);V.x+=(h[1]-V.x)*k;V.y+=(h[2]-V.y)*k;V.z+=(h[3]-V.z)*k;let dy=h[4]-V.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));V.yaw+=dy*k;V.pitch=h[5];V.roll=h[6];V.spd=h[7]||0;
   V.g.position.set(V.x,V.y,V.z);V.g.rotation.set(0,V.yaw,0);if(V.body)V.body.rotation.set(V.pitch,0,-V.roll,'YXZ');for(const w of V.wheels)w.rotation.x-=V.spd*dt/(V.T.r||.4);}
  if(V.lit)V.lit.intensity=(V===drv||rd)&&dayF<.45?3:0;}
 nearVeh=null;if(!drv&&started&&!busy&&!ko&&G>0&&!inside()){let bd=1e9;for(const V of vehicles){const d=Math.hypot(V.x-pl.p.x,V.z-pl.p.z)-V.T.len*.5;if(d<2.6&&d<bd&&Math.abs(V.y-pl.p.y)<3){bd=d;nearVeh=V;}}}}
const vehPres=()=>drv&&!drv.fly?[drv.i,r2(drv.x),r2(drv.y),r2(drv.z),r3(drv.yaw),r3(drv.pitch),r3(drv.roll),r2(drv.spd)]:null;
// V, the View button or a controller: cockpit or outside, for everything you fly or drive
let shipCam=0;try{shipCam=localStorage.getItem('astro.vcam')==='1'?1:0;}catch(_){}
function viewToggle(){if(piloting){shipCam=1-shipCam;try{localStorage.setItem('astro.vcam',shipCam);}catch(_){}sfx.click();return;}if(!drv)return;if(drv.fly){scCam=1-scCam;return;}vcam=1-vcam;pl.yaw=0;pl.pitch=vcam?0:-.12;}
addEventListener('keydown',e=>{if((drv||piloting)&&started&&e.code==='KeyV'&&!e.repeat&&!menuOpen)viewToggle();});
/* ---------- your scout: a small one-seat ship that is yours alone ---------- */
// It is always with you: docked in the big ship in space, or parked beside the landing site on every world.
// Fly it over the ground, hop to any world in this galaxy, fly it in space, and dock it with the big ship again.
const SCT={name:'scout',len:5.4,wid:6};
const SC={mode:'dock',w:'orbit',g:0},SCV={fly:true,T:SCT,i:-1,x:0,y:0,z:0,yaw:0,pitch:0,roll:0,spd:0,thr:0,v:new V3(),landed:true,moved:false,hold:0},
 SO={p:new V3(),q:new QT(),v:new V3(),w:new V3(),thr:0};
let scoutG=null,nearScout=false,scSX=0,scSY=0,scCam=0,scNear=null,scNearD=1e9,scDock=false,scTrav=false,scEdgeT=0;
const remScouts=new Map(),_ck=new V3(),_ck2=new V3(),_ckq=new QT(),_cke=new THREE.Euler(0,0,0,'YXZ');

// an original design: a white teardrop hull, a bubble canopy, swept wings and fin in your colour, twin glowing engines and skids
function makeScout(acc,own){const g=new THREE.Group(),b=new THREE.Group();g.add(b);
 const hull=std(0xeef1f5,{metalness:.35,roughness:.3,envMap:envT}),paint=std(acc,{metalness:.3,roughness:.35,envMap:envT}),dark=std(0x23272e,{metalness:.6,roughness:.4,envMap:envT}),
  glass=std(0x7fd6ff,{metalness:.2,roughness:.05,transparent:true,opacity:.5,envMap:envT,envMapIntensity:1.6}),glow=new THREE.MeshBasicMaterial({color:acc,toneMapped:false});
 const add=(geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x||0,y||0,z||0);o.castShadow=true;b.add(o);return o;};
 const tube=(a,c,r,m)=>{const d=new V3().subVectors(c,a),o=add(new THREE.CylinderGeometry(r,r,d.length(),8),m);o.position.copy(a).lerp(c,.5);o.quaternion.setFromUnitVectors(new V3(0,1,0),d.normalize());return o;};
 // fuselage, turned along the length, nose forward (-z)
 const lg=new THREE.LatheGeometry([[0,0],[.2,.22],[.42,.65],[.6,1.3],[.72,2.2],[.74,3.1],[.67,4.1],[.56,4.8],[0,4.86]].map(([r,l])=>new THREE.Vector2(r,l)),30);
 lg.rotateX(PI/2);lg.translate(0,0,-2.55);lg.scale(1,.78,1);add(lg,hull);
 for(const s of[-1,1]){const st=add(new THREE.BoxGeometry(.05,.09,3.4),paint,s*.7,.06,.25);st.rotation.y=s*.012;}
 const nose=add(new THREE.SphereGeometry(.2,14,10),paint,0,0,-2.42);nose.scale.set(1,.78,1.2);
 // canopy and the pilot inside it
 const cn=add(new THREE.SphereGeometry(.56,26,14,0,PI*2,0,PI/2),glass,0,.26,-.85);cn.scale.set(1,.95,2.1);cn.renderOrder=2;
 add(new THREE.TorusGeometry(.56,.035,6,30,PI),dark,0,.26,-.85).rotation.set(0,PI/2,0);
 const pilot=new THREE.Group();pilot.position.set(0,.36,-.75);b.add(pilot);
 {const h=new THREE.Mesh(new THREE.SphereGeometry(.24,16,12),std(0xf2f2f2,{roughness:.4}));pilot.add(h);const v=new THREE.Mesh(new THREE.SphereGeometry(.2,16,10,PI*.6,PI*.8,PI*.25,PI*.4),std(0x111820,{metalness:.9,roughness:.08,envMap:envT}));v.position.z=-.06;v.rotation.y=PI;pilot.add(v);}
 // swept wings with a white tip band, and navigation lights
 const wing=(s)=>{const sh=new THREE.Shape();sh.moveTo(s*.45,-.35);sh.lineTo(s*3.05,.95);sh.lineTo(s*3.05,1.6);sh.lineTo(s*.45,1.75);sh.lineTo(s*.45,-.35);
  const geo=new THREE.ExtrudeGeometry(sh,{depth:.1,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:2});geo.rotateX(PI/2);const o=add(geo,paint,0,-.08,0);o.rotation.z=s*-.09;
  const tip=add(new THREE.BoxGeometry(.5,.16,.72),hull,s*2.85,-.24,1.28);tip.rotation.z=s*-.09;
  const nl=add(new THREE.SphereGeometry(.07,10,8),new THREE.MeshBasicMaterial({color:s>0?0x30ff70:0xff3030}),s*3.12,-.26,1.2);return nl;};
 const navL=[wing(-1),wing(1)];
 // tail fin
 {const sh=new THREE.Shape();sh.moveTo(.7,0);sh.lineTo(2.25,0);sh.lineTo(2.4,1.15);sh.lineTo(1.9,1.2);sh.lineTo(.7,0);const geo=new THREE.ExtrudeGeometry(sh,{depth:.08,bevelEnabled:true,bevelThickness:.02,bevelSize:.02,bevelSegments:2});geo.rotateY(-PI/2);geo.translate(.04,0,0);add(geo,paint,0,.36,0);}
 // twin engines with glowing nozzles
 const flames=[];
 for(const s of[-1,1]){const x=s*.66;const e=add(new THREE.CylinderGeometry(.3,.34,1.6,20),dark,x,-.08,1.55);e.rotation.x=PI/2;
  add(new THREE.TorusGeometry(.31,.05,8,24),hull,x,-.08,.76);const nz=add(new THREE.CircleGeometry(.27,24),glow,x,-.08,2.36);nz.castShadow=false;
  const f=glowSprite(acc,0,2.2);f.position.set(x,-.08,2.9);b.add(f);flames.push(f);}
 // landing skids
 for(const s of[-1,1]){tube(new V3(s*.62,-.95,-1.5),new V3(s*.62,-.95,1.6),.045,dark);tube(new V3(s*.62,-.95,-.9),new V3(s*.34,-.45,-.7),.035,dark);tube(new V3(s*.62,-.95,1.1),new V3(s*.34,-.45,1.0),.035,dark);
  const cap=add(new THREE.SphereGeometry(.05,8,6),dark,s*.62,-.95,-1.5);cap.castShadow=false;}
 // a headlight only on my own scout, and not on tablets and phones: every light costs on every surface
 let lit=null;if(own&&!TOUCH){lit=new THREE.SpotLight(0xfff4e0,0,70,.45,.4,1.2);lit.position.set(0,-.1,-2.6);lit.target.position.set(0,-2,-14);b.add(lit);b.add(lit.target);}
 g.userData={body:b,paint,glow,flames,pilot,navL,lit};return g;}
function tintScout(g,acc){const u=g.userData;u.paint.color.setHex(acc);u.glow.color.setHex(acc);for(const f of u.flames)f.material.color.setHex(acc);}

const inScout=()=>drv===SCV;
const scFloor=(x,z)=>{let f=groundAt(x,z);if(cfg.sea!=null)f=Math.max(f,cfg.sea);return Math.max(f,-60)+1.0;};
function scHit(x,y,z){const r=2.6;for(const b of cols){if(!b.on||b.y1<y-1||b.y0>y+1.3)continue;const cx=cl(x,b.x0,b.x1),cz=cl(z,b.z0,b.z1);if((x-cx)*(x-cx)+(z-cz)*(z-cz)<r*r)return true;}return false;}

// where it waits when I arrive somewhere: beside the landing site, or docked in the ship, or floating next to me in space
function spawnScout(k){if(!scoutG){scoutG=makeScout(COLS[myStyle.a],true);scene.add(scoutG);}
 if(scTrav)return;if(drv===SCV)drv=null;SC.g=gal;SC.w=k;SCV.moved=false;
 if(k==='orbit'){if(onboard){SC.mode='dock';return;}SC.mode='park';
  _ck.set(-Math.sin(pl.yaw)*14,0,-Math.cos(pl.yaw)*14).add(pl.p);toGlobal(_ck);SO.p.copy(_ck);SO.q.copy(REF.q);SO.v.set(0,0,0);SO.w.set(0,0,0);return;}
 SC.mode='park';const V=SCV,spots=[[16,4],[-16,4],[18,-14],[-18,-14],[0,-26],[24,12],[-24,12]];
 let pick=spots[0];for(const[x,z]of spots){const f=scFloor(x,z);if(f<-50||Math.hypot(x,z)>(cfg.limit||500)-6)continue;if(cfg.sea!=null&&groundAt(x,z)<cfg.sea)continue;if(scHit(x,f,z))continue;if(vehicles.some(o=>Math.hypot(o.x-x,o.z-z)<6))continue;pick=[x,z];break;}
 V.x=pick[0];V.z=pick[1];V.yaw=Math.atan2(V.x,V.z)+PI;V.y=scFloor(V.x,V.z);V.v.set(0,0,0);V.pitch=V.roll=0;V.landed=true;V.spd=0;V.thr=0;}

function enterScout(){if(drv||ko||busy)return;
 if(world==='orbit'){att=false;REF.p.copy(SO.p);REF.q.copy(SO.q);onboard=false;scSX=scSY=0;SO.v.set(0,0,0);SO.w.set(0,0,0);}
 else{pl.yaw=SCV.yaw;SCV.v.set(0,0,0);SCV.hold=0;}
 drv=SCV;SC.mode='fly';SC.w=world;SC.g=gal;pl.pitch=-.12;scCam=0;releaseInputs();sfx.beep();sfx.rumble(1.5);padKey='';lastPres='';
 toast(world==='orbit'?(TOUCH?'Your scout. Drag to steer, stick for thrust and roll, hold Boost for super speed. Use near a planet lands.':'Your scout. Mouse steers · W/S thrust · A/D roll · hold Shift for super speed · E near a planet lands, near the ship docks · V view')
  :(TOUCH?'Your scout. Stick flies and turns, drag to look, Up and Down climb. Navigate flies you to another world.':'Your scout. W fly · mouse or A/D steer · look up to climb · Space up · Shift down · M other worlds · V view'),7000);}
function exitScout(force){if(drv!==SCV)return;
 if(world==='orbit'){drv=null;SC.mode='park';SO.v.set(0,0,0);SO.w.set(0,0,0);pl.p.set(2.6,-.6,-.4);pl.v.set(0,0,0);pl.yaw=0;pl.pitch=0;}
 else{const V=SCV,fl=scFloor(V.x,V.z);
  if(!force&&V.y>fl+2.5){toast(TOUCH?'Land first: hold Down to come down, then tap Use. Or open Navigate to fly to another world.':'Land first: hold Shift to come down, then press E. Or press M to fly to another world.');return;}
  V.y=fl;V.v.set(0,0,0);V.pitch=V.roll=0;V.landed=true;V.spd=0;V.thr=0;drv=null;SC.mode='park';
  const s=Math.sin(V.yaw),c=Math.cos(V.yaw);let x=V.x-c*3.8,z=V.z+s*3.8;pl.p.set(x,groundAt(x,z)+.05,z);pl.v.set(0,0,0);pl.yaw=V.yaw;pl.pitch=0;}
 padKey='';sfx.beep();lastPres='';}
// back into the big ship through its airlock
function dockScout(){if(drv!==SCV||!scDock)return;drv=null;SC.mode='dock';att=true;REF.p.copy(SHIP.p);REF.q.copy(SHIP.q);updShipXf();refreshNear(true);pl.p.set(0,1.45,5.4);pl.v.set(0,0,0);pl.yaw=0;pl.pitch=0;onboard=true;
 sfx.hatch();sfx.chime();padKey='';lastPres='';toast('Scout docked. You’re back aboard the ship.');}
function launchScout(){if(busy||drv||!aboardNow()||world!=='orbit')return;closeMenu();closePanels();
 const back=_ck.set(0,0,1).applyQuaternion(SHIP.q),up=_ck2.set(0,1,0).applyQuaternion(SHIP.q);
 SO.p.copy(SHIP.p).addScaledVector(back,55).addScaledVector(up,5);SO.q.copy(SHIP.q);SO.v.set(0,0,0);SO.w.set(0,0,0);SC.w='orbit';SC.g=gal;SC.mode='park';sfx.hiss();enterScout();}
function scoutUse(){if(world==='orbit'){if(scNear&&scNearD<.9){scoutTravel(scNear);return;}if(scDock){dockScout();return;}}exitScout();}

// flying over the ground: the craft turns to where you look, the stick flies it, Up and Down climb
function flyPlanet(V,dt,live){let f=0,s=0,u=0;
 if(live){f=cl((K.KeyW||K.ArrowUp?1:0)-(K.KeyS||K.ArrowDown?1:0)+joy.y,-1,1);s=cl((K.KeyA||K.ArrowLeft?1:0)-(K.KeyD||K.ArrowRight?1:0)-joy.x,-1,1);u=(K.Space||btn.jump?1:0)-(K.ShiftLeft||K.ShiftRight||K.KeyC||btn.down?1:0);}
 pl.yaw+=s*1.5*dt;let dy=pl.yaw-V.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));V.yaw+=dy*Math.min(1,dt*4);
 V.hold=f>.5?V.hold+dt:0;const max=f>0?38+Math.min(1,V.hold/4)*30:16,pit=V.landed&&u<=0?Math.max(0,pl.pitch):cl(pl.pitch,-.7,.7);
 const fx=-Math.sin(V.yaw),fz=-Math.cos(V.yaw),hs=f*max*Math.cos(pit);
 _ck.set(fx*hs,f*max*Math.sin(pit)*.8+u*14,fz*hs);V.v.lerp(_ck,Math.min(1,dt*(f?1.1:.9)));
 let nx=V.x+V.v.x*dt,nz=V.z+V.v.z*dt;const L=(cfg.limit||500)-6,r=Math.hypot(nx,nz);
 if(r>L){nx*=L/r;nz*=L/r;V.v.x*=.3;V.v.z*=.3;if((scEdgeT-=dt)<=0){scEdgeT=5;toast(cfg.station?'Edge of the platform.':'Edge of the landing zone. Open Navigate to fly to another world.');}}
 const fl=scFloor(nx,nz);let ny=Math.min(V.y+V.v.y*dt,fl+(cfg.station?60:170));
 if(ny<fl){if(V.v.y<-9){sfx.thud();shake=.05;}ny=fl;V.v.y=Math.max(0,V.v.y);}
 if(scHit(nx,ny,nz)){if(V.v.length()>6){sfx.thud();shake=.06;}V.v.multiplyScalar(-.25);}else{V.x=nx;V.y=ny;V.z=nz;}
 V.spd=Math.hypot(V.v.x,V.v.z);V.landed=V.y<=fl+.05&&V.spd<2;if(!V.landed)V.moved=true;
 const tp=V.landed?0:Math.atan2(V.v.y,V.spd+6)*.7-f*.05,tr=V.landed?0:cl(dy*1.3,-.6,.6),k=Math.min(1,dt*4);V.pitch+=(tp-V.pitch)*k;V.roll+=(tr-V.roll)*k;
 V.thr=V.landed?0:Math.max(Math.abs(f)*.8,Math.abs(u)*.5,.15);
 if(cfg.liq==='lava'&&cfg.sea!=null&&V.y<cfg.sea+1.3&&(burnT-=dt)<0){burnT=.5;hurt(10,'lava');}}
// flying in space, like the big ship but nimbler; my frame rides with the scout
function flySpace(dt,live){const s=SO;let thrust=0,roll=0,boost=false;
 if(live){thrust=cl((K.KeyW||K.ArrowUp?1:0)-(K.KeyS||K.ArrowDown?1:0)+joy.y,-1,1);roll=cl((K.KeyD||K.ArrowRight?1:0)-(K.KeyA||K.ArrowLeft?1:0)+joy.x,-1,1);boost=!!(K.ShiftLeft||K.ShiftRight||btn.jump);}
 _ck.set(-scSY,-scSX,-roll*1.6);s.w.lerp(_ck,Math.min(1,dt*6));const k=Math.exp(-dt*7);scSX*=k;scSY*=k;
 const wl=s.w.length();if(wl>1e-5){_ckq.setFromAxisAngle(_ck.copy(s.w).divideScalar(wl),wl*dt);s.q.multiply(_ckq).normalize();}
 const sk=superK(boost,dt),cap0=boost?7000:380,sc=sk>0?superCap(s.p,s.v):cap0,capS=cap0+(sc-cap0)*sk;
 const fwd=_ck2.set(0,0,-1).applyQuaternion(s.q);s.v.addScaledVector(fwd,(boost?Math.max(thrust,1)*(1100+(sk>0?sc*1.4:0)):thrust*120)*dt);
 const along=s.v.dot(fwd);s.v.addScaledVector(_ck.copy(s.v).addScaledVector(fwd,-along),-Math.min(1,dt*1.6));
 if(!thrust&&!boost)s.v.multiplyScalar(Math.exp(-dt*.5));
 const sp=s.v.length(),cap=capS;if(sp>cap)s.v.multiplyScalar(Math.max(cap/sp,Math.exp(-dt*(sp>7500?4:1.2))));
 s.thr=boost?1:Math.max(0,thrust)*.6;s.p.addScaledVector(s.v,dt);scKeepOut();REF.p.copy(s.p);REF.q.copy(s.q);}
function scKeepOut(){scNear=null;scNearD=1e9;
 for(const k in SYS){const P=SYS[k],d=SO.p.distanceTo(P.p),alt=d-P.r;if(d<P.r*1.04+30){_ck.copy(SO.p).sub(P.p).setLength(P.r*1.04+30);SO.p.copy(P.p).add(_ck);SO.v.multiplyScalar(.2);}if(alt/P.r<scNearD){scNearD=alt/P.r;scNear=k;}}
 const bd=SO.p.distanceTo(BH.p);if(bd<BH.r*1.6){_ck.copy(SO.p).sub(BH.p).setLength(BH.r*1.6);SO.p.copy(BH.p).add(_ck);SO.v.multiplyScalar(.2);}}

// hopping to another world on your own: the big ship stays where it is
async function scoutTravel(k){if(busy||drv!==SCV||k===world||!dest(k))return;busy=true;scTrav=true;closeMenu();closePanels();sfx.beep();
 const d=dest(k),toOrbit=k==='orbit',from=world;
 toast(toOrbit?'Scout climbing to space':from==='orbit'?`Scout diving into the sky of ${d.name}`:`Scout heading for ${d.name}`);sfx.rumble(3);shakeTo=.03;await wait(900);
 $('fadeTxt').textContent=toOrbit?'Climbing to space':`Flying to ${d.name}`;$('fade').style.opacity=1;await wait(1300);
 clearBolts();att=false;onboard=false;piloting=false;
 if(toOrbit){const P=PLAN[from]||PLAN.earth,toSun=new V3(...GALS[P.gi].sunDir).normalize().multiplyScalar(1.6e6).sub(P.p).normalize(),up=new V3(0,1,0),side=up.clone().cross(toSun).normalize();
  const dir=toSun.clone().multiplyScalar(.45).addScaledVector(side,-.8).addScaledVector(up,.35).normalize();SO.p.copy(P.p).addScaledVector(dir,P.r*1.7);
  _m4.lookAt(SO.p,P.p.clone().addScaledVector(side,-P.r*2.5),up);SO.q.setFromRotationMatrix(_m4);SO.v.set(0,0,0);SO.w.set(0,0,0);REF.p.copy(SO.p);REF.q.copy(SO.q);pl.p.set(0,-.7,-.75);}
 SC.w=k;SC.g=gal;SC.mode='fly';
 setWorld(k);drv=SCV;padKey='';
 if(!toOrbit){const V=SCV;V.x=0;V.z=80;V.yaw=0;pl.yaw=0;pl.pitch=-.18;V.y=scFloor(0,80)+45;V.v.set(0,0,-14);V.landed=false;V.moved=true;V.pitch=V.roll=0;V.hold=0;}
 await wait(700);shakeTo=0;$('fade').style.opacity=0;await wait(800);
 toast(toOrbit?`In space above ${dest(from).name}. Fly close to a planet and press Use to land, or find the ship and dock.`:`Flying over ${d.name}. Gravity ${d.g} m/s². Land anywhere and get out to explore.`,7000);
 scTrav=false;busy=false;padKey='';lastPres='';}

function updScout(dt){if(!scoutG)return;const live=started&&!menuOpen&&!busy&&!ko&&!panelOpen,me=drv===SCV,u=scoutG.userData;
 if(me){if(world==='orbit'){if(!busy)flySpace(dt,live);else scKeepOut();att=false;pl.p.set(0,-.7,-.75);}else{flyPlanet(SCV,dt,live&&!busy);_ck.set(0,.36-.8,-.75).applyEuler(_cke.set(SCV.pitch,SCV.yaw,-SCV.roll,'YXZ'));pl.p.set(SCV.x+_ck.x,SCV.y+_ck.y,SCV.z+_ck.z);}pl.v.set(0,0,0);pl.ground=true;}
 const here=SC.mode!=='dock'&&SC.w===world&&SC.g===gal;scoutG.visible=here&&!(me&&scCam&&world==='orbit');
 if(here){if(world==='orbit'){if(me){scoutG.position.set(0,0,0);scoutG.quaternion.identity();}else{_ck.copy(SO.p);fromGlobal(_ck);scoutG.position.copy(_ck);scoutG.quaternion.copy(_rqi).multiply(SO.q);}}
  else{scoutG.position.set(SCV.x,SCV.y,SCV.z);scoutG.rotation.set(SCV.pitch,SCV.yaw,-SCV.roll,'YXZ');}}
 const thr=me?(world==='orbit'?SO.thr:SCV.thr):0;for(const f of u.flames){f.material.opacity=thr>.01?(.4+thr*.6)*(.85+Math.random()*.3):0;f.scale.setScalar(1.4+thr*2.2);}
 u.pilot.visible=me&&!scCam;if(u.lit)u.lit.intensity=me&&world!=='orbit'&&dayF<.45?3.2:0;for(const n of u.navL)n.visible=time%1.6<.18||!here;
 // in reach to climb in
 nearScout=false;if(!me&&here&&started&&!busy&&!ko&&!piloting&&!drv&&!inside()){if(world==='orbit')nearScout=scoutG.position.distanceTo(pl.p)<5.5;else nearScout=Math.hypot(SCV.x-pl.p.x,SCV.z-pl.p.z)<4.2&&Math.abs(SCV.y-pl.p.y)<3.5;}
 scDock=me&&world==='orbit'&&SH.at==='orbit'&&SH.g===gal&&SO.p.distanceTo(SHIP.p)<90;
 updRemoteScouts(dt);
 if(me&&ac&&humG)humG.gain.setTargetAtTime(.03+thr*.12,ac.currentTime,.2);}
// the camera: chase view behind the scout, or V for the cockpit
function scoutCamera(){
 if(world==='orbit'){if(scCam){camera.position.set(0,.4,-.82);camera.rotation.set(0,0,0);}else{camera.position.set(0,2.5,10.5);camera.rotation.set(0,0,0);}camera.updateMatrixWorld();return;}
 const V=SCV;
 if(scCam){_ck.set(0,.42,-.82).applyEuler(_cke.set(V.pitch,V.yaw,-V.roll,'YXZ'));camera.position.set(V.x+_ck.x,V.y+_ck.y,V.z+_ck.z);camera.rotation.set(pl.pitch,pl.yaw,-V.roll*.5,'YXZ');}
 else{const yaw=pl.yaw,pit=cl(pl.pitch,-.8,.6),d=12.5;camera.position.set(V.x+Math.sin(yaw)*Math.cos(pit)*d,V.y+3-Math.sin(pit)*d*.7,V.z+Math.cos(yaw)*Math.cos(pit)*d);
  const gy=scFloor(camera.position.x,camera.position.z)-.3;if(camera.position.y<gy)camera.position.y=gy;
  camera.lookAt(V.x-Math.sin(yaw)*8,V.y+1.4+Math.sin(pit)*8,V.z-Math.cos(yaw)*8);}
 camera.updateMatrixWorld();}
function scoutPrompt(){const P=TOUCH?'Tap Use · ':'Press E · ';
 if(world==='orbit'){if(scNear&&scNearD<.9)return P+`land on ${dest(scNear).name}`;if(scDock)return P+'dock with the ship';return '';}
 const V=SCV,alt=V.y-scFloor(V.x,V.z);
 if(V.landed||alt<2.5)return V.spd<2?P+(TOUCH?'get out':'get out · M fly to another world'):'';
 return`Altitude ${Math.round(alt)} m · ${Math.round(V.spd)} m/s`;}
const scUseLabel=()=>world==='orbit'?(scNear&&scNearD<.9?'Land':scDock?'Dock':'Out'):'Out';
// what my crewmates see: only scouts in flight, or parked away from the landing site
function scPres(){if(SC.mode==='dock'||SC.w!==world||SC.g!==gal)return null;const m=drv===SCV?1:2;
 if(world==='orbit')return[m,Math.round(SO.p.x*10)/10,Math.round(SO.p.y*10)/10,Math.round(SO.p.z*10)/10,r3(SO.q.x),r3(SO.q.y),r3(SO.q.z),r3(SO.q.w)];
 if(m===2&&!SCV.moved)return null;return[m,r2(SCV.x),r2(SCV.y),r2(SCV.z),r3(SCV.yaw),r3(SCV.pitch),r3(SCV.roll)];}
function updRemoteScouts(dt){
 for(const[id,r]of remote){const d=r.d,sc=d.sc;let rs=remScouts.get(id);
  const here=!!sc&&d.g===gal&&d.w===world&&(sc.length===8)===(world==='orbit');
  if(!here){if(rs){rs.g.visible=false;rs.fresh=true;}continue;}
  if(!rs){rs={g:makeScout(COLS[d.st.a]),a:d.st.a,fresh:true};scene.add(rs.g);remScouts.set(id,rs);}
  if(rs.a!==d.st.a){rs.a=d.st.a;tintScout(rs.g,COLS[rs.a]);}
  rs.g.visible=true;
  if(world==='orbit'){_ck.set(sc[1],sc[2],sc[3]);fromGlobal(_ck);_ckq.set(sc[4],sc[5],sc[6],sc[7]).normalize().premultiply(_rqi);}
  else{_ck.set(sc[1],sc[2],sc[3]);_ckq.setFromEuler(_cke.set(sc[5],sc[4],-sc[6],'YXZ'));}
  if(world==='orbit'&&_ck.lengthSq()>4000*4000){rs.g.visible=false;continue;}
  const far=rs.fresh||rs.g.position.distanceTo(_ck)>60,k=far?1:Math.min(1,dt*8);rs.fresh=false;rs.g.position.lerp(_ck,k);rs.g.quaternion.slerp(_ckq,k);
  const u=rs.g.userData,fly=sc[0]===1;u.pilot.visible=fly;for(const f of u.flames){f.material.opacity=fly?.55+Math.random()*.3:0;f.scale.setScalar(fly?2.6:1);}for(const n of u.navL)n.visible=time%1.6<.18;}
 for(const[id,rs]of remScouts)if(!remote.has(id)){scene.remove(rs.g);disposeObj(rs.g);remScouts.delete(id);}}
/* ---------- aliens: the Brood ---------- */
// Original six-legged creatures, drawn with a handful of shared instanced meshes, so tablets keep up.
// They roam the ground worlds in solo games if you switch them on, and they are what you fight in Survival and the story.
// In a crew the leader's game moves them; everyone else shows them and works out bites on themselves.
let aliensOn=false;try{aliensOn=localStorage.getItem('astro.aliens')==='1';}catch(_){}
const AT=[
 {n:'Crawler',s:1,hp:60,spd:5.4,bite:8,cd:1.4,rng:1.8,xp:10,cr:4,pts:10,eye:0xb4ff5a},
 {n:'Skitter',s:.56,hp:20,spd:7.2,bite:4,cd:1,rng:1.4,xp:6,cr:2,pts:6,eye:0xffc84a,tint:0xe0702a},
 {n:'Spitter',s:.95,hp:45,spd:4.4,bite:6,cd:1.6,rng:1.6,spit:26,xp:14,cr:6,pts:15,eye:0x6affe0,tint:0x9ac02a},
 {n:'Brute',s:1.85,hp:280,spd:3.8,bite:20,cd:1.8,rng:3,xp:45,cr:20,pts:50,eye:0xff5a3a,tint:0x5a7096},
 {n:'Brood Queen',s:3.5,hp:1700,spd:3.6,bite:22,cd:2,rng:5,spit:60,boss:1,xp:300,cr:200,pts:500,eye:0xff3aa0,tint:0xb02454}];
const ALIEN_MAX=18,AL_UP=.62,AL_LO=.82,aliens=[];
const foeCap=()=>({low:9,med:13,high:16}[Q.lvl]||12);
const AL={};
const shade=(g,v)=>{const n=g.attributes.position.count,a=new Float32Array(n*3),p=g.attributes.normal;for(let i=0;i<n;i++){const k=v*(.62+.38*p.getY(i));a[i*3]=a[i*3+1]=a[i*3+2]=k;}g.setAttribute('color',new THREE.BufferAttribute(a,3));if(g.attributes.uv)g.deleteAttribute('uv');return g;};
{const part=(geo,x,y,z,sx,sy,sz,rx,sh)=>{const m=new THREE.Mesh(shade(geo.clone(),sh==null?1:sh));m.position.set(x,y,z);m.scale.set(sx,sy,sz);if(rx)m.rotation.x=rx;return m;},S=new THREE.SphereGeometry(1,12,8),Es=new THREE.SphereGeometry(1,7,5),Cn=new THREE.ConeGeometry(1,1,5,1,true);
 // body: a segmented abdomen under overlapping plates, thorax, head with a brow, spines, tail and pincers. Dark below, light on the edges
 const Hf=new THREE.SphereGeometry(1,12,4,0,PI*2,0,PI*.42),body=[part(S,0,.82,.32,.5,.38,.78,0,.5),part(S,0,.93,-.32,.4,.34,.46,0,.62),part(S,0,1.0,-.76,.29,.23,.33,0,.7)];
 for(let i=0;i<4;i++){const k=1-Math.abs(i-1.2)*.13;body.push(part(Hf,0,.8,.92-i*.34,.6*k,.52*k,.34,-.28,1.15));}
 body.push(part(Hf,0,.94,-.34,.47,.46,.34,-.2,1.2),part(Hf,0,1.04,-.8,.32,.25,.3,.12,1.25));
 for(let i=0;i<5;i++)body.push(part(Cn,0,1.36-Math.abs(i-1.5)*.07,.86-i*.3,.06,.34-Math.abs(i-1.5)*.05,.08,.5,.35));
 for(const s of[-1,1]){for(let i=0;i<3;i++){const m=part(Cn,s*.56,.95,.75-i*.36,.05,.3,.06,0,.35);m.rotation.set(.5,0,s*-1.15);body.push(m);}
  const h=part(Cn,s*.2,1.24,-.82,.05,.3,.05,-.7,.3);h.rotation.z=s*-.35;body.push(h);
  const a=part(Cn,s*.24,.84,-1.0,.07,.3,.07,-1.5,.4);a.rotation.z=s*-.5;body.push(a);const b=part(Cn,s*.17,.8,-1.24,.05,.26,.05,-1.7,.25);b.rotation.z=s*.55;body.push(b);}
 body.push(part(Cn,0,.86,1.24,.14,.5,.14,1.75,.45));
 AL.body=new THREE.InstancedMesh(mergeGeos(body),std(0xffffff,{vertexColors:true,roughness:.42,metalness:.15,emissive:0x140818,envMap:envT,envMapIntensity:.4}),ALIEN_MAX);
 // three glowing eyes, coloured by kind
 const eyes=[part(Es,0,1.07,-1.07,.07,.07,.06),part(Es,-.13,1.05,-1.03,.06,.06,.05),part(Es,.13,1.05,-1.03,.06,.06,.05),part(Es,-.21,1.1,-.94,.04,.04,.04),part(Es,.21,1.1,-.94,.04,.04,.04)];
 for(const s of[-1,1])for(let i=0;i<3;i++)eyes.push(part(Es,s*(.44-i*.03),.8,.72-i*.34,.1,.05,.09));
 AL.eyes=new THREE.InstancedMesh(mergeGeos(eyes),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),ALIEN_MAX);
 // r128 sizes this from the current count, so make it full size here
 for(const k of['body','eyes'])AL[k].instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(ALIEN_MAX*3).fill(1),3);
 // only the queen: a crown of horns and glowing brood sacs
 {const cr=[],sac=[];for(let i=0;i<7;i++){const a=(i-3)*.36,m=part(Cn,Math.sin(a)*.3,1.2+Math.cos(a)*.16,-.62,.045,.52-Math.abs(i-3)*.06,.045,0,.5);m.rotation.set(.45,0,-a*.9);cr.push(m);}
  for(let i=0;i<9;i++){const a=i*2.4,r=.2+i*.03;sac.push(part(Es,Math.cos(a)*r,.62+(i%3)*.05,.62+Math.sin(a)*r*1.3,.15,.15,.15));}
  AL.crown=new THREE.Group();AL.crown.add(new THREE.Mesh(mergeGeos(cr),std(0x2a1018,{vertexColors:true,roughness:.35,metalness:.3,emissive:0x40081c})),new THREE.Mesh(mergeGeos(sac),new THREE.MeshBasicMaterial({color:0xff5ab0,toneMapped:false,transparent:true,opacity:.85})));AL.crown.visible=false;AL.crown.matrixAutoUpdate=false;scene.add(AL.crown);}
 // leg segments, one instance per segment: a cylinder standing on its base
 const lg=new THREE.CylinderGeometry(.03,.05,1,6);lg.translate(0,.5,0);
 AL.legs=new THREE.InstancedMesh(lg,std(0x231c2a,{roughness:.6,metalness:.2}),ALIEN_MAX*12);
 for(const k of['body','eyes','legs']){const m=AL[k];m.frustumCulled=false;m.count=0;m.visible=false;m.castShadow=k!=='eyes';m.receiveShadow=true;scene.add(m);}
 AL.hp=[];for(let i=0;i<ALIEN_MAX;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({color:0x7dff5a,depthTest:false}));s.scale.set(.9,.08,1);s.visible=false;s.renderOrder=20;scene.add(s);AL.hp.push(s);}}
const AL_TINT=[0x8a5ac0,0x7a4ab8,0x9a58a8,0x6a5ac0];
const HIPS=[];for(const s of[-1,1])for(let i=0;i<3;i++)HIPS.push({s,i,x:s*.34,y:.86,z:-.5+i*.38,ph:((i%2)^(s>0?1:0))*PI});
const groundWorld=()=>world!=='orbit'&&!cfg.space&&!cfg.station&&G>0;
const alienWorld=()=>groundWorld()&&(WV.on||aliensOn&&!netMode);
// my game moves the aliens when I'm alone or leading
const foeSim=()=>!netMode||amLeader();
function alienSpot(ax,az,rmin,rmax){for(let t=0;t<30;t++){const a=Math.random()*6.283,d=rmin+Math.random()*(rmax-rmin),x=ax+Math.cos(a)*d,z=az+Math.sin(a)*d;
  if(Math.hypot(x,z)>(cfg.limit||500)-15||Math.hypot(x,z)<(WV.on?16:30))continue;if(cfg.sea!=null&&groundAt(x,z)<cfg.sea+.5)continue;return[x,z];}return null;}
function clearAliens(){aliens.length=0;for(const g of globs)dropObj(g.s);globs.length=0;}
function spawnAliens(){clearAliens();if(WV.on||!alienWorld())return;const n={low:4,med:6,high:8}[Q.lvl]||6;
 for(let i=0;i<n;i++){const s=alienSpot(0,0,70,260);if(!s)continue;aliens.push(newAlien(s[0],s[1],i%4===3?2:i%4===2?1:0));}}
let alienId=0;
function newAlien(x,z,ty,hpMul){ty=ty||0;const T=AT[ty],hm=Math.round(T.hp*(hpMul||1));
 return{id:++alienId%9000,ty,hm,bubY:0,x,z,y:groundAt(x,z),yaw:Math.random()*6.28,spd:0,hp:hm,tx:x,tz:z,t:0,atk:.6,frz:0,bub:0,ph:Math.random()*6,kx:0,kz:0,dead:false,resp:0,lunge:0,shown:0,rear:0,
 mode:'',mT:0,sp:3+Math.random()*2,side:0,sdT:0,rk:0,nx:x,nz:z,nyaw:0,born:.5,
 tint:new THREE.Color(T.tint||AL_TINT[(Math.random()*AL_TINT.length)|0]).offsetHSL(0,0,(Math.random()-.5)*.06),eye:new THREE.Color(T.eye)};}
function setAliens(on){aliensOn=on;try{localStorage.setItem('astro.aliens',on?'1':'0');}catch(_){}$('alienB').textContent=`Aliens: ${on?'On':'Off'}`;$('alienB').setAttribute('aria-pressed',on);
 const m=$('alienM');if(m){m.textContent=on?'On':'Off';}if(started&&!WV.on)spawnAliens();}
// a shot lands on an alien; big ones are easier to hit
const alMid=a=>a.y+.95*AT[a.ty].s+a.bubY,alRad=a=>.85*AT[a.ty].s;
function alienAt(p){for(const a of aliens){if(a.dead)continue;const s=AT[a.ty].s;if(Math.abs(p.y-alMid(a))>.75*s+.1)continue;if(Math.hypot(p.x-a.x,p.z-a.z)<.85*s+.05)return a;}return null;}
// damage I deal: goes through upgrades and perks, then to whoever moves the aliens
const foeQ=new Map();
function alienHurt(a,dmg,dir,fx,splash){if(a.dead)return;const T=AT[a.ty],d=dmg>0?Math.max(1,Math.round(dmg*(splash?1:dmgUp*PK.dmg))):0,kb=(fx?2:5)/Math.max(.6,T.s*T.s),kx=dir?dir.x*kb:0,kz=dir?dir.z*kb:0;
 if(d>0){a.shown=2.5;hitMarkT=.18;sfx.hitOk();
  if(!splash){if(PK.ice&&!fx&&Math.random()<PK.ice)fx='freeze';
   if(PK.boom){spark(new V3(a.x,alMid(a),a.z),0xffa040,3);for(const o of aliens)if(o!==a&&!o.dead&&Math.hypot(o.x-a.x,o.z-a.z)<4.5)alienHurt(o,d*PK.boom,null,null,true);}}}
 if(foeSim())alienTake(a,d,kx,kz,fx);
 else{const q=foeQ.get(a.id)||{d:0,kx:0,kz:0,fx:null};q.d+=d;q.kx+=kx;q.kz+=kz;q.fx=fx||q.fx;foeQ.set(a.id,q);a.hp=Math.max(1,a.hp-d);}}
// hits I made on the leader's aliens, sent together once per update
function foeFlush(){if(!foeQ.size)return;const h=[];for(const[id,q]of foeQ){h.push([id,q.d,r2(q.kx),r2(q.kz),q.fx==='freeze'?1:q.fx==='bubble'?2:0]);if(h.length>=12)break;}foeQ.clear();netEvent({k:'ah',h});}
function alienTake(a,d,kx,kz,fx){if(a.dead)return;const T=AT[a.ty];
 if(fx==='freeze')a.frz=T.boss?.6:T.s>1.5?1.5:3.2;else if(fx==='bubble'&&T.s<1.5)a.bub=3.2;
 a.kx+=kx;a.kz+=kz;if(d>0){a.hp-=d;a.shown=2.5;a.agro=6;if(a.hp<=0)alienDie(a);}}
function dieFx(x,y,z,ty){const s=AT[ty].s;spark(new V3(x,y+s,z),0x9dff5a,4*s);spark(new V3(x,y+.6*s,z),0x6a2a8a,2.5*s);tone(520/Math.sqrt(s),90,.35,.07,'sawtooth');
 if(s>1.5){sfx.boom(.6);shake=Math.max(shake,.05);ring(new V3(x,y+.4,z),new V3(0,.04,0),0x9dff5a);}}
function alienDie(a){a.dead=true;dieFx(a.x,a.y,a.z,a.ty);foeKilled(a.ty,1);
 if(WV.on)return;a.resp=25+Math.random()*20;
 if(!aliens.some(o=>!o.dead))toast('You cleared the area. More aliens will turn up soon.',3000);}

/* acid globs, and the queen's ground slam: every player's game works out its own damage */
const globs=[];
function foeFx(e){foeShow(e);if(netMode)netEvent(Object.assign({k:'as'},e));}
function foeShow(e){const o=new V3(e.o[0],e.o[1],e.o[2]);if(o.distanceTo(pl.p)>220)return;
 if(e.y===1){ring(o,new V3(0,.04,0),0xff3aa0);ring(o,new V3(0,.02,0),0xffd0e8);sfx.boom(cl(1.2-o.distanceTo(pl.p)/60,.1,1));shake=Math.max(shake,cl(.12-o.distanceTo(pl.p)*.004,0,.12));
  const d=Math.hypot(pl.p.x-o.x,pl.p.z-o.z);if(d<11&&pl.p.y-groundAt(pl.p.x,pl.p.z)<.9&&canBite())hurt(24,'alien',[(pl.p.x-o.x)/(d||1),.8,(pl.p.z-o.z)/(d||1)],null,2.2);return;}
 if(globs.length>30)return;const s=glowSprite(0xa8ff3a,1,e.b?1.5:1);s.material.fog=false;s.position.copy(o);scene.add(s);globs.push({s,v:new V3(e.d[0],e.d[1],e.d[2]),t:4,dmg:e.b?12:9});
 tone(300,120,.18,.05*cl(20/(5+o.distanceTo(pl.p)),.1,1),'sawtooth');}
const canBite=()=>started&&!ko&&!busy&&!inside()&&!(drv&&drv.fly);
const _gp=new V3();
function updGlobs(dt){for(let i=globs.length-1;i>=0;i--){const g=globs[i];_gp.copy(g.s.position);g.v.y-=3*dt;g.s.position.addScaledVector(g.v,dt);const p=g.s.position;let end=(g.t-=dt)<0||p.y<groundAt(p.x,p.z);
  if(!end)for(const c of nearCols)if(boxNormal(c,_gp,p,_bn)){end=true;break;}
  if(!end&&canBite()&&p.y>pl.p.y-.4&&p.y<pl.p.y+2.2-.65*crK&&Math.hypot(p.x-pl.p.x,p.z-pl.p.z)<.75){end=true;const l=g.v.length();hurt(g.dmg,'alien',[g.v.x/l,.2,g.v.z/l],null,.8);}
  if(end){spark(p,0xa8ff3a,2);dropObj(g.s);globs.splice(i,1);}}}
function spitAt(a,tx,ty,tz,spread,big){const s=AT[a.ty].s,ox=a.x-Math.sin(a.yaw)*1.1*s,oz=a.z-Math.cos(a.yaw)*1.1*s,oy=a.y+1.05*s,sp=big?22:17,d=Math.hypot(tx-ox,tz-oz)||1,t=d/sp,yw=Math.atan2(tx-ox,tz-oz)+(spread||0);
 foeFx({y:0,b:big?1:0,o:[r2(ox),r2(oy),r2(oz)],d:[r2(Math.sin(yw)*sp),r2((ty-oy)/t+1.5*t),r2(Math.cos(yw)*sp)]});}

const _am=new THREE.Matrix4(),_aq=new THREE.Quaternion(),_ae=new THREE.Euler(0,0,0,'YXZ'),_ap=new V3(),_as=new V3(1,1,1),_ah=new V3(),_af=new V3(),_ak=new V3(),_ad=new V3(),_au=new V3(0,1,0),
 _toF=new V3(),_dir=new V3(),_knee=new V3(),_seg=new V3(),_lq=new THREE.Quaternion(),_ls=new V3(1,1,1),YUP=new V3(0,1,0);
let alienWarned=false;
// everyone an alien can go for: me, and crewmates out on the ground here
const foeT=[];
function foeTargets(reach){foeT.length=0;if(reach)foeT.push(pl.p);if(netMode)for(const r of remote.values())if(r.vis&&!r.d.ko&&!r.d.ab&&!(r.d.sc&&r.d.sc[0]===1))foeT.push(r.av.g.position);}
// where this alien wants to go and how fast
function alienThink(a,T,dt){let want=0,tg=null,td=1e9;for(const p of foeT){const d=Math.hypot(p.x-a.x,p.z-a.z);if(d<td){td=d;tg=p;}}
 a.agro=(a.agro||0)-dt;
 // in a defence the beacon draws them in, until someone comes close or shoots them
 const bc=WV.on&&WV.bc,see=WV.on?(bc?(a.agro>0?60:T.spit?26:13):1e9):a.agro>0?60:38-20*crK;
 if(tg&&td>see)tg=null;
 let gx,gz,gd,isB=false;if(tg){gx=tg.x;gz=tg.z;gd=td;}else if(bc){gx=WV.bx;gz=WV.bz;gd=Math.hypot(gx-a.x,gz-a.z);isB=true;}
 if(T.boss&&(tg||isB))return queenThink(a,T,dt,gx,gz,gd,tg);
 if(tg||isB){a.tx=gx;a.tz=gz;const stop=isB?1.6+T.rng*.6:T.rng*.8;want=gd>stop?T.spd:0;
  if(T.spit&&tg){if(gd<T.spit&&gd>7)want=0;else if(gd<=7){a.tx=a.x*2-gx;a.tz=a.z*2-gz;want=T.spd;}
   if(gd<T.spit&&(a.sp-=dt)<=0){a.sp=2.2+Math.random()*1.4;a.lunge=1;spitAt(a,gx,tg.y+1,gz,(Math.random()-.5)*.08);}}
  if(isB&&gd<=stop+.5&&(a.batk=(a.batk||0)-dt)<=0){a.batk=T.cd;a.lunge=1;WV.hp-=T.bite*.5;WV.hitT=.4;spark(new V3(WV.bx,groundAt(WV.bx,WV.bz)+1.5,WV.bz),0xff7a3a,1.6);}
  return want;}
 if((a.t-=dt)<=0||Math.hypot(a.tx-a.x,a.tz-a.z)<2){a.t=4+Math.random()*6;const s=alienSpot(a.x,a.z,8,35);if(s){a.tx=s[0];a.tz=s[1];}}return Math.random()<.002?0:1.7;}
// the queen: charges, slams the ground (jump!), spits fans of acid and calls skitters; faster once she is badly hurt
function queenThink(a,T,dt,gx,gz,gd,tg){const rage=a.hp<a.hm*.4;
 if(a.mode){a.mT-=dt;a.rear=a.mode==='rear'||a.mode==='wind'?Math.min(1,a.rear+dt*3):Math.max(0,a.rear-dt*6);
  if(a.mode==='rear'){if(a.mT<=0){a.mode='';foeFx({y:1,o:[r2(a.x),r2(a.y+.4),r2(a.z)]});}return 0;}
  if(a.mode==='wind'){a.tx=gx;a.tz=gz;if(a.mT<=0){a.mode='charge';a.mT=1.5;const d=gd||1;a.tx=a.x+(gx-a.x)/d*40;a.tz=a.z+(gz-a.z)/d*40;}return 0;}
  if(a.mode==='charge'){if(a.mT<=0)a.mode='';return 12;}}
 a.rear=Math.max(0,a.rear-dt*6);a.tx=gx;a.tz=gz;
 if(tg&&(a.sp-=dt)<=0){a.sp=rage?2.2:3.6;const r=Math.random();
  if(gd<10){a.mode='rear';a.mT=.85;}
  else if(r<.42){a.lunge=1;const n=rage?3:2;for(let i=-n;i<=n;i++)spitAt(a,gx,tg.y+1,gz,i*.13,true);}
  else if(r<.72){a.mode='wind';a.mT=.9;sfx.alarmSting();}
  else{let n=0;for(let i=0;i<(rage?4:3);i++){if(aliens.length>=foeCap())break;const s=alienSpot(a.x,a.z,5,12);if(s){aliens.push(newAlien(s[0],s[1],1));n++;}}if(!n)a.sp=.5;else tone(140,60,.8,.12,'sawtooth');}}
 return gd>T.rng*.8?T.spd*(rage?1.35:1):0;}
function updAliens(dt){
 if(!WV.on&&!aliens.length&&alienWorld()&&started)spawnAliens();
 if(aliens.length&&!alienWorld())clearAliens();
 if(!aliens.length&&!globs.length){if(AL.body.visible){AL.body.visible=AL.eyes.visible=AL.legs.visible=AL.crown.visible=false;for(const h of AL.hp)h.visible=false;}return;}
 let nb=0,nl=0,qn=false;const sim=foeSim();
 const reach=canBite()&&pl.p.y-groundAt(pl.p.x,pl.p.z)<(WV.on?30:3.5);foeTargets(reach);updGlobs(dt);
 if(WV.on)for(let i=aliens.length-1;i>=0;i--)if(aliens[i].dead)aliens.splice(i,1);
 for(let ai=0;ai<aliens.length;ai++){const a=aliens[ai],T=AT[a.ty],S=T.s;a.bubY=a.bub>0?Math.min(1.4,(3.2-a.bub)*1.5):0;
  if(a.dead){if((a.resp-=dt)<=0){const s=alienSpot(pl.p.x,pl.p.z,90,200);if(s){Object.assign(a,newAlien(s[0],s[1],a.ty));}else a.resp=5;}continue;}
  a.frz-=dt;a.bub-=dt;a.shown-=dt;a.lunge=Math.max(0,a.lunge-dt*3);a.born=Math.max(0,a.born-dt);
  const dx=pl.p.x-a.x,dz=pl.p.z-a.z,dp=Math.hypot(dx,dz);
  // bites land on me in my own game, whoever moves the alien
  if(reach&&a.frz<=0&&a.bub<=0&&dp<T.rng&&Math.abs(pl.p.y-a.y)<1.2+S){if((a.atk-=dt)<=0){a.atk=T.cd;a.lunge=1;hurt(T.bite,'alien',[dx/(dp||1),.35,dz/(dp||1)],null,Math.min(3,1.1+S*.4));tone(240/Math.sqrt(S),110/Math.sqrt(S),.22,.06,'sawtooth');}}else a.atk=Math.min(a.atk,.5);
  if(!alienWarned&&!WV.on&&dp<30){alienWarned=true;toast('Aliens! Shoot them, or get back inside the ship.',3500);}
  if(sim){
   const want=a.frz<=0&&a.bub<=0?alienThink(a,T,dt):0;
   // turn toward the target, then walk, staying out of water, off the edge and clear of the ship and rocks
   let ty=Math.atan2(a.x-a.tx,a.z-a.tz);if((a.sdT-=dt)>0)ty+=a.side;let dyaw=ty-a.yaw;dyaw=Math.atan2(Math.sin(dyaw),Math.cos(dyaw));a.yaw+=dyaw*Math.min(1,dt*(want>3?6:2.5));
   a.spd+=(want*(Math.abs(dyaw)>1.2?.3:1)-a.spd)*Math.min(1,dt*4);
   const vx=-Math.sin(a.yaw)*a.spd+a.kx,vz=-Math.cos(a.yaw)*a.spd+a.kz,k=Math.exp(-dt*4);a.kx*=k;a.kz*=k;
   let nx=a.x+vx*dt,nz=a.z+vz*dt;
   // keep them from standing inside each other
   for(const o of aliens){if(o===a||o.dead)continue;const ex=nx-o.x,ez=nz-o.z,rr=(S+AT[o.ty].s)*.62,e2=ex*ex+ez*ez;if(e2<rr*rr&&e2>1e-6){const e=Math.sqrt(e2),pu=(rr-e)*Math.min(1,dt*6)*(AT[o.ty].s>S*1.4?1:.5);nx+=ex/e*pu;nz+=ez/e*pu;}}
   let ok=Math.hypot(nx,nz)<(cfg.limit||500)-8&&!(cfg.sea!=null&&groundAt(nx,nz)<cfg.sea+.3);const cr=.7*Math.min(S,2);
   if(ok)for(const b of cols){if(!b.on||b.y1<a.y+.2+S*.4||b.y0>a.y+1.4*S)continue;const cx=cl(nx,b.x0,b.x1),cz=cl(nz,b.z0,b.z1);if((nx-cx)*(nx-cx)+(nz-cz)*(nz-cz)<cr*cr){ok=false;break;}}
   if(ok){a.x=nx;a.z=nz;a.stk=0;}else{a.spd*=.3;a.t=0;if(a.mode==='charge')a.mode='';if(a.sdT<=0){a.side=(Math.random()<.5?-1:1)*(1.2+Math.random()*.7);a.sdT=.7+Math.random()*.6;}
    // boxed in for a while: hop over whatever it is
    if((a.stk=(a.stk||0)+dt)>2.5&&WV.on){a.stk=0;const s=alienSpot(a.x,a.z,4,9);if(s){spark(new V3(a.x,a.y+1,a.z),0x9dff5a,2);a.x=s[0];a.z=s[1];}}}
   // the buggy runs them over
   if((a.rk-=dt)<=0&&drv&&!drv.fly&&Math.abs(drv.spd)>4&&Math.hypot(drv.x-a.x,drv.z-a.z)<1.4+S*.8){a.rk=.8;alienTake(a,S>1.5?120:999,0,0,null);if(a.dead)continue;}
  }else{// the leader moves this one: glide to where it was last seen
   const ox=a.x,oz=a.z,far=Math.hypot(a.nx-a.x,a.nz-a.z)>12,q=far?1:Math.min(1,dt*7);a.x+=(a.nx-a.x)*q;a.z+=(a.nz-a.z)*q;let dy=a.nyaw-a.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));a.yaw+=dy*Math.min(1,dt*8);
   const v=far?0:Math.hypot(a.x-ox,a.z-oz)/Math.max(dt,1e-3);a.spd+=(v-a.spd)*Math.min(1,dt*8);}
  a.y=groundAt(a.x,a.z);a.ph+=dt*a.spd*3.2/S;
  if(nb>=ALIEN_MAX)continue;
  // body
  const gs=1-a.born*1.6,fw=_af.set(-Math.sin(a.yaw),0,-Math.cos(a.yaw)),near=dp<48,pitch=near?Math.atan2(groundAt(a.x+fw.x*S,a.z+fw.z*S)-groundAt(a.x-fw.x*S,a.z-fw.z*S),2*S)*.6:0,bob=Math.abs(Math.sin(a.ph))*.05*S*Math.min(1,a.spd/2)+a.bubY+a.rear*.35*S;
  _ae.set(pitch-a.lunge*.25+a.rear*.55,a.yaw,0);_aq.setFromEuler(_ae);_ap.set(a.x,a.y+bob,a.z).addScaledVector(fw,a.lunge*.35*S);_as.set(S*gs,S*gs,S*gs);_am.compose(_ap,_aq,_as);
  AL.body.setMatrixAt(nb,_am);AL.body.setColorAt(nb,a.frz>0?_c1.setHex(0xa8e8ff):a.tint);AL.eyes.setMatrixAt(nb,_am);AL.eyes.setColorAt(nb,a.eye);if(T.boss){qn=true;AL.crown.matrix.copy(_am);AL.crown.matrixWorldNeedsUpdate=true;}
  // legs: tripod gait, two-bone reach to the ground
  const stride=Math.min(.45,a.spd*.09/S)*S,side=_ak.set(Math.cos(a.yaw),0,-Math.sin(a.yaw)),U=AL_UP*S,Lo=AL_LO*S,thick=S>1.5?S*1.25:S;
  for(const H of HIPS){_ah.set(H.x*S,H.y*S,H.z*S).applyQuaternion(_aq).add(_ap);
   const c=Math.sin(a.ph+H.ph),lift=Math.max(0,Math.cos(a.ph+H.ph))*.22*S*Math.min(1,a.spd/1.5);
   const fx=_ah.x+side.x*H.s*.72*S+fw.x*(c*stride+(H.i-1)*.28*S),fz=_ah.z+side.z*H.s*.72*S+fw.z*(c*stride+(H.i-1)*.28*S);
   _ad.set(fx,(a.bubY>0?_ah.y-S:near?groundAt(fx,fz):a.y)+lift+(H.i===0?a.rear*S*.9:0),fz);
   _toF.copy(_ad).sub(_ah);const d=Math.min(_toF.length(),(U+Lo)*.98);_toF.setLength(d);_ad.copy(_ah).add(_toF);
   const along=(U*U-Lo*Lo+d*d)/(2*d),hgt=Math.sqrt(Math.max(0,U*U-along*along));_dir.copy(_toF).divideScalar(d);
   _au.set(0,1,0).addScaledVector(side,H.s*.6);_au.addScaledVector(_dir,-_dir.dot(_au)).normalize();
   _knee.copy(_ah).addScaledVector(_dir,along).addScaledVector(_au,hgt);
   for(let j=0;j<2;j++){const p0=j?_knee:_ah,p1=j?_ad:_knee;_seg.copy(p1).sub(p0);const L=_seg.length();_lq.setFromUnitVectors(YUP,_seg.divideScalar(L||1));_ls.set(thick*gs,L*gs,thick*gs);_am.compose(p0,_lq,_ls);AL.legs.setMatrixAt(nl++,_am);}}
  // health bar while hurt; the queen has a big one at the top of the screen
  const hb=AL.hp[nb];hb.visible=a.shown>0&&!T.boss;if(hb.visible){hb.position.set(a.x,a.y+1.75*S+a.bubY,a.z);hb.scale.set(.9*Math.max(.6,S)*Math.max(0,a.hp)/a.hm,.08*Math.max(1,S*.7),1);}
  nb++;}
 for(let i=nb;i<ALIEN_MAX;i++)AL.hp[i].visible=false;
 AL.body.count=AL.eyes.count=nb;AL.legs.count=nl;
 for(const k of['body','eyes','legs'])AL[k].instanceMatrix.needsUpdate=true;for(const k of['body','eyes'])if(AL[k].instanceColor)AL[k].instanceColor.needsUpdate=true;
 AL.body.visible=AL.eyes.visible=AL.legs.visible=nb>0;AL.crown.visible=qn;}
/* ---------- engine breakdowns: find the kit and the parts, then fix the engines outside ---------- */
// While someone flies the ship in space the engines can fail. The crew finds the repair kit and three spare parts
// hidden around the cabin, goes out through the airlock and holds Use at an engine. Shared through the ship's state.
SH.br=0;SH.pf=0;SH.kit=0;SH.bs=0;
const ENG={fly:0,repT:0,alarmT:0,smokeT:0,lights:null,warned:0};
// where the parts may be: on the cabin floor by the walls, under the bunks, by the consoles
const PART_SPOTS=[[-2.45,1.62,-6.6],[2.45,1.62,-6.3],[-2.5,1.62,-3.1],[2.55,1.62,-1.2],[-2.6,1.62,.9],[2.6,1.62,2.6],[-2.45,1.62,4.6],[2.35,1.62,5.4],[0,1.62,-7.4],[-1.2,1.62,6.9],[1.3,1.62,-4.6],[-1.4,1.62,-.4]];
const KIT_SPOT=[-2.2,1.62,7.1];
const engG=new THREE.Group();ship.add(engG);
{const red=std(0xc8261e,{roughness:.45,metalness:.3,envMap:envT,envMapIntensity:.5}),dk=std(0x23272e,{roughness:.5,metalness:.6}),wh=new THREE.MeshBasicMaterial({color:0xffffff});
 const kit=new THREE.Group();kit.add(new THREE.Mesh(new THREE.BoxGeometry(.62,.3,.32),red));const lid=new THREE.Mesh(new THREE.BoxGeometry(.64,.05,.34),dk);lid.position.y=.13;kit.add(lid);
 const hd=new THREE.Mesh(new THREE.TorusGeometry(.1,.022,6,14,PI),dk);hd.position.y=.17;kit.add(hd);const cx=new THREE.Mesh(new THREE.PlaneGeometry(.16,.05),wh),cy=new THREE.Mesh(new THREE.PlaneGeometry(.05,.16),wh);cx.position.z=cy.position.z=.161;kit.add(cx,cy);
 const kg=glowSprite(0xff5040,.5,1.1);kg.position.y=.1;kit.add(kg);kit.position.set(...KIT_SPOT);kit.position.y+=.15;engG.add(kit);ENG.kit=kit;
 // a spare part: a glowing gear on a short shaft
 const pm=std(0xd8a050,{roughness:.3,metalness:.85,envMap:envT,emissive:0xff8a20,emissiveIntensity:.35});ENG.parts=[];
 for(let i=0;i<3;i++){const g=new THREE.Group();const gear=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.07,10),pm);g.add(gear);
  for(let t=0;t<10;t++){const tooth=new THREE.Mesh(new THREE.BoxGeometry(.06,.07,.07),pm);const a=t/10*PI*2;tooth.position.set(Math.cos(a)*.19,0,Math.sin(a)*.19);tooth.rotation.y=-a;g.add(tooth);}
  const sh=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.3,8),dk);g.add(sh);const gl=glowSprite(0xffa040,.7,.9);g.add(gl);engG.add(g);ENG.parts.push(g);}
 engG.traverse(o=>{o.userData.noMerge=true;if(o.isMesh)setLayer(o,CABIN_L);});}
// engine smoke while broken
ENG.smoke=[];for(let i=0;i<14;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0x4a4a4e,transparent:true,opacity:0,depthWrite:false}));s.userData={t:Math.random(),side:i%2?1:-1};ship.add(s);ENG.smoke.push(s);}
// a spot is only used if it is clear of every piece of furniture and wall in the cabin, so nothing spawns inside a box
function spotFree(x,y,z){if(!inCabin(_v.set(x,y,z)))return false;for(const b of shipColsNow()){if(!b.on||b.y1<=y+.02||b.y0>=y+.45)continue;if(x>b.x0-.3&&x<b.x1+.3&&z>b.z0-.3&&z<b.z1+.3)return false;}return true;}
function partSpots(seed){const r=rng(seed||1),idx=PART_SPOTS.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]];}
 const out=[];const far=(x,z)=>out.every(q=>Math.hypot(q[0]-x,q[2]-z)>1.2)&&Math.hypot(KIT_SPOT[0]-x,KIT_SPOT[2]-z)>1.2;
 for(const i of idx){const s=PART_SPOTS[i];if(out.length<3&&spotFree(s[0],s[1],s[2])&&far(s[0],s[2]))out.push(s);}
 for(let t=0;out.length<3&&t<400;t++){const x=-2.5+r()*5,z=-7.4+r()*14.6;if(spotFree(x,1.62,z)&&far(x,z))out.push([x,1.62,z]);}
 while(out.length<3)out.push([0,1.62,-2+out.length*2]);return out;}
// the kit's spot gets the same check
function kitSpot(){if(spotFree(KIT_SPOT[0],KIT_SPOT[1],KIT_SPOT[2]))return;for(let t=0;t<200;t++){const x=-2.4+Math.random()*4.8,z=4+Math.random()*3.4;if(spotFree(x,1.62,z)){KIT_SPOT[0]=x;KIT_SPOT[2]=z;ENG.kit.position.set(x,1.77,z);return;}}}
function placeParts(){kitSpot();const sp=partSpots(SH.bs);ENG.parts.forEach((g,i)=>g.position.set(sp[i][0],sp[i][1]+.12,sp[i][2]));}
function breakEngines(){if(SH.br)return;SH.br=1;SH.pf=0;SH.kit=0;SH.bs=1+Math.floor(Math.random()*1e6);placeParts();bumpShip();ENG.warned=0;
 sfx.rumble(2);shake=.06;flash=.4;toast('ENGINE FAILURE! Find the repair kit and 3 spare parts in the cabin, then fix an engine from outside.',9000);}
const engNeed=()=>`${(SH.kit?1:0)+[1,2,4].filter(b=>SH.pf&b).length} of 4`;
const engReady=()=>SH.kit&&SH.pf===7;
const nearEngine=()=>{if(!SH.br||!shipVis||shipAnim||inside()||piloting||drv)return false;const p=lpos();return[-1,1].some(s=>Math.hypot(p.x-s*4.45,p.y+.9-2.35,Math.max(0,Math.abs(p.z-5.1)-3.4))<2.6);};
let engPrompt='';
function updEngine(dt){
 // only the pilot's game decides when the engines give out
 if(piloting&&world==='orbit'&&!busy&&!SH.br&&!ST.on&&!RD.on){const moving=SHIP.v.length()>40||SHIP.thr>.1;if(moving)ENG.fly+=dt;if(ENG.fly>75&&moving&&Math.random()<dt/240){ENG.fly=0;breakEngines();}}
 else if(!piloting)ENG.fly=Math.max(0,ENG.fly-dt*.2);
 const br=!!SH.br&&shipVis;engG.visible=br;
 if(br){if(ENG.placed!==SH.bs){ENG.placed=SH.bs;placeParts();}
  ENG.kit.visible=!SH.kit;ENG.parts.forEach((g,i)=>{g.visible=!(SH.pf&(1<<i));g.rotation.y+=dt*1.5;g.position.y=1.76+Math.sin(time*2+i)*.04;});
  // picking up: walk into it
  if(started&&!ko&&inside()&&!piloting){const p=lpos();
   if(!SH.kit&&Math.hypot(p.x-KIT_SPOT[0],p.z-KIT_SPOT[2])<1.2){SH.kit=1;bumpShip();sfx.chime();toast(`Repair kit picked up · ${engNeed()}`);}
   ENG.parts.forEach((g,i)=>{if(!(SH.pf&(1<<i))&&Math.hypot(p.x-g.position.x,p.z-g.position.z)<1.1){SH.pf|=1<<i;bumpShip();sfx.chime();toast(`Spare part found · ${engNeed()}${engReady()?'. Now fix an engine from outside!':''}`);}});}
  // the alarm and red lights
  if((ENG.alarmT-=dt)<=0&&inside()){ENG.alarmT=2.4;tone(880,660,.18,.05,'square');setTimeout(()=>tone(880,660,.18,.05,'square'),260);}
  const k=.5+.5*Math.sin(time*5);for(const l of shipLights)l.color.setRGB(1,.25+.2*(1-k),.2);
  // smoke from both engines
  for(const s of ENG.smoke){const u=s.userData;u.t+=dt*.35;if(u.t>1)u.t-=1;s.position.set(u.side*4.45+Math.sin(u.t*9+u.side)*.4,2.35+u.t*3,8.4+u.t*1.5);s.scale.setScalar(.8+u.t*3.2);s.material.opacity=.55*(1-u.t);}
  if((ENG.smokeT-=dt)<=0){ENG.smokeT=.7+Math.random();const sd=Math.random()<.5?-1:1;_v.set(sd*4.45,2.35,8.6);if(shipXf)fromShipP(_v);spark(_v,0xffa040,1.2);}
  // the repair itself: hold Use at an engine
  const near=nearEngine(),hold=!!(K.KeyE||btn.use);
  if(near&&engReady()&&hold&&!ko){ENG.repT+=dt;if(Math.floor(ENG.repT*4)!==Math.floor((ENG.repT-dt)*4))tone(300+ENG.repT*120,320+ENG.repT*120,.06,.04,"square");
   if(Math.random()<dt*6){_v.set(lpos().x<0?-4.45:4.45,2.35,5+Math.random()*2);if(shipXf)fromShipP(_v);spark(_v,0xfff0a0,.8);}
   if(ENG.repT>=5){ENG.repT=0;SH.br=0;bumpShip();sfx.chime();bump('fix');toast('Engines repaired! Back to the pilot seat.',5000);}}
  else ENG.repT=Math.max(0,ENG.repT-dt*2);
  engPrompt=near?(engReady()?(ENG.repT>0?`Repairing… ${Math.round(ENG.repT/5*100)}%`:(TOUCH?'Hold Use · repair the engine':'Hold E · repair the engine')):`You need the repair kit and 3 spare parts from the cabin (${engNeed()})`):'';
 }else{engPrompt='';ENG.repT=0;for(const s of ENG.smoke)s.material.opacity=0;if(ENG.lights!==SH.bs){ENG.lights=SH.bs;const lc=LIGHTS[shipCfg.light][1];for(const l of shipLights)l.color.setHex(lc);}}
 if(br)ENG.lights=-1;}
/* ---------- the weapon hotbar: a picture of each weapon, its name, and its cooldown ---------- */
const W_SHORT=['Blaster','Scatter','Rail lance','Cryo ray','Graviton','Bubbles','Blink','Confetti','Nova rifle','Fireworks'];
const wCD=new Array(WEAPONS.length).fill(0),wLen=new Array(WEAPONS.length).fill(1);
let cdMul=1;// special events change this
const weaponReady=i=>wCD[i]<=time;
function startCD(i,r){wLen[i]=r;wCD[i]=time+r;}
// each weapon rendered once into a small transparent picture
function weaponIcons(){const S=192,rt=new THREE.WebGLRenderTarget(S,S),sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(28,1,.02,20);
 sc.add(new THREE.HemisphereLight(0xffffff,0x3a4256,1.3));const dl=new THREE.DirectionalLight(0xffffff,1.6);dl.position.set(2,3,1);sc.add(dl);
 const px=new Uint8Array(S*S*4),cv=document.createElement('canvas');cv.width=cv.height=S;const cx=cv.getContext('2d'),im=cx.createImageData(S,S),out=[];
 const pc=new THREE.Color();renderer.getClearColor(pc);const pa=renderer.getClearAlpha();
 WEAPONS.forEach((W,i)=>{const m=makeWeapon(i,COLS[myStyle.a]);m.traverse(o=>{if(o.isSprite)o.visible=false;});m.rotation.y=-.35;sc.add(m);m.updateMatrixWorld(true);
  const bb=new THREE.Box3().setFromObject(m),c=bb.getCenter(new V3()),sz=bb.getSize(new V3()).length();
  cam.position.set(c.x+sz*1.62,c.y+sz*.42,c.z+sz*.23);cam.lookAt(c);
  renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,0);renderer.clear();renderer.render(sc,cam);renderer.readRenderTargetPixels(rt,0,0,S,S,px);
  for(let y=0;y<S;y++)im.data.set(px.subarray((S-1-y)*S*4,(S-y)*S*4),y*S*4);cx.putImageData(im,0,0);
  let x0=S,y0=S,x1=0,y1=0;for(let y=0;y<S;y++)for(let x=0;x<S;x++)if(im.data[(y*S+x)*4+3]>20){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  if(x1>x0&&y1>y0){const cr=document.createElement('canvas');cr.width=x1-x0+3;cr.height=y1-y0+3;cr.getContext('2d').drawImage(cv,1-x0,1-y0);out.push(cr.toDataURL());}else out.push(cv.toDataURL());sc.remove(m);disposeObj(m);});
 renderer.setRenderTarget(null);renderer.setClearColor(pc,pa);rt.dispose();return out;}
let hbIcons=[],hbAcc=-1,hbT=0;
function buildHotbar(){if(hbAcc===myStyle.a&&hbIcons.length)return;hbAcc=myStyle.a;try{hbIcons=weaponIcons();}catch(e){hbIcons=[];}
 const H=$('hotbar');H.textContent='';
 WEAPONS.forEach((W,i)=>{const b=document.createElement('button');b.className='hs';b.dataset.i=i;b.setAttribute('aria-label',`${W.name} (${i+1})`);
  const k=document.createElement('span');k.className='hk';k.textContent=(i+1)%10;const im=document.createElement('img');im.alt='';if(hbIcons[i])im.src=hbIcons[i];
  const n=document.createElement('span');n.className='hn';n.textContent=W_SHORT[i]||W.name;const c=document.createElement('span');c.className='hc';const t=document.createElement('b');t.className='ht';
  const lv=document.createElement('span');lv.className='hl';b.append(k,im,n,c,t,lv);b.style.setProperty('--i',i);b.title=W.desc;b.onclick=e=>{e.currentTarget.blur();equip(i);hbShow(false);if(!gpOn)lockMouse();};H.appendChild(b);});
 updHotbar(true);}
// the weapon button: shows what you are holding; press it and the others pop up out of it
let hbOpen=false;canvas.addEventListener("pointerdown",()=>{if(hbOpen)hbShow(false);});
function hbShow(on){on=on&&started&&!menuOpen&&!panelOpen&&!busy&&!ko&&!piloting&&!drv&&!PHO.on;if(on===hbOpen)return;hbOpen=on;
 document.documentElement.classList.toggle('wopen',on);for(const id of['bWpn','wpnC'])$(id).setAttribute('aria-expanded',on);
 if(on){updHotbar(true);sfx.pop();if(chatOpen)chatShow(false);if(document.pointerLockElement)document.exitPointerLock();if(gpOn){const b=$('hotbar').children[curW];b&&b.focus();}}
 else if($('hotbar').contains(document.activeElement))document.activeElement.blur();}
function cdPaint(b,i){const left=wCD[i]-time,c=b.querySelector('.hc'),t=b.querySelector('.ht');
 if(left>0){c.style.display='block';c.style.setProperty('--p',`${Math.round(left/wLen[i]*360)}deg`);t.textContent=left>=1?Math.ceil(left):left.toFixed(1);b.classList.add('cd');}
 else if(b.classList.contains('cd')){b.classList.remove('cd');c.style.display='none';t.textContent='';b.classList.add('ready');setTimeout(()=>b.classList.remove('ready'),300);}}
function updHotbar(force){const nw=performance.now();if(nw<hbT&&!force)return;hbT=nw+50;
 if(hbOpen&&(menuOpen||panelOpen||ko||piloting||drv||PHO.on||!started))hbShow(false);
 const key=curW+'.'+hbAcc;for(const id of['bWpn','wpnC']){const b=$(id);
  if(b.dataset.k!==key){b.dataset.k=key;if(hbIcons[curW])b.querySelector('img').src=hbIcons[curW];b.querySelector('.gn').textContent=W_SHORT[curW];b.setAttribute('aria-label',`Weapons. Holding ${WEAPONS[curW].name}`);
   b.classList.remove('ready','cd','swap');b.querySelector('.hc').style.display='none';b.querySelector('.ht').textContent='';void b.offsetWidth;b.classList.add('swap');}
  cdPaint(b,curW);}
 if(hbOpen||force)for(const b of $('hotbar').children){const i=+b.dataset.i;b.classList.toggle('on',i===curW);const lk=gunLocked(i),lt=lk?'Gift':gunLv(WEAPONS[i].k)?'Lv '+gunLv(WEAPONS[i].k):'',le=b.querySelector('.hl');b.classList.toggle('lk',lk);if(le.textContent!==lt)le.textContent=lt;cdPaint(b,i);}}

/* ---------- sound ---------- */
let ac=null,mg=null,nb=null,humG=null,windG=null,sndOn=true;
function aInit(){if(ac){ac.resume&&ac.resume();return;}try{ac=new(window.AudioContext||window.webkitAudioContext)();}catch(e){ac=null;return;}
 mg=ac.createGain();mg.gain.value=sfxVol();mg.connect(ac.destination);
 nb=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const loop=(f,type)=>{const s=ac.createBufferSource();s.buffer=nb;s.loop=true;const fl=ac.createBiquadFilter();fl.type=type;fl.frequency.value=f;const g=ac.createGain();g.gain.value=0;s.connect(fl);fl.connect(g);g.connect(mg);s.start();return g;};
 humG=loop(150,'lowpass');windG=loop(420,'bandpass');}
function burst(dur,f,vol,type,delay){if(!ac)return;const t=ac.currentTime+(delay||0),s=ac.createBufferSource();s.buffer=nb;const fl=ac.createBiquadFilter();fl.type=type||'lowpass';fl.frequency.value=f;const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+Math.min(.03,dur*.2));g.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(fl);fl.connect(g);g.connect(mg);s.start(t);s.stop(t+dur+.05);}
function tone(f0,f1,dur,vol,type){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(mg);o.start(t);o.stop(t+dur+.05);}
const sfx={
 step(){const atm=cfg.atm||inside();burst(.09,atm?700:260,(atm?.12:.06)*cl(Math.sqrt(G/9.81),.5,1.4));},
 jump(){burst(.12,500,.06);},
 land(){burst(.16,300,.1);},
 beep(){tone(880,1320,.12,.06,'triangle');},
 jet(){burst(.16,1100,.05,'bandpass');},
 chime(){tone(660,990,.25,.08,'triangle');setTimeout(()=>tone(990,1480,.35,.07,'triangle'),120);},
 rumble(dur){if(!ac)return;const t=ac.currentTime,s=ac.createBufferSource();s.buffer=nb;s.loop=true;const fl=ac.createBiquadFilter();fl.type='lowpass';fl.frequency.value=110;const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.9,t+dur*.55);g.gain.linearRampToValueAtTime(.0001,t+dur);s.connect(fl);fl.connect(g);g.connect(mg);s.start(t);s.stop(t+dur+.1);},
 thud(){tone(90,30,.6,.5);burst(.5,200,.4);},
 hatch(){tone(180,110,1.2,.05,'sawtooth');burst(1.2,900,.04,'bandpass');},
 thunder(){burst(2.6,160,.5,'lowpass',0);},
 laser(v){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(1500,t);o.frequency.exponentialRampToValueAtTime(180,t+.22);f.type='lowpass';f.frequency.value=2600;g.gain.setValueAtTime(.09*v,t);g.gain.exponentialRampToValueAtTime(.0001,t+.24);o.connect(f);f.connect(g);g.connect(mg);o.start(t);o.stop(t+.3);burst(.08,3000,.03*v,'highpass');},
 hurt(){tone(220,90,.25,.18,'square');burst(.2,500,.2);},
 hitOk(){tone(1300,1800,.06,.05,'triangle');},
 splash(){burst(.5,900,.18,'bandpass');burst(.3,300,.15);},
 swim(){burst(.35,700,.06,'bandpass');},
 hiss(){burst(1.4,2200,.08,'highpass');},
 ping(v){tone(2400+Math.random()*1400,1800,.06,.05*v,'triangle');},
 warp(){if(!ac)return;tone(80,900,2.4,.12,'sawtooth');burst(2.6,600,.25,'bandpass');},
 push(){burst(.18,400,.2);tone(300,160,.15,.08,'square');},
 alarmSting(){tone(520,780,.18,.09,'square');setTimeout(()=>tone(520,780,.18,.09,'square'),220);setTimeout(()=>tone(780,1170,.4,.08,'triangle'),440);},
 whoosh(){burst(1.4,1400,.08,'bandpass');},
 boom(v){tone(80,28,.9,.5*v);burst(.9,240,.45*v);},
 pop(){tone(420,900,.09,.05,'triangle');burst(.08,1800,.03,'bandpass');},
 click(){tone(1800,1400,.03,.03,'triangle');},
 heart(){tone(70,45,.12,.32);setTimeout(()=>tone(62,40,.14,.24),170);},
};


/* ---------- HUD ---------- */
let tT=0;
// short and out of the way: long guides are cut to four seconds
let radW=0;const smallHud=()=>innerHeight<=520||innerWidth<=640;// radio lines wait while a tip or a banner uses the same space
function toast(s,ms){if(innerHeight<=520&&started)radW=Math.max(radW,Math.min(ms||2600,4000)/1000+.3);const t=$('toast');t.textContent=s;t.classList.add('on');clearTimeout(tT);tT=setTimeout(()=>t.classList.remove('on'),Math.min(ms||2600,4000));}
function fmtJ(g){const j=3.2*3.2/(2*g);return j<1?j.toFixed(2):j.toFixed(1);}
const fmtD=m=>m<1000?`${Math.round(m)} m`:m<1e5?`${(m/1000).toFixed(1)} km`:`${Math.round(m/1000).toLocaleString()} km`;
function shipWhere(){if(SH.g!==gal)return`in the ${GALS[SH.g].name} galaxy`;if(SH.at==='orbit')return'in space';return`on ${dest(SH.at).name}`;}
function updHud(){const d=dest(world);$('loc').textContent=world==='orbit'?'In space':d.name;
 $('grav').textContent=G?`${G} m/s² · ${(G/9.81).toFixed(2)} g`:`Zero gravity · ${GALS[gal].name} galaxy`;
 $('wt').textContent=G?`You weigh ${Math.round(80*G/9.81)} kg (80 on Earth) · jump ${fmtJ(G)} m`:'Weightless: push off and drift';
 renderPad();}
function todText(){if(cfg.space)return'';const h=Math.floor(tod*24),m=Math.floor((tod*24-h)*60),e=sunDir.y,p=e<-.08?'Night':e<.12?(tod<.5?'Sunrise':'Sunset'):tod<.42?'Morning':tod<.58?'Midday':'Afternoon';return`${p} · ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;}
let lastPrompt='';
function setPrompt(s){if(s===lastPrompt)return;lastPrompt=s;const p=$('prompt');if(s)p.textContent=s;p.classList.toggle('on',!!s);}
let padKey='';
function renderPad(){const sc=drv&&drv.fly,st=sc?(world==='orbit'?'so':'sp'):drv?'d':piloting?'p':world==='orbit'?'o':'g',sw=st==='g'&&swimming,k=st+(G?1:0)+(ko?1:0)+(sw?'s':'')+(crouch?'c':'');if(k===padKey)return;padKey=k;
 $('bJump').textContent=sc?(world==='orbit'?'Boost':'Up'):piloting||drv?'Boost':G?'Jump':'Up';$('bDown').textContent=sc?'Down':piloting?'Leave':drv?'Brake':st==='g'&&G&&!sw?crouch?'Stand':'Crouch':'Down';$('bDown').classList.toggle('low',crouch);$('bLight').textContent=piloting||drv?'View':'Light';$('bAim').classList.toggle('off',piloting||!!drv);$('bDown').classList.toggle('on',sc?world!=='orbit':true);$('bFire').classList.toggle('off',(piloting||!!drv)&&world!=='orbit');}

/* ---------- navigation menu ---------- */
const aboardNow=()=>shipVis&&!shipAnim&&inside();
function crewAboard(){for(const r of remote.values())if(r.d.ab)return r;return null;}
function canCall(){return!aboardNow()&&!crewAboard()&&!remotePilot()&&!busy;}
function renderMenu(){
 const ab=aboardNow(),sp=world==='orbit',sc=drv===SCV;
 $('scoutB').hidden=!(ab&&sp&&SC.mode==='dock'&&!sc);$('leaveM').hidden=false;$('leaveM').classList.remove('sure');$('leaveM').textContent=netMode?'Leave this game':'Main menu';$('listSub').textContent=sc?'Pick a world and your scout flies you there on your own. The big ship stays where it is.':'Planets in this galaxy. Pick one and the autopilot takes everyone aboard. Bars compare surface gravity.';
 $('mStat').textContent=sc?`Flying your scout ${sp?'in space':'over '+dest(world).name} · ${GALS[gal].name} galaxy`:ab?`Aboard your ship ${shipWhere()} · ${GALS[gal].name} galaxy`:`You’re ${sp?'floating in space':'on '+dest(world).name} without the ship. It’s ${shipWhere()}.`;
 $('fly').hidden=!ab;$('fly').innerHTML=sp?'Take the controls<small>Fly the ship yourself through space</small>':'Take off and fly<small>Close the hatch and launch into orbit with you at the controls</small>';
 const cr=crewAboard();$('call').hidden=ab;$('call').disabled=!canCall();
 $('call').innerHTML=canCall()?'Call the ship<small>It flies to you on autopilot</small>':`Ship unavailable<small>${cr?cr.d.n+' is aboard it':remotePilot()?remotePilot().d.n+' is flying it':'Wait a moment'}. You’re stuck until they come back for you.</small>`;
 const row=d=>{const here=sc?d.k===world:d.k===world&&SH.g===gal,dis=here||!ab&&!sc;return`<button class="dest" data-k="${d.k}"${dis?' disabled':''}><span class="dot" style="background:${d.dot}"></span><span><span class="dn">${d.name}${here?'<small>You are here</small>':''}</span><span class="dg">${d.g?`${d.g} m/s² · ${(d.g/9.81).toFixed(2)} g · jump ${fmtJ(d.g)} m`:'Zero gravity'}</span><span class="dd">${d.desc}</span><span class="bar"><i style="width:${Math.max(1.5,Math.min(100,d.g/24.79*100))}%"></i></span></span></button>`;};
 $('list').innerHTML=[ORBIT].concat(GALS[gal].planets).map(row).join('');
 $('gals').innerHTML=GALS.map((G0,i)=>`<button class="gb" data-g="${i}"${i===gal||!ab?' disabled':''}><b>${G0.name}</b><small>${i===gal?'You are here':`${G0.planets.length} worlds around ${G0.star}`}</small></button>`).join('');
 $('timeRow').hidden=sp;
 $('stM').hidden=!!netMode;$('stM').lastElementChild.textContent=ST.on?`Playing mission ${ST.m+1}: ${STORY[ST.m].n}`:CAR.story>=STORY.length?'Replay any mission':`Mission ${CAR.story+1}: ${STORY[CAR.story].n}`;
 const svL=!!netMode&&!amLeader(),svG=groundWorld();$('svM').disabled=svL||!!netMode&&!svG||WV.on;$('svM').lastElementChild.textContent=WV.on?'Already running':svL?'Only the crew leader can start it':svG?`Defend a beacon here on ${dest(world).name}`:netMode?'Land the crew on a world with solid ground first':'Defend a beacon against waves of aliens';}
function openMenu(){if(busy)return;renderMenu();$('menu').hidden=false;menuOpen=true;$('crew').hidden=true;releaseInputs();if(document.pointerLockElement)document.exitPointerLock();sfx.beep();}
function closeMenu(){for(const id of overs)$(id).hidden=true;$('menu').hidden=true;menuOpen=false;renderCrew();canvas.focus();}
function openNav(){if(busy)return;if(piloting){toast('Leave the pilot seat first, or fly to a planet and land.');return;}openMenu();}
function releaseInputs(){aimOff();for(const k in K)K[k]=false;btn.jump=btn.down=btn.fire=btn.use=false;joy.id=null;joy.x=joy.y=0;$('joy').style.display='none';look.id=null;}
$('list').addEventListener('click',e=>{const b=e.target.closest('.dest');if(b&&!b.disabled){if(drv===SCV)scoutTravel(b.dataset.k);else travel(b.dataset.k);}});
$('gals').addEventListener('click',e=>{const b=e.target.closest('.gb');if(b&&!b.disabled)warpTo(+b.dataset.g);});
$('mx').onclick=closeMenu;
$('menu').addEventListener('click',e=>{if(e.target.id==='menu')closeMenu();});
$('nav').onclick=e=>{e.currentTarget.blur();openNav();};
$('fly').onclick=()=>takeControls();
$('call').onclick=()=>callShip();$('scoutB').onclick=()=>launchScout();
$('wardB').onclick=()=>{closeMenu();openPanel('wardrobe');};
$('shipB').onclick=()=>{closeMenu();openPanel('shipP');};
$('timeRow').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;tod=+b.dataset.t;sfx.beep();toast(`Time set to ${b.textContent.toLowerCase()}`);});
$('snd').onclick=e=>{const b=e.currentTarget;sndOn=!sndOn;b.classList.toggle('mute',!sndOn);b.setAttribute('aria-label',sndOn?'Sound on':'Sound off');b.setAttribute('aria-pressed',sndOn);aInit();applyVol();b.blur();};

/* ---------- wardrobe and ship panels ---------- */
let panelOpen=null;
let myStyle={s:0,a:0,v:0,h:0,b:0,m:0};try{const t=parseSt(localStorage.getItem('astro.style'));if(t){myStyle.s=t.s;myStyle.a=t.a;}else myStyle.a=Math.floor(Math.random()*8);}catch(_){myStyle.a=Math.floor(Math.random()*8);}
function swatches(el,list,cur,on,names){el.innerHTML=list.map((c,i)=>`<button class="swb" data-i="${i}" aria-label="${names?names[i]:c[0]}" aria-pressed="${i===cur}" style="background:#${new THREE.Color(Array.isArray(c)?c[1]:c).getHexString()}"></button>`).join('');el.onclick=e=>{const b=e.target.closest('button');if(b){on(+b.dataset.i);sfx.beep();}};}
function segs(el,list,cur,on){el.innerHTML=list.map((n,i)=>`<button data-i="${i}" aria-pressed="${i===cur}">${n}</button>`).join('');el.onclick=e=>{const b=e.target.closest('button');if(b){on(+b.dataset.i);sfx.beep();}};}
function renderWardrobe(){const set=(k,v)=>{myStyle[k]=v;try{localStorage.setItem('astro.style',stStr(myStyle));}catch(_){}applyMyStyle();renderWardrobe();};
 swatches($('wSuit'),SUITS,myStyle.s,i=>set('s',i));swatches($('wAcc'),COLS,myStyle.a,i=>set('a',i),ACCN);swatches($('wVis'),VISORS,myStyle.v,i=>set('v',i));
 segs($('wHelm'),HELMS,myStyle.h,i=>set('h',i));segs($('wPack'),PACKS,myStyle.b,i=>set('b',i));segs($('wModel'),SUITM.map(x=>x.name),myStyle.m||0,i=>set('m',i));
 $('wCartoon').hidden=(myStyle.m||0)>0;}
function onSuitLoaded(){if(panelOpen==='wardrobe')wardrobeAvatar(myStyle);lastPres='';}
// your colours: suit and trim, saved on this device and shown to the crew
function setColour(k,i){myStyle[k]=i;try{localStorage.setItem('astro.style',stStr(myStyle));}catch(_){}applyMyStyle();lastPres='';renderSwatches();sfx.beep();}
function renderSwatches(){const fill=(id,list,k,name)=>{const el=$(id);if(!el)return;el.textContent='';list.forEach((c,i)=>{const b=document.createElement('button');b.className='sw';const hex=Array.isArray(c)?c[1]:c;
   b.style.background='#'+new THREE.Color(hex).getHexString();b.setAttribute('aria-pressed',myStyle[k]===i);b.setAttribute('aria-label',`${name} ${Array.isArray(c)?c[0]:ACCN[i]}`);b.title=Array.isArray(c)?c[0]:ACCN[i];
   b.onclick=e=>{e.currentTarget.blur();setColour(k,i);};el.appendChild(b);});};
 fill('suitSw',SUITS,'s','Suit');fill('trimSw',COLS,'a','Trim');fill('suitSwM',SUITS,'s','Suit');fill('trimSwM',COLS,'a','Trim');}
// your astronaut turning slowly on the title screen, in your colours
let menuAvSt='';
// the title backdrop: a slow orbit past the nearest big planet, out in space, with no cabin in the way
const _tc=new V3(),_tt=new V3(),_tr=new V3();
function titleCam(){const P=SYS.earth||Object.values(SYS).sort((a,b)=>b.r-a.r)[0];if(!P)return;const R=P.r,a=time*.012+.8;
 _tc.set(Math.sin(a),.22,Math.cos(a)).multiplyScalar(R*2.9).add(P.p);farCam.position.copy(_tc);
 const d=_tt.copy(P.p).sub(_tc).normalize();_tr.crossVectors(d,THREE.Object3D.DefaultUp).normalize();
 _tt.copy(P.p).addScaledVector(_tr,-R*1.05).addScaledVector(THREE.Object3D.DefaultUp,R*.55);farCam.up.set(0,1,0);farCam.lookAt(_tt);}
function renderMenuAv(){if(started||$('start').hidden)return;const W=innerWidth,H=innerHeight;if(W<560||H<380)return;
 const st=stStr(myStyle);if(st!==menuAvSt||!wAv){menuAvSt=st;wardrobeAvatar(myStyle);}
 const cr=$('start').firstElementChild.getBoundingClientRect().right+12;let h=Math.min(H*.8,680),w=Math.min(W*.36,h*.72);const x=Math.max(W-w-W*.05,cr);w=Math.min(w,W-x-8);if(w<150)return;h=Math.min(h,w/.6);const y=(H-h)*.55;wCam.aspect=w/h;wCam.updateProjectionMatrix();
 wYaw+=1/60*.6;wAv.g.rotation.y=wYaw;poseAvatar(wAv,{ph:time*2,sp:.6,pt:-.2,t:time,wave:(time%9)<2.2});
 renderer.setScissorTest(true);renderer.setScissor(x,H-y-h,w,h);renderer.setViewport(x,H-y-h,w,h);renderer.clearDepth();const bg=wScene.background,ac0=renderer.autoClear;wScene.background=null;renderer.autoClear=false;renderer.render(wScene,wCam);wScene.background=bg;renderer.autoClear=ac0;
 renderer.setScissorTest(false);renderer.setViewport(0,0,W,H);}
function applyMyStyle(){if(typeof buildHotbar==='function'&&started)buildHotbar();if(typeof scoutG!=='undefined'&&scoutG)tintScout(scoutG,COLS[myStyle.a]);HM.gl.color.setHex(SUITS[myStyle.s][1]);if(typeof gunM!=='undefined'&&gunM)equip(curW,true);if(gloveM){const t=new THREE.Color(1,1,1).lerp(new THREE.Color(SUITS[myStyle.s][1]),.7);for(const m of gloveM)m.color.copy(m.userData.c0||new THREE.Color(1,1,1)).multiply(t);}HM.cf.color.setHex(COLS[myStyle.a]);GM.cy.color.setHex(COLS[myStyle.a]);GM.or.color.setHex(COLS[myStyle.a]);if(panelOpen==='wardrobe')wardrobeAvatar(myStyle);lastPres='';}
function renderShipPanel(){const ok=!remotePilot()||piloting,set=(k,v)=>{shipCfg[k]=v;applyShipCfg();bumpShip();saveShipCfg();renderShipPanel();};
 swatches($('sHull'),HULLS,shipCfg.hull,i=>set('hull',i));swatches($('sStr'),STRIPES,shipCfg.stripe,i=>set('stripe',i));swatches($('sLight'),LIGHTS,shipCfg.light,i=>set('light',i));swatches($('sWall'),WALLS,shipCfg.wall,i=>set('wall',i));
 const tl=$('sType');tl.innerHTML=SHIPT.map((t,i)=>`<button class="stb" data-i="${i}" aria-pressed="${i===shipCfg.type}"><b>${t.name}</b><small>${t.desc}</small></button>`).join('');tl.onclick=e=>{const b=e.target.closest('button');if(b){set('type',+b.dataset.i);sfx.beep();}};
 const el=$('sDecor');el.innerHTML=DECOR.map(([k,n])=>`<button data-k="${k}" aria-pressed="${shipCfg.decor.has(k)}">${n}</button>`).join('');
 el.onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;if(shipCfg.decor.has(k))shipCfg.decor.delete(k);else shipCfg.decor.add(k);applyShipCfg();bumpShip();saveShipCfg();renderShipPanel();sfx.beep();};}
function saveShipCfg(){try{localStorage.setItem('astro.ship',cfgStr());}catch(_){}}
try{localStorage.removeItem('astro.ship');}catch(_){}
function openPanel(id){if(busy)return;closePanels();panelOpen=id;$(id).hidden=false;document.documentElement.classList.add('pnl');releaseInputs();if(document.pointerLockElement)document.exitPointerLock();
 if(id==='wardrobe'){renderWardrobe();wardrobeAvatar(myStyle);}else{renderShipPanel();$('sDecWrap').open=!matchMedia('(max-aspect-ratio:1/1)').matches;}sfx.beep();}
function closePanels(){if(!panelOpen)return;$(panelOpen).hidden=true;panelOpen=null;document.documentElement.classList.remove('pnl');canvas.focus();}
$('wx').onclick=closePanels;$('sx').onclick=closePanels;
const sCam=new THREE.PerspectiveCamera(40,1,.5,4000);
// the preview sits in whatever part of the screen the panel leaves free
function renderPreview(){if(!panelOpen)return;const r=$(panelOpen).firstElementChild.getBoundingClientRect(),W=innerWidth,H=innerHeight;let x,y,w,h;
 if(r.top>H*.3){x=0;y=0;w=W;h=r.top-8;}else{x=r.right+8;y=0;w=W-x;h=H;}if(w<80||h<80)return;
 const cam=panelOpen==='wardrobe'?wCam:sCam;cam.aspect=w/h;cam.updateProjectionMatrix();
 if(panelOpen==='wardrobe'){wYaw+=1/60*.5;wAv.g.rotation.y=wYaw;poseAvatar(wAv,{ph:0,sp:0,pt:-.3,t:time});}
 else{const a=time*.18,c=_v.set(0,2.6,-3).applyQuaternion(ship.quaternion).add(ship.position);const R0=shipModel?Math.max(30,shipModel.userData.box.getSize(_v3).length()*.95):30;if(shipModel)shipModel.userData.box.getCenter(c).applyQuaternion(ship.quaternion).add(ship.position);sCam.position.copy(c).add(_v2.set(Math.sin(a)*R0,R0*.27,Math.cos(a)*R0).applyQuaternion(ship.quaternion));sCam.far=R0*6;sCam.updateProjectionMatrix();sCam.up.set(0,1,0).applyQuaternion(ship.quaternion);sCam.lookAt(c);}
 renderer.setScissorTest(true);renderer.setScissor(x,H-y-h,w,h);renderer.setViewport(x,H-y-h,w,h);renderer.setClearColor(0x0d1119,1);renderer.clear();
 if(panelOpen==='wardrobe')renderer.render(wScene,wCam);else{const sv=ship.visible;ship.visible=true;sCam.layers.set(0);sCam.layers.enable(shipModel?HULL_L:CABIN_L);renderer.render(scene,sCam);ship.visible=sv;}
 renderer.setScissorTest(false);renderer.setViewport(0,0,W,H);renderer.setClearColor(0,1);}

/* ---------- the shared ship ---------- */
let nearConsole=false,nearAirlock=false,nearWard=false,nearPush=null;
const myIdS=()=>myId||'';
function remotePilot(){for(const r of remote.values())if(r.d.pi&&r.d.g===SH.g)return r;return null;}
function shipAuthIdle(){return!remotePilot()&&(SH.by===myIdS()||SH.by===''||!remote.has(SH.by));}
function bumpShip(){SH.ver++;SH.by=myIdS();lastPres='';}
function setHatch(v){if(hatchTo===v)return;hatchTo=v;SH.hatch=v;bumpShip();sfx.hatch();sfx.hiss();}
function takeControls(){if(busy||!aboardNow())return;if(SH.br&&world!=='orbit'){engDown();return;}const rp=remotePilot();if(rp){toast(`${rp.d.n} is flying the ship right now.`);return;}
 closeMenu();closePanels();
 piloting=true;pl.yaw=0;pl.pitch=0;pl.p.copy(SEAT);if(shipXf)fromShipP(pl.p);pl.v.set(0,0,0);steerX=steerY=0;sfx.beep();padKey='';renderPad();bumpShip();
 if(world==='orbit'){if(hatchTo>0||hatchP>0)setHatch(0);
  toast(TOUCH?'Drag the right side to steer. Left stick: up for thrust, sideways to roll. Hold Boost for super speed.':'Mouse steers · W/S thrust · A/D roll · hold Shift for super speed · E to leave the seat',8000);return;}
 const out=[...remote.values()].filter(r=>r.d.g===gal&&r.d.w===world&&!r.d.ab).map(r=>r.d.n);
 if(out.length)toast(`${out.join(' and ')} ${out.length>1?'are':'is'} still outside and will be left behind!`,5000);
 transit({g:gal,at:'orbit'},'launch');}
function leaveSeat(){if(!piloting)return;piloting=false;pl.p.set(-1.2,1.7,-4.6);if(shipXf)fromShipP(pl.p);pl.v.set(0,0,0);pl.yaw=0;padKey='';renderPad();bumpShip();toast('You left the pilot seat. The ship holds its position.');}
function toggleAirlock(){if(busy)return;if(hatchTo===0&&world==='orbit'&&(remotePilot()||piloting)){toast('The ship is flying. The airlock stays shut.');return;}
 setHatch(hatchTo>0?0:1);
 toast(hatchTo?(world==='orbit'?'Airlock open. Float outside, but if the ship flies off you stay out here!':'Hatch open.'):'Hatch closing.');}
function land(){if(!piloting||!nearPlanet||nearDist>.9)return;travel(nearPlanet,'land');}
function push(r){const d=_v.copy(r.av.g.position).sub(pl.p);d.y=G?.25:d.y;d.normalize();if(world==='orbit')toGlobalD(d);netEvent({k:'p',t:r.id,kd:[r3(d.x),r3(d.y),r3(d.z)]});sfx.push();toast(`You pushed ${r.d.n}`);}
function use(){if(ko)return;if(piloting){if(nearPlanet&&nearDist<.9)land();else leaveSeat();return;}
 if(drv){if(drv.fly)scoutUse();else exitVeh();return;}
 if(nearConsole)openMenu();else if(nearWard)openPanel('wardrobe');else if(nearAirlock)toggleAirlock();else if(nearPush)push(nearPush);else if(nearScout)enterScout();else if(nearVeh)enterVeh(nearVeh);}
const engDown=()=>{if(!SH.br)return false;toast(`The engines are broken. Find the repair kit and spare parts in the cabin (${engNeed()}), then fix an engine from outside.`,5000);return true;};
function travel(k,how){if(busy||!aboardNow()&&!piloting)return toast('You need to be aboard the ship.');if(engDown())return;if(k===world&&SH.g===gal)return;transit({g:gal,at:k},how||(world==='orbit'?'auto':'hop'));}
function warpTo(gi){if(busy||!aboardNow()||engDown())return;transit({g:gi,at:'orbit'},'warp');}
function goToFriend(r){if(busy||!aboardNow())return toast('Get aboard the ship first.');if(engDown())return;const d=r.d,dst={g:d.g,at:d.w};if(d.w==='orbit')dst.near=new V3(...d.p);transit(dst,'friend');}
function shipIntoBH(){if(busy)return;const ng=(SH.g+1)%GALS.length;
 if(piloting||aboardNow()){transit({g:ng,at:'orbit'},'bh');return;}
 const pg=SH.g,pa=SH.at;SH.g=ng;SH.at='orbit';placeShipNear(GALS[ng].arr);bumpShip();shipLocChanged(pg,pa);toast('Your empty ship drifted into the black hole!',5000);}
function placeShipAt(gp){const up=_v2.set(0,1,0);SHIP.p.copy(gp).add(_v.set(rnd(-1,1),rnd(-.3,.3),rnd(-1,1)).normalize().multiplyScalar(45));_m4.lookAt(SHIP.p,gp,up);SHIP.q.setFromRotationMatrix(_m4);
 // turn so the airlock (at the back) faces the friend
 SHIP.q.multiply(_q.setFromAxisAngle(up,PI));SHIP.v.set(0,0,0);SHIP.w.set(0,0,0);SHIP.tp.copy(SHIP.p);SHIP.tq.copy(SHIP.q);}
function callShip(){if(!canCall())return;closeMenu();const pg=SH.g,pa=SH.at;SH.g=gal;SH.at=world;
 if(world==='orbit'){toGlobal(_v3.copy(pl.p));placeShipAt(_v3);}
 bumpShip();sfx.chime();shipLocChanged(pg,pa);}
// what to show when the ship comes or goes while I'm not aboard
function shipLocChanged(pg,pa){const was=pg===gal&&pa===world,now=shipHereNow();
 if(was&&onboard&&!now)return;
 if(was&&!now){if(world!=='orbit'){shipAnim={up:1,t:0,y:0};refreshShip();sfx.rumble(5);toast(`The ship took off without you. You’re stranded on ${dest(world).name}!`,6000);}else{refreshShip();toast('The ship flew away. You’re floating alone out here!',6000);}}
 else if(!was&&now){if(world!=='orbit'){shipAnim={up:0,t:0,y:260};refreshShip();sfx.rumble(6);toast('Your ship is coming in to land!',5000);}else{refreshShip();sfx.chime();toast('Your ship is here. Float back in through the airlock.',6000);}}}
function updShipAnim(dt){if(!shipAnim)return;const a=shipAnim;a.t+=dt;
 if(a.up){a.y=4*a.t*a.t;if(a.t>9){shipAnim=null;refreshShip();}}
 else{a.y=260*(1-sm(0,7,a.t));if(a.t>7.2){shipAnim=null;refreshShip();onboard=false;if(Math.abs(pl.p.x)<8&&Math.abs(pl.p.z)<13&&pl.p.y<8){pl.p.set(0,cfg.at(0,15),15);toast('Touchdown! The ship landed right next to you.');}else toast('Your ship has landed. Head back to the landing site.');}}}

/* ---------- travel: everyone aboard comes along ---------- */
async function transit(dst,how,rider){
 if(busy)return;busy=true;closeMenu();closePanels();sfx.beep();
 const toOrbit=dst.at==='orbit',toGal=dst.g!==gal,wasPilot=piloting,d=dest(dst.at),G2=GALS[dst.g];
 if(piloting&&!toOrbit){piloting=false;pl.p.set(-1.2,1.7,-4.6);if(shipXf)fromShipP(pl.p);}
 if(!piloting){const lp=lpos();if(lp.z>7.1){lp.z=7.1;pl.p.copy(lp);if(shipXf)fromShipP(pl.p);}}
 if(!rider&&(hatchTo>0||hatchP>0)){setHatch(0);toast('Sealing the hatch');await wait(1500);}else if(rider&&hatchP>0)await wait(1000);
 toast(how==='bh'?'The black hole has the ship!':toGal?`Warp drive engaged: ${G2.name} galaxy`:how==='ride'?(toOrbit?'Lifting off':`Heading for ${d.name}`):how==='land'?`Entering the sky of ${d.name}`:how==='friend'?'Autopilot set for your crewmate':toOrbit?'Lifting off':world==='orbit'?`Autopilot set for ${d.name}`:`Lifting off for ${d.name}`);
 sfx.rumble(3.6);shakeTo=.035;if(toGal)sfx.warp();
 await wait(1000);
 $('fadeTxt').textContent=toGal?(how==='bh'?`Thrown out into the ${G2.name} galaxy`:`Warping to the ${G2.name} galaxy`):toOrbit?'Climbing to orbit':`Descending to ${d.name}`;
 $('fade').classList.toggle('warp',toGal);$('fade').style.opacity=1;await wait(1300);
 if(toGal){gal=dst.g;loadGalaxy(gal);}
 if(!rider){const fromAt=world;SH.g=dst.g;SH.at=dst.at;SH.hatch=0;hatchTo=0;
  if(toOrbit){if(dst.near)placeShipAt(dst.near);else if(toGal)placeShipNear(GALS[dst.g].arr);else if(fromAt!=='orbit')placeShipNear(fromAt);else if(!SHIP.tset)placeShipNear(orbitOf);}
  bumpShip();}
 if(world!=='orbit')orbitOf=world;else if(dst.at!=='orbit')orbitOf=dst.at;
 clearBolts();att=true;onboard=true;setWorld(dst.at);
 if(wasPilot&&toOrbit){piloting=true;pl.p.copy(SEAT);}
 await wait(800);shakeTo=0;$('fade').style.opacity=0;await wait(900);$('fade').classList.remove('warp');
 if(!toOrbit){sfx.thud();shake=.07;toast(`Touchdown on ${d.name}. Gravity ${d.g} m/s²`);await wait(1300);if(!rider&&SH.at===dst.at){setHatch(1);}await wait(1500);toast('Hatch open. Walk down the ramp to explore.');}
 else if(toGal)toast(`Welcome to the ${G2.name} galaxy. ${G2.planets.length} worlds orbit ${G2.star}.`,6000);
 else if(!piloting)toast(TOUCH?'In space. Tap Use at the console to fly, or open the airlock at the back.':'In space. Press E at the console to fly, or at the airlock to go outside.',6000);
 busy=false;padKey='';renderPad();}
// falling into a black hole on your own: you come out alone in the next galaxy
async function meIntoBH(){if(busy)return;busy=true;const gi=(gal+1)%GALS.length,G2=GALS[gi];sfx.warp();releaseInputs();
 $('fade').classList.add('warp');$('fadeTxt').textContent='Falling through the black hole…';$('fade').style.opacity=1;await wait(1500);
 gal=gi;loadGalaxy(gi);const P=PLAN[G2.arr],dir=_v.set(rnd(-1,1),rnd(-.3,.3),rnd(-1,1)).normalize();
 REF.p.copy(P.p).addScaledVector(dir,P.r*2.2);_m4.lookAt(REF.p,P.p,_v2.set(0,1,0));REF.q.setFromRotationMatrix(_m4);
 att=false;onboard=false;piloting=false;pl.p.set(0,0,0);pl.v.set(0,0,0);pl.yaw=0;pl.pitch=0;clearBolts();setWorld('orbit');
 $('fadeTxt').textContent=`You came out in the ${G2.name} galaxy`;await wait(1600);$('fade').style.opacity=0;await wait(900);$('fade').classList.remove('warp');busy=false;
 toast(`Stranded in the ${G2.name} galaxy! Your ship is ${shipWhere()}.${canCall()?' Open Navigate to call it.':''}`,8000);busy=false;}

/* ---------- input ---------- */
let locked=false;
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;if(!locked)btn.fire=false;});
function lockMouse(){if(TOUCH||locked||panelOpen)return;try{const r=canvas.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch(_){}}
function turn(dx,dy){if(PHO.on){PHO.yaw-=dx;PHO.pitch=cl(PHO.pitch-dy,-1.5,1.5);return;}if(drv&&drv.fly&&world==='orbit'){scSX+=dx*6;scSY+=dy*6;return;}if(drv){pl.yaw-=dx;pl.pitch=cl(pl.pitch-dy,-1.2,.9);return;}if(piloting){steerX+=dx*6;steerY+=dy*6;return;}pl.yaw-=dx;pl.pitch=cl(pl.pitch-dy,-1.5,1.5);}
const joyEl=$('joy'),knob=$('knob');
canvas.addEventListener('pointerdown',e=>{if(!started||menuOpen)return;
 if(panelOpen){if(panelOpen==='wardrobe'){look.id=e.pointerId;look.lx=e.clientX;}return;}
 if(e.pointerType==='mouse'){lockMouse();look.id=e.pointerId;look.lx=e.clientX;look.ly=e.clientY;return;}
 e.preventDefault();try{canvas.setPointerCapture(e.pointerId);}catch(_){}
 if(e.clientX<innerWidth*.45&&joy.id===null){joy.id=e.pointerId;joy.x0=e.clientX;joy.y0=e.clientY;joyEl.style.left=e.clientX+'px';joyEl.style.top=e.clientY+'px';joyEl.style.display='block';knob.style.transform='';}
 else if(look.id===null){look.id=e.pointerId;look.lx=e.clientX;look.ly=e.clientY;}});
canvas.addEventListener('pointermove',e=>{
 if(panelOpen){if(look.id===e.pointerId&&wAv){wYaw+=(e.clientX-look.lx)*.01;look.lx=e.clientX;}return;}
 if(e.pointerType==='mouse'){if(locked)turn(e.movementX*.0022,e.movementY*.0022);else if(look.id===e.pointerId&&e.buttons){turn((e.clientX-look.lx)*.0045,(e.clientY-look.ly)*.0045);look.lx=e.clientX;look.ly=e.clientY;}return;}
 if(e.pointerId===joy.id){let dx=e.clientX-joy.x0,dy=e.clientY-joy.y0;const l=Math.hypot(dx,dy),m=55;if(l>m){dx*=m/l;dy*=m/l;}const q=l<6?0:1;joy.x=dx/m*q;joy.y=-dy/m*q;knob.style.transform=`translate(${dx}px,${dy}px)`;}
 else if(e.pointerId===look.id){turn((e.clientX-look.lx)*.0062,(e.clientY-look.ly)*.0062);look.lx=e.clientX;look.ly=e.clientY;}});
function endP(e){if(e.pointerId===joy.id){joy.id=null;joy.x=joy.y=0;joyEl.style.display='none';}if(e.pointerId===look.id)look.id=null;}
canvas.addEventListener('pointerup',endP);canvas.addEventListener('pointercancel',endP);
document.addEventListener('contextmenu',e=>e.preventDefault());
function hold(id,key,tap){const b=$(id),on=e=>{e.preventDefault();if(tap&&tap())return;btn[key]=true;b.style.transform='scale(.93)';if(key==='fire')fire();},off=()=>{btn[key]=false;b.style.transform='';};b.addEventListener('pointerdown',on);['pointerup','pointercancel','pointerleave'].forEach(t=>b.addEventListener(t,off));}
hold('bJump','jump');hold('bDown','down',()=>{if(piloting){leaveSeat();return true;}return crouchTap();});hold('bFire','fire');
$('bUse').addEventListener('click',use);{const b=$('bUse');b.addEventListener('pointerdown',()=>{btn.use=true;});['pointerup','pointercancel','pointerleave'].forEach(t=>b.addEventListener(t,()=>{btn.use=false;}));}
$('bLight').addEventListener('click',e=>{e.currentTarget.blur();if(piloting||drv)viewToggle();else toggleTorch();});
function toggleTorch(){torchMode=torchMode===1?2:torchMode===2?1:(torch.intensity>0?2:1);toast(torchMode===1?'Helmet light on':'Helmet light off',1400);sfx.beep();}
addEventListener('keydown',e=>{
 if(e.target&&e.target.tagName==='INPUT'&&e.target.type!=='range')return;
 {const o=overTop();if(o){if(e.code==='Escape')overClose(o);return;}}
 if(menuOpen){if(e.code==='Escape'||e.code==='KeyM')closeMenu();return;}
 if(panelOpen){if(e.code==='Escape'||e.code==='KeyE')closePanels();return;}
 if(!started)return;
 K[e.code]=true;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
 if(e.repeat)return;
 if(e.code==='KeyE'||e.code==='Enter')use();
 if(e.code==='KeyM')openNav();
 if(e.code==='KeyQ')wave();
 if(e.code==='KeyC')crouchTap();
 if(e.code==='KeyF')toggleTorch();
 if(e.code==='KeyL')land();});
addEventListener('keyup',e=>{K[e.code]=false;});
addEventListener('blur',releaseInputs);

/* ---------- start screen ---------- */
let callSign='';try{callSign=localStorage.getItem('astro.name')||'';}catch(_){}
$('cs').value=callSign;
function startGame(){callSign=($('cs').value||'').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯]/g,'').trim().slice(0,18);try{localStorage.setItem('astro.name',callSign);localStorage.setItem('astro.style',stStr(myStyle));}catch(_){}
 started=true;document.documentElement.classList.remove('pre');$('start').hidden=true;aInit();lockMouse();pl.yaw=0;pl.pitch=0;canvas.focus();renderCrew();
 toast(TOUCH?'Float to the glowing console at the front and tap Use to fly.':'Float to the glowing console at the front and press E to fly. Click to fire.',7000);}
$('go').onclick=e=>{e.currentTarget.blur();startGame();};
// back to the main menu: play solo, host, join a code, or change options
function showMainMenu(msg){playT=0;photoClose();galClose();if(piloting)leaveSeat();evStop();evNext=90+Math.random()*60;if(chatOpen)chatShow(false);if(drv)exitVeh(true);releaseInputs();closeMenu();closePanels();if(document.pointerLockElement)document.exitPointerLock();
 started=false;document.documentElement.classList.add('pre');$('start').hidden=false;storyStop();wvStop();rdStop();while(relays.length)dropRelay(relays[0]);cardT=0;$('card').classList.remove('on');setObj(null);stTitle();carChip();$('codeIn').value='';lockStart(false);setMsg(msg||'');renderCrew();sfx.beep();}
$('host').onclick=e=>{e.currentTarget.blur();netHost();};
$('joinB').onclick=e=>{e.currentTarget.blur();const c=($('codeIn').value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(c.length!==4){$('mpMsg').textContent='Codes have 4 letters or numbers, like K7Q4.';$('codeIn').focus();return;}netJoin(c);};
$('codeIn').addEventListener('keydown',e=>{if(e.key==='Enter')$('joinB').click();});
$('codeIn').addEventListener('input',e=>{const t=e.currentTarget,v=t.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);if(t.value!==v)t.value=v;});

/* ---------- samples ---------- */
const SAMP_N=6,SPAL=[0x9fd8ff,0x7ff0ff,0xffd24a,0xff6bd6,0x7dff9a,0xff9a5a,0xc8a0ff,0x5affd8];
// every game starts from zero, and the whole crew shares one collection
let got={},samples=[],sampT=0,myFinds=0;
try{localStorage.removeItem('astro.samples');}catch(_){}
const SM_CH='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const SAMP_TOTAL=LANDABLE.length*SAMP_N;
const totalSamples=()=>LANDABLE.reduce((a,k)=>a+(Array.isArray(got[k])?got[k].length:0),0);
const smStr=()=>LANDABLE.map(k=>SM_CH[(got[k]||[]).reduce((m,i)=>m|1<<i,0)]).join('');
function dropSample(s){s.gone=1;env.remove(s.m,s.gl);s.m.geometry.dispose();s.m.material.dispose();s.gl.material.dispose();}
// add whatever a crewmate has that I don't; returns how many were new to me
function mergeSamples(str){let added=0;LANDABLE.forEach((k,j)=>{const m=SM_CH.indexOf(str[j]);if(m<=0)return;const have=got[k]||(got[k]=[]);
  for(let i=0;i<SAMP_N;i++)if(m>>i&1&&!have.includes(i)){have.push(i);added++;if(k===world){const s=samples.find(s=>s.i===i&&!s.gone);if(s)dropSample(s);}}});
 if(added)sampT=0;return added;}
const teamWord=()=>netMode&&remote.size?'Team':'Samples';
function placeSamples(k){samples=[];if(!PLAN[k])return;const r=rng(k.length*977+k.charCodeAt(0)+5),have=new Set(got[k]||[]),col=SPAL[LANDABLE.indexOf(k)%SPAL.length];
 for(let i=0;i<SAMP_N;i++){let x,z,y,t=0;do{const a=r()*6.283,d=cfg.station?18+r()*60:40+r()*260;x=Math.cos(a)*d;z=Math.sin(a)*d;y=cfg.at(x,z)+1;t++;}while(cfg.sea!=null&&y<cfg.sea+1.5&&t<40);if(have.has(i))continue;
  const m=new THREE.Mesh(new THREE.OctahedronGeometry(.32,0),std(col,{emissive:col,emissiveIntensity:.9,roughness:.2,flatShading:true}));m.position.set(x,y,z);m.scale.y=1.7;m.castShadow=true;env.add(m);
  const gl=glowSprite(col,.8,3);gl.position.set(x,y,z);env.add(gl);
  samples.push({i,m,gl,x,y,z});}}
function updSamples(dt){
 let near=null,nd=1e9;const pr=pullR();
 for(const s of samples){s.m.rotation.y+=dt*1.4;const b=Math.sin(time*2+s.i)*.15;s.m.position.y=s.y+b;s.gl.position.y=s.y+b;s.gl.material.opacity=.55+.3*Math.sin(time*3+s.i);
  const dx=s.x-pl.p.x,dz=s.z-pl.p.z,d=Math.hypot(dx,dz);
  if(pr&&started&&!ko&&d<pr&&d>.4){const q=Math.min(1,dt*7/d);s.x-=dx*q;s.z-=dz*q;s.y+=(pl.p.y+.9-s.y)*Math.min(1,dt*5);s.m.position.x=s.gl.position.x=s.x;s.m.position.z=s.gl.position.z=s.z;}
  if(started&&!ko&&d<1.4&&Math.abs(pl.p.y+.9-s.y)<2.2){dropSample(s);(got[world]=got[world]||[]).push(s.i);myFinds++;lastPres='';sfx.chime();gain(12,8);bump('samp');
   const n=got[world].length,tot=`${netMode&&remote.size?'Team total':'Total'} ${totalSamples()} of ${SAMP_TOTAL}`;toast(n>=SAMP_N?`Every sample on ${dest(world).name} collected. ${tot}.`:`Sample collected: ${n} of ${SAMP_N} on ${dest(world).name} · ${tot}`);continue;}
  if(d<nd){nd=d;near=s;}}
 samples=samples.filter(s=>!s.gone);
 if((sampT-=dt)>0)return;sampT=.15;
 const el=$('samp'),t=$('sampT');$('tod').textContent=todText();
 $('shipAt').textContent=!started||aboardNow()||piloting?'':shipHereNow()&&!shipAnim?`Your ship · ${fmtD(world==='orbit'?farCam.position.distanceTo(SHIP.p):Math.hypot(pl.p.x,pl.p.z))} away`:`Your ship is ${shipWhere()}`;
 if(!started){el.style.display='none';return;}el.style.display='';
 if(!PLAN[world]){t.textContent=`${teamWord()==='Team'?'Team samples':'Samples'} ${totalSamples()} of ${SAMP_TOTAL}`;el.firstChild.style.display='none';return;}
 const have=(got[world]||[]).length;el.firstChild.style.display=near?'':'none';
 if(near){const dx=near.x-pl.p.x,dz=near.z-pl.p.z,cy=Math.cos(pl.yaw),sy=Math.sin(pl.yaw),ang=Math.atan2(dx*cy-dz*sy,-dx*sy-dz*cy);el.firstChild.style.transform=`rotate(${ang}rad)`;t.textContent=`Samples ${have}/${SAMP_N} here · ${teamWord()==='Team'?'team ':''}${totalSamples()}/${SAMP_TOTAL} · nearest ${Math.round(nd)} m`;}
 else t.textContent=`All ${SAMP_N} samples here collected · ${teamWord()==='Team'?'team ':''}${totalSamples()}/${SAMP_TOTAL}`;}

/* ---------- graphics setting ---------- */
// automatic quality: the pixel budget comes from the graphics level, then the render resolution follows the frame rate
// (and shadows go last), so play stays smooth on mid-range GPUs
let aqScale=1,aqN=0,aqT=0,aqNoShadow=false;
const basePR=()=>Math.max(.55,Math.min(DPR,Math.sqrt(Q.pix/(innerWidth*innerHeight))));
function applyPR(){renderer.setPixelRatio(basePR()*aqScale);resize();}
addEventListener('resize',()=>applyPR());
function autoQuality(rdt){if(rdt>.25||rdt<=0)return;aqT+=rdt;aqN++;if(aqT<2.5)return;const fps=aqN/aqT;aqT=0;aqN=0;if(!started||busy||document.hidden)return;
 let ch=false;if(fps<47&&aqScale>.6){aqScale=Math.max(.6,aqScale-.1);ch=true;}else if(fps>57&&aqScale<1){aqScale=Math.min(1,aqScale+.05);ch=true;}
 if(fps<36&&aqScale<=.6&&sunL.castShadow){sunL.castShadow=false;aqNoShadow=true;}if(ch)applyPR();}
function setShadowSize(n){if(!n)return;sunL.shadow.mapSize.set(n,n);if(sunL.shadow.map){sunL.shadow.map.dispose();sunL.shadow.map=null;}}
function applyGfx(){sunL.castShadow=Q.shadow>0&&!aqNoShadow;setShadowSize(Q.shadow);aqScale=1;applyPR();$('gfx').textContent=Q.name;}
$('gfx').onclick=()=>{const L=['low','med','high'],nx=L[(L.indexOf(Q.lvl)+1)%3];Q=QSET[nx];Q.lvl=nx;aqNoShadow=false;try{localStorage.setItem('astro.q',nx);}catch(_){}applyGfx();
 toast(`Graphics: ${Q.name}${nx===QUAL.auto?' (recommended for this device)':''}. Trees and rocks change on the next world you visit.`,3500);};
for(const k in QSET)QSET[k].lvl=k;applyGfx();

/* ---------- labels and flight readout ---------- */
const labels={};
function buildLabels(){const L=$('labels');L.textContent='';for(const k in labels)delete labels[k];
 for(const k of Object.keys(SYS).concat(['bh','ship'])){const d=document.createElement('div');d.className='plab'+(k==='bh'?' bh':k==='ship'?' sh':'');L.appendChild(d);labels[k]=d;}}
const _pv=new V3();
const labQ=[];
function placeLab(el,p,cam,txt,pri){_pv.copy(p).project(cam);const vis=_pv.z<1&&Math.abs(_pv.x)<1.05&&Math.abs(_pv.y)<1.05;el.style.display=vis?'':'none';if(!vis)return;el.style.transform=`translate(${(_pv.x*.5+.5)*innerWidth}px,${(-_pv.y*.5+.5)*innerHeight}px)`;el.textContent=txt;labQ.push({el,x:(_pv.x*.5+.5)*innerWidth,y:(-_pv.y*.5+.5)*innerHeight,w:txt.length*6.6+20,d:pri?-1:cam.position.distanceTo(p)});}
function tidyLabs(){labQ.sort((a,b)=>a.d-b.d);const kept=[];for(const l of labQ){if(kept.some(k=>Math.abs(k.y-l.y)<17&&l.x<k.x+k.w&&k.x<l.x+l.w))l.el.style.display='none';else kept.push(l);}labQ.length=0;}
function updLabels(){const ins=inside(),sp=world==='orbit',show=started&&!menuOpen&&!panelOpen&&(piloting||!ins);$('labels').hidden=!show;
 if(show){const cp=farCam.position;
  for(const k in SYS){const P=SYS[k],el=labels[k];if(!sp){el.style.display='none';continue;}placeLab(el,P.p,farCam,`${P.name} · ${fmtD(cp.distanceTo(P.p)-P.r)}`);}
  if(sp)placeLab(labels.bh,BH.p,farCam,`Black hole · ${fmtD(cp.distanceTo(BH.p))}`);else labels.bh.style.display='none';
  const sh=labels.ship;if(!piloting&&!ins&&shipVis&&!shipAnim){if(sp)placeLab(sh,SHIP.p,farCam,`Your ship · ${fmtD(cp.distanceTo(SHIP.p))}`,1);else placeLab(sh,_v3.set(0,5.5,0),camera,`Your ship · ${fmtD(Math.hypot(pl.p.x,pl.p.z))}`);}else sh.style.display='none';tidyLabs();}
 const f=$('flight');f.hidden=!(started&&piloting);
 if(piloting){const sp2=SHIP.v.length(),P=SYS[nearPlanet],bd=SHIP.p.distanceTo(BH.p);$('fSpd').textContent=fmtSpd(sp2)+(supOn?' · SUPER SPEED':'');
  $('fNear').textContent=SH.br?'ENGINES OFFLINE · fix them from outside':bd<12000?`Black hole ${fmtD(bd)} · pull ${Math.round(BH.GM/(bd*bd)*10)/10} m/s²`:P?(nearDist<.9?(TOUCH?`Tap Land to land on ${P.name}`:`Press L to land on ${P.name}`):`Nearest: ${P.name}. Fly close to land.`):'';}}
/* ---------- game controllers: any controller the browser reports in the standard layout (Xbox, PlayStation, Switch Pro, most Android pads) ---------- */
// Left stick moves (drives, flies), right stick looks (steers in space), RT fires, A jump/up, B down, X use, Y navigate,
// LB/RB or D-pad left/right change weapon, LT aims (boosts while flying or driving), View picks a weapon, Menu navigates, D-pad up waves, R3 light or camera.
// In menus: D-pad or left stick moves between buttons, A presses, B closes.
// the last time the player did anything, for removing idle players from a game
let lastAct=performance.now();
for(const t of['keydown','pointerdown','wheel','touchstart'])addEventListener(t,()=>{lastAct=performance.now();},{passive:true,capture:true});
addEventListener('pointermove',e=>{if(e.movementX||e.movementY||e.pointerType!=='mouse')lastAct=performance.now();},{passive:true,capture:true});
let gpOn=false,gpPrev=[],gpStick=false,gpNavT=0,gpHeld={};
const GP_DZ=.17,gpAx=v=>Math.abs(v)<GP_DZ?0:Math.sign(v)*(Math.abs(v)-GP_DZ)/(1-GP_DZ);
const GP_KEYS='Controller: left stick move · right stick look · RT fire · A jump / up · B crouch / down · X use · Y navigate · LB RB or View weapons · LT aim / boost · D-pad up wave · R3 light or camera';
addEventListener('gamepadconnected',e=>{toast(`Controller connected${started?'':'. Press A to start'}.`,4000);});
addEventListener('gamepaddisconnected',()=>{if(!gpOn)return;gpOn=false;gpHeld={};releaseInputs();document.documentElement.classList.remove('gp');toast('Controller disconnected',2500);});
function gpDialog(){{const o=overTop();if(o)return $(o);}if(perkL.length)return $('perks');if(hbOpen)return $('hotbar');if(menuOpen)return $('menu');if(panelOpen)return $(panelOpen);if(!started)return $('start');return null;}
function gpFocusables(d){return[...d.querySelectorAll('button,input,select,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.offsetParent!==null&&!el.closest('[hidden]'));}
function gpMove(d,step){const L=gpFocusables(d);if(!L.length)return;let i=L.indexOf(document.activeElement);i=i<0?(step>0?0:L.length-1):(i+step+L.length)%L.length;L[i].focus({preventScroll:false});L[i].scrollIntoView({block:'nearest'});}
function gpClose(){const o=overTop();if(o){overClose(o);return;}if(perkL.length){perksShow(false);return;}if(hbOpen)hbShow(false);else if(menuOpen)closeMenu();else if(panelOpen)closePanels();}
function gpKey(code){dispatchEvent(new KeyboardEvent('keydown',{code}));dispatchEvent(new KeyboardEvent('keyup',{code}));}
function updGamepad(dt){
 const pads=navigator.getGamepads?navigator.getGamepads():[];let gp=null;for(const p of pads)if(p&&p.connected&&p.buttons.length>=12){gp=p;break;}
 if(!gp)return;
 const B=gp.buttons.map(b=>b.pressed||b.value>.5),A=gp.axes,dn=i=>B[i]&&!gpPrev[i],up=i=>!B[i]&&gpPrev[i];
 const lx=gpAx(A[0]||0),ly=gpAx(A[1]||0),rx=gpAx(A[2]||0),ry=gpAx(A[3]||0);
 const any=B.some(Boolean)||lx||ly||rx||ry;
 if(any)lastAct=performance.now();
 if(any&&!gpOn){gpOn=true;document.documentElement.classList.add('gp');$('keys').textContent=GP_KEYS;}
 const d=gpDialog();
 if(d){// menus: move between buttons, A presses, B closes
  for(const k in gpHeld)if(gpHeld[k]){gpHeld[k]=false;if(k==='fire')btn.fire=false;else if(k==='jump')btn.jump=false;else if(k==='down')btn.down=false;else if(k==='run'){K.ShiftLeft=false;aimPad=false;}}
  if(gpStick){gpStick=false;if(joy.id===null){joy.x=joy.y=0;}}
  gpNavT-=dt;const sv=Math.abs(ly)>.5?Math.sign(ly):Math.abs(lx)>.5?Math.sign(lx):0;
  if(dn(12)||dn(14))gpMove(d,-1);else if(dn(13)||dn(15))gpMove(d,1);else if(sv&&gpNavT<=0){gpMove(d,sv);gpNavT=.22;}else if(!sv)gpNavT=0;
  if(dn(0)){const a=document.activeElement;if(a&&d.contains(a)&&a.tagName!=='INPUT')a.click();else if(!started&&!$('go').disabled)$('go').click();else gpMove(d,1);}
  if(dn(1)||(menuOpen&&(dn(3)||dn(9)))||(hbOpen&&dn(8)))gpClose();
  if(panelOpen==='wardrobe'&&rx&&typeof wYaw!=='undefined')wYaw+=rx*dt*2.4;
  gpPrev=B;return;}
 if(!started){gpPrev=B;return;}
 // moving: the stick stands in for the on-screen joystick
 if(joy.id===null){if(lx||ly){joy.x=lx;joy.y=-ly;gpStick=true;}else if(gpStick){joy.x=joy.y=0;gpStick=false;}}
 // looking: a curve so small movements aim finely
 if(rx||ry){const c=v=>v*Math.abs(v)*.6+v*.4;turn(c(rx)*dt*2.9,c(ry)*dt*2.1);}
 const hold=(i,k,set)=>{if(B[i]!==!!gpHeld[k]){gpHeld[k]=B[i];set(B[i]);}};
 hold(0,'jump',v=>btn.jump=v);hold(2,'use',v=>btn.use=v);hold(1,'down',v=>{if(v&&crouchTap())return;btn.down=v;});hold(6,'run',v=>{if(!v){K.ShiftLeft=false;aimPad=false;}else if(piloting||drv)K.ShiftLeft=true;else aimPad=true;});
 if(PHO.on){if(dn(7))photoTake();if(dn(1)||dn(3)||dn(9))photoClose();gpPrev=B;return;}
 if(dn(7)){btn.fire=true;gpHeld.fire=true;fire();}else if(up(7)&&gpHeld.fire){btn.fire=false;gpHeld.fire=false;}
 if(dn(2))use();
 if(dn(3)||dn(9))openNav();
 if(dn(4)||dn(14))cycleW(-1);if(dn(5)||dn(15))cycleW(1);
 if(dn(8))openPicker();
 if(dn(12)||dn(10))wave();
 if(dn(11)){if(drv||piloting)gpKey('KeyV');else toggleTorch();}
 if(dn(13)){if(drv||piloting)gpKey('KeyV');else toggleTorch();}
 gpPrev=B;}
/* ---------- photo mode: a free camera, your astronaut in the shot, pictures saved to the device ---------- */
const PHO={on:false,pos:new V3(),yaw:0,pitch:0,av:null,shot:false,todI:0};
function photoOpen(){if(!started||busy||ko||menuOpen&&false)return;closeMenu();closePanels();releaseInputs();
 PHO.on=true;PHO.pos.copy(camera.position);const e=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ');PHO.yaw=e.y;PHO.pitch=e.x;
 // you, standing where you are, so you can be in the picture
 if(!drv&&!piloting){if(!PHO.av||PHO.avSt!==stStr(myStyle)+suitVer){if(PHO.av){scene.remove(PHO.av.g);disposeObj(PHO.av.g);}PHO.av=makeAvatar(myStyle,callSign||'Astronaut',true);PHO.avSt=stStr(myStyle)+suitVer;scene.add(PHO.av.g);}
  PHO.av.g.visible=true;PHO.av.g.position.copy(pl.p);PHO.av.g.rotation.set(0,pl.yaw+PI,0);if(shipXf&&inside())PHO.av.g.quaternion.premultiply(SXq);}
 // step back a little so you are in view
 PHO.pos.addScaledVector(_v.set(Math.sin(PHO.yaw),0,Math.cos(PHO.yaw)),3.2).y+=.5;PHO.pitch=Math.min(PHO.pitch,-.14);
 document.documentElement.classList.add('photo');$('photoUI').hidden=false;$('phTime').hidden=!!cfg.space;sfx.beep();
 toast(TOUCH?'Photo mode · left stick moves the camera, drag to look':'Photo mode · WASD fly · mouse look · Space/Shift up and down · click or Enter takes the photo · P exits',4500);}
function photoClose(){if(!PHO.on)return;PHO.on=false;document.documentElement.classList.remove('photo');$('photoUI').hidden=true;$('phView').hidden=true;if(PHO.av)PHO.av.g.visible=false;canvas.focus();}
function updPhoto(dt){if(!PHO.on)return;
 const ix=(K.KeyD||K.ArrowRight?1:0)-(K.KeyA||K.ArrowLeft?1:0)+joy.x,iy=(K.KeyW||K.ArrowUp?1:0)-(K.KeyS||K.ArrowDown?1:0)+joy.y,iu=(K.Space||btn.jump?1:0)-(K.ShiftLeft||K.ShiftRight||btn.down?1:0);
 const sp=(K.ControlLeft?14:5)*dt,cy=Math.cos(PHO.yaw),sy=Math.sin(PHO.yaw),cp=Math.cos(PHO.pitch),spi=Math.sin(PHO.pitch);
 PHO.pos.x+=(-sy*cp*iy+cy*ix)*sp;PHO.pos.y+=(spi*iy+iu)*sp;PHO.pos.z+=(-cy*cp*iy-sy*ix)*sp;
 if(G&&!cfg.space){const gh=groundAt(PHO.pos.x,PHO.pos.z)+.3;if(PHO.pos.y<gh)PHO.pos.y=gh;}
 camera.position.copy(PHO.pos);camera.rotation.set(PHO.pitch,PHO.yaw,0,'YXZ');camera.updateMatrixWorld();
 if(PHO.av&&PHO.av.g.visible)poseAvatar(PHO.av,{ph:0,sp:0,float:!G,pt:0,ko:false,wave:false,t:time,cr:crouch});}
// the picture: rendered sharper for one frame, then saved
function photoTake(){if(!PHO.on)return;PHO.shot=true;}
function photoCapture(){PHO.shot=false;let url='';try{url=renderer.domElement.toDataURL('image/jpeg',.93);}catch(_){}if(!url)return;bump('photo');
 sfx.ping(.6);flash=.25;const name=`astronaut-${new Date().toISOString().replace(/[-:T]/g,'').slice(0,14)}.jpg`;let saved=false;
 try{if(window.AstroNative&&window.AstroNative.savePhoto)saved=window.AstroNative.savePhoto(url.split(',')[1],name);}catch(_){}
 galAdd(url,name);PHO.last={url,name};
 if(document.pointerLockElement)document.exitPointerLock();$('phImg').src=url;$('phView').hidden=false;$('phDl').hidden=saved;
 $('phMsg').textContent=saved?'Saved to your gallery and to Pictures/Astronaut on this tablet.':'Saved to your gallery.';}
$('phDl').onclick=e=>{e.stopPropagation();if(PHO.last)savePic(PHO.last.url,PHO.last.name);};
function photoTime(){const T=[.27,.5,.73,0],N=['Sunrise','Noon','Sunset','Night'];PHO.todI=(PHO.todI+1)%4;tod=T[PHO.todI];toast(N[PHO.todI],1200);}
$('phShot').onclick=e=>{e.currentTarget.blur();photoTake();};$('phExit').onclick=e=>{e.currentTarget.blur();photoClose();};$('phTime').onclick=e=>{e.currentTarget.blur();photoTime();};
$('phView').onclick=e=>{if(e.target.id!=='phImg')$('phView').hidden=true;};$('phBack').onclick=e=>{e.stopPropagation();$('phView').hidden=true;};
$('photoB').onclick=()=>{photoOpen();};
addEventListener('keydown',e=>{if(e.target&&e.target.tagName==='INPUT')return;
 if(PHO.on){if(e.code==='Escape'&&!$('phView').hidden){$('phView').hidden=true;}else if(e.code==='KeyP'||e.code==='Escape'&&!document.pointerLockElement)photoClose();else if(e.code==='Enter'||e.code==='NumpadEnter')photoTake();else if(e.code==='KeyT')photoTime();
  if(!/^(Key[WASD]|Arrow|Space|Shift|Control)/.test(e.code))e.stopImmediatePropagation();return;}
 if(e.code==='KeyP'&&started&&!menuOpen&&!panelOpen&&!e.repeat)photoOpen();},true);
/* ---------- crew chat ---------- */
const CHAT_MAX=100,QUICK=['GG!','Help!','Follow me','Nice shot!','Back to the ship','Found a sample'];
let chatOpen=false,chatLastSent=-9,chatNew=0;
function chatBadge(n){chatNew=n;const b=$('chatN');b.hidden=!n;b.textContent=n>9?'9+':n;$('chatBtn').setAttribute('aria-label',n?`Chat, ${n} new`:'Chat');}
const chatLines=[];
const cleanMsg=s=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g,'').trim().slice(0,CHAT_MAX):'';
// one line in the feed: a name in the crewmate's colour, then what they said. Text only, never markup
function chatAdd(name,msg,col,sys,mine){if(!msg)return;const L=$('chatLog'),row=document.createElement('div');row.className='cl'+(sys?' sys':'');
 if(name){const n=document.createElement('b');n.textContent=name+' ';n.style.color='#'+new THREE.Color(col==null?0xffffff:COLS[col]||col).getHexString();row.appendChild(n);}
 row.appendChild(document.createTextNode(msg));L.appendChild(row);chatLines.push({row,t:performance.now()});while(L.children.length>40){L.removeChild(L.firstChild);chatLines.shift();}
 L.scrollTop=L.scrollHeight;row.classList.add('new');if(!sys&&!chatOpen){sfx.ping(.5);if(!mine)chatBadge(chatNew+1);}}
function chatSend(s){const m=cleanMsg(s);if(!m)return false;if(time-chatLastSent<1.2){toast('Slow down a little',1200);return false;}chatLastSent=time;
 chatAdd(callSign||'Astronaut',m,myStyle.a,false,true);if(netMode)netEvent({k:'chat',m});return true;}
function chatShow(on){if(on&&!netMode){toast('Chat is for crews. Host or join a game to talk to friends.');return;}if(on){hbShow(false);chatBadge(0);}chatOpen=on;$('chatBox').hidden=!on;document.body.classList.toggle('chatting',on);
 if(on){if(document.pointerLockElement)document.exitPointerLock();for(const k in K)K[k]=false;setTimeout(()=>$('chatIn').focus(),30);}else{$('chatIn').blur();}}
// the feed fades lines after a while unless the box is open
function updChat(){const now=performance.now();for(const c of chatLines){const old=now-c.t>12000;c.row.classList.toggle('old',old&&!chatOpen);}}
{const box=$('quick');for(const q of QUICK){const b=document.createElement('button');b.textContent=q;b.onclick=e=>{e.currentTarget.blur();if(chatSend(q))chatShow(false);};box.appendChild(b);}}
$('chatIn').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){if(chatSend($('chatIn').value)){$('chatIn').value='';chatShow(false);}else if(!$('chatIn').value.trim())chatShow(false);}else if(e.key==='Escape')chatShow(false);});
$('chatSend').onclick=()=>{if(chatSend($('chatIn').value)){$('chatIn').value='';chatShow(false);}};
$('chatX').onclick=()=>chatShow(false);
$('chatBtn').onclick=e=>{e.currentTarget.blur();chatShow(!chatOpen);};
addEventListener('keydown',e=>{if(!started||e.target&&e.target.tagName==='INPUT'||e.repeat)return;if((e.code==='KeyT'||e.code==='Slash')&&netMode&&!PHO.on&&!menuOpen&&!panelOpen){e.preventDefault();chatShow(true);}},true);

/* ---------- random special events ---------- */
// the leader (or you, alone) rolls one every few minutes; everyone gets it for the same time
const EVENTS={
 toxic:{name:'Toxic rain',sub:'Get under cover. The rain burns outside the ship.',d:60,col:'#7dff4a'},
 nocd:{name:'No cooldowns',sub:'Every weapon fires as fast as you can pull the trigger.',d:60,col:'#ffb020'},
 lowg:{name:'Low gravity',sub:'Jump higher and fall slower for a minute.',d:60,col:'#6fc6ff'},
 speed:{name:'Speed surge',sub:'Everyone runs twice as fast.',d:45,col:'#ff5a1f'},
 meteor:{name:'Meteor shower',sub:'Rocks are falling from the sky. Keep moving.',d:45,col:'#ff7a3a'},
};
let evCur=null,evEnd=0,evNext=90+Math.random()*60,evG=1,evSpd=1,evDmgT=0,metT=0;
const evActive=k=>evCur===k&&time<evEnd;
function evStart(k,d){const E=EVENTS[k];if(!E)return;evCur=k;evEnd=time+(d||E.d);
 const B=0;banner('Special event',E.name,E.sub,E.col);
 $('evPill').hidden=false;$('evPill').style.setProperty('--ec',E.col);chatAdd('',`${E.name}! ${E.sub}`,null,true);
 sfx.alarmSting();if(k==='toxic')rainFx(true);}
function evStop(){if(!evCur)return;const E=EVENTS[evCur];if(evCur==='toxic')rainFx(false);evCur=null;$('evPill').hidden=true;cdMul=1;evG=1;evSpd=1;chatAdd('',`${E.name} is over.`,null,true);}
function evRoll(){const keys=Object.keys(EVENTS);let k=keys[Math.floor(Math.random()*keys.length)];
 if((k==='toxic'||k==='meteor')&&!G)k=Math.random()<.5?'nocd':'speed';// nothing falls in space
 evStart(k);if(netMode)netEvent({k:'rev',e:k,d:EVENTS[k].d});}
function updEvents(dt){
 const lead=!netMode||(typeof amLeader==='function'&&amLeader());
 if(lead&&!evCur&&started&&!WV.on&&!ST.on&&!RD.on&&(evNext-=dt)<=0){evNext=150+Math.random()*90;evRoll();}
 if(!evCur)return;const left=evEnd-time;if(left<=0){evStop();return;}
 $('evPill').textContent=`${EVENTS[evCur].name} · ${Math.ceil(left)}s`;
 cdMul=evCur==='nocd'?.1:1;evG=evCur==='lowg'&&G?.4:1;evSpd=evCur==='speed'?1.9:1;
 const out=G&&!inside()&&!ko&&started&&!(drv&&drv.fly);
 if(evCur==='toxic'){rainFx(G&&!inside(),dt);if(out&&(evDmgT-=dt)<=0){evDmgT=1;hurt(2,'acid');}}
 if(evCur==='meteor'&&G&&(metT-=dt)<=0){metT=.9+Math.random()*1.2;meteor();}}
// green rain that follows you around, only outdoors
let rain=null;
function rainFx(on,dt){if(!rain&&on){const N=QUAL==='low'?500:1200,g=new THREE.BufferGeometry(),p=new Float32Array(N*6);for(let i=0;i<N;i++){const x=(Math.random()-.5)*40,y=Math.random()*24,z=(Math.random()-.5)*40;p.set([x,y,z,x,y-.7,z],i*6);}
  g.setAttribute('position',new THREE.BufferAttribute(p,3));rain=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x9dff6a,transparent:true,opacity:.55,depthWrite:false}));rain.frustumCulled=false;scene.add(rain);}
 if(!rain)return;rain.visible=!!on;$('toxicTint').classList.toggle('on',!!on);
 if(on){const a=rain.geometry.attributes.position.array,dy=(dt||0)*22;for(let i=1;i<a.length;i+=3){a[i]-=dy;}for(let i=0;i<a.length;i+=6)if(a[i+1]<0){const y=24;a[i+1]=y;a[i+4]=y-.7;}rain.geometry.attributes.position.needsUpdate=true;rain.position.set(pl.p.x,pl.p.y-8,pl.p.z);}}
// a burning rock falls somewhere near you; standing close hurts
const mets=[];
function meteor(){if(inside()&&Math.random()<.6)return;const a=Math.random()*PI*2,r=8+Math.random()*28,x=pl.p.x+Math.cos(a)*r,z=pl.p.z+Math.sin(a)*r,y=groundAt(x,z);if(y<-1e8)return;
 const s=glowSprite(0xff8a3a,1,3.2);s.material.fog=false;scene.add(s);const tr=glowSprite(0xffd080,.7,1.6);s.add(tr);tr.position.set(.4,.9,0);
 mets.push({s,from:new V3(x+18,y+90,z-10),to:new V3(x,y,z),t:0});sfx.whoosh();}
function updMeteors(dt){for(let i=mets.length-1;i>=0;i--){const m=mets[i];m.t+=dt/1.6;m.s.position.lerpVectors(m.from,m.to,Math.min(1,m.t));
  if(m.t>=1){scene.remove(m.s);m.s.material.dispose();mets.splice(i,1);spark(m.to,0xff9a40,6);ring(m.to,new V3(0,.04,0),0xff7a3a);const dd=m.to.distanceTo(pl.p);
   if(dd<26){sfx.boom(cl(1-dd/26,.15,1));shake=Math.max(shake,cl(1-dd/20,0,1)*.07);}if(dd<4.5&&!inside()&&!ko){const kd=pl.p.clone().sub(m.to).setY(1).normalize();hurt(Math.round(34*(1-dd/4.5))+8,'meteor',[kd.x,kd.y,kd.z]);}}}}
/* ---------- gallery: every photo you take, kept on this device ---------- */
const GAL={db:null,mem:[],list:[],cur:-1};
function galDB(){return new Promise(res=>{if(GAL.db)return res(GAL.db);try{const r=indexedDB.open('astro-gallery',1);
 r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('p'))r.result.createObjectStore('p',{keyPath:'id'});};r.onsuccess=()=>res(GAL.db=r.result);r.onerror=()=>res(null);r.onblocked=()=>res(null);}catch(_){res(null);}});}
const galTx=(mode,f)=>galDB().then(db=>db?new Promise(res=>{try{const t=db.transaction('p',mode),s=t.objectStore('p'),q=f(s);t.oncomplete=()=>res(q&&q.result);t.onerror=()=>res(null);}catch(_){res(null);}}):null);
function thumbOf(url){return new Promise(res=>{const im=new Image();im.onload=()=>{const w=320,h=Math.round(w*im.height/im.width),c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);res(c.toDataURL('image/jpeg',.8));};im.onerror=()=>res(url);im.src=url;});}
function placeName(){if(world==='orbit')return`Space · ${GALS[gal].name}`;const P=PLAN[world];return P?P.name:'Somewhere';}
async function galAdd(url,name){const rec={id:Date.now()+'-'+Math.random().toString(36).slice(2,6),t:Date.now(),name,url,thumb:await thumbOf(url),where:placeName()};
 const ok=await galTx('readwrite',s=>s.put(rec));if(ok==null)GAL.mem.push(rec);return rec;}
async function galAll(){const a=(await galTx('readonly',s=>s.getAll()))||[];return a.concat(GAL.mem).sort((x,y)=>y.t-x.t);}
async function galDel(id){GAL.mem=GAL.mem.filter(r=>r.id!==id);await galTx('readwrite',s=>s.delete(id));}
// save a picture to the device: the app's own gallery folder, else a download
function savePic(url,name){let saved=false;try{if(window.AstroNative&&window.AstroNative.savePhoto)saved=window.AstroNative.savePhoto(url.split(',')[1],name);}catch(_){}
 if(!saved){try{const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();}catch(_){}}return saved;}
const fmtDate=t=>{const d=new Date(t);return d.toLocaleDateString(undefined,{day:'numeric',month:'short'})+' · '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});};
async function galOpen(){if(document.pointerLockElement)document.exitPointerLock();releaseInputs&&releaseInputs();$('gallery').hidden=false;GAL.list=await galAll();galGrid();sfx.beep();}
function galClose(){$('gallery').hidden=true;$('galView').hidden=true;}
function galGrid(){const g=$('galGrid');g.textContent='';$('galN').textContent=GAL.list.length===1?'1 photo':`${GAL.list.length} photos`;$('galEmpty').hidden=GAL.list.length>0;
 GAL.list.forEach((r,i)=>{const b=document.createElement('button');b.className='gt';b.setAttribute('aria-label',`Photo from ${r.where}, ${fmtDate(r.t)}`);
  const im=document.createElement('img');im.src=r.thumb;im.alt='';im.loading='lazy';const c=document.createElement('span');c.textContent=r.where;b.append(im,c);b.onclick=()=>galShow(i);g.appendChild(b);});}
function galShow(i){if(!GAL.list.length){$('galView').hidden=true;return;}GAL.cur=(i+GAL.list.length)%GAL.list.length;const r=GAL.list[GAL.cur];
 $('galImg').src=r.url;$('galCap').textContent=`${r.where} · ${fmtDate(r.t)}`;$('galPos').textContent=`${GAL.cur+1} / ${GAL.list.length}`;$('galView').hidden=false;$('galDel').classList.remove('sure');$('galDel').textContent='Delete';}
$('galX').onclick=galClose;$('galBack').onclick=()=>{$('galView').hidden=true;};
$('galPrev').onclick=()=>galShow(GAL.cur-1);$('galNext').onclick=()=>galShow(GAL.cur+1);
$('galSave').onclick=()=>{const r=GAL.list[GAL.cur];if(!r)return;const s=savePic(r.url,r.name);toast(s?'Saved to Pictures/Astronaut':'Downloading the photo',2000);};
$('galDel').onclick=async e=>{const b=e.currentTarget,r=GAL.list[GAL.cur];if(!r)return;if(!b.classList.contains('sure')){b.classList.add('sure');b.textContent='Tap again to delete';return;}
 await galDel(r.id);GAL.list.splice(GAL.cur,1);galGrid();if(GAL.list.length)galShow(Math.min(GAL.cur,GAL.list.length-1));else $('galView').hidden=true;};
for(const id of['galB','galM','phGal'])if($(id))$(id).onclick=e=>{e.stopPropagation();e.currentTarget.blur();if(id==='galB')closeMenu();galOpen();};
addEventListener('keydown',e=>{if($('gallery').hidden)return;if(e.code==='Escape'){$('galView').hidden?galClose():($('galView').hidden=true);}
 else if(!$('galView').hidden&&e.code==='ArrowLeft')galShow(GAL.cur-1);else if(!$('galView').hidden&&e.code==='ArrowRight')galShow(GAL.cur+1);e.stopImmediatePropagation();},true);
// swipe between photos on a tablet
{let sx=null;$('galView').addEventListener('touchstart',e=>{sx=e.touches[0].clientX;},{passive:true});$('galView').addEventListener('touchend',e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx;sx=null;if(Math.abs(dx)>60)galShow(GAL.cur+(dx<0?1:-1));},{passive:true});}
/* ---------- settings, music and feel ---------- */
const SET={mv:.6,sv:.85,sens:1,inv:0,mus:1,assist:1,lock:2};try{Object.assign(SET,JSON.parse(localStorage.getItem('astro.set')||'{}'));}catch(_){}
const saveSet=()=>{try{localStorage.setItem('astro.set',JSON.stringify(SET));}catch(_){}};
const sfxVol=()=>sndOn?.7*SET.sv:0;
function applyVol(){if(mg)mg.gain.value=sfxVol();if(musG)musG.gain.setTargetAtTime(SET.mus?SET.mv*.16:0,ac.currentTime,.4);}
// ambient music: slow pads through a soft delay, a few plucked notes over them. Tense chords during special events
let musG=null,musDly=null,musT=0,musBar=0,musOn=false;
const PROG_CALM=[[57,64,67,71,74],[53,60,64,67,72],[48,55,59,64,67],[55,62,64,67,71]],PROG_TENSE=[[50,57,62,65],[46,53,58,62],[43,50,55,58],[45,52,57,61]];
const mf=n=>440*Math.pow(2,(n-69)/12);
function musInit(){if(musG||!ac)return;musG=ac.createGain();musG.gain.value=0;const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1800;
 musDly=ac.createDelay(1.5);musDly.delayTime.value=.48;const fb=ac.createGain();fb.gain.value=.38;const wet=ac.createGain();wet.gain.value=.4;
 musG.connect(lp);lp.connect(mg);lp.connect(musDly);musDly.connect(fb);fb.connect(musDly);musDly.connect(wet);wet.connect(mg);musOn=true;applyVol();}
function pad(n,t,d,v){const o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();o.type='triangle';o2.type='sine';o.frequency.value=mf(n);o2.frequency.value=mf(n)*1.003;
 f.type='lowpass';f.frequency.setValueAtTime(500,t);f.frequency.linearRampToValueAtTime(1100,t+d*.5);f.frequency.linearRampToValueAtTime(500,t+d);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+d*.35);g.gain.linearRampToValueAtTime(0,t+d);o.connect(f);o2.connect(f);f.connect(g);g.connect(musG);o.start(t);o2.start(t);o.stop(t+d+.05);o2.stop(t+d+.05);}
function pluck(n,t,v){const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=mf(n);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+1.6);o.connect(g);g.connect(musG);o.start(t);o.stop(t+1.7);}
function updMusic(){if(!ac||!SET.mus||!sndOn)return;musInit();if(!musOn)return;const now=ac.currentTime;if(musT>now+.2)return;
 const tense=!!evCur||RD.on||WV.on&&WV.ph==='fight',P=tense?PROG_TENSE:PROG_CALM,ch=P[musBar%P.length],bar=tense?4:8,t=Math.max(now+.05,musT);
 for(const n of ch.slice(0,4))pad(n-12,t,bar+1.5,tense?.05:.042);pad(ch[0]-24,t,bar+1.5,.05);
 const step=tense?.25:.5;for(let s=0;s<bar/step;s++)if(Math.random()<(tense?.55:.32))pluck(ch[Math.floor(Math.random()*ch.length)]+12,t+s*step,tense?.03:.025);
 musT=t+bar;musBar++;}
// click on every button
addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('button'))sfx.click();},true);
// look settings feed into turning
const turnRaw=turn;turn=function(dx,dy){turnRaw(dx*SET.sens,dy*SET.sens*(SET.inv?-1:1));};
// settings rows in the menu
function settingsUI(){const host=$('setRows');if(!host)return;
 const slider=(label,k,min,max,step,fmt,on)=>{const r=document.createElement('div');r.className='opt sl';const s=document.createElement('span');s.textContent=label;const i=document.createElement('input');i.type='range';i.min=min;i.max=max;i.step=step;i.value=SET[k];i.setAttribute('aria-label',label);
  const v=document.createElement('b');v.textContent=fmt(SET[k]);i.oninput=()=>{SET[k]=+i.value;v.textContent=fmt(SET[k]);saveSet();on&&on();};r.append(s,i,v);host.appendChild(r);};
 const tog=(label,k,txt,on,top)=>{const r=document.createElement('div');r.className='opt';const s=document.createElement('span');s.textContent=label;const b=document.createElement('button');const f=()=>{b.textContent=txt(SET[k]);b.setAttribute('aria-pressed',!!SET[k]);};f();
  b.onclick=e=>{e.currentTarget.blur();SET[k]=SET[k]?SET[k]-1:top||1;f();saveSet();on&&on();};r.append(s,b);host.appendChild(r);return r;};
 const pct=x=>Math.round(x*100)+'%';
 tog('Music','mus',x=>x?'On':'Off',()=>{aInit();applyVol();});
 slider('Music volume','mv',0,1,.05,pct,applyVol);slider('Effects volume','sv',0,1,.05,pct,applyVol);
 slider('Look sensitivity','sens',.3,2.5,.05,x=>x.toFixed(2)+'×');tog('Invert look','inv',x=>x?'On':'Off');tog('Aim assist (touch and controller)','assist',x=>x?'On':'Off');
 // lock-on needs a code; until then its row opens the code screen
 const lr=tog('Lock-on when aiming','lock',x=>x>1?'Aliens and players':x?'Aliens only':'Off',null,2),cr=document.createElement('div');cr.className='opt';cr.innerHTML='<span>Secret code</span><button id="codeB">Enter code</button>';host.appendChild(cr);
 cr.lastChild.onclick=e=>{e.currentTarget.blur();codeOpen();};
 lockRows=()=>{lr.style.display=lockCode?'':'none';cr.style.display=lockCode?'none':'';};lockRows();}
/* the secret code: eight emoji in the right order switch lock-on on for good on this device. Only a checksum of it is kept here */
let lockCode=false,lockRows=()=>{},cdIn=[],cdT=0;try{lockCode=localStorage.getItem('astro.lk')==='1';}catch(_){}
const CD_K=[['👽','Alien'],['🎁','Gift'],['🔑','Key'],['🪐','Planet'],['🥳','Party face'],['🚀','Rocket'],['🛂','Passport control'],['⭐','Star'],['😮‍💨','Sighing face'],['🎄','Christmas tree'],['😎','Cool face'],['🔥','Fire']],CD_N=8;
function codeSum(a){const t='lk'+a.map(i=>String.fromCharCode(97+i)).join('');let h=0x811c9dc5;for(let r=0;r<3000;r++){for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),0x01000193)>>>0;h=(h^(h>>>13))>>>0;}return h;}
function codeDraw(msg){$('lkcS').innerHTML=Array.from({length:CD_N},(_,i)=>`<i class="${i<cdIn.length?'f':''}">${i<cdIn.length?CD_K[cdIn[i]][0]:''}</i>`).join('');$('lkcS').setAttribute('aria-label',`${cdIn.length} of ${CD_N} entered`);if(msg!==undefined)$('lkcM').textContent=msg;}
function codeOpen(){cdIn=[];clearTimeout(cdT);codeDraw('Tap eight emoji in the right order.');overOpen('code');}
function codeTap(i){if(cdIn.length>=CD_N)return;cdIn.push(i);sfx.beep();codeDraw(cdIn.length===1?'':undefined);if(cdIn.length<CD_N)return;
 if(codeSum(cdIn)===1423176054){lockCode=true;if(!SET.lock){SET.lock=2;saveSet();}try{localStorage.setItem('astro.lk','1');}catch(_){}$('setRows').innerHTML='';settingsUI();sfx.chime();$('lkcM').textContent='Lock-on unlocked!';
  cdT=setTimeout(()=>{overClose('code');toast('Lock-on unlocked. Aim and it stays on your target.',4000);},700);}
 else{$('lkcS').classList.add('bad');$('lkcM').textContent='That’s not the code. Try again.';cdT=setTimeout(()=>{$('lkcS').classList.remove('bad');cdIn=[];codeDraw();},650);}}
$('lkcP').innerHTML=CD_K.map((k,i)=>`<button data-i="${i}" aria-label="${k[1]}">${k[0]}</button>`).join('');
$('lkcP').onclick=e=>{const b=e.target.closest('button');if(b)codeTap(+b.dataset.i);};
$('lkcDel').onclick=()=>{if(cdIn.length&&cdIn.length<CD_N){cdIn.pop();codeDraw();}};
$('lkcX').onclick=()=>overClose('code');
settingsUI();
// where the hit came from: a red arc around the crosshair that points at the shooter
let dmgDirT=0;
function dmgDirFor(by,kd){let src=null;const cp=camera.getWorldPosition(new V3());
 const r=remote.get(by);if(r&&r.av&&r.av.g.visible)src=r.av.g.getWorldPosition(new V3());
 else if(by==='alien'&&!kd){let best=1e9;for(const a of aliens){if(a.dead)continue;const d=Math.hypot(a.x-pl.p.x,a.z-pl.p.z);if(d<best){best=d;src=new V3(a.x,a.y,a.z);}}if(src&&shipXf&&inside())src=null;}
 else if(kd)src=cp.clone().sub(new V3(...kd).multiplyScalar(5));
 if(!src)return;const v=src.sub(cp),fw=new V3(0,0,-1).applyQuaternion(camera.quaternion),rt=new V3(1,0,0).applyQuaternion(camera.quaternion);
 const ang=Math.atan2(v.dot(rt),v.dot(fw));const el=$('dmgDir');el.style.transform=`translate(-50%,-50%) rotate(${ang}rad)`;el.classList.remove('on');void el.offsetWidth;el.classList.add('on');}
// low health: the screen edges pulse red and you hear your heart
let beatT=0;
function updFeel(dt){const low=started&&!ko&&hp<35;document.documentElement.classList.toggle('lowhp',low);
 if(low&&(beatT-=dt)<=0){beatT=hp<18?.62:.9;sfx.heart();}updMusic();}
/* ---------- aiming down the sights, critical hits and gun levels ---------- */
// hold the right mouse button or LT, or tap Aim: the view zooms (and locks onto a target once the code is in), the gun comes up to your eye, you walk slower
const AIM_Z={blaster:1.5,scatter:1.3,rail:3,cryo:1.6,grav:1.25,bubble:1.3,blink:1.7,party:1.2,burst:2.1,fwork:1.5};
let aimMouse=false,aimBtn=false,aimPad=false,aimK=0,aimZ=1.5,aimOnT=null,critT=0;
const baseFov=()=>innerWidth<innerHeight?84:70;
const canAim=()=>started&&!menuOpen&&!busy&&!ko&&!panelOpen&&!drv&&!piloting&&!PHO.on&&!hbOpen&&frozenT<=0&&bubbleT<=0;
const aimWant=()=>(aimMouse||aimBtn||aimPad)&&canAim();
function aimOff(){aimMouse=aimBtn=aimPad=false;}
const aimBtnShow=()=>$('bAim').setAttribute('aria-pressed',aimBtn);
$('bAim').addEventListener('pointerdown',e=>{e.preventDefault();aimBtn=!aimBtn&&canAim();aimBtnShow();sfx.beep();});
// mouse buttons on their own events: pressing left while right is held sends no pointerdown
canvas.addEventListener('mousedown',e=>{if(!started||menuOpen||panelOpen||!locked)return;
 if(e.button===0){if(PHO.on){photoTake();return;}btn.fire=true;fire();}else if(e.button===2)aimMouse=true;});
addEventListener('mouseup',e=>{if(e.button===0)btn.fire=false;else if(e.button===2)aimMouse=false;});
addEventListener('blur',aimOff);
addEventListener('keydown',e=>{if(e.code!=='KeyZ'||e.repeat||!canAim()||e.target&&e.target.tagName==='INPUT')return;aimBtn=!aimBtn;aimBtnShow();});
// looking around slows down by about as much as the view zooms
{const t0=turn;turn=function(dx,dy){if(lockT){lockLook(dx,dy);return;}const k=1/(1+(aimZ-1)*aimK*.9);t0(dx*k,dy*k);};}
function setFov(f){if(Math.abs(camera.fov-f)<.01)return;camera.fov=farCam.fov=f;camera.updateProjectionMatrix();farCam.updateProjectionMatrix();}
const _aimP=new V3(),_aimE=new THREE.Euler();
let aimHtml='';
function updAim(dt){const want=aimWant(),k=WEAPONS[curW].k;if(!want&&aimBtn&&(!started||menuOpen||ko||piloting||drv||panelOpen)){aimBtn=false;aimBtnShow();}
 aimK+=((want?1:0)-aimK)*Math.min(1,dt*(want?13:16));if(want&&aimK>.995)aimK=1;else if(!want&&aimK<.004)aimK=0;
 if(want||!aimK)aimZ=AIM_Z[k]||1.5;
 aimMv=1-.42*aimK;
 const b=baseFov();setFov(aimK?Math.atan(Math.tan(b*PI/360)/(1+(aimZ-1)*aimK))*360/PI:b);
 const h=aimK>.5?(k==='rail'?'scope':'aim'):'';if(h!==aimHtml){document.documentElement.classList.remove('aim','scope');if(h)document.documentElement.classList.add('aim',h);aimHtml=h;}
 critT-=dt;$('cross').classList.toggle('crit',critT>0);
 updLock(dt,want);if(want)aimHelp(dt);
 for(let i=shotQ.length-1;i>=0;i--){const s=shotQ[i];if((s.t-=dt)>0)continue;shotQ.splice(i,1);
  if(s.mine){if(!canAim()&&hbOpen===false)continue;const{o,d}=aimRay();muzzleFlash.material.opacity=1;kick=Math.max(kick,.7);spawnBolt(o,d,s.col,true,s.P);sfx.laser(.8);}else spawnBolt(s.o,s.d,s.col,false,s.P);}}
// the gun moves from the hip up to the middle of the view; the rail lance hides behind its scope
function aimPose(){if(!gunM)return;const k=aimK*aimK*(3-2*aimK);
 gunM.rotation.set(0,.26*(1-k),-.05*(1-k),'YXZ');muzzle.position.copy(gunM.userData.muzzle).applyEuler(_aimE.set(0,.26*(1-k),-.05*(1-k),'YXZ'));muzzleFlash.position.copy(muzzle.position);
 if(!k)return;const s=gun.position;s.x+=(0-s.x)*k;s.y+=(-.128+(s.y-GUN_REST.y)*.35-s.y)*k;s.z+=(-.5+kick*.05-s.z)*k;gun.rotation.x*=1-.75*k;
 hands.position.y-=.2*k;if(WEAPONS[curW].k==='rail'&&aimK>.8)gun.visible=false;}
// touch and controllers: while aiming, the view leans gently onto the alien nearest the crosshair (never onto players)
function aimHelp(dt){if(lockCode&&SET.lock||!SET.assist||!(TOUCH||gpOn)||!aliens.length||aimK<.4)return;let best=null,ba=.13;
 const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;
 for(const a of aliens){if(a.dead)continue;const dx=a.x-cx,dy=alMid(a)-cy,dz=a.z-cz,h=Math.hypot(dx,dz);if(h>70||h<1.5)continue;
  let y=Math.atan2(-dx,-dz)-pl.yaw;y=Math.atan2(Math.sin(y),Math.cos(y));const p=Math.atan2(dy,h)-pl.pitch,e=Math.hypot(y,p);if(e<ba){ba=e;best=[y,p];}}
 if(best){const k=Math.min(1,dt*3.2)*(1-ba/.13*.5);pl.yaw+=best[0]*k;pl.pitch=cl(pl.pitch+best[1]*k,-1.5,1.5);}}

/* lock-on, switched on by the secret code: while you aim, the view snaps to the target nearest the crosshair and stays on it, a little ahead when it moves.
   Flick the view to change target. Aliens come first; other players only when no aliens are in view, and never in Survival */
const LOCK_CONE=.55,LOCK_R=85;let lockT=null,lockOn=false,lockLost=0,lockWait=0,lockLos=0,flX=0,flY=0,lockTold=false;
const lk_lp=new V3(),lk_lq=new V3(),lk_lv=new V3(),lk_lo=new V3(),lk_ld=new V3();
const lockAlive=t=>t.a?!t.a.dead&&aliens.includes(t.a):remote.get(t.id)===t.r&&t.r.vis&&!t.r.d.ko;
// eyes of an alien, chest of a player
function lockPos(t,o){if(t.a){const a=t.a,s=AT[a.ty].s;return o.set(a.x-Math.sin(a.yaw)*.62*s,a.y+1.03*s+a.bubY,a.z-Math.cos(a.yaw)*.62*s);}
 const g=t.r.av.g;return world==='orbit'?o.set(0,.9,0).applyQuaternion(g.quaternion).add(g.position):o.copy(g.position).setY(g.position.y+(t.r.d.cr?.8:1.15));}
function lockEye(dt){return lk_lo.copy(camera.position).addScaledVector(pl.v,dt);}
function lockErr(p){const dx=p.x-lk_lo.x,dy=p.y-lk_lo.y,dz=p.z-lk_lo.z,h=Math.hypot(dx,dz);let y=Math.atan2(-dx,-dz)-pl.yaw;y=Math.atan2(Math.sin(y),Math.cos(y));return{y,p:Math.atan2(dy,h)-pl.pitch,d:Math.hypot(h,dy)};}
function lockSees(t){lockPos(t,lk_lq);const d=lk_ld.copy(lk_lq).sub(lk_lo),L=d.length();d.normalize();return rayLen(lk_lo.clone(),d.clone(),L)>=L-(t.a?1.2*AT[t.a.ty].s:.7);}
// the best target in view; with a flick, the nearest one on that side of the old target
function lockFind(fy,fp,old){const C=[],flick=fy||fp,add=t=>{const e=lockErr(lockPos(t,lk_lp)),a=Math.hypot(e.y,e.p);if(e.d>LOCK_R||e.d<.8||a>LOCK_CONE*(flick?1.6:1))return;if(flick&&(e.y*fy+e.p*fp<=.3*a*Math.hypot(fy,fp)||a<.02))return;C.push({t,a});};
 for(const a of aliens)if(!a.dead&&!(old&&old.a===a))add({a});
 if(!C.length&&SET.lock>1&&!WV.on)for(const[id,r]of remote)if(r.vis&&!r.d.ko&&!(old&&old.id===id))add({r,id});
 C.sort((x,y)=>x.a-y.a);for(const c of C.slice(0,5))if(lockSees(c.t))return c.t;return null;}
function lockSet(t){lockT=t;lockOn=false;lockLost=0;lockLos=.2;flX=flY=0;if(t){t.p=lockPos(t,new V3());t.v=new V3();sfx.ping(1.5);if(!lockTold){lockTold=true;toast('Locked on. Flick the view to change target.',2200);}}}
function lockLook(dx,dy){flX-=dx*SET.sens;flY-=dy*SET.sens*(SET.inv?-1:1);}
function updLock(dt,want){if(lockWait>0)lockWait-=dt;if(!want||!SET.lock||!lockCode){if(lockT)lockSet(null);lockMark();return;}
 lockEye(dt);
 if(lockT&&!lockAlive(lockT)){lockSet(null);lockWait=.18;}
 if(lockT&&(lockLos-=dt)<=0){lockLos=.2;if(lockSees(lockT))lockLost=0;else if((lockLost+=.2)>.7){lockSet(null);lockWait=.3;}}
 if(lockT&&Math.hypot(flX,flY)>.15){const n=lockFind(flX,flY,lockT);if(n){lockSet(n);lockWait=.3;}else{const y=flX,p=flY;lockSet(null);lockWait=.9;pl.yaw+=y;pl.pitch=cl(pl.pitch+p,-1.5,1.5);}}
 flX*=Math.exp(-dt*3);flY*=Math.exp(-dt*3);
 if(!lockT&&lockWait<=0){const n=lockFind(0,0,null);if(n)lockSet(n);else lockWait=.12;}
 const t=lockT;if(t){lockPos(t,lk_lp);if(dt>1e-4){lk_lv.copy(lk_lp).sub(t.p).divideScalar(dt);if(lk_lv.length()>30)lk_lv.set(0,0,0);t.v.lerp(lk_lv,Math.min(1,dt*9));}t.p.copy(lk_lp);
  const P=PROJ[WEAPONS[curW].k],d=lk_lp.distanceTo(lk_lo);if(d>LOCK_R*1.2){lockSet(null);}else{if(P)lk_lp.addScaledVector(t.v,Math.min(.8,d/P.spd));
   const e=lockErr(lk_lp),a=Math.hypot(e.y,e.p);if(a<.025)lockOn=true;const k=lockOn?Math.min(1,dt*45):1-Math.exp(-dt*17);pl.yaw+=e.y*k;pl.pitch=cl(pl.pitch+e.p*k,-1.5,1.5);}}
 lockMark();}
let lockShown='';
function lockMark(){const el=$('lock'),t=lockT,s=t?(lockOn?'on':'go'):'';if(s!==lockShown){lockShown=s;el.hidden=!s;el.classList.toggle('on',s==='on');}if(!t)return;
 lk_lq.copy(t.p).applyMatrix4(camera.matrixWorldInverse);if(lk_lq.z>-.1){el.style.visibility='hidden';return;}el.style.visibility='';const f=1/Math.tan(camera.fov*PI/360),z=-lk_lq.z,sz=cl((t.a?1.5*AT[t.a.ty].s:1.5)*f/z*innerHeight*.5,34,innerHeight*.5);
 el.style.width=el.style.height=sz+'px';el.style.transform=`translate(${(lk_lq.x*f/camera.aspect/z*.5+.5)*innerWidth}px,${(-lk_lq.y*f/z*.5+.5)*innerHeight}px) translate(-50%,-50%)`;const n=t.r?t.r.d.n:'';if(el.firstChild.textContent!==n)el.firstChild.textContent=n;}

/* critical hits: an alien's eyes take more damage */
const CRIT=1.6;
function critAt(a,p){const s=AT[a.ty].s;_aimP.set(a.x-Math.sin(a.yaw)*.8*s,a.y+1.03*s+a.bubY,a.z-Math.cos(a.yaw)*.8*s);if(_aimP.distanceTo(p)>.29*s+.1)return 1;
 if(critT<.1)sfx.ping(.6);critT=.35;return CRIT;}

/* gun levels: bought with credits or found in gifts. They count against aliens only */
const GLC=[60,130,230,380,600];
const gunLv=k=>CAR.gl[k]||0,gunUp=k=>1+gunLv(k)*.1,gunCd=k=>1-gunLv(k)*.04;
const GUN_SOFT=['bubble','blink','party'];// these do no damage, so levels only make them ready sooner
const gunTxt=k=>{const l=gunLv(k);return l?(GUN_SOFT.includes(k)?`${l*4}% less cooldown`:`+${l*10}% damage, ${l*4}% less cooldown`):'';};
const gunLocked=i=>WEAPONS[i].k==='fwork'&&!CAR.fw;
function cycleW(d){let i=curW;for(let n=0;n<WEAPONS.length;n++){i=(i+d+WEAPONS.length)%WEAPONS.length;if(!gunLocked(i))break;}equip(i);}
function buyGun(k){const l=gunLv(k),c=GLC[l];if(l>=5||CAR.cr<c||k==='fwork'&&!CAR.fw)return;CAR.cr-=c;CAR.gl[k]=l+1;carSave();carChip();renderCareer();sfx.chime();}

/* bursts and rockets */
const shotQ=[];
function rocketEnd(b){fwBurst(b.p,1,b.mine?.5:.35);if(!b.mine)return;fwCount();
 for(const a of aliens){if(a.dead)continue;_aimP.set(a.x,alMid(a),a.z);const d=_aimP.distanceTo(b.p)-AT[a.ty].s*.6;if(d<5.5)alienHurt(a,(d<1.2?64:64-d*8)*gunUp('fwork'),_aimP.sub(b.p).normalize());}}

/* ---------- multiplayer: join with a code ---------- */
// Web (Claude): a named room per code. APK: PeerJS, the host relays everyone's state.
let netMode=null,netCode='',myId=null,presT=0,lastPres='',crewOpen=!TOUCH,waveAt=0,evQ=0,netRoom=null,peerObj=null,hostConn=null;
const remote=new Map(),evs=[],conns=new Map(),p2pPres=new Map();
// the party leader (whoever hosted; on the web, the next player takes over if they leave), players they removed, and idle removal
let iHosted=false,ldClaim=false,noLdT=0,joinedAt=0,afkWarnT=0;const kicked=new Set(),AFK_MS=5*60*1000;
const presT0=()=>remote.size<6?.1:remote.size<12?.14:.2;
const CODE_CH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',PFX='astronaut-game-';
// this device, for the leader's bans: kept across games and rejoins
const DID=(()=>{const mk=()=>(Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g,'').slice(0,12).padEnd(12,'0');try{let d=localStorage.getItem('astro.did');if(!/^[a-z0-9]{12}$/.test(d||'')){d=mk();localStorage.setItem('astro.did',d);}return d;}catch(_){return mk();}})();
const newCode=()=>Array.from({length:4},()=>CODE_CH[Math.floor(Math.random()*CODE_CH.length)]).join('');
function netEvent(e){if(!netMode)return;e.q=++evQ;evs.push(e);if(evs.length>10)evs.shift();lastPres='';}
function setMsg(s){$('mpMsg').textContent=s;}
function lockStart(on){['go','stB','svB','host','joinB','codeIn'].forEach(id=>$(id).disabled=on);}
async function claudeRoom(){if(!(window.claude&&typeof window.claude.use==='function'))return null;try{return await window.claude.use('room');}catch(_){return null;}}
function loadPeerJs(){return new Promise(res=>{if(window.Peer)return res(true);const s=document.createElement('script');s.src='peerjs.min.js';s.onload=()=>res(!!window.Peer);s.onerror=()=>res(false);document.head.appendChild(s);});}

async function netHost(){lockStart(true);setMsg('Creating a game…');
 const base=await claudeRoom();
 if(base){for(let i=0;i<3;i++){const c=newCode();try{const r=await base.join('astro-'+c.toLowerCase());useRoom(r,c,true);return;}catch(e){if(e&&e.code==='not_permitted')break;}}
  lockStart(false);setMsg("Couldn't open an online room here. Try Play solo, or open the game from the Claude app.");return;}
 if(!await loadPeerJs()){lockStart(false);setMsg('Online play needs the internet. Check your connection and try again.');return;}
 const tryHost=(left)=>{const c=newCode(),p=new Peer(PFX+c.toLowerCase(),window.__peerCfg||{debug:0});let ok=false,done=false;
  // a server that never answers must not leave the menu locked
  const tm=setTimeout(()=>{if(ok||done)return;done=true;try{p.destroy();}catch(_){}lockStart(false);setMsg('The game server isn’t answering. Try again, or play solo.');},25000);
  p.on('open',id=>{if(done||ok)return;clearTimeout(tm);ok=true;peerObj=p;netMode='p2p-host';netCode=c;myId=id;
   p.on('connection',cn=>{cn.on('open',()=>{const di=cn.metadata&&typeof cn.metadata.di==='string'?cn.metadata.di:'';if(kicked.has(cn.peer)||di&&kicked.has(di)){try{cn.send({t:'kick'});}catch(_){}setTimeout(()=>{try{cn.close();}catch(_){}},400);return;}conns.set(cn.peer,cn);p2pFullT=0;});cn.on('data',m=>{if(m&&m.t==='p'&&m.a&&typeof m.a==='object')p2pPres.set(cn.peer,{a:m.a});});cn.on('close',()=>{conns.delete(cn.peer);p2pPres.delete(cn.peer);applyPeers();});cn.on('error',()=>{});});
   p.on('disconnected',()=>{try{p.reconnect();}catch(_){}});
   onNetReady(true);});
  p.on('error',e=>{if(ok){if(e.type==='network'||e.type==='server-error')toast('Connection to the game server dropped. Players already in can keep playing.');return;}
   if(done)return;done=true;clearTimeout(tm);try{p.destroy();}catch(_){}if(e.type==='unavailable-id'&&left>0)return tryHost(left-1);lockStart(false);setMsg(e.type==='network'||e.type==='server-error'||e.type==='socket-error'?'Couldn’t reach the game server. Check your internet and try again.':'Couldn’t create a game. Try again.');});};
 tryHost(3);}

async function netJoin(c){lockStart(true);setMsg(`Looking for game ${c}…`);
 const base=await claudeRoom();
 if(base){try{const r=await base.join('astro-'+c.toLowerCase());useRoom(r,c,false);}catch(e){lockStart(false);setMsg("Couldn't join that room here. Check the code, or try Play solo.");}return;}
 if(!await loadPeerJs()){lockStart(false);setMsg('Online play needs the internet. Check your connection and try again.');return;}
 const p=new Peer(PFX+c.toLowerCase()+'-'+Math.random().toString(36).slice(2,8),window.__peerCfg||{debug:0});let joined=false;
 const fail=s=>{if(joined)return;try{p.destroy();}catch(_){}lockStart(false);setMsg(s);};
 const to=setTimeout(()=>fail(`No game answered with code ${c}. Check the code and that your friend is hosting.`),30000);
 p.on('open',id=>{const cn=p.connect(PFX+c.toLowerCase(),{reliable:true,serialization:'json',metadata:{di:DID}});
  cn.on('open',()=>{clearTimeout(to);joined=true;peerObj=p;hostConn=cn;netMode='p2p-join';netCode=c;myId=id;onNetReady(false);});
  cn.on('data',m=>{if(!m||typeof m!=='object')return;
   if(m.t==='kick'){setTimeout(()=>leaveParty('kick'),0);return;}
   if(m.t==='s'&&m.peers&&typeof m.peers==='object'){p2pPres.clear();for(const k in m.peers)if(k!==myId&&m.peers[k])p2pPres.set(k,m.peers[k]);applyPeers();}
   else if(m.t==='d'&&m.ch&&typeof m.ch==='object'&&Array.isArray(m.ids)){const keep=new Set(m.ids.filter(k=>typeof k==='string'));for(const k in m.ch)if(k!==myId&&m.ch[k]&&typeof m.ch[k]==='object')p2pPres.set(k,m.ch[k]);for(const k of[...p2pPres.keys()])if(!keep.has(k))p2pPres.delete(k);applyPeers();}});
  cn.on('close',()=>{if(!joined||netMode!=='p2p-join')return;leaveParty('ended');});});
 p.on('error',e=>{if(joined)return;clearTimeout(to);fail(e.type==='peer-unavailable'?`No game found with code ${c}. Check the code and that your friend is hosting.`:e.type==='network'||e.type==='server-error'||e.type==='socket-error'?'Couldn’t reach the game server. Check your internet and try again.':'Couldn’t join that game. Try again.');});}

function useRoom(r,c,host){netRoom=r;netMode='room';netCode=c;
 r.onPeers(ch=>{if(netRoom!==r)return;const me=ch.peers.find(p=>p.sameTab);if(me)myId=me.peer;p2pPres.clear();for(const p of ch.peers)if(!p.sameTab&&p.kind==='viewer')p2pPres.set(p.peer,p.presence);applyPeers();},()=>{netMode=null;netRoom=null;p2pPres.clear();applyPeers();renderCrew();});
 onNetReady(host);}
function onNetReady(host){iHosted=host;ldClaim=host;kicked.clear();joinedAt=performance.now();lastAct=performance.now();lockStart(false);if(host)bumpShip();else SH.ver=-1;setMsg('');startGame();$('codeV').textContent=netCode;$('codeBox').hidden=false;
 toast(host?`Game code ${netCode}. Tell your friend to tap Join and type it.`:`Joined game ${netCode}. Look for your crew!`,8000);renderCrew();}
$('codeBox').onclick=e=>{e.currentTarget.blur();const t=`Join my Astronaut game with code ${netCode}`;if(navigator.clipboard)navigator.clipboard.writeText(netCode).then(()=>toast(`Code ${netCode} copied`),()=>toast(t));else toast(t);};

// p2p host sends everyone's state to everyone
// with a big crew the host only sends what changed since last time, and the whole crew every few seconds
let p2pFullT=0;const sentJ=new Map();
function p2pTick(myA){if(netMode==='p2p-host'){const peers={};peers[myId]={a:myA};for(const[k,v]of p2pPres)peers[k]=v;
  let msg;if((p2pFullT-=presT0())<=0){p2pFullT=3;msg={t:'s',peers};sentJ.clear();for(const k in peers)sentJ.set(k,JSON.stringify(peers[k]));}
  else{const ch={};let n=0;for(const k in peers){const j=JSON.stringify(peers[k]);if(sentJ.get(k)!==j){sentJ.set(k,j);ch[k]=peers[k];n++;}}
   for(const k of[...sentJ.keys()])if(!(k in peers))sentJ.delete(k);msg=n?{t:'d',ch,ids:Object.keys(peers)}:null;}
  if(msg)for(const cn of conns.values()){try{cn.send(msg);}catch(_){}}applyPeers();}
 else if(netMode==='p2p-join'&&hostConn){try{hostConn.send({t:'p',a:myA});}catch(_){}}}

/* ---------- crewmates ---------- */
function dropAvatar(r){scene.remove(r.av.g);disposeObj(r.av.g);}
const num=(v,a,b)=>Number.isFinite(v)?cl(v,a,b):0;
const arrN=(v,n,lim)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)?v.map(x=>cl(x,-lim,lim)):null;
const cleanName=n=>typeof n==='string'&&n.trim()?n.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯]/g,'').trim().slice(0,18)||'Crewmate':'Crewmate';
function cleanPres(pr){const a=pr&&pr.a;if(!a||typeof a!=='object')return null;
 const p=arrN(a.p,3,5e6);if(!p)return null;
 const q=arrN(a.q,4,1)||[0,0,0,1],g=Number.isInteger(a.g)&&a.g>=0&&a.g<GALS.length?a.g:0;
 const ev=Array.isArray(a.ev)?a.ev.slice(-12).filter(e=>e&&typeof e==='object'&&Number.isInteger(e.q)):[];
 const st0=parseSt(a.st),st={s:st0?st0.s:0,a:st0?st0.a:Number.isInteger(a.c)&&a.c>=0&&a.c<8?a.c:0,v:0,h:0,b:0,m:0};
 let sh=null;const S=a.sh;
 if(S&&typeof S==='object'&&Number.isInteger(S.g)&&S.g>=0&&S.g<GALS.length&&(S.at==='orbit'||PLAN[S.at])&&Number.isInteger(S.v))
  sh={g:S.g,at:S.at,ver:cl(S.v,-1,1e9),by:typeof S.b==='string'?S.b.slice(0,80):'',hatch:S.h===1?1:0,c:typeof S.c==='string'?S.c.slice(0,40):'',p:arrN(S.p,3,5e6),q:arrN(S.q,4,1),br:S.br===1?1:0,pf:Number.isInteger(S.pf)?S.pf&7:0,kt:S.kt===1?1:0,bs:Number.isInteger(S.bs)?cl(S.bs,0,1e7):0};
 return{g,w:a.w==='orbit'||PLAN[a.w]?a.w:'orbit',p,q,ab:a.ab===1,y:num(a.y,-100,100),pt:num(a.pt,-2,2),st,sts:stStr(st),n:cleanName(a.n),
  wv:num(a.wv,0,1e15),j:a.j===1,vh:Array.isArray(a.vh)&&a.vh.length===8&&a.vh.every(Number.isFinite)&&Number.isInteger(a.vh[0])&&a.vh[0]>=0&&a.vh[0]<VEH_T.length?a.vh.map((v,i)=>i?cl(v,-1e4,1e4):v):null,sc:Array.isArray(a.sc)&&(a.sc.length===7||a.sc.length===8)&&a.sc.every(Number.isFinite)&&(a.sc[0]===1||a.sc[0]===2)?a.sc.map((v,i)=>i?cl(v,-5e6,5e6):v):null,wp:Number.isInteger(a.wp)&&a.wp>=0&&a.wp<WEAPONS.length?a.wp:0,cr:a.cr===1,fz:a.fz===1,bb:a.bb===1,s:Number.isInteger(a.s)?cl(a.s,0,999):0,sm:typeof a.sm==='string'&&a.sm.length===LANDABLE.length&&/^[A-Za-z0-9_-]+$/.test(a.sm)?a.sm:null,pi:a.pi===1,ko:a.ko===1,hp:num(a.hp,0,100),kx:Number.isInteger(a.kx)?cl(a.kx,0,9999):0,ld:a.ld===1,kk:Array.isArray(a.kk)?a.kk.filter(x=>typeof x==='string'&&x.length<=80).slice(0,30):[],di:typeof a.di==='string'&&/^[a-z0-9]{6,16}$/.test(a.di)?a.di:'',sk:Number.isInteger(a.sk)&&a.sk>0&&a.sk<=SIDE_K.length?a.sk:0,en:cleanWv(a.en),rd:cleanRd(a.rd),rk:Number.isInteger(a.rk)?cl(a.rk,0,RANKS.length-1):0,ev,sh};}
// the shared ship: newer versions win; the pilot (or whoever last touched it) moves it
function adoptShip(id,d){const S=d.sh;if(!S)return;
 const newer=S.ver>SH.ver||S.ver===SH.ver&&S.by>SH.by;
 if(newer){const pg=SH.g,pa=SH.at,moved=pg!==S.g||pa!==S.at;
  SH.g=S.g;SH.at=S.at;SH.ver=S.ver;SH.by=S.by||id;SH.hatch=S.hatch;
  {const same=S.bs===SH.bs,pf=SH.pf,kt=SH.kit,br=SH.br;SH.bs=S.bs;if(same){SH.pf=S.pf|pf;SH.kit=S.kt|kt;SH.br=br&&S.br?1:0;if(SH.pf!==S.pf||SH.kit!==S.kt)setTimeout(bumpShip,0);}else{SH.br=S.br;SH.pf=S.pf;SH.kit=S.kt;}}if(!(busy&&!moved))hatchTo=S.hatch;
  if(moved){if(S.p&&S.at==='orbit'){SHIP.p.set(...S.p);SHIP.tp.copy(SHIP.p);if(S.q){SHIP.q.set(...S.q).normalize();SHIP.tq.copy(SHIP.q);}SHIP.v.set(0,0,0);SHIP.tset=true;}
   if(!(onboard&&!busy))shipLocChanged(pg,pa);}}
 if(S.p&&S.q&&S.g===SH.g&&S.at===SH.at&&S.at==='orbit'&&!piloting&&(d.pi&&d.g===SH.g||!remotePilot()&&id===SH.by)){SHIP.tp.set(...S.p);SHIP.tq.set(...S.q).normalize();SHIP.tset=true;}}
// who leads: the host in APK games; on the web the lowest id among those claiming it
function leaderId(){if(!netMode)return null;if(netMode==='p2p-host')return myId;if(netMode==='p2p-join')return hostConn?hostConn.peer:null;
 const c=[];if(ldClaim&&myId)c.push(myId);for(const[id,r]of remote)if(r.d.ld)c.push(id);return c.length?c.sort()[0]:null;}
const amLeader=()=>!!netMode&&!!myId&&leaderId()===myId;
function applyPeers(){
 const seen=new Set();let joinedOrLeft=false;const D=new Map();
 for(const[id,pr]of p2pPres){const d=cleanPres(pr);if(d)D.set(id,d);}
 // the leader's list of removed players
 let ldr=netMode==='p2p-join'&&hostConn?hostConn.peer:null;if(netMode==='room'){const c=[...D].filter(([,d])=>d.ld).map(([id])=>id);if(ldClaim&&myId)c.push(myId);ldr=c.sort()[0]||null;}
 const out=new Set(ldr===myId||netMode==='p2p-host'?kicked:ldr&&D.get(ldr)?D.get(ldr).kk:[]);
 if(netMode&&ldr!==myId&&(myId&&out.has(myId)||out.has(DID))){setTimeout(()=>leaveParty('kick'),0);}
 for(const[id,d]of D){if(out.has(id)||d.di&&out.has(d.di))continue;seen.add(id);let r=remote.get(id);
  if(!r){r={id,sv:suitVer,av:makeAvatar(d.st,d.n),d,seen:d.wv,lastQ:d.ev.reduce((m,e)=>Math.max(m,e.q),0),ph:0,wt:0,vis:false,fresh:true};scene.add(r.av.g);remote.set(id,r);joinedOrLeft=true;if(!CAR.st.crew)bump('crew');if(started)toast(`${d.n} joined the crew`);}
  else{if(d.n!==r.d.n||d.sts!==r.d.sts||r.sv!==suitVer){r.sv=suitVer;const ps=r.av.g.position.clone(),rq=r.av.g.quaternion.clone();dropAvatar(r);r.av=makeAvatar(d.st,d.n);r.av.g.position.copy(ps);r.av.g.quaternion.copy(rq);scene.add(r.av.g);}
   if(d.wv>r.seen){r.seen=d.wv;r.wt=2.6;if(d.g===gal&&d.w===world)toast(`${d.n} waves`);}
   for(const e of d.ev)if(e.q>r.lastQ){r.lastQ=e.q;onRemoteEvent(id,r,d,e);}}
  r.d=d;adoptShip(id,d);
  // shared samples: merge theirs into mine, and say so when they find a new one
  if(d.sm&&d.sm!==r.sm0){r.sm0=d.sm;mergeSamples(d.sm);}
  if(r.s0!==undefined&&d.s>r.s0&&started){sfx.ping(.5);toast(`${d.n} found a sample · team ${totalSamples()} of ${SAMP_TOTAL}`);}r.s0=d.s;}
 for(const[id,r]of remote)if(!seen.has(id)){dropAvatar(r);remote.delete(id);joinedOrLeft=true;if(started)toast(out.has(id)?`${r.d.n} was removed by the leader`:`${r.d.n} left the crew`);}
 if(joinedOrLeft)renderCrew();}
// where something a crewmate sent sits in my frame: ship-local when aboard, galaxy coordinates in space, plain local on a planet
function netToMe(v,sl,dir){if(sl){if(!shipVis)return false;if(shipXf)dir?fromShipD(v):fromShipP(v);return true;}if(world==='orbit')dir?fromGlobalD(v):fromGlobal(v);return true;}
function onRemoteEvent(id,r,d,e){const here=d.g===gal&&d.w===world;
 if(e.k==='rh'){rdEvent(id,e);return;}
 if(e.k==='ah'||e.k==='as'||e.k==='pk'){if(here)wvEvent(id,e);return;}
 if(e.k==='ko'&&here&&WV.on&&foeSim())wvLife();
 if(e.k==='chat'){chatAdd(d.n,cleanMsg(e.m),d.st.a);return;}
 if(e.k==='rev'){if(id===leaderId()&&EVENTS[e.e]&&!evActive(e.e))evStart(e.e,cl(+e.d||60,10,90));return;}
 if(e.k==='s'&&here&&arrN(e.o,3,5e6)&&arrN(e.d,3,2)){const o=new V3(...e.o),dv=new V3(...e.d);if(netToMe(o,e.sl===1)&&netToMe(dv,e.sl===1,1)&&o.distanceTo(pl.p)<800&&dv.lengthSq()>.5)remoteShot(e,o,dv.normalize(),d);}
 else if(e.k==='h'&&e.t===myId&&here)hurt(cl(+e.d||0,0,60),id,arrN(e.kd,3,2),e.fx==='freeze'||e.fx==='bubble'?e.fx:null,cl(+e.km||1,.5,8));
 else if(e.k==='p'&&e.t===myId&&here&&!ko){const k=arrN(e.kd,3,2);if(k){const v=new V3(...k);if(world==='orbit')fromGlobalD(v);if(v.lengthSq()>.1){pl.v.addScaledVector(v.normalize(),G?5:9);if(G)pl.v.y=Math.max(pl.v.y,2.5);sfx.push();shake=.05;toast(`${d.n} pushed you!`,1800);}}}
 else if(e.k==='ko'){if(e.by===myId){myKOs++;toast(`You knocked out ${d.n}`);sfx.chime();chatAdd('',`You knocked out ${d.n}`,null,true);}else if(e.by==='self'||e.by==='lava'||e.by==='acid'||e.by==='meteor'||e.by==='alien'||e.by==='raider'){toast(`${d.n} got knocked out`);chatAdd('',`${d.n} got knocked out`,null,true);}else{const b=remote.get(e.by),m=`${b?b.d.n:'Someone'} knocked out ${d.n}`;toast(m);chatAdd('',m,null,true);}}}
function placeOf(d){const G0=GALS[d.g];return(d.g!==gal?G0.name+' · ':'')+dest(d.w).name+(d.ab?' · aboard':'');}
function renderCrew(){const b=$('crewBtn'),p=$('crew');$('leaveTop').hidden=!netMode||!started;$('chatBtn').hidden=!started;$('chatBtn').classList.toggle('dim',!netMode);if(!netMode&&chatNew)chatBadge(0);if(!netMode&&chatOpen)chatShow(false);if(!netMode){b.hidden=true;p.hidden=true;$('codeBox').hidden=true;return;}
 const n=remote.size+1;b.hidden=false;b.textContent=`Crew ${n}`;b.setAttribute('aria-expanded',crewOpen);p.hidden=!crewOpen||!started||menuOpen||!!panelOpen;$('codeBox').hidden=!started;
 $('crewH').textContent=n>1?`Crew online · ${n}`:'Crew online · just you';
 const L=$('crewL');L.textContent='';
 const lid=leaderId(),lead=amLeader();
 const row=(name,where,r,kx,sn)=>{const d=document.createElement('div');d.className='cr';const t=document.createElement('span');t.textContent=name;if((r?r.id:myId)===lid){const L0=document.createElement('small');L0.className='ld';L0.textContent=' · leader';t.appendChild(L0);}const sm=document.createElement('small');sm.textContent=` · ${RANKS[r?r.d.rk:rankI()][0]} · ${where}${sn?` · ${sn} found`:''}${kx?` · ${kx} KO`:''}`;t.appendChild(sm);d.appendChild(t);
  if(r&&aboardNow()&&(r.d.g!==gal||r.d.w!==world)){const j=document.createElement('button');j.textContent='Go to';j.onclick=()=>{j.blur();goToFriend(r);};d.appendChild(j);}
  if(r&&lead){const k=document.createElement('button');k.className='kick';k.textContent='Kick';k.setAttribute('aria-label',`Remove ${r.d.n} from the game`);
   k.onclick=e=>{e.stopPropagation();if(k.classList.contains('sure')){kickPeer(r.id);return;}k.classList.add('sure');k.textContent='Sure?';setTimeout(()=>{k.classList.remove('sure');k.textContent='Kick';},3500);};d.appendChild(k);}
  L.appendChild(d);};
 row((callSign||'Astronaut')+' (you)',placeOf({g:gal,w:world,ab:aboardNow()}),null,myKOs,myFinds);
 for(const r of remote.values())row(r.d.n,placeOf(r.d),r,r.d.kx,r.d.s);
 if(n<2){const h=document.createElement('div');h.className='cr';h.style.color='var(--mut)';h.textContent=`Waiting for your friend. They tap Join and type ${netCode}.`;L.appendChild(h);}}
// the leader removes someone: the APK host closes their connection; on the web everyone drops them and their game leaves
function kickPeer(id){if(!amLeader()||!remote.has(id))return;const R=remote.get(id),n=R.d.n;kicked.add(id);if(R.d.di)kicked.add(R.d.di);lastPres='';
 if(netMode==='p2p-host'){const cn=conns.get(id);if(cn){try{cn.send({t:'kick'});}catch(_){}setTimeout(()=>{try{cn.close();}catch(_){}},400);}conns.delete(id);p2pPres.delete(id);}
 applyPeers();renderCrew();toast(`You removed ${n} from the game. They can't rejoin it.`);}
// leaving the party: back to playing solo, with everything you collected kept
function leaveParty(why){if(!netMode)return;const was=netMode,code=netCode;
 try{if(was==='room'&&netRoom)netRoom.leave().catch(()=>{});}catch(_){}
 try{if(was==='p2p-host'){for(const cn of conns.values()){try{cn.close();}catch(_){}}conns.clear();}if(hostConn){hostConn.close();}}catch(_){}
 try{if(peerObj)peerObj.destroy();}catch(_){}
 netMode=null;netRoom=null;hostConn=null;peerObj=null;netCode='';p2pPres.clear();evs.length=0;lastPres='';applyPeers();renderCrew();
 closeMenu();
 iHosted=ldClaim=false;kicked.clear();
 showMainMenu(why==='kick'?`The leader removed you from game ${code}, and you can't rejoin it.`:why==='idle'?`You were idle for 5 minutes, so you left game ${code}.`:why==='ended'?`The host ended game ${code}.`:was==='p2p-host'?`You closed game ${code}.`:`You left game ${code}.`);}
// two taps, so a stray touch never drops you out of the game
function leaveTap(b){if(b.classList.contains('sure')){b.classList.remove('sure');leaveParty();return;}
 const t0=b.textContent;b.classList.add('sure');b.textContent=netMode==='p2p-host'?'Tap again: this ends the game for everyone':'Tap again to leave';
 setTimeout(()=>{b.classList.remove('sure');b.textContent=t0;},3500);}
$('leave').onclick=e=>{e.currentTarget.blur();leaveTap(e.currentTarget);};
$('leaveM').onclick=e=>{if(!netMode){showMainMenu();return;}leaveTap(e.currentTarget);};
$('leaveTop').onclick=e=>{e.currentTarget.blur();const b=e.currentTarget;if(b.classList.contains('sure')){b.classList.remove('sure');b.textContent='Leave';leaveParty();return;}b.classList.add('sure');b.textContent=netMode==='p2p-host'?'End game?':'Sure?';setTimeout(()=>{b.classList.remove('sure');b.textContent='Leave';},3500);};
function wave(){if(!started)return;waveAt=Date.now();toast(netMode&&remote.size?'You waved to the crew':'You waved. Nobody else is here yet.');}
$('wave').onclick=e=>{e.currentTarget.blur();wave();};
$('crewBtn').onclick=e=>{e.currentTarget.blur();crewOpen=!crewOpen;renderCrew();};

const _nq=new QT(),_nv=new V3(),_ne=new THREE.Euler(0,0,0,'YXZ');
let crewT=0;
function updRemote(dt){
 if(netMode&&started){const now=performance.now(),idle=now-lastAct;
  // nobody leading on the web (the host left): the player with the lowest id takes over after a few seconds
  if(netMode==='room'&&!ldClaim){if(leaderId())noLdT=0;else if((noLdT+=dt)>5&&now-joinedAt>8000&&myId&&[myId,...remote.keys()].sort()[0]===myId){ldClaim=true;lastPres='';toast('The leader left. You lead the crew now.',4000);renderCrew();}}
  // idle players leave the game (an APK host stays: leaving would end it for everyone)
  if(netMode!=='p2p-host'&&!busy){if(idle>AFK_MS){leaveParty('idle');return;}
   if(idle>AFK_MS-30000&&(afkWarnT-=dt)<=0){afkWarnT=5;toast(`Still there? You'll leave the game in ${Math.ceil((AFK_MS-idle)/1000)} s unless you move.`,4800);sfx.beep();}}}
 if(netMode&&started&&(presT-=dt)<=0){presT=presT0();foeFlush();
  // my position and facing: ship-local when aboard, galaxy coordinates outside in space, local on a planet
  const ab=onboard&&shipVis&&!shipAnim&&(inside()||piloting),pos=_nv.copy(ab?lpos():pl.p);_nq.setFromEuler(_ne.set(0,drv?drv.yaw:pl.yaw,0));
  if(ab){if(shipXf)_nq.premultiply(SXqi);}else if(world==='orbit'){toGlobal(pos);_nq.premultiply(REF.q);}
  const R=world==='orbit'&&!ab?v=>Math.round(v*10)/10:r2;
  const a={g:gal,w:world,p:[R(pos.x),R(pos.y),R(pos.z)],q:[r3(_nq.x),r3(_nq.y),r3(_nq.z),r3(_nq.w)],pt:r2(pl.pitch),st:stStr(myStyle),c:myStyle.a,n:callSign||'Astronaut',wv:waveAt,j:jetting?1:0,s:myFinds,sm:smStr(),pi:piloting?1:0,ko:ko?1:0,vh:vehPres(),sc:scPres(),ld:ldClaim||netMode==='p2p-host'?1:0,kk:amLeader()?[...kicked].slice(-30):[],di:DID,wp:curW,cr:crouch?1:0,fz:frozenT>0?1:0,bb:bubbleT>0?1:0,hp:Math.round(hp),kx:myKOs,rk:rankI(),sk:CAR.on?SIDE_K.indexOf(CAR.on)+1:0,ev:evs.slice(),
   sh:{g:SH.g,at:SH.at,v:SH.ver,b:SH.by,h:SH.hatch?1:0,c:cfgStr(),br:SH.br,pf:SH.pf,kt:SH.kit,bs:SH.bs}};
  if(ab)a.ab=1;{const en=wvPres(),rd=rdPres();if(en)a.en=en;if(rd)a.rd=rd;}
  if(SH.at==='orbit'&&SH.g===gal){const s=a.sh;s.p=[Math.round(SHIP.p.x*10)/10,Math.round(SHIP.p.y*10)/10,Math.round(SHIP.p.z*10)/10];s.q=[r3(SHIP.q.x),r3(SHIP.q.y),r3(SHIP.q.z),r3(SHIP.q.w)];}
  let js=JSON.stringify(a);
  while(js.length>3800&&a.ev.length){a.ev=a.ev.slice(Math.ceil(a.ev.length/2));if(a.ev.length<2)a.ev=[];js=JSON.stringify(a);}
  if(netMode==='room'){if(js!==lastPres){lastPres=js;netRoom.presence({a}).catch(()=>{});}}else p2pTick(a);}
 if((crewT-=dt)<=0){crewT=1;if(netMode&&crewOpen&&!menuOpen)renderCrew();}
 for(const r of remote.values()){const g=r.av.g,d=r.d,a=r.av;let vis=d.g===gal&&d.w===world;
  if(vis){_v.set(...d.p);_q.set(...d.q).normalize();
   if(d.ab){if(!shipVis||shipAnim)vis=false;else if(shipXf){fromShipP(_v);_q.premultiply(SXq);}}
   else if(world==='orbit'){fromGlobal(_v);_q.premultiply(_rqi);}
   if(vis&&world==='orbit'&&_v.lengthSq()>4000*4000)vis=false;
   if(vis&&world!=='orbit'&&_v.distanceToSquared(pl.p)>420*420)vis=false;}
  if(vis&&(d.vh&&d.vh[0]===1||d.sc&&d.sc[0]===1))vis=false;// inside the closed rover; in the others you see them sitting
  r.vis=vis;g.visible=vis;if(!vis){r.fresh=true;continue;}
  const ox=g.position.x,oz=g.position.z,far=r.fresh||g.position.distanceTo(_v)>8,k=far?1:Math.min(1,dt*10);r.fresh=false;
  g.position.lerp(_v,k);g.quaternion.slerp(_q,far?1:Math.min(1,dt*10));
  const sp=Math.hypot(g.position.x-ox,g.position.z-oz)/Math.max(dt,1e-3);r.ph+=dt*sp*3.2;
  a.body.rotation.z+=((d.ko?-PI/2:0)-a.body.rotation.z)*Math.min(1,dt*6);
  if(r.wt>0)r.wt-=dt;
  poseAvatar(a,{ph:r.ph,sp,float:d.w==='orbit',pt:d.pt,ko:d.ko,wave:r.wt>0,t:time,cr:d.cr&&!d.vh});a.tag.position.y=2.2-.4*a.crK;a.hpBar.position.y=1.98-.4*a.crK;
  if(d.vh){a.legL.rotation.set(1.45,0,.08);a.legR.rotation.set(1.45,0,-.08);a.kneeL.rotation.x=a.kneeR.rotation.x=-1.45;a.armL.rotation.set(1.0,0,-.1);a.elbL.rotation.x=.4;a.armR.rotation.set(1.0,0,.1);a.elbR.rotation.x=.4;if(a.rig)a.rig();}
  // the weapon in their hand, and a block of ice or a bubble when they are caught
  if(a.gunG&&r.wpShown!==d.wp+':'+d.sts){r.wpShown=d.wp+':'+d.sts;for(const c of[...a.gunG.children]){a.gunG.remove(c);disposeObj(c);}const wm=makeWeapon(d.wp,COLS[d.st.a]);wm.rotation.x=-PI/2;wm.position.y=.06;a.gunG.add(wm);}
  if((r.skShown||0)!==d.sk){r.skShown=d.sk;if(r.skG){g.remove(r.skG);disposeObj(r.skG);r.skG=null;}if(d.sk){r.skG=sideMesh(SIDE_K[d.sk-1]);r.skG.scale.setScalar(.8);g.add(r.skG);}}if(r.skG)r.skG.position.set(-.95,1.75+Math.sin(time*2.1+r.ph)*.08,-.3);
  if(d.fz&&!a.ice){a.ice=new THREE.Mesh(new THREE.CylinderGeometry(.5,.55,2,7),new THREE.MeshStandardMaterial({color:0xbfefff,transparent:true,opacity:.45,roughness:.05,metalness:.2,envMap:envT,flatShading:true}));a.ice.position.y=.98;g.add(a.ice);}if(a.ice)a.ice.visible=d.fz;
  if(d.bb&&!a.bub){a.bub=new THREE.Mesh(new THREE.SphereGeometry(1.15,28,20),new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.22,metalness:.8,roughness:.03,envMap:envT,envMapIntensity:2.5,depthWrite:false}));a.bub.position.y=.95;g.add(a.bub);}if(a.bub){a.bub.visible=d.bb;a.bub.scale.setScalar(1+Math.sin(time*5)*.03);}
  a.flame.material.opacity=d.j?.6+Math.random()*.4:0;
  a.hpBar.scale.x=.8*d.hp/100;a.hpBar.material.color.setHex(d.hp>50?0x3ccf6e:d.hp>25?0xffc531:0xff4040);a.hpBar.visible=d.hp<100&&!d.ko;}}
/* ---------- career: what you keep between games ---------- */
// credits, experience and rank, upgrades, achievements, daily goals and records. Saved on this device only.
const RANKS=[['Cadet',0],['Pilot',150],['Explorer',400],['Ranger',800],['Lieutenant',1400],['Commander',2300],['Captain',3600],['Admiral',5500],['Pathfinder',8000],['Legend',12000]];
const UPC=[60,140,260,440,700];
const UPG=[
 {k:'arm',n:'Armour',d:'Enemies and hazards hurt you less',f:l=>`-${l*8}% damage taken`},
 {k:'dmg',n:'Weapon power',d:'Hit aliens harder',f:l=>`+${l*12}% damage`},
 {k:'cd',n:'Quick trigger',d:'Weapons are ready sooner',f:l=>`-${l*6}% cooldown`},
 {k:'jet',n:'Jetpack tank',d:'Fly for longer',f:l=>`+${l*20}% fuel`},
 {k:'run',n:'Boots',d:'Walk and run faster',f:l=>`+${l*5}% speed`},
 {k:'reg',n:'Medkit',d:'Health comes back sooner and faster',f:l=>`+${l*25}% healing`},
 {k:'ship',n:'Ship guns',d:'Lasers on your ship and scout hit harder',f:l=>`+${l*20}% damage`}];
const ACH=[
 {k:'land1',n:'Boots on the ground',d:'Land on a world',s:'lands',v:1,c:20},{k:'w10',n:'Tourist',d:'Visit 10 worlds',s:'worlds',v:10,c:80},{k:'w32',n:'Been everywhere',d:'Visit all 32 worlds',s:'worlds',v:32,c:400},
 {k:'s10',n:'Rock collector',d:'Find 10 samples',s:'samp',v:10,c:40},{k:'s100',n:'Geologist',d:'Find 100 samples',s:'samp',v:100,c:250},
 {k:'k25',n:'Pest control',d:'Defeat 25 aliens',s:'kills',v:25,c:40},{k:'k250',n:'Exterminator',d:'Defeat 250 aliens',s:'kills',v:250,c:250},{k:'br5',n:'The bigger they are',d:'Defeat 5 brutes',s:'brutes',v:5,c:80},{k:'q1',n:'Regicide',d:'Defeat a Brood Queen',s:'queens',v:1,c:150},
 {k:'v5',n:'Holding the line',d:'Clear wave 5 in Survival',s:'best',v:5,c:60},{k:'v10',n:'Unbreakable',d:'Clear wave 10 in Survival',s:'best',v:10,c:200},{k:'v20',n:'Last light standing',d:'Clear wave 20 in Survival',s:'best',v:20,c:600},
 {k:'r3',n:'Dogfighter',d:'Shoot down 3 raiders',s:'raid',v:3,c:40},{k:'r40',n:'Ace',d:'Shoot down 40 raiders',s:'raid',v:40,c:250},
 {k:'m1',n:'First light',d:'Finish the first story mission',s:'story',v:1,c:40},{k:'m5',n:'Halfway home',d:'Finish 5 story missions',s:'story',v:5,c:120},{k:'m10',n:'Lamplighter',d:'Finish the story',s:'story',v:10,c:500},
 {k:'crew',n:'Better together',d:'Play with a crewmate',s:'crew',v:1,c:40},{k:'fix',n:'Handy',d:'Repair the ship’s engines',s:'fix',v:1,c:60},{k:'pic',n:'Say cheese',d:'Take a photo',s:'photo',v:1,c:20}];
const DAILY=[['kills',15,'Defeat 15 aliens'],['samp',6,'Find 6 samples'],['raid',3,'Shoot down 3 raiders'],['waves',4,'Clear 4 survival waves'],['lands',4,'Land on 4 worlds'],['brutes',1,'Defeat a brute'],['photo',1,'Take a photo'],['mis',1,'Finish a story mission']];
const SIDE_K=['pip','mochi','comet','digby','boomer','lumi','twenty'];
const STK=['lands','samp','kills','brutes','queens','best','raid','story','crew','fix','photo','waves','mis'];
const CAR={xp:0,cr:0,up:{},ach:[],st:{},wv:[],story:0,rec:{},day:'',dg:[],gl:{},fw:false,gf:0,go:0,gp:0,gd:'',sk:{},on:'',gb:{d:'',l:[]},e27:{w:0,n:0,b:0,k:0,f:0,d:0}};
const nInt=(v,m)=>Number.isFinite(v)?Math.max(0,Math.min(m||1e9,Math.floor(v))):0;
const today=()=>{const d=new Date();return`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;};
(()=>{let o=null;try{o=JSON.parse(localStorage.getItem('astro.prog')||'null');}catch(_){}if(!o||typeof o!=='object')o={};
 CAR.xp=nInt(o.xp);CAR.cr=nInt(o.cr);for(const U of UPG)CAR.up[U.k]=nInt(o.up&&o.up[U.k],5);for(const k of STK)CAR.st[k]=nInt(o.st&&o.st[k]);
 CAR.ach=Array.isArray(o.ach)?ACH.map(a=>a.k).filter(k=>o.ach.includes(k)):[];CAR.wv=Array.isArray(o.wv)?LANDABLE.filter(k=>o.wv.includes(k)):[];CAR.story=nInt(o.story,10);
 if(o.rec&&typeof o.rec==='object')for(const k of LANDABLE)if(o.rec[k])CAR.rec[k]=nInt(o.rec[k],999);
 for(const W of WEAPONS)CAR.gl[W.k]=nInt(o.gl&&o.gl[W.k],5);CAR.fw=o.fw===true;CAR.gf=nInt(o.gf,999);CAR.go=nInt(o.go);CAR.gp=nInt(o.gp,9);CAR.gd=typeof o.gd==='string'?o.gd.slice(0,12):'';
 for(const k of SIDE_K)CAR.sk[k]=nInt(o.sk&&o.sk[k],5);CAR.on=SIDE_K.includes(o.on)&&CAR.sk[o.on]?o.on:'';if(o.gb&&o.gb.d===today()&&Array.isArray(o.gb.l))CAR.gb={d:o.gb.d,l:o.gb.l.filter(x=>typeof x==='string').slice(0,20)};for(const k in CAR.e27)CAR.e27[k]=nInt(o.e27&&o.e27[k],999);
 if(o.day===today()&&Array.isArray(o.dg))for(const g of o.dg.slice(0,3))if(g&&Number.isInteger(g.i)&&DAILY[g.i])CAR.dg.push({i:g.i,n:nInt(g.n,999),ok:!!g.ok});CAR.day=today();rollDaily();})();
function rollDaily(){if(CAR.dg.length===3)return;const r=rng([...CAR.day].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7)),L=DAILY.map((_,i)=>i),o=[];while(o.length<3)o.push({i:L.splice(Math.floor(r()*L.length),1)[0],n:0,ok:false});CAR.dg=o;}
let carDirty=false;
function carSave(){carDirty=false;try{localStorage.setItem('astro.prog',JSON.stringify(CAR));}catch(_){}}
setInterval(()=>{if(carDirty)carSave();},3000);for(const t of['pagehide','visibilitychange'])addEventListener(t,()=>{if(carDirty)carSave();});
const rankI=()=>{let i=0;for(let k=1;k<RANKS.length;k++)if(CAR.xp>=RANKS[k][1])i=k;return i;};
function applyUpg(){const u=CAR.up;armUp=1-u.arm*.08;dmgUp=1+u.dmg*.12;cdUp=1-u.cd*.06;fuelMax=2.5*(1+u.jet*.2);mvUp=1+u.run*.05;regUp=u.reg;shipUp=1+u.ship*.2;}
applyUpg();

/* earning: small gains add up in one line by the crosshair; ranks and achievements get a card */
let popX=0,popC=0,popT=0;const cardQ=[];let cardT=0;
function gain(xp,cr){xp=Math.round(xp);cr=Math.round(cr);if(!xp&&!cr)return;const r0=rankI();CAR.xp+=xp;CAR.cr+=cr;carDirty=true;
 popX+=xp;popC+=cr;popT=1.7;$('pop').textContent=`${popX?`+${popX} XP`:''}${popX&&popC?'  ':''}${popC?`+${popC} cr`:''}`;$('pop').classList.add('on');
 const r1=rankI();if(r1>r0){const b=40+r1*20;CAR.cr+=b;CAR.gf+=1;giftChip();card('Rank up',RANKS[r1][0],`${b} credits and a gift to open`,'#ffb020');}
 carChip();}
function card(small,big,sub,col){cardQ.push({small,big,sub,col});}
function bump(k,n){n=n==null?1:n;CAR.st[k]=(CAR.st[k]||0)+n;carDirty=true;goalBump(k,n);checkAch();y27Bump(k,n);}
function goalBump(k,n){for(const g of CAR.dg){const D=DAILY[g.i];if(g.ok||D[0]!==k)continue;g.n=Math.min(D[1],g.n+n);if(g.n>=D[1]){g.ok=true;card('Daily goal done',D[2],'+60 XP and 50 credits','#2fd5d0');gain(60,50);if(CAR.dg.every(x=>x.ok))giftAdd(1,'All three daily goals done');}}}
const statOf=s=>s==='worlds'?CAR.wv.length:CAR.st[s]||0;
function checkAch(){for(const A of ACH)if(!CAR.ach.includes(A.k)&&statOf(A.s)>=A.v){CAR.ach.push(A.k);carDirty=true;card('Achievement',A.n,`${A.d} · +${A.c} credits`,'#7dff9a');gain(25,A.c);}}
function onArrive(k){if(!started||k==='orbit'||!PLAN[k])return;bump('lands');if(!CAR.wv.includes(k)){CAR.wv.push(k);carDirty=true;gain(25,15);checkAch();}}
function foeKilled(ty,n){const T=AT[ty];if(!T||n<1)return;gain(T.xp*n,T.cr*n);bump('kills',n);if(ty===3)bump('brutes',n);if(ty===4)bump('queens',n);
 if(WV.on){WV.kc[ty]+=n;WV.score+=T.pts*n;}if(PK.vamp&&!ko)hp=Math.min(100,hp+PK.vamp*n*(T.s>1.5?4:1));}
function updCareer(dt){if(popT>0&&(popT-=dt)<=0){popX=popC=0;$('pop').classList.remove('on');}
 if(cardT>0){if((cardT-=dt)<=.3)$('card').classList.remove('on');}
 else if(cardQ.length&&(started||!$('start').hidden)&&!busy){const c=cardQ.shift(),el=$('card');$('cdS').textContent=c.small;$('cdB').textContent=c.big;$('cdT').textContent=c.sub;el.style.setProperty('--cc',c.col);el.classList.add('on');cardT=3.4;sfx.chime();}
 if(CAR.day!==today()&&(dayT-=dt)<0){dayT=20;CAR.day=today();CAR.dg=[];rollDaily();carDirty=true;}}
let dayT=0;

/* the career panel */
let carTab='up';
function carChip(){const i=rankI();$('carN').textContent=RANKS[i][0];$('carC').textContent=`${CAR.cr.toLocaleString()} cr`;if(!$('career').hidden)renderCareer();}
function overOpen(id){$(id).hidden=false;if(started){menuOpen=true;releaseInputs();$('crew').hidden=true;if(document.pointerLockElement)document.exitPointerLock();}sfx.beep();const b=$(id).querySelector('button:not([disabled])');if(gpOn&&b)b.focus();}
function overClose(id){if($(id).hidden)return;$(id).hidden=true;if(started&&menuOpen&&$('menu').hidden){menuOpen=false;renderCrew();canvas.focus();}}
const overs=['career','gifts','code','ask','pick','result'];
const overTop=()=>overs.find(id=>!$(id).hidden)||null;
function openCareer(){$('menu').hidden=true;renderCareer();overOpen('career');$('career').querySelector('.panel').scrollTop=0;}
function buyUpg(k){const l=CAR.up[k],c=UPC[l];if(l>=5||CAR.cr<c)return;CAR.cr-=c;CAR.up[k]=l+1;applyUpg();carSave();carChip();renderCareer();sfx.chime();}
function renderCareer(){const i=rankI(),a=RANKS[i],n=RANKS[i+1],p=n?(CAR.xp-a[1])/(n[1]-a[1]):1;
 $('crRank').textContent=a[0];$('crXp').textContent=n?`${CAR.xp.toLocaleString()} XP · ${(n[1]-CAR.xp).toLocaleString()} to ${n[0]}`:`${CAR.xp.toLocaleString()} XP · top rank`;$('crBar').style.width=Math.round(p*100)+'%';$('crCr').textContent=CAR.cr.toLocaleString();
 for(const b of $('crTabs').children)b.setAttribute('aria-pressed',b.dataset.t===carTab);
 const dots=l=>`<span class="dots" aria-hidden="true">${[0,1,2,3,4].map(x=>`<i class="${x<l?'on':''}"></i>`).join('')}</span>`;let h='';
 if(carTab==='up')h=UPG.map(U=>{const l=CAR.up[U.k],c=UPC[l];return`<div class="uc"><div><b>${U.n}</b>${dots(l)}<small>${U.d}${l?` · now ${U.f(l)}`:''}</small></div><button data-u="${U.k}"${l>=5||CAR.cr<c?' disabled':''}>${l>=5?'Full':`${c} cr`}</button></div>`;}).join('')+'<p class="sub">Earn credits from missions, survival waves, samples, new worlds and goals. Upgrades never affect how hard you hit other players.</p>';
 else if(carTab==='gu')h=WEAPONS.map((W,i)=>{const l=gunLv(W.k),c=GLC[l],lk=gunLocked(i),t=gunTxt(W.k);return`<div class="uc gu">${hbIcons[i]?`<img alt="" src="${hbIcons[i]}">`:''}<div><b>${W.name}</b>${dots(l)}<small>${lk?'Found in gifts':t?`${W.desc} Now ${t}.`:W.desc}</small></div><button data-gu="${W.k}"${lk||l>=5||CAR.cr<c?' disabled':''}>${lk?'Locked':l>=5?'Full':`${c} cr`}</button></div>`;}).join('')+'<p class="sub">Levels count against aliens, not other players. Hit an alien in the eyes for a critical hit.</p>';
 else if(carTab==='go')h='<p class="sub">Three new goals every day. Each one pays 60 XP and 50 credits.</p>'+CAR.dg.map(g=>{const D=DAILY[g.i];return`<div class="uc${g.ok?' ok':''}"><div><b>${D[2]}</b><span class="pb"><i style="width:${Math.round(g.n/D[1]*100)}%"></i></span></div><span class="n">${g.ok?'Done':`${g.n} / ${D[1]}`}</span></div>`;}).join('');
 else if(carTab==='ac')h=`<p class="sub">${CAR.ach.length} of ${ACH.length} unlocked</p>`+ACH.map(A=>{const ok=CAR.ach.includes(A.k),v=Math.min(A.v,statOf(A.s));return`<div class="uc${ok?' ok':''}"><div><b>${A.n}</b><small>${A.d}</small></div><span class="n">${ok?'Done':`${v} / ${A.v}`}</span></div>`;}).join('');
 else{const s=CAR.st,rec=Object.entries(CAR.rec).sort((x,y)=>y[1]-x[1]),row=(t,v)=>`<div class="uc"><div><b>${t}</b></div><span class="n">${v}</span></div>`;
  h=row('Worlds visited',`${CAR.wv.length} / ${LANDABLE.length}`)+row('Samples found',s.samp)+row('Aliens defeated',s.kills)+row('Queens defeated',s.queens)+row('Raiders shot down',s.raid)+row('Story missions finished',`${CAR.story} / 10`)+row('Best survival wave',s.best||'None yet')+rec.map(([k,v])=>row(`Survival on ${PLAN[k].name}`,`Wave ${v}`)).join('');}
 $('crBody').innerHTML=h;}
$('crTabs').onclick=e=>{const b=e.target.closest('button');if(b){carTab=b.dataset.t;renderCareer();$('career').querySelector('.panel').scrollTop=0;}};
$('crBody').onclick=e=>{const b=e.target.closest('button[data-u]');if(b)buyUpg(b.dataset.u);const g=e.target.closest('button[data-gu]');if(g)buyGun(g.dataset.gu);};
$('crX').onclick=()=>overClose('career');$('carB').onclick=e=>{e.currentTarget.blur();openCareer();};$('carM').onclick=()=>openCareer();
for(const id of['career','gifts','pick'])$(id).addEventListener('click',e=>{if(e.target.id===id)overClose(id);});
carChip();
/* ---------- fights on the ground: Survival, and the story's defences, hunts and boss ---------- */
// One engine runs them all. In a crew the leader's game decides what spawns, how the beacon is doing and when it ends,
// and shares it a few times a second; everyone else follows along.
const WV={on:false,kind:'sv',wave:0,max:0,ph:'prep',t:0,q:[],sT:0,hp:100,hpM:100,lives:0,score:0,kc:[0,0,0,0,0],bc:false,bx:0,bz:0,hitT:0,cb:null,cut:null,k:'',endT:0,endW:0,endS:0,lost:0,koP:false,n0:0};
const SV_W=['moon','mars','europa','io','glacia','verdara','prism','sahr','kora','nyx','boreal','tessar'];

/* the beacon: a glowing mast with a light column you can see from far away */
let relays=[];
function makeRelay(x,z,col,mini){const g=new THREE.Group(),y=groundAt(x,z),dark=std(0x2b3038,{metalness:.6,roughness:.4,envMap:envT}),pale=std(0xdfe4ea,{metalness:.3,roughness:.35,envMap:envT}),add=(geo,m,px,py,pz,rx,rz)=>{const o=new THREE.Mesh(geo,m);o.position.set(px||0,py||0,pz||0);o.rotation.set(rx||0,0,rz||0);o.castShadow=true;g.add(o);return o;};
 for(let i=0;i<3;i++){const a=i*2.094,l=add(new THREE.CylinderGeometry(.07,.11,1.9,8),dark,Math.cos(a)*.75,.6,Math.sin(a)*.75);l.rotation.set(Math.sin(a)*-.62,0,Math.cos(a)*.62);const f=add(new THREE.CylinderGeometry(.24,.3,.12,12),dark,Math.cos(a)*1.25,-.02,Math.sin(a)*1.25);f.castShadow=false;}
 add(new THREE.CylinderGeometry(.42,.55,.5,8),pale,0,1.25);add(new THREE.CylinderGeometry(.12,.2,1.5,10),dark,0,2.1);add(new THREE.TorusGeometry(.62,.06,8,30),pale,0,2.95,0,PI/2);
 for(let i=0;i<4;i++){const a=i*PI/2+.4;add(new THREE.BoxGeometry(.08,.7,.16),pale,Math.cos(a)*.62,3.2,Math.sin(a)*.62).rotation.y=-a;}
 mergeStatic(g,new Set());
 const core=new THREE.Mesh(new THREE.OctahedronGeometry(.36,0),new THREE.MeshBasicMaterial({color:col,toneMapped:false}));core.position.y=3.15;core.scale.y=1.5;g.add(core);
 const gl=glowSprite(col,.8,4.2);gl.position.y=3.15;g.add(gl);
 const bg=new THREE.CylinderGeometry(.22,.3,90,14,1,true);bg.translate(0,48.4,0);const bm=new THREE.Mesh(bg,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));bm.visible=!mini;g.add(bm);
 g.position.set(x,y,z);scene.add(g);const c=box(x-.7,y-1,z-.7,x+.7,y+3.4,z+.7);envCols.push(c);refreshShip();
 const R={g,x,z,y,core,gl,bm,c,col,lit:true,w:world};relays.push(R);return R;}
function relayCol(R,col,op){R.core.material.color.setHex(col);R.gl.material.color.setHex(col);R.bm.material.color.setHex(col);R.op=op;}
function dropRelay(R){const i=relays.indexOf(R);if(i<0)return;relays.splice(i,1);scene.remove(R.g);disposeObj(R.g);const j=envCols.indexOf(R.c);if(j>=0)envCols.splice(j,1);refreshShip();}
function updRelays(dt){for(const R of relays){R.core.rotation.y+=dt*1.5;R.core.position.y=3.15+Math.sin(time*2)*.06;{const d=Math.hypot(R.x-pl.p.x,R.z-pl.p.z);R.bm.material.opacity=(R.op||.16)*(.35+1.4*sm(8,90,d));}R.gl.material.opacity=(R.lit?.75:.25)+.15*Math.sin(time*4);}}
// a fairly level, dry and open place, the same on every device for the same seed
function flatSpot(seed,r0,r1,ox,oz){const r=rng(seed);let best=[40,40],bs=1e9;for(let i=0;i<70;i++){const a=r()*6.283,d=r0+r()*(r1-r0),x=(ox||0)+Math.cos(a)*d,z=(oz||0)+Math.sin(a)*d,y=cfg.at(x,z);
  if(Math.hypot(x,z)>(cfg.limit||500)-40||Math.hypot(x,z)<28||cfg.sea!=null&&y<cfg.sea+1.2)continue;let s=0;for(let k=0;k<6;k++){const b=k*1.047;s=Math.max(s,Math.abs(cfg.at(x+Math.cos(b)*3,z+Math.sin(b)*3)-y),Math.abs(cfg.at(x+Math.cos(b)*14,z+Math.sin(b)*14)-y)*.3);}
  if(envCols.some(b=>b.on!==false&&x>b.x0-3&&x<b.x1+3&&z>b.z0-3&&z<b.z1+3))s+=3;if(s<bs){bs=s;best=[x,z];}}return best;}

/* ---------- starting, running and ending ---------- */
const wvPlayers=()=>netMode?1+[...remote.values()].filter(r=>r.d.g===gal&&r.d.w===world).length:1;
let wvRelay=null;
// o: kind (sv, def, hunt, boss), x and z of the beacon, max waves, list of types, col, done(), fail()
function wvStart(o){wvStop();clearAliens();evStop();Object.assign(WV,{on:true,kind:o.kind,wave:0,max:o.max||0,ph:'prep',t:o.prep!=null?o.prep:8,q:o.list?o.list.slice():[],sT:0,hpM:o.hp||(o.kind==='sv'?170:120),hp:o.hp||(o.kind==='sv'?170:120),lives:1+wvPlayers(),score:0,kc:[0,0,0,0,0],bc:o.kind==='sv'||o.kind==='def',bx:o.x,bz:o.z,hitT:0,cb:o.done||null,cut:o.fail||null,k:world,lost:0,koP:ko,n0:o.list?o.list.length:0,list:o.list||null});
 resetPerks();if(WV.bc)wvRelay=o.relay||makeRelay(o.x,o.z,0x4ad8ff);WV.ownR=WV.bc&&!o.relay;lastPres='';}
function wvStop(){if(!WV.on)return;WV.on=false;WV.boss=null;perksShow(false);resetPerks();if(wvRelay&&WV.ownR)dropRelay(wvRelay);wvRelay=null;clearAliens();foeQ.clear();$('bossBar').hidden=true;setObj(null);marks.delete('beacon');lastPres='';}
// what a wave is made of: tougher kinds join in as it goes on, and a queen leads every tenth
function waveList(w,n){const L=[];let b=(4+w*2.3)*(1+.55*(n-1));if(w%10===0){L.push(4);b*=.45;}
 const P=[[0,1,10]];if(w>=2)P.push([1,.5,8]);if(w>=3)P.push([2,1.6,5]);if(w>=5)P.push([3,5,2.2]);if(w===5){L.push(3);b-=4;}
 while(b>0){let s=0;for(const p of P)s+=p[2];let r=Math.random()*s,p=P[0];for(const c of P){if((r-=c[2])<=0){p=c;break;}}L.push(p[0]);b-=p[1];}
 return L.sort(()=>Math.random()-.5).sort((a,b)=>(b===4)-(a===4));}
function wvWave(){WV.wave++;WV.ph='fight';WV.sT=0;if(WV.kind==='sv')WV.q=waveList(WV.wave,wvPlayers());else if(WV.kind==='def')WV.q=waveList(WV.wave+(WV.easy||0),1);else WV.q=(WV.list||[0]).slice();
 wvSay();lastPres='';}
function wvSay(){const q=WV.kind==='sv'&&WV.wave%10===0||WV.kind==='boss';if(WV.kind==='sv')banner(q?'Boss wave':'Survival',`Wave ${WV.wave}`,q?'A Brood Queen is coming. Jump when she slams the ground.':WV.wave===2?'Skitters: small, fast and weak.':WV.wave===3?'Spitters keep back and throw acid. Keep moving.':WV.wave===5?'Brutes hit hard. Freeze them, then shoot.':'Protect the beacon.',q?'#ff3aa0':'#4ad8ff');
 else if(q)banner('Warning','Brood Queen','Jump when she slams the ground. Dodge when she rears up.','#ff3aa0');}
const heroAt=()=>WV.bc?[WV.bx,WV.bz]:[pl.p.x,pl.p.z];
function wvSim(dt){const alive=aliens.reduce((n,a)=>n+(a.dead?0:1),0);
 if(ko&&!WV.koP)wvLife();WV.koP=ko;
 if(WV.ph==='prep'||WV.ph==='rest'){if((WV.t-=dt)<=0)wvWave();return;}
 if(WV.ph!=='fight')return;
 if(WV.q.length&&(WV.sT-=dt)<=0&&alive<foeCap()){const ty=WV.q.shift(),[cx,cz]=heroAt(),s=alienSpot(cx,cz,AT[ty].boss?34:26,48)||alienSpot(cx,cz,18,60);WV.sT=Math.max(.3,1.3-WV.wave*.06);
  if(s){const n=wvPlayers(),A=newAlien(s[0],s[1],ty,(WV.kind==='sv'?1+.05*(WV.wave-1):1)*(AT[ty].boss?(WV.kind==='boss'?1:.75)*(1+.6*(n-1)):1));A.yaw=Math.atan2(A.x-cx,A.z-cz);aliens.push(A);if(near2(s,70)){spark(new V3(s[0],A.y+.5,s[1]),0xb45aff,3*AT[ty].s);if(AT[ty].boss){sfx.boom(1);shake=Math.max(shake,.1);}}}else WV.q.push(ty);}
 if(WV.bc&&WV.hp<=0){wvLose('The beacon was destroyed');return;}
 if(!WV.q.length&&!aliens.some(a=>!a.dead)){// wave cleared (count again: the last one may have just arrived)
  wvCleared();if(WV.kind==='sv'){WV.ph='rest';WV.t=14;WV.hp=Math.min(WV.hpM,WV.hp+.15*WV.hpM);lastPres='';}
  else if(WV.kind==='def'&&WV.wave<WV.max){WV.ph='rest';WV.t=5;}
  else{const cb=WV.cb;wvStop();if(cb)cb();}}}
const near2=(s,d)=>Math.hypot(s[0]-pl.p.x,s[1]-pl.p.z)<d;
function wvLife(){if(WV.kind!=='sv')return;WV.lives--;lastPres='';if(WV.lives<0)wvLose('No lives left');}
function wvCleared(){sfx.chime();if(WV.kind!=='sv')return;const w=WV.wave;gain(10+w*5,8+w*4);bump('waves');if(w%5===0)giftAdd(1,`Wave ${w} cleared`);if(w>CAR.st.best){CAR.st.best=w;carDirty=true;checkAch();}if(w>(CAR.rec[world]||0)){CAR.rec[world]=w;carDirty=true;}
 banner('Survival',`Wave ${w} cleared`,'Pick an upgrade. The next wave is on its way.','#7dff9a');perksOffer();}
function wvLose(why){const kind=WV.kind,cut=WV.cut;if(kind==='sv'){WV.endT=netMode?8:0;WV.endW=WV.wave;WV.endS=WV.score;WV.endY=why;wvResult(why);}wvStop();if(kind!=='sv'&&cut)cut(why);}
function wvResult(why){const w=WV.wave,cl0=WV.ph==='fight'?w-1:w,k=WV.kc.reduce((a,b)=>a+b,0),best=CAR.st.best;sfx.boom(.5);
 showResult({small:'Survival on '+dest(world).name,big:cl0>0?`You held for ${cl0} wave${cl0>1?'s':''}`:'The beacon fell on wave 1',sub:why+'.',rows:[['Score',WV.score.toLocaleString()],['Aliens defeated',k],['Your best wave',best||'None yet']],
  btns:foeSim()?[['Try again',()=>svHere()],['Keep exploring',null]]:[['Keep exploring',null]]});}

/* what the crew shares: my state if I lead, theirs if I follow */
function wvPres(){if(!netMode||!amLeader())return null;if(!WV.on)return WV.endT>0?{o:2,k:WV.endW,s:WV.endS,b:WV.endY==='No lives left'?1:0}:null;const a=[];for(const x of aliens)if(!x.dead)a.push(x.id,x.ty,Math.round(x.x*10)/10,Math.round(x.z*10)/10,r2(Math.atan2(Math.sin(x.yaw),Math.cos(x.yaw))),Math.ceil(x.hp/x.hm*100),(x.frz>0?1:0)|(x.bub>0?2:0)|(x.rear>.2?4:0));
 return{o:1,k:WV.wave,h:WV.ph==='fight'?1:WV.ph==='rest'?2:0,t:Math.ceil(WV.t),p:Math.ceil(WV.hp),l:WV.lives,s:WV.score,c:WV.kc,x:r2(WV.bx),z:r2(WV.bz),q:WV.q.length,a};}
function cleanWv(e){if(!e||typeof e!=='object')return null;const I=(v,m)=>Number.isInteger(v)?cl(v,0,m):0;if(e.o===2)return{o:2,k:I(e.k,999),s:I(e.s,1e9),b:e.b===1};if(e.o!==1||!Number.isFinite(e.x)||!Number.isFinite(e.z))return null;
 const a=[];if(Array.isArray(e.a)&&e.a.length<=ALIEN_MAX*7&&e.a.length%7===0&&e.a.every(Number.isFinite))for(let i=0;i<e.a.length;i+=7){const v=e.a.slice(i,i+7);if(Number.isInteger(v[0])&&AT[v[1]])a.push([v[0],v[1],cl(v[2],-2e3,2e3),cl(v[3],-2e3,2e3),cl(v[4],-7,7),cl(v[5],0,100),v[6]|0]);}
 return{o:1,k:I(e.k,999),h:I(e.h,2),t:I(e.t,99),p:cl(Number.isFinite(e.p)?e.p:0,0,1e3),l:Number.isInteger(e.l)?cl(e.l,-1,99):0,s:I(e.s,1e9),c:arrN(e.c,5,1e5)||[0,0,0,0,0],x:cl(e.x,-2e3,2e3),z:cl(e.z,-2e3,2e3),q:I(e.q,999),a};}
let wvSeen=null;
function wvFollow(dt){const L=remote.get(leaderId()),e=L&&L.d.en,here=L&&L.d.g===gal&&L.d.w===world;
 if(!e||!here||e.o!==1){if(!WV.on)return;if(e&&e.o===2){WV.wave=e.k;WV.score=e.s;wvResult(e.b?'No lives left':'The beacon was destroyed');wvStop();return;}if((WV.lost+=dt)>(L?3:14))wvStop();return;}
 if(!groundWorld())return;
 if(!WV.on){wvStart({kind:'sv',x:e.x,z:e.z});WV.kc=e.c.slice();WV.wave=e.k;WV.ph=['prep','fight','rest'][e.h];toast('Your crew is defending a beacon. Follow the marker.',4000);}
 WV.lost=0;if(e===wvSeen){if(WV.ph!=='fight')WV.t-=dt;return;}wvSeen=e;
 const was=WV.ph,ph=['prep','fight','rest'][e.h];for(let i=0;i<5;i++){const d=e.c[i]-WV.kc[i];if(d>0)foeKilled(i,d);}
 if(e.k>WV.wave){WV.wave=e.k;WV.ph=ph;wvSay();}WV.score=e.s;WV.lives=e.l;if(e.p<WV.hp)WV.hitT=.4;WV.hp=e.p;WV.t=e.t;WV.qn=e.q;
 if(ph==='rest'&&was==='fight'){WV.ph=ph;wvCleared();}WV.ph=ph;
 const ids=new Set();for(const v of e.a){ids.add(v[0]);let a=aliens.find(o=>o.id===v[0]);if(!a){a=newAlien(v[2],v[3],v[1]);a.id=v[0];a.yaw=v[4];a.hm=100;aliens.push(a);}a.nx=v[2];a.nz=v[3];a.nyaw=v[4];if(v[5]<a.hp-1)a.shown=2.5;a.hp=v[5];a.frz=v[6]&1?.5:0;a.bub=v[6]&2?2.4:0;a.rear=v[6]&4?1:0;}
 for(let i=aliens.length-1;i>=0;i--)if(!ids.has(aliens[i].id)){const a=aliens[i];if(!a.dead)dieFx(a.x,a.y,a.z,a.ty);aliens.splice(i,1);}}
function wvEvent(id,e){// messages between the leader and the crew
 if(e.k==='ah'&&amLeader()&&WV.on&&Array.isArray(e.h)){for(const h of e.h.slice(0,12)){if(!Array.isArray(h)||h.length!==5||!h.every(Number.isFinite))continue;const a=aliens.find(o=>o.id===h[0]);if(a)alienTake(a,cl(h[1],0,400),cl(h[2],-20,20),cl(h[3],-20,20),h[4]===1?'freeze':h[4]===2?'bubble':null);}}
 else if(e.k==='as'&&id===leaderId()&&WV.on&&arrN(e.o,3,5e3)&&(e.y===1||arrN(e.d,3,60)))foeShow({y:e.y===1?1:0,b:e.b===1?1:0,o:e.o,d:e.d});
 else if(e.k==='pk'&&amLeader()&&WV.on){if(e.p==='fix')WV.hp=Math.min(WV.hpM,WV.hp+.4*WV.hpM);else if(e.p==='life')WV.lives=Math.min(99,WV.lives+1);lastPres='';}}

/* ---------- perks: pick one of three between waves ---------- */
const PERKS={dmg:['Overcharge','+25% damage to aliens',()=>PK.dmg*=1.25],cd:['Quick hands','Weapons ready 20% sooner',()=>PK.cd*=.8],mv:['Light boots','Move 12% faster',()=>PK.mv*=1.12],arm:['Thick plating','Take 20% less damage',()=>PK.arm*=.8],jet:['Big tank','+50% jetpack fuel',()=>PK.jet+=1.25],
 boom:['Blast rounds','Hits also hurt aliens nearby',()=>PK.boom=PK.boom?PK.boom+.2:.35],vamp:['Siphon','Heal 4 for every alien defeated',()=>PK.vamp+=4],ice:['Cold rounds','15% of hits freeze',()=>PK.ice+=.15],fix:['Patch the beacon','Restore 40% of its health',()=>wvTeam('fix')],life:['Second wind','One more life for the team',()=>wvTeam('life')]};
let perkL=[],perkT=0;
function wvTeam(p){if(foeSim())wvEventSelf(p);else netEvent({k:'pk',p});}
function wvEventSelf(p){if(p==='fix')WV.hp=Math.min(WV.hpM,WV.hp+.4*WV.hpM);else WV.lives++;lastPres='';}
function perksOffer(){const P=Object.keys(PERKS).filter(k=>!(k==='fix'&&WV.hp>WV.hpM*.75));perkL=[];while(perkL.length<3)perkL.push(P.splice(Math.floor(Math.random()*P.length),1)[0]);
 $('perks').innerHTML='<small>Pick an upgrade</small><div>'+perkL.map((k,i)=>`<button data-i="${i}"><kbd>${i+1}</kbd><b>${PERKS[k][0]}</b><span>${PERKS[k][1]}</span></button>`).join('')+'</div>';perkT=13;perksShow(true);}
function perksShow(on){$('perks').hidden=!on;if(!on)perkL=[];else if(gpOn){const b=$('perks').querySelector('button');b&&b.focus();}}
function perkPick(i){const k=perkL[i];if(!k)return;PERKS[k][2]();sfx.chime();toast(`${PERKS[k][0]}: ${PERKS[k][1].toLowerCase()}`,2200);perksShow(false);}
$('perks').onclick=e=>{const b=e.target.closest('button');if(b)perkPick(+b.dataset.i);};
addEventListener('keydown',e=>{const m=/^Digit([1-3])$/.exec(e.code);if(m&&perkL.length&&!menuOpen&&!(e.target&&e.target.tagName==='INPUT')){e.stopImmediatePropagation();e.preventDefault();perkPick(+m[1]-1);}},true);

/* ---------- the frame ---------- */
let radT=0,objKey='';
function updWaves(dt){updRelays(dt);WV.hitT-=dt;if(WV.endT>0&&(WV.endT-=dt)<=0)lastPres='';if(!started)return;
 if(netMode&&!foeSim())wvFollow(dt);
 if(!WV.on)return;
 if(world!==WV.k||!groundWorld()){if(WV.kind==='sv')toast('You left the beacon. Survival is over.',3000);wvStop();return;}
 if(foeSim()){wvSim(dt);if(!WV.on)return;}
 if(perkL.length&&(perkT-=dt)<=0){perkPick(0);}
 if(wvRelay&&WV.bc){const f=WV.hp/WV.hpM;relayCol(wvRelay,WV.hitT>0?0xffffff:f>.5?0x4ad8ff:f>.25?0xffb020:0xff4040,.16);marks.set('beacon',{x:WV.bx,y:wvRelay.y+4.4,z:WV.bz,n:WV.kind==='sv'?'Beacon':'Relay',c:f>.5?'#4ad8ff':f>.25?'#ffb020':'#ff5a4a'});}
 const left=foeSim()?WV.q.length+aliens.filter(a=>!a.dead).length:(WV.qn||0)+aliens.length,f=Math.max(0,WV.hp/WV.hpM);
 // the boss bar
 let B=null;for(const a of aliens)if(!a.dead&&AT[a.ty].boss)B=a;$('bossBar').hidden=!B;if(B)$('bossI').style.width=Math.max(0,B.hp/B.hm*100)+'%';
 const wait=WV.ph!=='fight';
 if(WV.kind==='sv')setObj({t:wait?(WV.wave?`Wave ${WV.wave+1} in ${Math.max(0,Math.ceil(WV.t))}`:`First wave in ${Math.max(0,Math.ceil(WV.t))}`):`Wave ${WV.wave} · ${left} left`,s:`Lives ${Math.max(0,WV.lives)} · Score ${WV.score.toLocaleString()}`,l:'Beacon',p:f,c:f>.5?'#4ad8ff':f>.25?'#ffb020':'#ff5a4a',rad:true});
 else if(WV.kind==='def')setObj({t:'Defend the relay',s:wait?`Wave ${WV.wave+1} of ${WV.max} in ${Math.max(0,Math.ceil(WV.t))}`:`Wave ${WV.wave} of ${WV.max} · ${left} left`,l:'Relay',p:f,c:f>.5?'#4ad8ff':f>.25?'#ffb020':'#ff5a4a',rad:true});
 else if(WV.kind==='hunt')setObj({t:WV.title||'Clear the aliens',s:wait?'Something is moving out there':`${left} left`,p:WV.n0?1-left/WV.n0:null,rad:true});
 else setObj({t:'Defeat the Brood Queen',s:'Jump when she slams · dodge when she charges',rad:true});}

/* the objective card with its little radar, and the marker that points the way */
let objNow=null;
function setObj(o){objNow=o;const el=$('obj');el.hidden=!o||!started;document.documentElement.classList.toggle('mis',!el.hidden);if(!o){objKey='';return;}const k=[o.t,o.s,o.l,o.p==null?'':Math.round(o.p*100),o.c,!!o.rad].join('|');if(k===objKey)return;objKey=k;$('objT').textContent=o.t;$('objS').textContent=o.s||'';$('objB').hidden=o.p==null;if(o.p!=null){$('objL').textContent=o.l||'';$('objI').style.width=Math.round(cl(o.p,0,1)*100)+'%';$('objI').style.background=o.c||'#4ad8ff';}$('radar').hidden=!o.rad;}
const _ml=new Map(),marks=new Map(),markEl=new Map(),_mk=new V3();
function updMarks(){const show=started&&!menuOpen&&!panelOpen&&!PHO.on&&!busy;_ml.clear();for(const[k,el]of markEl)if(!marks.has(k)){el.remove();markEl.delete(k);}
 for(const[k,m]of marks){let el=markEl.get(k);if(!el){el=document.createElement('div');el.className='mark';el.innerHTML='<i></i><b></b>';$('marks').appendChild(el);markEl.set(k,el);}
  if(!show||!m.g&&Math.hypot(m.x-pl.p.x,m.z-pl.p.z)<9&&Math.abs(m.y-pl.p.y)<12){el.style.display='none';continue;}
  const cam=m.g?farCam:camera;_mk.set(m.x,m.y,m.z);const dist=m.g?cam.position.distanceTo(_mk):Math.hypot(m.x-pl.p.x,m.z-pl.p.z);_mk.applyMatrix4(cam.matrixWorldInverse);const behind=_mk.z>-.1;let x,y;const f=1/Math.tan(cam.fov*PI/360),asp=cam.aspect,z=Math.max(.1,Math.abs(_mk.z));x=_mk.x*f/asp/z;y=_mk.y*f/z;
  if(behind){const l=Math.hypot(x,y)||1;x=x/l*3;y=-Math.abs(y/l*3)-.6;}
  const mx=1-74/innerWidth*2,my=1-96/innerHeight*2,off=behind||Math.abs(x)>mx||Math.abs(y)>my;if(off){const s=Math.min(mx/Math.max(1e-3,Math.abs(x)),my/Math.max(1e-3,Math.abs(y)),1);const ang=Math.atan2(x,y);x*=s;y*=s;el.firstChild.style.transform=`rotate(${ang}rad)`;}
  el.classList.toggle('off',off);el.style.display='';el.style.setProperty('--mc',m.c||'#4ad8ff');el.style.transform=`translate(${(x*.5+.5)*innerWidth}px,${(-y*.5+.5)*innerHeight}px) translate(-50%,-50%)`;el.lastChild.textContent=m.nd?m.n:`${m.n} · ${fmtD(dist)}`;
  // several of the same thing off screen: only the nearest keeps its label
  el.lastChild.style.visibility='';if(off){const q=_ml.get(m.n);if(q&&q.d<=dist)el.lastChild.style.visibility='hidden';else{if(q)q.el.lastChild.style.visibility='hidden';_ml.set(m.n,{el,d:dist});}}}
 if(objNow&&objNow.rad&&(radT-=1)<=0){radT=5;drawRadar();}}
function drawRadar(){const c=$('radar'),x=c.getContext('2d'),W=c.width,R=W/2,rg=55,cy=Math.cos(pl.yaw),sy=Math.sin(pl.yaw);x.clearRect(0,0,W,W);x.fillStyle='rgba(8,14,24,.8)';x.beginPath();x.arc(R,R,R-1,0,7);x.fill();x.strokeStyle='rgba(120,200,255,.35)';x.lineWidth=2;for(const q of[.5,.97]){x.beginPath();x.arc(R,R,R*q,0,7);x.stroke();}
 const dot=(wx,wz,col,s,edge)=>{let dx=wx-pl.p.x,dz=wz-pl.p.z,rx=(dx*cy-dz*sy)/rg,ry=(dx*sy+dz*cy)/rg;const l=Math.hypot(rx,ry);if(l>.93){if(!edge)return;rx*=.93/l;ry*=.93/l;}x.fillStyle=col;x.beginPath();x.arc(R+rx*R,R+ry*R,s,0,7);x.fill();};
 if(WV.bc)dot(WV.bx,WV.bz,'#4ad8ff',7,true);for(const r of remote.values())if(r.vis)dot(r.av.g.position.x,r.av.g.position.z,'#7dff9a',5,true);
 for(const a of aliens)if(!a.dead)dot(a.x,a.z,a.ty===4?'#ff3aa0':a.ty===3?'#ffa040':'#ff5a4a',a.ty===4?10:a.ty===3?7:a.ty===1?3.5:5,true);
 x.fillStyle='#fff';x.beginPath();x.moveTo(R,R-9);x.lineTo(R+6,R+7);x.lineTo(R-6,R+7);x.fill();}
// the big announcement in the middle of the screen
function banner(small,name,sub,col){const B=$('evBan');if(smallHud())radW=Math.max(radW,3.8);B.style.setProperty('--ec',col||'#ffb020');B.querySelector('small').textContent=small;$('evName').textContent=name;$('evSub').textContent=sub||'';B.classList.remove('on');void B.offsetWidth;B.classList.add('on');}

/* ---------- results and pickers ---------- */
let resB=[],resDone=null;
function showResult(o){$('resS').textContent=o.small;$('resB').textContent=o.big;$('resT').textContent=o.sub||'';$('resR').innerHTML='';for(const[a,b]of o.rows||[]){const d=document.createElement('div');const s=document.createElement('span');s.textContent=a;const v=document.createElement('b');v.textContent=b;d.append(s,v);$('resR').appendChild(d);}
 resB=o.btns;$('resBt').innerHTML='';o.btns.forEach(([n],i)=>{const b=document.createElement('button');b.textContent=n;b.className=i?'':'flyb';b.dataset.i=i;$('resBt').appendChild(b);});overOpen('result');}
$('resBt').onclick=e=>{const b=e.target.closest('button');if(!b)return;const f=resB[+b.dataset.i][1];overClose('result');if(f)f();};
function showPick(title,sub,cards,on){$('pkH').textContent=title;$('pkS').textContent=sub;$('pkL').innerHTML=cards.map((c,i)=>`<button class="pc${c.cls?' '+c.cls:''}" data-i="${i}"${c.off?' disabled':''} style="--dc:${c.col||'#ff5a1f'}"><i></i><span><b>${c.n}</b><small>${c.d}</small></span>${c.r?`<em>${c.r}</em>`:''}</button>`).join('');
 $('pkL').onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled){overClose('pick');on(+b.dataset.i);}};$('menu').hidden=true;overOpen('pick');$('pick').querySelector('.panel').scrollTop=0;}
$('pkX').onclick=()=>overClose('pick');

/* ---------- getting there ---------- */
// put me (and the ship) somewhere straight away, behind a short fade
async function jumpTo(k,gi,outAt){if(busy)return false;busy=true;closeMenu();closePanels();const F=$('fade'),P=PLAN[k],g=P?P.gi:gi;$('fadeTxt').textContent=P?P.name:'Space';F.style.opacity=1;await wait(700);
 if(drv){drv=null;}piloting=false;if(g!==gal){gal=g;loadGalaxy(gal);}clearBolts();while(relays.length)dropRelay(relays[0]);SH.g=gal;SH.at=k;SH.br=0;SH.pf=0;SH.kit=0;att=true;onboard=true;
 if(P){hatchTo=hatchP=1;SH.hatch=1;orbitOf=k;}else{hatchTo=hatchP=0;SH.hatch=0;placeShipNear(outAt&&PLAN[outAt]?outAt:GALS[gal].arr);}
 bumpShip();updShipXf();pl.v.set(0,0,0);pl.p.set(0,1.6,2.5);pl.yaw=0;pl.pitch=0;setWorld(k);
 await wait(600);F.style.opacity=0;await wait(500);busy=false;padKey='';renderPad();return true;}
// Survival right here: beacon near the landing site, me beside it
function svHere(){if(!groundWorld()){toast('Land on a world with solid ground first.');return;}if(netMode&&!amLeader()){toast('Only the crew leader can start Survival.');return;}if(drv)exitVeh(true);storyStop();
 const[x,z]=flatSpot(977+world.length*31+world.charCodeAt(0),50,120);closeMenu();
 wvStart({kind:'sv',x,z,prep:10});pl.p.set(x,groundAt(x,z+7)+.1,z+7);pl.v.set(0,0,0);pl.yaw=0;pl.pitch=.05;onboard=false;refreshNear(true);crewOpen=false;renderCrew();
 hp=100;banner('Survival','Hold the beacon','Aliens are coming for it. Stay close and keep it standing.','#4ad8ff');}
async function svGo(k){if(await jumpTo(k))svHere();}
function svPick(){showPick('Survival','Defend a beacon against waves of aliens. Pick a world.',SV_W.map(k=>{const P=PLAN[k];return{n:P.name,d:`${GALS[P.gi].name} · gravity ${P.g} m/s²`,col:P.dot,r:CAR.rec[k]?`Wave ${CAR.rec[k]}`:''};}),i=>{if(!started)startGame();svGo(SV_W[i]);});}
$('svB').onclick=e=>{e.currentTarget.blur();svPick();};
$('svM').onclick=()=>{if(netMode)svHere();else if(groundWorld())svHere();else svPick();};
/* ---------- raiders: dogfights in space ---------- */
// Pirate darts that jump you while you fly the ship or your scout. Both now carry lasers. Whoever is being chased runs
// the fight in their own game; crewmates nearby see it and can join in from their scouts.
let raidersOn=true;try{raidersOn=localStorage.getItem('astro.raiders')!=='0';}catch(_){}
function setRaiders(on){raidersOn=on;try{localStorage.setItem('astro.raiders',on?'1':'0');}catch(_){}$('raidM').textContent=on?'On':'Off';if(!on&&RD.on&&!RD.story)rdStop();}
const RD={on:false,story:false,list:[],t:0,next:80,sh:100,shT:0,cd:0,al:1,cb:null,cut:null,n:0,q:[],id:0,lostT:0};
const RD_MAX=6,RB_MAX=72,RB=[];
const craft=()=>world==='orbit'?(piloting?SHIP:drv===SCV?SO:null):null;
const spaceGuns=()=>!!craft()&&!busy;
// the dart: an original three-pronged hull, one mesh with painted corners, plus a glow
const paintG=(g,hex)=>{const c=new THREE.Color(hex),n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);g.setAttribute('color',new THREE.BufferAttribute(a,3));if(g.attributes.uv)g.deleteAttribute('uv');return g;};
const RDG=(()=>{const L=[],add=(g,hex,x,y,z,rx,ry,rz,sx,sy,sz)=>{const m=new THREE.Mesh(paintG(g,hex));m.position.set(x||0,y||0,z||0);m.rotation.set(rx||0,ry||0,rz||0);m.scale.set(sx||1,sy||1,sz||1);L.push(m);};
 add(new THREE.ConeGeometry(1.5,8,6),0x2a2d36,0,0,-1.5,-PI/2,0,0,1,1,.6);add(new THREE.CylinderGeometry(1.5,1.1,3.6,6),0x3a3f4b,0,0,4.2,-PI/2,0,0,1,1,.6);
 add(new THREE.SphereGeometry(.8,12,8),0xff5a2a,0,.55,-.6,0,0,0,.8,.7,1.9);
 for(const s of[-1,1]){add(new THREE.BoxGeometry(6,.3,2.2),0x4a1a1e,s*3.4,-.1,3.4,0,s*.5,s*-.16);add(new THREE.ConeGeometry(.42,6.4,5),0x8a2a26,s*5.9,-.65,.8,-PI/2,0,0);add(new THREE.BoxGeometry(.3,2.6,2),0x3a3f4b,s*1.2,1.2,5,-.4,0,s*-.45);}
 return mergeGeos(L);})();
const rdMat=std(0xffffff,{vertexColors:true,metalness:.45,roughness:.4,envMap:envT,flatShading:true,emissive:0x1a0c0a}),rdPool=[];
for(let i=0;i<RD_MAX;i++){const g=new THREE.Group(),m=new THREE.Mesh(RDG,rdMat);g.add(m);const gl=glowSprite(0xff4a2a,.9,6);gl.material.fog=false;gl.position.z=6.4;g.add(gl);g.visible=false;scene.add(g);rdPool.push({g,m,gl});}
// every laser bolt in space is one instance of a stretched box
const rbM=new THREE.InstancedMesh(new THREE.BoxGeometry(.5,.5,16),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false,fog:false}),RB_MAX);rbM.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(RB_MAX*3).fill(1),3);rbM.frustumCulled=false;rbM.count=0;rbM.visible=false;scene.add(rbM);
const _ra=new V3(),_rb=new V3(),_rc=new V3(),_rq=new QT(),_rm=new THREE.Matrix4(),_r1=new V3(1,1,1),_rcol=new THREE.Color();
function rBolt(p,v,mine,dmg){if(RB.length>=RB_MAX)RB.shift();RB.push({p:p.clone(),v:v.clone(),t:1.7,mine,dmg});}

/* my lasers: hold fire; the shot leans toward a raider close to the middle of the screen, so thumbs can hit too */
function rdAim(C){const f=_ra.set(0,0,-1).applyQuaternion(C.q).clone();let best=null,bd=TOUCH||gpOn?.955:.975;for(const r of rdSeen()){_rb.copy(r.p).sub(C.p);const d=_rb.length();if(d>1500)continue;const c=_rb.dot(f)/d;if(c>bd){bd=c;best=r;}}return{f,r:best};}
function spaceFire(){const C=craft();if(!C||busy||menuOpen||panelOpen||PHO.on||RD.cd>time)return;RD.cd=time+.15;const{f,r}=rdAim(C),sp=1500,big=C===SHIP;RD.al=-RD.al;
 const o=_rb.set(RD.al*(big?5.2:2.6),big?-1.2:-.3,big?-14:-3).applyQuaternion(C.q).add(C.p).clone();let d;
 if(r){const t=o.distanceTo(r.p)/sp;d=_rc.copy(r.p).addScaledVector(r.v,t).addScaledVector(C.v,-t).sub(o).normalize().clone();}else d=_rc.copy(C.p).addScaledVector(f,900).sub(o).normalize().clone();
 rBolt(o,d.multiplyScalar(sp).add(C.v),true,14*shipUp);sfx.laser(.55);kick=.4;}
const rdSeen=()=>{const L=RD.list.slice();for(const r of rdNet.values())L.push(...r);return L;};

/* a raid: story missions start their own, otherwise one turns up every few minutes while you fly */
function rdStart(n,o){o=o||{};const C=craft();if(!C)return false;rdStop();Object.assign(RD,{on:true,story:!!o.story,sh:100,shT:0,cb:o.done||null,cut:o.fail||null,n,t:0,lostT:0,wait:o.wave||3,left:n,tough:o.tough||1,ace:o.ace||0});
 banner(o.ace?'Raider ace':'Warning',o.name||'Raiders',o.sub||(TOUCH?'Hold Fire to shoot. Boost outruns them. View shows your ship from outside.':'Hold the mouse button to shoot. Shift outruns them. V changes the view.'),'#ff5a4a');sfx.alarmSting();lastPres='';return true;}
function rdStop(){if(!RD.on)return;RD.on=false;RD.list.length=0;if(RD.obj)setObj(null);RD.obj=false;RD.next=150+Math.random()*120;lastPres='';}
function rdSpawn(C){const ace=RD.ace>0&&RD.left<=RD.ace,s=RD.list.length%2?1:-1;_ra.set(s*rnd(250,520),rnd(-120,220),-rnd(700,1000)).applyQuaternion(C.q).add(C.p);
 RD.list.push({id:++RD.id%900,p:_ra.clone(),v:C.v.clone(),f:C.p.clone().sub(_ra).normalize(),hp:(ace?300:52)*RD.tough,hm:(ace?300:52)*RD.tough,ace,mode:'att',mT:0,fT:rnd(1,2.2),br:0,off:new V3(),bank:0,hit:0});RD.left--;}
function rdBoom(p,s){fromGlobal(_ra.copy(p));spark(_ra,0xffc070,40*s);spark(_ra,0xff5a2a,26*s);spark(_ra,0xffffff,14*s);const d=_ra.length();sfx.boom(cl(1.1-d/1500,.12,1));if(d<250)shake=Math.max(shake,.04);}
function rdKill(r){rdBoom(r.p,r.ace?2:1);const i=RD.list.indexOf(r);if(i>=0)RD.list.splice(i,1);rdPaid(r.ace);lastPres='';}
function rdPaid(ace){gain(ace?80:22,ace?60:14);bump('raid');}
function rdHurt(r,d,far){if(far){netEvent({k:'rh',t:far,i:r.id,d:Math.round(d)});r.hp-=d;r.hit=.15;return;}r.hp-=d;r.hit=.15;if(r.hp<=0)rdKill(r);}
// my shield takes the hits; when it runs out the ship's engines go, or the scout does
function rdHitMe(C,d){d*=armUp;RD.sh-=d;RD.shT=5;hurtT=.35;shake=Math.max(shake,.035);tone(180,70,.2,.12,'square');burst(.2,700,.15);if(RD.sh>0)return;RD.sh=100;
 const cut=RD.cut,st=RD.story;rdBoom(C.p,.7);rdStop();
 if(st){toast('Your shields are gone. The raiders pull back.',3500);if(cut)cut();return;}
 if(C===SHIP){breakEngines();toast('Shields down! The raiders shot out your engines and left.',4000);}else hurt(100,'raider');}
function rdThink(r,C,dt){const to=_ra.copy(C.p).sub(r.p),d=to.length(),cs=C.v.length();let sp=cl(cs*1.12+110,170,900)*(r.ace?1.15:1);r.mT-=dt;
 if(r.mode==='att'){_rb.copy(C.p).addScaledVector(C.v,cl(d/900,0,1.2)).sub(r.p).normalize();if(d<150){r.mode='brk';r.mT=rnd(1.6,2.8);r.off.set(rnd(-1,1),rnd(-1,1),rnd(-1,1)).cross(to).normalize().addScaledVector(r.f,1.1).normalize();}}
 else{_rb.copy(r.off);sp*=1.15;if(r.mT<=0||d>650)r.mode='att';}
 if(d>1500)sp=cs+900;
 for(const o of RD.list)if(o!==r&&o.p.distanceToSquared(r.p)<60*60)_rb.addScaledVector(_rc.copy(r.p).sub(o.p).normalize(),.5);
 const tr=(r.ace?2.3:1.7)*dt,x=r.f.dot(_rb.normalize());_rc.copy(r.f);r.f.lerp(_rb,Math.min(1,tr/Math.max(.05,Math.acos(cl(x,-1,1))))).normalize();
 r.bank+=(cl(_rc.cross(r.f).y*40,-1.1,1.1)-r.bank)*Math.min(1,dt*4);
 r.v.lerp(_rb.copy(r.f).multiplyScalar(sp),Math.min(1,dt*2.4));r.p.addScaledVector(r.v,dt);
 for(const k in SYS){const P=SYS[k];if(r.p.distanceTo(P.p)<P.r*1.04+40)r.p.sub(P.p).setLength(P.r*1.04+40).add(P.p);}
 if(r.mode==='att'&&d<950&&(r.fT-=dt)<=0){_rb.copy(C.p).sub(r.p).normalize();if(_rb.dot(r.f)>.93){r.br=(r.br||0)+1;r.fT=r.br%3?.16:rnd(1.4,2.6)/(r.ace?1.5:1);const bs=820,t=d/bs,er=.012+.02*Math.random();_rb.copy(C.p).addScaledVector(C.v,t).addScaledVector(r.v,-t*.0).sub(r.p).normalize();_rb.x+=rnd(-er,er);_rb.y+=rnd(-er,er);_rb.z+=rnd(-er,er);
   rBolt(_rc.copy(r.p).addScaledVector(r.f,6),_rb.normalize().multiplyScalar(bs),false,r.ace?7:5);if(d<700)sfx.laser(cl(90/(120+d),.05,.4));}else r.fT=.2;}}
// raiders chasing a crewmate, as their game reports them
const rdNet=new Map();
function rdNetUpd(dt){if(!netMode||world!=='orbit'){if(rdNet.size)rdNet.clear();return;}
 for(const[id,r]of remote){const a=r.d.rd;if(!a||r.d.g!==gal||r.d.w!=='orbit'){rdNet.delete(id);continue;}let L=rdNet.get(id);if(!L)rdNet.set(id,L=[]);
  if(L.src!==a){const nx=[];for(const v of a){let o=L.find(q=>q.id===v[0]);if(!o)o={id:v[0],p:new V3(v[1],v[2],v[3]),v:new V3(),f:new V3(),to:new V3(),own:id,bank:0,hit:0,hm:100,ace:v[8]===1};o.v.set(v[1],v[2],v[3]).sub(o.to.lengthSq()?o.to:o.v).multiplyScalar(L.dt?1/Math.max(.05,L.dt):0);o.to.set(v[1],v[2],v[3]);o.f.set(v[4],v[5],v[6]).normalize();o.hp=v[7];nx.push(o);}
   for(const o of L)if(!nx.includes(o)&&o.hp<30)rdBoom(o.p,1);L.length=0;L.push(...nx);L.src=a;L.dt=0;}
  L.dt=(L.dt||0)+dt;for(const o of L){o.p.addScaledVector(o.v,dt);if(o.p.distanceTo(o.to)>900)o.p.copy(o.to);else o.p.lerp(_ra.copy(o.to).addScaledVector(o.v,L.dt),Math.min(1,dt*6));}}
 for(const id of rdNet.keys())if(!remote.has(id))rdNet.delete(id);}
function rdPres(){if(!RD.on||!RD.list.length)return null;return RD.list.slice(0,RD_MAX).map(r=>[r.id,Math.round(r.p.x),Math.round(r.p.y),Math.round(r.p.z),r2(r.f.x),r2(r.f.y),r2(r.f.z),Math.ceil(r.hp/r.hm*100),r.ace?1:0]);}
const cleanRd=a=>Array.isArray(a)&&a.length&&a.length<=RD_MAX&&a.every(v=>arrN(v,9,5e6)&&Number.isInteger(v[0])&&Math.abs(v[4])+Math.abs(v[5])+Math.abs(v[6])>.1)?a:null;
function rdEvent(id,e){if(e.k==='rh'&&e.t===myId&&RD.on){const r=RD.list.find(o=>o.id===e.i);if(r)rdHurt(r,cl(+e.d||0,0,60));}}

function updRaiders(dt){const C=craft();rdNetUpd(dt);
 if(started&&!busy&&!RD.on&&C&&raidersOn&&!ST.on&&!menuOpen&&!SH.br&&(!netMode||piloting||drv===SCV)&&C.v.length()>25&&C.v.length()<12000&&!supOn&&(RD.next-=dt)<=0)rdStart(Math.min(5,2+Math.floor(rankI()/3)));
 if(RD.on){RD.t+=dt;
  if(!C||!started){RD.lostT+=dt;if(RD.lostT>(RD.story?1.2:.3)||!started){const cut=RD.cut;rdStop();if(cut&&started)cut();}}
  else{RD.lostT=0;if(RD.t>1.6&&RD.left>0&&RD.list.length<Math.min(RD.wait,RD_MAX)&&(RD.spT=(RD.spT||0)-dt)<=0){RD.spT=.9;rdSpawn(C);}
   if((RD.shT-=dt)<0)RD.sh=Math.min(100,RD.sh+9*dt);
   let nd=1e9;for(const r of RD.list){rdThink(r,C,dt);nd=Math.min(nd,r.p.distanceTo(C.p));}
   if(!RD.story&&RD.list.length&&nd>5000){toast('You outran the raiders.',2500);rdStop();}
   else if(!RD.left&&!RD.list.length){const cb=RD.cb,n=RD.n;rdStop();sfx.chime();if(!cb){gain(15,10*n);banner('Clear skies','Raiders beaten',`${10*n} credits salvaged from the wrecks`,'#7dff9a');}else cb();}
   if(RD.on){RD.obj=true;setObj({t:RD.title||'Raiders',s:`${RD.left+RD.list.length} left`,l:'Shield',p:RD.sh/100,c:RD.sh>50?'#4ad8ff':RD.sh>25?'#ffb020':'#ff5a4a'});}}}
 // bolts
 for(let i=RB.length-1;i>=0;i--){const b=RB[i];b.t-=dt;let end=b.t<=0||world!=='orbit';const l=b.v.length()*dt;
  if(!end){const hitS=(p,R,v)=>{_ra.copy(b.v).addScaledVector(v,-1).multiplyScalar(dt);const m=_rb.copy(p).sub(b.p),L=_ra.length()||1,t=cl(m.dot(_ra)/(L*L),0,1);return m.addScaledVector(_ra,-t).length()<R;};
   if(b.mine){for(const r of rdSeen())if(hitS(r.p,r.ace?15:12,r.v)){end=true;rdHurt(r,b.dmg,r.own);hitMarkT=.18;sfx.hitOk();fromGlobal(_ra.copy(r.p));spark(_ra,0xffc070,7);break;}}
   else if(C&&hitS(C.p,C===SHIP?14:5,C.v)){end=true;rdHitMe(C,b.dmg);}}
  if(end)RB.splice(i,1);else b.p.addScaledVector(b.v,dt);}
 const vis=world==='orbit';rbM.visible=vis&&RB.length>0;if(rbM.visible){RB.forEach((b,i)=>{fromGlobal(_ra.copy(b.p));_rb.copy(b.v);if(C)_rb.addScaledVector(C.v,-1);fromGlobalD(_rb).normalize();_rq.setFromUnitVectors(ZAX,_rb);_rm.compose(_ra,_rq,_r1);rbM.setMatrixAt(i,_rm);rbM.setColorAt(i,_rcol.setHex(b.mine?COLS[myStyle.a]:0xff3a2a));});rbM.count=RB.length;rbM.instanceMatrix.needsUpdate=true;if(rbM.instanceColor)rbM.instanceColor.needsUpdate=true;}
 // ships and their markers
 const L=vis?rdSeen():[];for(let i=0;i<RD_MAX;i++){const o=rdPool[i],r=L[i];o.g.visible=!!r;if(!r)continue;r.hit-=dt;fromGlobal(_ra.copy(r.p));o.g.position.copy(_ra);if(_ra.lengthSq()>5000*5000){o.g.visible=false;}
  _rb.copy(r.f);fromGlobalD(_rb);_rm.lookAt(_rc.set(0,0,0),_rb,YUP);o.g.quaternion.setFromRotationMatrix(_rm).multiply(_rq.setFromAxisAngle(ZAX,r.bank));o.g.scale.setScalar(r.ace?1.5:1);o.gl.material.opacity=r.hit>0?1:.75+Math.random()*.2;o.gl.scale.setScalar(r.hit>0?16:7);}
 for(let i=0;i<RD_MAX;i++){const r=L[i],k='rd'+i;if(r&&C)marks.set(k,{g:1,x:r.p.x,y:r.p.y,z:r.p.z,n:r.ace?'Ace':'Raider',c:'#ff5a4a'});else marks.delete(k);}
 const sg=vis&&spaceGuns()&&started;document.documentElement.classList.toggle('sguns',sg);}
$('raidM').onclick=()=>setRaiders(!raidersOn);$('raidM').textContent=raidersOn?'On':'Off';
/* ---------- the story: The Last Lantern ---------- */
// Ten missions across four galaxies, solo. Each is a list of small steps; radio messages play over the top.
const WHO={T:['Tally','ship’s computer','#4ad8ff'],V:['Director Vahl','mission control','#ffc531'],R:['Rook','raider captain','#ff5a4a'],L:['The Lantern','signal','#c8a0ff']};
// step kinds: fly (take the controls), go (be on a world), gal (reach a galaxy), relay (walk there and hold Use),
// get (pick up n things), hunt, def, boss, raid
const STORY=[
 {n:'First light',d:'A signal wakes up on the Moon.',at:'orbit',nr:'earth',xp:60,cr:60,steps:[
  {say:[['T','Good morning. I’m Tally. I run the ship, and you make the bad decisions.'],['V','A signal just switched on, on the far side of the Moon. Nobody put it there. Go and look.']]},
  {fly:1,o:'Take the controls',h:'Use the glowing console at the front'},
  {go:'moon',o:'Land on the Moon',h:'Fly close and press Land, or leave the seat and use Navigate'},
  {relay:3,r:[55,110],nm:'Signal',o:'Reach the signal',u:'wake the lantern'},
  {say:[['L','…light… keep… the light…'],['T','It’s a lighthouse. A very old one. And it’s pointing at Mars.']]}]},
 {n:'Dust and echoes',d:'Mars has a second lantern, and it isn’t alone.',at:'mars',xp:70,cr:70,steps:[
  {say:[['V','The builders called these lanterns. This one is in pieces. Find the shards.']]},
  {get:3,r:[35,90],nm:'Lantern shard',o:'Find the lantern shards'},
  {say:[['T','I’m reading movement. Lots of legs. I counted twice because I didn’t like the first answer.']]},
  {hunt:[0,0,0,1,1],o:'Clear the crawlers'},
  {relay:3,r:[50,100],nm:'Lantern',o:'Rebuild the lantern',u:'fit the shards'},
  {say:[['T','Lit. The crawlers are backing off. The light keeps them away.'],['V','Then we light every last one of them.']]}]},
 {n:'Finders keepers',d:'Someone else is following the lanterns.',at:'orbit',nr:'mars',xp:80,cr:80,steps:[
  {say:[['R','This is Rook. Those lanterns are worth a fortune in scrap. Turn around.'],['T','We have lasers now. I installed them last night. You’re welcome.']]},
  {fly:1,o:'Take the controls',h:'Use the console, or launch your scout from Navigate'},
  {raid:4,o:'Fight off the raiders'},
  {say:[['R','Fine! Keep your lamp. There’s a worse one under the ice on Europa anyway.'],['V','They just told us where the next one is.']]}]},
 {n:'Under the ice',d:'Hold the Europa lantern while it warms up.',at:'europa',xp:90,cr:90,steps:[
  {say:[['T','Minus 160 degrees outside. Do wear the suit.']]},
  {relay:3,r:[60,110],nm:'Lantern',o:'Find the frozen lantern',u:'start warming it up',keep:1},
  {say:[['T','It needs time, and it’s ringing like a dinner bell. Keep them off it.']]},
  {def:3,o:'Defend the lantern'},
  {say:[['L','…three… awake… nine… sleep…'],['T','Three lit. The next one is on Io. It’s lovely there, apart from the lava.']]}]},
 {n:'Fire line',d:'Three lanterns between the lava lakes of Io.',at:'io',xp:100,cr:100,steps:[
  {relay:2.5,r:[45,90],nm:'First lantern',o:'Light the first lantern',u:'light it',sd:1},
  {hunt:[2,2,1,1,1],o:'Clear the spitters'},
  {relay:2.5,r:[60,120],nm:'Second lantern',o:'Light the second lantern',u:'light it',sd:2},
  {hunt:[3,0,0],o:'Bring down the brute'},
  {relay:2.5,r:[60,130],nm:'Third lantern',o:'Light the third lantern',u:'light it',sd:3},
  {say:[['V','That’s the whole Solar System lit. Where do the other beams point?'],['T','Up. A long way up. Andromeda, in fact. Pack a lunch.']]}]},
 {n:'The long jump',d:'Follow the beam to another galaxy.',at:'orbit',nr:'earth',xp:110,cr:110,steps:[
  {gal:1,o:'Warp to Andromeda',h:'Open Navigate from inside the ship and pick Andromeda'},
  {say:[['R','You again. I followed the beam too. I brought my best pilot this time.']]},
  {fly:1,o:'Take the controls',h:'Use the console, or launch your scout from Navigate'},
  {raid:5,ace:1,o:'Beat Rook’s ace'},
  {say:[['R','All right, all right. You fly better than you look.'],['R','Listen. My crew on Glacia stopped answering. If you go there, take care.']]}]},
 {n:'Glass forest',d:'Find out what happened to Rook’s crew.',at:'glacia',xp:120,cr:120,steps:[
  {say:[['T','No bodies. Good. No crew either. Less good.']]},
  {get:4,r:[40,110],nm:'Crew recorder',o:'Find the crew’s recorders'},
  {say:[['R','That’s Mina’s voice. They got out! They say something bigger is waking up. A queen.']]},
  {relay:3,r:[50,100],nm:'Lantern',o:'Wake the ice lantern',u:'wake it',keep:1},
  {def:3,hard:2,o:'Defend the lantern'},
  {say:[['R','You just saved my people. I owe you one. I hate that.']]}]},
 {n:'The nest',d:'Burn out the hive on Myco.',at:'myco',xp:130,cr:130,steps:[
  {say:[['T','The ground is warm and it’s breathing. I’d like to go home now.'],['V','The Brood spread from here. Thin them out before you light it.']]},
  {hunt:[1,1,1,1,1,1,2,2],o:'Clear the outer nest'},
  {hunt:[0,0,0,2,2,3],o:'Clear the inner nest'},
  {relay:3,r:[50,100],nm:'Lantern',o:'Light the lantern',u:'light it'},
  {say:[['L','…two… remain… she… comes…']]}]},
 {n:'Red sun',d:'A blockade over Nyx, and a dark lantern below.',at:'orbit',nr:'nyx',gi:3,xp:140,cr:140,steps:[
  {say:[['R','Bad news. The gangs I used to run with want the last lanterns. All of them are here.']]},
  {fly:1,o:'Take the controls',h:'Use the console, or launch your scout from Navigate'},
  {raid:7,ace:2,wave:4,o:'Break the blockade'},
  {go:'nyx',o:'Land on Nyx',h:'Fly close and press Land, or leave the seat and use Navigate'},
  {relay:3,r:[50,100],nm:'Lantern',o:'Light the dark lantern',u:'light it',keep:1},
  {def:4,hard:3,o:'Defend the lantern'},
  {say:[['V','One left. Kora. Everything we have is pointing at that canyon.']]}]},
 {n:'The last lantern',d:'Kora. The Queen is waiting.',at:'kora',xp:300,cr:400,steps:[
  {say:[['T','For what it’s worth, you’ve been my favourite astronaut. You’ve also been my only one.'],['V','Get to the lantern. Whatever is guarding it, don’t stand still.']]},
  {relay:2,r:[70,120],nm:'Last lantern',o:'Reach the last lantern',u:'touch the lantern',keep:1},
  {say:[['T','Something very large just stood up.']]},
  {boss:1,o:'Defeat the Brood Queen'},
  {relay:4,same:1,nm:'Last lantern',o:'Light the last lantern',u:'light it'},
  {say:[['L','All lights kept. All travellers home. Thank you, keeper.'],['R','Drinks are on me. I found some very old scrap I’m definitely not selling.'],['V','Every lantern in four galaxies is lit, and the Brood are asleep. Come home whenever you like.'],['T','Or don’t. There are 32 worlds out there, and I have nowhere to be.']]}]}];
const ST={on:false,m:0,i:0,go:false,rel:null,lit:[],hold:0,got:[],pr:'',near:false,end:0};

/* radio: one line at a time, typed out, tap to skip */
const radQ=[];let radOn=null,radN=0,radHold=0;
function radio(who,txt){radQ.push([who,txt]);}
function radioStop(){radQ.length=0;radOn=null;$('radio').classList.remove('on');}
function updRadio(dt){if(!started){if(radOn||radQ.length)radioStop();return;}if(busy||menuOpen)return;if(radW>0)radW-=dt;
 if(!radOn){if(!radQ.length||radW>0)return;const[w,t]=radQ.shift(),W=WHO[w];radOn={t,w};radN=0;radHold=0;$('rdN').textContent=W[0];$('rdR').textContent=W[1];$('radio').style.setProperty('--rc',W[2]);$('rdT').textContent='';$('radio').classList.add('on');tone(w==='T'?700:w==='L'?300:480,w==='T'?940:w==='L'?620:520,.14,.05,w==='R'?'square':'sine');}
 if(radN<radOn.t.length){const a=radN|0;radN=Math.min(radOn.t.length,radN+dt*46);if((radN|0)!==a){$('rdT').textContent=radOn.t.slice(0,radN|0);if((radN|0)%4===0)tone(radOn.w==='T'?900:radOn.w==='L'?420:340,radOn.w==='T'?880:400,.025,.012,'triangle');}}
 else if((radHold+=dt)>1.5+radOn.t.length*.028){radOn=null;if(!radQ.length)$('radio').classList.remove('on');}}
$('radio').onclick=()=>{if(!radOn)return;if(radN<radOn.t.length)radN=radOn.t.length-.01;else radHold=99;};

/* choosing and starting a mission */
function storyPick(){if(netMode){toast('The story is for solo games. With a crew, try Survival.');return;}
 showPick('The Last Lantern','Ten missions. Finish one to open the next.',STORY.map((M,i)=>({n:`${i+1}. ${M.n}`,d:i>CAR.story?'Finish the mission before it first':M.d,off:i>CAR.story,col:i<CAR.story?'#3ccf6e':i===CAR.story?'#ff5a1f':'#9aa3b2',r:i<CAR.story?'Done':i===CAR.story?'Play':'',cls:i===CAR.story?'nx':''})),i=>{if(!started)startGame();storyStart(i);});}
$('stB').onclick=e=>{e.currentTarget.blur();storyPick();};$('stM').onclick=()=>storyPick();
async function storyStart(i){const M=STORY[i];storyStop();wvStop();rdStop();evStop();if(!await jumpTo(M.at,M.gi!=null?M.gi:M.nr?PLAN[M.nr].gi:0,M.nr))return;
 hp=100;Object.assign(ST,{on:true,m:i,i:-1,go:false,hold:0,end:0});clearAliens();$('toast').classList.remove('on');banner(`Mission ${i+1}`,M.n,M.d,'#ffb020');stNext();}
function stClean(all){for(const s of ST.got){scene.remove(s.m,s.gl);s.m.geometry.dispose();s.m.material.dispose();s.gl.material.dispose();}ST.got=[];for(const k of['st','sg0','sg1','sg2','sg3','sg4'])marks.delete(k);ST.hold=0;ST.pr='';ST.near=false;if(all){for(const R of ST.lit)dropRelay(R);ST.lit=[];ST.rel=null;}}
function storyStop(){if(!ST.on)return;ST.on=false;radioStop();stClean(true);if(WV.on&&WV.kind!=='sv')wvStop();if(RD.story)rdStop();setObj(null);}
const stStep=()=>STORY[ST.m].steps[ST.i];
// the world a step happens on: the last one the mission sent me to
function stWorld(){const M=STORY[ST.m];let w=M.at;for(let i=0;i<=ST.i;i++)if(M.steps[i].go)w=M.steps[i].go;return w;}
function stNext(){stClean(false);ST.i++;ST.go=false;const s=stStep();if(!s){ST.end=.01;setObj(null);return;}
 if(s.say){for(const[w,t]of s.say)radio(w,t);stNext();return;}
 if(ST.i>0)sfx.chime();}
function stBegin(s){ST.go=true;ST.hold=0;const seed=ST.m*101+(s.sd||0)*17+7;
 if(s.relay){if(!(ST.rel&&s.same)){const[x,z]=s.sd>1?flatSpot(seed,s.r[0],s.r[1],pl.p.x*.4,pl.p.z*.4):flatSpot(seed,s.r[0],s.r[1]);ST.rel=makeRelay(x,z,0xffb020);ST.lit.push(ST.rel);}ST.rel.lit=false;relayCol(ST.rel,0xffb020,.16);}
 else if(s.get){for(let i=0;i<s.get;i++){const[x,z]=flatSpot(seed+i*37,s.r[0],s.r[1]),y=groundAt(x,z)+1.1,m=new THREE.Mesh(new THREE.IcosahedronGeometry(.34,0),std(0xc8a0ff,{emissive:0xa060ff,emissiveIntensity:1,flatShading:true,roughness:.2})),gl=glowSprite(0xc8a0ff,.9,3.4);m.position.set(x,y,z);gl.position.set(x,y,z);gl.material.fog=false;scene.add(m,gl);ST.got.push({m,gl,x,y,z,i});}}
 else if(s.hunt||s.boss){WV.title=s.o;wvStart({kind:s.boss?'boss':'hunt',list:s.boss?[4]:s.hunt,x:ST.rel?ST.rel.x:pl.p.x,z:ST.rel?ST.rel.z:pl.p.z,prep:s.boss?4:3,done:()=>stNext()});}
 else if(s.def){WV.easy=s.hard||0;const R=ST.rel;wvStart({kind:'def',max:s.def,x:R.x,z:R.z,relay:R,prep:5,hp:150,done:()=>{relayCol(R,0x7dff9a,.24);gain(20,15);stNext();},fail:()=>{toast('The lantern went dark. Trying again.',3500);ST.go=false;stRetry=3;}});}
 else if(s.raid){RD.title=s.o;rdStart(s.raid,{story:true,ace:s.ace,wave:s.wave,done:()=>stNext(),fail:()=>{ST.go=false;stRetry=4;}});}}
let stRetry=0;
function updStory(dt){updRadio(dt);ST.pr='';if(!ST.on||!started)return;if(busy){return;}
 if(ST.end){// let the last radio messages finish, then the results
  if(!radOn&&!radQ.length&&!cardQ.length&&(ST.end+=dt)>1)stFinish();return;}
 if(stRetry>0){stRetry-=dt;return;}
 const s=stStep(),w=stWorld();
 if(s.fly){setObj({t:s.o,s:s.h});if(craft())stNext();else stShip();return;}
 if(s.go){setObj({t:s.o,s:world===s.go?'':s.h});if(world===s.go)stNext();else{if(world==='orbit'&&SYS[s.go])marks.set('st',{g:1,x:SYS[s.go].p.x,y:SYS[s.go].p.y,z:SYS[s.go].p.z,n:PLAN[s.go].name,c:'#ffb020'});else marks.delete('st');}return;}
 if(s.gal!=null){setObj({t:s.o,s:s.h});if(gal===s.gal)stNext();return;}
 if(s.raid){if(!ST.go){if(craft()){stBegin(s);if(!RD.on)ST.go=false;}else{setObj({t:s.o,s:'Get into the pilot seat'});stShip();}}return;}
 // everything else happens on the ground
 if(world!==w){if(ST.go){ST.go=false;if(WV.on)wvStop();stClean(true);}ST.rel=null;ST.lit=[];setObj({t:`Go back to ${dest(w).name}`,s:'Open Navigate from inside the ship'});return;}
 // the lantern of this mission stands again after a trip away
 if((s.def||s.same)&&!ST.rel){const M=STORY[ST.m];let r=null;for(let i=0;i<ST.i;i++)if(M.steps[i].relay)r=M.steps[i];const[x,z]=flatSpot(ST.m*101+(r&&r.sd||0)*17+7,r?r.r[0]:50,r?r.r[1]:100);ST.rel=makeRelay(x,z,0x4ad8ff);ST.lit.push(ST.rel);}
 if(!ST.go)stBegin(s);
 if(s.relay){const R=ST.rel,d=Math.hypot(pl.p.x-R.x,pl.p.z-R.z),near=d<3.4&&!drv&&!ko;ST.near=near;marks.set('st',{x:R.x,y:R.y+4.4,z:R.z,n:s.nm,c:'#ffb020'});
  const hold=near&&(K.KeyE||btn.use);ST.hold=hold?ST.hold+dt:Math.max(0,ST.hold-dt*1.5);if(hold&&(R.tk=(R.tk||0)-dt)<=0){R.tk=.22;tone(300+ST.hold/s.relay*500,340+ST.hold/s.relay*560,.12,.05,'triangle');spark(new V3(R.x+rnd(-.4,.4),R.y+2.6+rnd(0,.8),R.z+rnd(-.4,.4)),0xffd080,.8);}
  if(near&&!hold)ST.pr=`${TOUCH?'Hold Use':'Hold E'} · ${s.u}`;
  setObj({t:s.o,s:near?'Hold to finish':`${Math.round(d)} m away`,p:ST.hold>0?ST.hold/s.relay:null,l:'',c:'#ffb020'});
  if(ST.hold>=s.relay){R.lit=true;relayCol(R,0x7dff9a,.24);ring(new V3(R.x,R.y+.5,R.z),new V3(0,.05,0),0x7dff9a);spark(new V3(R.x,R.y+3.2,R.z),0xd8ffe0,9);sfx.boom(.3);btn.use=false;gain(12,8);if(s.keep)relayCol(R,0x4ad8ff,.16);stNext();}
  return;}
 if(s.get){let n=0;for(const g of ST.got){g.m.rotation.y+=dt*1.6;g.m.rotation.x+=dt*.7;const y=g.y+Math.sin(time*2+g.i)*.14;g.m.position.y=g.gl.position.y=y;if(g.done){n++;continue;}marks.set('sg'+g.i,{x:g.x,y:g.y+.9,z:g.z,n:s.nm,c:'#c8a0ff'});
   if(!ko&&Math.hypot(pl.p.x-g.x,pl.p.z-g.z)<1.7&&Math.abs(pl.p.y+.9-g.y)<2.6){g.done=true;g.m.visible=g.gl.visible=false;marks.delete('sg'+g.i);sfx.chime();spark(g.m.position,0xc8a0ff,4);gain(6,4);n++;}}
  setObj({t:s.o,s:`${n} of ${s.get}`,p:n/s.get,l:'',c:'#c8a0ff'});if(n>=s.get)stNext();}}
function stShip(){if(shipHereNow()&&!inside()&&!piloting)marks.set('st',{x:SXp.x,y:SXp.y+4,z:SXp.z,n:'Your ship',c:'#7dff9a'});else marks.delete('st');}
function stFinish(){const i=ST.m,M=STORY[i],first=i>=CAR.story;ST.on=false;stClean(false);marks.delete('st');setObj(null);if(first){giftAdd(1,`Mission ${i+1} finished`);CAR.story=i+1;CAR.st.story=Math.max(CAR.st.story,i+1);}bump('mis');const xp=first?M.xp:Math.round(M.xp/3),cr=first?M.cr:Math.round(M.cr/3);gain(xp,cr);checkAch();carSave();stTitle();
 const last=i===STORY.length-1;showResult({small:last?'The end':`Mission ${i+1} complete`,big:last?'Every lantern is lit':M.n,sub:last?'Thank you for playing the story. The galaxy is yours to explore.':'',rows:[['Experience',`+${xp}`],['Credits',`+${cr}`],['Story',`${CAR.story} of ${STORY.length}`]],btns:last?[['Keep exploring',null]]:[['Next mission',()=>storyStart(i+1)],['Keep exploring',null]]});if(last)confettiEnd();}
function confettiEnd(){for(let i=0;i<4;i++)setTimeout(()=>{const f=new V3(0,0,-1).applyQuaternion(camera.quaternion);confetti(camera.position.clone().addScaledVector(f,3),new V3(rnd(-.5,.5),1,rnd(-.5,.5)));},i*400);}
function stTitle(){const n=CAR.story;$('stT').textContent=n>=STORY.length?'Finished. Replay any mission':n?`Mission ${n+1}: ${STORY[n].n}`:'Ten missions, one signal';$('svT').textContent=CAR.st.best?`Best: wave ${CAR.st.best}`:'Defend the beacon';}
stTitle();
/* ---------- gifts and sidekicks ---------- */
// Gifts are free: one a day, more from missions, waves, goals and rank ups. A sidekick floats along beside you and helps.
const SIDES={
 pip:{n:'Pip',d:'Shoots nearby aliens',col:0xff8a3a,f:l=>`${6+l*3} damage a shot`},
 mochi:{n:'Mochi',d:'Heals you when you are hurt',col:0xff9ac8,f:l=>`${(1+l*.6).toFixed(1)} health a second`},
 comet:{n:'Comet',d:'Makes you run faster',col:0xffb03a,f:l=>`+${6+l*3}% speed`},
 digby:{n:'Digby',d:'Pulls in samples and gifts from further away',col:0x3ac8a0,f:l=>`${4+l*2} m reach`},
 boomer:{n:'Boomer',d:'Lobs bombs into groups of aliens',col:0xe8364a,f:l=>`${14+l*5} damage a bomb`},
 lumi:{n:'Lumi',d:'Blocks a hit, then recharges',col:0xb07aff,f:l=>`every ${22-l*3} seconds`},
 twenty:{n:'Twenty',d:'The 2027 robot. Shoots, and finds extra credits',col:0xffc531,f:l=>`${8+l*3} damage, +${10+l*5}% credits`}};
const sideLv=k=>CAR.sk[k]||0,sideOn=k=>CAR.on===k&&sideLv(k)>0;
const TRAIN=[0,80,160,280,450];
// deeper base colours: bright lights and tone mapping wash plain ones out
const deepCol=col=>{const c=new THREE.Color(col);c.r**=1.7;c.g**=1.7;c.b**=1.7;return c;};
// each sidekick is built from simple parts, then baked into two meshes: one lit, one glowing
const _sideM={lit:null,glow:null};
function sideMesh(k){const lit=[],glow=[],g=new THREE.Group(),S=new THREE.SphereGeometry(1,14,10),s=new THREE.SphereGeometry(1,8,6),C=new THREE.ConeGeometry(1,1,10),Y=new THREE.CylinderGeometry(1,1,1,12),T=new THREE.TorusGeometry(1,.16,6,22),B=new THREE.BoxGeometry(1,1,1);
 const put=(L,flat)=>(geo,col,x,y,z,sx,sy,sz,rx,ry,rz)=>{const G2=geo.clone(),c=flat?new THREE.Color(col):deepCol(col),n=G2.attributes.normal,N=n.count,a=new Float32Array(N*3);for(let i=0;i<N;i++){const v=flat?1:.74+.26*n.getY(i);a[i*3]=c.r*v;a[i*3+1]=c.g*v;a[i*3+2]=c.b*v;}G2.setAttribute('color',new THREE.BufferAttribute(a,3));G2.deleteAttribute('uv');const m=new THREE.Mesh(G2);m.position.set(x,y,z);m.scale.set(sx,sy==null?sx:sy,sz==null?sx:sz);m.rotation.set(rx||0,ry||0,rz||0);L.push(m);};
 const p=put(lit),q=put(glow,true),eyes=(col,x,y,z,r)=>{for(const e of[-1,1])q(s,col,e*x,y,z,r);},dark=(x,y,z,r)=>{for(const e of[-1,1]){p(s,0x15131a,e*x,y,z,r,r*1.25,r*.6);q(s,0xffffff,e*x+r*.3,y+r*.45,z-r*.5,r*.3);}};
 if(k==='pip'){p(S,0xf2f4f8,0,0,0,.2);p(S,0x1b2030,0,.01,-.075,.155,.12,.14);eyes(0x5ff0ff,.055,.015,-.205,.026);p(T,0xff8a3a,0,-.02,0,.235,.235,.2,PI/2);p(Y,0x3a4050,0,.23,0,.008,.09,.008);q(s,0xff8a3a,0,.29,0,.03);for(const e of[-1,1]){p(C,0xff8a3a,e*.27,-.02,.02,.05,.13,.05,0,0,-e*PI/2);}q(C,0x6fdcff,0,-.24,0,.06,.12,.06,PI);}
 else if(k==='mochi'){p(S,0xffb6d6,0,-.02,0,.2,.18,.19);p(S,0xfff2f6,0,-.06,-.07,.13,.11,.13);for(const e of[-1,1]){p(C,0xffb6d6,e*.11,.17,-.01,.055,.11,.04,0,0,-e*.25);p(C,0xff6aa8,e*.11,.165,-.025,.03,.075,.025,0,0,-e*.25);p(s,0xffc8e0,e*.09,-.19,-.06,.05,.035,.06);q(s,0xff6aa8,e*.12,-.02,-.165,.022,.014,.01);}dark(.065,.035,-.185,.026);p(s,0xff5a98,0,.0,-.2,.012);for(let i=0;i<5;i++)p(s,0xffb6d6,.04*Math.sin(i),-.02+i*.045,.19+i*.018,.035-.003*i);q(s,0xff3a78,-.018,-.1,-.19,.022);q(s,0xff3a78,.018,-.1,-.19,.022);q(C,0xff3a78,0,-.13,-.187,.034,.05,.02,PI);}
 else if(k==='comet'){p(S,0xff9a2e,0,-.05,.06,.13,.12,.18);p(S,0xffa83e,0,.08,-.1,.13,.12,.12);p(s,0xfff0d8,0,.045,-.21,.06,.045,.06);p(s,0x2a1a14,0,.06,-.265,.018);dark(.055,.105,-.205,.022);for(const e of[-1,1]){p(C,0xe8741a,e*.09,.21,-.08,.045,.13,.03,0,0,-e*.3);p(s,0xfff0d8,e*.07,-.15,-.04,.032,.05,.032);p(s,0xfff0d8,e*.07,-.15,.14,.032,.05,.032);}p(T,0x2f7ad8,0,.0,-.05,.09,.09,.09,1.2);q(s,0xffe27a,0,-.075,-.13,.024);q(C,0xffd24a,0,.03,.3,.075,.26,.075,1.75);q(C,0xff7a2a,.05,.02,.27,.04,.18,.04,1.6,0,-.3);q(C,0xff7a2a,-.05,.02,.27,.04,.18,.04,1.6,0,.3);}
 else if(k==='digby'){p(S,0x2fb894,0,.02,.03,.2,.15,.21);p(S,0x1d7a64,0,-.03,.03,.205,.08,.215);for(let i=0;i<3;i++)p(B,0x1a6a58,0,.165-i*i*.012,-.05+i*.09,.3-.03*i,.012,.018);p(S,0xf0d8a8,0,-.01,-.16,.11,.09,.1);p(C,0xb8c0cc,0,-.02,-.31,.055,.16,.055,-PI/2);for(let i=0;i<3;i++)p(T,0x7a8494,0,-.02,-.265-i*.035,.045-i*.012,.045-i*.012,.05);dark(.055,.045,-.24,.022);p(T,0xffc531,0,.09,-.17,.05,.05,.05,PI/2);q(s,0xfff4c0,0,.12,-.2,.032);for(const e of[-1,1])for(let i=0;i<3;i++)p(s,0xf0d8a8,e*.18,-.09,-.08+i*.11,.04,.035,.045);}
 else if(k==='boomer'){p(S,0x26324e,0,0,.01,.17,.21,.16);p(S,0xf6f7fa,0,-.03,-.05,.125,.165,.125);p(C,0xffa02e,0,.075,-.19,.035,.08,.03,-PI/2);dark(.055,.115,-.14,.022);for(const e of[-1,1]){p(S,0x26324e,e*.18,-.01,.01,.03,.12,.07,0,0,e*.35);p(s,0xffa02e,e*.07,-.21,-.05,.055,.02,.08);p(Y,0xd8dde6,e*.075,.0,.18,.045,.2,.045);p(C,0xe8364a,e*.075,.14,.18,.048,.09,.048);q(C,0xffb84a,e*.075,-.15,.18,.035,.1,.035,PI);}p(S,0xe8364a,0,.13,.02,.155,.11,.15);p(B,0xffffff,0,.235,.02,.03,.02,.16);}
 else if(k==='lumi'){q(new THREE.SphereGeometry(1,16,8,0,PI*2,0,PI*.55),0xa070ff,0,.02,0,.21,.2,.21);p(S,0xe8dcff,0,.0,0,.185,.07,.185);p(S,0x7a50d8,0,.115,0,.14,.1,.14);dark(.06,.0,-.175,.024);for(let i=0;i<7;i++){const a=i*.9,x=Math.cos(a)*.11,z=Math.sin(a)*.11;for(let j=0;j<4;j++)q(s,j%2?0xff9af0:0xc8a0ff,x*(1-j*.08)+Math.sin(j*1.4+i)*.018,-.07-j*.062,z*(1-j*.08),.021-j*.003);}for(let i=0;i<5;i++)q(s,0xffe0ff,Math.cos(i*1.26)*.15,.11,Math.sin(i*1.26)*.15,.017);}
 else{p(S,0xffc531,0,-.03,0,.18,.17,.17);p(B,0xffd968,0,.12,-.01,.24,.17,.2);p(B,0x1b2030,0,.12,-.105,.2,.11,.02);eyes(0xfff2a0,.05,.13,-.12,.022);q(B,0xfff2a0,0,.085,-.118,.06,.012,.01);p(C,0xe8364a,0,.32,0,.085,.24,.085,0,0,-.12);p(T,0xffffff,.006,.27,0,.066,.066,.06,PI/2);p(T,0x2fd5d0,.0,.215,0,.084,.084,.06,PI/2);q(s,0xffffff,.014,.445,0,.032);
  for(const e of[-1,1]){p(Y,0x8a6a1a,e*.2,-.03,0,.02,.12,.02,0,0,e*.7);p(s,0xffd968,e*.245,-.08,-.01,.035);p(Y,0xc89a1e,e*.07,-.2,0,.03,.07,.03);p(s,0x6a5010,e*.07,-.24,-.015,.045,.022,.06);}
  const cv=[0xff4f8b,0x2fd5d0,0x7dff9a];for(let i=0;i<3;i++)q(s,cv[i],0,.02-i*.055,-.17+i*.006,.015);}
 if(!_sideM.lit){_sideM.lit=()=>std(0xffffff,{vertexColors:true,roughness:.42,metalness:.08,envMap:envT,envMapIntensity:.35});_sideM.glow=()=>new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});}
 const a=new THREE.Mesh(mergeGeos(lit),_sideM.lit()),b=new THREE.Mesh(mergeGeos(glow),_sideM.glow());for(const l of lit.concat(glow))l.geometry.dispose();for(const o of[S,s,C,Y,T,B])o.dispose();a.castShadow=true;g.add(a,b);return g;}
// small pictures for the panel
const sideIcons={};
function sideIcon(k){if(sideIcons[k])return sideIcons[k];const N=192;try{const rt=new THREE.WebGLRenderTarget(N,N),sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(26,1,.05,20);sc.add(new THREE.HemisphereLight(0xffffff,0x5a6078,1.25));const dl=new THREE.DirectionalLight(0xffffff,1.3);dl.position.set(-2,3,-3);sc.add(dl);
  const m=k==='gift'?giftMesh():sideMesh(k),bb=new THREE.Box3();sc.add(m);bb.setFromObject(m);const c=bb.getCenter(new V3()),z=bb.getSize(new V3()).length();cam.position.set(c.x-z*.85,c.y+z*.45,c.z-z*1.75);cam.lookAt(c);
  const pc=new THREE.Color();renderer.getClearColor(pc);const pa=renderer.getClearAlpha(),px=new Uint8Array(N*N*4);renderer.setRenderTarget(rt);renderer.setClearColor(0,0);renderer.clear();renderer.render(sc,cam);renderer.readRenderTargetPixels(rt,0,0,N,N,px);renderer.setRenderTarget(null);renderer.setClearColor(pc,pa);rt.dispose();disposeObj(m);
  const cv=document.createElement('canvas');cv.width=cv.height=N;const x=cv.getContext('2d'),im=x.createImageData(N,N);for(let y=0;y<N;y++)im.data.set(px.subarray((N-1-y)*N*4,(N-y)*N*4),y*N*4);x.putImageData(im,0,0);sideIcons[k]=cv.toDataURL();}catch(e){sideIcons[k]='';}return sideIcons[k];}
function giftMesh(){const L=[],put=(geo,col,x,y,z,sx,sy,sz,rx,ry,rz)=>{const g=geo.clone(),c=deepCol(col),n=g.attributes.normal,a=new Float32Array(n.count*3);for(let i=0;i<n.count;i++){const v=.72+.28*n.getY(i);a[i*3]=c.r*v;a[i*3+1]=c.g*v;a[i*3+2]=c.b*v;}g.setAttribute('color',new THREE.BufferAttribute(a,3));g.deleteAttribute('uv');const m=new THREE.Mesh(g);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rx||0,ry||0,rz||0);L.push(m);},B=new THREE.BoxGeometry(1,1,1),T=new THREE.TorusGeometry(1,.3,8,18);
 put(B,0xe8364a,0,.3,0,.7,.55,.7);put(B,0xff5668,0,.62,0,.78,.14,.78);put(B,0xffc531,0,.35,0,.14,.71,.8);put(B,0xffc531,0,.35,0,.8,.71,.14);for(const e of[-1,1])put(T,0xffd968,e*.15,.78,0,.12,.09,.1,0,0,e*.5);
 const g=new THREE.Group(),m=new THREE.Mesh(mergeGeos(L),std(0xffffff,{vertexColors:true,roughness:.4}));m.castShadow=true;g.add(m);return g;}

/* the one following me */
let side=null,sideKey='',sideT=2,sideShield=0,sideSay=0;const _sp=new V3(),_st=new V3();
function sidePick(k){if(!sideLv(k))return;CAR.on=CAR.on===k?'':k;carSave();lastPres='';sfx.chime();renderGifts();}
function sideBlock(){if(!sideOn('lumi')||sideShield>0)return false;sideShield=22-sideLv('lumi')*3;invT=Math.max(invT,.6);sfx.ping(.8);if(side){spark(side.position,0xc8a0ff,3);ring(_st.set(pl.p.x,pl.p.y+1,pl.p.z),new V3(0,.02,0),0xb07aff);}toast('Lumi blocked that one',1400);return true;}
function sideHit(a,d){const h=hitMarkT;alienHurt(a,d,null,null,true);hitMarkT=h;}
const bombs=[];
function updSide(dt){for(let i=bombs.length-1;i>=0;i--){const b=bombs[i];if((b.t-=dt)>0)continue;bombs.splice(i,1);if(b.w!==world||!started)continue;spark(b.p,0xffb04a,5);spark(b.p,0xff5a2a,3);sfx.boom(.25);for(const a of aliens)if(!a.dead&&Math.hypot(a.x-b.p.x,a.z-b.p.z)<4.2)sideHit(a,b.d);}
 const key=started?CAR.on:'';if(key!==sideKey){sideKey=key;if(side){scene.remove(side);disposeObj(side);side=null;}if(key){side=sideMesh(key);side.userData.fresh=true;scene.add(side);sideT=1.5;}}
 const l=sideLv(CAR.on);sideMv=sideOn('comet')?1.06+l*.03:1;if(sideShield>0)sideShield-=dt;
 if(!side)return;const vis=!piloting&&!drv&&!(PHO.on&&inside());side.visible=vis;if(!vis){side.userData.fresh=true;return;}
 // beside and ahead of you, a little closer in the cabin; it drifts, bobs and turns to look where you look
 const ins=inside(),sy=Math.sin(pl.yaw),cy=Math.cos(pl.yaw),R=(ins?-.85:-1.2)-aimK*(ins?.8:1.1),F=(ins?1.75:2.1)-aimK*.9;_sp.set(pl.p.x+cy*R-sy*F,pl.p.y+1.42-crK*.45+Math.sin(time*2.1)*.07,pl.p.z-sy*R-cy*F);
 if(G&&!ins){const h=groundAt(_sp.x,_sp.z);if(_sp.y<h+.5)_sp.y=h+.5;}
 if(side.userData.fresh||side.position.distanceToSquared(_sp)>400){side.position.copy(_sp);side.userData.fresh=false;}else side.position.lerp(_sp,Math.min(1,dt*(ins||!G?11:7)));
 let tgt=null;const fight=aliens.length&&!ko&&!ins,k=CAR.on;
 if(fight&&(k==='pip'||k==='twenty'||k==='boomer')){let bd=k==='boomer'?22:17;for(const a of aliens){if(a.dead)continue;const d=Math.hypot(a.x-pl.p.x,a.z-pl.p.z);if(d<bd){bd=d;tgt=a;}}}
 const face=tgt?Math.atan2(-(tgt.x-side.position.x),-(tgt.z-side.position.z)):pl.yaw+.35+Math.sin(time*.45)*.45+((time%14)<1.8?PI*.8:0);let dy=face-side.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));side.rotation.y+=dy*Math.min(1,dt*7);side.rotation.z=Math.sin(time*1.7)*.07;
 side.scale.setScalar(.86+Math.max(0,.25-(time-(side.userData.pop||-9)))*1.2);
 if((sideT-=dt)<=0){
  if(tgt){_st.set(tgt.x,alMid(tgt),tgt.z);const o=side.position.clone(),d=_st.clone().sub(o),L=d.length();d.normalize();side.userData.pop=time;
   if(k==='boomer'){sideT=3.4;const p=_st.clone();spawnBolt(o,d,0xff6a3a,false,{spd:30,life:L/30,maxB:0,size:1.3});bombs.push({p,t:L/30,d:14+l*5,w:world});}
   else{sideT=k==='pip'?1.05:1.25;spawnBolt(o,d,k==='pip'?0x5ff0ff:0xffd24a,false,{spd:80,life:L/80,maxB:0,size:.55});sfx.laser(.22);sideHit(tgt,(k==='pip'?6:8)+l*3);}}
  else sideT=.25;}
 if(k==='mochi'&&hp<100&&!ko&&time-lastHurtAt>1.2){hp=Math.min(100,hp+(1+l*.6)*dt);if((sideSay-=dt)<0){sideSay=.8;spark(_st.set(side.position.x,side.position.y+.2,side.position.z),0xff6aa8,.5);}}}
// how far away samples and gifts come to you
const pullR=()=>sideOn('digby')?4+sideLv('digby')*2:0;

/* getting and opening gifts */
function giftAdd(n,why){CAR.gf+=n;carDirty=true;card(n>1?`${n} gifts`:'A gift',why,'Open it from Gifts in the menu','#ff6a8a');giftChip();if(typeof remindPlan==='function')remindPlan();}
function giftChip(){const n=CAR.gf;for(const id of['giftN','giftMN']){const e=$(id);e.textContent=n;e.hidden=!n;}$('giftB').classList.toggle('has',n>0);if(!$('gifts').hidden)renderGifts();}
// what is inside is decided when you open it. The panel shows these same chances
const PACK=['pip','mochi','comet','digby','boomer','lumi'];
function giftRoll(r){const un=PACK.filter(k=>!sideLv(k)),pick=a=>a[Math.floor(Math.random()*a.length)],have=un.length<PACK.length;
 const cr=()=>{const c=60+Math.floor(Math.random()*13)*10;return{t:'cr',c};};
 if(have&&!CAR.fw&&CAR.go>=4)return{t:'fw'};
 if(un.length&&(!have||CAR.gp>=2||r<.4))return{t:'side',k:pick(un)};
 if(!CAR.fw&&r<.52&&r>=.4)return{t:'fw'};
 if(r<.4){const up=PACK.filter(k=>sideLv(k)<5);if(up.length)return{t:'lvl',k:pick(up)};return cr();}
 if(r>=.52&&r<.77){const g=WEAPONS.filter((W,i)=>!gunLocked(i)&&gunLv(W.k)<5&&!GUN_SOFT.includes(W.k));if(g.length)return{t:'gun',k:pick(g).k};}
 return cr();}
function giftGive(R){if(R.t==='side'){CAR.sk[R.k]=1;CAR.gp=0;if(!CAR.on)CAR.on=R.k;lastPres='';}else CAR.gp++;
 if(R.t==='fw')CAR.fw=true;else if(R.t==='lvl')CAR.sk[R.k]=Math.min(5,sideLv(R.k)+1);else if(R.t==='gun')CAR.gl[R.k]=Math.min(5,gunLv(R.k)+1);else if(R.t==='cr')CAR.cr+=R.c;}
let gfBusy=false,gfLast=null;
function giftOpen(){if(gfBusy||!CAR.gf)return;gfBusy=true;CAR.gf--;const R=giftRoll(Math.random());giftGive(R);CAR.go++;carSave();updHotbar(true);gfLast=null;renderGifts();giftChip();if(typeof remindPlan==='function')remindPlan();
 aInit();$('gfBox').classList.add('go');for(let i=0;i<4;i++)setTimeout(()=>tone(300+i*120,360+i*150,.1,.05,'triangle'),i*150);
 setTimeout(()=>{$('gfBox').classList.remove('go');gfBusy=false;gfLast=R;sfx.chime();sfx.pop();if(R.t==='side'||R.t==='fw')sfx.boom(.25);renderGifts();carChip();const b=$('gfOpen');if(gpOn&&!$('gifts').hidden)(b.disabled?$('gfX'):b).focus();},matchMedia('(prefers-reduced-motion:reduce)').matches?150:750);}
function giftWon(){const R=gfLast;if(!R)return'';let img='',b='',s='';
 if(R.t==='side'){img=sideIcon(R.k);b=`${SIDES[R.k].n} joined you`;s=`${SIDES[R.k].d}.`;}else if(R.t==='fw'){img=hbIcons[9]||'';b='Firework launcher';s='A new gun. Find it in your weapons.';}
 else if(R.t==='lvl'){img=sideIcon(R.k);b=`${SIDES[R.k].n} is now level ${sideLv(R.k)}`;s=SIDES[R.k].f(sideLv(R.k));}else if(R.t==='gun'){const i=WEAPONS.findIndex(W=>W.k===R.k);img=hbIcons[i]||'';b=`${WEAPONS[i].name} is now level ${gunLv(R.k)}`;s=gunTxt(R.k);}
 else{b=`${R.c} credits`;s='Spend them in Career.';}
 return`<div class="gwon">${img?`<img alt="" src="${img}">`:''}<div><b>${b}</b><small>${s}</small></div></div>`;}
function renderGifts(){if($('gifts').hidden)return;const n=CAR.gf;$('gfN').textContent=n?`${n} to open`:'None to open right now';$('gfOpen').disabled=!n||gfBusy;$('gfOpen').textContent=gfBusy?'Opening…':n?'Open a gift':'Come back tomorrow';
 if(!$('gfImg').src)$('gfImg').src=sideIcon('gift');$('gfWon').innerHTML=gfBusy?'':giftWon();
 $('gfY').innerHTML=y27Html();
 $('gfS').innerHTML=SIDE_K.map(k=>{const S=SIDES[k],l=sideLv(k),on=CAR.on===k,c=TRAIN[l];return`<div class="sk${l?'':' no'}${on?' on':''}"><img alt="" src="${sideIcon(k)}"><b>${S.n}</b>${l?`<em>Level ${l}</em>`:''}<small>${S.d}${l?`: ${S.f(l)}`:''}</small>${l?`<div><button data-s="${k}" aria-pressed="${on}">${on?'With you':'Bring'}</button>${l<5?`<button data-t="${k}"${CAR.cr<c?' disabled':''}>Train ${c} cr</button>`:''}</div>`:`<span>${k==='twenty'?'Finish the 2027 goals':'Found in gifts'}</span>`}</div>`;}).join('');}
function openGifts(){gfLast=null;for(let i=cardQ.length-1;i>=0;i--)if(cardQ[i].col==='#ff6a8a')cardQ.splice(i,1);if($('cdT').textContent==='Open it from Gifts in the menu'){cardT=0;$('card').classList.remove('on');}$('menu').hidden=true;$('gifts').hidden=false;renderGifts();overOpen('gifts');$('gifts').querySelector('.panel').scrollTop=0;}
$('giftB').onclick=e=>{e.currentTarget.blur();openGifts();};$('giftM').onclick=()=>openGifts();$('gfX').onclick=()=>overClose('gifts');$('gfOpen').onclick=giftOpen;$('gfBox').onclick=giftOpen;
$('gfS').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.s)sidePick(b.dataset.s);else{const k=b.dataset.t,c=TRAIN[sideLv(k)];if(sideLv(k)<5&&sideLv(k)>0&&CAR.cr>=c){CAR.cr-=c;CAR.sk[k]++;carSave();carChip();sfx.chime();renderGifts();}}};
// one free gift a day, two during the 2027 event
function giftDaily(){if(CAR.gd===today())return;CAR.gd=today();const n=y27On()?2:1;giftAdd(n,n>1?'Today’s gifts, doubled for 2027':'Your gift for today');carSave();}
function giftStart(){y27Welcome();giftDaily();giftChip();}
/* ---------- fireworks and the 2027 event ---------- */
// from 26 December 2026 to the end of January 2027, by the clock on this device
let nowMs=()=>Date.now();
const Y27_A=new Date(2026,11,26).getTime(),Y27_N=new Date(2027,0,1).getTime(),Y27_Z=new Date(2027,1,1).getTime();
const y27On=()=>{const t=nowMs();return t>=Y27_A&&t<Y27_Z;};
// a burst of coloured sparks: a few point clouds, used again and again
const FW_N=QUAL==='low'?46:80,FW_COL=[0xff4f8b,0xffc531,0x2fd5d0,0xb07aff,0x7dff9a,0xff8a3a,0xffffff],fwP=[];
function fwBurst(p,size,vol,where){let b=fwP.find(x=>x.t<=0);if(!b){if(fwP.length>=(QUAL==='low'?4:7))b=fwP.reduce((m,x)=>x.t<m.t?x:m);else{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(FW_N*3),3));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(FW_N*3),3));
   const m=new THREE.Points(g,new THREE.PointsMaterial({size:1,map:glowT,vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false}));m.frustumCulled=false;b={m,d:new Float32Array(FW_N*3),t:0};fwP.push(b);}}
 const s=size||1,big=s>3,c1=new THREE.Color(FW_COL[Math.floor(Math.random()*7)]),c2=new THREE.Color(FW_COL[Math.floor(Math.random()*7)]),ringy=Math.random()<.3,C=b.m.geometry.attributes.color.array;
 for(let i=0;i<FW_N;i++){let x=rnd(-1,1),y=rnd(-1,1),z=rnd(-1,1);const l=Math.hypot(x,y,z)||1,k=(ringy&&i%3?1:.55+Math.random()*.45)/l;if(ringy&&i%3)y*=.15;b.d[i*3]=x*k;b.d[i*3+1]=y*k;b.d[i*3+2]=z*k;const c=i%2?c1:c2;C[i*3]=c.r;C[i*3+1]=c.g;C[i*3+2]=c.b;}
 b.m.geometry.attributes.color.needsUpdate=true;b.m.material.size=s*(big?.075:.42);b.s=big?s:s*4.2;b.T=b.t=big?2.4:1.1;b.m.position.copy(p);(where||scene).add(b.m);fwStep(b,0);
 if(vol)sfx.boom(vol);if(!big&&!where){spark(p,0xffe0a0,3.5);}}
function fwStep(b,dt){b.t-=dt;if(b.t<=0){if(b.m.parent)b.m.parent.remove(b.m);return;}const k=1-b.t/b.T,r=b.s*(1-Math.exp(-3.4*k))*1.03,g=b.s*.42*k*k,P=b.m.geometry.attributes.position.array;for(let i=0;i<FW_N;i++){P[i*3]=b.d[i*3]*r;P[i*3+1]=b.d[i*3+1]*r-g;P[i*3+2]=b.d[i*3+2]*r;}b.m.geometry.attributes.position.needsUpdate=true;b.m.material.opacity=Math.min(1,(1-k)*1.7);}
function fwCount(){if(y27On())y27Bump('fw',1);}

/* goals: finish all three and Twenty joins you for good */
const Y27_G=[['b',7,'Find 7 gift boxes on the worlds'],['k',27,'Defeat 27 aliens'],['f',10,'Set off 10 fireworks with the Firework launcher']],Y27_S={box:'b',kills:'k',fw:'f'};
function y27Bump(s,n){const k=Y27_S[s],E=CAR.e27;if(!k||!y27On()||E.d)return;const g=Y27_G.find(x=>x[0]===k),was=E[k];if(was>=g[1])return;E[k]=Math.min(g[1],was+n);carDirty=true;if(E[k]>=g[1])card('2027 goal done',g[2],Y27_G.every(x=>E[x[0]]>=x[1])?'':'Finish all three for a new sidekick','#ffc531');
 if(Y27_G.every(x=>E[x[0]]>=x[1])){E.d=1;CAR.sk.twenty=Math.max(1,CAR.sk.twenty);CAR.on='twenty';lastPres='';carSave();card('New sidekick','Twenty joined you','The 2027 robot is yours to keep','#ffc531');}}
function y27Left(){const t=Y27_N-nowMs();if(t<=0)return'';const m=Math.ceil(t/6e4),d=Math.floor(m/1440),h=Math.floor(m%1440/60);return d?`${d} day${d>1?'s':''} ${h} h`:h?`${h} h ${m%60} min`:`${m} min`;}
function y27Html(){if(!y27On())return'';const E=CAR.e27,l=y27Left();return`<div class="y27g"><b>${l?`2027 starts in ${l}`:'Happy New Year 2027'}</b><small>${E.d?'You finished every 2027 goal. Twenty is yours.':'Finish these by 31 January and Twenty joins you.'} Daily gifts are doubled, and gift boxes are hidden on the worlds you can walk on.</small>${Y27_G.map(g=>`<div class="uc${E[g[0]]>=g[1]?' ok':''}"><div><b>${g[2]}</b><span class="pb"><i style="width:${Math.round(E[g[0]]/g[1]*100)}%"></i></span></div><span class="n">${E[g[0]]>=g[1]?'Done':`${E[g[0]]} / ${g[1]}`}</span></div>`).join('')}</div>`;}
function y27Welcome(){if(!y27On())return;const E=CAR.e27;if(!E.w){E.w=1;giftAdd(3,'Welcome to the 2027 party');}if(!E.n&&nowMs()>=Y27_N){E.n=1;giftAdd(3,'Happy New Year 2027');}carSave();}
function y27Strip(){const on=y27On(),b=$('y27'),l=on?y27Left():'';b.hidden=!on;$('intro').hidden=on;if(on){const t=l?`2027 starts in ${l}`:'Happy New Year 2027';if($('y27T').textContent!==t)$('y27T').textContent=t;}}
$('y27').onclick=e=>{e.currentTarget.blur();openGifts();};

/* gift boxes hidden on worlds: two each, new ones every day, six a day at most. Everyone finds their own */
const BOX_DAY=6;let boxes=[],boxW='',boxEnv=null;
function boxesClear(){for(const b of boxes){scene.remove(b.m,b.gl);disposeObj(b.m);b.gl.material.dispose();marks.delete('gb'+b.i);}boxes=[];}
function boxesPlace(){boxesClear();if(!y27On()||!groundWorld())return;if(CAR.gb.d!==today())CAR.gb={d:today(),l:[]};if(CAR.gb.l.length>=BOX_DAY)return;const h=[...(today()+world)].reduce((a,c)=>a*31+c.charCodeAt(0)|0,11);
 for(let i=0;i<2;i++){if(CAR.gb.l.includes(world+i))continue;const[x,z]=flatSpot(Math.abs(h)+i*97,34,120),y=groundAt(x,z),m=giftMesh(),gl=glowSprite(0xffd070,.75,3.6);m.position.set(x,y,z);m.rotation.y=i*2+.5;gl.position.set(x,y+.6,z);gl.material.fog=false;scene.add(m,gl);boxes.push({i,m,gl,x,y,z});}}
function updBoxes(dt){if(env!==boxEnv){boxEnv=env;if(started)boxesPlace();else boxEnv=null;}
 const quiet=!WV.on&&!ST.on,pr=pullR();for(let i=boxes.length-1;i>=0;i--){const b=boxes[i],dx=b.x-pl.p.x,dz=b.z-pl.p.z,d=Math.hypot(dx,dz);b.m.rotation.y+=dt*.7;b.m.position.y=b.y+.12+Math.sin(time*2+b.i)*.08;b.gl.material.opacity=.55+.25*Math.sin(time*3+b.i);
  if(quiet&&started)marks.set('gb'+b.i,{x:b.x,y:b.y+1.9,z:b.z,n:'Gift',c:'#ff8aa0'});else marks.delete('gb'+b.i);
  if(pr&&d<pr&&d>.5&&!ko){b.x-=dx/d*dt*7;b.z-=dz/d*dt*7;b.y=groundAt(b.x,b.z);b.m.position.x=b.gl.position.x=b.x;b.m.position.z=b.gl.position.z=b.z;}
  if(started&&!ko&&!drv&&!piloting&&d<1.6&&Math.abs(pl.p.y-b.y)<2.8){spark(b.gl.position,0xffd070,5);sfx.chime();scene.remove(b.m,b.gl);disposeObj(b.m);b.gl.material.dispose();marks.delete('gb'+b.i);boxes.splice(i,1);CAR.gb.l.push(world+b.i);giftAdd(1,CAR.gb.l.length>=BOX_DAY?'That was the last box for today':'You found a gift box');y27Bump('box',1);carSave();if(CAR.gb.l.length>=BOX_DAY){boxesClear();break;}}}}

/* fireworks over the title screen and over every world, and the moment 2027 starts */
let fwT=2,y27T=0,y27Was=0,finale=0,sign=null;const _fw=new V3(),_fr=new V3();
function y27Sign(on){if(on&&!sign){const t=ctex(512,128,(x,w,h)=>{x.clearRect(0,0,w,h);x.font='800 92px "Chakra Petch",system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.shadowColor='#ffb020';x.shadowBlur=22;const g=x.createLinearGradient(0,20,0,108);g.addColorStop(0,'#fff4c0');g.addColorStop(1,'#ffb020');x.fillStyle=g;for(let i=0;i<2;i++)x.fillText('2027',w/2,h/2+4);x.shadowBlur=0;const c=['#ff4f8b','#2fd5d0','#7dff9a','#b07aff'];for(let i=0;i<26;i++){x.fillStyle=c[i%4];x.fillRect(12+(i*71)%488,8+(i*37)%108,7,7);}});
   sign=new THREE.Mesh(new THREE.PlaneGeometry(1.9,.475),new THREE.MeshBasicMaterial({map:t,transparent:true,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));sign.position.set(0,4.12,-3.6);sign.userData.noMerge=true;setLayer(sign,1);ship.add(sign);}
 if(sign)sign.visible=on;}
function updY27(dt){for(const b of fwP)if(b.t>0)fwStep(b,dt);
 if((y27T-=dt)<=0){y27T=1;const t=nowMs();y27Strip();y27Sign(y27On());
  if(y27Was&&y27Was<Y27_N&&t>=Y27_N&&t-y27Was<9e4){finale=25;if(started){banner('Midnight','Happy New Year 2027','Look up!','#ffc531');confetti(camera.position.clone().add(_fw.set(0,0,-3).applyQuaternion(camera.quaternion)),new V3(0,1,0));}y27Welcome();}y27Was=t;
  if(started||t>=Y27_N)y27Welcome27(t);}
 updBoxes(dt);if(!y27On())return;if(finale>0)finale-=dt;if(document.hidden||(fwT-=dt)>0)return;
 fwT=finale>0?rnd(.25,.6):started?rnd(5,11):rnd(1.1,2.6);
 if(!started){if($('start').hidden)return;farCam.getWorldDirection(_fw);_fr.crossVectors(_fw,farCam.up).normalize();const D=farCam.position.length()?Math.max(2e3,farCam.position.distanceTo((SYS.earth||Object.values(SYS)[0]).p)*.9):4e3;_fr.multiplyScalar(rnd(-.5,1.1)*D).addScaledVector(farCam.up,rnd(.12,.55)*D).addScaledVector(_fw,D).add(farCam.position);fwBurst(_fr,D*rnd(.12,.2),0,farScene);return;}
 if(!groundWorld()||busy||WV.on&&WV.ph==='fight')return;const a=pl.yaw+rnd(-.9,.9),r=rnd(110,190);_fw.set(pl.p.x-Math.sin(a)*r,pl.p.y+rnd(55,95),pl.p.z-Math.cos(a)*r);fwBurst(_fw,rnd(17,28),inside()?0:.1);}
function y27Welcome27(t){if(t>=Y27_N&&!CAR.e27.n&&y27On())y27Welcome();}
y27Strip();
/* ---------- play reminders (Android app only) ---------- */
// The app shows a short notification: at most one a day, fewer the longer you are away, and only if you said yes.
const NAT_RG=window.AstroNative&&typeof window.AstroNative.remind==='function'?window.AstroNative:null;
let remOn=null;try{const v=localStorage.getItem('astro.remind');remOn=v==='1'?true:v==='0'?false:null;}catch(_){}
const REM_DAYS=[1,2,3,5,7,10,14];
function remindList(t){const L=[],used=new Set(),at=(d,h,m)=>{const x=new Date(t);x.setDate(x.getDate()+d);x.setHours(h,m,0,0);return x.getTime();},key=ms=>new Date(ms).toDateString();
 const put=(ms,a,b)=>{if(ms>t+36e5&&!used.has(key(ms))){used.add(key(ms));L.push({t:ms,a,b});}};
 // the New Year days come first, so an ordinary reminder never doubles up on them
 put(new Date(2026,11,31,18,0).getTime(),'2027 is hours away','Be in the game at midnight for the fireworks.');
 put(new Date(2027,0,1,11,0).getTime(),'Happy New Year 2027','Three New Year gifts are waiting for you.');
 const S=[];S.push(['A gift is waiting',CAR.gf>1?`You have ${CAR.gf} gifts to open. One could be a new sidekick.`:'Open it to see if a new sidekick is inside.']);
 S.push(['Sneak past the aliens','Crouch and they notice you from half as far away.']);
 if(CAR.on)S.push([`${SIDES[CAR.on].n} is ready to go`,'Your sidekick is waiting on the ship.']);else S.push(['Your crew is one short','Open a gift to find a sidekick.']);
 if(CAR.story<STORY.length)S.push([`Mission ${CAR.story+1}: ${STORY[CAR.story].n}`,'The next lantern is waiting for you.']);
 S.push(['Hold the beacon',CAR.st.best?`Your best is wave ${CAR.st.best}. Can you beat it?`:'See how many waves you can survive.']);
 if(CAR.cr>=60)S.push(['Make your guns stronger',`You have ${CAR.cr.toLocaleString()} credits to spend on gun levels.`]);
 REM_DAYS.forEach((d,i)=>{const ms=at(d,18,0),s=ms<Y27_Z&&ms>=Y27_A&&!CAR.e27.d&&i===2?['The 2027 party is still on','Find gift boxes on the worlds before 31 January.']:S[i%S.length];put(ms,s[0],s[1]);});
 return L.sort((a,b)=>a.t-b.t);}
let remDay='';
function remindPlan(){if(!NAT_RG)return;remDay=today();try{NAT_RG.remind(JSON.stringify(remOn?remindList(nowMs()):[]));}catch(_){}}
function remindSet(on){remOn=on;try{localStorage.setItem('astro.remind',on?'1':'0');}catch(_){}
 $('remM').textContent=on?'On':'Off';$('remM').setAttribute('aria-pressed',!!on);if(on&&NAT_RG&&!NAT_RG.canNotify())NAT_RG.askNotify();remindPlan();}
// Android's own permission box was answered
window.astroNotify=ok=>{if(!ok){remindSet(false);toast('Notifications are blocked for Astronaut. You can allow them in Android settings.',4000);setMsg(started?'':'Reminders are off. You can allow notifications in Android settings.');}else{setMsg('');remindPlan();}};
function remindStart(){$('remRow').hidden=!NAT_RG;if(!NAT_RG)return;$('remM').onclick=()=>remindSet(!remOn);$('askY').onclick=()=>{overClose('ask');remindSet(true);};$('askN').onclick=()=>{overClose('ask');remindSet(false);};
 if(remOn===null)setTimeout(()=>{if(!started&&!overTop()&&remOn===null)overOpen('ask');},900);
 else{if(remOn&&!NAT_RG.canNotify())remOn=false;$('remM').textContent=remOn?'On':'Off';$('remM').setAttribute('aria-pressed',!!remOn);remindPlan();}
 setInterval(()=>{if(remDay!==today())remindPlan();},6e4);document.addEventListener('visibilitychange',()=>{if(document.hidden)remindPlan();});}
/* ---------- main loop ---------- */
// tablets and phones: one brighter cabin light instead of five, set once so shaders never need rebuilding mid-game
if(TOUCH){const keep=shipLights[0];ship.traverse(o=>{if(o.isPointLight&&o!==keep)o.visible=false;});keep.distance=20;keep.intensity=1.15;keep.position.z=0;}
loadGalaxy(0);placeShipNear('earth');applyShipCfg();applyMyStyle();equip(curW,true);loadDecorModels();needSuit(myStyle.m||0);setWorld('orbit');
// merge the ship's static parts (furniture keeps its own meshes: its models replace stand-ins when they load)
let shipMerged=0;try{shipMerged=mergeStatic(ship,new Set([hatch,...items.map(i=>i.m),...Object.values(decor).map(d=>d.g)]));}catch(e){console.warn('merge',e);}
let crossK=0,shFrame=0,vehT=0,playT=0;setAliens(aliensOn);buildHotbar();renderSwatches();
$('alienB').onclick=e=>{e.currentTarget.blur();setAliens(!aliensOn);};$('alienM').onclick=e=>{setAliens(!aliensOn);if(aliensOn&&netMode)toast('Aliens appear in solo games only.',2500);};
const outCam=()=>shipCam===1&&world==='orbit';
const _cq=new QT(),_lpm=new V3();
function frame(now){requestAnimationFrame(frame);
 const rdt=(now-last)/1000,dt=Math.min(.05,Math.max(0,rdt));last=now;time+=dt;autoQuality(rdt);updGamepad(dt);
 const live=started&&!menuOpen&&!busy&&!ko&&!panelOpen;
 // the ship: where it is in my frame, whether I'm aboard, and riding along when a crewmate flies it somewhere
 updShipAnim(dt);
 if(started&&!busy&&!ko&&shipVis&&!shipAnim)onboard=piloting||inside();
 if(started&&!busy&&onboard&&!shipAnim&&(SH.g!==gal||SH.at!==world))transit({g:SH.g,at:SH.at},'ride',true);
 if(hatchP!==hatchTo)hatchP=hatchTo>hatchP?Math.min(hatchTo,hatchP+dt/1.3):Math.max(hatchTo,hatchP-dt/1.3);
 const he=hatchP*hatchP*(3-2*hatchP),openA=cfg.space?PI/2:PI/2+.488;hatch.rotation.x=-PI/2+openA*he;
 doorCol.on=hatchP<.97&&shipVis;porchCol.on=!!cfg.space&&hatchP>.97&&shipVis;
 if(ship.userData.doorLamp)ship.userData.doorLamp.material.color.setHex(hatchTo?0xffb020:0x3ccf6e);
 if(!started){pl.yaw=Math.sin(time*.12)*.7;pl.pitch=.05;}
 if(cfg.space)updFlight(dt,live);
 updVehicles(dt);updScout(dt);updWaves(dt);updAliens(dt);updRaiders(dt);updStory(dt);updCareer(dt);updEngine(dt);updShipXf();updHullView(!shipVis||shipAnim?false:piloting?!outCam():inside());
 updAim(dt);updatePlayer(dt);updStatus(dt);checkAttach();updShipXf();updItems(dt);updHealth(dt);
 shake+=(shakeTo-shake)*Math.min(1,dt*2);
 const eye=piloting?1.74:(G>20?1.48:1.62)*(1-crK*.37),bobY=G&&pl.ground?(Math.abs(Math.sin(bob))-.5)*.07*Math.min(1,Math.hypot(pl.v.x,pl.v.z)/3):0;
 roll+=((G||piloting?0:Math.sin(time*.5)*.025)+(ko?.5:0)-roll)*Math.min(1,dt*2);
 const sh=shake+(piloting?SHIP.thr*.004:0);
 // seated pilots look along the ship even when it is not my frame
 camera.position.set(pl.p.x+rnd(-1,1)*sh,pl.p.y+eye+bobY+rnd(-1,1)*sh-(ko?1.1:0),pl.p.z+rnd(-1,1)*sh);
 camera.rotation.set(pl.pitch,pl.yaw,roll,'YXZ');if(piloting&&shipXf){camera.quaternion.premultiply(SXq);}
 // the pilot leans forward over the console, or watches from behind the ship
 if(piloting&&world==='orbit'&&!busy){if(outCam()){_v.set(0,10.5,37);fromShipP(_v);camera.position.copy(_v);camera.position.x+=rnd(-1,1)*sh*2;camera.position.y+=rnd(-1,1)*sh*2;}else{_v.set(.3,.2,-2.25);if(shipXf)fromShipD(_v);camera.position.add(_v);}}camera.updateMatrixWorld();if(drv)vehCamera();if(PHO.on)updPhoto(dt);
 updSky(dt);
 fillL.intensity=cfg.space?.55:0;if(cfg.space){fillL.position.copy(camera.position);camera.getWorldDirection(fillL.target.position);fillL.target.position.add(camera.position);}
 sunL.target.position.copy(pl.p);sunL.position.copy(pl.p).addScaledVector(sunDir,160);sunL.intensity=sunI;
 // view model
 const vm=started&&!menuOpen&&!ko&&!panelOpen&&!drv&&!PHO.on;hands.visible=vm&&!(piloting&&outCam());gun.visible=vm&&!piloting;
 const sway=G?0:Math.sin(time*.9)*.012;hands.position.set(0,bobY*.5+sway,G?0:Math.sin(time*.6)*.01);
 hands.userData.R.visible=!gun.visible;
 drawT*=Math.exp(-dt*9);gun.position.set(GUN_REST.x,GUN_REST.y+bobY*.5+sway-drawT*.3,GUN_REST.z+kick*.06);gun.rotation.x=kick*.18-drawT*.7;aimPose();if(kick>.02||crossK>0){crossK=kick>.02?kick:0;$('cross').style.setProperty('--k',crossK.toFixed(2));}
 const fly=cfg.space?SHIP.thr:shipAnim?1:0;
 for(const g of ship.userData.glow)g.material.opacity=g.scale.x>2?(cfg.space||shipAnim?.5+fly*.5:.12):(time%1.2<.3?1:.15);
 if(cfg.blink)cfg.blink.material.opacity=time%1.4<.25?1:.12;
 if(cfg.storm){stormT-=dt;if(stormT<0){stormT=3+Math.random()*7;flash=1;setTimeout(sfx.thunder,400+Math.random()*900);}flash*=Math.exp(-dt*7);}
 hemi.intensity=baseHemi+flash*1.8;
 const pulse=.5+.5*Math.sin(time*3);halo.material.opacity=.35+.4*pulse;conL.intensity=.4+.4*pulse;
 updDecor(dt);
 // prompts and context buttons
 const ins=inside(),lp=_lpm.copy(lpos()),can=started&&!busy&&!piloting&&!ko&&!panelOpen&&!menuOpen;
 nearConsole=can&&ins&&lp.z<-4.3;
 nearWard=false;
 nearAirlock=can&&shipVis&&!shipAnim&&Math.abs(lp.x)<1.7&&lp.z>6&&lp.z<(cfg.space?12.5:16)&&lp.y>(cfg.space?.3:-3)&&lp.y<5;
 nearPush=null;
 if(can&&!nearConsole&&!nearWard){let bd=1.9;camera.getWorldDirection(_v2);for(const r of remote.values()){if(!r.vis||r.d.ko)continue;_v.copy(r.av.g.position).add(_v3.set(0,1,0)).sub(camera.position);const d=_v.length();if(d<bd+1&&_v.dot(_v2)>d*.5){bd=d;nearPush=r;}}}
 const canLand=piloting&&nearPlanet&&nearDist<.9,P=TOUCH?'Tap Use · ':'Press E · ';
 let pr='';
 if(nearConsole)pr=P+(cfg.space?'fly the ship or pick a destination':'take off, or pick a destination');
 else if(nearWard)pr=P+'open the wardrobe';
 else if(nearAirlock)pr=P+(hatchTo?(cfg.space?'close the airlock':'close the hatch'):(cfg.space?'open the airlock':'open the hatch'));
 else if(nearPush)pr=P+`push ${nearPush.d.n}`;
 else if(engPrompt)pr=engPrompt;else if(drv&&drv.fly)pr=scoutPrompt();else if(nearScout)pr=P+'fly your scout';else if(drv)pr=Math.abs(drv.spd)<1?(TOUCH?'Tap Use · get out':'Press E · get out · V camera'):'';else if(nearVeh)pr=P+`drive the ${nearVeh.T.name}`;
 const flySp=!cfg.space?0:piloting?SHIP.v.length():drv===SCV?SO.v.length():0;updStreaks(dt,flySp);
 if(!pr&&!piloting&&flySp>600)pr=`${fmtSpd(flySp)}${supOn?' · SUPER SPEED':TOUCH?' · hold Boost for super speed':' · hold Shift for super speed'}`;
 if(ST.pr)pr=ST.pr;setPrompt(pr);const anyUse=ST.near||nearConsole||nearWard||nearAirlock||!!nearPush||canLand||!!nearVeh||!!drv||nearScout||!!engPrompt;$('bUse').classList.toggle('on',anyUse);$('bUse').textContent=drv&&drv.fly?scUseLabel():canLand?'Land':nearPush&&!nearConsole&&!nearWard&&!nearAirlock?'Push':'Use';
 updHotbar();updFeel(dt);updEvents(dt);updMeteors(dt);updY27(dt);updSide(dt);updChat();updBolts(dt);updFx(dt);updSamples(dt);updNature();updRemote(dt);updLabels();updMarks();renderPad();
 $('fuel').classList.toggle('on',started&&G>0&&!ins&&!swimming&&!drv);$('fuelB').style.width=(fuel/fuelCap()*100)+'%';
 $('hp').classList.toggle('on',started&&(netMode!==null||hp<100||WV.on));document.documentElement.classList.toggle('veh',!!(piloting||drv));vehT=piloting||drv?vehT+dt:0;document.documentElement.classList.toggle('hintsOff',playT>20);document.documentElement.classList.toggle('vhOff',vehT>8);if(started)playT+=dt;
 for(const f of shipModel?modelFlames:ship.userData.flames){const o=(busy&&onboard?.85:shipAnim?.95:cfg.space?SHIP.thr*.9:0)*(.8+Math.random()*.4);f.material.opacity=o;f.visible=o>.01;f.scale.y=1+(cfg.space?SHIP.thr*1.6:shipAnim?1.2:0);}
 $('visor').classList.toggle('on',started&&!ins&&world!=='earth');
 // helmet light: automatic in the dark unless switched
 const dark=!ins&&(cfg.space?inShadow:dayF<.35);torch.intensity=(torchMode===1||(torchMode===0&&dark&&started))?2.2:0;
 const under=cfg.sea!=null&&camera.position.y<cfg.sea;$('uw').classList.toggle('on',under);if(under){const lv=cfg.liq==='lava';scene.fog.color.setRGB(lv?.5:.01,lv?.12:.08,lv?.02:.1);scene.fog.near=0;scene.fog.far=lv?4:28;}
 if(ac){const t=ac.currentTime;humG.gain.setTargetAtTime(ins?.05+(piloting?SHIP.thr*.25:0):(cfg.atm?.012:0),t,.4);windG.gain.setTargetAtTime(cfg.atm&&!under?(ins?.015:.1):0,t,.6);}
 // two passes: deep sky and planets far away, then everything near
 if(Q.shadowEvery>1){renderer.shadowMap.autoUpdate=false;if(++shFrame%Q.shadowEvery===0)renderer.shadowMap.needsUpdate=true;}else renderer.shadowMap.autoUpdate=true;
 renderer.clear();
 const titleOn=!started&&!$('start').hidden&&!busy;
 if(titleOn){titleCam();starG.position.copy(farCam.position);renderer.render(farScene,farCam);}else{
 if(cfg.space){farCam.position.copy(camera.position).applyQuaternion(REF.q).add(REF.p);farCam.quaternion.copy(REF.q).multiply(camera.quaternion);}
 else{farCam.position.set(0,0,0);farCam.quaternion.copy(skyQi).multiply(camera.quaternion);}
 starG.position.copy(farCam.position);
 updAstraClip();renderer.render(farScene,farCam);renderer.clearDepth();renderer.render(scene,camera);}
 // the weapon and gloves last, with their own depth, so they never sink into walls
 vmRoot.position.copy(camera.position);vmRoot.quaternion.copy(camera.quaternion);if(!titleOn&&(gun.visible||hands.visible)){renderer.clearDepth();const zf=camera.fov;if(aimK){camera.fov=baseFov();camera.updateProjectionMatrix();}renderer.render(vmScene,camera);if(aimK){camera.fov=zf;camera.updateProjectionMatrix();}}
 if(PHO.shot)photoCapture();
 renderPreview();renderMenuAv();}
requestAnimationFrame(frame);
$('goT').textContent='Play solo';lockStart(false);giftStart();remindStart();
})();
