/* SwimBody – biomechanischer Kern (Kinematik, Muskelpfade, Hydrodynamik, inverse Dynamik, Muskeloptimierung).
   Koordinaten Modell: x = links, y = hinten (dorsal), z = kopfwärts; Meter; rechte Körperseite.
   Welt: X = Schwimmrichtung, Y = oben, Z = rechts. Läuft im Browser und in Node. */
(function (root) {
'use strict';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
// ---------- Vektoren / Matrizen (Zeilen-Major 3x3 + t) ----------
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const M = {
  mul(a, b) { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; },
  v: (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[3] * p[0] + m[4] * p[1] + m[5] * p[2], m[6] * p[0] + m[7] * p[1] + m[8] * p[2]],
  tv: (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2], m[1] * p[0] + m[4] * p[1] + m[7] * p[2], m[2] * p[0] + m[5] * p[1] + m[8] * p[2]],
  T: m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]],
  rot(ax, a) { const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = ax; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; },
  cols: (a, b, c) => [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]
};
const Q = {
  fromM(m) { const t = m[0] + m[4] + m[8]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]; } return Q.norm(q); },
  toM(q) { const [w, x, y, z] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]; },
  norm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
  slerp(a, b, t) { let d = Q.dot(a, b), s = 1; if (d < 0) { d = -d; s = -1; } if (d > .9995) return Q.norm([a[0] + (s * b[0] - a[0]) * t, a[1] + (s * b[1] - a[1]) * t, a[2] + (s * b[2] - a[2]) * t, a[3] + (s * b[3] - a[3]) * t]); const th = Math.acos(d), si = Math.sin(th), p = Math.sin((1 - t) * th) / si, q = s * Math.sin(t * th) / si; return [p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2], p * a[3] + q * b[3]]; }
};
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// ---------- Modell ----------
let MD, J, BI, NB, BUN, LIG, OBS, NW = 17, NA = 0, IB = {}; // NA: Zahl der Armbündel (stehen vorn)
const X0 = { R: I3, t: [0, 0, 0] };
const xf = (X, p) => { const q = M.v(X.R, p); return [q[0] + X.t[0], q[1] + X.t[1], q[2] + X.t[2]]; };
const xinv = (X, p) => M.tv(X.R, V.sub(p, X.t));
const about = (R, c, c2) => ({ R, t: V.sub(c2, M.v(R, c)) });          // Ruhepunkt c -> aktuelle Lage c2
const REST_EL = 12.9 * D2R;
let H = {};
function init(model) {
  MD = model; J = MD.joints; BI = {}; MD.bodies.forEach((b, i) => BI[b] = i); NB = MD.bodies.length; BUN = MD.bundles; LIG = MD.lig; OBS = MD.obstacles;
  H.u0 = V.norm(V.sub(J.EL, J.GH)); H.Lu = V.len(V.sub(J.EL, J.GH)); H.fv = V.sub(J.WR, J.EL); H.Lf = V.len(H.fv);
  H.scn = V.norm(V.cross(V.sub(J.AI, J.TS), V.sub(J.AC, J.TS))); if (H.scn[1] < 0) H.scn = V.mul(H.scn, -1);
  H.dTS = sdEll(J.TS); H.dAI = sdEll(J.AI);
  const e = OBS.TX.e; H.e = e;
  H.wfAx = V.mul(J.handrad, 1); H.wdAx = J.handn;
  H.fing = {}; for (const i of [2, 3, 4, 5]) { const d = V.norm(V.sub(J['PIP' + i], J['MCP' + i])); H.fing[i] = V.norm(V.cross(J.handn, d)); }
  // Bündel vorbereiten
  NA = BUN.filter(b => !b.sys || b.sys === 'arm').length; IB = {}; BUN.forEach((b, i) => IB[b.id] = i);
  { const L = J.TIPF || (J.TIPF = [J.MT[0], J.MT[1] - .070, J.MT[2] - .002]), d = V.norm(V.sub(L, [J.AN[0], J.AN[1] + .03, J.MT[2]])); H.footd = d; H.footn = V.norm(V.mad([0, 0, -1], d, d[2])); }
  BUN.forEach((b, i) => {
    b.i = i; b.B0 = BI[b.b0]; b.B1 = BI[b.b1]; b.viaI = b.via.map(v => [v[0] * 2, BI[v[1]]]); b.ob = b.obs.map(o => ({ o: OBS[o[0]], B: BI[OBS[o[0]].b], ell: OBS[o[0]].t === 'ell', d: o[1], side: o[2] || null }));
    b.band0 = []; for (let k = 0; k < NW; k++) { const j = k >> 1; b.band0.push(k & 1 ? V.lerp(b.nodes[j], b.nodes[j + 1], .5) : b.nodes[j].slice()); }
    b.F0 = b.F;
  });
  LIG.forEach(l => { l.B0 = BI[l.b0]; l.B1 = BI[l.b1]; l.ob = l.obs ? [{ o: OBS[l.obs], B: BI[OBS[l.obs].b], ell: false, d: .0012 }] : []; l.viaI = []; l.band0 = []; for (let k = 0; k < NW; k++) l.band0.push(V.lerp(l.p0, l.p1, k / (NW - 1))); l.nodes = [l.p0, l.p1]; });
}
function sdEll(p) { const e = OBS.TX.e, ca = Math.cos(e[2]), sa = Math.sin(e[2]), y = p[1] - e[0], z = p[2] - e[1], lx = p[0] / e[3], ly = (ca * y + sa * z) / e[4], lz = (-sa * y + ca * z) / e[5]; const k0 = Math.hypot(lx, ly, lz), k1 = Math.hypot(lx / e[3], ly / e[4], lz / e[5]); return k0 * (k0 - 1) / k1; }
function nEll(p) { const e = OBS.TX.e, ca = Math.cos(e[2]), sa = Math.sin(e[2]), y = p[1] - e[0], z = p[2] - e[1], nx = p[0] / (e[3] * e[3]), ny = (ca * y + sa * z) / (e[4] * e[4]), nz = (-sa * y + ca * z) / (e[5] * e[5]); return V.norm([nx, ca * ny - sa * nz, sa * ny + ca * nz]); }
// ---------- Schultergürtel: skapulohumeraler Rhythmus + Gleiten auf dem Brustkorb ----------
function girdle(u, sp, se) {
  // u: Richtung Oberarm im Thoraxsystem; Elevation 0 = hängt, 180° = über Kopf
  const el = Math.acos(clamp(-u[2], -1, 1)) * R2D, fw = clamp(-u[1], -1, 1), s = Math.sin(el * D2R);
  const ur = (el < 20 ? 0 : (el - 20) * .355) + se * .25;                                    // Aufwärtsrotation (≈ 2:1 nach Setting-Phase)
  const ce = 15 * sstep(10, 170, el) + se, cp = 14 * fw * s - 9 * sstep(60, 170, el) - 0 + sp; // Klavikula-Elevation / -Protraktion
  const Rc = M.mul(M.rot([0, 0, 1], cp * D2R), M.rot([0, 1, 0], ce * D2R)), Xc = about(Rc, J.SC, J.SC), ac = xf(Xc, J.AC);
  const b0 = -.36 * sstep(30, 170, el), g0 = (cp * .75 - 6 * sstep(60, 170, el)) * D2R, lam = .003; let b = b0, g = g0; const Ru = M.rot(H.scn, ur * D2R);
  const mk = (b, g) => { const R = M.mul(M.rot([0, 0, 1], g), M.mul(M.rot([1, 0, 0], b), Ru)); return about(R, J.AC, ac); };
  const res = X => [sdEll(xf(X, J.TS)) - H.dTS, sdEll(xf(X, J.AI)) - H.dAI];
  let X = mk(b, g);
  for (let k = 0; k < 6; k++) {
    const r = res(X), h = 1e-4, r1 = res(mk(b + h, g)), r2 = res(mk(b, g + h)), a = (r1[0] - r[0]) / h, c = (r1[1] - r[1]) / h, d = (r2[0] - r[0]) / h, e = (r2[1] - r[1]) / h;
    const A = a * a + c * c + lam, B = a * d + c * e, C = d * d + e * e + lam, gx = a * r[0] + c * r[1] + lam * (b - b0), gy = d * r[0] + e * r[1] + lam * (g - g0), det = A * C - B * B;
    b -= clamp((C * gx - B * gy) / det, -.25, .25); g -= clamp((A * gy - B * gx) / det, -.25, .25); b = clamp(b, -1.1, 1.1); g = clamp(g, -1.1, 1.1); X = mk(b, g);
  }
  g = -softMax(-softMax(g, .72, .3), .6, .25); X = mk(b, g);
  return { clav: Xc, scap: X, el, ur, ce, cp, tilt: b * R2D, ir: g * R2D };
}
// Kopf und Hals im Thoraxsystem: turn = Drehung, tilt = Seitneigung, neck = Beugung (+) / Streckung (-)
function neckHead(e) { const f = (e.neck || 0) * D2R, tu = (e.headturn || 0) * D2R, ti = (e.headtilt || 0) * D2R, z = [0, 0, 1], y = [0, 1, 0], x = [1, 0, 0];
  const N = about(M.mul(M.rot(y, ti * .7), M.mul(M.rot(z, tu * .4), M.rot(x, f * .5))), J.C7T1, J.C7T1); return [N, about(M.mul(M.rot(y, ti), M.mul(M.rot(z, tu), M.rot(x, f))), J.C0, xf(N, J.C0))]; }
