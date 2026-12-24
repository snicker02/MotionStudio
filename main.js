// Motion Studio — turn a still photo into a seamless looping animation.
// MIT License, Copyright (c) 2026 Brad Stefanov (snicker02)
import { createH264, pickRecorderMime, startMediaRecorder } from './video.js?v=1.1.0';
import { LOOKS, breed, surprise } from './looks.js?v=1.1.0';
import { OnPicture } from './ui/onpicture.js?v=1.1.0';

export const VERSION = '1.1.0';
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const COARSE = matchMedia('(pointer: coarse)').matches;

/* ============================== state ============================== */
const DEFAULTS = {
  master: true, loopSec: 8, renderScale: 1.0, overscan: 1.06,
  flowOn: true, nSeamless: true,
  camPattern: 1, camAmt: 0.035, camCycles: 1, depthInvert: false,
  nAmp: 0.012, nScale: 3.0, nSpeed: 0.15,
  wAmp: 0.008, wFreq: 4.0, wCycles: 2, wAngle: 0,
  wShape: 0, wMode: 0, wCX: 0.5, wCY: 0.5, wFall: 1.5,
  horizonY: 0.6,
  dWarpAmt: 0.0, dWarpScale: 2.0,
  vortexAmt: 0.0, vortexRad: 0.3,
  litOn: false, litBevel: 0.8, litSpecular: 0.8, litOrbitRad: 0.5, litHeight: 0.4, litColor: [1, 1, 1],
  brSize: 60, brFlow: 0.7, brVal: 1.0, brErase: false,
  ptOn: false, ptType: 0, ptDensity: 14, ptSize: 0.06, ptSpeed: 0.35, ptOpacity: 0.8, ptColor: [1, 1, 1],
  fgOn: false, fgOpacity: 0.4, fgScale: 3.0, fgSpeed: 0.05, fgHeight: 2.0, fgColor: [0.75, 0.8, 0.9],
  ryOn: false, ryIntensity: 0.5, ryCount: 14, rySpeed: 0.2, ryX: 0.5, ryY: 0.85, ryFalloff: 2.2, ryColor: [1, 0.9, 0.65],
  pinR: 0.18, pinAmp: 0.02, pinCycles: 2,
  glOn: false, glRGB: 0.004, glRGBJit: 0.5, glBlockAmt: 0.15, glBlockCount: 18,
  glBlockShift: 0.08, glSteps: 24, glJitter: 0.006, glScan: 0.15, glScanCount: 260, glNoise: 0.08,
  recLen: 0, recSec: 6, recFps: 1,
  seed: 1,
  depthKind: 'flat',   // which generator made the depth map; '' once it is painted by hand
};
const clone = (o) => JSON.parse(JSON.stringify(o));
let P = clone(DEFAULTS);
const STORE = 'motionstudio.state', TUTSTORE = 'motionstudio.tut';
try {
  const s = JSON.parse(localStorage.getItem(STORE) || 'null');
  if (s && s.P) { for (const k in DEFAULTS) if (k in s.P) P[k] = s.P[k]; }
} catch (e) { /* fresh start */ }
const MODE = { m: 'view' };
let pins = [];
try { const s = JSON.parse(localStorage.getItem(STORE) || 'null'); if (s && Array.isArray(s.pins)) pins = s.pins.slice(0, 8); } catch (e) { /* none */ }
let selPin = -1;
let playing = true, tAcc = 0, lastNow = performance.now(), busy = false, cancelRender = false;
let imgW = 1280, imgH = 800;

/* ============================== gl setup ============================== */
const cv = $('gl');
const gl = cv.getContext('webgl', { preserveDrawingBuffer: true, antialias: true });
if (!gl) { document.body.innerHTML = '<p style="padding:2em">WebGL is not available in this browser.</p>'; throw new Error('no webgl'); }
const MAXTEX = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
const ov = $('ov'), ox = ov.getContext('2d');

