/* Stoffwechsel · Rechenkern (Dez 2026), ohne DOM. Test: node test.js
   Lernmodell eines gesunden Erwachsenen: Massenbilanz für Kohlenhydrate, Fett und Eiweiß plus einfache Regelkreise
   (Insulin, Laktat, Puls, Temperatur). Es zeigt Richtung und Größenordnung, es ist kein Messgerät und kein Diabetesrechner.

   K.profile({kg,vo2,alter})            → abgeleitete Grunddaten P
   K.run(P, events, {min,dt,start})     → Array mit einem Zustand je Minute
   K.vo2At(kmh), K.fat(x,f), K.shares(sek), K.adapt(wochen,art,P), K.refill(...)
   Ereignisse: {t (min), k:'essen', c,p,f,b, fl:0|1, fr (Anteil Fruktose)}   {t, k:'lauf', v (km/h), d (min), gel (g KH/h), ml (ml/h)}   {t, k:'kraft', d}
   Anker aus Studien: Fettverbrennung Achten & Jeukendrup 2003, van Loon 2001; Speichergröße Acheson 1988; Auffüllen Burke 2017;
   Aufnahme im Darm Jeukendrup 2010/2013; Energiesysteme Gastin 2001; Herz Arbab-Zadeh 2014; Mitochondrien/Kapillaren Mølmen 2025.
   Enthält keine persönlichen Daten. */