// ---------- Vorwärtskinematik ----------
// Pose p: {q:[w,x,y,z] Oberarm (Thoraxsystem), el, pro, wf, wd, sp, se} Winkel in Grad (außer q)
function fk(p, extra) {
  const X = new Array(NB); for (let i = 0; i < NB; i++) X[i] = X0;
  const Rh = Q.toM(p.q), u = M.v(Rh, H.u0), g = girdle(u, p.sp, p.se);
  X[BI.clav] = g.clav; X[BI.scap] = g.scap; const gh = xf(g.scap, J.GH);
  const Xh = X[BI.hum] = about(Rh, J.GH, gh);
  const Ru = M.mul(Rh, M.rot(J.ELax, -(p.el * D2R - REST_EL))), Xu = X[BI.ulna] = about(Ru, J.EL, xf(Xh, J.EL));
  const Rr = M.mul(Ru, M.rot(J.RUax, -p.pro * D2R)), Xr = X[BI.rad] = about(Rr, J.RUc, xf(Xu, J.RUc));
  const Rw = M.mul(Rr, M.mul(M.rot(H.wfAx, (p.wf) * D2R), M.rot(H.wdAx, p.wd * D2R))), Xw = X[BI.hand] = about(Rw, J.WR, xf(Xr, J.WR));
  for (const i of [2, 3, 4, 5]) { let P = Xw; const ax = H.fing[i]; const sp = (3.4 - i) * -1.5; [['pp', 'MCP', -13], ['mp', 'PIP', -13], ['dp', 'DIP', -8]].forEach(([b, j, a], k) => { const R = M.mul(P.R, k ? M.rot(ax, a * D2R) : M.mul(M.rot(J.handn, sp * D2R), M.rot(ax, a * D2R))); P = X[BI[b + i]] = about(R, J[j + i], xf(P, J[j + i])); }); }
  { const ax = J.handn; let P = Xw; [['mc1', 'CMC1', 9], ['pp1', 'MCP1', 7], ['dp1', 'IP1', 2]].forEach(([b, j, a]) => { const R = M.mul(P.R, M.rot(ax, a * D2R)); P = X[BI[b]] = about(R, J[j], xf(P, J[j])); }); }
  // Rumpf und Beine
  const e = extra || {}, tw = (e.twist || 0) * D2R, ax = [1, 0, 0];
  const L = X[BI.lumbar] = about(M.rot([0, 0, 1], tw * .5), J.T12L1, J.T12L1), Pv = X[BI.pelvis] = about(M.rot([0, 0, 1], tw), J.L5S1, xf(L, J.L5S1));
  const nh = neckHead(e); X[BI.neck] = nh[0]; X[BI.head] = nh[1];
  // Bein: Hüfte (Beugung +), Knie (Beugung +), Fußgelenk (Streckung/Plantarflexion +)
  const F = X[BI.femur] = about(M.mul(Pv.R, M.mul(M.rot([0, 1, 0], -(e.add || 0) * D2R), M.mul(M.rot([0, 0, 1], (e.ir || 0) * D2R), M.rot(ax, -(e.hip || 0) * D2R)))), J.HIP, xf(Pv, J.HIP)), T = X[BI.tibia] = about(M.mul(F.R, M.rot(ax, (e.knee || 0) * D2R)), J.KN, xf(F, J.KN)), A = X[BI.foot] = about(M.mul(T.R, M.mul(M.rot([0, 0, 1], (e.fin || 0) * D2R), M.rot(ax, (e.ankle || 0) * D2R))), J.AN, xf(T, J.AN)); X[BI.toes] = about(M.mul(A.R, M.rot(ax, (e.toe || 0) * D2R)), J.MT, xf(A, J.MT));
  X.g = g; X.gh = gh; X.elb = xf(Xh, J.EL); X.wr = xf(Xr, J.WR); X.tip = xf(X[BI.dp3], J.TIP3); return X;
}
// ---------- Welttransformation (Rolle um Längsachse) ----------
const AX = { y: -.085, z: 1.25, depth: -.105 };
function rootX(roll, pitch) { const c = Math.cos(roll * D2R), s = Math.sin(roll * D2R); let R = [0, 0, 1, s, c, 0, -c, s, 0]; if (pitch) R = M.mul(M.rot([0, 0, 1], pitch * D2R), R); return { R, t: V.sub([0, AX.depth, 0], M.v(R, [0, AX.y, AX.z])) }; }
const mulX = (A, B) => ({ R: M.mul(A.R, B.R), t: V.add(M.v(A.R, B.t), A.t) });
// ---------- Muskelpfad als gespanntes Band um Hindernisse ----------
function project(p, i, obs, X) { // p: Float64Array(3n)
  let own = -1;
  for (let k = 0; k < obs.length; k++) {
    const ob = obs[k];
    if (ob.ell) { const q = [p[i], p[i + 1], p[i + 2]], d = sdEll(q); if (d < ob.d) { const n = nEll(q), m = ob.d - d; p[i] += n[0] * m; p[i + 1] += n[1] * m; p[i + 2] += n[2] * m; own = ob.B; } }
    else { const c = ob.c, dx = c[3] - c[0], dy = c[4] - c[1], dz = c[5] - c[2], ll = dx * dx + dy * dy + dz * dz; let px = p[i] - c[0], py = p[i + 1] - c[1], pz = p[i + 2] - c[2]; const t = ll > 1e-9 ? clamp((px * dx + py * dy + pz * dz) / ll, 0, 1) : 0; px -= t * dx; py -= t * dy; pz -= t * dz; let l = Math.sqrt(px * px + py * py + pz * pz) || 1e-9; const r = ob.o.r + ob.d; if (ob.s && t > 0 && t < 1 && l < r + (ob.o.r > .01 ? .02 : 0)) { const dt = px * ob.s[0] + py * ob.s[1] + pz * ob.s[2]; if (dt < 0) { p[i] += ob.s[0] * r - px; p[i + 1] += ob.s[1] * r - py; p[i + 2] += ob.s[2] * r - pz; own = ob.B; continue; } } if (l < r) { const m = r / l - 1; p[i] += px * m; p[i + 1] += py * m; p[i + 2] += pz * m; own = ob.B; } else if (l < r + .0008) own = ob.B; }
  }
  return own;
}
function band(b, X, st, it) { // st: Float64Array(NW*3) Warmstart
  const n = NW - 1, p0 = xf(X[b.B0], b.nodes[0]), p1 = xf(X[b.B1], b.nodes[b.nodes.length - 1]);
  for (const ob of b.ob) if (!ob.ell) { const a = xf(X[ob.B], ob.o.p), c = xf(X[ob.B], ob.o.q); ob.c = [a[0], a[1], a[2], c[0], c[1], c[2]]; if (ob.side) ob.s = M.v(X[ob.B].R, ob.side); }
  st[0] = p0[0]; st[1] = p0[1]; st[2] = p0[2]; st[3 * n] = p1[0]; st[3 * n + 1] = p1[1]; st[3 * n + 2] = p1[2];
  const fixed = b._fx || (b._fx = new Uint8Array(NW)); fixed.fill(0); fixed[0] = fixed[n] = 1;
  for (const [j, B] of b.viaI) { const q = xf(X[B], b.nodes[j >> 1]); st[3 * j] = q[0]; st[3 * j + 1] = q[1]; st[3 * j + 2] = q[2]; fixed[j] = 1; }
  if (!b.ob.length && !b.viaI.length) { for (let i = 1; i < n; i++) for (let c = 0; c < 3; c++) st[3 * i + c] = p0[c] + (p1[c] - p0[c]) * i / n; const ow = b._ow || (b._ow = new Int16Array(NW)); ow.fill(-1); ow[0] = b.B0; ow[n] = b.B1; return V.len(V.sub(p1, p0)); }
  const own = b._ow || (b._ow = new Int16Array(NW)); own.fill(-1); if (!b._tmp) { b._tmp = new Int16Array(NW); b._fr = new Uint8Array(NW); } const w = b.ob.length ? 1.25 : 1.6;
  for (let k = 0; k < it; k++) { const fwd = k & 1; for (let q = 1; q < n; q++) { const i = fwd ? n - q : q; if (fixed[i]) continue; const a = 3 * i; const ww = k > it - 5 ? 1 : w; for (let c = 0; c < 3; c++) st[a + c] += ww * ((st[a - 3 + c] + st[a + 3 + c]) * .5 - st[a + c]); if (b.ob.length) own[i] = project(st, a, b.ob, X); } }
  own[0] = b.B0; own[n] = b.B1; for (const [j, B] of b.viaI) own[j] = B;
  for (let i = 1; i < n; i++) if (own[i] < 0) { let best = -1; for (let d = 1; d < n && best < 0; d++) { const p = i - d, q = i + d; if (p >= 0 && own[p] >= 0 && !b._fr[p]) best = own[p]; else if (q <= n && own[q] >= 0) best = own[q]; } b._tmp[i] = best; } else b._tmp[i] = own[i]; for (let i = 1; i < n; i++) own[i] = b._tmp[i]; // Restkräfte dem nächsten Kontakt zuordnen: Kräftesumme je Muskel = 0
  let L = 0; for (let i = 0; i < n; i++) L += Math.hypot(st[3 * i + 3] - st[3 * i], st[3 * i + 4] - st[3 * i + 1], st[3 * i + 5] - st[3 * i + 2]); return L;
}
function newBands() { return { m: BUN.map(b => Float64Array.from(b.band0.flat())), l: LIG.map(b => Float64Array.from(b.band0.flat())) }; }
const cloneBands = s => ({ m: s.m.map(a => a.slice()), l: s.l.map(a => a.slice()) });
// ---------- Freiheitsgrade ----------
const DOF = ['Klav. Prot./Retr.', 'Klav. Elevation', 'Skapula lat.', 'Skapula ap', 'Skapula kranial', 'GH x', 'GH y', 'GH z', 'Ellbogen', 'Pro-/Supination', 'Handgelenk Flex', 'Handgelenk Dev'];
function dofs(X) {
  const c0 = xf(X[BI.clav], J.SC), ac = xf(X[BI.clav], J.AC), g = X.gh, e = X.elb, r = xf(X[BI.ulna], J.RUc), w = X.wr, Rr = X[BI.rad].R;
  return { c: [c0, c0, ac, ac, ac, g, g, g, e, r, w, w], a: [[0, 0, 1], M.v(X[BI.clav].R, [0, 1, 0]), [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1], M.v(X[BI.hum].R, V.mul(J.ELax, -1)), M.v(X[BI.ulna].R, J.RUax), M.v(Rr, H.wfAx), M.v(Rr, H.wdAx)] };
}
let LEVEL; // Kettenposition je Körper: 0 Rumpf,1 Klav,2 Skap,3 Hum,4 Ulna,5 Rad,6 Hand
const DL = [1, 1, 2, 2, 2, 3, 3, 3, 4, 5, 6, 6];
function level(B) { if (!LEVEL) { LEVEL = new Uint8Array(NB); MD.bodies.forEach((b, i) => LEVEL[i] = b === 'clav' ? 1 : b === 'scap' ? 2 : b === 'hum' ? 3 : b === 'ulna' ? 4 : b === 'rad' ? 5 : (b === 'hand' || /^(mc1|pp|mp|dp)/.test(b)) ? 6 : 0); } return LEVEL[B]; }
function addGen(col, dd, lv, p, f) { for (let k = 0; k < 12; k++) if (lv >= DL[k]) { const r = V.sub(p, dd.c[k]), m = V.cross(r, f); col[k] += V.dot(dd.a[k], m); } }
function muscleCol(b, st, dd) { // generalisierte Kraft je N Muskelkraft + Kraft auf Humerus+distal
  const col = new Float64Array(12), gh = [0, 0, 0], n = NW - 1; let ux, uy, uz, px = 0, py = 0, pz = 0;
  for (let i = 0; i <= n; i++) {
    if (i < n) { ux = st[3 * i + 3] - st[3 * i]; uy = st[3 * i + 4] - st[3 * i + 1]; uz = st[3 * i + 5] - st[3 * i + 2]; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; } else ux = uy = uz = 0;
    const o = b._ow[i]; if (o >= 0) { const lv = level(o); if (lv > 0) { const f = [ux - px, uy - py, uz - pz]; addGen(col, dd, lv, [st[3 * i], st[3 * i + 1], st[3 * i + 2]], f); if (lv >= 3) { gh[0] += f[0]; gh[1] += f[1]; gh[2] += f[2]; } } }
    px = ux; py = uy; pz = uz;
  }
  return { col, gh };
}
// ---------- Hill-Kennlinien (Thelen 2003 / Millard 2013 Größenordnung) ----------
const fl = l => Math.exp(-((l - 1) ** 2) / .45), fp = l => l <= 1 ? 0 : (Math.exp(4 * (l - 1) / .7) - 1) / (Math.exp(4) - 1);
const fv = v => { v = clamp(v, -1, 1); return v <= 0 ? (1 + v) / (1 - v / .3) : 1 + .4 * (v / .12) / (1 + v / .12); }; // v in Vmax, negativ = Verkürzung
const tendStrain = F => F <= 0 ? 0 : F < .33 ? .0245 * Math.sqrt(F / .33) * (.55 + .45 * (F / .33)) : .0245 + (F - .33) * (.049 - .0245) / .67; // normierte Kraft -> Dehnung (e0 = 4,9 %)
// ---------- Hydrodynamik: Streifentheorie ----------
const RHO = 1000, G = 9.81; let STR = null;
function strips() {
  if (STR) return STR; const S = []; const mk = (B, a, b, n, r0, r1, m, type) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n; S.push({ B: BI[B], p: V.lerp(a, b, t), ax: V.norm(V.sub(b, a)), L: V.len(V.sub(b, a)) / n, r: r0 + (r1 - r0) * t, m: m / n, type }); } };
  mk('hum', V.lerp(J.GH, J.EL, .10), J.EL, 5, .052, .043, 2.05, 'cyl'); mk('ulna', J.EL, V.lerp(J.EL, J.WR, .5), 3, .046, .040, .75, 'cyl'); mk('rad', V.lerp(J.EL, J.WR, .5), J.WR, 3, .037, .027, .48, 'cyl');
  const k = J.MCP3, tip = J.TIP3; S.push({ B: BI.hand, p: V.lerp(J.WR, k, .5), n: J.handn, ax: J.handf, A: .0078, m: .30, type: 'plate', w: .085, L: .09 }); S.push({ B: BI.pp3, p: V.lerp(J.PIP3, k, .35), n: J.handn, ax: J.handf, A: .0040, m: .09, type: 'plate', w: .078, L: .05 }); S.push({ B: BI.mp3, p: V.lerp(J.DIP3, J.PIP3, .4), n: J.handn, ax: J.handf, A: .0032, m: .06, type: 'plate', w: .07, L: .045 });
  S.forEach(s => { s.vol = s.m / 1090; if (s.type === 'cyl') s.ma = RHO * Math.PI * s.r * s.r * s.L; else s.ma = RHO * Math.PI / 4 * s.w * s.w * s.L * .75; }); return STR = S;
}
/* Quasistationäre Kraft auf einen Streifen + virtuelle Masse; v,a: Welt; sub: Eintauchgrad 0..1 */
function hydro(s, R, v, a, sub, area) {
  const ax = M.v(R, s.ax), sp = V.len(v); let F = [0, 0, 0], n;
  if (s.type === 'cyl') { const vn = V.mad(v, ax, -V.dot(v, ax)), l = V.len(vn), vt = V.dot(v, ax); const Re = l * 2 * s.r / 1e-6, Cd = 1.1 - .35 * sstep(1.2e5, 3e5, Re); F = V.mul(vn, -.5 * RHO * Cd * 2 * s.r * s.L * l); F = V.mad(F, ax, -.5 * RHO * .02 * 2 * Math.PI * s.r * s.L * vt * Math.abs(vt)); const an = V.mad(a, ax, -V.dot(a, ax)); F = V.mad(F, an, -s.ma); n = V.norm(vn); }
  else { n = M.v(R, s.n); const vn = V.dot(v, n), sa = sp > 1e-4 ? Math.abs(vn) / sp : 0; const Cn = 1.25 * Math.min(1, 1.9 * sa * (1 - .25 * sa)) ; F = V.mul(n, -.5 * RHO * Cn * s.A * area * sp * sp * Math.sign(vn) ); const vt = V.mad(v, n, -vn); F = V.mad(F, vt, -.5 * RHO * .06 * s.A * area * V.len(vt)); F = V.mad(F, n, -s.ma * V.dot(a, n)); }
  return { F: V.mul(F, sub), n };
}
// ---------- Muskelkraftverteilung: min Σa² (duales projiziertes Newton-Verfahren) ----------
const roleOf = (a, l, rv) => a < .04 ? (l > 1.12 ? 4 : 0) : rv < -.35 ? 1 : rv > .35 ? 3 : 2; // ruht, zieht, hält, bremst, wird gedehnt
const EPS = .1; // Muskeln: Kosten ⅓a³ + ½·EPS·a² (Crowninshield & Brand); übrige Variablen quadratisch
function solveQP(cols, cost, ub, b, relax, y0, nm) { // min Σ φ(x) + ½ Σ r²/relax, Ax - r = b, 0<=x<=ub; dual in y, Newton mit exakter Liniensuche
  const xz = (m, z) => { if (z <= 0) return 0; const x = m < nm ? (Math.sqrt(EPS * EPS + 4 * z) - EPS) / 2 : z / cost[m]; return x > ub[m] ? ub[m] : x; };
  const K = b.length, n = cols.length, y = y0 ? Float64Array.from(y0) : new Float64Array(K), x = new Float64Array(n), z = new Float64Array(n), dz = new Float64Array(n), g = new Float64Array(K), d = new Float64Array(K); let it = 0, gn = 0, mu = 1e-8;
  for (let m = 0; m < n; m++) { let s = 0; const c = cols[m]; for (let k = 0; k < K; k++) s += c[k] * y[k]; z[m] = s; }
  for (; it < 60; it++) {
    const A = []; for (let k = 0; k < K; k++) { const r = new Float64Array(K + 1); r[k] = relax[k] + mu; A.push(r); g[k] = relax[k] * y[k] - b[k]; }
    for (let m = 0; m < n; m++) { const c = cols[m]; x[m] = xz(m, z[m]); const w = m < nm ? 1 / Math.sqrt(EPS * EPS + 4 * Math.max(0, z[m])) : 1 / cost[m]; if (x[m]) for (let k = 0; k < K; k++) g[k] += c[k] * x[m]; if (z[m] >= -1e-9 && x[m] < ub[m]) for (let k = 0; k < K; k++) { const q = c[k] * w; if (q) for (let j = k; j < K; j++) A[k][j] += q * c[j]; } }
    gn = 0; for (let k = 0; k < K; k++) { gn = Math.max(gn, Math.abs(g[k])); for (let j = 0; j < k; j++) A[k][j] = A[j][k]; A[k][K] = -g[k]; } if (gn < 1e-4) break;
    for (let i = 0; i < K; i++) { const p = A[i][i]; for (let r = i + 1; r < K; r++) { const q = A[r][i] / p; if (q) for (let c = i; c <= K; c++) A[r][c] -= q * A[i][c]; } }
    for (let i = K - 1; i >= 0; i--) { let s = A[i][K]; for (let c = i + 1; c < K; c++) s -= A[i][c] * d[c]; d[i] = s / A[i][i]; }
    let l0 = 0, l1 = 0; for (let k = 0; k < K; k++) { l0 += (relax[k] * y[k] - b[k]) * d[k]; l1 += relax[k] * d[k] * d[k]; }
    for (let m = 0; m < n; m++) { let s = 0; const c = cols[m]; for (let k = 0; k < K; k++) s += c[k] * d[k]; dz[m] = s; }
    const dphi = al => { let s = l0 + al * l1; for (let m = 0; m < n; m++) s += dz[m] * xz(m, z[m] + al * dz[m]); return s; };
    let lo = 0, hi = 1; while (dphi(hi) < 0 && hi < 1e6) { lo = hi; hi *= 4; } for (let q = 0; q < 40; q++) { const m = (lo + hi) / 2; if (dphi(m) < 0) lo = m; else hi = m; } const al = (lo + hi) / 2;
    for (let k = 0; k < K; k++) y[k] += al * d[k]; for (let m = 0; m < n; m++) z[m] += al * dz[m];
  }
  for (let m = 0; m < n; m++) x[m] = xz(m, z[m]); return { x, y, it, gn };
}
// ---------- Technik (Keyframes) ----------
const KEYS = ['el', 'pro', 'wf', 'wd', 'sp', 'se'];
const PHI = [[0, 'Eintauchen & Strecken'], [.17, 'Wasserfassen (EVF)'], [.36, 'Zugphase'], [.50, 'Druckphase'], [.64, 'Rückholphase']];
const rollAt = (t, A) => A * Math.cos(2 * Math.PI * (t - .24));
// Zwei-Knochen-IK im Thoraxsystem: Handgelenk W, Ellenbogen-Hinweis E
function ik(W, Eh, pose, keepG) {
  let q = pose.q, el = pose.el, gh;
  for (let k = 0; k < 4; k++) {
    const u = M.v(Q.toM(q), H.u0), g = girdle(u, pose.sp, pose.se); gh = xf(g.scap, J.GH);
    let d = V.sub(W, gh), L = clamp(V.len(d), .16, H.Lu + H.Lf - .0015);
    let a = 2 * D2R, b = 148 * D2R; const dist = th => V.len(V.sub(V.add(J.EL, M.v(M.rot(J.ELax, -(th - REST_EL)), H.fv)), J.GH));
    if (dist(a) < L) L = dist(a); for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (dist(m) > L) a = m; else b = m; } el = (a + b) / 2;
    const wR = V.add(J.EL, M.v(M.rot(J.ELax, -(el - REST_EL)), H.fv)), r1 = V.norm(V.sub(wR, J.GH)), eR = V.sub(J.EL, J.GH), r2 = V.norm(V.mad(eR, r1, -V.dot(eR, r1))), r3 = V.cross(r1, r2);
    const c1 = V.norm(d), eh = V.sub(Eh, gh), c2 = V.norm(V.mad(eh, c1, -V.dot(eh, c1))), c3 = V.cross(c1, c2); q = Q.fromM(M.mul(M.cols(c1, c2, c3), M.T(M.cols(r1, r2, r3))));
  }
  return { ...pose, q, el: el * R2D };
}
function solvePalm(pose, n) { // Pronation, sodass Handfläche in Richtung n zeigt (Thoraxsystem)
  let best = -9, bp = 90; for (let p = 0; p <= 178; p += 2) { const X = fk({ ...pose, pro: p }); const d = V.dot(M.v(X[BI.hand].R, J.handn), n); if (d > best) { best = d; bp = p; } } return bp;
}
const STY = { // t, Handgelenk rel. Schulter (Welt: vor, oben, außen), Ellenbogenhinweis (Richtung), Handflächenrichtung, wf, wd, sp, se
  evf: [[0, [.45, .05, -.01], [0, 1, .35], [-.2, -1, .15], 4, 0, 6, 5], [.09, [.552, -.055, .02], [0, 1, .5], [-.15, -1, 0], 2, 0, 12, 7], [.17, [.545, -.145, .035], [0, 1, .55], [-.35, -1, 0], 6, 0, 12, 7], [.25, [.43, -.300, .06], [.35, 1, .75], [-.9, -.6, 0], 12, 0, 10, 5], [.33, [.265, -.355, .055], [.55, .7, 1], [-1, -.1, 0], 8, 0, 6, 2], [.41, [.06, -.40, .0], [.35, .35, 1], [-1, .08, .05], 4, 0, 1, 0], [.49, [-.17, -.395, .02], [.1, .35, 1], [-1, .1, .1], 0, 0, -2, -1], [.565, [-.375, -.33, .055], [-.1, .6, 1], [-1, .15, 0], -14, 0, -4, -1], [.635, [-.515, -.155, .075], [0, 1, .8], [-.8, .4, -.5], -18, 0, -5, 1], [.71, [-.38, .06, .14], [-.1, 1, .5], [-.4, .5, -1], 0, 0, -5, 3], [.80, [-.06, .09, .24], [0, 1, .15], [-.5, -.1, -1], 6, 0, -1, 5], [.90, [.27, .11, .13], [0, 1, .35], [-.4, -.8, -.4], 6, 0, 4, 5]],
  drop: [[0, [.47, .03, -.01], [0, 1, .5], [-.1, -1, .1], 0, 0, 3, 4], [.09, [.552, -.045, .02], [0, .2, 1], [.1, -1, 0], -6, 0, 5, 3], [.17, [.545, -.12, .04], [0, -1, .5], [.1, -1, 0], -4, 0, 4, 1], [.25, [.47, -.18, .06], [-.6, -1, .3], [-.3, -1, 0], 4, 0, 1, -1], [.33, [.33, -.285, .05], [-.9, -.9, .4], [-.7, -.7, 0], 6, 0, -2, -3], [.41, [.09, -.425, .0], [-.8, -.35, .7], [-1, -.2, 0], 5, 0, -4, -3], [.49, [-.15, -.44, .02], [-.6, .1, 1], [-1, .05, .1], 0, 0, -5, -3], [.565, [-.37, -.335, .055], [-.2, .5, 1], [-1, .15, 0], -14, 0, -5, -2], [.635, [-.515, -.155, .075], [0, 1, .8], [-.8, .4, -.5], -18, 0, -5, 0], [.71, [-.38, .06, .14], [-.1, 1, .5], [-.4, .5, -1], 0, 0, -5, 3], [.80, [-.06, .09, .24], [0, 1, .15], [-.5, -.1, -1], 6, 0, -1, 5], [.90, [.27, .11, .13], [0, 1, .35], [-.4, -.8, -.4], 6, 0, 3, 4]],
  gerade: [[0, [.47, .04, .01], [0, 1, .35], [-.2, -1, .15], 4, 0, 6, 5], [.09, [.552, -.055, .03], [0, 1, .6], [-.15, -1, 0], 2, 0, 10, 6], [.17, [.525, -.20, .05], [0, .8, 1], [-.4, -1, 0], 6, 0, 8, 4], [.25, [.42, -.375, .08], [0, .5, 1], [-.7, -.8, 0], 6, 0, 4, 1], [.33, [.235, -.505, .10], [0, .2, 1], [-1, -.4, 0], 4, 0, 1, -1], [.41, [.01, -.555, .10], [0, .1, 1], [-1, 0, 0], 2, 0, -1, -2], [.49, [-.20, -.52, .09], [0, .2, 1], [-1, .2, 0], 0, 0, -3, -2], [.565, [-.38, -.40, .08], [0, .5, 1], [-1, .3, 0], -12, 0, -4, -1], [.635, [-.515, -.17, .08], [0, 1, .8], [-.8, .4, -.5], -18, 0, -5, 1], [.71, [-.38, .06, .14], [-.1, 1, .5], [-.4, .5, -1], 0, 0, -5, 3], [.80, [-.06, .09, .24], [0, 1, .15], [-.5, -.1, -1], 6, 0, -1, 5], [.90, [.27, .11, .13], [0, 1, .35], [-.4, -.8, -.4], 6, 0, 4, 5]]
};
function buildKeys(sty, rollA) {
  let prev = { q: [1, 0, 0, 0], el: 30, pro: 90, wf: 0, wd: 0, sp: 0, se: 0 }; const ks = STY[sty].map(k => {
    const R = rootX(rollAt(k[0], rollA)).R, toB = v => M.tv(R, v); let p = { ...prev, sp: k[6], se: k[7], wf: 0, wd: 0 };
    for (let i = 0; i < 3; i++) { const X = fk(p); p = ik(V.add(X.gh, toB(k[1])), V.add(X.gh, V.add(V.mul(toB(k[1]), .5), V.mul(V.norm(toB(k[2])), .4))), p); }
    p.pro = solvePalm(p, V.norm(toB(k[3]))); p.wf = k[4]; p.wd = k[5]; prev = p; return { t: k[0], ...p };
  }); return ks;
}
// periodischer kubischer Spline
function spline(ts, ys) { const n = ts.length, h = ts.map((t, i) => (i < n - 1 ? ts[i + 1] : ts[0] + 1) - t), A = [], N = n; for (let i = 0; i < n; i++) { const r = new Float64Array(N + 1), im = (i + n - 1) % n, ip = (i + 1) % n; r[im] += h[im]; r[i] += 2 * (h[im] + h[i]); r[ip] += h[i]; r[N] = 6 * ((ys[ip] - ys[i]) / h[i] - (ys[i] - ys[im]) / h[im]); A.push(r); } for (let i = 0; i < N; i++) for (let r = i + 1; r < N; r++) { const q = A[r][i] / A[i][i]; if (q) for (let c = i; c <= N; c++) A[r][c] -= q * A[i][c]; } const m = new Float64Array(N); for (let i = N - 1; i >= 0; i--) { let s = A[i][N]; for (let c = i + 1; c < N; c++) s -= A[i][c] * m[c]; m[i] = s / A[i][i]; }
  return t => { t = t - Math.floor(t); if (t < ts[0]) t += 1; let i = n - 1; while (i > 0 && ts[i] > t) i--; const a = t - ts[i], hh = h[i], b = hh - a, ip = (i + 1) % n; return (m[i] * b * b * b + m[ip] * a * a * a) / (6 * hh) + (ys[i] / hh - m[i] * hh / 6) * b + (ys[ip] / hh - m[ip] * hh / 6) * a; }; }
