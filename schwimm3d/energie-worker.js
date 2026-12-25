/* Rechnet die Sparvergleiche im Hintergrund, damit die 3D-Ansicht flüssig bleibt */
importScripts('core.js', 'energie.js');
let S = null, evf, DEF, job = null, id = 0, busy = false;
const pump = () => { if (!job) { busy = false; return; } busy = true; const t = Date.now(), me = id; while (job && Date.now() - t < 60) { const r = job.next(); if (r.done) { postMessage({ id: me, done: 1 }); job = null; } else if (r.value) postMessage({ id: me, ...r.value }); } setTimeout(pump, 0); };
let ready = fetch('body-data.json').then(r => r.json()).then(D => { S = self.SW; S.init(D.model); evf = D.model.keys.evf; });
onmessage = async e => { const m = e.data; id = m.id; job = null; try { await ready; if (id !== m.id) return; if (!DEF) { DEF = m.DEF; S.cycle(evf, DEF); } if (id !== m.id) return; job = O2.tips(S, evf, DEF, m.keys, m.P, m.own); if (!busy) pump(); } catch (x) { postMessage({ id: m.id, err: String(x) }); } };
