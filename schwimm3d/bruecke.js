/* Brücke zwischen dem 3D-Modell und APEX Lift: Das Modell fragt seine Werte wie im Claude-Artefakt über callTool ab, hier antwortet
   die App selbst (postMessage an apex-schwimm3d.js). Die Werte bleiben im Gerät. */
(function(){
if(window.parent===window)return;let id=0;const open=new Map();
addEventListener('message',e=>{if(e.source!==parent||!e.data||e.data.apex!=='antwort')return;const p=open.get(e.data.id);if(!p)return;open.delete(e.data.id);e.data.err?p[1](new Error(e.data.err)):p[0]({payload:e.data.data})});
const mcp={callTool:(server,tool,args)=>new Promise((ok,no)=>{const i=++id;open.set(i,[ok,no]);parent.postMessage({apex:'frage',id:i,tool,args},'*');setTimeout(()=>{if(open.delete(i))no(new Error('keine Antwort'))},8000)})};
window.claude={use:async n=>n==='mcp'?mcp:null};
addEventListener('DOMContentLoaded',()=>document.body.classList.add('inapp'));
// eigene Werte ohne Tippen übernehmen, sobald das Modell steht
const t=setInterval(()=>{if(!window.__app)return;clearInterval(t);setTimeout(()=>{const m=document.getElementById('apex'),b=document.getElementById('flApex');if(m)m.click();if(b)b.click();parent.postMessage({apex:'bereit'},'*')},400)},200);
})();