/* längere Druckphase: der Ellbogen streckt am Ende weiter, die Hand bleibt länger hinten im Wasser */
const pushW = f => { f -= Math.floor(f); return sstep(.535, .64, f) * (1 - sstep(.655, .72, f)); }, pushD = (f, P) => { const w = (P && P.push || 0) * pushW(f); return { el: -30 * w, wf: -14 * w, sh: -PSH * (P && P.push || 0) * sstep(.565, .66, f - Math.floor(f)) * pushW(f) / (sstep(.535, .64, f - Math.floor(f)) || 1) }; }, PSH = +(typeof process !== 'undefined' && process.env && process.env.PSH || 5), pushQ = (q, a) => a ? Q.fromM(M.mul(M.rot([1, 0, 0], a * D2R), Q.toM(q))) : q;
function motion(keys, PP) { const gP = typeof PP === 'function' ? PP : () => PP; const ts = keys.map(k => k.t), qs = []; keys.forEach((k, i) => { let q = k.q; if (i && Q.dot(q, qs[i - 1]) < 0) q = q.map(x => -x); qs.push(q); }); // Vorzeichen über Zyklusgrenze
  const flip = Q.dot(qs[0], qs[qs.length - 1]) < 0; let f;
  if (!flip) { const s = [0, 1, 2, 3].map(c => spline(ts, qs.map(q => q[c]))); f = t => Q.norm(s.map(g => g(t))); }
  else { const n = ts.length, t2 = ts.map(t => t / 2).concat(ts.map(t => t / 2 + .5)), q2 = qs.concat(qs.map(q => q.map(x => -x))), s = [0, 1, 2, 3].map(c => spline(t2, q2.map(q => q[c]))); f = t => Q.norm(s.map(g => g((t - Math.floor(t)) / 2))); }
  const s2 = KEYS.map(k => spline(ts, keys.map(q => q[k]))); return t => { const o = { q: f(t) }; KEYS.forEach((k, i) => o[k] = s2[i](t)); const pd = pushD(t, gP()); o.el += pd.el; o.q = pushQ(o.q, pd.sh); o.wf = Math.max(-60, o.wf + pd.wf); o.el = clamp(o.el, 2, 150); o.pro = clamp(o.pro, 0, 180); return o; }; }
