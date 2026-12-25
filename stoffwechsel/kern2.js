/* Stoffwechsel · Rechenkern Teil 2: Erholung, Sprung, Sauna, Knochen, Schmerzverarbeitung, Kopfschmerz, Haar.
   Lernmodelle, an Eckwerte aus Studien angepasst (siehe inhalt2.js). Keine Diagnose, keine Vorhersage für einzelne Menschen. */
(function(root){
'use strict';
const K=typeof module!=='undefined'&&module.exports?require('./kern.js'):root.Stoffwechsel,cl=K.cl||((x,a,b)=>Math.max(a,Math.min(b,x)));

/* ---- Erholung: Rückstand d0 direkt danach (0–1) und Stunde, ab der er unter 3 % liegt.
   Thomas 2018: Ermüdung weg nach 48 h (Sprünge) bzw. 72 h (Kraft, Sprints), Ansteuerung 24 h bzw. 48 h (Kraft) gemindert, Muskelfunktion 48 h.
   Stanley 2013: Vagus-Erholung bis 24 h (locker), 24–48 h (Schwelle), mindestens 48 h (hart). Burke 2017: Glykogen in etwa 24 h. */
const E=K.EINHEIT={
 kraft:{n:'Schwere Kraft',nerv:[.12,48],muskel:[.30,66],glyk:[.32,24],herz:[.18,26],sehne:[.24,66]},
 schnell:{n:'Sprünge und Sprints',nerv:[.10,26],muskel:[.24,54],glyk:[.18,18],herz:[.14,22],sehne:[.32,72]},
 locker:{n:'Lockere Ausdauer',nerv:[.03,4],muskel:[.05,12],glyk:[.28,20],herz:[.18,20],sehne:[.08,20]},
 schwelle:{n:'Schwelle',nerv:[.07,20],muskel:[.13,34],glyk:[.55,26],herz:[.30,38],sehne:[.15,36]},
 hart:{n:'Harte Intervalle',nerv:[.11,30],muskel:[.22,50],glyk:[.60,28],herz:[.42,56],sehne:[.22,50]}};
K.SYS=['nerv','muskel','glyk','herz','sehne'];
K.erholung=function(h,art,o){o=o||{};const a=E[art]||E.kraft,r={};for(const s of K.SYS){let[d,t]=a[s];if(o.schlaf&&s!=='sehne'&&s!=='glyk')t*=1.35;if(o.leer&&s==='glyk')t*=2.4;if(o.leer&&s==='muskel')t*=1.15;const tau=t/Math.log(Math.max(1.05,d/.03));r[s]=1-d*Math.exp(-Math.max(0,h)/tau)}return r};
K.bereitAb=(art,sys,o)=>{for(let h=0;h<=168;h++)if(K.erholung(h,art,o)[sys]>=.9699)return h;return 168};
/* Wie gut wird die nächste Einheit? Jede braucht andere Systeme */
const BED={kraft:{nerv:.45,muskel:.45,glyk:.1},schnell:{nerv:.4,muskel:.35,sehne:.25},locker:{glyk:.12,herz:.06,muskel:.06},schwelle:{glyk:.4,herz:.3,muskel:.3},hart:{glyk:.35,herz:.3,muskel:.35}};
K.folge=(a,b,h,o)=>{const r=K.erholung(h,a,o),w=BED[b];let v=0;for(const s in w)v+=w[s]*(1-r[s]);return cl(1-v*1.9,0,1)};

/* ---- Sprung: Feder-Masse-Modell. H Fallhöhe in cm, st Steifigkeit 0–1, kg. Kontaktzeit und Spitzenkraft sind Physik, der Rest schematisch. */
K.sprung=function(H,st,kg){const g=9.81,v=Math.sqrt(2*g*H/100);let k=(7+33*st)*1000*(kg/75);const cap=6.6*kg*g;let w,F;for(let i=0;i<40;i++){w=Math.sqrt(k/kg);F=kg*g+Math.sqrt(Math.pow(kg*g,2)+k*kg*v*v);if(F<=cap||k<6500*(kg/75))break;k*=.94}
  const t=(Math.PI+2*Math.atan(g/(w*v)))/w,x=F/k,nach=k<(7+33*st)*1000*(kg/75)*.97,R=cl(.62-Math.max(0,t-.16)*1.7,.12,.62)*(nach?.8:1),musk=(12+20*cl((t-.13)/.32,0,1))*(nach?.85:1),hj=H*R+musk;
  return{v,k,w,t,F,bw:F/(kg*g),x,nach,elast:H*R/hj,h:hj,rsi:hj/100/t,kurz:t<.25,kg,H}};
/* Zustand zum Zeitpunkt s (Sekunden ab Loslassen): Höhe der Hüfte über dem Stand, Kraft, Phase */
K.sprungT=function(q,s){const g=9.81,tf=q.v/g,ta=Math.sqrt(8*q.h/100/g);s=s%(tf+q.t+ta+.35);if(s<tf)return{p:'fall',y:q.H/100-g*s*s/2,F:0,z:0,s};s-=tf;if(s<q.t){const m=q.kg*g/q.k,A=q.x-m,ph0=-Math.asin(cl(m/A,-1,1)),z=m+A*Math.sin(ph0+(Math.PI-2*ph0)*s/q.t);return{p:s<q.t*.45?'brems':s<q.t*.55?'umkehr':'ab',y:-z,F:Math.max(0,q.k*z),z,s}}s-=q.t;if(s<ta){const u=Math.sqrt(2*g*q.h/100);return{p:'flug',y:u*s-g*s*s/2,F:0,z:0,s}}return{p:'steh',y:0,F:q.kg*g,z:0,s:s-ta}};

/* ---- Sauna: Minutenschritt. s {T Kern, haut, hr, sw Schweiß l, dampf}. Eckwerte: 80 °C, 30 min: +0,9 °C rektal, Haut 40 bis 41 °C, Schweiß 0,6 bis 1 kg/h (Leppäluoto 1988) */
K.saunaNeu=o=>({T:o&&o.sport?37.9:37,haut:o&&o.sport?35:33,hr:o&&o.sport?88:66,sw:0,verl:o&&o.sport?.8:0,dampf:0,m:0,max:o&&o.sport?37.9:37});
K.sauna=function(s,u,dt){const drin=u.drin,Tl=drin?u.temp:u.kalt?12:22;s.dampf=Math.max(0,s.dampf-dt*.55);
  const hz=drin?cl((Tl-37)/43,0,2)*(1+.9*s.dampf):0,zH=drin?37+3.6*Math.min(1.25,hz):u.kalt?25:33.5;s.haut+=(zH-s.haut)*(1-Math.exp(-dt/(drin?3:u.kalt?1.6:5)));
  const sr=cl((s.T-36.9)*.42+(s.haut-34)*.115,0,1.45)*.9;/* l/h */s.sr=sr;s.sw+=sr*dt/60;const netto=Math.max(0,s.verl+s.sw-(u.trink?s.sw*.9:0));s.net=netto;
  const lad=drin?.049*hz*(1-Math.exp(-s.haut/60))/.49*cl((s.haut-34)/5,0,1)*(1+.12*netto):0;s.T+=lad*dt-(drin?0:(s.T-37)*(1-Math.exp(-dt/(u.kalt?16:26))));
  s.T=cl(s.T,36.6,41);const zP=62+cl((s.haut-33)/7.5,0,1.2)*32+(s.T-37)*36+netto*7;s.hr+=((drin?zP:Math.min(zP,60+(s.T-37)*34+netto*6))-s.hr)*(1-Math.exp(-dt/2.2));
  s.durch=cl((s.haut-32)/8.5,0,1);s.m+=dt;s.max=Math.max(s.max,s.T);return s};

/* ---- Knochen am Schienbein: Tagesmodell über 16 Wochen. u Umfang zu Beginn (1 = gewohnt), g Steigerung je Woche in %, o {kad, ent}
   Abbau folgt der Mikroschädigung sofort, Aufbau füllt erst rund 4 Wochen später nach (Remodeling-Lücke). */
K.knochen=function(u,g,o,tage){o=o||{};const L=[],ab=[];let D=0,rho=1,geb=1;for(let d=0;d<=(tage||112);d++){const w=Math.floor(d/7);let um=u*Math.pow(1+g/100,w);if(o.ent&&w%4===3)um*=.6;const lauf=d%7===0||d%7===2||d%7===4||d%7===6,je=um*(o.kad?.8:1);
    geb+=cl((cl(je,0,2.6)-geb)*.03,-.004,.0095);if(lauf)D+=.13*Math.pow(je/geb/Math.max(.6,rho),2.6);D*=Math.exp(-1/5.5);const weg=.0042*Math.min(1.6,Math.max(0,D-.2));ab.push(weg);const auf=d>=26?ab[d-26]:0;rho=cl(rho-weg+auf+(1-rho)*.004,.7,1.12);
    const reiz=cl(Math.max(0,D-.32)*1.1+Math.max(0,1-rho)*3.2,0,2);L.push({d,um,D,rho,reiz,weg,auf,lauf,zone:reiz<.45?0:reiz<.95?1:2})}return L};

/* ---- Schmerz: Gewebe g heilt, Verstärkung v lernt mit. o {schlaf, sorge, schon, training, wissen, reiz} Wochen 0–39 */
K.schmerz=function(o,wo){const L=[];let v=.12;o=o||{};for(let w=0;w<=(wo||39);w+=.25){const g=o.reiz?.35+.65*Math.exp(-w/3):Math.exp(-w/3.2);const druck=(o.schlaf?.30:0)+(o.sorge?.30:0)+(o.schon?.22:0)-(o.training?.26:0)-(o.wissen?.17:0);const ziel=cl(.10+.30*g+druck,.03,1);v+=(ziel-v)*(ziel>v?.055:.038);const br=cl(.75-v*.7-(o.schlaf?.12:0)+(o.training?.12:0),.05,1);const p=cl((g*.75+.09)*(1+1.7*v)*(1.15-br*.55)+Math.max(0,v-.22)*.85,0,1);L.push({w,g,v,br,p})}return L};

/* ---- Kopfschmerz: Verlauf in Stunden, −24 bis 72 ab Schmerzbeginn */
const gl=(x,a,b,c,d)=>x<=a||x>=d?0:x<b?(x-a)/(b-a):x<=c?1:1-(x-c)/(d-c);
K.kopf=function(h,typ){if(typ==='spannung')return{vor:0,aura:0,cgrp:0,mus:gl(h,-3,0,6,14),pain:.42*gl(h,-1,1.5,5,11),zen:.2*gl(h,0,2,6,12),nach:0,phase:h<-1?'ruhe':h<11?'schmerz':'ruhe'};
  const a=typ==='aura',vor=gl(h,-22,-12,-1,3),au=a?gl(h,-1,-.8,-.2,0):0,p=gl(h,-.3,3,20,34),n=gl(h,22,32,44,60);return{vor,aura:au,welle:a?cl((h+1)/.9,0,1):0,cgrp:gl(h,-1,2,18,34),mus:.25*p,pain:.9*p,zen:gl(h,1,6,22,40)*.8,nach:n,phase:h<-20?'ruhe':a&&h>=-1&&h<-.1?'aura':h<0?'vor':h<30?'schmerz':h<58?'nach':'ruhe'}};
K.schwelle=o=>{const s={schlaf:24,mahl:16,abfall:22,alk:18,zyklus:20,licht:12};let sum=14;for(const k in s)if(o&&o[k])sum+=s[k];return{sum,grenze:52+(o&&o.sport?16:0)+(o&&o.rhythmus?10:0)}};

/* ---- Haar. Erblich: j Jahre, vz Veranlagung 0–1, o {fin, mino}. Diffus: m Monate nach dem Auslöser */
K.haar=function(j,vz,o){o=o||{};const dht=o.fin?.32:1,rate=vz*dht;const mini=1-Math.exp(-Math.pow(j/10,1.15)*1.35*rate);const zur=(o.fin?.10*vz*(1-Math.exp(-j/1.1)):0)+(o.mino?.12*(1-Math.exp(-j/.6)):0);const dick=cl(1-.78*mini+zur*Math.min(1,mini*3+.15),.12,1.08),ana=cl(1-.82*mini+(o.mino?.12:0),.08,1.05);
  return{dht:vz*dht,mini,dick,ana,wachs:ana*4.5,ruhe:cl(.12+.3*mini,.1,.45),dichte:cl(1-.72*Math.pow(mini,1.3)+zur*.8*Math.min(1,mini*3),.12,1.05)}};
K.effluvium=function(m){const ausl=m<=0?0:gl(m,0,.3,1.5,3),ruhe=.11+.30*gl(m,.2,2.2,4.2,8),aus=1+2.6*gl(m,1.8,3.2,4.8,8),neu=cl((m-4)/7,0,1),dichte=1-.27*gl(m,2.2,5,6,15);return{ausl,ruhe,aus,neu,dichte,dick:1,ana:1-ruhe}};

/* ---- Hunger über einen Tag. ev: Mahlzeiten {t Min ab 6 Uhr, kcal, p g Eiweiß, bal g Ballaststoffe, verarb}, o {schlaf (kurz), sport (Minute), stress}. Ghrelin verdoppelt sich fast vor der Mahlzeit, Tief binnen 1 h (Cummings 2001) */
K.hunger=function(ev,o){o=o||{};const L=[];let mag=0,gh=.62,darm=0,suess=.0,lep=o.diaet?.55:1,glu=0,en=.55;const E=ev.slice().sort((a,b)=>a.t-b.t),dt=5;for(let t=0;t<=1440;t+=dt){for(const e of E)if(e.t>=t&&e.t<t+dt){const vol=e.kcal/700*(1+(e.bal||0)/14)*(e.verarb?.62:1);mag=Math.min(1.35,mag+vol);en+=e.kcal/2400;darm+=.0;e._s=(e.p||0)/38+(e.bal||0)/16;suess=e._s;glu=Math.min(1,e.kcal/800*(e.verarb?1.35:.85)*(1-(e.bal||0)/34))}
    const leer=mag*(1-Math.exp(-dt/(78*(1+.35*Math.min(1.5,suess)))));mag-=leer;darm+=leer*(.75+.75*Math.min(1.4,suess))-darm*(1-Math.exp(-dt/95));darm=cl(darm,0,1.3);const g0=glu;glu*=Math.exp(-dt/62);const delle=g0>.05&&g0<.42?(.42-g0)*.35*(glu>.02?1:0):0;
    const wach=t<960+(o.schlaf?120:0)?1:0,gew=[60,390,780].reduce((m,x)=>Math.max(m,Math.exp(-Math.pow((t-x)/70,2))),0);const zG=cl(.96-.62*Math.min(1,mag*1.1)-.3*Math.min(1,darm)+.12*gew,.15,1.05);gh+=(zG-gh)*(1-Math.exp(-dt/(zG<gh?28:120)));const spo=o.sport!=null&&t>=o.sport&&t<o.sport+120?(t<o.sport+60?.32:.32*(1-(t-o.sport-60)/60)):0;en-=dt/1440*(1);
    const agrp=cl(gh*.8+(1-lep)*.45+(o.schlaf?.12:0)-.45*Math.min(1,darm)-.4*Math.min(1,mag)-spo+delle+cl(.5-en,0,.5)*.35,0,1),pomc=cl(.55*Math.min(1,darm)+.5*Math.min(1,mag)+.25*lep*.6,0,1);let h=cl(agrp*1.05-.12*pomc+.05*gew,0,1);const lust=cl(.25+(o.schlaf?.22:0)+(o.stress?.18:0)+.35*h,0,1);
    L.push({t,mag,gh,darm,lep,glu,agrp,pomc,h:wach?h:h*.45,lust,wach,spo})}return L};
/* ---- Speichel. o {reiz: 'ruhe'|'duft'|'kauen'|'sauer', stress, durst, nacht, mittel}. Ruhe etwa 0,3 ml/min, Reize bis zum Zehnfachen (Proctor 2007) */
K.speichel=function(o){o=o||{};const b={ruhe:.33,duft:.65,kauen:2.2,sauer:3.6}[o.reiz||'ruhe'];const hem=(o.stress?.6:1)*(o.durst?.55:1)*(o.nacht?.18:1)*(o.mittel?.38:1),f=b*hem;const na=cl(4+26*Math.pow(f/3.6,.8),3,40);return{f,na,hco:cl(4+7*f,3,30),ph:cl(6.35+.42*Math.log(1+f*1.7),5.9,7.7),ach:cl({ruhe:.22,duft:.42,kauen:.8,sauer:1}[o.reiz||'ruhe']*(o.mittel?.3:1)*(o.nacht?.4:1)*(o.stress?.7:1),0,1),nor:o.stress?.9:.2,eiw:cl(.35+(o.stress?.5:0)+(o.durst?.25:0),0,1),osm:Math.round(2*(na+f*3+18)),film:cl(f/.33,.15,1.4),trocken:f<.16}};
/* ---- Darmgas über 12 h. o {men: Menge gärbarer Zucker g, art, gew, enzym, laufen, ruhe, sinn} */
const GAS={bohnen:{n:'Bohnen',g:10,sp:3.2,h2:1},milch:{n:'Milch ohne Laktase',g:12,sp:2.2,h2:1.05},obst:{n:'Birne, Sorbit',g:9,sp:2,h2:.8},zwiebel:{n:'Zwiebel, Weizen',g:7,sp:3,h2:1},reis:{n:'Reis',g:1,sp:3,h2:.7}};K.GAS=GAS;
K.gas=function(o){o=o||{};const a=GAS[o.art||'bohnen'],m=(o.men==null?1:o.men)*a.g*(o.enzym&&a.n!=='Birne, Sorbit'?.38:1)*(o.gew?.72:1),L=[];let kol=0,G=.12,ges=0,raus=0;const dt=.05;for(let h=0;h<=12.001;h+=dt){const an=Math.exp(-Math.pow((h-a.sp)/1.0,2))/1.772*m*dt;kol+=an;const v=kol*(1-Math.exp(-dt/1.5));kol-=v;const bild=v*.075*a.h2+.0085*dt/.05*.06;ges+=bild;G+=bild;const ab=G*(1-Math.exp(-dt/((o.laufen?.62:1.25)*(o.verst?1.8:1))));G-=ab;raus+=ab;const dehn=cl((G-.1)/.4,0,1.3),pain=cl(Math.pow(dehn,1.2)*(o.sinn?1.75:.8),0,1),zwerch=o.zwerch?cl(dehn*1.6,0,1):0;if(Math.round(h/dt)%4===0)L.push({h,an:an/dt,kol,G,ges,raus,dehn,pain,zwerch,bauch:cl(dehn*.45+zwerch*.75,0,1.2),h2:cl(v/dt*3.2,0,60)})}return L};
/* ---- Laktose. g Menge, e Restaktivität der Laktase 0–1, o {mahl, tab} → Anteil, der im Dickdarm landet */
K.laktose=function(g,e,o){o=o||{};const zeit=o.mahl?1.75:1,cap=(1.6+46*Math.pow(e,1.25))*zeit+(o.tab?13*zeit:0),sp=g*(1-Math.exp(-cap/Math.max(g,.5)*1.55)),rest=Math.max(0,g-sp);return{sp,rest,anteil:g?sp/g:1,wasser:rest*18/1000*10,h2:cl(rest*3.4,0,120),besch:cl((rest-3.2)/13,0,1)}};
/* ---- Histamin. m Menge im Essen (mg), o {dao: 0–1, alk, mast, h1, placebo}. Modell der Hypothese, nicht des Beweises */
K.histamin=function(m,o){o=o||{};const d=(o.dao==null?1:o.dao)*(o.alk?.55:1),durch=m*Math.pow(1-.985*Math.min(1,d),1.0)*.55,bl=cl(durch/26+(o.mast?.55:0),0,1.2),wirk=bl*(o.h1?.3:1);return{abb:m-durch,durch,bl,wirk,gef:wirk,no:wirk*.9,kopf:cl((wirk-.18)*1.15,0,1),puls:wirk*.7,haut:cl(wirk*1.1,0,1),nase:cl(wirk*.9,0,1)}};
if(typeof module!=='undefined'&&module.exports)module.exports=K;
})(typeof window!=='undefined'?window:globalThis);
