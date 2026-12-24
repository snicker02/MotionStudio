// Motion Studio — the ready-made looks, changed copies (Evolve, More like this) and brand-new ones (Surprise me).
// A look is { P, depth, pins }: settings, which depth map it makes from the photo ('' keeps the one you painted), pins.
// MIT License, Copyright (c) 2026 Brad Stefanov (snicker02)
const still = { nAmp: 0, wAmp: 0, camPattern: 0 };
export const LOOKS = [
  ['Movement', [
    ['Gentle drift', 'radial', {}],
    ['Rippling water', '', { nAmp: 0.006, wAmp: 0.006, wAngle: 90, wFreq: 9, wCycles: 2, camPattern: 0 }],
    ['Camera sway', 'luma', { ...still, camPattern: 4, camAmt: 0.045, overscan: 1.1 }],
    ['Slow pan', 'vertical', { ...still, camPattern: 2, camAmt: 0.06, overscan: 1.12 }],
    ['Flag in the wind', '', { ...still, wAmp: 0.018, wFreq: 2.6, wCycles: 2, wAngle: 20, overscan: 1.08 }],
    ['Pond ripple', '', { ...still, wAmp: 0.011, wMode: 1, wFreq: 11, wCycles: 4, wFall: 1.2 }],
    ['Heat haze', '', { ...still, nAmp: 0.006, nScale: 10, nSpeed: 0.9, wAmp: 0.002, wAngle: 90, wFreq: 16, wCycles: 4 }],
  ]],
  ['Weather', [
    ['Snowfall', 'radial', { ptOn: true, ptType: 1, ptDensity: 12, ptSize: 0.07, ptSpeed: 0.3, nAmp: 0.004, wAmp: 0, camAmt: 0.02 }],
    ['Blizzard', 'radial', { ptOn: true, ptType: 1, ptDensity: 26, ptSize: 0.06, ptSpeed: 0.9, fgOn: true, fgOpacity: 0.35, fgSpeed: 0.2, fgHeight: 0.6, fgColor: [0.9, 0.93, 1], nAmp: 0.005, wAmp: 0 }],
    ['Rainy night', '', { ptOn: true, ptType: 2, ptDensity: 22, ptSize: 0.05, ptSpeed: 0.8, ptOpacity: 0.55, fgOn: true, fgOpacity: 0.3, nAmp: 0.008 }],
    ['Morning fog', 'vertical', { fgOn: true, fgOpacity: 0.55, fgScale: 2.4, fgSpeed: 0.08, fgHeight: 1.4, camPattern: 2, camAmt: 0.03, nAmp: 0.004, wAmp: 0 }],
    ['Underwater', 'radial', { nAmp: 0.008, wAmp: 0.004, dWarpAmt: 0.03, dWarpScale: 1.6, ryOn: true, ryIntensity: 0.5, ryY: 1, ryCount: 10, ryColor: [0.55, 0.85, 1], fgOn: true, fgOpacity: 0.35, fgHeight: 0.4, fgColor: [0.1, 0.35, 0.5], ptOn: true, ptType: 0, ptOpacity: 0.4, ptColor: [0.7, 0.95, 1] }],
  ]],
  ['Light', [
    ['Sun rays', 'radial', { ryOn: true, ryIntensity: 0.7, ryCount: 16, rySpeed: 0.25, ptOn: true, ptType: 0, ptOpacity: 0.5 }],
    ['Golden dust', 'radial', { ...still, camPattern: 1, camAmt: 0.02, ryOn: true, ryIntensity: 0.35, ryX: 0.15, ryY: 1, ryColor: [1, 0.8, 0.45], ptOn: true, ptType: 0, ptDensity: 18, ptSize: 0.05, ptSpeed: 0.2, ptColor: [1, 0.85, 0.5] }],
    ['Fireflies', 'radial', { ...still, camPattern: 1, camAmt: 0.015, ptOn: true, ptType: 0, ptDensity: 7, ptSize: 0.09, ptSpeed: 0.25, ptOpacity: 1, ptColor: [0.8, 1, 0.35] }],
    ['Campfire embers', '', { ptOn: true, ptType: 3, ptDensity: 16, ptSize: 0.05, ptSpeed: 0.5, dWarpAmt: 0.02, dWarpScale: 3 }],
    ['Moving light', 'luma', { ...still, litOn: true, litBevel: 1.6, litSpecular: 0.7, litOrbitRad: 0.6, nAmp: 0.004 }],
    ['Candlelight', 'luma', { ...still, litOn: true, litBevel: 1.2, litSpecular: 0.5, litOrbitRad: 0.25, litHeight: 0.35, litColor: [1, 0.72, 0.4] }],
  ]],
  ['Strange', [
    ['Dream swirl', '', { nAmp: 0.004, wAmp: 0, dWarpAmt: 0.05, dWarpScale: 2.2, vortexAmt: 1.2, vortexRad: 0.45 }],
    ['Whirlpool', '', { ...still, wAmp: 0.014, wMode: 2, wFreq: 7, wCycles: 2, vortexAmt: 2, vortexRad: 0.6, overscan: 1.12 }],
    ['Melting', '', { ...still, nAmp: 0.022, nScale: 1.8, nSpeed: 0.2, dWarpAmt: 0.05, dWarpScale: 1.2, overscan: 1.14 }],
    ['VHS memory', '', { glOn: true, glRGB: 0.004, glBlockAmt: 0.12, glScan: 0.18, glNoise: 0.07, nAmp: 0.006 }],
    ['Broken signal', '', { ...still, glOn: true, glRGB: 0.012, glRGBJit: 1.4, glBlockAmt: 0.35, glBlockCount: 26, glBlockShift: 0.14, glJitter: 0.012, glScan: 0.12, glNoise: 0.1 }],
    ['Old film', '', { ...still, glOn: true, glRGB: 0, glRGBJit: 0, glBlockAmt: 0, glScan: 0, glJitter: 0.001, glNoise: 0.16, ptOn: true, ptType: 0, ptDensity: 20, ptSize: 0.02, ptSpeed: 1.4, ptOpacity: 0.5 }],
  ]],
];