// ---------- Zeit, Rolle, Lage im Wasser ----------
const PUT = .10, PC = .632, PW = .022, WPH = P => P.glide || P.push, pw0 = Math.tanh(-PC / PW), pw1 = Math.tanh((1 - PC) / PW), cycT = P => 60 / P.rate + (P.glide || 0) + PUT * (P.push || 0), GC = .115, GW = .05, gl0 = Math.tanh(-GC / GW), gl1 = Math.tanh((1 - GC) / GW);
const gS = (f, P) => (f * 60 / P.rate + (P.glide || 0) * (Math.tanh((f - GC) / GW) - gl0) / (gl1 - gl0) + PUT * (P.push || 0) * (Math.tanh((f - PC) / PW) - pw0) / (pw1 - pw0)) / cycT(P); // Zugphase -> Zeitanteil: vorn vergeht zusätzliche Gleitzeit
const tOf = (f, P) => WPH(P) ? Math.floor(f) + gS(f - Math.floor(f), P) : f;
function phi(t, P) { if (!WPH(P)) return t; const n = Math.floor(t), u = t - n; let a = 0, b = 1; for (let i = 0; i < 46; i++) { const m = (a + b) / 2; if (gS(m, P) < u) a = m; else b = m; } return n + (a + b) / 2; }
const twAmp = P => Math.min(P.roll * .42, P.mBws ?? 45), rollAmp = P => P.roll * .58 + twAmp(P), cR = f => Math.cos(2 * Math.PI * (f - .24));
const rollN = (t, P) => WPH(P) ? .5 * (cR(phi(t, P)) - cR(phi(t + .5, P))) : cR(t), rollP = (t, P) => rollAmp(P) * rollN(t, P);
const softMax = (x, lim, w) => { const d = (x - lim) / w; return d < -1 ? x : d > 1 ? lim : lim - w * (1 - d) * (1 - d) / 4; }; // weiche Obergrenze
const BEATK = { 0: 0, 2: .45, 4: .8, 6: 1 };
function trim(P) { // Lage: Kopfhaltung und Beinschlag bestimmen, wie tief die Beine hängen (Annahme, siehe Info)
  const b = breathPlan(P), lift = (P.look || 0) + .3 * (P.breath !== 'off' ? (P.liftBr || 0) + b.need : 0), fx = .10 * Math.max(0, 170 - (P.mFlex ?? 180)), pitch = 1.2 + fx + 3.0 * (P.sf || 1) * (1 - Math.min(1, BEATK[P.beats ?? 6] * P.kick)) + .05 * lift; return { pitch, k: P.drag * (P.dF || 1) + 38.5 * (Math.sin(pitch * D2R) - Math.sin(1.2 * D2R)) + .02 * lift }; }
const tcache = new Map(); const keyOf = P => [P.dF, P.sf, P.mFlex, P.roll, P.mBws, P.look, P.liftBr, P.breath, P.mNeck, P.beats, P.kick, P.drag, P.glide, P.push, P.rate].join();
function trimC(P) { const k = keyOf(P); let v = tcache.get(k); if (!v) { if (tcache.size > 200) tcache.clear(); v = { ...trim(P), plan: breathPlan(P) }; tcache.set(k, v); } return v; }
const rootAt = (t, P) => rootX(rollP(t, P), trimC(P).pitch);
// ---------- Beweglichkeit ----------
const MOB0 = { mFlex: 180, mExt: 70, mIR: 90, mER: 100, mBws: 45, mNeck: 80, mAnk: 60, mHip: 20 };
function axial(u, Rq) { const c = Math.cos(30 * D2R), us = [-c, -.5, 0], ns = [.5, -c, 0], k = V.cross(us, u), sn = V.len(k), n = sn < 1e-6 ? ns : M.v(M.rot(V.mul(k, 1 / sn), Math.atan2(sn, V.dot(us, u))), ns); if (!H.f90) H.f90 = M.v(M.rot(J.ELax, -(90 * D2R - REST_EL)), V.norm(H.fv)); let f = M.v(Rq, H.f90); f = V.norm(V.mad(f, u, -V.dot(f, u))); return -Math.atan2(V.dot(V.cross(n, f), u), V.dot(n, f)) * R2D; } // Innenrotation +, 0 = Unterarm waagerecht bei 90° Abspreizung
function limits(p) { const R = Q.toM(p.q), u = M.v(R, H.u0); return { flex: Math.acos(clamp(-u[2], -1, 1)) * R2D, ext: Math.asin(clamp(u[1], -1, 1)) * R2D, ir: axial(u, R) }; }
const ENV = (k, d) => +(typeof process !== 'undefined' && process.env && process.env[k] || d), LIMW = ENV('LIMW', 8), LIMS = ENV('LIMS', .018), LN = 240;
/* Die Korrektur durch die Beweglichkeitsgrenzen wird über den Zug geglättet, damit das Gelenk am Anschlag ausläuft und nicht stehen bleibt */
const qMul4 = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]], limC = new WeakMap();
function limTab(mot, P) { const key = [P.mFlex, P.mExt, P.mIR, P.mER, P.push, P.shrug].join(); let c = limC.get(mot); if (c && c.key === key) return c.T; const R = []; let any = 0; for (let i = 0; i < LN; i++) { const p = mot(i / LN), l = limitPose(p, { ...P, shrug: 0 }).q; let q = qMul4(l, [p.q[0], -p.q[1], -p.q[2], -p.q[3]]); if (q[0] < 0) q = q.map(x => -x); const s = Math.hypot(q[1], q[2], q[3]), a = 2 * Math.atan2(s, q[0]), k = s < 1e-9 ? 2 : a / s; if (a > 1e-5) any = 1; R.push([q[1] * k, q[2] * k, q[3] * k]); }
  let T = null; if (any) { const h = Math.ceil(3 * LIMS * LN), w = []; let ws = 0; for (let j = -h; j <= h; j++) { const x = Math.exp(-.5 * (j / LN / LIMS) ** 2); w.push(x); ws += x; } T = R.map((_, i) => { const o = [0, 0, 0]; for (let j = -h; j <= h; j++) { const r = R[(i + j + LN) % LN], x = w[j + h] / ws; o[0] += x * r[0]; o[1] += x * r[1]; o[2] += x * r[2]; } return o; }); } limC.set(mot, { key, T }); return T; }
function poseAt(mot, f, P) { const p = mot(f), T = limTab(mot, P), o = P.shrug ? { ...p, se: p.se + 15 * P.shrug, sp: p.sp + 3 * P.shrug } : p; if (!T) return o; const x = (f - Math.floor(f)) * LN, i = Math.floor(x), u = x - i, g = j => T[(i + j + LN) % LN], a = g(-1), b = g(0), c = g(1), d = g(2), r = [0, 1, 2].map(k => b[k] + .5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k])))), n = Math.hypot(r[0], r[1], r[2]); if (n < 1e-9) return o; const s = Math.sin(n / 2) / n; return { ...o, q: Q.norm(qMul4([Math.cos(n / 2), r[0] * s, r[1] * s, r[2] * s], p.q)) }; }
function limitPose(p, P) { let o = p; if (P.shrug) o = { ...o, se: o.se + 15 * P.shrug, sp: o.sp + 3 * P.shrug }; const g = k => P[k] ?? MOB0[k]; if (g('mFlex') >= 180 && g('mExt') >= 70 && g('mIR') >= 90 && g('mER') >= 100) return o;
  let R = Q.toM(o.q), u = M.v(R, H.u0); const E = Math.acos(clamp(-u[2], -1, 1)) * R2D, E2 = softMax(E, g('mFlex'), LIMW); if (E2 < E - 1e-6) { const k = V.norm(V.cross(u, [0, 0, -1])); R = M.mul(M.rot(k, (E - E2) * D2R), R); u = M.v(R, H.u0); }
  const X = Math.asin(clamp(u[1], -1, 1)) * R2D, X2 = softMax(X, g('mExt'), LIMW); if (X2 < X - 1e-6) { const k = V.norm(V.cross(u, [0, -1, 0])); R = M.mul(M.rot(k, (X - X2) * D2R), R); u = M.v(R, H.u0); }
  const a = axial(u, R); let a2 = softMax(a, g('mIR'), LIMW); a2 = -softMax(-a2, g('mER'), LIMW); if (Math.abs(a - a2) > 1e-6) R = M.mul(M.rot(u, (a - a2) * D2R), R); return { ...o, q: Q.fromM(R) }; }
// ---------- Kopf und Atmung ----------
const N0 = 6, inP = f => { f -= Math.floor(f); return sstep(.50, .655, f) * sstep(.95, .79, f); }; // Einatmen in der ersten Hälfte der Rückholphase des Arms auf der Atemseite
const headR = (e, W, p) => xf(W, xf(neckHead(e)[1], p));
function breathPlan(P) { // wie weit muss der Kopf drehen, damit der Mund im Wellental frei wird?
  const amp = rollAmp(P), ro = -amp * .97, W = rootX(ro, 1.5 + .06 * (P.liftBr || 0)), mx = P.mNeck ?? 80, yT = -.06, y = (turn, tilt, ext) => headR({ neck: N0 - ext, headturn: turn, headtilt: -tilt }, W, J.MOUTH)[1];
  const lb = (P.look || 0) + (P.liftBr || 0); let tu = 0, ti = 0, ex = 0; const need = Math.min(mx, 135 - amp, Math.max(12, 95 - 1.9 * (P.liftBr || 0))), tM = (P.liftBr || 0) > 12 ? 4 : 18, eM = Math.max(0, 74 - lb); /* wer den Kopf hebt, dreht ihn weniger */ for (tu = 0; tu < need && y(-tu, 0, lb) < yT; tu += 1); for (; ti < tM && y(-tu, ti, lb) < yT; ti += 1); for (; ex < Math.min(eM, 45) && y(-tu, ti, lb + ex) < yT; ex += 1); return { turn: tu, tilt: ti, need: ex, world: tu - ro, y: y(-tu, ti, lb + ex), free: y(-tu, ti, lb + ex) >= yT }; }
const breathFlags = (mode, c) => mode === 'off' ? [0, 0] : mode === 'R2' ? [1, 0] : mode === 'L2' ? [0, 1] : mode === '4' ? [c % 2 ? 0 : 1, 0] : [c % 3 === 0 ? 1 : 0, c % 3 === 2 ? 1 : 0]; // 3er: rechts, Pause, links
function headPose(t, P, fl) { const r = rollP(t, P), B = trimC(P).plan, mx = P.mNeck ?? 80, a = fl[0] ? inP(phi(t, P)) : 0, b = fl[1] ? inP(phi(t + .5, P)) : 0, q = 1 - Math.min(1, a + b); return { headturn: q * clamp(-.88 * r, -mx, mx) + a * clamp(-B.world - r, -mx, mx) + b * clamp(B.world - r, -mx, mx), headtilt: B.tilt * (b - a), neck: N0 - (P.look || 0) - ((P.liftBr || 0) + B.need) * (a + b) }; }
// ---------- Beinschlag aus der Hüfte ----------
function legWave(t, P, left) { const B = P.beats ?? 6, k = B ? P.kick : 0, f = Math.max(1, B / 2), T = cycT(P), Tk = T / f, Ta = Math.min(Tk, .60); let u = f * (left ? (B === 4 ? t - .25 : t) : t - .5); u -= Math.round(u); const st = Tk / Ta; u = clamp(u * st, -.5, .5);
  const pause = sstep(1, 1.35, st), env = 1 - pause * (1 - Math.cos(Math.PI * u) ** 2), g = Math.pow(.5 + .5 * Math.cos(2 * Math.PI * (u + .17)), 1.6), ks = Math.sqrt(k), an = P.mAnk ?? 60;
  let hip = 2 + env * 5.6 * k * Math.sin(2 * Math.PI * u); hip = -softMax(-hip, P.mHip ?? 20, 3); return { hip, knee: 4 + env * 21 * ks * g, ankle: an - 4 - env * 13 * Math.min(1, ks) * (.5 - .5 * Math.cos(2 * Math.PI * u)), u: B ? u : 0, on: env * k }; }