function sh(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function prog(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

const NOISE = `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a=h21(i), b=h21(i+vec2(1,0)), c=h21(i+vec2(0,1)), d=h21(i+vec2(1,1));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float fbm(vec2 p){ float v=0.0, a=0.55; for(int i=0;i<3;i++){ v += a*vnoise(p); p = p*2.03 + 17.1; a *= 0.5; } return v; }
`;

/* ---------- main pass: mesh (puppet pins) + flow warp + parallax + relief lighting ---------- */
const VS_MAIN = `
attribute vec2 aPos;
uniform float uPhase;
uniform vec4 uPinA[8];
uniform vec4 uPinB[8];
varying vec2 vUV;
void main(){
  vec2 off = vec2(0.0);
  for(int i=0;i<8;i++){
    if(uPinB[i].w > 0.5){
      float d = distance(aPos, uPinA[i].xy);
      float f = 1.0 - smoothstep(0.0, uPinA[i].z, d);
      float a = uPhase * 6.2831853 * uPinB[i].x + uPinB[i].y;
      off += f * uPinA[i].w * vec2(sin(a), cos(a + 1.7));
    }
  }
  vUV = aPos;
  gl_Position = vec4((aPos + off) * 2.0 - 1.0, 0.0, 1.0);
}`;
const FS_MAIN = `
precision highp float;
varying vec2 vUV;
uniform sampler2D uImg, uMask, uDepth;
uniform float uTime, uPhase;
uniform vec2  uCamOff;
uniform float uParallax, uOverscan, uDepthSign;
uniform float uNAmp, uNScale, uNSpeed, uNSeamless, uLoopSec;
uniform float uWAmp, uWFreq, uWCycles, uWShape, uWMode, uWFall;
uniform vec2  uWDir, uWCenter;
uniform float uDWarpAmt, uDWarpScale, uVortexAmt, uVortexRad;
uniform float uLitOn, uLitBevel, uLitSpecular, uLitOrbitRad, uLitHeight;
uniform vec3  uLitColor;
uniform vec2  uTexel;   // 1.5 texels of the depth map, for the lighting slope
${NOISE}
void main(){
  vec2 uv = (vUV - 0.5) / uOverscan + 0.5;
  float dep = (texture2D(uDepth, clamp(uv,0.0,1.0)).r - 0.5) * uDepthSign;
  uv += dep * uCamOff * uParallax;
  float m = texture2D(uMask, clamp(uv,0.0,1.0)).r;

  vec2 flow = vec2(0.0);
  vec2 nt;
  if(uNSeamless > 0.5){ float ta = 6.2831853 * uPhase; nt = uNSpeed * uLoopSec * 0.35 * vec2(cos(ta), sin(ta)); }
  else nt = vec2(0.0, uTime * uNSpeed);

  if(uDWarpAmt > 0.0) {
    vec2 dUv = uv * uDWarpScale;
    vec2 q = vec2(fbm(dUv + nt), fbm(dUv + vec2(5.2, 1.3) + nt));
    vec2 r = vec2(fbm(dUv + 4.0*q + vec2(2.8, 9.1)), fbm(dUv + 4.0*q + vec2(1.7, 4.3)));
    flow += (r - 0.5) * uDWarpAmt;
  }
  if(uVortexAmt > 0.0) {
    vec2 rc = uv - uWCenter; float d = length(rc);
    if(d < uVortexRad) {
      float theta = smoothstep(uVortexRad, 0.0, d) * uVortexAmt * sin(uPhase * 6.2831853);
      float cs = cos(theta), sn = sin(theta);
      flow += vec2(rc.x*cs - rc.y*sn, rc.x*sn + rc.y*cs) - rc;
    }
  }
  vec2 n = vec2(fbm(uv*uNScale + nt), fbm(uv*uNScale + nt + vec2(5.2, 3.17))) - vec2(0.5);
  flow += n * uNAmp * 2.0;

  float wx; vec2 wdir;
  if(uWMode < 0.5){ wx = dot(uv, uWDir)*uWFreq + uPhase*uWCycles; wdir = vec2(-uWDir.y, uWDir.x); }
  else {
    vec2 rc = uv - uWCenter; float rl = max(length(rc), 1e-4);
    wx = rl*uWFreq - uPhase*uWCycles; vec2 rn = rc / rl;
    wdir = (uWMode < 1.5) ? rn : vec2(-rn.y, rn.x);
  }
  float w;
  if(uWShape < 0.5)      w = sin(6.2831853*wx);
  else if(uWShape < 1.5) w = 4.0*abs(fract(wx)-0.5)-1.0;
  else if(uWShape < 2.5) w = clamp(sin(6.2831853*wx)*3.0,-1.0,1.0);
  else                   w = 2.0*fract(wx)-1.0;
  float wamp = uWAmp;
  if(uWMode > 0.5) wamp *= exp(-length(uv - uWCenter)*uWFall);
  flow += wdir * w * wamp;

  uv += flow * m;
  uv = clamp(uv, 0.001, 0.999);
  vec3 rgb = texture2D(uImg, uv).rgb;

  if (uLitOn > 0.5) {
    float dL = texture2D(uDepth, clamp(uv - vec2(uTexel.x, 0.0), 0.0, 1.0)).r;
    float dR = texture2D(uDepth, clamp(uv + vec2(uTexel.x, 0.0), 0.0, 1.0)).r;
    float dD = texture2D(uDepth, clamp(uv - vec2(0.0, uTexel.y), 0.0, 1.0)).r;
    float dU = texture2D(uDepth, clamp(uv + vec2(0.0, uTexel.y), 0.0, 1.0)).r;
    vec3 normal = normalize(vec3((dL - dR) / (2.0*uTexel.x) * uLitBevel * uDepthSign,
                                 (dD - dU) / (2.0*uTexel.y) * uLitBevel * uDepthSign, 1.0));
    float rad = uPhase * 6.2831853;
    vec3 lightPos = vec3(0.5 + cos(rad) * uLitOrbitRad, 0.5 + sin(rad) * uLitOrbitRad, uLitHeight);
    vec3 lightDir = normalize(lightPos - vec3(uv, 0.0));
    float diffuse = max(dot(normal, lightDir), 0.0);
    float spec = pow(max(dot(normal, normalize(lightDir + vec3(0.0, 0.0, 1.0))), 0.0), 16.0) * uLitSpecular;
    rgb *= vec3(0.4) + diffuse * uLitColor + spec * uLitColor;
  }
  gl_FragColor = vec4(rgb, 1.0);
}`;

/* ---------- FX pass: particles, fog, rays (additive) ---------- */
const VS_FX = `attribute vec2 aPos; varying vec2 vUV; void main(){ vUV = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;
const FS_FX = `
precision highp float;
varying vec2 vUV;
uniform float uPhase, uLoopSec, uAspect, uSeed;
uniform float uPtOn, uPtType, uPtDensity, uPtSize, uPtSpeed, uPtOpacity;
uniform vec3  uPtColor;
uniform float uFgOn, uFgOpacity, uFgScale, uFgSpeed, uFgHeight;
uniform vec3  uFgColor;
uniform float uRyOn, uRyIntensity, uRyCount, uRySpeed, uRyFalloff;
uniform vec2  uRyPos;
uniform vec3  uRyColor;
${NOISE}
float pLayer(vec2 uv, float lay){
  float TAU = 6.2831853, ph = uPhase;
  float scale = uPtDensity * (1.0 + lay*0.55);
  vec2 p = vec2(uv.x*uAspect, uv.y) * scale + uSeed*13.7 + lay*47.3;
  vec2 id = floor(p), f = fract(p);
  float h1 = h21(id), h2 = h21(id+7.7), h3 = h21(id+3.3), h4 = h21(id+5.5);
  vec2 o = vec2(h1, h2);
  float stretch = 1.0, lspd = uPtSpeed * (0.7 + 0.3*lay);
  if(uPtType < 0.5){ float k = 1.0 + floor(h3*2.0 + lspd); o += 0.22*vec2(sin(TAU*(ph*k + h1)), cos(TAU*(ph*k + h2))); }
  else if(uPtType < 1.5){ float c = max(1.0, floor(lspd*uLoopSec*0.9 + h3*2.0)); o.y -= ph*c; o.x += 0.20*sin(TAU*(ph*(1.0+floor(h4*2.0)) + h1)); }
  else if(uPtType < 2.5){ float c = max(2.0, floor(lspd*uLoopSec*6.0 + h3*3.0)); o.y -= ph*c; stretch = 0.14; }
  else { float c = max(1.0, floor(lspd*uLoopSec*0.8 + h3*2.0)); o.y += ph*c; o.x += 0.22*sin(TAU*(ph*(1.0+floor(h4*2.0)) + h1)); }
  vec2 d2 = f - o; d2 -= floor(d2 + 0.5); d2.y *= stretch;
  float sz = uPtSize * (0.55 + 0.7*h4) / (1.0 + lay*0.6);
  float g = smoothstep(sz, sz*0.15, length(d2));
  float bri = 0.45 + 0.55*h3;
  if(uPtType > 2.5) bri *= 0.55 + 0.45*sin(TAU*(ph*(2.0+floor(h4*4.0)) + h1));
  return g * bri;
}
void main(){
  vec3 col = vec3(0.0); float alpha = 0.0; float TAU = 6.2831853;
  vec2 loopC = vec2(cos(TAU*uPhase), sin(TAU*uPhase));
  if(uFgOn > 0.5){
    float fg = fbm(vec2(vUV.x*uAspect, vUV.y)*uFgScale + uFgSpeed*uLoopSec*0.8*loopC);
    fg = smoothstep(0.32, 0.78, fg) * pow(clamp(1.0 - vUV.y, 0.0, 1.0), uFgHeight);
    float fa = fg * uFgOpacity; col += uFgColor * fa; alpha += fa;
  }
  if(uPtOn > 0.5){
    float acc = pLayer(vUV, 0.0) + pLayer(vUV, 1.0)*0.7 + pLayer(vUV, 2.0)*0.45;
    vec3 pc = uPtType > 2.5 ? vec3(1.0, 0.65, 0.25) : uPtColor;
    col += pc * acc * uPtOpacity;
  }
  if(uRyOn > 0.5){
    vec2 rp = vec2((vUV.x-uRyPos.x)*uAspect, vUV.y-uRyPos.y);
    float ang = atan(rp.y, rp.x), r = length(rp);
    float rotC = floor(uRySpeed*uLoopSec*0.5 + 0.5);
    float beams = pow(0.5 + 0.5*sin(ang*uRyCount + TAU*uPhase*rotC), 2.0);
    beams *= 0.6 + 0.4*vnoise(vec2(ang*4.0, r*3.0) + 1.5*loopC);
    col += uRyColor * beams * exp(-r*uRyFalloff) * uRyIntensity;
  }
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}`;

/* ---------- post pass: glitch ---------- */
const FS_POST = `
precision highp float;
varying vec2 vUV;
uniform sampler2D uTex;
uniform float uPhase, uSeed;
uniform float uGlOn, uRGB, uRGBJit, uBlockAmt, uBlockCount, uBlockShift, uTicks, uScan, uScanCount, uNoise, uJitter;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  if(uGlOn < 0.5){ gl_FragColor = vec4(texture2D(uTex, vUV).rgb, 1.0); return; }
  vec2 uv = vUV;
  float tick = floor(uPhase * uTicks), ntick = floor(uPhase * uTicks * 7.0);
  float row = floor(uv.y * 240.0);
  float burst = step(0.82, h21(vec2(tick, 7.3) + uSeed));
  uv.x += (h21(vec2(row, tick) + uSeed) - 0.5) * uJitter * (0.35 + burst);
  float strip = floor(uv.y * uBlockCount);
  float r1 = h21(vec2(strip, tick) + uSeed), r2 = h21(vec2(strip, tick) + uSeed + 11.1);
  if(r1 < uBlockAmt){
    uv.x += (r2 - 0.5) * uBlockShift;
    uv.y += (h21(vec2(strip, tick) + 22.2) - 0.5) * uBlockShift * 0.3 * step(0.5, r2);
  }
  uv = clamp(uv, 0.0, 1.0);
  float split = uRGB * (1.0 + uRGBJit * (h21(vec2(tick, 3.3) + uSeed) - 0.5) * 2.0);
  vec2 so = vec2(split, 0.0);
  vec3 col = vec3(texture2D(uTex, clamp(uv + so, 0.0, 1.0)).r, texture2D(uTex, uv).g, texture2D(uTex, clamp(uv - so, 0.0, 1.0)).b);
  col *= 1.0 - uScan * (0.5 + 0.5*sin(uv.y * uScanCount * 6.2831853));
  col += (h21(uv * 913.7 + vec2(ntick*1.7, ntick*0.31) + uSeed) - 0.5) * uNoise;
  gl_FragColor = vec4(col, 1.0);
}`;

const pMain = prog(VS_MAIN, FS_MAIN), pFX = prog(VS_FX, FS_FX), pPost = prog(VS_FX, FS_POST);
function locs(p, names) { const o = {}; names.forEach(n => { o[n] = gl.getUniformLocation(p, n); }); return o; }
const U = locs(pMain, ['uPhase', 'uPinA', 'uPinB', 'uImg', 'uMask', 'uDepth', 'uTime', 'uCamOff', 'uParallax', 'uOverscan',
  'uDepthSign', 'uNAmp', 'uNScale', 'uNSpeed', 'uNSeamless', 'uLoopSec', 'uWAmp', 'uWFreq', 'uWCycles', 'uWDir',
  'uWShape', 'uWMode', 'uWFall', 'uWCenter', 'uDWarpAmt', 'uDWarpScale', 'uVortexAmt', 'uVortexRad',
  'uLitOn', 'uLitBevel', 'uLitSpecular', 'uLitOrbitRad', 'uLitHeight', 'uLitColor', 'uTexel']);
const UF = locs(pFX, ['uPhase', 'uLoopSec', 'uAspect', 'uSeed', 'uPtOn', 'uPtType', 'uPtDensity', 'uPtSize', 'uPtSpeed', 'uPtOpacity', 'uPtColor',
  'uFgOn', 'uFgOpacity', 'uFgScale', 'uFgSpeed', 'uFgHeight', 'uFgColor', 'uRyOn', 'uRyIntensity', 'uRyCount', 'uRySpeed', 'uRyFalloff', 'uRyPos', 'uRyColor']);
const UP = locs(pPost, ['uTex', 'uPhase', 'uSeed', 'uGlOn', 'uRGB', 'uRGBJit', 'uBlockAmt', 'uBlockCount', 'uBlockShift', 'uTicks', 'uScan', 'uScanCount', 'uNoise', 'uJitter']);

/* ---------- geometry ---------- */
const GRID = 96;
const grid = (() => {
  const V = GRID + 1, pos = new Float32Array(V * V * 2), idx = new Uint16Array(GRID * GRID * 6);
  let k = 0;
  for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) { pos[k++] = x / GRID; pos[k++] = y / GRID; }
  k = 0;
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const a = y * V + x, b = a + 1, c = a + V, d = c + 1;
    idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = d; idx[k++] = c;
  }
  return { pos, idx, count: idx.length };
})();
const bufGridPos = gl.createBuffer(), bufGridIdx = gl.createBuffer(), bufQuad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, bufGridPos); gl.bufferData(gl.ARRAY_BUFFER, grid.pos, gl.STATIC_DRAW);
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufGridIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.idx, gl.STATIC_DRAW);
gl.bindBuffer(gl.ARRAY_BUFFER, bufQuad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
const aMain = gl.getAttribLocation(pMain, 'aPos'), aFX = gl.getAttribLocation(pFX, 'aPos'), aPost = gl.getAttribLocation(pPost, 'aPos');

function mkTex() {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return t;
}
const texScene = mkTex(), texImg = mkTex(), texMask = mkTex(), texDepth = mkTex();
const fbo = gl.createFramebuffer();
function sizeFBO() {
  gl.bindTexture(gl.TEXTURE_2D, texScene);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texScene, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function upload(tex, src) {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
}

/* ============================== mask + depth maps ============================== */
// Both maps share the photo's shape (long edge MAP_LONG px), so brushes stay round and edges stay sharp.
const MAP_LONG = 1024;
let MW = MAP_LONG, MH = 640;
const maskCv = document.createElement('canvas'), depthCv = document.createElement('canvas');
const mx = maskCv.getContext('2d', { willReadFrequently: true }), dx = depthCv.getContext('2d', { willReadFrequently: true });
let maskVer = 0, depthVer = 0;
function fillPaint(ctx, css) { ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = css; ctx.fillRect(0, 0, MW, MH); }
function pushMask() { upload(texMask, maskCv); maskVer++; }
function pushDepth() { upload(texDepth, depthCv); depthVer++; }
function sizeMaps(reset) {
  const a = imgW / imgH;
  const w = a >= 1 ? MAP_LONG : Math.max(16, Math.round(MAP_LONG * a));
  const h = a >= 1 ? Math.max(16, Math.round(MAP_LONG / a)) : MAP_LONG;
  if (!reset && w === MW && h === MH && maskCv.width === w) return;
  MW = w; MH = h;
  maskCv.width = depthCv.width = MW; maskCv.height = depthCv.height = MH;
  fillPaint(mx, '#fff'); fillPaint(dx, '#808080');
  pushMask(); pushDepth(); P.depthKind = 'flat'; dropDepthTex();
}

function imgPixels() {
  const tmp = document.createElement('canvas'); tmp.width = MW; tmp.height = MH;
  const tx = tmp.getContext('2d', { willReadFrequently: true });
  tx.drawImage(srcImage, 0, 0, MW, MH);
  const rgba = tx.getImageData(0, 0, MW, MH).data;
  const g = new Float32Array(MW * MH);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j++) g[j] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  return { g, rgba };
}
function boxBlur(src, r, passes) {
  const W = MW, H = MH, ci = (v, hi) => v < 0 ? 0 : (v > hi ? hi : v);
  const a = Float32Array.from(src), b = new Float32Array(src.length), n = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) {
      const row = y * W; let s = 0;
      for (let x = -r; x <= r; x++) s += a[row + ci(x, W - 1)];
      for (let x = 0; x < W; x++) { b[row + x] = s / n; s += a[row + ci(x + r + 1, W - 1)] - a[row + ci(x - r, W - 1)]; }
    }
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += b[ci(y, H - 1) * W + x];
      for (let y = 0; y < H; y++) { a[y * W + x] = s / n; s += b[ci(y + r + 1, H - 1) * W + x] - b[ci(y - r, H - 1) * W + x]; }
    }
  }
  return a;
}
function writeDepthGray(arr) {
  let mn = Infinity, mxv = -Infinity;
  for (let i = 0; i < arr.length; i++) { if (arr[i] < mn) mn = arr[i]; if (arr[i] > mxv) mxv = arr[i]; }
  const rng = (mxv - mn) || 1, im = dx.createImageData(MW, MH), d = im.data;
  for (let i = 0, j = 0; i < arr.length; i++, j += 4) { const v = Math.round((arr[i] - mn) / rng * 255); d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; }
  dx.globalAlpha = 1; dx.globalCompositeOperation = 'source-over';
  dx.putImageData(im, 0, 0); pushDepth();
}
const scale = (r) => Math.max(1, Math.round(r * Math.max(MW, MH) / 512));   // blur radii were tuned at 512 px
const DEPTH = {
  flat() { fillPaint(dx, '#808080'); pushDepth(); },
  vertical() { const g = dx.createLinearGradient(0, 0, 0, MH); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); fillPaint(dx, '#000'); dx.fillStyle = g; dx.fillRect(0, 0, MW, MH); pushDepth(); },
  radial() { const R = Math.max(MW, MH) * 0.7, g = dx.createRadialGradient(MW / 2, MH / 2, 0, MW / 2, MH / 2, R); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); fillPaint(dx, '#000'); dx.fillStyle = g; dx.fillRect(0, 0, MW, MH); pushDepth(); },
  luma() { writeDepthGray(boxBlur(imgPixels().g, scale(1), 1)); },
  detail() {
    const { g } = imgPixels(), blur = boxBlur(g, scale(4), 2), diff = new Float32Array(g.length);
    for (let i = 0; i < g.length; i++) diff[i] = Math.abs(g[i] - blur[i]);
    writeDepthGray(boxBlur(diff, scale(12), 2));
  },
  warmcool() {
    const { rgba } = imgPixels(), v = new Float32Array(MW * MH);
    for (let i = 0, j = 0; j < v.length; i += 4, j++) v[j] = rgba[i] - rgba[i + 2];
    writeDepthGray(boxBlur(v, scale(6), 1));
  },
  horizon() {
    const hy = (1 - P.horizonY) * MH;
    fillPaint(dx, '#000');
    const g = dx.createLinearGradient(0, hy, 0, MH); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff');
    dx.fillStyle = g; dx.fillRect(0, Math.max(0, hy), MW, MH - hy);
    pushDepth();
  },
};
for (const k of Object.keys(DEPTH)) { const make = DEPTH[k]; DEPTH[k] = () => { make(); P.depthKind = k; }; }
// A generated map as a texture of its own, for the small pictures of other looks
let kindTex = {};
function depthTex(kind) {
  if (!kind || kind === P.depthKind) return texDepth;
  if (!kindTex[kind]) {
    const was = snapCanvas(depthCv), now = P.depthKind, t = mkTex();
    DEPTH[kind](); upload(t, depthCv); kindTex[kind] = t;
    dx.globalCompositeOperation = 'copy'; dx.drawImage(was, 0, 0); dx.globalCompositeOperation = 'source-over'; upload(texDepth, depthCv); depthVer--; P.depthKind = now;
  }
  return kindTex[kind];
}
function dropDepthTex() { for (const t of Object.values(kindTex)) gl.deleteTexture(t); kindTex = {}; }
function invertCanvas(ctx, push) {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'difference';
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, MW, MH);
  ctx.globalCompositeOperation = 'source-over'; push();
}

/* ============================== source image ============================== */
let srcImage = document.createElement('canvas');
function makeDemo() {
  const w = 1280, h = 800, c = srcImage.getContext('2d');
  srcImage.width = w; srcImage.height = h;
  const sky = c.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#1b2a52'); sky.addColorStop(0.6, '#7a4a7e'); sky.addColorStop(1, '#f2925c');
  c.fillStyle = sky; c.fillRect(0, 0, w, h * 0.62);
  const sun = c.createRadialGradient(w * 0.5, h * 0.55, 4, w * 0.5, h * 0.55, 150);
  sun.addColorStop(0, '#fff3c8'); sun.addColorStop(0.35, '#ffce6b'); sun.addColorStop(1, 'rgba(255,160,80,0)');
  c.fillStyle = sun; c.beginPath(); c.arc(w * 0.5, h * 0.55, 150, 0, 7); c.fill();
  for (const [col, base, amp] of [['#3a2a52', 0.45, 90], ['#57345c', 0.52, 60], ['#7c4257', 0.58, 40]]) {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, h * base);
    for (let x = 0; x <= w; x += 8) c.lineTo(x, h * base - Math.abs(Math.sin(x * 0.008 + base * 20)) * amp - Math.sin(x * 0.03) * amp * 0.25);
    c.lineTo(w, h * 0.65); c.lineTo(0, h * 0.65); c.fill();
  }
  const wat = c.createLinearGradient(0, h * 0.62, 0, h);
  wat.addColorStop(0, '#e88a5a'); wat.addColorStop(0.25, '#8a4a6a'); wat.addColorStop(1, '#141b33');
  c.fillStyle = wat; c.fillRect(0, h * 0.62, w, h * 0.38);
  // fixed seed so the demo is the same on every visit
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  c.globalAlpha = 0.35;
  for (let i = 0; i < 60; i++) {
    const y = h * 0.63 + rnd() * h * 0.35, len = 20 + rnd() * 120;
    c.fillStyle = rnd() < 0.5 ? '#ffce6b' : '#ffe9c0';
    c.fillRect(w * 0.5 - len / 2 + (rnd() - 0.5) * 260 * (y / h), y, len, 1.5);
  }
  c.globalAlpha = 1;
  imgW = w; imgH = h;
}
makeDemo();

/* ---------- sizing: the canvas fits the view (contain), the overlay matches it ---------- */
const view = $('view'), wrap = $('wrap');
let pic = null;   // the buttons on the picture (ui/onpicture.js), built at the end
const Z = { s: 1, x: 0, y: 0 };   // view zoom / pan, applied to #wrap
let fitBox = { x: 0, y: 0, w: 1, h: 1 };
function fitCanvas() {
  const cap = Math.min(2560, MAXTEX);
  let w = imgW * P.renderScale, h = imgH * P.renderScale;
  if (Math.max(w, h) > cap) { const s = cap / Math.max(w, h); w *= s; h *= s; }
  cv.width = Math.max(2, Math.round(w)); cv.height = Math.max(2, Math.round(h));
  sizeFBO(); layout();
}
function layout() {
  const r = view.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const pad = 12, bar = pic && pic.bar.offsetHeight ? pic.bar.offsetHeight + 16 : 0;   // Simple's buttons stand below the picture, not on it
  const aw = Math.max(1, r.width - pad * 2), ah = Math.max(1, r.height - pad * 2 - bar);
  const s = Math.min(aw / imgW, ah / imgH);
  fitBox = { w: imgW * s, h: imgH * s, x: (r.width - imgW * s) / 2, y: (r.height - bar - imgH * s) / 2 };
  wrap.style.width = fitBox.w + 'px'; wrap.style.height = fitBox.h + 'px';
  applyZoom();
  const dpr = devicePixelRatio || 1;
  ov.width = Math.round(fitBox.w * dpr); ov.height = Math.round(fitBox.h * dpr);
}
function applyZoom() {
  wrap.style.transform = `translate(${fitBox.x + Z.x}px, ${fitBox.y + Z.y}px) scale(${Z.s})`;
}
function zoomAt(cx, cy, f) {
  const r = view.getBoundingClientRect(), px = cx - r.left - fitBox.x, py = cy - r.top - fitBox.y;
  const ns = Math.min(12, Math.max(1, Z.s * f)); f = ns / Z.s;
  Z.x = px - (px - Z.x) * f; Z.y = py - (py - Z.y) * f; Z.s = ns;
  if (Z.s === 1) { Z.x = 0; Z.y = 0; }
  applyZoom();
}
function resetZoom() { Z.s = 1; Z.x = 0; Z.y = 0; applyZoom(); }
new ResizeObserver(layout).observe(view);

// New maps for a new photo: the mask all on, and the same kind of depth map as before, so the movement carries over
function freshMaps() { const kind = P.depthKind; sizeMaps(true); if (DEPTH[kind] && kind !== 'flat') { DEPTH[kind](); CTL.horizonY.set(P.horizonY); } }
function setImage(img) {
  srcImage = img; imgW = img.naturalWidth || img.width; imgH = img.naturalHeight || img.height;
  upload(texImg, img); freshMaps(); fitCanvas(); resetZoom();
  resetHistory();
}
function loadFile(f) {
  if (!f || !/^image\//.test(f.type || 'image/')) { toast('That file is not an image'); return; }
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => { setImage(im); URL.revokeObjectURL(url); toast('Loaded ' + (f.name || 'image') + ''); };
  im.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that image'); };
  im.src = url;
}
$('file').onchange = (e) => { loadFile(e.target.files[0]); e.target.value = ''; };
view.addEventListener('dragover', (e) => e.preventDefault());
view.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) loadFile(f); });

/* ============================== panel ============================== */
const panel = $('panel');
const CTL = {};   // key -> { set(v) } so undo / presets can push values back into the inputs
function section(id, title) {
  const s = document.createElement('section'); s.className = 'sec'; s.dataset.sec = id;
  s.innerHTML = `<h3>${title}</h3><div class="body"></div>`;
  panel.appendChild(s);
  return s.querySelector('.body');
}
// steady names for My setup (kit/snicker-kit.js); every section has an "Enabled", so there it says of what
const nameOf = (parent, label) => (label === 'Enabled' ? parent.parentNode.querySelector('h3').textContent + ' on and off' : label);
function rowEl(parent, label) {
  const r = document.createElement('div'); r.className = 'row';
  if (label.length > 9) r.dataset.wide = '';   // long labels get a full-width field so they are not cut off
  parent.appendChild(r);
  return r;
}
function slider(parent, key, label, min, max, step, onchange) {
  const r = rowEl(parent, label);
  const fmt = (v) => (step >= 1 ? v.toFixed(0) : v.toFixed(step >= 0.01 ? 2 : 3));
  r.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}"><span class="val"></span>`;
  const inp = r.querySelector('input'), val = r.querySelector('.val');
  const set = (v) => { inp.value = v; val.textContent = fmt(+v); };
  set(P[key]);
  inp.dataset.lv = key; inp.dataset.label = nameOf(parent, label);
  inp.oninput = () => { P[key] = parseFloat(inp.value); val.textContent = fmt(P[key]); if (onchange) onchange(); };
  CTL[key] = { set };
  return inp;
}
function selectCtl(parent, key, label, opts, onchange) {
  const r = rowEl(parent, label);
  r.innerHTML = `<label>${label}</label><select>${opts.map((o, i) => `<option value="${i}">${o}</option>`).join('')}</select>`;
  const s = r.querySelector('select'); s.dataset.lv = key; s.dataset.label = nameOf(parent, label);
  const set = (v) => { s.value = v; };
  set(P[key]);
  s.onchange = () => { P[key] = parseInt(s.value, 10); if (onchange) onchange(); };
  CTL[key] = { set };
}
function toggle(parent, key, label, onchange) {
  const r = rowEl(parent, label);
  r.innerHTML = `<label>${label}</label><input type="checkbox">`;
  const c = r.querySelector('input'); c.dataset.lv = key; c.dataset.label = nameOf(parent, label);
  const set = (v) => { c.checked = !!v; };
  set(P[key]);
  c.onchange = () => { P[key] = c.checked; if (onchange) onchange(); };
  CTL[key] = { set };
}
const hex = (v) => '#' + v.map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
function colorCtl(parent, key, label) {
  const r = rowEl(parent, label);
  r.innerHTML = `<label>${label}</label><input type="color">`;
  const c = r.querySelector('input'); c.dataset.lv = key; c.dataset.label = nameOf(parent, label);
  const set = (v) => { c.value = hex(v); };
  set(P[key]);
  c.oninput = () => { const h = c.value; P[key] = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255); };
  CTL[key] = { set };
}
function btnRow(parent, defs) {
  const r = document.createElement('div'); r.className = 'btnrow'; const all = defs.map((d) => d[0]).join(', ');
  r.dataset.item = parent.parentNode.dataset.sec + '.' + defs[0][0].toLowerCase().replace(/[^a-z]+/g, '-'); r.dataset.itemLabel = all;
  for (const [txt, fn, tip] of defs) {
    const b = document.createElement('button'); b.textContent = txt; if (tip) b.title = tip;
    b.onclick = () => { fn(); commit(); };
    r.appendChild(b);
  }
  parent.appendChild(r);
}
function note(parent, txt) { const n = document.createElement('div'); n.className = 'note'; n.textContent = txt; parent.appendChild(n); }

