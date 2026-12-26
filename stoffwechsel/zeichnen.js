/* Stoffwechsel · Zeichenwerkzeug: eine Leinwand (600×640 Einheiten), Teilchen auf Bahnen, Beschriftung mit Mindestgröße.
   Aufruf je Bild in einfacher Reihenfolge: Szene malt Flächen, e.flow(...) lässt Teilchen laufen, e.lab(...) beschriftet. */
(function(){
'use strict';
const W=600,H=640,TAU=Math.PI*2;
const C={bg:'#2a0e1b',bg2:'#3a1526',tis:'#6b2a3c',tis2:'#8a3b4d',skin:'#4a1b2d',line:'#b4687a',ink:'#fff1ea',dim:'#dcaeb0',
  glu:'#ffc93c',fru:'#ff9a3c',aa:'#4fd6c1',fat:'#fbeecb',lac:'#ff7d66',o2:'#8cc8ff',co2:'#b9a9b6',h2o:'#66b6e8',atp:'#f7ff8a',ure:'#c0d86b',na:'#e3b8ff',h:'#ff5d5d',ins:'#ff9fd0',art:'#d8404f',ven:'#6a5a9e',fib:'#a8c686',mus:'#a83b4c',liv:'#7d2f2c',ket:'#ffb7a1',ngf:'#b7ff6a',cyt:'#ff8a3c',pge:'#ff5fa8',res:'#5fe3b2',mmp:'#ff6a5a'};
function smooth(P,closed){ // Catmull-Rom → {p:Path2D, s:[[x,y,ang]…], len}
  const n=P.length,g=i=>closed?P[(i+n)%n]:P[Math.max(0,Math.min(n-1,i))],p=new Path2D(),s=[];p.moveTo(P[0][0],P[0][1]);
  for(let i=0;i<(closed?n:n-1);i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2),x1=b[0]+(c[0]-a[0])/6,y1=b[1]+(c[1]-a[1])/6,x2=c[0]-(d[0]-b[0])/6,y2=c[1]-(d[1]-b[1])/6;p.bezierCurveTo(x1,y1,x2,y2,c[0],c[1]);
    for(let k=0;k<16;k++){const t=k/16,u=1-t;s.push([u*u*u*b[0]+3*u*u*t*x1+3*u*t*t*x2+t*t*t*c[0],u*u*u*b[1]+3*u*u*t*y1+3*u*t*t*y2+t*t*t*c[1]])}}
  if(closed)p.closePath();else s.push(P[n-1].slice());
  let L=0;const D=[0];for(let i=1;i<s.length;i++){L+=Math.hypot(s[i][0]-s[i-1][0],s[i][1]-s[i-1][1]);D.push(L)}
  return{p,s,D,len:L,at(d){d=Math.max(0,Math.min(L,d));let a=0,b=D.length-1;while(b-a>1){const m=(a+b)>>1;D[m]<=d?a=m:b=m}const t=(d-D[a])/((D[b]-D[a])||1),A=s[a],B=s[b];return[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,Math.atan2(B[1]-A[1],B[0]-A[0])]}}}
function Engine(cv){const c=cv.getContext('2d'),e={W,H,C,c,t:0,focus:null,small:false,TAU};let s=1,ox=0,oy=0,S=1,flows=new Map(),paths=new Map(),cw=0,ch=0,art=new Map(),bgc=null;
  e.cam={x:300,y:320,z:1};e.ziel=null;e.hits=[];
  e.reset=()=>{flows=new Map();paths=new Map()};
  e.size=()=>{const r=cv.getBoundingClientRect(),d=Math.min(e.qual||2,window.devicePixelRatio||1);if(!r.width||!r.height)return false;const w=Math.round(r.width*d),h=Math.round(r.height*d);cw=r.width;ch=r.height;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;art=new Map();bgc=null}s=Math.min(cw/W,ch/H);e.d=d;e.small=s<.8;e.s=s;return true};
  /* Kamera: weich zum Ziel, Grenzen so, dass das Bild nie wegläuft */
  const lim=k=>{k.z=Math.max(1,Math.min(7,k.z));const hw=cw/(2*s*k.z),hh=ch/(2*s*k.z),X0=-(cw/s-W)/2,Y0=-(ch/s-H)/2;const f=(v,h,a,b)=>b-a<=2*h?(a+b)/2:Math.max(a+h,Math.min(b-h,v));k.x=f(k.x,hw,X0,W-X0);k.y=f(k.y,hh,Y0,H-Y0);return k};
  e.go=(x,y,z,hart)=>{const k=lim({x,y,z});if(hart){e.cam=k;e.ziel=null}else e.ziel=k};
  e.zoomAt=(px,py,f,weich)=>{const b=e.ziel&&weich?e.ziel:e.cam,z=Math.max(1,Math.min(7,b.z*f)),wx=b.x+(px-cw/2)/(s*b.z),wy=b.y+(py-ch/2)/(s*b.z);e.go(wx-(px-cw/2)/(s*z),wy-(py-ch/2)/(s*z),z,!weich)};
  e.pan=(dx,dy)=>e.go(e.cam.x-dx/(s*e.cam.z),e.cam.y-dy/(s*e.cam.z),e.cam.z,true);
  e.kamera=dt=>{if(!e.ziel)return false;const q=1-Math.exp(-dt*4.2),c0=e.cam,g=e.ziel;c0.z=Math.exp(Math.log(c0.z)+(Math.log(g.z)-Math.log(c0.z))*q);c0.x+=(g.x-c0.x)*q;c0.y+=(g.y-c0.y)*q;if(Math.abs(c0.z-g.z)<.004&&Math.hypot(c0.x-g.x,c0.y-g.y)<.4){e.cam=Object.assign({},g);e.ziel=null}lim(e.cam);return true};
  e.begin=()=>{S=s*e.cam.z;ox=cw/2-e.cam.x*S;oy=ch/2-e.cam.y*S;c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;
    if(!bgc){bgc=document.createElement('canvas');bgc.width=Math.max(1,cv.width>>1);bgc.height=Math.max(1,cv.height>>1);const b=bgc.getContext('2d'),w=bgc.width,h=bgc.height,g=b.createRadialGradient(w*.5,h*.42,0,w*.5,h*.45,Math.max(w,h)*.75);g.addColorStop(0,'#4a1a30');g.addColorStop(.55,'#2f1020');g.addColorStop(1,'#1c0811');b.fillStyle=g;b.fillRect(0,0,w,h);for(let i=0;i<26;i++){const x=(i*.7548777%1)*w,y=(i*.5698403%1)*h,r=(8+(i*7)%26)*w/400,q=b.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'#c2556c22');q.addColorStop(.8,'#c2556c12');q.addColorStop(1,'#c2556c00');b.fillStyle=q;b.beginPath();b.arc(x,y,r,0,TAU);b.fill()}}
    c.drawImage(bgc,0,0,cv.width,cv.height);c.setTransform(S*e.d,0,0,S*e.d,ox*e.d,oy*e.d);const hx=(cw/s-W)/2,hy=(ch/s-H)/2;e.x0=-hx;e.x1=W+hx;e.y0=-hy;e.y1=H+hy;e.zoom=e.cam.z;e.hits.length=0;c.lineJoin=c.lineCap='round'};
  e.begin0=()=>{S=1;s=1;e.small=false};
  e.toWorld=(px,py)=>[(px-ox)/S,(py-oy)/S];e.toScreen=(x,y)=>[x*S+ox,y*S+oy];e.px=n=>n/S;
  e.fs=z=>Math.max(z*s,12.5)*Math.pow(e.cam.z,.3)/S;
  /* Hervorhebung: ohne Fokus alles sichtbar, sonst nur das Passende */
  e.on=k=>!e.focus||!k||[].concat(k).some(x=>[].concat(e.focus).includes(x))?1:.2;
  e.path=(id,P,cl)=>{let p=paths.get(id);if(!p){p=smooth(P,cl);paths.set(id,p)}return p};
  e.shape=(P,cl)=>smooth(P,cl!==false);
  e.fill=(p,f,st,w)=>{if(f){c.fillStyle=f;c.fill(p)}if(st){c.strokeStyle=st;c.lineWidth=w||2;c.stroke(p)}};
  e.circ=(x,y,r,f,st,w)=>{c.beginPath();c.arc(x,y,Math.max(0,r),0,TAU);if(f){c.fillStyle=f;c.fill()}if(st){c.strokeStyle=st;c.lineWidth=w||2;c.stroke()}};
  e.ell=(x,y,a,b,r,f,st,w)=>{c.beginPath();c.ellipse(x,y,a,b,r||0,0,TAU);if(f){c.fillStyle=f;c.fill()}if(st){c.strokeStyle=st;c.lineWidth=w||2;c.stroke()}};
  e.rr=(x,y,w,h,r,f,st,lw)=>{c.beginPath();c.roundRect(x,y,w,h,r);if(f){c.fillStyle=f;c.fill()}if(st){c.strokeStyle=st;c.lineWidth=lw||2;c.stroke()}};
  e.grad=(x0,y0,x1,y1,a,b)=>{const g=c.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,a);g.addColorStop(1,b);return g};
  /* Füllstand innerhalb einer Form, f 0–1 zwischen y0 (oben) und y1 (unten) */
  e.level=(p,f,y0,y1,col)=>{c.save();c.clip(p);const y=y1-(y1-y0)*Math.max(0,Math.min(1,f));c.fillStyle=col;c.beginPath();c.moveTo(-99,H+99);c.lineTo(-99,y);for(let x=0;x<=W;x+=12)c.lineTo(x,y+Math.sin(x*.07+e.t*2)*1.8);c.lineTo(W+99,H+99);c.fill();c.restore()};
  e.lab=(x,y,t,o)=>{o=o||{};if(!t)return 0;if(o.d&&e.cam.z<o.d)return 0;const z=e.fs(o.z||15),a=o.k?e.on(o.k):1;c.save();c.globalAlpha*=a;c.font=`${o.b?700:500} ${z}px "IBM Plex Sans",system-ui,sans-serif`;c.textBaseline='middle';const L=String(t).split('\n'),lh=z*1.18;let w=0;for(const l of L)w=Math.max(w,c.measureText(l).width);const al=o.a||'c';let lx=al==='l'?x:al==='r'?x-w:x-w/2;const pad=z*.35;lx=Math.max(e.x0+pad+2,Math.min(e.x1-w-pad-2,lx));const h=L.length*lh,ty=Math.max(e.y0+h/2+3,Math.min(e.y1-h/2-3,y));
    if(o.bg!==0){c.fillStyle=o.bg||'#2a0e1bd0';c.beginPath();c.roundRect(lx-pad,ty-h/2-pad*.4,w+pad*2,h+pad*.8,z*.35);c.fill()}
    if(o.to){c.strokeStyle=o.c||C.dim;c.lineWidth=1.5;c.beginPath();c.moveTo(al==='l'?lx+w+pad:al==='r'?lx-pad:lx+w/2,ty);c.lineTo(o.to[0],o.to[1]);c.stroke()}
    c.fillStyle=o.c||C.ink;L.forEach((l,i)=>{const lw=c.measureText(l).width;c.fillText(l,al==='l'?lx:al==='r'?lx+w-lw:lx+(w-lw)/2,ty-h/2+lh*(i+.5))});c.restore();return w};
  e.arrow=(x0,y0,x1,y1,col,w)=>{const a=Math.atan2(y1-y0,x1-x0),h=(w||3)*2.6;c.strokeStyle=c.fillStyle=col;c.lineWidth=w||3;c.beginPath();c.moveTo(x0,y0);c.lineTo(x1-Math.cos(a)*h,y1-Math.sin(a)*h);c.stroke();c.beginPath();c.moveTo(x1,y1);c.lineTo(x1-Math.cos(a-.45)*h*1.3,y1-Math.sin(a-.45)*h*1.3);c.lineTo(x1-Math.cos(a+.45)*h*1.3,y1-Math.sin(a+.45)*h*1.3);c.fill()};
  /* Moleküle: Farbe und Form gehören zusammen */
  const roh=(c,k,r,rot)=>{c.save();const poly=(n,r)=>{c.beginPath();for(let i=0;i<n;i++){const a=i/n*TAU-Math.PI/2;c[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}c.closePath()};const e={circ:(x,y,r,f,st,w)=>{c.beginPath();c.arc(x,y,Math.max(0,r),0,TAU);if(f){c.fillStyle=f;c.fill()}if(st){c.strokeStyle=st;c.lineWidth=w||2;c.stroke()}},ell:(x,y,a,b,q,f)=>{c.beginPath();c.ellipse(x,y,a,b,q||0,0,TAU);c.fillStyle=f;c.fill()}};c.lineWidth=Math.max(1,r*.18);c.strokeStyle='#2a0e1b99';
    if(k==='glu'){c.rotate(rot||0);poly(6,r);c.fillStyle=C.glu;c.fill();c.stroke()}
    else if(k==='fru'){c.rotate(rot||0);poly(5,r);c.fillStyle=C.fru;c.fill();c.stroke()}
    else if(k==='aa'){e.circ(0,0,r*.85,C.aa,'#2a0e1b99',r*.18);e.circ(-r*.2,-r*.2,r*.28,'#d6fff6')}
    else if(k==='fat'){c.rotate(rot||0);c.strokeStyle=C.fat;c.lineWidth=r*.42;c.beginPath();c.moveTo(-r*.2,0);for(let i=1;i<6;i++)c.lineTo(-r*.2-i*r*.42,(i%2?-1:1)*r*.32);c.stroke();e.circ(r*.25,0,r*.52,'#ffdf8f','#2a0e1b99',r*.15)}
    else if(k==='lac'){c.rotate(rot||0);poly(3,r*1.1);c.fillStyle=C.lac;c.fill();c.stroke()}
    else if(k==='o2'){e.circ(-r*.42,0,r*.58,C.o2,'#2a0e1b99',1);e.circ(r*.42,0,r*.58,C.o2,'#2a0e1b99',1)}
    else if(k==='co2'){e.circ(-r*.75,0,r*.45,C.o2,'#2a0e1b99',1);e.circ(r*.75,0,r*.45,C.o2,'#2a0e1b99',1);e.circ(0,0,r*.55,C.co2,'#2a0e1b99',1)}
    else if(k==='h2o'){c.beginPath();c.moveTo(0,-r*1.2);c.bezierCurveTo(r*.9,0,r*.8,r,0,r);c.bezierCurveTo(-r*.8,r,-r*.9,0,0,-r*1.2);c.fillStyle=C.h2o;c.fill()}
    else if(k==='atp'){c.rotate(rot||0);c.beginPath();for(let i=0;i<8;i++){const a=i/8*TAU,q=i%2?r*.55:r*1.25;c[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}c.closePath();c.fillStyle=C.atp;c.fill()}
    else if(k==='ure'){c.rotate(.78);c.fillStyle=C.ure;c.fillRect(-r*.65,-r*.65,r*1.3,r*1.3);c.strokeRect(-r*.65,-r*.65,r*1.3,r*1.3)}
    else if(k==='na'||k==='h'||k==='pi'){const q=k==='h'?r*.6:r*.7;e.circ(0,0,q,k==='na'?C.na:k==='h'?C.h:'#ffb84d','#2a0e1b99',1);c.strokeStyle='#2a0e1b';c.lineWidth=1.4;c.beginPath();c.moveTo(-q*.5,0);c.lineTo(q*.5,0);if(k!=='pi'){c.moveTo(0,-q*.5);c.lineTo(0,q*.5)}c.stroke()}
    else if(k==='ins'){e.circ(-r*.4,0,r*.5,null,C.ins,r*.38);c.strokeStyle=C.ins;c.lineWidth=r*.38;c.beginPath();c.moveTo(r*.1,0);c.lineTo(r*1.2,0);c.moveTo(r*.8,0);c.lineTo(r*.8,r*.5);c.stroke()}
    else if(k==='chy'){e.circ(0,0,r*1.15,'#fbeecb','#c9a24a',r*.25);e.circ(-r*.3,-r*.3,r*.3,'#ffdf8f');e.circ(r*.35,r*.1,r*.28,'#ffdf8f')}
    else if(k==='ket'){c.rotate(rot||0);poly(4,r);c.fillStyle=C.ket;c.fill();c.stroke()}
    else if(k==='fib'){c.rotate(rot||0);c.strokeStyle=C.fib;c.lineWidth=r*.55;c.beginPath();c.moveTo(-r*1.4,0);c.quadraticCurveTo(-r*.5,-r,0,0);c.quadraticCurveTo(r*.5,r,r*1.4,0);c.stroke()}
    else if(k==='rbc'){e.ell(0,0,r*1.5,r*1.05,0,'#d23a47');e.ell(0,0,r*.8,r*.48,0,'#8f1e2b')}
    else if(k==='ngf'){for(let i=0;i<3;i++){const a=i/3*TAU;e.circ(Math.cos(a)*r*.5,Math.sin(a)*r*.5,r*.52,C.ngf,'#2a0e1b99',r*.14)}}
    else if(k==='cyt'){poly(3,r*.95);c.fillStyle=C.cyt;c.fill();c.stroke();c.rotate(Math.PI);poly(3,r*.95);c.fill();c.stroke()}
    else if(k==='pge'){c.rotate(.4);poly(5,r*.72);c.fillStyle=C.pge;c.fill();c.stroke();c.strokeStyle=C.pge;c.lineWidth=r*.3;c.beginPath();c.moveTo(r*.6,0);c.lineTo(r*1.1,-r*.4);c.lineTo(r*1.6,0);c.stroke()}
    else if(k==='res'){c.beginPath();c.moveTo(0,r);c.bezierCurveTo(-r*1.5,-r*.2,-r*.7,-r*1.1,0,-r*.4);c.bezierCurveTo(r*.7,-r*1.1,r*1.5,-r*.2,0,r);c.fillStyle=C.res;c.fill();c.stroke()}
    else if(k==='mmp'){c.beginPath();c.moveTo(0,0);c.arc(0,0,r,.5,TAU-.5);c.closePath();c.fillStyle=C.mmp;c.fill();c.stroke()}
    else if(k==='neu'||k==='m1'||k==='m2'){const f=k==='neu'?['#f3d9ff','#8a55c9']:k==='m1'?['#ff9d7a','#9c2f22']:['#8fe8cf','#1f7a66'];c.beginPath();for(let i=0;i<=24;i++){const a=i/24*TAU,q=r*(k==='neu'?1.25+.05*Math.sin(a*7):1.5+.22*Math.sin(a*5)+.1*Math.sin(a*8+1));c[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}c.closePath();c.fillStyle=f[0];c.fill();c.strokeStyle='#2a0e1b88';c.stroke();if(k==='neu')for(let i=0;i<3;i++)e.circ(-r*.5+i*r*.5,(i%2?-.3:.2)*r,r*.36,f[1]);else e.ell(r*.1,0,r*.62,r*.45,.4,f[1])}
    else if(k==='dht'||k==='lak'||k==='raf'){const F=k==='dht'?['#c79bff','#c79bff']:k==='lak'?['#ffe58a','#ffb35c']:['#ffe58a','#ffb35c','#ff8c5a'],n=F.length,q=r*(n>2?.62:.72);c.rotate(-.4);for(let i=0;i<n;i++){c.save();c.translate((i-(n-1)/2)*q*1.72,0);c.rotate(Math.PI/6);poly(6,q);c.fillStyle=F[i];c.fill();c.stroke();c.restore()}}
    else if(k==='his'){c.save();c.translate(-r*.35,0);poly(5,r*.75);c.fillStyle='#ff62d0';c.fill();c.stroke();c.restore();c.strokeStyle='#ff62d0';c.lineWidth=r*.34;c.beginPath();c.moveTo(r*.3,0);c.lineTo(r*.8,-r*.45);c.lineTo(r*1.4,0);c.stroke()}
    else if(k==='cg'){c.strokeStyle='#ffb02e';c.lineWidth=r*.5;c.beginPath();c.arc(-r*.6,0,r*.45,0,TAU);c.moveTo(-r*.1,0);c.bezierCurveTo(r*.3,-r,r*.7,r,r*1.35,-r*.2);c.stroke()}
    else if(k==='glt'||k==='ga'){poly(4,r*1.05);c.fillStyle=k==='glt'?'#ff9b3d':'#56d8e6';c.fill();c.stroke()}
    else if(k==='ach'){c.strokeStyle='#9be564';c.lineWidth=r*.36;c.beginPath();for(let i=0;i<4;i++){const a=i/4*TAU+.5;c.moveTo(0,0);c.lineTo(Math.cos(a)*r*1.15,Math.sin(a)*r*1.15)}c.stroke();e.circ(0,0,r*.5,'#d6ffb0','#2a0e1b99',1)}
    else if(k==='h2'){e.circ(-r*.38,0,r*.5,'#ffffff','#2a0e1b99',1);e.circ(r*.38,0,r*.5,'#ffffff','#2a0e1b99',1)}
    else if(k==='no'){e.circ(-r*.4,0,r*.58,'#6f95ff','#2a0e1b99',1);e.circ(r*.45,0,r*.5,'#ff5c50','#2a0e1b99',1)}
    else if(k==='ghr'||k==='glp'||k==='lep'){const f=k==='ghr'?'#ff8f5c':k==='glp'?'#74e6b4':'#8fd0ff';c.strokeStyle=f;c.lineWidth=r*.55;c.beginPath();if(k==='ghr'){c.moveTo(-r*1.3,r*.3);c.bezierCurveTo(-r*.6,-r*1.3,0,r*1.2,r*.5,-r*.2);c.stroke();c.strokeStyle='#ffdf8f';c.lineWidth=r*.3;c.beginPath();c.moveTo(r*.5,-r*.2);c.lineTo(r*.9,r*.4);c.lineTo(r*1.4,-r*.2)}else if(k==='glp'){c.moveTo(-r*1.2,r*.5);for(let i=1;i<6;i++)c.lineTo(-r*1.2+i*r*.48,(i%2?-.5:.5)*r)}else for(let i=0;i<3;i++){c.moveTo((i-1)*r*.75,-r*.85);c.lineTo((i-1)*r*.75,r*.85)}c.stroke()}
    else if(k==='amy'){c.beginPath();c.moveTo(0,0);c.arc(0,0,r*1.1,.45,TAU-.45);c.closePath();c.fillStyle='#ffc6ee';c.fill();c.stroke()}
    else if(k==='ca'||k==='cl'){e.circ(0,0,r*.72,k==='ca'?'#8fe38f':'#5fd6a0','#2a0e1b99',1);c.strokeStyle='#0d3a1c';c.lineWidth=1.5;c.beginPath();const p=x=>{c.moveTo(x-r*.24,0);c.lineTo(x+r*.24,0);if(k==='ca'){c.moveTo(x,-r*.24);c.lineTo(x,r*.24)}};if(k==='ca'){p(-r*.3);p(r*.3)}else p(0);c.stroke()}
    else if(k==='end'){c.beginPath();for(let i=0;i<10;i++){const a=i/10*TAU-Math.PI/2,q=i%2?r*.5:r*1.15;c[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}c.closePath();c.fillStyle='#8affc9';c.fill();c.stroke()}
    else if(k==='scf'){c.strokeStyle='#ffe9a8';c.lineWidth=r*.4;c.beginPath();c.moveTo(0,0);c.lineTo(r*.6,r*.4);c.lineTo(r*1.2,-r*.1);c.stroke();e.circ(-r*.25,0,r*.55,'#ffb84d','#2a0e1b99',1)}
    else if(k==='b1'||k==='b2'||k==='b3'){const f={b1:'#7fcf6a',b2:'#b48cf0',b3:'#f0a35c'}[k];c.rotate(-.3);c.beginPath();c.roundRect(-r*1.35,-r*.62,r*2.7,r*1.24,r*.62);c.fillStyle=f;c.fill();c.stroke();e.circ(-r*.5,0,r*.22,'#ffffff88');e.circ(r*.2,r*.1,r*.18,'#ffffff66');c.strokeStyle=f;c.lineWidth=r*.14;c.beginPath();c.moveTo(r*1.35,0);c.quadraticCurveTo(r*1.7,-r*.5,r*2.1,0);c.stroke()}
    else if(k==='oc'){c.beginPath();for(let i=0;i<=40;i++){const a=i/40*TAU,q=r*(1.35+(a>.5&&a<2.7?.16*Math.sin(a*16):.05*Math.sin(a*5)));c[i?'lineTo':'moveTo'](Math.cos(a)*q*1.15,Math.sin(a)*q*.85)}c.closePath();c.fillStyle='#ff9bb0';c.fill();c.stroke();for(const[x,y]of[[-.6,-.25],[0,-.45],[.6,-.2],[-.1,.15]])e.circ(x*r,y*r,r*.27,'#9c2f5a')}
    else if(k==='ad'){c.fillStyle='#8fb6ff';poly(6,r*.72);c.fill();c.stroke();c.save();c.translate(r*.95,r*.3);c.fillStyle='#c9dcff';poly(5,r*.5);c.fill();c.stroke();c.restore()}
    else if(k==='ob'){c.beginPath();c.roundRect(-r,-r*.85,r*2,r*1.7,r*.4);c.fillStyle='#8fe8cf';c.fill();c.stroke();e.circ(r*.1,0,r*.42,'#1f7a66')}
    c.restore()};
  /* Teilchen werden einmal mit Licht und Schatten gemalt und danach nur noch als Bild gesetzt */
  const spr=(k,q)=>{const id=k+q;let v=art.get(id);if(v)return v;v=document.createElement('canvas');v.width=v.height=q;const g=v.getContext('2d'),r=q/6.4;g.lineJoin=g.lineCap='round';g.translate(q/2,q/2);if(k==='atp'){g.shadowColor='#f7ff8a';g.shadowBlur=r*.9}roh(g,k,r,0);g.shadowBlur=0;g.globalCompositeOperation='source-atop';let l=g.createRadialGradient(-r*.55,-r*.7,0,-r*.3,-r*.4,r*1.9);l.addColorStop(0,'#ffffffb0');l.addColorStop(.35,'#ffffff30');l.addColorStop(1,'#ffffff00');g.fillStyle=l;g.fillRect(-q,-q,2*q,2*q);l=g.createLinearGradient(-r,-r,r*1.2,r*1.3);l.addColorStop(.45,'#2a0e1b00');l.addColorStop(1,'#2a0e1b88');g.fillStyle=l;g.fillRect(-q,-q,2*q,2*q);art.set(id,v);return v};
  e.mol=(k,x,y,r,rot,al)=>{r=r||7;if(e.small)r*=1.3;const px=r*6.4*S*e.d;if(px<1)return;const q=px<40?48:px<90?96:px<190?200:420,v=spr(k,q),w=r*6.4;const ga=c.globalAlpha;if(al!=null)c.globalAlpha=ga*al;if(c.globalAlpha<.02){c.globalAlpha=ga;return}if(rot){c.save();c.translate(x,y);c.rotate(rot);c.drawImage(v,-w/2,-w/2,w,w);c.restore()}else c.drawImage(v,x-w/2,y-w/2,w,w);c.globalAlpha=ga;if(e.hits.length<400)e.hits.push([k,x,y,r])};
  /* aufwendige, unbewegte Flächen einmal je Zoomstufe malen */
  e.fest=(id,x,y,w,h,fn)=>{const zq=e.cam.z<1.6?1:e.cam.z<3.2?2:4,q=Math.min(s*e.d*zq,3200/Math.max(w,h)),key=id+zq;let v=art.get(key);if(!v){v=document.createElement('canvas');v.width=Math.ceil(w*q);v.height=Math.ceil(h*q);const g=v.getContext('2d');g.scale(q,q);g.translate(-x,-y);g.lineJoin=g.lineCap='round';fn(g);art.set(key,v)}c.drawImage(v,x,y,w,h)};
  /* Doppelmembran aus Lipiden */
  e.membran=(id,x0,x1,y,a,b)=>e.fest('mem'+id,x0,y-12,x1-x0,24,g=>{g.fillStyle=b||'#e9a59b';g.fillRect(x0,y-7,x1-x0,14);g.strokeStyle='#8a3f4c';g.lineWidth=1.1;for(let x=x0+3;x<x1;x+=6.4){g.beginPath();g.moveTo(x-1.2,y-7);g.lineTo(x-1.6,y-.8);g.moveTo(x+1.2,y-7);g.lineTo(x+1.4,y-.8);g.moveTo(x-1.2,y+7);g.lineTo(x-1.4,y+.8);g.moveTo(x+1.2,y+7);g.lineTo(x+1.6,y+.8);g.stroke()}for(let x=x0+3;x<x1;x+=6.4)for(const q of[-8,8]){const l=g.createRadialGradient(x-1,y+q-1.2,.2,x,y+q,3.1);l.addColorStop(0,'#fff');l.addColorStop(1,a||'#ffc9b8');g.fillStyle=l;g.beginPath();g.arc(x,y+q,3,0,TAU);g.fill()}});
  /* Röhre mit Lichtkante (Gefäß) */
  e.rohr=(x0,x1,y,h,a,b)=>{const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,b);g.addColorStop(.28,a);g.addColorStop(.62,a);g.addColorStop(1,b);c.fillStyle=g;c.fillRect(x0,y,x1-x0,h);c.fillStyle='#ffffff14';c.fillRect(x0,y+h*.18,x1-x0,h*.1)};
  e.kugel=(x,y,r,a,b)=>{const g=c.createRadialGradient(x-r*.35,y-r*.4,r*.05,x,y,r);g.addColorStop(0,a);g.addColorStop(1,b);e.circ(x,y,r,g)};
  /* Strom von Teilchen: rate = Teilchen je Sekunde */
  e.flow=(id,P,typ,rate,o)=>{o=o||{};const p=e.path(id,P);let f=flows.get(id);if(!f){f={a:Math.random(),L:[]};flows.set(id,f);if(rate>0&&!o.fresh){const sp=o.sp||70;for(let d=Math.random()*sp/rate;d<p.len;d+=sp/Math.max(rate,.05))f.L.push({d,j:(Math.random()-.5)*2,r:Math.random()*6})}}
    const sp=o.sp||70,al=e.on(o.k);if(e.dt===0&&!f.L.length&&rate>0)for(let d=8;d<p.len;d+=sp/Math.max(rate,.05))f.L.push({d,j:(Math.random()-.5)*2,r:Math.random()*6});if(o.line){c.save();c.globalAlpha*=al*(o.la||.35);c.strokeStyle=o.line;c.lineWidth=o.lw||3;c.setLineDash(o.dash||[]);c.stroke(p.p);c.restore()}
    f.a+=Math.min(rate,14)*e.dt;while(f.a>1){f.a--;if(f.L.length<90)f.L.push({d:0,j:(Math.random()-.5)*2,r:Math.random()*6})}
    const w=o.w==null?5:o.w,r=o.r||6.5;for(let i=f.L.length-1;i>=0;i--){const q=f.L[i];q.d+=sp*e.dt;if(q.d>=p.len){f.L.splice(i,1);continue}const a=p.at(q.d),ed=Math.min(1,q.d/14,(p.len-q.d)/14),n=a[2]+Math.PI/2;e.mol(typeof typ==='function'?typ(q,q.d/p.len):typ,a[0]+Math.cos(n)*q.j*w,a[1]+Math.sin(n)*q.j*w,r,typ==='fat'?a[2]:q.r+e.t*.6,al*ed)}};
  /* schwebende Teilchen in einem Rechteck */
  e.float=(id,typ,n,x,y,w,h,o)=>{o=o||{};const al=e.on(o.k);for(let i=0;i<n;i++){const a=((i*.7548777+.11)%1),b=((i*.5698403+.27)%1),v=1+(i%3)*.4;e.mol(typ,x+((a*w+(o.vx||0)*e.t*v)%w+w)%w,y+b*h+Math.sin(e.t*.8*v+i*2)*4,o.r||6.5,i+e.t*.3,al*(o.al||1))}};
  return e}
window.SwZeichnen={Engine,C,smooth};
})();