function bodyExtra(t, P, o) { const L = o && o.L, w = legWave(t, P, L), h = headPose(t, P, (o && o.br) || [0, 0]), s = L ? -1 : 1; return { twist: -twAmp(P) * rollN(t, P) * s, neck: h.neck, headturn: h.headturn * s, headtilt: h.headtilt * s, hip: w.hip, knee: w.knee, ankle: w.ankle, add: 3, ir: 2, fin: 11, toe: 8 }; }
// ---------- Ganzer Zyklus ----------
const NF = 72;
/* o.L: linke Körperhälfte, im gespiegelten System gerechnet; o.br: [Atmung rechts, links] */
function kin(mot, t, P, o) { const ta = o && o.L ? t + .5 : t, p = poseAt(mot, phi(ta, P), P), X = fk(p, bodyExtra(t, P, o)); X.W = rootAt(ta, P); X.pose = p; return X; }
let LST = null; const LEGQ = .6; // Abgleich: nachgiebiger Fuß, Luft und gegenseitiger Nachlauf; so liefern die Beine beim 6er-Beinschlag gut ein Zehntel des Vortriebs
function legStrips() { if (LST) return LST; const S = [], mk = (B, a, b, n, r0, r1, m) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n; S.push({ B: BI[B], p: V.lerp(a, b, t), ax: V.norm(V.sub(b, a)), L: V.len(V.sub(b, a)) / n, r: r0 + (r1 - r0) * t, m: m / n, rho: B === 'femur' ? 1050 : 1080, type: 'cyl' }); } }; // Massen: de Leva 1996, 72 kg
  mk('femur', J.HIP, J.KN, 5, .080, .054, 9.6); mk('tibia', J.KN, J.AN, 5, .054, .035, 3.1); const h = [J.AN[0], J.AN[1] + .02, J.MT[2] + .02]; [[.15, .075, .08], [.5, .09, .085], [.84, .085, .08]].forEach(([q, w, L]) => S.push({ B: BI.foot, p: V.lerp(h, J.TIPF, q), n: H.footn, ax: H.footd, A: w * L, m: 1.0 / 3, rho: 1090, type: 'plate', w, L }));
  S.forEach(s => { s.q = LEGQ; s.vol = s.m / s.rho; s.ma = s.type === 'cyl' ? RHO * Math.PI * s.r * s.r * s.L * .9 : RHO * Math.PI / 4 * s.w * s.w * s.L * .75; }); return LST = S; }
const wp = (X, s) => xf(X.W, xf(X[s.B], s.p));
function tri(mot, t, P, o) { const h = .004; return [kin(mot, t - h, P, o), kin(mot, t, P, o), kin(mot, t + h, P, o), h * cycT(P)]; }
function strF(K, S, P, U, hand) { const [A, B, C, dt] = K, out = []; for (const s of S) { const a = wp(A, s), b = wp(B, s), c = wp(C, s), v = V.add(V.mul(V.sub(c, a), 1 / (2 * dt)), [U, 0, 0]), ac = V.mul(V.add(V.sub(c, b), V.sub(a, b)), 1 / (dt * dt)), r = s.type === 'cyl' ? s.r : .02, sub = sstep(r, -r, b[1]), hy = hydro(s, M.mul(B.W.R, B[s.B].R), v, ac, sub, hand); if (s.q) hy.F = V.mul(hy.F, s.q); out.push({ s, p: b, v, a: ac, sub, F: hy.F, n: hy.n, tot: V.add(V.add(hy.F, [0, -s.m * G + RHO * s.vol * G * sub, 0]), V.mul(ac, -s.m)) }); } return out; }
function extForces(mot, t, P, U, o) { const K = tri(mot, t, P, o); return { X: K[1], f: strF(K, strips(), P, U, P.hand), g: strF(K, legStrips(), P, U, 1) }; }
function speed(mot, P, out) { // Tempo, bei dem Vortrieb und Widerstand im Mittel gleich sind
  const n = 36, K = []; for (let i = 0; i < n; i++) K.push(tri(mot, i / n, P)); const P0 = { ...P, beats: 0 }, K0 = []; if (P.beats !== 0) for (let i = 0; i < 6; i++) { const q = tri(mot, i / 6, P); const X = q.slice(0, 3).map(x => { const Y = fk(x.pose, { ...bodyExtra(i / 6, P0), twist: 0 }); Y.W = q[1].W; return Y; }); K0.push([...X, q[3]]); }
  const sum = (Ks, S, U, h) => { let s = 0; for (const k of Ks) for (const f of strF(k, S, P, U, h)) s += f.F[0]; return 2 * s / Ks.length; }, kd = trimC(P).k, arm = U => sum(K, strips(), U, P.hand), leg = U => K0.length ? sum(K, legStrips(), U, 1) - sum(K0, legStrips(), U, 1) : 0;
  let a = .3, b = 2.6; if (P.speed > 0) a = b = P.speed; else for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (arm(m) + leg(m) > kd * m * m) a = m; else b = m; } const U = (a + b) / 2; if (out) { out.arm = arm(U); out.leg = leg(U); out.k = kd; } return U; }
const GL = { ap: .45, si: .62 };
function frame(mot, t, P, U, st, it, o) {
  const e = extForces(mot, t, P, U, o), X = e.X, L = new Float64Array(BUN.length);
  BUN.forEach((b, i) => L[i] = band(b, X, st.m[i], it));
  return { X, ext: e.f, leg: e.g, L };
}
function calib(b, Lmin, Lmax, Lrest) { // optimale Faserlänge aus Literatur, Sehnen-Ruhelänge aus Bewegungsumfang
  let lo = b.lo; const exc = Lmax - Lmin; if (exc / lo > .85) lo = exc / .85; const ca = 1, mid = (Lmax + Lmin) / 2; let c = 1.0; let lts = mid - c * lo; if (lts < .002) { lts = .002; lo = clamp(Lmax / 1.3, .55 * b.lo, lo); } b.lo2 = lo; b.lts = lts; }
function muscles(fr, P, vel) { // Optimierung für einen Zeitpunkt; vel: dL/dt je Bündel
  const X = fr.X, dd = dofs(X), RB = X.W.R, n = NA, tone = armTone(P), cols = [], cost = [], ub = [], b = new Float64Array(12 + 8), relax = new Float64Array(20), info = [];
  const Wi = p => xinv(X.W, p), Vi = f => M.tv(RB, f); let ghE = [0, 0, 0];
  for (const f of fr.ext) { const col = new Float64Array(12), lv = level(f.s.B); const ff = Vi(f.tot); addGen(col, dd, lv, Wi(f.p), ff); for (let k = 0; k < 12; k++) b[k] -= col[k]; ghE = V.add(ghE, ff); }
  fr.need = Array.from(b.subarray(0, 12)).map(x => x);
  const Rs = X[BI.scap].R, gn = M.v(Rs, J.GLn), gs = M.v(Rs, J.GLsi), ga = M.v(Rs, J.GLap), dir = []; for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; dir.push(V.add(V.mul(gs, Math.cos(a)), V.mul(ga, Math.sin(a)))); } const lim = dir.map((d, j) => { const a = j * Math.PI / 4; return 1 / Math.hypot(Math.cos(a) / GL.si, Math.sin(a) / GL.ap); });
  const ine = f => dir.map((d, j) => (V.dot(f, d) / lim[j] + V.dot(f, gn)) / 100); // Kraft auf Humerus: soll in die Pfanne zeigen (-gn)
  const sc = [1, 1, 1, 1, 1, 1, 1, 1, 1, 8, 2.5, 2.5];
  for (let i = 0; i < NA; i++) { const m = BUN[i]; const mc = muscleCol(m, (band(m, X, fr.st.m[i], 2), fr.st.m[i]), dd), F0 = m.F0 * P.str, l = clamp((fr.L[i] - m.lts) / m.lo2, .4, 1.8), v = vel[i] / m.lo2 / 10, act = fl(l) * fv(v), pas = Math.min(fp(l), .6) * .5, cap = Math.max(F0 * act, F0 * .05); const c = new Float64Array(20); for (let k = 0; k < 12; k++) c[k] = mc.col[k] * cap; const g = ine(mc.gh); for (let j = 0; j < 8; j++) c[12 + j] = g[j] * cap; const a0 = tone[i] || 0; for (let k = 0; k < 12; k++) b[k] -= mc.col[k] * (F0 * pas + a0 * cap); info.push({ F0, l, v: vel[i], cap, pas: F0 * pas, act, col: mc.col, gh: mc.gh, a0 }); cols.push(c); cost.push(1); ub.push(1 - a0); }
  const gE = ine(ghE); for (let j = 0; j < 8; j++) { b[12 + j] = -gE[j]; info.forEach(q => { b[12 + j] -= ine(q.gh)[j] * (q.pas + q.a0 * q.cap); }); }
  // Brustkorb-Kontakt der Skapula (nur Druck), Druck an Margo medialis und Angulus inferior
  for (const nm of ['TS', 'AI']) { const p = xf(X[BI.scap], J[nm]), c = new Float64Array(20), col = new Float64Array(12); addGen(col, dd, 2, p, nEll(p)); for (let k = 0; k < 12; k++) c[k] = col[k] * 1500; cols.push(c); cost.push(.05); ub.push(1); }
  for (let k = 2; k < 5; k++) for (const sg of [-1, 1]) { const c = new Float64Array(20); c[k] = sg * 12; cols.push(c); cost.push(.5); ub.push(1); } // Bandapparat AC/CC, max. 12 Nm
  for (let j = 0; j < 8; j++) { const c = new Float64Array(20); c[12 + j] = 1; cols.push(c); cost.push(.0004); ub.push(1e4); }
  for (let k = 0; k < 12; k++) relax[k] = (k < 5 ? 2.5 : sc[k] * .6) ** 2 / 4 * .2; for (let j = 0; j < 8; j++) relax[12 + j] = .25;
  const s = solveQP(cols, cost, ub, b, relax, fr.y, n); fr.y = s.y; const nn = BUN.length, a = new Float64Array(nn), F = new Float64Array(nn), role = new Uint8Array(nn), fiber = new Float64Array(nn), ts = new Float64Array(nn); let ghF = ghE.slice(); const res = new Float64Array(12);
  for (let i = 0; i < n; i++) { const q = info[i]; a[i] = s.x[i] + q.a0; F[i] = a[i] * q.cap + q.pas; fiber[i] = q.l; ts[i] = tendStrain(F[i] / q.F0); ghF = V.mad(ghF, q.gh, F[i]); const rv = q.v / BUN[i].lo2; role[i] = roleOf(a[i], q.l, rv); }
  fr.qp = [s.it, s.gn]; for (let k = 0; k < 12; k++) { let t = -b[k]; for (let m = 0; m < n + 8; m++) t += cols[m][k] * s.x[m]; res[k] = t; }
  Object.assign(fr, { a, F, role, fib: fiber, ts, vel, res, gh: { F: ghF, comp: -V.dot(ghF, gn), shSI: V.dot(ghF, gs), shAP: V.dot(ghF, ga) }, info, contact: [s.x[n] * 1500, s.x[n + 1] * 1500], dd }); return fr;
}
// ---------- Grundspannung (Fehlerbild hochgezogene Schultern, Rumpfspannung) ----------
const TONE = { TRAPc: .34, TRAPs: .22, LEV: .38, RHOMs: .14, PMIN: .12, DELTm: .05 }, TONEN = { SCM: .14, SEMI: .16, SPL: .16, SCAa: .12, SCAm: .12 };
let toneC = null, toneK = -1; function armTone(P) { const k = P.shrug || 0; if (toneK !== k) { toneK = k; toneC = new Float64Array(NA); if (k) for (const i in TONE) toneC[IB[i]] = TONE[i] * k; } return toneC; }
// ---------- Beine, Rumpf, Nacken: inverse Dynamik + Kraftverteilung ----------
let SYS = null; const sysOf = () => SYS || (SYS = { leg: BUN.filter(b => b.sys === 'leg').map(b => b.i), trunk: BUN.filter(b => b.sys === 'trunk').map(b => b.i), neck: BUN.filter(b => b.sys === 'neck').map(b => b.i) });
function gcol(b, st, cen, ax, lv, DLv) { const K = cen.length, col = new Float64Array(K), n = NW - 1; let ux, uy, uz, px = 0, py = 0, pz = 0; for (let i = 0; i <= n; i++) { if (i < n) { ux = st[3 * i + 3] - st[3 * i]; uy = st[3 * i + 4] - st[3 * i + 1]; uz = st[3 * i + 5] - st[3 * i + 2]; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; } else ux = uy = uz = 0; const o = b._ow[i], L = o >= 0 ? lv[o] : 0; if (L) { const f = [ux - px, uy - py, uz - pz]; for (let k = 0; k < K; k++) if (L >= DLv[k]) col[k] += V.dot(ax[k], V.cross(V.sub([st[3 * i], st[3 * i + 1], st[3 * i + 2]], cen[k]), f)); } px = ux; py = uy; pz = uz; } return col; }
const lvMap = o => { const a = new Uint8Array(NB); for (const k in o) a[BI[k]] = o[k]; return a; }; let LVL, LVT; const DLL = [1, 1, 1, 2, 3], DLT = [2, 2, 2, 1, 1, 1], EX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], MIR = [1, -1, -1];
function hill(b, L, v, P) { const F0 = b.F0 * P.str, l = clamp((L - b.lts) / b.lo2, .4, 1.8), act = fl(l) * fv(v / b.lo2 / 10); return { F0, l, cap: Math.max(F0 * act, F0 * .05), pas: F0 * Math.min(fp(l), .6) * .5, rv: v / b.lo2, v }; }
function solveG(items, b, extra, relax, y) { const K = b.length, cols = [], cost = [], ub = [], B = Float64Array.from(b); for (const q of items) { const c = new Float64Array(K); for (let k = 0; k < K; k++) { c[k] = q.col[k] * q.cap; B[k] -= q.col[k] * (q.pas + q.a0 * q.cap); } cols.push(c); cost.push(1); ub.push(1 - q.a0); } for (const [k, m, w] of extra) { if (Math.abs(m) < 1e-3) continue; const c = new Float64Array(K); c[k] = m; cols.push(c); cost.push(w); ub.push(1); } const s = solveQP(cols, cost, ub, B, relax, y, items.length); items.forEach((q, i) => { q.a = s.x[i] + q.a0; q.F = q.a * q.cap + q.pas; }); return s; }
const blank = () => { const n = BUN.length; return { a: new Float64Array(n), F: new Float64Array(n), role: new Uint8Array(n), fib: new Float64Array(n).fill(1), ts: new Float64Array(n), v: new Float64Array(n), info: [] }; };
const put1 = (o, m, q) => { o.a[m] = q.a; o.F[m] = q.F; o.fib[m] = q.l; o.ts[m] = tendStrain(q.F / q.F0); o.v[m] = q.v; o.role[m] = roleOf(q.a, q.l, q.rv); o.info[m] = { bc: q.col }; };
const movAvg = (get, set, n) => { const A = []; for (let i = 0; i < n; i++) A.push(get(i)); for (let i = 0; i < n; i++) { const a = A[(i + n - 1) % n], b = A[i], c = A[(i + 1) % n]; set(i, b.map((x, k) => .5 * x + .25 * (a[k] + c[k]))); } };
const smExt = (G, n) => { for (let q = 0; q < 2; q++) movAvg(i => G(i).flatMap(e => [...e.F, ...e.tot]), (i, x) => G(i).forEach((e, k) => { e.F = x.slice(6 * k, 6 * k + 3); e.tot = x.slice(6 * k + 3, 6 * k + 6); }), n); };
function smooth(F) { const n = F.length; for (let q = 0; q < 2; q++) movAvg(i => F[i].v, (i, x) => F[i].v = x, n); smExt(i => F[i].ext, n); smExt(i => F[i].leg, n); } // Binomialfilter (ca. 10 Hz) wie in der inversen Dynamik üblich
function legFrame(X, g, st, L, v, P, y, out, t, left) { // ein Bein, ein Zeitpunkt
  if (!LVL) LVL = lvMap({ femur: 1, tibia: 2, foot: 3, toes: 3 }); const hc = xf(X[BI.femur], J.HIP), cen = [hc, hc, hc, xf(X[BI.tibia], J.KN), xf(X[BI.foot], J.AN)], ax = [...EX, M.v(X[BI.femur].R, EX[0]), M.v(X[BI.tibia].R, EX[0])], b = new Float64Array(5);
  for (const e of g) { const p = xinv(X.W, e.p), f = M.tv(X.W.R, e.tot), lv = LVL[e.s.B]; for (let k = 0; k < 5; k++) if (lv >= DLL[k]) b[k] -= V.dot(ax[k], V.cross(V.sub(p, cen[k]), f)); }
  const it = sysOf().leg.map(m => { const B = BUN[m]; band(B, X, st[m], 3); const q = hill(B, L[m], v[m], P); q.m = m; q.a0 = .01; q.col = gcol(B, st[m], cen, ax, LVL, DLL); return q; }), w = legWave(t, P, left), kn = w.knee, an = w.ankle, mA = P.mAnk ?? 60, mH = P.mHip ?? 20;
  const ex = [[3, 70 * sstep(16, 4, kn), .02], [4, -45 * sstep(mA - 22, mA - 5, an), .02], [0, -60 * sstep(mH - 9, mH + 1, -w.hip), .02], [0, 2, .5], [0, -2, .5], [1, 4, .3], [1, -4, .3], [2, 3, .3], [2, -3, .3], [4, 1, .4], [4, -1, .4]]; // Bänder: Kniestreckung, Fußstreckung, Hüftstreckung am Anschlag
  const s = solveG(it, b, ex, [.6, .6, .3, .3, .06], y); it.forEach(q => put1(out, q.m, q)); out.need = b; return s.y; }