(function(root){
'use strict';
const K={v:1};
const cl=(x,a,b)=>Math.max(a,Math.min(b,x));
const ip=(T,x)=>{if(x<=T[0][0])return T[0][1];for(let i=1;i<T.length;i++)if(x<=T[i][0]){const a=T[i-1],b=T[i];return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}return T[T.length-1][1]};
K.cl=cl;K.ip=ip;

/* ---------------------------------------------------------------- Person */
K.profile=function(o){o=o||{};const kg=cl(+o.kg||75,40,150),vo2=cl(+o.vo2||48,25,80),alter=cl(+o.alter||35,14,90);
  const f=cl((vo2-32)/(65-32),0,1);                        // Trainingszustand 0–1
  const mus=kg*.4;                                          // Skelettmuskel, kg
  return{kg,vo2,alter,f,mus,hrMax:Math.round(208-.7*alter),hr0:Math.round(72-22*f),
    mgMax:mus*(13+7*f),                                     // Muskelglykogen „voll“, g (13–20 g je kg Muskel)
    lgMax:100*kg/75,                                        // Leberglykogen, g
    lt1:.50+.15*f,lt2:.76+.13*f,                            // Laktatschwellen als Anteil der VO2max
    bmr:kg*22*1.2/1440}};                                   // Ruheumsatz im Sitzen/Liegen, kcal/min

/* Sauerstoffbedarf in der Ebene, ml/kg/min: Gehen nach ACSM, Laufen etwa 200 ml/kg je km (Freizeitläufer), Übergang geglättet */
K.vo2At=v=>{if(v<=0)return 3.5;const m=v*1000/60,w=3.5+.1*m,r=2+.19*m;return v<=6?w:v>=8?r:w+(r-w)*(v-6)/2};
K.xAt=(P,v)=>K.vo2At(v)/P.vo2;
/* Tempo, das genau den Anteil x der VO2max kostet */
K.vAt=(P,x)=>{let a=0,b=30;for(let i=0;i<40;i++){const m=(a+b)/2;K.xAt(P,m)<x?a=m:b=m}return a};

/* Fettanteil an der Energie bei Belastung x (Anteil VO2max), nüchtern bis gemischt ernährt */
const FAT=[[0,.55],[.1,.6],[.25,.76],[.45,.6],[.63,.42],[.75,.25],[.86,.06],[.93,0],[2,0]];
K.fat=(x,f)=>ip(FAT,x*(1.14-.14*f));

/* Energiesysteme bei Vollgas über T Sekunden: Anteile {pcr, gly, aer} */
const AER=[[0,.02],[10,.06],[15,.12],[20,.18],[30,.27],[45,.37],[60,.45],[75,.51],[90,.56],[120,.63],[180,.73],[240,.79],[600,.92],[1800,.97],[7200,.99]];
const PC=[[0,.9],[3,.75],[6,.6],[10,.49],[20,.32],[30,.23],[60,.1],[120,.05],[240,.025],[600,.008],[7200,.001]];
K.shares=T=>{const aer=ip(AER,T);const pcr=Math.min(ip(PC,T),1-aer);return{pcr,aer,gly:Math.max(0,1-aer-pcr)}};

/* ---------------------------------------------------------------- Tageslauf */
K.fresh=(P,o)=>{o=o||{};return{t:0,
  sC:0,sFr:0,sP:0,sF:0,sB:0,sL:0,                           // Magen: KH, davon Fruktose, Eiweiß, Fett, Ballaststoffe, Anteil flüssig
  gC:0,gFr:0,gP:0,gF:0,                                     // Dünndarm
  colon:0,G:90,I:6,mg:P.mgMax*(o.mg==null?.75:o.mg),lg:P.lgMax*(o.lg==null?.6:o.lg),
  aa:1,mpb:0,prot:0,fatS:0,fatOx:0,choOx:0,aaOx:0,dnl:0,kcal:0,eaten:0,
  la:1,w:1,vo2:3.5,x:.07,hr:P.hr0,ve:8,T:36.8,X:6,lock:0,h2o:0,na:0,urea:0,co2:0,o2:0,heat:0,stim:0,km:0,fl:{}}};
K.step=function(P,s,u,dt){                                  // u: {v, x, kraft, gelMin, mlMin}
  const kg=P.kg,fl={};
  /* ---- Belastung ---- */
  let x=u.kraft?.38:u.x!=null?u.x:u.v?K.xAt(P,u.v):3.5/P.vo2;let v=u.v||0;let limit='';
  const act=x>3.5/P.vo2*1.4;
  if(!act||x<=P.lt2)s.lock=0;else if(s.w<=.01)s.lock=1;
  if(s.lock){x=P.lt2*.9;limit='sauer'}
  const empty=s.mg<P.mgMax*.13||s.G<58;
  if(act&&empty&&x>.52){x=.52;limit='leer'}
  if(limit&&v)v=K.vAt(P,x);
  const dem=x*P.vo2;                                        // ml/kg/min
  s.vo2+=(Math.min(dem,P.vo2)-s.vo2)*(1-Math.exp(-dt/(.75-.3*P.f)));
  const xo=s.vo2/P.vo2;s.x=x;s.v=v;s.limit=limit;
  const L=s.vo2*kg/1000;                                    // Liter O2 je Minute
  /* ---- Verdauung ---- */
  const slow=cl(1-(x-.6)*1.6,.25,1);                        // über ~60 % VO2max leert sich der Magen langsamer
  const gelC=(u.gel||0)/60*dt;if(gelC){s.sC+=gelC;s.sFr+=gelC*.35;s.sL=1;s.eaten+=gelC*4}
  const kc=s.sC*4+s.sP*4+s.sF*9;
  if(kc>.01){const rate=(s.sL>.5?(xo>.4?9:3.4):2.2+kc*.0065)*slow/(1+s.sB/40+s.sF/90);const q=Math.min(1,rate*dt/kc);
    const mC=s.sC*q,mFr=s.sFr*q,mP=s.sP*q,mF=s.sF*q,mB=s.sB*q;s.sC-=mC;s.sFr-=mFr;s.sP-=mP;s.sF-=mF;s.sB-=mB;s.gC+=mC;s.gFr+=mFr;s.gP+=mP;s.gF+=mF;s.colon+=mB;fl.empt=(mC+mP+mF)/dt}
  const glu=Math.max(0,s.gC-s.gFr);                         // Transportergrenze: Glukose ~1,1 g/min (SGLT1), Fruktose ~0,6 g/min (GLUT5)
  const aG=Math.min(glu*.09,1.1)*dt,aFr=Math.min(s.gFr*.08,.6)*dt,aP=Math.min(s.gP*.03,.17)*dt,aF=Math.min(s.gF*.02,.25)*dt;
  s.gC=Math.max(0,s.gC-aG-aFr);s.gFr=Math.max(0,s.gFr-aFr);s.gP=Math.max(0,s.gP-aP);s.gF=Math.max(0,s.gF-aF);
  fl.absC=(aG+aFr)/dt;fl.absP=aP/dt;fl.absF=aF/dt;
  /* ---- Energie ---- */
  const over=Math.max(0,x-P.lt2);
  const kcal=Math.max(P.bmr,L*4.9);                         // aerob gedeckte Energie, kcal/min
  let fatS=K.fat(xo,P.f);
  s.X+=(s.I-s.X)*(1-Math.exp(-dt/28));const ins=cl((s.X-6)/50,0,1);  // X = verzögert wirksames Insulin
  fatS*=1-.75*ins*(act?.45:1);  // Insulin bremst den Fettabbau
  const mf=s.mg/P.mgMax;if(act)fatS=cl(fatS+(.35-Math.min(.35,mf))*.7*(xo<.8?1:.3),0,.9);
  if(!act){const res=(s.lg/P.lgMax);fatS=cl(fatS+(.4-Math.min(.4,res))*.5,0,.85)}
  const pS=act?.03:.13;                                     // Eiweiß als Brennstoff
  let choD=kcal*(1-fatS)*(1-pS)/4*dt;const anC=over*P.vo2*kg/1000*5/4*3.5*dt;// anaerobe Glykolyse braucht ein Vielfaches an Glukose
  /* ---- Blutzucker, Insulin, Leber ---- */
  const gVor=s.G;const Vg=1.6*kg/1000;                                     // g je mg/dl
  const live=.28*(1-s.lg/P.lgMax*.55);                      // Anteil, den die Leber direkt behält
  let ra=aG*(1-live)+aFr*.35,toL=aG*live+aFr*.65;
  const uB=.075*dt*(s.G<60?s.G/60:1);                       // Gehirn, unabhängig von Insulin
  const uR=.045*dt*kg/75*Math.pow(s.G/90,2.2);
  const uI=.0088*(kg/75)*Math.max(0,s.X-5)*(s.G/90)*dt*(1+.8*Math.min(1,s.stim)+.35*P.f);
  const uE=act?cl(ip([[.1,.03],[.25,.3],[.65,.52],[.85,.85],[1,1]],xo)*(kg/75)*cl((s.G-45)/45,0,3)*(1+(.6-Math.min(.6,mf))*.8),0,2.2)*dt:0;
  const cr=Math.max(0,86-s.G)*.022;                         // Glukagon/Adrenalin bei sinkendem Zucker
  let egp=(.125*(kg/75)*cl(1-(s.X-6)/35,0,1)*cl(1-(s.G-95)/70,.1,1)+cr+uE/dt*.72)*dt;
  const gng=Math.min(egp,(.055+.05*Math.min(1,(s.la-1)/4)+(act?.03:0)+(.3-Math.min(.3,s.lg/P.lgMax))*.18)*dt);
  let gl=egp-gng;const lim=s.lg*.012*dt;if(gl>lim)gl=lim;egp=gl+gng;
  const roomL=Math.max(0,P.lgMax-s.lg);const inL=Math.min(toL,roomL*.05+toL*.9*(roomL/P.lgMax>.02?1:0));const spillL=toL-inL;
  s.lg=cl(s.lg-gl+inL,0,P.lgMax);
  s.G+=(ra+egp-uB-uR-uI-uE)/Vg;s.G=cl(s.G,35,320);s.Gp=gVor;
  const tI=(5+Math.max(0,s.G-88)*.85+(aG/dt)*14+(aP/dt)*45+Math.max(0,s.G-(s.Gp||s.G))/dt*7)*(act?cl(1-xo*.95,.12,1):1);s.I+=(Math.max(2,tI)-s.I)*(1-Math.exp(-dt/11));
  /* ---- Wohin mit der Glukose? ---- */
  const upt=uB+uR+uI+uE+spillL;let glyU=0,store=0,dnl=0;
  if(act){const need=Math.max(0,choD-uB-uR-uI-uE);glyU=Math.min(need+anC*(u.kraft?1:.9),s.mg);if(u.kraft)glyU=Math.min(s.mg,glyU+.55*(P.mus/30)*dt);s.mg-=glyU;choD=Math.min(choD,upt+glyU)}
  else{let sur=upt-choD;if(sur>0){const cap=(.55+.55*Math.min(1,s.stim)+.5*(1-mf))*P.mus/30*Math.sqrt(Math.max(0,1-mf))*(.35+.65*ins)*dt;store=mf<.985?Math.min(sur,Math.max(cap,.7*dt)):Math.min(sur,cap);s.mg=Math.min(P.mgMax,s.mg+store);sur-=store;const ox=Math.min(sur,Math.max(0,kcal*(1-pS)*.93/4*dt-choD));choD+=Math.max(0,ox);sur-=Math.max(0,ox);dnl=mf>=.985?Math.max(0,sur):0;s.G+=(Math.max(0,sur)-dnl)/Vg}else choD=upt}
  s.dnl+=dnl;s.choOx+=choD;
  const fatK=Math.max(0,kcal*(1-pS)*dt-choD*4);const fo=fatK/9;s.fatOx+=fo;s.fatS+=aF-fo+dnl*.35;
  /* ---- Eiweiß ---- */
  s.aa+=(1+(aP/dt)*11-s.aa)*(1-Math.exp(-dt/25));
  if(u.kraft)s.stim=Math.min(1.4,s.stim+dt/50);else if(act)s.stim=Math.min(1,s.stim+dt/160);s.stim*=Math.exp(-dt/(60*30));
  const m=P.mus/30,mps=3*m*(1+.45*cl((s.aa-1)/1.2,0,1))*(1+.32*Math.min(1,s.stim))*(act?.7:1),mpb=(4.05*m)*(1-.1*ins-.06*cl((s.aa-1)/1.2,0,1))*(1+.14*Math.min(1,s.stim))*(act?1.12:1);
  s.mps=mps;s.mpb=mpb;s.prot+=(mps-mpb)*dt/60;const po=kcal*pS/4*dt;s.aaOx+=po;s.urea+=po*.34;
  /* ---- Abfall und Wärme ---- */
  const Vm=.45+1.75*Math.min(xo,.65)/.65*(.7+.5*P.f);const pl=x<P.lt1?.4+.171*Math.pow(cl((x-.3)/(P.lt1-.3),0,1),2):x<P.lt2?.571+.156*(x-P.lt1)/(P.lt2-P.lt1):.727+6.5*(x-P.lt2);
  const prodL=Vm*pl*(u.kraft?1.55:1),clrL=Vm*s.la/(1.5+s.la);s.la=cl(s.la+(prodL-clrL)*dt,.6,24);fl.laP=prodL;fl.laC=clrL;
  if(over>0&&!limit)s.w=Math.max(0,s.w-over/.85*dt);else s.w=Math.min(1,s.w+(1-s.w)*(1-Math.exp(-dt/(x<.4?5:9)))*(x>P.lt2*.97?0:1));
  s.pcr=cl(100*(.3+.7*s.w)-26*Math.min(1,xo)*(act?1:0),8,100);s.ph=cl(7.05-.42*(1-s.w)-.012*(s.la-1),6.45,7.08);
  const rq=cl((choD*4+fatK)>0?.7+.3*choD*4/(choD*4+fatK):.8,.7,1);const vco2=L*rq+Math.max(0,prodL-clrL)*.09*kg*.45*.0224*10;s.rq=rq;
  s.co2+=vco2*dt;s.o2+=L*dt;fl.co2=vco2;fl.o2=L;
  s.ve=6+Math.max(0,L-.25)*24+Math.max(0,s.la-2.2)*3.2+over*60;
  const H=kcal*(act?.78:1)*4.19;s.heat+=H*dt;               // kJ/min
  const tS=36.8+(act?1.95*xo:0)+Math.max(0,s.h2o-.02*kg)*.2;s.T+=(tS-s.T)*(1-Math.exp(-dt/(act?13:22)));
  const sw=act?Math.max(0,(H-10)*.85/2426)*cl((s.T-36.7)/.9,.08,1.25)*1000:.35;s.h2o=Math.max(-.3,s.h2o+(sw-(u.ml||0)/60)*dt/1000);s.sweat=(s.sweat||0)+sw*dt/1000;s.na+=(act?sw*1.0/1000:0)*dt;fl.sw=sw;fl.H=H/60*1000; // Watt
  if(!act&&s.h2o>0)s.h2o=Math.max(0,s.h2o-.0045*dt);
  const hrT=P.hr0+(P.hrMax-P.hr0)*cl(xo*1.03-.05,0,1)+(act?Math.max(0,s.T-37.6)*5+Math.max(0,s.h2o)*3:0)+(u.kraft?22:0);s.hr+=(Math.min(P.hrMax,hrT)-s.hr)*(1-Math.exp(-dt/(act?.7:1.6)));
  s.kcal+=kcal*dt;s.kpm=kcal;s.km+=v/60*dt;
  fl.gly=glyU/dt;fl.store=store/dt;fl.livOut=gl/dt;fl.livIn=inL/dt;fl.gng=gng/dt;fl.uE=uE/dt;fl.uI=uI/dt;fl.brain=uB/dt;fl.fat=fo/dt;fl.cho=choD/dt;fl.dnl=dnl/dt;fl.aaM=mps/60;fl.fatS=kcal*(1-pS)>0?fatK/dt/kcal/(1-pS):0;
  s.fl=fl;s.act=act;s.kraft=!!u.kraft;s.t+=dt;return s};
const snap=s=>{const o=Object.assign({},s);o.fl=Object.assign({},s.fl);return o};
K.run=function(P,ev,o){o=o||{};const n=o.min||1440,dt=o.dt||.25,s=K.fresh(P,o.start||{});const E=(ev||[]).slice().sort((a,b)=>a.t-b.t);const out=[];const done=new Set();
  for(let m=0;m<=n;m++){
    E.forEach((e,i)=>{if(e.k==='essen'&&e.t<=m&&!done.has(i)){done.add(i);const a=s.sC*4+s.sP*4+s.sF*9,b=(e.c||0)*4+(e.p||0)*4+(e.f||0)*9;s.sL=b+a?((s.sL*a)+(e.fl?1:0)*b)/(a+b):0;s.sC+=e.c||0;s.sFr+=(e.c||0)*(e.fr==null?.15:e.fr);s.sP+=e.p||0;s.sF+=e.f||0;s.sB+=e.b||0;s.eaten+=b}});
    const a=E.find(e=>(e.k==='lauf'||e.k==='kraft')&&m>=e.t&&m<e.t+e.d);const u=a?a.k==='kraft'?{kraft:1,ml:a.ml||0}:{v:a.v,x:a.x,gel:a.gel||0,ml:a.ml||0}:{};
    if(m===0){K.step(P,s,u,1e-6)}out.push(snap(s));for(let j=0;j<Math.round(1/dt);j++)K.step(P,s,u,dt)}
  return out};

/* Glykogen über Stunden auffüllen: Tagesmenge g/kg, Startfüllung 0–1 */
K.refill=function(P,start,gkg,h){const out=[];let m=P.mgMax*start,l=P.lgMax*Math.min(1,start+.1),d=0,ox=0;const dt=.25;for(let t=0;t<=h+1e-9;t+=dt){out.push({t,m,l,d,ox,f:m/P.mgMax});
  const hr=t%24;const inn=hr<16?gkg*P.kg/16*dt:0;const base=P.kg*.155*dt*(hr<16?1.05:.8);// was laufend verbrannt wird (inkl. Gehirn)
  let sur=inn-base;if(sur<0){const a=Math.min(l,-sur*.75);l-=a;continue}
  const inL=Math.min(sur*.3,P.lgMax-l);l+=inL;sur-=inL;const boost=1+(t<4?.45:0);const cap=P.mus*1.15*boost*Math.pow(Math.max(0,1.12-m/P.mgMax),.6)*dt;const g=Math.max(0,Math.min(sur,cap));m=Math.min(P.mgMax*1.12,m+g);sur-=g;const o=Math.min(sur,P.kg*.24*dt);ox+=o;d+=sur-o}
  return out};

/* Anpassung: w Wochen, Art 'aus' | 'int' | 'kraft'. Werte relativ zum Start (1 = unverändert) */
const sat=(w,tau,W)=>Math.min(1,(1-Math.exp(-w/tau))/(1-Math.exp(-(W||52)/tau)));
K.adapt=function(w,art){const e=art==='kraft'?0:1,i=art==='int';
  const A={vo2:1+(e?.21*sat(w,i?14:18):.03*sat(w,20)),                         // +21 % nach einem Jahr (Arbab-Zadeh 2014)
    plasma:1+(e?.10*sat(w,1.4):.02*sat(w,3)),hb:1+(e?.07*sat(w,10):0),
    lvm:1+(e?.24*sat(w,24):.08*sat(w,20)),lvv:1+(e?.12*cl((w-20)/32,0,1)+.03*sat(w,3):.01*sat(w,20)),
    mito:1+(e?(i?.27:.23)*sat(w,3.2,10):.05*sat(w,8)),cap:1+(e?(i?.13:.15)*sat(w,5,12):.05*sat(w,12)),
    csa:1+(e?.03*sat(w,12):.2*sat(w,16)),neuro:1+(e?.03:.22)*sat(w,3),resp:1+(e?.12:.04)*sat(w,6),lung:1};
  A.kraft=A.neuro*A.csa;A.sv=1+(A.vo2-1)*.85;A.hr0=1-(A.sv-1)*.75;return A};
/* ---------------------------------------------------------------- Beschwerden (schematisch, Verlauf aus Übersichten; keine Diagnose)
   Muskelkater: h Stunden nach ungewohnter bremsender Belastung, n = 12 | 24 | 60 maximale Bremsbewegungen, oft = schon gewöhnt.
   Nosaka 2002: mehr Wiederholungen → mehr Kraftverlust und CK, Druckschmerz aber fast gleich. Mizumura 2024: NGF/GDNF sensibilisieren Nervenenden. */
const bump=(h,on,pk,off)=>h<=0?0:h<pk?Math.pow(Math.sin(Math.PI/2*cl((h-on)/(pk-on),0,1)),1.6):Math.exp(-Math.pow((h-pk)/off,1.5));
K.doms=function(h,n,oft){const g={12:.42,24:.72,60:1}[n]||1,p={12:.9,24:.96,60:1}[n]||1,r=oft?.42:1;
  return{pain:p*r*bump(h,6,44,42),ngf:p*r*bump(h,2,26,34),force:1-g*(oft?.5:1)*(h<=0?0:.5*Math.exp(-h/(30+70*g))+.0),fib:g*(oft?.45:1)*(h<=0?0:cl(h/18,.25,1)*Math.exp(-Math.max(0,h-30)/70)),imm:g*(oft?.5:1)*bump(h,2,40,55),ecm:p*(oft?.5:1)*bump(h,4,50,70),fix:cl((h-36)/130,0,1)}};
/* Sehne: Tagesmodell über 12 Wochen. L Belastung je Einheit (1 = heutige Belastbarkeit), I Tage zwischen Einheiten, g Steigerung je Woche in % */
K.sehne=function(L,I,g,tage){const o=[];let C=1,irr=0,stim=0,last=-9,wild=0;for(let d=0;d<=(tage||84);d++){const ses=d%I===0,l=L*Math.pow(1+g/100,d/7);if(ses){const q=l/C,kurz=cl((3-(d-last))/2,0,1);irr+=.62*Math.max(0,q-.88)+.2*q*q*kurz;stim+=q<.5?q*.25:Math.min(1.15,.35+(q-.5)*1.7);last=d}
    irr*=Math.exp(-1/6);stim*=Math.exp(-1/3);wild=cl(wild+(irr>.9?.022:-.006),0,1);C+=.0021*stim*(irr<.55?1:irr<.9?.2:-1.2)-.00055;C=cl(C,.6,1.6);o.push({d,C,irr,l,ses,wild,zone:irr<.45?0:irr<.9?1:2})}return o};
/* Kollagen nach einer Einheit: Aufbau und Abbau über 96 h (nach Magnusson 2010, schematisch): erst überwiegt der Abbau, ab etwa 36 h der Aufbau */
K.kollagen=h=>({auf:1+(h<=0?0:1.15*bump(h,0,30,46)),ab:1+(h<=0?0:1.35*bump(h,0,12,20))});
/* Gelenkknorpel: Nutzen der Belastung (umgekehrtes U, schematisch) */
K.knorpel=l=>Math.exp(-Math.pow((l-.9)/.62,2));
/* Entzündung: h Stunden, o {nsar, dauer}. Anteile 0–1 */
K.entz=function(h,o){o=o||{};const d=o.dauer?1:0,n=o.nsar?1:0,sl=d?.85:1;const neu=cl(bump(h,1,22,26)+d*.45*cl(h/60,0,1),0,1),m1=cl(bump(h,8,46,38)+d*.7*cl(h/90,0,1),0,1),m2=(d?.35:1)*(1-.18*n)*cl((h-40)/70,0,1)*Math.exp(-Math.max(0,h-190)/160),pge=cl((bump(h,0,14,34)+d*.55*cl(h/50,0,1))*(1-.65*n),0,1),res=(d?.3:1)*(1-.3*n)*bump(h,16,64,70),neuG=(d?.35:1)*(1-.12*n)*cl((h-60)/280,0,1);
  return{neu,m1,m2,pge,res,neuG,schw:cl(.55*neu+.55*pge+.25*m1,0,1)*sl,pain:cl(pge*.8+m1*.25,0,1)}};
if(typeof module!=='undefined'&&module.exports)module.exports=K;else root.Stoffwechsel=K;
})(typeof window!=='undefined'?window:globalThis);