const sT = section('time', 'Time');
slider(sT, 'loopSec', 'Loop length s', 2, 30, 0.5);
slider(sT, 'renderScale', 'Render scale', 0.25, 2, 0.05, fitCanvas);
slider(sT, 'overscan', 'Overscan zoom', 1.0, 1.3, 0.005);
note(sT, 'Every motion runs a whole number of cycles per loop, so a recorded loop joins up with no seam. Overscan hides the edges that the warp and parallax pull in.');

const sF = section('flow', 'Flow warp');
toggle(sF, 'flowOn', 'Enabled');
slider(sF, 'nAmp', 'Noise amount', 0, 0.06, 0.001);
slider(sF, 'nScale', 'Noise scale', 0.5, 12, 0.1);
slider(sF, 'nSpeed', 'Noise speed', 0, 1.5, 0.01);
toggle(sF, 'nSeamless', 'Seamless noise (loops)');
slider(sF, 'wAmp', 'Wave amount', 0, 0.06, 0.001);
selectCtl(sF, 'wShape', 'Wave shape', ['Sine', 'Triangle', 'Square (soft)', 'Sawtooth']);
selectCtl(sF, 'wMode', 'Wave mode', ['Directional', 'Ripple (radial)', 'Swirl']);
slider(sF, 'wFreq', 'Wave freq', 0.5, 20, 0.1);
slider(sF, 'wCycles', 'Wave cycles / loop', 1, 8, 1);
slider(sF, 'wAngle', 'Wave angle°', 0, 360, 1);
slider(sF, 'wCX', 'Center X', 0, 1, 0.005);
slider(sF, 'wCY', 'Center Y', 0, 1, 0.005);
slider(sF, 'wFall', 'Center falloff', 0, 8, 0.05);
slider(sF, 'dWarpAmt', 'Domain warp strength', 0, 0.2, 0.002);
slider(sF, 'dWarpScale', 'Domain warp scale', 0.2, 8.0, 0.1);
slider(sF, 'vortexAmt', 'Vortex twist', 0, 4.0, 0.05);
slider(sF, 'vortexRad', 'Vortex radius', 0.05, 1.0, 0.01);
note(sF, 'The warp mask decides what moves: paint it in Mask mode (white moves, black stays still).');

