/* Stoffwechsel · Brücke zu APEX Lift. Nur aktiv, wenn die Seite im Rahmen der App läuft (index.html?app=1).
   App → Modul:  {apex:'stoff-init', theme:'dark'|'light', farben:{'--bg':…}, person:{kg,vo2,alter}, heute:[Ereignisse wie in kern.js], jetzt:Minute ab 6 Uhr, naechte:[{d:'2026-12-01', h:Stunden, hrv, rhr}], stand:{…}}
   Modul → App:  {apex:'stoff-bereit'}, {apex:'stoff-stand', stand:{done:{kapitel:1}, q:{…}}}
   Es werden nur diese Felder gelesen; es geht nichts an Dritte. */
(function(){
const inApp=window.parent!==window&&/[?&]app=1/.test(location.search);window.SwBruecke={inApp,send(){}};if(!inApp)return;
document.body.classList.add('inapp');
SwBruecke.send=(k,o)=>parent.postMessage(Object.assign({apex:k},o||{}),'*');
addEventListener('message',e=>{if(e.source!==parent||!e.data||e.data.apex!=='stoff-init')return;const d=e.data,r=document.documentElement;if(d.theme==='dark'||d.theme==='light')r.dataset.theme=d.theme;for(const k in d.farben||{})if(/^--(bg|ink|dim|panel|line|acc|accink)$/.test(k)&&/^#[0-9a-f]{3,8}$/i.test(d.farben[k]))r.style.setProperty(k,d.farben[k]);window.SwApp&&SwApp.init(d)});
addEventListener('load',()=>SwBruecke.send('stoff-bereit'));
})();
