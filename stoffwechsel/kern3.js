/* Stoffwechsel · Rechenkern Teil 3: Lernen, Bewegungslernen, Entspannung, Armzug. Ohne DOM, erweitert Stoffwechsel. Lernmodelle, keine Messung */
(function(g){'use strict';
const K=typeof module!=='undefined'&&module.exports?require('./kern2.js'):g.Stoffwechsel,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),ex=Math.exp;
/* ---- Gedächtnis. o {plan:'einmal'|'verteilt', abruf, schlaf (zu wenig)}. S = Tage, bis die Erinnerung auf 90 % fällt; Potenzkurve des Vergessens.
   Wiederholen bringt umso mehr, je mehr schon verblasst ist (Abstandseffekt, Cepeda 2006), Abrufen mehr als Wiederlesen (Rowland 2014) */
K.PLAN={einmal:[0,.02,.04,.06],verteilt:[0,1,4,11]};
K.lernen=function(o){o=o||{};const P=K.PLAN[o.plan||'einmal'],L=[],k=(o.abruf?6.2:3)*(o.schlaf?.55:1);let S=0,last=0,ctx=0,j=0;const R=(d,s)=>s>0?Math.pow(1+19/81*d/s,-.5):0;
  for(let i=0;i<=600;i++){const t=i*.05;let neu=0;while(j<P.length&&P[j]<=t+1e-9){const r=R(P[j]-last,S);S=S?S*(1+k*(ex(2*(1-r))-1)+.12):.35*(o.schlaf?.75:1);last=P[j];j++;neu=1}
    const std=t%1,nacht=std>.62&&std<.95;if(nacht)ctx+=(cl(Math.log(1+S/.35)/Math.log(50),0,1)-ctx)*(o.schlaf?.02:.045);const r=R(t-last,S);
    L.push({t,R:r,S,sp:cl(Math.log(1+S/.35)/Math.log(50),.08,1)*(.55+.45*r),ctx,nacht,akt:cl(1-(t-last)/.4,0,1),neu,n:j})}return L};
/* ---- Bewegung lernen. 8 Einheiten zu 20 Versuchen, danach 2 Wochen Pause. o {misch, aussen, schlaf (zu wenig), rueck} → Fehler 0–1 je Versuch */
K.motorik=function(o){o=o||{};let k=.06,L=[];for(let s=0;s<8;s++){const G=.175*(1-k)*(o.misch?1.22:1)*(o.aussen?1.28:1)*(o.rueck?1.12:1)*(o.schlaf?.62:1),ein=o.misch?.72:1.45;for(let i=0;i<20;i++){const f=1-ex(-(i+1)/8),kk=cl(k+G*ein*f-(o.misch?.05:0),0,.98);L.push({n:s*20+i,s,i,k:kk,err:1-kk,ko:cl(.92-.8*(k+G*.5*f),.08,1),mye:k,bew:cl(1-1.1*k,.05,1)})}k=cl(k+G*(o.misch?.84:.62),0,.95)}
  const beh=cl(1-k*.96,0,1);return{L,beh,k}};
/* ---- Entspannung. t in ms nach dem letzten Nervensignal, o {muede 0–1, temp:'kalt'|'normal'|'warm', faser:'schnell'|'misch'|'langsam', rest 0–1}.
   Entspannungsrate frisch 10,3/s, erschöpft 2,6/s (Jones 2006, Daumenmuskel), Kälte bremst (de Ruiter 1999) */
K.tauRel=function(o){o=o||{};return 97*(1+3*cl(o.muede||0,0,1))*({kalt:1.8,normal:1,warm:.85}[o.temp||'normal'])*({schnell:.75,misch:1,langsam:1.45}[o.faser||'misch'])};
K.entspannung=function(t,o){o=o||{};const tau=K.tauRel(o),tc=tau*.36,r=o.rest||0;if(t<0){const a=cl((t+260)/70,0,1),f=cl((t+235)/110,0,1);return{t,nerv:t>-260?1:r,ca:Math.max(r,a),f:Math.max(r,f*(2-f)),pump:Math.max(r*.6,a*.9),tau}}
  const ca=Math.max(r,ex(-Math.max(0,t-6)/tc)),f=Math.max(r,ex(-Math.max(0,t-22)/tau));return{t,nerv:r,ca,f,pump:cl(ca*1.15,0,1)*(1-.45*(o.muede||0)),tau}};
K.halb=o=>22+K.tauRel(o)*Math.log(2);
/* ---- Armzug beim Kraulen. p Anteil am Zyklus: Eintauchen/Gleiten, Ziehen, Drücken, Rückholen */
K.ARM=function(rate){const v=cl(.41+(rate-20)*.0025,.41,.51);return{T:60/rate,z0:.72-v,z1:.72}};
/* Spannung des großen Rückenmuskels an Stelle p: Zug + Nachlauf der Entspannung + unnötige Restspannung */
K.armF=function(p,o,m){const A=K.ARM(o.rate),tau=K.tauRel({muede:m,temp:o.temp})/1000,q=cl(o.kraft,.1,1),r=(1-o.locker)*.42*q+.02;let d=p-A.z1;if(d<0&&p<A.z0)d+=1;let f;if(p>=A.z0&&p<A.z1){const u=(p-A.z0)/(A.z1-A.z0),h=ex(-(A.z0+1-A.z1)*A.T/tau);f=Math.max(h,Math.sin(Math.min(1,u*2.6)*Math.PI/2)*(1-.25*Math.max(0,u-.75)))}else f=ex(-Math.max(0,d*A.T-.03)/tau);return Math.max(r,f*q)};
K.fluss=f=>1-cl((f-.12)/.38,0,1);
K.armzug=function(o,sek){const L=[];let m=0;const N=40;for(let t=0;t<=(sek||300);t+=5){let w=0,a=0,rf=0,n=0;const A=K.ARM(o.rate);for(let i=0;i<N;i++){const p=(i+.5)/N,f=K.armF(p,o,m);w+=K.fluss(f)/N;a+=Math.pow(f,1.35)/N;if(p>A.z1){rf+=f;n++}}L.push({t,m,win:w,last:a,rest:rf/n});
    const bed=a*1.04*(.62+.38*o.rate/35),ver=.36*w+.02;m=cl(m+5*(.028*Math.max(0,bed-ver)-.012*Math.max(0,ver-bed)*m*3),0,1)}return L};
if(typeof module!=='undefined'&&module.exports)module.exports=K;
})(typeof window!=='undefined'?window:globalThis);