const sPar = section('depth', 'Depth parallax');
selectCtl(sPar, 'camPattern', 'Camera path', ['Off', 'Orbit', 'Pan horizontal', 'Pan vertical', 'Drift (lissajous)']);
slider(sPar, 'camAmt', 'Amount', 0, 0.12, 0.001);
slider(sPar, 'camCycles', 'Cycles / loop', 1, 6, 1);
toggle(sPar, 'depthInvert', 'Invert depth');
note(sPar, 'Depth map from the photo (white = near). Paint it by hand in Depth mode.');
btnRow(sPar, [['Flat', DEPTH.flat], ['Vertical', DEPTH.vertical], ['Radial', DEPTH.radial], ['Luminance', DEPTH.luma]]);
btnRow(sPar, [['Detail', DEPTH.detail], ['Warm / cool', DEPTH.warmcool], ['Horizon', DEPTH.horizon]]);
slider(sPar, 'horizonY', 'Horizon level', 0.1, 0.95, 0.01, () => { dropDepthTex(); DEPTH.horizon(); });

const sLit = section('light', 'Relief lighting');
toggle(sLit, 'litOn', 'Enabled');
slider(sLit, 'litBevel', 'Relief depth', 0.0, 5.0, 0.01);
slider(sLit, 'litSpecular', 'Shine', 0.0, 2.0, 0.05);
slider(sLit, 'litOrbitRad', 'Light orbit radius', 0.0, 1.5, 0.02);
slider(sLit, 'litHeight', 'Light height', 0.1, 1.5, 0.02);
colorCtl(sLit, 'litColor', 'Light colour');
note(sLit, 'A light circles the picture once per loop and shades it using the depth map as relief. A flat depth map has nothing to light: pick Luminance or Detail first.');

