/* Stoffwechsel · Rechenkern Teil 4: Reize und Belastung bei Autismus, Reizmenge und Interesse bei AuDHS. Reine Denkmodelle, kein Test und keine Messung */
(function(g){'use strict';
const K=typeof module!=='undefined'&&module.exports?require('./kern3.js'):g.Stoffwechsel,cl=(x,a,b)=>Math.max(a,Math.min(b,x)),ex=Math.exp;
/* Ein Tag, Minuten seit 8 Uhr: Ort und Reizmenge */
K.TAG=[[0,60,'Bus',.6],[60,180,'Büro',.45],[180,240,'Kantine',.85],[240,420,'Büro',.45],[420,480,'Supermarkt',.75]];
/* Antwort auf den n-ten gleichen Reiz (1 = erster). Autistisch mit starker Reizempfindlichkeit: kaum Gewöhnung (Green 2015) */
K.gewoehn=(n,aut)=>{const b=aut?.74:.26,t=aut?6:2;return b+(1-b)*ex(-(n-1)/t)};
/* Belastung über den Tag. o {aut, hoerer, pause, plan, mask}. 1 = Grenze */
K.reize=function(o){o=o||{};const L=[];let x=.12,ueb=0;for(let t=0;t<=480;t+=2){const O=K.TAG.find(q=>t<q[1])||K.TAG[4],m=t-O[0],pz=o.pause&&(t%80)>=66,b=o.aut?.74:.42,halb=o.aut?45:9;const durch=(b+(1-b)*ex(-m/halb)),roh=pz?.06:O[3],an=roh*durch*(o.hoerer&&!pz?.74:1)*(o.plan?.86:1);
    x=cl(x+2*(an*.0100+(o.mask&&!pz?.0010:0)-(pz?.0055:.0020)-x*.0010),0,1.25);if(x>=1)ueb+=2;L.push({t,ort:pz?'Pause':O[2],roh,an,last:x,durch:pz?1:durch*(o.hoerer?.74:1)*(o.plan?.86:1),pz,mask:!!o.mask})}return{L,ueb,max:Math.max(...L.map(q=>q.last))}};
/* AuDHS: x Reizmenge 0–1, y Neuheit und Interesse 0–1, p 'typ'|'adhs'|'aut'|'audhs', o {daempf, struktur, beweg} */
K.PROFIL={typ:{n:'weder noch',need:.30,lim:.74},adhs:{n:'ADHS',need:.60,lim:.70},aut:{n:'Autismus',need:.28,lim:.40},audhs:{n:'AuDHS',need:.60,lim:.40}};
K.TUN=[['Ablage, still',.10,.10],['Großraumbüro',.72,.35],['Party mit Fremden',.95,.80],['Spezialinteresse allein',.15,.95],['Schwimmen, Bahnen',.30,.45],['Neue Stadt',.78,.92],['Lange Besprechung',.50,.15],['Puzzeln zu zweit',.28,.68]];
K.audhs=function(p,x,y,o){o=o||{};const P=K.PROFIL[p],need=P.need-(o.struktur?.17:0)-(o.beweg?.10:0),lim=P.lim,X=x*(o.daempf?.6:1),s=q=>1/(1+ex(-q)),an=s((y-need)/.075),la=s((X-lim)/.07);return{need,lim,X,antrieb:an,last:la,fokus:an*(1-la),tunnel:an*(1-la)>.8&&y>.85}};
if(typeof module!=='undefined'&&module.exports)module.exports=K;
})(typeof window!=='undefined'?window:globalThis);