const R = Math.random, rand = (a, b) => a + (b - a) * R(), chance = (p) => R() < p, any = (a) => a[Math.floor(R() * a.length)], int = (a, b) => Math.floor(rand(a, b + 1)), g = () => R() + R() + R() - 1.5;
// what each part of the motion is made of: [setting, low, high, step]; a part only counts while it is on
const PARTS = [
  [(P) => P.nAmp > 0, [['nAmp', 0.002, 0.03, 0.001], ['nScale', 0.8, 12, 0.1], ['nSpeed', 0.05, 1.2, 0.01]]],
  [(P) => P.wAmp > 0, [['wAmp', 0.002, 0.03, 0.001], ['wFreq', 1, 18, 0.1], ['wCycles', 1, 5, 1], ['wAngle', 0, 360, 1], ['wCX', 0.15, 0.85, 0.005], ['wCY', 0.15, 0.85, 0.005]]],
  [(P) => P.dWarpAmt > 0, [['dWarpAmt', 0.006, 0.08, 0.002], ['dWarpScale', 0.8, 5, 0.1]]],
  [(P) => P.vortexAmt > 0, [['vortexAmt', 0.3, 3, 0.05], ['vortexRad', 0.15, 0.8, 0.01]]],
  [(P) => P.camPattern > 0, [['camAmt', 0.01, 0.08, 0.001], ['camCycles', 1, 3, 1]]],
  [(P) => P.litOn, [['litBevel', 0.4, 2.6, 0.01], ['litSpecular', 0.2, 1.4, 0.05], ['litOrbitRad', 0.1, 1, 0.02], ['litHeight', 0.2, 0.9, 0.02]]],
  [(P) => P.ptOn, [['ptDensity', 5, 32, 1], ['ptSize', 0.02, 0.13, 0.005], ['ptSpeed', 0.1, 1.3, 0.01], ['ptOpacity', 0.35, 1, 0.01]]],
  [(P) => P.fgOn, [['fgOpacity', 0.15, 0.7, 0.01], ['fgScale', 1, 6, 0.1], ['fgSpeed', 0.02, 0.3, 0.005], ['fgHeight', 0, 4, 0.1]]],
  [(P) => P.ryOn, [['ryIntensity', 0.2, 1.1, 0.01], ['ryCount', 5, 36, 1], ['rySpeed', 0.05, 0.8, 0.01], ['ryX', 0, 1, 0.005], ['ryY', 0.5, 1, 0.005], ['ryFalloff', 1, 4, 0.05]]],
  [(P) => P.glOn, [['glRGB', 0, 0.016, 0.001], ['glBlockAmt', 0, 0.45, 0.01], ['glBlockCount', 6, 40, 1], ['glBlockShift', 0.02, 0.2, 0.005], ['glJitter', 0, 0.016, 0.001], ['glScan', 0, 0.4, 0.01], ['glNoise', 0, 0.2, 0.01]]],
];
const tint = (c, k) => c.map((v) => +Math.min(1, Math.max(0.05, v + g() * 0.35 * k)).toFixed(3));
const KINDS = ['radial', 'luma', 'detail', 'vertical', 'horizon'];