const sPins = section('pins', 'Puppet pins');
slider(sPins, 'pinR', 'Radius', 0.03, 0.6, 0.005, syncSelPin);
slider(sPins, 'pinAmp', 'Strength', 0, 0.12, 0.001, syncSelPin);
slider(sPins, 'pinCycles', 'Cycles / loop', 1, 8, 1, syncSelPin);
btnRow(sPins, [
  ['Delete pin', () => { if (selPin >= 0) { pins.splice(selPin, 1); selectPin(pins.length - 1); } }],
  ['Clear all', () => { pins.length = 0; selPin = -1; }],
]);
note(sPins, 'In Pins mode, tap the picture to drop a pin (up to 8) and drag to move it. These sliders edit the selected pin.');

const sPt = section('particles', 'Particles');
toggle(sPt, 'ptOn', 'Enabled');
selectCtl(sPt, 'ptType', 'Type', ['Dust', 'Snow', 'Rain', 'Embers']);
slider(sPt, 'ptDensity', 'Density', 4, 50, 1);
slider(sPt, 'ptSize', 'Size', 0.01, 0.25, 0.005);
slider(sPt, 'ptSpeed', 'Speed', 0.02, 2, 0.01);
slider(sPt, 'ptOpacity', 'Opacity', 0, 1, 0.01);
colorCtl(sPt, 'ptColor', 'Colour');
slider(sPt, 'seed', 'Seed', 1, 999, 1);

const sFg = section('fog', 'Fog');
toggle(sFg, 'fgOn', 'Enabled');
slider(sFg, 'fgOpacity', 'Opacity', 0, 1, 0.01);
slider(sFg, 'fgScale', 'Scale', 0.5, 10, 0.1);
slider(sFg, 'fgSpeed', 'Speed', 0, 0.5, 0.005);
slider(sFg, 'fgHeight', 'Ground hug', 0, 6, 0.1);
colorCtl(sFg, 'fgColor', 'Colour');

const sRy = section('rays', 'Light rays');
toggle(sRy, 'ryOn', 'Enabled');
slider(sRy, 'ryIntensity', 'Intensity', 0, 2, 0.01);
slider(sRy, 'ryCount', 'Ray count', 2, 60, 1);
slider(sRy, 'rySpeed', 'Rotation', 0, 2, 0.01);
slider(sRy, 'ryX', 'Source X', 0, 1, 0.005);
slider(sRy, 'ryY', 'Source Y', 0, 1, 0.005);
slider(sRy, 'ryFalloff', 'Falloff', 0.3, 8, 0.05);
colorCtl(sRy, 'ryColor', 'Colour');

const sGl = section('glitch', 'Glitch');
toggle(sGl, 'glOn', 'Enabled');
slider(sGl, 'glRGB', 'RGB split', 0, 0.03, 0.001);
slider(sGl, 'glRGBJit', 'RGB split jitter', 0, 2, 0.05);
slider(sGl, 'glBlockAmt', 'Block tear chance', 0, 0.6, 0.01);
slider(sGl, 'glBlockCount', 'Block rows', 4, 60, 1);
slider(sGl, 'glBlockShift', 'Block shift', 0, 0.25, 0.005);
slider(sGl, 'glSteps', 'Glitch steps / loop', 4, 120, 1);
slider(sGl, 'glJitter', 'Line jitter', 0, 0.04, 0.001);
slider(sGl, 'glScan', 'Scanline depth', 0, 0.6, 0.01);
slider(sGl, 'glScanCount', 'Scanline count', 50, 600, 5);
slider(sGl, 'glNoise', 'Static noise', 0, 0.3, 0.01);

const sBr = section('brush', 'Brush');
slider(sBr, 'brSize', 'Size px', 6, 200, 1);
slider(sBr, 'brFlow', 'Flow', 0.05, 1, 0.01);
slider(sBr, 'brVal', 'Depth value', 0, 1, 0.01);
toggle(sBr, 'brErase', 'Mask: erase (paint black)');
btnRow(sBr, [
  ['Mask: all on', () => { fillPaint(mx, '#fff'); pushMask(); }],
  ['Mask: all off', () => { fillPaint(mx, '#000'); pushMask(); }],
  ['Mask: invert', () => invertCanvas(mx, pushMask)],
  ['Depth: invert', () => { invertCanvas(dx, pushDepth); P.depthKind = ''; }],
]);
note(sBr, 'Pinch or wheel to zoom in for detail; two fingers (or right-drag) pan; double-tap in View mode resets the zoom.');

const sEx = section('video', 'Video');
selectCtl(sEx, 'recLen', 'Length', ['One loop', 'Custom seconds']);
slider(sEx, 'recSec', 'Custom length s', 1, 60, 0.5);
selectCtl(sEx, 'recFps', 'Frame rate', ['24 fps', '30 fps', '60 fps']);
note(sEx, 'Export (top bar) records MP4 or WebM frame by frame at the size you pick, so the speed is right on any screen.');

/* ============================== history + autosave ============================== */
let hist = [], hi = -1, lastMaskVer = -1, lastDepthVer = -1, commitT = 0;
const MAX_HIST = 25;
function snapCanvas(src) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; }
function snapshot() {
  const prev = hist[hi];
  const s = { P: JSON.stringify(P), pins: JSON.stringify(pins) };
  s.mask = (prev && maskVer === lastMaskVer && prev.mask) ? prev.mask : snapCanvas(maskCv);
  s.depth = (prev && depthVer === lastDepthVer && prev.depth) ? prev.depth : snapCanvas(depthCv);
  lastMaskVer = maskVer; lastDepthVer = depthVer;
  return s;
}
function commit() {
  clearTimeout(commitT);
  const prev = hist[hi];
  if (prev && prev.P === JSON.stringify(P) && prev.pins === JSON.stringify(pins) && maskVer === lastMaskVer && depthVer === lastDepthVer) return;
  hist = hist.slice(0, hi + 1); hist.push(snapshot());
  if (hist.length > MAX_HIST) hist.shift();
  hi = hist.length - 1;
  save(); syncHistory();
}
function commitSoon() { clearTimeout(commitT); commitT = setTimeout(commit, 400); }
function resetHistory() { hist = []; hi = -1; lastMaskVer = lastDepthVer = -1; commit(); }
function restore(s) {
  const oldScale = P.renderScale;
  P = Object.assign(clone(DEFAULTS), JSON.parse(s.P)); pins = JSON.parse(s.pins);
  for (const k in CTL) CTL[k].set(P[k]);
  fillPaint(mx, '#000'); mx.drawImage(s.mask, 0, 0, MW, MH); upload(texMask, maskCv); maskVer++;
  fillPaint(dx, '#000'); dx.drawImage(s.depth, 0, 0, MW, MH); upload(texDepth, depthCv); depthVer++;
  lastMaskVer = maskVer; lastDepthVer = depthVer;
  if (selPin >= pins.length) selPin = pins.length - 1;
  setMaster(P.master, true);
  if (P.renderScale !== oldScale) fitCanvas();
  save(); syncHistory();
}
function undo() { if (hi > 0) { hi--; restore(hist[hi]); } }
function redo() { if (hi < hist.length - 1) { hi++; restore(hist[hi]); } }
function save() { try { localStorage.setItem(STORE, JSON.stringify({ P, pins })); } catch (e) { /* storage full or blocked */ } }
let syncHistory = () => {};
panel.addEventListener('change', commitSoon);
panel.addEventListener('input', commitSoon);

