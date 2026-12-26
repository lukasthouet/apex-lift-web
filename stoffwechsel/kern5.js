/* Stoffwechsel · Rechenkern Teil 5: isometrische Halteübungen und Schlafmangel.
   Haltezeit: ET = a · Last^b (Frey Law, Avin 2010; Knie gegen das Drei-Kammer-Modell von 2012 geprüft: 50 % → 71 s gegen 70 s).
   Sehnenreiz, Wochenmodell und die Zwischenwerte beim Schlaf sind Lernmodelle: Studienwerte an den Enden, dazwischen geradlinig. */
(function(g){'use strict';
const K=typeof module!=='undefined'&&module.exports?require('./kern4.js'):g.Stoffwechsel,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),ex=Math.exp;
/* ---------------------------------------------------------------- Halten */
K.HALT={knie:{n:'Knie',a:19.38,b:-1.88},sprung:{n:'Sprunggelenk',a:34.71,b:-2.06},schulter:{n:'Schulter',a:14.86,b:-1.83}};
/* längste Haltezeit in Sekunden bei last = Anteil der Höchstkraft */
K.haltMax=(gel,last)=>{const p=K.HALT[gel]||K.HALT.knie;return Math.min(900,p.a*Math.pow(cl(last,.1,1),p.b))};
/* Dehnung der Sehne wirkt erst bei hoher Last: Schwelle um 65–70 % (Oranchuk 2019) */
K.sehnenLast=last=>1/(1+ex(-(last-.62)/.055));
/* Durchblutung des haltenden Muskels, 1 = Ruhe. Schon mittlere Last drückt die feinen Gefäße zu */
K.haltBlut=last=>cl(1.08-1.75*last,.04,1);
/* Eine Einheit: Sätze, Pause 2,5-mal so lang wie der Satz (10–120 s). Rückgabe je Satz gehaltene Zeit, Summe, Sehnenreiz 0–1, Ermüdung 0–1 */
K.halten=function(o){const L=cl(+o.last||.7,.1,1),n=cl(Math.round(+o.n||4),1,30),sek=cl(+o.sek||30,1,300),et=K.haltMax(o.gel,L),pause=o.pause||Math.max(10,Math.min(120,sek*2.5)),S=[];let f=0,sum=0;
  for(let i=0;i<n;i++){const geht=Math.max(0,(1-f)*et),h=Math.min(sek,geht);S.push(h);sum+=h;f=cl(f+h/et,0,1);if(i<n-1)f*=ex(-pause/(22+et*.35))}
  const q=K.sehnenLast(L);return{S,sum,et,f,voll:S.every(x=>x>=sek*.98),reiz:q*(1-ex(-sum/110)),mus:cl(L*1.1,0,1)*(1-ex(-sum/90)),q}};
/* Woche: tage je Woche, mal am Tag. Weitere Einheiten am selben Tag wirken weniger, wenn weniger als 6 h dazwischen liegen (Laborwert, Paxton 2012) */
K.halteWoche=function(o){const e=K.halten(o),t=cl(+o.tage||3,1,7),m=cl(+o.mal||1,1,6),abst=m>1?14/(m-1):24,wirk=1+(m-1)*cl(abst/6,0,1)*.7;
  const dosis=e.reiz*wirk*t,schwer=e.q*(1-ex(-e.sum/110))*m*t;return{e,abst,dosis,aufbau:1-ex(-dosis/1.9),last:cl((schwer-3.4)/4.2,0,1.2)}};
/* ---------------------------------------------------------------- Schlaf */
/* Wach über 15,84 h am Tag hinaus sammelt sich als Schuld an (Van Dongen 2003). Längere Nächte zahlen zurück, aber nur zum Teil */
K.SOLL=24-15.84;
K.schuld=(N,soll)=>{soll=soll||K.SOLL;let s=0;return N.map(h=>{const d=soll-h;s=Math.max(0,s+(d>0?d:d*.6));return{h,d,s}})};
/* Folgen am Tag danach. h letzte Nacht, n solche Nächte in Folge, nick Minuten, sport Intervalle am Tag */
K.schlaf=function(o){const h=cl(+o.h,0,10),n=cl(Math.round(+o.n||1),1,14),nick=cl(+o.nick||0,0,90),eff=Math.min(8,h+nick/60*.8),m=cl((8-eff)/8,0,1),kurz=cl((8-eff)/4,0,1),R=K.schuld(Array(n).fill(eff)),schuld=R[R.length-1].s,ket=1-ex(-n/3);
  /* eine durchwachte Nacht: Muskelaufbau −18 %, Cortisol +21 %, Testosteron −24 % (Lamon 2021); mehrere kurze Nächte wirken ähnlich (Saner 2020), Intervalle heben den Aufbau zurück */
  const mm=cl(m*(1+.9*ket*(n>1?1:0)),0,1),mps=1-.18*mm*(o.sport?.15:1),cort=1+.21*mm,testo=1-.24*mm;
  return{h,n,eff,m,schuld,R,mps,cort,testo,gly:1-.24*m,leist:1-.0756*cl(kurz*1.05,0,1.35),aussetz:Math.max(0,schuld)*.42,hunger:cl(kurz,0,1)*13.4*(.55+.45*ket),kcal:cl(kurz,0,1)*253*(.55+.45*ket),insulin:1-.23*cl(kurz,0,1)*(.6+.4*ket),schmerz:1+.18*cl(kurz,0,1.2),druck:cl(.18+.1*(8-eff)+.02*schuld,.1,1.05)}};
if(typeof module!=='undefined'&&module.exports)module.exports=K;
})(typeof window!=='undefined'?window:globalThis);