/** A copy of a look changed by about k (0.1 a touch, 1 a lot) */
export function breed(look, k) {
  const l = JSON.parse(JSON.stringify(look)), P = l.P; let n = 0;
  for (const [on, list] of PARTS) {
    if (!on(P)) continue;
    for (const [key, lo, hi, step] of list) {
      if (!chance(0.6)) continue;
      let v = P[key] + g() * (hi - lo) * 0.3 * k; if (step >= 1 && Math.round(v) === P[key]) v += chance(0.5) ? step : -step;
      v = +(Math.round(Math.min(hi, Math.max(lo, v)) / step) * step).toFixed(4); if (v !== P[key]) { P[key] = v; n++; }
    }
  }
  if (P.wAmp > 0 && chance(0.25 * k)) P.wMode = int(0, 2);
  if (P.camPattern > 0 && chance(0.35 * k)) P.camPattern = int(1, 4);
  for (const [on, key] of [['ptOn', 'ptColor'], ['fgOn', 'fgColor'], ['ryOn', 'ryColor'], ['litOn', 'litColor']]) if (P[on] && chance(0.4)) P[key] = tint(P[key], k);
  if (P.ptOn && chance(0.2 * k)) P.ptType = int(0, 3);
  if (chance(0.45 * k) || !n) {   // something joins in or leaves
    const key = any(['ptOn', 'fgOn', 'ryOn', 'nAmp', 'wAmp', 'dWarpAmt', 'camPattern']);
    if (key.endsWith('On')) P[key] = !P[key]; else P[key] = P[key] ? 0 : { nAmp: 0.008, wAmp: 0.007, dWarpAmt: 0.02, camPattern: int(1, 4) }[key];
  }
  if ((P.camPattern > 0 || P.litOn) && (l.depth === 'flat' || (l.depth && chance(0.25 * k)))) l.depth = any(KINDS);
  P.seed = int(1, 999); return finish(l);
}

/** A brand-new look over the defaults given; depth: the map in use now ('' if painted by hand, which is kept) */
export function surprise(base, depth) {
  const P = Object.assign(JSON.parse(JSON.stringify(base)), still, { seed: int(1, 999) }), main = any(['noise', 'wave', 'ripple', 'swirl', 'warp', 'camera', 'camera', 'light', 'weather', 'weather', 'glitch']);
  if (main === 'noise') Object.assign(P, { nAmp: +rand(0.006, 0.022).toFixed(3), nScale: +rand(1.2, 8).toFixed(1), nSpeed: +rand(0.1, 0.7).toFixed(2) });
  if (main === 'wave' || main === 'ripple' || main === 'swirl') Object.assign(P, { wAmp: +rand(0.006, 0.018).toFixed(3), wMode: { wave: 0, ripple: 1, swirl: 2 }[main], wShape: any([0, 0, 0, 1, 2]), wFreq: +rand(2, 12).toFixed(1), wCycles: int(1, 4), wAngle: int(0, 359), wCX: +rand(0.3, 0.7).toFixed(2), wCY: +rand(0.3, 0.7).toFixed(2) });
  if (main === 'warp') Object.assign(P, { dWarpAmt: +rand(0.02, 0.06).toFixed(3), dWarpScale: +rand(1, 3.5).toFixed(1), nAmp: 0.004, vortexAmt: chance(0.5) ? +rand(0.4, 2).toFixed(2) : 0, vortexRad: 0.5 });
  if (main === 'light') Object.assign(P, { litOn: true, litBevel: +rand(0.8, 2.2).toFixed(2), litOrbitRad: +rand(0.2, 0.8).toFixed(2), litColor: tint([1, 0.85, 0.7], 1) });
  if (main === 'glitch') Object.assign(P, { glOn: true, glRGB: +rand(0.002, 0.012).toFixed(3), glBlockAmt: +rand(0, 0.3).toFixed(2), glScan: +rand(0, 0.3).toFixed(2), glNoise: +rand(0.03, 0.14).toFixed(2) });
  if (main === 'camera' || chance(0.45)) Object.assign(P, { camPattern: int(1, 4), camAmt: +rand(0.02, main === 'camera' ? 0.065 : 0.035).toFixed(3) });
  if (main !== 'noise' && chance(0.4)) P.nAmp = +rand(0.003, 0.008).toFixed(3);
  if (main === 'weather' || chance(0.3)) Object.assign(P, { ptOn: true, ptType: int(0, 3), ptDensity: int(7, 26), ptSize: +rand(0.03, 0.1).toFixed(3), ptSpeed: +rand(0.2, 0.9).toFixed(2), ptColor: chance(0.5) ? [1, 1, 1] : tint([0.9, 0.85, 0.7], 1) });
  if ((main === 'weather' && chance(0.6)) || chance(0.15)) Object.assign(P, { fgOn: true, fgOpacity: +rand(0.2, 0.5).toFixed(2), fgScale: +rand(1.5, 5).toFixed(1), fgSpeed: +rand(0.03, 0.2).toFixed(3), fgHeight: +rand(0.5, 3).toFixed(1), fgColor: tint([0.75, 0.8, 0.9], 0.8) });
  if (main !== 'glitch' && chance(0.22)) Object.assign(P, { ryOn: true, ryIntensity: +rand(0.3, 0.8).toFixed(2), ryCount: int(6, 24), rySpeed: +rand(0.1, 0.4).toFixed(2), ryX: +rand(0.1, 0.9).toFixed(2), ryY: +rand(0.75, 1).toFixed(2), ryColor: tint([1, 0.9, 0.65], 0.8) });
  return finish({ P, depth: depth === '' ? '' : main === 'light' ? 'luma' : any(KINDS), pins: [] });
}
// the stronger the movement, the more the picture is zoomed, so its edges stay out of sight
function finish(l) { const P = l.P; P.overscan = +Math.min(1.2, 1.04 + (P.nAmp + P.wAmp + P.dWarpAmt * 0.5) * 2 + (P.camPattern ? P.camAmt * 0.8 : 0)).toFixed(3); return l; }