/* presets / reset / random */
function applyValues(vals) {
  const keep = { recLen: P.recLen, recSec: P.recSec, recFps: P.recFps, brSize: P.brSize, brFlow: P.brFlow, brVal: P.brVal, brErase: P.brErase };
  P = Object.assign(clone(DEFAULTS), vals, keep);
  for (const k in CTL) CTL[k].set(P[k]);
  setMaster(P.master, true); fitCanvas(); commit();
}
const LOOK = { ptOn: false, fgOn: false, ryOn: false, glOn: false, litOn: false };
export const PRESETS = {
  'Gentle drift': { ...LOOK },
  'Rippling water': { ...LOOK, nAmp: 0.006, wAmp: 0.006, wMode: 0, wAngle: 90, wFreq: 9, wCycles: 2, camPattern: 0 },
  'Snowfall': { ...LOOK, ptOn: true, ptType: 1, ptDensity: 12, ptSize: 0.07, ptSpeed: 0.3, nAmp: 0.004, wAmp: 0, camAmt: 0.02 },
  'Rainy night': { ...LOOK, ptOn: true, ptType: 2, ptDensity: 22, ptSize: 0.05, ptSpeed: 0.8, ptOpacity: 0.55, fgOn: true, fgOpacity: 0.3, nAmp: 0.008 },
  'Morning fog': { ...LOOK, fgOn: true, fgOpacity: 0.55, fgScale: 2.4, fgSpeed: 0.08, fgHeight: 1.4, camPattern: 2, camAmt: 0.03 },
  'Sun rays': { ...LOOK, ryOn: true, ryIntensity: 0.7, ryCount: 16, rySpeed: 0.25, ptOn: true, ptType: 0, ptOpacity: 0.5 },
  'Campfire embers': { ...LOOK, ptOn: true, ptType: 3, ptDensity: 16, ptSize: 0.05, ptSpeed: 0.5, dWarpAmt: 0.02, dWarpScale: 3 },
  'Dream swirl': { ...LOOK, nAmp: 0.004, wAmp: 0, dWarpAmt: 0.05, dWarpScale: 2.2, vortexAmt: 1.2, vortexRad: 0.45 },
  'Moving light': { ...LOOK, litOn: true, litBevel: 1.6, litSpecular: 0.7, litOrbitRad: 0.6, nAmp: 0.004, wAmp: 0, camPattern: 0 },
  'VHS memory': { ...LOOK, glOn: true, glRGB: 0.004, glBlockAmt: 0.12, glScan: 0.18, glNoise: 0.07, nAmp: 0.006 },
};
function randomize() {
  const r = (a, b) => a + Math.random() * (b - a), pick = (n) => Math.floor(Math.random() * n), coin = (p) => Math.random() < p;
  applyValues({
    loopSec: P.loopSec, renderScale: P.renderScale, overscan: P.overscan, horizonY: P.horizonY, depthKind: P.depthKind,
    nAmp: +r(0, 0.025).toFixed(3), nScale: +r(1, 6).toFixed(1), nSpeed: +r(0.05, 0.5).toFixed(2),
    wAmp: coin(0.6) ? +r(0, 0.02).toFixed(3) : 0, wShape: pick(4), wMode: pick(3), wFreq: +r(1, 12).toFixed(1), wCycles: 1 + pick(4), wAngle: pick(360),
    wCX: +r(0.2, 0.8).toFixed(2), wCY: +r(0.2, 0.8).toFixed(2),
    dWarpAmt: coin(0.35) ? +r(0, 0.06).toFixed(3) : 0, vortexAmt: coin(0.2) ? +r(0.3, 2).toFixed(2) : 0,
    camPattern: pick(5), camAmt: +r(0.01, 0.06).toFixed(3), camCycles: 1 + pick(2),
    ptOn: coin(0.45), ptType: pick(4), ptDensity: 6 + pick(25), ptSpeed: +r(0.1, 0.9).toFixed(2), seed: 1 + pick(999),
    fgOn: coin(0.3), fgOpacity: +r(0.2, 0.6).toFixed(2), ryOn: coin(0.25), ryIntensity: +r(0.3, 0.9).toFixed(2), ryCount: 6 + pick(30),
    glOn: coin(0.15), litOn: coin(0.2), litBevel: +r(0.5, 2).toFixed(2),
  });
}
function resetAll() {
  applyValues({ depthKind: P.depthKind });
  fillPaint(mx, '#fff'); pushMask(); DEPTH.flat();
  pins.length = 0; selPin = -1; resetZoom();
  commit();
}

/* ============================== modes, guide, pointer ============================== */
const hint = $('hint');
const HINTS = COARSE ? {
  view: 'View: drag to pan, pinch to zoom, double-tap resets. Record a loop from Export.',
  mask: 'Mask: paint white where things should move, black where they stay still. Two fingers pan and zoom.',
  depth: 'Depth: paint the Depth value (white = near). Two fingers pan and zoom.',
  pins: 'Pins: tap to drop a pin (up to 8), drag to move it. Two fingers pan and zoom.',
} : {
  view: 'View: wheel zooms, drag pans, double-click resets. Record a loop from Export.',
  mask: 'Mask: paint white where things should move, black where they stay still. Right-drag pans, wheel zooms.',
  depth: 'Depth: paint the Depth value (white = near). Right-drag pans, wheel zooms.',
  pins: 'Pins: click to drop a pin (up to 8), drag to move it. Right-drag pans, wheel zooms.',
};
const TUT = {
  view: { title: 'QUICK START', tip: 'Animate any photo; every motion repeats exactly once per loop.', steps: [
    '<b>Open</b> a photo (top bar), drop one on the view, or load one from the <b>Shelf</b>.',
    'Try a <b>Preset</b>, or open <b>Flow warp</b>, <b>Particles</b> or <b>Fog</b>.',
    'Use <b>Mask</b> mode to choose what moves, and <b>Depth</b> for 3D parallax.',
    'When it looks right, <b>Export</b> a seamless MP4 or WebM loop.'] },
  mask: { title: 'WARP MASK: CHOOSE WHAT MOVES', tip: 'White moves, black stays still. It starts all white, so everything moves.', steps: [
    'In <b>Brush</b>, press <b>Mask: all off</b>; now nothing warps.',
    '<b>Paint white</b> over what should move: water, hair, smoke, clouds, fabric.',
    'Lower <b>Flow</b> for soft, feathered edges. Turn on <b>erase</b> to paint black.'] },
  depth: { title: 'DEPTH MAP: FAKE 3D PARALLAX', tip: 'Brightness is distance: white is near (moves most), black is far.', steps: [
    'Start from a generator in <b>Depth parallax</b> (Luminance, Detail, Horizon…).',
    'Paint over it with the <b>Depth value</b> from Brush.',
    'Pick a <b>Camera path</b> and raise <b>Amount</b> gently.'] },
  pins: { title: 'PUPPET PINS: LOCAL WOBBLE', tip: 'Pins bend the picture around a point: breathing, swaying, nodding. Up to 8.', steps: [
    '<b>Tap</b> the picture to drop a pin; drag to move it.',
    'The <b>Puppet pins</b> sliders edit the selected pin.'] },
};
const tutEl = $('tut');
let tutSeen = {};
try { tutSeen = JSON.parse(localStorage.getItem(TUTSTORE) || '{}'); } catch (e) { /* none */ }
function showTut(m) {
  const t = TUT[m]; if (!t) return;
  $('tutTitle').textContent = t.title; $('tutTip').textContent = t.tip;
  $('tutSteps').innerHTML = t.steps.map((s) => `<li>${s}</li>`).join('');
  tutEl.classList.add('show');
}
$('tutClose').onclick = () => tutEl.classList.remove('show');
$('btnHelp').onclick = () => (tutEl.classList.contains('show') ? tutEl.classList.remove('show') : showTut(MODE.m));
function setMode(m) {
  MODE.m = m;
  document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
  hint.textContent = HINTS[m];
  cv.style.cursor = m === 'view' ? 'grab' : 'crosshair';
  if (!tutSeen[m] && shows('top.guide')) { tutSeen[m] = 1; try { localStorage.setItem(TUTSTORE, JSON.stringify(tutSeen)); } catch (e) { /* ignore */ } showTut(m); }
  else tutEl.classList.remove('show');
}
document.querySelectorAll('#modeSeg button').forEach((b) => { b.onclick = () => setMode(b.dataset.m); });

function evUV(e) {
  const r = cv.getBoundingClientRect();
  return { u: (e.clientX - r.left) / r.width, v: 1 - (e.clientY - r.top) / r.height };
}
let painting = false, dragPin = false, lastPt = null, curPt = null, strokeUndo = null;
function stamp(ctx, u, v, css) {
  const x = u * MW, y = (1 - v) * MH, rad = P.brSize / cv.getBoundingClientRect().width * MW;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, css); g.addColorStop(1, css.replace(/[\d.]+\)$/, '0)'));
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill();
}
function paintStroke(e) {
  const { u, v } = evUV(e), isMask = MODE.m === 'mask', ctx = isMask ? mx : dx;
  const lum = isMask ? (P.brErase ? 0 : 255) : Math.round(P.brVal * 255);
  const css = `rgba(${lum},${lum},${lum},${P.brFlow})`;
  if (lastPt) {
    const steps = Math.max(1, Math.ceil(Math.hypot(u - lastPt.u, v - lastPt.v) * 100));
    for (let i = 1; i <= steps; i++) stamp(ctx, lastPt.u + (u - lastPt.u) * i / steps, lastPt.v + (v - lastPt.v) * i / steps, css);
  } else stamp(ctx, u, v, css);
  lastPt = { u, v };
  (isMask ? pushMask : pushDepth)();
}
function nearestPin(u, v) {
  const r = cv.getBoundingClientRect(), tol = (COARSE ? 22 : 12) / r.width;
  let best = -1, bd = tol;
  for (let i = 0; i < pins.length; i++) { const d = Math.hypot(pins[i].x - u, (pins[i].y - v) * r.height / r.width); if (d < bd) { bd = d; best = i; } }
  return best;
}
function syncSelPin() { if (selPin < 0) return; const p = pins[selPin]; p.r = P.pinR; p.amp = P.pinAmp; p.cyc = P.pinCycles; }
function selectPin(i) {
  selPin = i; if (i < 0) return;
  const p = pins[i]; P.pinR = p.r; P.pinAmp = p.amp; P.pinCycles = p.cyc;
  CTL.pinR.set(p.r); CTL.pinAmp.set(p.amp); CTL.pinCycles.set(p.cyc);
}

