/* Energie- und Sauerstoffbedarf der Muskeln. Stoffwechselrate je Muskelbündel nach Minetti & Alexander (1997):
   P = a · Fmax · vmax · φ(v/vmax), Verkürzung positiv. Umrechnung 20,9 kJ je Liter Sauerstoff. */
(function (root) {
  const VM = 10, KJ = 20.9, REST = 3.5, VENT = .06;
  const phi = x => { x = Math.max(-1, Math.min(1, x)); return (.054 + .506 * x + 2.46 * x * x) / (1 - 1.13 * x + 12.8 * x * x - 1.64 * x * x * x); };
  function rate(b, a, v, str) { const vm = VM * b.lo2; return a < .005 ? 0 : a * b.F0 * str * vm * phi(-v / vm); }
  /* Leistung je Bündel und Zeitpunkt in Watt, rechts und links; Nacken gemittelt über die Atemzüge */
  function cycle(S, C, mass) {
    const B = S.BUN, n = C.frames.length, str = C.P.str, W = C.frames.map(() => [new Float64Array(B.length), new Float64Array(B.length)]), neck = new Set(S.SYS.neck || []);
    C.frames.forEach((f, i) => { const o = C.frames[(i + n / 2) % n], ks = Object.keys(f.nk || {}); B.forEach((b, m) => {
      if (neck.has(m) && ks.length && f.nk[ks[0]]) { const j = S.SYS.neck.indexOf(m); let r = 0, l = 0; ks.forEach(k => { const q = f.nk[k]; if (q.R && q.R.a) { r += rate(b, q.R.a[j], 0, str); l += rate(b, q.L.a[j], 0, str); } }); W[i][0][m] = r / ks.length; W[i][1][m] = l / ks.length; return; }
      W[i][0][m] = rate(b, f.a[m], f.v[m], str); const s = m < S.NA ? o : f.side; W[i][1][m] = rate(b, s.a[m], s.v[m] || 0, str); }); });
    const mean = [0, 1].map(d => { const r = new Float64Array(B.length); W.forEach(w => w[d].forEach((x, m) => r[m] += x / n)); return r; }), mus = mean[0].reduce((a, b) => a + b, 0) + mean[1].reduce((a, b) => a + b, 0);
    const M = mass || C.P.mass || 73, rest = REST * M / 1000, m = mus * .06 / KJ, vent = VENT * m, tot = m + rest + vent; /* l/min */
    return { W, mean, mus, M, m, rest, vent, tot, rel: tot * 1000 / M, U: C.U, per100: tot * 100 / C.U / 60, cs: (tot - rest) * KJ / 60 / C.U };
  }
  root.O2 = { phi, rate, cycle, VM, KJ, REST, VENT }; if (typeof module !== 'undefined') module.exports = root.O2;
})(typeof window !== 'undefined' ? window : globalThis);
/* Vergleiche: Was senkt den Bedarf? Jede Maßnahme wird mit angepasster Zugfrequenz auf dasselbe Tempo gerechnet. */
(function (root) {
  const O = root.O2; O.MEAS = (P, DEF, own, evf) => { const L = [], lim = (k, v) => P[k] < v; const add = (n, w, o, K) => L.push({ n, w, o, K });
    if (P.shrug > .05) add('Schultern vom Ohr weg sinken lassen', 'Trapezius und Levator arbeiten nicht mehr dauernd mit.', { shrug: 0 });
    if (P.look > 3) add('Blick nach unten', 'Die Beine kommen hoch, der Widerstand sinkt.', { look: 0 });
    if (P.liftBr > 3) add('Beim Atmen drehen statt heben', 'Weniger Nackenarbeit und ruhigere Wasserlage.', { liftBr: 0 });
    if (own) add('Hoher Ellbogen beim Wasserfassen', 'Mehr Vortrieb pro Zug, du brauchst weniger Züge.', {}, evf);
    if (P.beats > 2) add('2er-Beinschlag', 'Große Beinmuskeln arbeiten viel seltener. Der Schlag hält nur noch die Lage.', { beats: 2 });
    if (P.beats && P.kick > .75) add('Kleinerer Beinschlag', '40 % kleinerer Ausschlag bei gleichem Rhythmus.', { kick: P.kick * .6 });
    if (P.roll < 52) add('Mehr Körperrolle', `Schultern drehen ${Math.min(55, P.roll + 10)}° statt ${P.roll}° zur Seite.`, { roll: Math.min(55, P.roll + 10) });
    if (P.roll > 48) add('Etwas weniger Körperrolle', `Schultern drehen ${P.roll - 8}° statt ${P.roll}° zur Seite.`, { roll: P.roll - 8 });
    add('10 % weniger Widerstand', 'Länger, flacher und schmaler liegen, zum Beispiel durch Rumpfspannung oder Neopren.', { drag: P.drag * .9 });
    if (P.glide < .25) add('Mehr Gleiten nach dem Eintauchen', 'Längere Pause vorn, dafür muss jeder Zug mehr leisten.', { glide: P.glide + .3 });
    if (P.glide > .25) add('Weniger Gleiten', 'Gleichmäßigeres Tempo, kürzere Pause vorn.', { glide: Math.max(0, P.glide - .3) });
    if (P.push < .6) add('Druckphase nach hinten verlängern', 'Mehr Weg pro Zug, dafür arbeitet der Trizeps deutlich mehr.', { push: Math.min(1, (P.push || 0) + .5) });
    if (lim('mAnk', 55)) add('Beweglichere Fußgelenke', 'Der Fuß schiebt mehr Wasser nach hinten.', { mAnk: DEF.mAnk });
    if (['mFlex', 'mIR', 'mER', 'mExt'].some(k => lim(k, DEF[k] - 5))) add('Schulter ohne Engpass', 'Der Arm erreicht die geplanten Stellungen ohne Ausweichen.', { mFlex: DEF.mFlex, mIR: DEF.mIR, mER: DEF.mER, mExt: DEF.mExt });
    add('5 % niedrigere Zugfrequenz', 'Einfach langsamer schwimmen. Das Tempo sinkt mit.', { rate: P.rate * .95 }, null); L[L.length - 1].slow = 1; return L; };
  O.tips = function* (S, evf, DEF, keys, P, own) { const run = function* (K, Q) { const g = S.cycleGen(K, Q, null); let r; for (;;) { r = g.next(); if (r.done) break; yield null; } const e = O.cycle(S, r.value); return { U: e.U, x: e.per100, m: e.tot }; };
    const b = yield* run(keys, P), out = []; yield { base: b, n: O.MEAS(P, DEF, own, evf).length };
    for (const M of O.MEAS(P, DEF, own, evf)) { const Q = { ...P, ...M.o }, K = M.K || keys; let e = yield* run(K, Q); if (!M.slow && Math.abs(e.U / b.U - 1) > .004) { const f = Math.max(.6, Math.min(1.5, b.U / e.U)), e2 = yield* run(K, { ...Q, rate: Q.rate * f }), k = Math.log(e2.x / e.x) / Math.log(e2.U / e.U || 1.0001); e = { U: b.U, x: e2.x * Math.pow(b.U / e2.U, Number.isFinite(k) ? Math.max(-1, Math.min(4, k)) : 1), rate: Q.rate * f }; } yield { tip: { n: M.n, w: M.w, slow: M.slow, o: M.o, evf: !!M.K, d: e.x / b.x - 1, U: e.U, rate: e.rate || Q.rate } }; } };
})(typeof window !== 'undefined' ? window : globalThis);