function legs(C, P) { const F = C.frames, n = NF, h = n / 2, ids = sysOf().leg; let y; for (let i = 0; i < n; i++) y = legFrame(F[i].X, F[i].leg, F[i].st.m, F[i].L, F[i].v, P, y, F[i], i / n, 0);
  const own = P.beats === 4 || P.beats === 0; F.forEach((f, i) => { f.side = blank(); f.side.m = F[(i + h) % n].st.m.slice(); if (!own) { const o = F[(i + h) % n]; f.side.leg = o.leg; f.side.X = o.X; ids.forEach(m => ['a', 'F', 'role', 'fib', 'ts', 'v'].forEach(k => f.side[k][m] = o[k][m])); } });
  if (own) { for (let i = 0; i < n; i++) { const f = F[i], K = tri(C.mot, i / n, P, { L: 1 }); f.side.X = K[1]; f.side.leg = strF(K, legStrips(), P, C.U, 1); f.side.Lm = new Float64Array(BUN.length); ids.forEach(m => { const a = f.side.m[m] = (i ? F[i - 1].side.m[m] : f.side.m[m]).slice(); f.side.Lm[m] = band(BUN[m], K[1], a, 24); }); } ids.forEach(m => { for (let i = 0; i < n; i++) F[i].side.v[m] = (F[(i + 1) % n].side.Lm[m] - F[(i + n - 1) % n].side.Lm[m]) / (2 * C.T / n); }); smExt(i => F[i].side.leg, n); let z; for (let i = 0; i < n; i++) z = legFrame(F[i].side.X, F[i].side.leg, F[i].side.m, F[i].side.Lm, F[i].side.v.slice(), P, z, F[i].side, i / n, 1); } }
function trunk(C, P) { if (!LVT) LVT = lvMap({ lumbar: 1, pelvis: 2, femur: 2, tibia: 2, foot: 2, toes: 2 }); const F = C.frames, n = NF, h = n / 2, ids = sysOf().trunk, tone = P.core ?? .08, tp = t => (rollAmp(P) - twAmp(P)) * D2R * rollN(t, P); let y;
  for (let i = 0; i < n; i++) { const f = F[i], g = F[(i + h) % n], b = new Float64Array(6), it = []; const cens = X => { const a = xf(X[BI.pelvis], J.L5S1), c = J.T12L1; return [a, a, a, c, c, c]; }, AX3 = [...EX, ...EX], sg = [...MIR, ...MIR];
    const ext = (X, G, s) => { const cen = cens(X); for (const e of G) { const p = xinv(X.W, e.p), q = M.tv(X.W.R, e.tot); for (let k = 0; k < 6; k++) b[k] -= [.32, .22, .45][k % 3] * (s ? sg[k] : 1) * V.dot(AX3[k], V.cross(V.sub(p, cen[k]), q)); } }; /* der Oberkörper schwingt frei mit und nimmt nur einen Teil des Moments auf */ ext(f.X, f.leg, 0); ext(f.side.X, f.side.leg, 1);
    const hh = 1 / 60, al = (tp(i / n + hh) - 2 * tp(i / n) + tp(i / n - hh)) / (hh * C.T) ** 2; b[2] += .16 * al; b[5] += .24 * al; // Drehträgheit von Becken und Beinen
    const known = (id, fr, X, s, st) => { const m = IB[id], B = BUN[m]; band(B, X, st, 1); const c = gcol(B, st, cens(X), AX3, LVT, DLT), Fm = s && B.sys === 'leg' ? f.side.F[m] : fr.F[m], wt = id === 'PSO' ? .6 : 1; /* ein Teil des Psoas setzt tiefer an */ for (let k = 0; k < 6; k++) b[k] -= (s ? sg[k] : 1) * c[k] * Fm * wt; }; for (const id of ['LATi', 'PSO']) { known(id, f, f.X, 0, f.st.m[IB[id]]); known(id, g, g.X, 1, g.st.m[IB[id]]); }
    for (const s of [0, 1]) for (const m of ids) { const B = BUN[m], fr = s ? g : f; band(B, fr.X, fr.st.m[m], 1); const q = hill(B, fr.L[m], fr.v[m], P); q.m = m; q.s = s; q.a0 = tone; q.col = gcol(B, fr.st.m[m], cens(fr.X), AX3, LVT, DLT).map((x, k) => s ? x * sg[k] : x); it.push(q); }
    const ex = []; for (let k = 0; k < 6; k++) { const m = [8, 9, 4][k % 3]; ex.push([k, m, .5], [k, -m, .5]); } /* Bandscheiben, Bänder, Bauchinnendruck, Multifidus */ const s = solveG(it, b, ex, [.5, .5, .5, .5, .5, .5], y); y = s.y; it.forEach(q => put1(q.s ? f.side : f, q.m, q)); f.trunkM = b; } }
const HM = 5.0, HV = .0047, HP = () => H.hp || (H.hp = [[0, -.055, 1.665], [0, -.155, 1.665], [0, -.150, 1.605]]); // Kopf: 5 kg, drei Kugeln
function headLoad(t, P, br, U, W, T) { const E = tt => headPose(tt, P, br), h = 1 / 90, Wd = tt => rootAt(tt, P), e = E(t), pts = HP(), dt = h * T, N = [t - h, t, t + h].map(tt => { const X = neckHead(E(tt))[1], w = Wd(tt); return pts.map(p => xf(w, xf(X, p))); }), out = []; const ext = -e.neck + N0; let subS = 0;
  pts.forEach((p, k) => { const q = N[1][k], a = V.mul(V.add(V.sub(N[0][k], q), V.sub(N[2][k], q)), 1 / (dt * dt)), sub = sstep(.075, -.075, q[1]); subS += sub / 3; out.push([q, [-(HM / 3) * a[0], -(HM / 3) * (a[1] + G) + RHO * HV / 3 * G * sub, -(HM / 3) * a[2]]]); });
  const si = Math.sin(clamp(ext, 0, 80) * D2R), D = .5 * RHO * .034 * (.10 + .75 * si * si) * U * U * subS; out.push([N[1][2], [-D, .25 * D * si, 0]]); return { f: out, sub: subS, D }; }
function neckSolve(C, P, br) { const F = C.frames, n = NF, h = n / 2, ids = sysOf().neck, R = [], shr = P.shrug || 0, TI = { neck: 1, head: 2 }; let y; const sg = [...MIR, ...MIR];
  for (let i = 0; i < n; i++) { const t = i / n, r = { R: {}, L: {} }; R.push(r); for (const s of [0, 1]) { const e = bodyExtra(t, P, { L: s, br }), nh = neckHead(e), o = r[s ? 'L' : 'R']; o.nh = nh; o.len = ids.map(m => { const B = BUN[m], g = k => k === 'neck' ? xf(nh[0], B.nodes[0]) : k === 'head' ? xf(nh[1], B.nodes[B.nodes.length - 1]) : null, a = B.b0 === 'neck' ? g('neck') : B.nodes[0], c = B.b1 === 'head' ? g('head') : B.nodes[B.nodes.length - 1]; o.seg = o.seg || []; o.seg.push([a, c]); return V.len(V.sub(c, a)); }); } }
  for (const s of ['R', 'L']) { for (let i = 0; i < n; i++) { const a = R[(i + n - 1) % n][s].len, c = R[(i + 1) % n][s].len; R[i][s].v = a.map((x, k) => (c[k] - x) / (2 * C.T / n)); } movAvg(i => R[i][s].v, (i, x) => R[i][s].v = x, n); }
  for (let i = 0; i < n; i++) { const t = i / n, f = F[i], g = F[(i + h) % n], r = R[i], c7 = J.C7T1, c0 = xf(r.R.nh[0], J.C0), cen = [c7, c7, c7, c0, c0, c0], AX3 = [...EX, ...EX], b = new Float64Array(6), it = [], W = f.X.W, hl = headLoad(t, P, br, C.U, W, C.T); r.sub = hl.sub; r.D = hl.D;
    for (const [p, q] of hl.f) { const pp = xinv(W, p), qq = M.tv(W.R, q); for (let k = 0; k < 6; k++) b[k] -= V.dot(AX3[k], V.cross(V.sub(pp, cen[k]), qq)); }
    { const e = bodyExtra(t, P, { br }), x = N0 - e.neck, tu = e.headturn, pe = .7 * (Math.exp(Math.max(0, x) / 28) - 1), pt = .35 * Math.sign(tu) * (Math.exp(Math.abs(tu) / 32) - 1); b[0] -= pe; b[3] -= pe * .7; b[2] += pt; b[5] += pt; } // passiver Widerstand der Halswirbelsäule gegen Strecken und Drehen
    r.ext = [b[0], b[3]]; const kn = (id, fr, nh, s, w) => { const m = IB[id], st = fr.st.m[m], a = xf(nh[0], BUN[m].nodes[0]), u = V.norm(V.sub([st[15], st[16], st[17]], a)), q = V.cross(V.sub(a, c7), u); for (let k = 0; k < 3; k++) b[k] -= (s ? MIR[k] : 1) * q[k] * fr.F[m] * w; }; for (const [id, w] of [['TRAPc', .2], ['LEV', .45]]) { kn(id, f, r.R.nh, 0, w); kn(id, g, r.L.nh, 1, w); }
    for (const s of [0, 1]) { const o = r[s ? 'L' : 'R']; ids.forEach((m, j) => { const B = BUN[m], q = hill(B, o.len[j], o.v[j], P), [a, c] = o.seg[j], u = V.norm(V.sub(c, a)), col = new Float64Array(6), e0 = B.b0 === 'neck', cc = s ? xf(r.L.nh[0], J.C0) : c0; const add = (p, w, dir) => { const m1 = V.cross(V.sub(p, w ? cc : c7), V.mul(u, dir)); for (let k = 0; k < 3; k++) col[(w ? 3 : 0) + k] += m1[k] * (s ? MIR[k] : 1); }; if (e0) add(a, 0, 1); else { add(c, 0, -1); add(c, 1, -1); } q.m = m; q.s = s; q.j = j; q.a0 = Math.max(.02, (TONEN[B.id] || 0) * shr); q.col = col; it.push(q); }); }
    const ex = []; for (let k = 0; k < 6; k++) ex.push([k, 1.2, .4], [k, -1.2, .4]); ex.push([0, 10, 1.2], [3, 5, 1.2], [1, 6, .5], [1, -6, .5], [2, 2.5, .6], [2, -2.5, .6], [5, 2.5, .6], [5, -2.5, .6]); /* tiefe Halsbeuger (ohne eigene Form) */ const s = solveG(it, b, ex, [.15, .15, .15, .15, .15, .15], y); y = s.y; ['R', 'L'].forEach(k => ['a', 'F', 'fib', 'ts', 'role'].forEach(z => r[k][z] = new Float64Array(ids.length))); it.forEach(q => { const o = r[q.s ? 'L' : 'R']; o.a[q.j] = q.a; o.F[q.j] = q.F; o.fib[q.j] = q.l; o.ts[q.j] = tendStrain(q.F / q.F0); o.role[q.j] = roleOf(q.a, q.l, q.rv); }); }
  for (const s of ['R', 'L']) for (const z of ['a', 'F', 'ts']) movAvg(i => R[i][s][z], (i, x) => R[i][s][z] = x, n); return R; }