// pointers: one finger / left button = the mode's tool; two fingers = pinch + pan; right / middle button = pan
const ptrs = new Map();
let gesture = null, panDrag = null, lastTap = 0;
function endStroke() {
  if (painting) { painting = false; if (MODE.m === 'depth') P.depthKind = ''; lastPt = null; strokeUndo = null; commit(); }
  if (dragPin) { dragPin = false; commit(); }
}
function cancelStroke() {
  if (painting && strokeUndo) {
    const [ctx, snap, push] = strokeUndo;
    ctx.globalCompositeOperation = 'copy'; ctx.drawImage(snap, 0, 0); ctx.globalCompositeOperation = 'source-over'; push();
  }
  painting = false; dragPin = false; lastPt = null; strokeUndo = null;
}
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (busy) return;
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) {
    cancelStroke(); panDrag = null;
    const [a, b] = [...ptrs.values()];
    gesture = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    return;
  }
  if (ptrs.size > 2) return;
  if (e.button === 1 || e.button === 2 || MODE.m === 'view') {
    panDrag = { x: e.clientX, y: e.clientY }; cv.style.cursor = 'grabbing';
    if (MODE.m === 'view' && e.pointerType === 'touch') {
      const now = performance.now();
      if (now - lastTap < 320) { resetZoom(); lastTap = 0; } else lastTap = now;
    }
    return;
  }
  const { u, v } = evUV(e);
  if (MODE.m === 'mask' || MODE.m === 'depth') {
    const isMask = MODE.m === 'mask';
    strokeUndo = [isMask ? mx : dx, snapCanvas(isMask ? maskCv : depthCv), isMask ? pushMask : pushDepth];
    painting = true; lastPt = null; paintStroke(e);
  } else if (MODE.m === 'pins') {
    const hit = nearestPin(u, v);
    if (hit >= 0) { selectPin(hit); dragPin = true; }
    else if (pins.length < 8) {
      pins.push({ x: u, y: v, r: P.pinR, amp: P.pinAmp, cyc: P.pinCycles, ph: Math.random() * TAU });
      selPin = pins.length - 1; dragPin = true;
    } else toast('Up to 8 pins: delete one first');
  }
});
cv.addEventListener('pointermove', (e) => {
  curPt = evUV(e);
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    Z.x += cx - gesture.cx; Z.y += cy - gesture.cy;
    zoomAt(cx, cy, d / Math.max(1, gesture.d));
    gesture = { d, cx, cy };
    return;
  }
  if (panDrag) {
    if (Z.s > 1) { Z.x += e.clientX - panDrag.x; Z.y += e.clientY - panDrag.y; applyZoom(); }
    panDrag = { x: e.clientX, y: e.clientY };
    return;
  }
  if (painting) paintStroke(e);
  else if (dragPin && selPin >= 0) { pins[selPin].x = curPt.u; pins[selPin].y = curPt.v; }
});
function ptrUp(e) {
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) gesture = null;
  if (!ptrs.size) {
    if (panDrag) { panDrag = null; cv.style.cursor = MODE.m === 'view' ? 'grab' : 'crosshair'; }
    if (e.type === 'pointercancel') cancelStroke(); else endStroke();
  }
}
cv.addEventListener('pointerup', ptrUp);
cv.addEventListener('pointercancel', ptrUp);
cv.addEventListener('pointerleave', () => { curPt = null; });
cv.addEventListener('dblclick', () => { if (MODE.m === 'view') resetZoom(); });
view.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

function drawOverlay() {
  ox.clearRect(0, 0, ov.width, ov.height);
  if (MODE.m === 'view') return;
  if (MODE.m === 'mask' || MODE.m === 'depth') {
    ox.globalAlpha = 0.38; ox.drawImage(MODE.m === 'mask' ? maskCv : depthCv, 0, 0, ov.width, ov.height); ox.globalAlpha = 1;
    if (curPt && !COARSE) {
      const x = curPt.u * ov.width, y = (1 - curPt.v) * ov.height, rad = P.brSize / cv.getBoundingClientRect().width * ov.width;
      ox.strokeStyle = '#ffb84d'; ox.lineWidth = 1.5 * (devicePixelRatio || 1);
      ox.beginPath(); ox.arc(x, y, rad, 0, 7); ox.stroke();
    }
  }
  if (MODE.m === 'pins') {
    const k = devicePixelRatio || 1;
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i], x = p.x * ov.width, y = (1 - p.y) * ov.height;
      ox.strokeStyle = i === selPin ? '#ffb84d' : 'rgba(255,255,255,0.6)';
      ox.lineWidth = (i === selPin ? 2.5 : 1.5) * k;
      ox.beginPath(); ox.arc(x, y, 9 * k, 0, 7); ox.stroke();
      ox.beginPath(); ox.ellipse(x, y, p.r * ov.width, p.r * ov.height, 0, 0, 7);
      ox.setLineDash([5 * k, 6 * k]); ox.stroke(); ox.setLineDash([]);
      ox.fillStyle = ox.strokeStyle; ox.beginPath(); ox.arc(x, y, 3 * k, 0, 7); ox.fill();
    }
  }
}

/* ============================== render ============================== */
let texDepthNow = null;   // another look's depth map, while its small picture is drawn
const pinA = new Float32Array(32), pinB = new Float32Array(32);
function camOffset(phase) {
  const a = phase * TAU * P.camCycles;
  switch (P.camPattern) {
    case 1: return [Math.cos(a), Math.sin(a)];
    case 2: return [Math.sin(a), 0];
    case 3: return [0, Math.sin(a)];
    case 4: return [Math.sin(a), Math.sin(2 * a + 1.3) * 0.7];
    default: return [0, 0];
  }
}
function drawScene(t) {
  const phase = ((t % P.loopSec) + P.loopSec) % P.loopSec / P.loopSec;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.clearColor(0.05, 0.05, 0.06, 1); gl.clear(gl.COLOR_BUFFER_BIT);

  gl.useProgram(pMain);
  pinA.fill(0); pinB.fill(0);
  if (P.master) pins.forEach((p, i) => { pinA.set([p.x, p.y, p.r, p.amp], i * 4); pinB.set([p.cyc, p.ph, 0, 1], i * 4); });
  gl.uniform4fv(U.uPinA, pinA); gl.uniform4fv(U.uPinB, pinB);
  gl.uniform1f(U.uPhase, phase); gl.uniform1f(U.uTime, t);
  const co = camOffset(phase), flowOn = P.master && P.flowOn;
  gl.uniform2f(U.uCamOff, co[0], co[1]);
  gl.uniform1f(U.uParallax, P.master ? P.camAmt : 0);
  gl.uniform1f(U.uOverscan, P.overscan);
  gl.uniform1f(U.uDepthSign, P.depthInvert ? -1 : 1);
  gl.uniform1f(U.uNAmp, flowOn ? P.nAmp : 0); gl.uniform1f(U.uNScale, P.nScale); gl.uniform1f(U.uNSpeed, P.nSpeed);
  gl.uniform1f(U.uNSeamless, P.nSeamless ? 1 : 0); gl.uniform1f(U.uLoopSec, P.loopSec);
  gl.uniform1f(U.uWAmp, flowOn ? P.wAmp : 0); gl.uniform1f(U.uWFreq, P.wFreq); gl.uniform1f(U.uWCycles, P.wCycles);
  const wa = P.wAngle * Math.PI / 180;
  gl.uniform2f(U.uWDir, Math.cos(wa), Math.sin(wa));
  gl.uniform1f(U.uWShape, P.wShape); gl.uniform1f(U.uWMode, P.wMode); gl.uniform1f(U.uWFall, P.wFall);
  gl.uniform2f(U.uWCenter, P.wCX, P.wCY);
  gl.uniform1f(U.uDWarpAmt, flowOn ? P.dWarpAmt : 0); gl.uniform1f(U.uDWarpScale, P.dWarpScale);
  gl.uniform1f(U.uVortexAmt, flowOn ? P.vortexAmt : 0); gl.uniform1f(U.uVortexRad, P.vortexRad);
  gl.uniform1f(U.uLitOn, P.master && P.litOn ? 1 : 0);
  gl.uniform1f(U.uLitBevel, P.litBevel); gl.uniform1f(U.uLitSpecular, P.litSpecular);
  gl.uniform1f(U.uLitOrbitRad, P.litOrbitRad); gl.uniform1f(U.uLitHeight, P.litHeight);
  gl.uniform3fv(U.uLitColor, P.litColor);
  gl.uniform2f(U.uTexel, 1.5 / MW, 1.5 / MH);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texImg); gl.uniform1i(U.uImg, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texMask); gl.uniform1i(U.uMask, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texDepthNow || texDepth); gl.uniform1i(U.uDepth, 2);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufGridPos);
  gl.enableVertexAttribArray(aMain); gl.vertexAttribPointer(aMain, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufGridIdx);
  gl.drawElements(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0);

  if (P.master && (P.ptOn || P.fgOn || P.ryOn)) {
    gl.useProgram(pFX);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(UF.uPhase, phase); gl.uniform1f(UF.uLoopSec, P.loopSec);
    gl.uniform1f(UF.uAspect, cv.width / cv.height); gl.uniform1f(UF.uSeed, P.seed);
    gl.uniform1f(UF.uPtOn, P.ptOn ? 1 : 0); gl.uniform1f(UF.uPtType, P.ptType); gl.uniform1f(UF.uPtDensity, P.ptDensity);
    gl.uniform1f(UF.uPtSize, P.ptSize); gl.uniform1f(UF.uPtSpeed, P.ptSpeed); gl.uniform1f(UF.uPtOpacity, P.ptOpacity);
    gl.uniform3fv(UF.uPtColor, P.ptColor);
    gl.uniform1f(UF.uFgOn, P.fgOn ? 1 : 0); gl.uniform1f(UF.uFgOpacity, P.fgOpacity); gl.uniform1f(UF.uFgScale, P.fgScale);
    gl.uniform1f(UF.uFgSpeed, P.fgSpeed); gl.uniform1f(UF.uFgHeight, P.fgHeight); gl.uniform3fv(UF.uFgColor, P.fgColor);
    gl.uniform1f(UF.uRyOn, P.ryOn ? 1 : 0); gl.uniform1f(UF.uRyIntensity, P.ryIntensity); gl.uniform1f(UF.uRyCount, P.ryCount);
    gl.uniform1f(UF.uRySpeed, P.rySpeed); gl.uniform1f(UF.uRyFalloff, P.ryFalloff);
    gl.uniform2f(UF.uRyPos, P.ryX, P.ryY); gl.uniform3fv(UF.uRyColor, P.ryColor);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufQuad);
    gl.enableVertexAttribArray(aFX); gl.vertexAttribPointer(aFX, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.useProgram(pPost);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texScene); gl.uniform1i(UP.uTex, 3);
  gl.uniform1f(UP.uPhase, phase); gl.uniform1f(UP.uSeed, P.seed * 0.173);
  gl.uniform1f(UP.uGlOn, P.master && P.glOn ? 1 : 0);
  gl.uniform1f(UP.uRGB, P.glRGB); gl.uniform1f(UP.uRGBJit, P.glRGBJit);
  gl.uniform1f(UP.uBlockAmt, P.glBlockAmt); gl.uniform1f(UP.uBlockCount, P.glBlockCount); gl.uniform1f(UP.uBlockShift, P.glBlockShift);
  gl.uniform1f(UP.uTicks, Math.round(P.glSteps));
  gl.uniform1f(UP.uScan, P.glScan); gl.uniform1f(UP.uScanCount, P.glScanCount);
  gl.uniform1f(UP.uNoise, P.glNoise); gl.uniform1f(UP.uJitter, P.glJitter);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufQuad);
  gl.enableVertexAttribArray(aPost); gl.vertexAttribPointer(aPost, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
  if (!busy) {
    if (playing || pic.open()) tAcc += dt;
    if (!pic.open()) { if (small) { small = false; fitCanvas(); } drawScene(tAcc); }   // the pictures borrow the canvas while they are up
  }
  drawOverlay();
  requestAnimationFrame(frame);
}