const sideN = (f, br, k) => f.nk[br.join('')][k ? 'L' : 'R'];
function* cycleGen(keys, P, prev) { // in Scheiben berechenbar (yield nach jedem Teilschritt)
  const mot = motion(keys, P), sp = {}, U = speed(mot, P, sp), T = cycT(P), F = [], S = warm(mot, P); yield 0; { const br = breathFlags(P.breath || 'R2', 0), run = (i, it) => { const X = kin(mot, i / NF, P, { br }); for (let m = 0; m < NA; m++) band(BUN[m], X, S.m[m], it); }; for (let i = -2; i >= -24; i -= 2) run(i, 12); yield 0; for (let i = -23; i < 0; i++) { run(i, 22); if (i % 6 === 0) yield 0; } }
  for (let i = 0; i < NF; i++) { const st = cloneBands(S), f = frame(mot, i / NF, P, U, st, i ? 22 : 40); f.st = st; f.t = i / NF; BUN.forEach((b, k) => S.m[k] = st.m[k].slice()); F.push(f); if (i % 3 === 2) yield .4 * i / NF; }
  for (let i = 0; i < 6; i++) F[i].L = frame(mot, i / NF, P, U, F[i].st, 25).L;
  for (let i = 0; i < NF; i++) { const a = F[(i + NF - 1) % NF].L, b = F[(i + 1) % NF].L, v = new Float64Array(BUN.length); for (let m = 0; m < v.length; m++) v[m] = (b[m] - a[m]) / (2 * T / NF); F[i].v = v; }
  smooth(F);
  const C = { mot, U, T, frames: F, P: { ...P }, keys, sp, trim: trimC(P), nkMode: P.breath || 'R2' }; if (!BUN[0].lts) calibrate(C, P);
  for (let i = 0; i < NF; i++) { muscles(F[i], P, F[i].v); if (i % 3 === 2) yield .4 + .35 * i / NF; }
  legs(C, P); yield .8; trunk(C, P); yield .88; const sets = {}; for (let c = 0; c < 6; c++) { const b = breathFlags(C.nkMode, c); sets[b.join('')] = b; } if (C.nkMode === 'off') sets['00'] = [0, 0]; F.forEach(f => f.nk = {}); for (const k in sets) { const R = neckSolve(C, P, sets[k]); F.forEach((f, i) => f.nk[k] = R[i]); yield .92; }
  for (let q = 0; q < 2; q++) { for (const k of ['a', 'F', 'ts']) { movAvg(i => F[i][k], (i, x) => F[i][k] = x, NF); movAvg(i => F[i].side[k], (i, x) => F[i].side[k] = x, NF); } movAvg(i => [F[i].gh.comp], (i, x) => F[i].gh = { ...F[i].gh, comp: x[0] }, NF); } // Anspannung und Erschlaffung brauchen einige 10 ms
  F.forEach((f, i) => { const o = F[(i + NF / 2) % NF]; for (const k of ['a', 'F', 'role', 'fib', 'ts', 'v']) for (let m = 0; m < NA; m++) f.side[k][m] = o[k][m]; f.side.ligS = 0; });
  ligaments(C); summary(C); stats(C); return C;
}
function stats(C) { // Kennzahlen für Beine, Nacken, Zugüberlappung, Tempowechsel
  const F = C.frames, n = NF, h = n / 2, P = C.P, th = F.map((f, i) => f.thr + F[(i + h) % n].thr), lg = F.map(f => [f.leg, f.side.leg].reduce((s, G) => s + G.reduce((q, e) => q + e.F[0], 0), 0)), ml = lg.reduce((a, b) => a + b, 0) / n, pr = lg.map(x => x - ml + (C.sp.leg || 0)); F.forEach((f, i) => { f.legT = pr[i]; }); C.kickT = C.sp.leg; let pl = 0; F.forEach(f => { let w = 0; [f.leg, f.side.leg].forEach(G => G.forEach(e => w += -V.dot(e.F, V.sub(e.v, [C.U, 0, 0])))); pl += w / n; }); C.powL = Math.max(0, pl);
  let v = C.U; const dt = C.T / n, V1 = []; for (let c = 0; c < 8; c++) for (let i = 0; i < n; i++) { v += dt * (th[i] + pr[i] - C.trim.k * v * v) / ((P.mass || 73) + 15); if (c === 7) V1.push(v); } C.vmin = Math.min(...V1); C.vmax = Math.max(...V1); C.V1 = V1;
  const pk = Math.max(...F.map(f => f.thr)); let a = -1, b = -1; for (let i = Math.round(tOf(.12, P) * n); i < tOf(.68, P) * n; i++) if (F[i].thr > .1 * pk) { if (a < 0) a = i; b = i; } C.idc = a < 0 ? 0 : (b + 1 - a) / n - .5; C.push = [a / n, (b + 1) / n];
  C.neck = {}; const ids = sysOf().neck, ex = [IB.SEMI, IB.SPL].map(m => ids.indexOf(m)), t = [IB.TRAPc, IB.LEV]; for (const k in F[0].nk) { let m = 0, p = 0, pa = 0, mo = 0, mm = 0, ma = 0; F.forEach((f, i) => { const r = f.nk[k], g = F[(i + h) % n], s = ex.reduce((q, j) => q + r.R.F[j] + r.L.F[j], 0) + t.reduce((q, j) => q + f.F[j] + g.F[j], 0); m += s / n; p = Math.max(p, s); pa = Math.max(pa, ...ex.map(j => Math.max(r.R.a[j], r.L.a[j]))); mo = Math.max(mo, -r.ext[0]); mm += Math.max(0, -r.ext[0]) / n; ma += ex.reduce((q, j) => q + r.R.a[j] + r.L.a[j], 0) / (4 * n); }); C.neck[k] = { mean: m, peak: p, act: pa, mom: mo, momMean: mm, actMean: ma }; } }
/* Weiche Anzeige der Muskelwege: Abweichung von der Geraden zwischen den Ansätzen, im mitdrehenden Bezug, über den Zug geglättet */
const BPAR = { lumbar: 'pelvis', thorax: 'lumbar', neck: 'thorax', head: 'neck', clav: 'thorax', scap: 'thorax', hum: 'scap', ulna: 'hum', rad: 'ulna', hand: 'rad', mc1: 'hand', pp1: 'mc1', dp1: 'pp1', pp2: 'hand', mp2: 'pp2', dp2: 'mp2', pp3: 'hand', mp3: 'pp3', dp3: 'mp3', pp4: 'hand', mp4: 'pp4', dp4: 'mp4', pp5: 'hand', mp5: 'pp5', dp5: 'mp5', femur: 'pelvis', tibia: 'femur', foot: 'tibia', toes: 'foot' };
/* Drehungen entlang der Gelenkkette: so springt ein Muskel über Ellbogen und Unterarm nicht auf die andere Seite, wenn die Gesamtdrehung 180 Grad übersteigt */
function chainQ(X) { const o = new Array(NB), get = i => { if (o[i]) return o[i]; const q = Q.fromM(X[i].R), nm = MD.bodies[i].name || Object.keys(BI).find(k => BI[k] === i), p = BPAR[nm]; if (p === undefined) return o[i] = q[0] < 0 ? q.map(x => -x) : q; const a = get(BI[p]), w = Q.dot(a, q); return o[i] = w < 0 ? q.map(x => -x) : q; }; for (let i = 0; i < NB; i++) get(i); return o; }
const slerpL = (a, b, t) => { const d = clamp(Q.dot(a, b), -1, 1); if (d > .9995 || d < -.9995) return Q.slerp(a, b, t); const th = Math.acos(d), si = Math.sin(th), p = Math.sin((1 - t) * th) / si, q = Math.sin(t * th) / si; return [p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2], p * a[3] + q * b[3]]; };
function devAt(b, X, st, out, qq) { const n = NW - 1, a = xf(X[b.B0], b.nodes[0]), c = xf(X[b.B1], b.nodes[b.nodes.length - 1]), q0 = qq[b.B0], q1 = qq[b.B1]; for (let j = 1; j < n; j++) { const s = j / n, q = slerpL(q0, q1, s), d = [0, 1, 2].map(k => st[3 * j + k] - a[k] - (c[k] - a[k]) * s), r = qrot([q[0], -q[1], -q[2], -q[3]], d); out[3 * j] = r[0]; out[3 * j + 1] = r[1]; out[3 * j + 2] = r[2]; } }
function bandSoft(C) { const g = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(j => Math.exp(-.5 * (j / 1.7) ** 2)), gs = g.reduce((a, b) => a + b, 0), nk = new Set(sysOf().neck), mk = L => { const XX = C.frames.map((f, i) => kin(C.mot, i / NF, C.P, { L, br: [0, 0] })), QQ = XX.map(chainQ); return BUN.map((b, m) => { if (nk.has(m) || (!b.ob.length && !b.viaI.length)) return null; const D = C.frames.map((f, i) => { const o = new Float32Array(NW * 3); devAt(b, XX[i], (L ? f.side : f.st).m[m], o, QQ[i]); return o; }); return D.map((_, i) => { const o = new Float32Array(NW * 3); for (let j = -4; j <= 4; j++) { const r = D[(i + j + NF) % NF], w = g[j + 4] / gs; for (let k = 0; k < o.length; k++) o[k] += w * r[k]; } return o; }); }); }; return [mk(0), mk(1)]; }
function bandShow(SB, side, t, X, m) { t -= Math.floor(t); const x = t * NF, i = Math.floor(x) % NF, u = x - Math.floor(x), n = NW - 1, w = [-.5 * u + u * u - .5 * u * u * u, 1 - 2.5 * u * u + 1.5 * u * u * u, .5 * u + 2 * u * u - 1.5 * u * u * u, -.5 * u * u + .5 * u * u * u], qc = chainQ(X); const qb = B => qc[B];
  SB[side].forEach((D, k) => { const b = BUN[k]; if (sysOf().neck.includes(k)) return; const st = m[k], a = xf(X[b.B0], b.nodes[0]), c = xf(X[b.B1], b.nodes[b.nodes.length - 1]); for (let q = 0; q < 3; q++) { st[q] = a[q]; st[3 * n + q] = c[q]; } if (!D) { for (let j = 1; j < n; j++) for (let q = 0; q < 3; q++) st[3 * j + q] = a[q] + (c[q] - a[q]) * j / n; return; } const E = [-1, 0, 1, 2].map(j => D[(i + j + NF) % NF]), q0 = qb(b.B0), q1 = qb(b.B1);
    for (let j = 1; j < n; j++) { const o = 3 * j, s = j / n, d = [0, 1, 2].map(q => w[0] * E[0][o + q] + w[1] * E[1][o + q] + w[2] * E[2][o + q] + w[3] * E[3][o + q]), r = qrot(slerpL(q0, q1, s), d); for (let q = 0; q < 3; q++) st[o + q] = a[q] + (c[q] - a[q]) * s + r[q]; } for (const [j, B] of b.viaI) { const q = xf(X[B], b.nodes[j >> 1]); st[3 * j] = q[0]; st[3 * j + 1] = q[1]; st[3 * j + 2] = q[2]; } }); return m; }
function cycle(keys, P, prev) { const g = cycleGen(keys, P, prev); let r; do r = g.next(); while (!r.done); return r.value; }
// Schnellpfad: nur ein Zeitpunkt (beim Ziehen mit der Maus)
function single(mot, t, P, C, br) {
  const i = Math.round(t * NF) % NF, ref = C.frames[i], h = 1 / NF, st = cloneBands(ref.st), T = cycT(P), s2 = cloneBands(st), s3 = cloneBands(st);
  const f = frame(mot, t, P, C.U, st, 34, { br }); f.st = st; f.t = t; const A = kin(mot, t - h, P), B = kin(mot, t + h, P); f.v = new Float64Array(BUN.length); for (let m = 0; m < NA; m++) { const b = BUN[m], a = band(b, A, s2.m[m], 30), c = band(b, B, s3.m[m], 30); f.v[m] = (c - a) / (2 * h * T); }
  for (let m = 0; m < NA; m++) band(BUN[m], f.X, st.m[m], 3); f.y = ref.y; muscles(f, P, f.v); for (let m = NA; m < BUN.length; m++) { f.a[m] = ref.a[m]; f.F[m] = ref.F[m]; f.role[m] = ref.role[m]; f.fib[m] = ref.fib[m]; f.ts[m] = ref.ts[m]; f.v[m] = ref.v[m]; f.info[m] = ref.info[m]; } f.side = ref.side; f.nk = ref.nk; f.leg = ref.leg; f.ligS = new Float64Array(LIG.length); f.ligL = new Float64Array(LIG.length); LIG.forEach((l, k) => { const L = band(l, f.X, st.l[k], 25); f.ligL[k] = L; f.ligS[k] = L / l.l0 - 1; }); summary({ frames: [f], U: C.U, T, dry: 1 }); return f;
}
const RESTP = { q: [1, 0, 0, 0], el: 12.9, pro: 0, wf: 0, wd: 0, sp: 0, se: 0 };
function march(p0, p1, S, n) { for (let i = 1; i <= n; i++) { const t = i / n, p = { q: Q.slerp(p0.q, p1.q, t) }; KEYS.forEach(k => p[k] = p0[k] + (p1[k] - p0[k]) * t); const X = fk(p); BUN.forEach((b, j) => band(b, X, S.m[j], 14)); LIG.forEach((b, j) => band(b, X, S.l[j], 14)); } return S; }
const lift = a => { const R = M.rot(V.norm([-.55, .83, 0].map((x, i) => [.94, 0, 0][i] * 0 + x)), 0); return R; };
function armTo(dir, ax) { // Oberarmrichtung (Thorax) mit natürlicher Rotation
  const u = V.norm(dir), a = H.u0, c = V.cross(a, u), s = V.len(c), d = V.dot(a, u); const R = s < 1e-6 ? I3 : M.rot(V.mul(c, 1 / s), Math.atan2(s, d)); return Q.fromM(M.mul(M.rot(u, (ax || 0) * D2R), R)); }