/* ============================== transport ============================== */
const btnPlay = $('btnPlay'), btnMaster = $('btnMaster');
function setPlaying(on) { playing = on; btnPlay.textContent = on ? '❚❚ Pause' : '▶ Play'; }
btnPlay.onclick = () => setPlaying(!playing);
function setMaster(on, quiet) {
  P.master = on;
  btnMaster.textContent = on ? 'Animations on' : 'Animations off';
  btnMaster.classList.toggle('on-master', on); btnMaster.classList.toggle('off-master', !on);
  if (!quiet) commit();
}
btnMaster.onclick = () => setMaster(!P.master);

/* ============================== export ============================== */
function busyOn(on, txt) { busy = on; $('busy').hidden = !on; if (txt) $('busytxt').textContent = txt; }
$('busycancel').onclick = () => { cancelRender = true; };
let toast = (m) => console.log(m);
// Render at an exact size into the main canvas, run fn, then put the live size back.
async function withSize(w, h, fn) {
  const W0 = cv.width, H0 = cv.height;
  cv.width = w; cv.height = h; sizeFBO();
  try { return await fn(); } finally { cv.width = W0; cv.height = H0; sizeFBO(); drawScene(tAcc); }
}
function clampSize(w, h, even) {
  let W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
  if (Math.max(W, H) > MAXTEX) { const s = MAXTEX / Math.max(W, H); W = Math.floor(W * s); H = Math.floor(H * s); }
  if (even) { W -= W % 2; H -= H % 2; }
  return [W, H];
}
function renderStill(w, h) {
  const [W, H] = clampSize(w, h);
  return withSize(W, H, () => {
    drawScene(tAcc);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    out.getContext('2d').drawImage(cv, 0, 0);
    return out;
  });
}
async function recordVideo(fmt, w, h) {
  if (busy) return;
  const fps = [24, 30, 60][P.recFps | 0] || 30;
  const seconds = P.recLen === 1 ? P.recSec : P.loopSec;
  const N = Math.max(2, Math.round(seconds * fps));
  const [W, H] = clampSize(w, h, true);
  let enc = null, mime = null;
  if (fmt === 'mp4') {
    enc = await createH264(W, H, fps);
    if (!enc) { mime = pickRecorderMime('mp4'); if (!mime) { toast('MP4 is not supported in this browser: try WebM'); return; } }
  } else { mime = pickRecorderMime('webm'); if (!mime) { toast('WebM recording is not supported in this browser'); return; } }
  cancelRender = false; busyOn(true, 'Preparing…');
  try {
    await withSize(W, H, async () => {
      const live = mime ? startMediaRecorder(cv, fps, mime, true) : null;
      const t0 = performance.now();
      for (let i = 0; i < N && !cancelRender; i++) {
        drawScene(i / fps);
        if (enc) await enc.addCanvas(cv, i * 1e6 / fps, 1e6 / fps);
        else {   // MediaRecorder stamps frames in real time, so pace them at exactly 1/fps
          live.frame();
          const due = t0 + (i + 1) * 1000 / fps;
          await new Promise((r) => setTimeout(r, Math.max(0, due - performance.now())));
        }
        if (i % 3 === 0) { $('busytxt').textContent = `Rendering frame ${i + 1} / ${N}  (${W}×${H} · ${fps} fps)`; if (enc) await new Promise((r) => setTimeout(r, 0)); }
      }
      if (cancelRender) { enc?.abort(); if (live) await live.stop(); toast('Recording cancelled'); return; }
      $('busytxt').textContent = 'Finishing…';
      const blob = enc ? await enc.finish() : await live.stop();
      const ext = enc || mime.includes('mp4') ? 'mp4' : 'webm';
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `motion-studio.${ext}`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(`Saved ${N} frames (${(blob.size / 1048576).toFixed(1)} MB)`);
    });
  } catch (e) { console.error(e); enc?.abort(); toast('Video export failed: ' + e.message); }
  finally { busyOn(false); }
}

/* ============================== keys ============================== */
addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' && e.target.type === 'text' || tag === 'textarea' || e.target.isContentEditable) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' && (tag === 'body' || tag === 'canvas')) { e.preventDefault(); setPlaying(!playing); }
  else if ('1234'.includes(e.key) && e.key.length === 1 && shows('top.modes')) setMode(['view', 'mask', 'depth', 'pins'][+e.key - 1]);
  else if ((e.key === 'm' || e.key === 'M') && shows('top.master')) setMaster(!P.master);
});

/* ============================== looks: moving pictures, variations, Evolve, Surprise me ============================== */
const shows = (id) => !!window.__kit && window.__kit.itemShown(id);
const SESSION = ['master', 'loopSec', 'renderScale', 'horizonY', 'recLen', 'recSec', 'recFps', 'brSize', 'brFlow', 'brVal', 'brErase'];   // these stay as they are when a look comes in
let small = false;   // the canvas has the size of the small pictures
const lookNamed = (name) => LOOKS.flatMap((g) => g[1]).find((l) => l[0] === name);
const mine = () => Object.fromEntries(SESSION.map((k) => [k, P[k]]));
const lookOf = ([, depth, vals]) => ({ P: Object.assign(clone(DEFAULTS), vals, mine()), depth: P.depthKind === '' || !depth ? P.depthKind : depth, pins: [] });
const nowLook = () => ({ P: clone(P), depth: P.depthKind, pins: clone(pins) });
function adoptLook(l) {
  commit();
  P = Object.assign(clone(DEFAULTS), l.P, mine(), { master: true, depthKind: P.depthKind }); pins = clone(l.pins); selPin = Math.min(selPin, pins.length - 1);
  if (l.depth && l.depth !== P.depthKind) DEPTH[l.depth]();
  for (const k in CTL) CTL[k].set(P[k]);
  setMaster(true, true); setPlaying(true); commit();
}
// Draws looks into canvases that all have the same size, at the current moment of the loop
function paint(items) {
  if (busy || !items.length) return;
  const w = items[0][1].width, h = items[0][1].height, was = P, pinsWas = pins, tex = texDepthNow;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; sizeFBO(); }
  small = true;
  for (const [l, c] of items) {
    const t = depthTex(l.depth); P = l.P; pins = l.pins; texDepthNow = t;
    try { drawScene(tAcc); } finally { P = was; pins = pinsWas; texDepthNow = tex; }
    c.getContext('2d').drawImage(cv, 0, 0);
  }
}
pic = new OnPicture({
  version: VERSION, stage: view, live: paint, aspect: () => imgW / imgH, toast: (m) => toast(m), ready: () => !busy,
  photo: () => $('file').click(),
  looks: () => LOOKS.map(([g, l]) => [g, l.map((x) => ({ key: x[0], name: x[0], look: lookOf(x) }))]),
  pick: (k) => adoptLook(lookOf(lookNamed(k))), state: nowLook, adopt: adoptLook,
  breed: (l, k) => breed(l, k * 1.3), surprise: () => surprise(Object.assign(clone(DEFAULTS), mine()), P.depthKind),
  moved: () => Z.s !== 1 || Z.x !== 0 || Z.y !== 0, resetView: resetZoom,
  playing: () => playing && P.master, toggle: () => { if (!P.master) { setMaster(true); setPlaying(true); } else setPlaying(!playing); },
});

/* ============================== boot ============================== */
upload(texImg, srcImage); freshMaps(); fitCanvas();
setMaster(P.master, true);
setMode('view');
resetHistory();
requestAnimationFrame(frame);

window.motionStudio = {
  VERSION, P: () => P, PRESETS,
  open: () => $('file').click(), loadFile, undo, redo,
  canUndo: () => hi > 0, canRedo: () => hi < hist.length - 1,
  onHistory(fn) { syncHistory = fn; },
  setToast(fn) { toast = fn; },
  pic, shown: () => { if (!shows('top.modes') && MODE.m !== 'view') setMode('view'); if (!shows('top.guide')) tutEl.classList.remove('show'); layout(); },
  applyPreset: (name) => {
    applyValues({ ...(PRESETS[name] || {}), depthKind: P.depthKind });
    // light and parallax need a depth map: make one if there is none yet
    const l = lookNamed(name); if (l && l[1] && P.depthKind === 'flat') { DEPTH[l[1]](); commit(); }
  },
  randomize, resetAll, renderStill, recordVideo,
  size: () => { if (small) fitCanvas(); return [cv.width, cv.height]; }, aspect: () => imgW / imgH,
  frameBlob: () => new Promise((res) => renderStill(cv.width, cv.height).then((c) => c.toBlob(res, 'image/png'))),
};

if (window.SnickerShelf) {
  window.SnickerShelf.mount({
    app: 'MotionStudio',
    button: $('shelfBtn'),
    onImage: (file) => loadFile(file),
    getImage: () => window.motionStudio.frameBlob(),
  });
}