function warm(mot, P) { const S = newBands(), p = mot(0), a = { ...RESTP, q: armTo([-.6, -.75, -.1]), el: 40, pro: 60 }; march(RESTP, a, S, 14); march(a, p, S, 14); return S; }
const ROM = () => [[[-.2, 0, -1], 0, 15, 60], [[-.3, .55, -.8], 0, 15, 90], [[-1, 0, -.1], 0, 20, 90], [[-1, 0, -.1], 60, 90, 90], [[-1, 0, -.1], -60, 90, 90], [[-.2, -1, 0], 0, 15, 90], [[-.2, -1, 0], 0, 130, 90], [[.5, -.85, 0], 0, 60, 90], [[-.3, -.1, 1], 0, 15, 90], [[-.3, -.1, 1], 0, 110, 90], [[-.2, 0, -1], 0, 130, 10], [[-.2, 0, -1], 50, 90, 90], [[-.2, 0, -1], -50, 90, 90]].map(r => ({ ...RESTP, q: armTo(r[0], r[1]), el: r[2], pro: r[3] }));
function calibrate(C, P) { const n = BUN.length, lo = new Float64Array(n).fill(9), hi = new Float64Array(n), LL = LIG.map(() => 0); const upd = L => { for (let i = 0; i < n; i++) { lo[i] = Math.min(lo[i], L[i]); hi[i] = Math.max(hi[i], L[i]); } }; C.frames.forEach(f => upd(f.L)); const S = newBands(); let p0 = RESTP; const log = []; for (const p of ROM()) { march(p0, p, S, 14); p0 = p; const X = fk(p); upd(Float64Array.from(BUN.map((b, i) => band(b, X, S.m[i], 20)))); }
  for (const wf of [-50, 0, 50]) { const p = { ...RESTP, el: 45, pro: 80, wf }; march(p0, p, S, 14); p0 = p; const X = fk(p); upd(Float64Array.from(BUN.map((b, i) => band(b, X, S.m[i], 20)))); }
    for (const e of ROMB) { const X = fk(RESTP, e), S2 = newBands(); upd(Float64Array.from(BUN.map((b, i) => i < NA ? band(b, fk(RESTP), S.m[i], 1) : band(b, X, S2.m[i], 60)))); }
  BUN.forEach((b, i) => { calib(b, lo[i], hi[i]); b.rng = [lo[i], hi[i]]; }); }
const ROMB = [{}, { hip: 100, knee: 100 }, { hip: 70, knee: 5 }, { hip: -15, knee: 0 }, { hip: -10, knee: 90 }, { hip: 0, knee: 120 }, { knee: 0, ankle: -18 }, { knee: 0, ankle: 55 }, { knee: 80, ankle: 55 }, { hip: 0, add: -25 }, { hip: 0, add: 15 }, { twist: 28 }, { twist: -28 }, { neck: 40 }, { neck: -45 }, { headturn: 70 }, { headturn: -70 }, { headtilt: 30 }, { headtilt: -30 }];
// ---------- Bänder ----------
function calLig(C) { const S = newBands(), mx = LIG.map(() => 0); let p0 = RESTP; const G = []; for (const el of [0, 45, 90, 135, 168]) for (const pl of [-20, 30, 80]) for (const ax of [-70, 0, 70]) { const e = el * D2R, a = pl * D2R; G.push({ ...RESTP, q: armTo([-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), -Math.cos(e)], ax), el: 30, pro: 90 }); } G.push({ ...RESTP, el: 5 }, { ...RESTP, el: 140 }, { ...RESTP, sp: 18, se: 12 }, { ...RESTP, sp: -18, se: 22 }, { ...RESTP, sp: 0, se: -8 }); const all = LIG.map(() => []);
  for (const p of G) { march(p0, p, S, 5); p0 = p; const X = fk(p); LIG.forEach((l, i) => { all[i].push(band(l, X, S.l[i], 20)); }); }
  if (C) { march(p0, C.mot(0), S, 14); for (const f of C.frames) LIG.forEach((l, i) => all[i].push(band(l, f.X, S.l[i], 20))); }
  LIG.forEach((l, i) => { const a = all[i].sort((x, y) => x - y); l.max = a[Math.floor(a.length * .985)]; l.l0 = Math.max(l.max / (l.grp === 'gh' ? 1.10 : 1.05), l.grp === 'gh' ? 0 : a[0]); }); }
function ligaments(C) { if (!LIG[0].l0) calLig(C); const S = warm(C.mot, C.P); C.frames.forEach((f, i) => { f.ligS = new Float64Array(LIG.length); f.ligL = new Float64Array(LIG.length); LIG.forEach((l, k) => { const L = band(l, f.X, S.l[k], i ? 14 : 30); f.ligL[k] = L; f.ligS[k] = L / l.l0 - 1; f.st.l[k] = S.l[k].slice(); }); }); }
function forearmAngle(X) { const f = V.norm(M.v(X.W.R, V.sub(X.wr, X.elb))); return Math.asin(clamp(-f[1], -1, 1)) * R2D; }
function summary(C) { const F = C.frames, n = F.length; let th = 0, pk = 0, pow = 0, pu = 0; const px = [], py = []; F.forEach(f => { const s = f.ext.reduce((a, e) => V.add(a, e.F), [0, 0, 0]); f.Fh = s; f.thr = s[0]; px.push(s[0]); th += s[0] / n; pk = Math.max(pk, s[0]); let w = 0; f.ext.forEach(e => w += -V.dot(e.F, V.sub(e.v, [C.U, 0, 0]))); f.Pw = w; pow += Math.max(0, w) / n; f.ang = forearmAngle(f.X); f.elbH = xf(f.X.W, f.X.elb)[1] - xf(f.X.W, f.X.wr)[1]; });
  C.thrust = th; C.peak = pk; C.power = pow; C.eff = th > 0 ? clamp(th * C.U / pow, 0, 1) : 0; C.dps = C.U * C.T; // EVF-Zeitpunkt: Unterarm >= 65° im Wasser
  C.evf = null; for (let i = Math.floor(n * .1); i < n * .6; i++) if (F[i].ang >= 65) { const X = F[i].X, u = V.norm(M.v(X.W.R, V.sub(X.elb, X.gh))); C.evf = { t: i / n, sh: Math.acos(clamp(u[0], -1, 1)) * R2D, hx: xf(X.W, X.elb)[0] - xf(X.W, X.gh)[0] }; break; } }
// ---------- Matrizen für das Rendering: Knochen + Muskelpfad-Knoten ----------
const NN = 9; let RST = null;
const minrot = (a, b) => { const c = V.cross(a, b), d = V.dot(a, b); return d < -.9999 ? [0, 1, 0, 0] : Q.norm([1 + d, c[0], c[1], c[2]]); };
const qmul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const qrot = (q, v) => { const u = [q[1], q[2], q[3]], t = V.mul(V.cross(u, v), 2); return V.add(V.add(v, V.mul(t, q[0])), V.cross(u, t)); };
function sampleNodes(b, st, fr) { // Knotenpositionen + Tangenten; Anteile je Abschnitt zwischen Fixpunkten
  const fx = [0, ...b.viaI.map(v => v[0]), NW - 1], tn = b.tn, P = [], T = [], cum = [0]; for (let i = 1; i < NW; i++) cum.push(cum[i - 1] + Math.hypot(st[3 * i] - st[3 * i - 3], st[3 * i + 1] - st[3 * i - 2], st[3 * i + 2] - st[3 * i - 1]));
  const at = s => { let i = 0; while (i < NW - 2 && cum[i + 1] < s) i++; const d = cum[i + 1] - cum[i] || 1, f = clamp((s - cum[i]) / d, 0, 1), a = 3 * i; return [st[a] + (st[a + 3] - st[a]) * f, st[a + 1] + (st[a + 4] - st[a + 1]) * f, st[a + 2] + (st[a + 5] - st[a + 2]) * f]; };
  const frac = fr || (() => { const o = []; for (let j = 0; j < NN; j++) { let s = 0; while (s < fx.length - 2 && j * 2 > fx[s + 1]) s++; const t0 = tn[fx[s] >> 1], t1 = tn[fx[s + 1] >> 1]; o.push([s, clamp((tn[j] - t0) / (t1 - t0 || 1), 0, 1)]); } return o; })();
  const e = cum[NW - 1] * .035; for (let j = 0; j < NN; j++) { const [s, f] = frac[j], a = cum[fx[s]], c = cum[fx[s + 1]], q = a + (c - a) * f; P.push(at(q)); T.push(V.norm(V.sub(at(Math.min(cum[NW - 1], q + e)), at(Math.max(0, q - e))))); } return { P, T, L: cum[NW - 1], frac };
}
function restNodes() { const S = newBands(), X = fk(RESTP); RST = BUN.map((b, i) => { band(b, X, S.m[i], 120); return sampleNodes(b, S.m[i]); }); }
function matrices(X, stm, out, info) { // out: Float32Array((NB+BUN*NN)*16): 3 Zeilen 3x4 + Infozeile
  if (!RST) restNodes(); const W = X.W; const put = (k, m, t, a, r, l, f) => { const o = k * 16; out[o] = m[0]; out[o + 1] = m[1]; out[o + 2] = m[2]; out[o + 3] = t[0]; out[o + 4] = m[3]; out[o + 5] = m[4]; out[o + 6] = m[5]; out[o + 7] = t[1]; out[o + 8] = m[6]; out[o + 9] = m[7]; out[o + 10] = m[8]; out[o + 11] = t[2]; out[o + 12] = a; out[o + 13] = r; out[o + 14] = l; out[o + 15] = f; };
  const qb = chainQ(X); for (let i = 0; i < NB; i++) { const m = mulX(W, X[i]); put(i, m.R, m.t, -1, 0, 1, 0); }
  BUN.forEach((b, i) => {
    const r = RST[i], c = sampleNodes(b, stm[i], r.frac), q0 = qb[b.B0] || (qb[b.B0] = Q.fromM(X[b.B0].R)), q1 = qb[b.B1] || (qb[b.B1] = Q.fromM(X[b.B1].R)), kk = clamp(Math.sqrt(r.L / c.L), .72, 1.32), A = info ? info(i) : [0, 0, 1, 0];
    for (let j = 0; j < NN; j++) {
      const t = b.tn[j], s = sstep(0, .34, t) * sstep(1, .72, t), qm = slerpL(q0, q1, sstep(.1, .9, t)), tt = qrot(qm, r.T[j]), qw = qmul(minrot(tt, c.T[j]), qm), q = Q.slerp(t < .5 ? q0 : q1, qw, s), R = Q.toM(q), k = 1 + (kk - 1) * s, a = r.T[j], S = [k + (1 - k) * a[0] * a[0], (1 - k) * a[0] * a[1], (1 - k) * a[0] * a[2], (1 - k) * a[0] * a[1], k + (1 - k) * a[1] * a[1], (1 - k) * a[1] * a[2], (1 - k) * a[0] * a[2], (1 - k) * a[1] * a[2], k + (1 - k) * a[2] * a[2]];
      const Rw = M.mul(W.R, M.mul(R, S)), p = xf(W, c.P[j]), t0 = V.sub(p, M.v(Rw, r.P[j])); put(NB + i * NN + j, Rw, t0, A[0], A[1], A[2], A[3]);
    }
  }); return out;
}
const API = { chainQ, bandSoft, bandShow, poseAt, pushD, pushW, pushQ, neckHead, headPose, breathPlan, rollP, rootAt, cycT, phi, tOf, limitPose, limits, breathFlags, legWave, sideN, trimC, axial, twAmp, rollAmp, get SYS() { return sysOf(); }, get NA() { return NA; }, get IB() { return IB; }, matrices, NN, V, M, Q, clamp, sstep, init, fk, ik, xf, xinv, mulX, rootX, rollAt, band, newBands, cloneBands, muscleCol, dofs, cycleGen, single, tendStrain, buildKeys, motion, cycle, extForces, frame, muscles, strips, spline, march, armTo, solvePalm, RESTP, NF, NW, PHI, KEYS, DOF, X0, girdle, nEll, sdEll, forearmAngle, ligaments, summary, kin, speed, hydro, STY, bodyExtra, legStrips, level, get BI() { return BI; }, get J() { return J; }, get BUN() { return BUN; }, get LIG() { return LIG; }, get MD() { return MD; }, D2R, R2D, RHO, H };
if (typeof module !== 'undefined') module.exports = API; else root.SW = API;
})(this);
