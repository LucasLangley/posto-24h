// POSTO 24H — plantão da madrugada. Se algo mudou, ligue pra central.
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BILHETES, SECRETOS, CENTRAL, FALAS, FINAIS } from './historia.js';

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const EYE = 1.65;

// ================================================================ render
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // no r182+ o PCF já é suave
renderer.shadowMap.autoUpdate = false; // a sombra (só da lanterna) é recalculada só com a lanterna ligada
$('app').appendChild(renderer.domElement);

const NIGHT = new THREE.Color(0x020306), DAWN = new THREE.Color(0x7d8aa6);
const scene = new THREE.Scene();
scene.background = NIGHT.clone();
scene.fog = new THREE.FogExp2(0x020306, 0.042);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 220);
camera.layers.enable(3); // layer 3 = monitor do CFTV (a câmera do CFTV não vê ele)
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// bloom só no que é bem mais claro que o resto (lâmpadas, visores, faróis)
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.3, 1.2);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const fx = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.07 }, uAb: { value: 0.004 }, uGlitch: { value: 0 }, uRed: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uGrain,uAb,uGlitch,uRed; varying vec2 vUv;
    float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv=vUv;
      if(uGlitch>0.){
        float l=floor(uv.y*48.);
        float on=step(.62, r(vec2(l*.37, floor(uTime*18.))));
        uv.x += (r(vec2(l, floor(uTime*24.)))-.5)*.09*uGlitch*on;
      }
      vec2 d=uv-.5; float ab=uAb*(.4+length(d)*2.)+uGlitch*.012;
      vec3 c=vec3(texture2D(tDiffuse,uv+d*ab).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv-d*ab).b);
      c += (r(uv*vec2(1733.,977.)+fract(uTime*7.))-.5)*uGrain;
      c *= mix(.25,1.,smoothstep(.95,.3,length(d*vec2(1.2,1.))));
      c = mix(c, vec3(c.r*1.3+.05, c.g*.35, c.b*.35), uRed);
      gl_FragColor=vec4(c,1.);
    }`,
});
composer.addPass(fx);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

// ================================================================ texturas (tudo em canvas, zero arquivo)
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.userData = { c, g, w, h };
  return t;
}
function redraw(t, draw) { const { g, w, h } = t.userData; g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; }
function speckle(g, w, h, n, col, a) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${col},${rnd(a)})`; g.fillRect(rnd(w), rnd(h), rnd(1, 3), rnd(1, 3)); } }

const T = {
  concrete: canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5b5a56'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 9000, '20,20,20', 0.25); speckle(g, w, h, 4000, '160,155,145', 0.15);
    g.strokeStyle = 'rgba(15,15,15,.55)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(10,10,8,${rnd(0.08, 0.2)})`; g.beginPath(); g.ellipse(rnd(w), rnd(h), rnd(20, 90), rnd(10, 50), rnd(3), 0, 7); g.fill(); }
  }, [14, 8]),
  asphalt: canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, '90,90,90', 0.3);
    g.fillStyle = '#b8902a'; for (let x = 0; x < w; x += 128) g.fillRect(x, h / 2 - 3, 70, 6);
    g.fillStyle = 'rgba(200,200,190,.5)'; g.fillRect(0, 6, w, 3); g.fillRect(0, h - 9, w, 3);
  }, [60, 1]),
  tile: canvasTex(256, 256, (g, w, h) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#bdb6a3' : '#a39b87'; g.fillRect(x * 64, y * 64, 64, 64); }
    g.strokeStyle = '#6b6455'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
    speckle(g, w, h, 1500, '40,35,25', 0.15);
  }, [9, 6]),
  ground: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#0d0f0a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3000, '40,50,25', 0.4); }, [80, 80]),
  wall: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9c2ad'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2500, '90,80,60', 0.12);
    const gr = g.createLinearGradient(0, h, 0, h * 0.6); gr.addColorStop(0, 'rgba(60,50,30,.35)'); gr.addColorStop(1, 'rgba(60,50,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, [4, 1]),
};

const label = (w, h, draw) => canvasTex(w, h, draw);
const pumpTex = [0, 1, 2].map(() => label(256, 128, () => {}));
function drawPump(t, a, b) {
  redraw(t, (g, w, h) => {
    g.fillStyle = '#081208'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7dff8a'; g.font = 'bold 40px Courier New'; g.textAlign = 'right';
    g.fillText(a, w - 14, 50); g.font = 'bold 30px Courier New'; g.fillText(b, w - 14, 100);
    g.fillStyle = '#3c6b40'; g.font = '14px Courier New'; g.textAlign = 'left'; g.fillText('R$', 10, 30); g.fillText('LITROS', 10, 95);
  });
}
const priceTex = label(256, 320, () => {});
function drawPrices(lines, warn) {
  redraw(priceTex, (g, w, h) => {
    g.fillStyle = '#0e0e10'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c7372b'; g.fillRect(0, 0, w, 70);
    g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('★ ESTRELA', w / 2, 46);
    g.font = 'bold 22px Arial';
    lines.forEach(([n, v], i) => {
      g.textAlign = 'left'; g.fillStyle = '#ddd'; g.fillText(n, 14, 115 + i * 62);
      g.textAlign = 'right'; g.fillStyle = warn ? '#ff3b2f' : '#ffcf3a'; g.font = 'bold 34px Courier New'; g.fillText(v, w - 12, 117 + i * 62); g.font = 'bold 22px Arial';
    });
  });
}
const plateTex = label(256, 84, () => {});
function drawPlate(txt) {
  redraw(plateTex, (g, w, h) => {
    g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d3f9a'; g.fillRect(0, 0, w, 20);
    g.fillStyle = '#fff'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.fillText('BRASIL', w / 2, 15);
    g.fillStyle = '#111'; g.font = 'bold 48px Courier New'; g.fillText(txt, w / 2, 70);
    g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  });
}
const posterTex = label(320, 440, () => {});
function drawPoster(extra) {
  redraw(posterTex, (g, w, h) => {
    g.fillStyle = '#e6dcc0'; g.fillRect(0, 0, w, h); speckle(g, w, h, 900, '120,100,60', 0.2);
    g.fillStyle = '#2a241a'; g.font = 'bold 18px Courier New'; g.fillText('REGRAS DO TURNO', 20, 40);
    g.font = '15px Courier New';
    const L = ['1. Faça a ronda toda hora:', '   bombas e banheiro.', '2. Tudo igual? Bata o ponto.', '3. Algo diferente? Ligue', '   pra central (tel. vermelho).', '4. Não converse com ninguém', '   depois da meia-noite.', '5. Não atenda o orelhão.'];
    L.forEach((l, i) => g.fillText(l, 20, 80 + i * 26));
    if (extra) { g.fillStyle = '#8a1a12'; g.font = 'italic bold 19px Courier New'; g.fillText('6. Ele já está aqui dentro.', 20, 80 + 8 * 26 + 20); }
    g.fillStyle = '#2a241a'; g.font = 'italic 15px Courier New'; g.fillText('— Seu Antônio', 150, h - 30);
  });
}
const tvTex = canvasTex(96, 72, () => {});
tvTex.magFilter = THREE.NearestFilter;
const faceImg = (faceless) => canvasTex(256, 320, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h / 2, w * 0.55);
  gr.addColorStop(0, '#e9e0d0'); gr.addColorStop(0.7, '#a1957f'); gr.addColorStop(1, 'rgba(50,45,40,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.46, h * 0.48, 0, 0, 7); g.fill();
  if (faceless) { g.fillStyle = 'rgba(80,70,60,.25)'; g.beginPath(); g.ellipse(w / 2, h * 0.6, 40, 14, 0, 0, 7); g.fill(); return; }
  for (const s of [-1, 1]) {
    const ex = w / 2 + s * w * 0.19, ey = h * 0.42;
    const eg = g.createRadialGradient(ex, ey, 2, ex, ey, 36);
    eg.addColorStop(0, '#000'); eg.addColorStop(0.6, '#050303'); eg.addColorStop(1, 'rgba(20,10,10,0)');
    g.fillStyle = eg; g.beginPath(); g.ellipse(ex, ey, 31, 40, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(10,4,4,.75)'; g.fillRect(ex - 3, ey + 22, 6, 40 + rnd(40));
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey + 2, 2.3, 0, 7); g.fill();
  }
  const mg = g.createRadialGradient(w / 2, h * 0.76, 4, w / 2, h * 0.76, 44);
  mg.addColorStop(0, '#000'); mg.addColorStop(0.8, '#140606'); mg.addColorStop(1, 'rgba(30,10,10,0)');
  g.fillStyle = mg; g.beginPath(); g.ellipse(w / 2, h * 0.76, 27, 48, 0, 0, 7); g.fill();
});
const FACE = faceImg(false), BLANK = faceImg(true);

// ================================================================ materiais e helpers
const std = (o) => new THREE.MeshStandardMaterial(o);
const M = {
  concrete: std({ map: T.concrete, roughness: 0.95 }),
  asphalt: std({ map: T.asphalt, roughness: 0.9 }),
  tile: std({ map: T.tile, roughness: 0.35, metalness: 0.05 }),
  ground: std({ map: T.ground, roughness: 1 }),
  wall: std({ map: T.wall, roughness: 0.9 }),
  ceil: std({ color: 0x8f8b80, roughness: 1 }),
  dark: std({ color: 0x1a1a1c, roughness: 0.7 }),
  metal: std({ color: 0x6d6f73, roughness: 0.45, metalness: 0.6 }),
  red: std({ color: 0xa3241c, roughness: 0.6 }),
  white: std({ color: 0xd8d6cf, roughness: 0.6 }),
  glass: std({ color: 0x1a2a33, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, depthWrite: false, side: THREE.DoubleSide }),
  carGlass: std({ color: 0x0a0d10, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.5, depthWrite: false }),
  wood: std({ color: 0x4a3524, roughness: 0.8 }),
  orange: std({ color: 0xd4692a, roughness: 0.6, side: THREE.DoubleSide }),
  tree: std({ color: 0x07100a, roughness: 1 }),
  shelf: std({ color: 0x9da1a6, roughness: 0.5, metalness: 0.4 }),
};
const glow = (hex, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), fog: false });

const COL = [];
const solid = (x0, z0, x1, z1) => { const c = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), on: true }; COL.push(c); return c; };
function box(w, h, d, mat, x, y, z, parent = scene, col = false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); parent.add(m);
  if (col) m.userData.col = solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  return m;
}
function plane(w, h, mat, x, y, z, ry = 0, rx = 0, parent = scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); parent.add(m); return m;
}
const W = { roadLines: [] }; // tudo que as anomalias mexem

// ================================================================ cenário
scene.add(new THREE.HemisphereLight(0x1b2436, 0x060504, 0.35));
W.hemi = scene.children[scene.children.length - 1];

// chão
plane(500, 500, M.ground, 0, -0.02, 0, 0, -Math.PI / 2);
plane(60, 30, M.concrete, 0, 0, -15, 0, -Math.PI / 2);
W.road = plane(500, 9, M.asphalt, 0, 0.005, -34.5, 0, -Math.PI / 2);
plane(18, 12, M.tile, 0, 0.012, 6, 0, -Math.PI / 2);

// ---- loja de conveniência (x -9..9, z 0..12)
box(0.2, 3.4, 12, M.wall, -9, 1.7, 6, scene, true);
box(0.2, 3.4, 12, M.wall, 9, 1.7, 6, scene, true);
box(18.2, 3.4, 0.2, M.wall, 0, 1.7, 12, scene, true);
for (const s of [-1, 1]) {
  box(8, 0.5, 0.2, M.wall, s * 5, 0.25, 0, scene, true);
  plane(8, 2.5, M.glass, s * 5, 1.75, 0);
  for (let x = 1; x <= 9; x += 2) box(0.08, 3, 0.14, M.dark, s * x, 1.5, 0);
}
box(18.2, 0.45, 0.22, M.wall, 0, 3.18, 0);
box(18.4, 0.2, 12.4, M.ceil, 0, 3.45, 6);
const fascia = label(1024, 64, (g, w, h) => { g.fillStyle = '#0f3d2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f1e6'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.fillText('CONVENIÊNCIA  •  24 HORAS', w / 2, 46); });
plane(18.2, 0.6, new THREE.MeshBasicMaterial({ map: fascia, color: 0x9a9a9a }), 0, 3.15, -0.13, Math.PI);
// luzes de dentro
W.storePanels = [];
for (const [x, z] of [[-5, 4], [-5, 8.5], [1, 4], [1, 8.5], [5.5, 3.6]]) W.storePanels.push(box(1.3, 0.04, 0.45, glow(0xe8f6ff, 1.6), x, 3.33, z));
// uma luz embaixo de cada luminária (mesma ordem de W.storePanels; a 4 é a do caixa)
// três luzes: cada uma no meio do seu par de luminárias (0: panels 0-1, 1: panels 2-3, 2: a do caixa)
W.storeLights = [[-5, 6.25], [1, 6.25], [5.5, 3.6]].map(([x, z]) => { const l = new THREE.PointLight(0xdcefff, 20, 16, 1.6); l.position.set(x, 3.05, z); scene.add(l); return l; });
// gôndolas
const PAL = [0xc0392b, 0xe67e22, 0xf1c40f, 0x27ae60, 0x2980b9, 0x8e44ad, 0xecf0f1, 0x16a085, 0xd35400, 0x7f8c8d];
W.gondolas = []; W.gondolaProc = [];
for (const gz of [5, 8.5]) {
  W.gondolaProc.push(box(5, 1.55, 0.3, M.shelf, -4, 0.78, gz, scene, true));
  solid(-6.5, gz - 0.45, -1.5, gz + 0.45);
  for (const y of [0.12, 0.55, 0.98, 1.41]) W.gondolaProc.push(box(5, 0.03, 0.85, M.shelf, -4, y, gz));
  const n = 22 * 3 * 2, im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.26, 0.15), std({ roughness: 0.5 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(); let k = 0;
  for (const side of [-1, 1]) for (const y of [0.12, 0.55, 0.98]) for (let i = 0; i < 22; i++) {
    const sy = rnd(0.75, 1.35); sc.set(1, sy, 1); p.set(-6.35 + i * 0.226, y + 0.015 + 0.13 * sy, gz + side * 0.27);
    m4.compose(p, q, sc); im.setMatrixAt(k, m4); im.setColorAt(k, new THREE.Color(PAL[Math.floor(rnd(PAL.length))])); k++;
  }
  scene.add(im); W.gondolas.push(im);
}
// geladeiras
W.fridgeProc = [box(6.2, 2.3, 0.75, M.dark, -5, 1.15, 11.55, scene, true)];
const fridgeTex = label(512, 192, (g, w, h) => {
  g.fillStyle = '#9fd8ff'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 26; i++) { g.fillStyle = ['#b22', '#e83', '#2a5', '#eee', '#226'][(i + r) % 5]; g.fillRect(8 + i * 19.3, 14 + r * 62, 12, 46); }
  g.fillStyle = '#334'; for (let i = 1; i < 4; i++) g.fillRect(i * w / 4 - 2, 0, 4, h);
});
W.fridgeProc.push(plane(6, 2, new THREE.MeshBasicMaterial({ map: fridgeTex, color: 0x8899aa }), -5, 1.2, 11.16, Math.PI));

// café
box(1, 0.9, 0.6, M.wood, 2.5, 0.45, 11.6, scene, true);
W.coffeeProc = box(0.5, 0.7, 0.45, M.dark, 2.5, 1.25, 11.6);
box(0.05, 0.05, 0.02, glow(0xff2a1a, 2), 2.65, 1.45, 11.37);
W.cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.1, 10), M.white); W.cup.position.set(2.05, 0.95, 11.4); scene.add(W.cup);
W.cupFill = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10), std({ color: 0x2a1508 })); W.cupFill.rotation.x = -Math.PI / 2; W.cupFill.position.set(2.05, 0.995, 11.4); scene.add(W.cupFill);
W.puddle = new THREE.Mesh(new THREE.CircleGeometry(0.9, 24), std({ color: 0x3a0303, roughness: 0.05, metalness: 0.2 })); W.puddle.rotation.x = -Math.PI / 2; W.puddle.position.set(2.4, 0.02, 10.7); W.puddle.scale.set(1, 0.6, 1); scene.add(W.puddle);
// balcão
W.counterProc = [box(4.6, 1.0, 0.8, M.wood, 5.3, 0.5, 2.4, scene, true)];
W.counterProc.push(box(4.8, 0.05, 0.95, M.dark, 5.3, 1.02, 2.4));
W.counterProc.push(box(0.45, 0.22, 0.4, M.dark, 4.2, 1.15, 2.3));
// CFTV
const cctvRT = new THREE.WebGLRenderTarget(320, 240);
const cctvCam = new THREE.PerspectiveCamera(78, 4 / 3, 0.1, 40);
cctvCam.position.set(-0.8, 3.1, 0.5); cctvCam.lookAt(6, 0.9, 4.6); cctvCam.layers.enable(2);
box(0.25, 0.2, 0.3, M.dark, -0.8, 3.25, 0.4);
const monMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: cctvRT.texture }, time: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D t; uniform float time; varying vec2 vUv;
    float r(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
    void main(){ vec3 c=texture2D(t,vUv).rgb; float g=dot(c,vec3(.3,.59,.11)); g=pow(clamp(g*1.3,0.,1.),.85);
      g+=(r(vUv*400.+time)-.5)*.18; g*=.82+.18*sin(vUv.y*300.+time*8.);
      if(vUv.x<.3 && vUv.y>.9) g+= step(.5,fract(time*.5))*.0;
      gl_FragColor=vec4(g*.78,g,g*.84,1.); }`,
});
// monitor de CFTV: um CRT velho de 14", com moldura, traseira afunilada, botões e LED
// (fica no segundo módulo do balcão, à direita da registradora, que ocupa x 5,55–6,05)
W.monGroup = new THREE.Group(); W.monGroup.position.set(6.9, 1.02, 2.4); scene.add(W.monGroup);
{
  const plast = std({ color: 0x2b2b2e, roughness: 0.55 }), plast2 = std({ color: 0x202022, roughness: 0.7 });
  box(0.36, 0.025, 0.3, plast2, 0, 0.0125, -0.02, W.monGroup); // pé
  box(0.48, 0.4, 0.06, plast, 0, 0.245, 0.12, W.monGroup); // moldura
  box(0.42, 0.35, 0.24, plast2, 0, 0.235, -0.03, W.monGroup); // corpo
  box(0.3, 0.25, 0.12, plast2, 0, 0.225, -0.2, W.monGroup); // traseira do tubo
  for (let i = 0; i < 4; i++) box(0.025, 0.012, 0.01, M.dark, 0.08 + i * 0.035, 0.065, 0.152, W.monGroup); // botões
  box(0.012, 0.012, 0.01, glow(0x44ff66, 2.5), 0.2, 0.065, 0.152, W.monGroup); // LED de energia
}
const mon = plane(0.4, 0.3, monMat, 0, 0.265, 0.151, 0, 0, W.monGroup);
mon.layers.set(3);
const camLbl = label(128, 32, (g) => { g.fillStyle = '#cfe'; g.font = 'bold 18px Courier New'; g.fillText('CAM 01 ●REC', 4, 22); });
const camLblM = plane(0.13, 0.033, new THREE.MeshBasicMaterial({ map: camLbl, transparent: true }), -0.12, 0.385, 0.152, 0, 0, W.monGroup); camLblM.layers.set(3);
// telefone vermelho (= tem anomalia): aparelho de mesa com teclado, gancho, fone e fio enrolado
// (fica no primeiro módulo, longe da registradora que ocupa x 3,25–3,75)
const phone = new THREE.Group(); phone.position.set(4.5, 1.02, 2.35); phone.rotation.y = -0.25; scene.add(phone);
{
  const vermelho = std({ color: 0x9c160e, roughness: 0.32, metalness: 0.05 });
  const tecladoTex = canvasTex(64, 48, (g, w, h) => { g.fillStyle = '#7a120b'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9e2d2'; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(8 + c * 18, 4 + r * 11, 12, 7); });
  box(0.22, 0.05, 0.19, vermelho, 0, 0.025, 0, phone); // base
  const deck = box(0.2, 0.025, 0.11, vermelho, 0, 0.06, 0.035, phone); deck.rotation.x = 0.32; // tampo inclinado
  const tecl = plane(0.12, 0.085, std({ map: tecladoTex, roughness: 0.5 }), 0, 0.074, 0.04, 0, -Math.PI / 2 + 0.32, phone);
  for (const s of [-1, 1]) box(0.03, 0.035, 0.05, vermelho, s * 0.075, 0.07, -0.055, phone); // gancho
  const fone = new THREE.Group(); fone.position.set(0, 0.1, -0.055); phone.add(fone);
  const cabo = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.15, 4, 10), vermelho); cabo.rotation.z = Math.PI / 2; fone.add(cabo);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.035, 14), vermelho); p.position.set(s * 0.095, -0.012, 0); fone.add(p); }
  // fio enrolado: espiral ao longo de uma curva que desce do fone até a lateral da base
  const pts = [];
  for (let i = 0; i <= 240; i++) {
    const t = i / 240, a = t * Math.PI * 2 * 22;
    const x = -0.12 - 0.05 * Math.sin(t * Math.PI), y = 0.09 - 0.07 * Math.sin(t * Math.PI) - 0.02 * t, z = -0.055 + 0.1 * t;
    pts.push(new THREE.Vector3(x + Math.cos(a) * 0.008, y + Math.sin(a) * 0.008, z));
  }
  phone.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, 0.0028, 5), std({ color: 0x7a100a, roughness: 0.5 })));
  box(0.012, 0.012, 0.012, glow(0xff3020, 3), 0.08, 0.055, 0.085, phone); // luz de chamada
}
// relógio de ponto (= tudo normal), na parede direita
const punch = new THREE.Group(); punch.position.set(8.86, 1.35, 4.6); scene.add(punch);
box(0.14, 0.5, 0.36, M.metal, 0, 0, 0, punch);
plane(0.26, 0.12, glow(0x66ff88, 0.9), -0.075, 0.1, 0, -Math.PI / 2, 0, punch);
box(0.06, 0.1, 0.2, M.dark, -0.09, -0.12, 0, punch);
for (let i = 0; i < 6; i++) box(0.02, 0.18, 0.09, M.white, -0.02, -0.05, -0.5 - i * 0.11, punch);
// áreas de clique generosas (invisíveis)
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
box(0.4, 1.1, 0.9, hitMat, -0.1, 0.1, -0.2, punch);
box(0.6, 0.6, 0.6, hitMat, 0, 0.2, 0, phone);
// relógio de parede
W.clock = new THREE.Group(); W.clock.position.set(8.87, 2.55, 4.6); scene.add(W.clock);
const clockFace = label(256, 256, (g, w) => {
  g.fillStyle = '#efeadc'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.lineWidth = 8; g.strokeStyle = '#222'; g.stroke();
  g.fillStyle = '#222'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillText(i, 128 + Math.sin(a) * 95, 128 - Math.cos(a) * 95); }
});
plane(0.5, 0.5, std({ map: clockFace, roughness: 0.7 }), -0.01, 0, 0, -Math.PI / 2, 0, W.clock);
W.hands = [0.13, 0.19, 0.21].map((len, i) => {
  const p = new THREE.Group(); p.position.x = -0.02 - i * 0.004; W.clock.add(p);
  box(0.006, len, i === 2 ? 0.006 : 0.016, i === 2 ? M.red : M.dark, 0, len / 2 - 0.02, 0, p);
  return p;
});
W.clockDir = 1; W.clockSpin = 0;
// cartaz de regras
plane(0.8, 1.1, std({ map: posterTex, roughness: 0.9 }), 8.88, 1.65, 6.9, -Math.PI / 2);
// TV velha de tubo no canto, num suporte de parede, virada pra loja (a frente aponta pra +x)
{
  const tv = new THREE.Group(); tv.position.set(-8.3, 2.45, 1.4); tv.rotation.y = -0.45; scene.add(tv);
  const casca = std({ color: 0x2a2826, roughness: 0.6 }), casca2 = std({ color: 0x1e1d1c, roughness: 0.75 }), ferro = std({ color: 0x3a3a3c, roughness: 0.5, metalness: 0.6 });
  // moldura em 4 peças em volta da tela (assim a tela fica embutida, não colada na frente)
  for (const s of [-1, 1]) box(0.05, 0.06, 0.66, casca, 0.27, 0.22 + s * 0.22, 0, tv);
  for (const s of [-1, 1]) box(0.05, 0.38, 0.07, casca, 0.271, 0.22, s * 0.295, tv);
  box(0.42, 0.46, 0.6, casca2, 0.04, 0.22, 0, tv); // corpo
  box(0.26, 0.34, 0.42, casca2, -0.28, 0.21, 0, tv); // traseira do tubo
  box(0.02, 0.04, 0.12, M.dark, 0.3, 0.02, 0.2, tv); // botões embaixo da tela
  box(0.012, 0.012, 0.012, glow(0xff3020, 2.2), 0.3, 0.02, 0.27, tv); // LED de standby
  // suporte de parede: bandeja embaixo da TV e braço até a parede
  box(0.5, 0.03, 0.5, ferro, 0, -0.02, 0, tv);
  box(0.55, 0.04, 0.04, ferro, -0.3, -0.04, 0, tv);
  box(0.04, 0.3, 0.12, ferro, -0.58, 0.08, 0, tv);
  W.tv = plane(0.54, 0.38, new THREE.MeshBasicMaterial({ map: tvTex, color: 0x8a8a8a }), 0.255, 0.22, 0, Math.PI / 2, 0, tv);
}


// ---- cobertura das bombas
for (const x of [-4.5, 4.5]) for (const z of [-9.4, -16.6]) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 5, 12), M.white); c.position.set(x, 2.5, z); scene.add(c);
}
box(22, 0.7, 14, std({ color: 0x6f6d68, roughness: 0.9 }), 0, 5.35, -13);
const fasciaP = label(1024, 64, (g, w, h) => { g.fillStyle = '#a3241c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 42px Arial'; g.textAlign = 'center'; g.fillText('★  POSTO ESTRELA  ★', w / 2, 47); });
const fMat = new THREE.MeshBasicMaterial({ map: fasciaP, color: 0xbbbbbb });
plane(22, 0.7, fMat, 0, 5.35, -20.01, Math.PI); plane(22, 0.7, fMat, 0, 5.35, -5.99);
W.canopyPanels = [];
for (const x of [-7, 0, 7]) for (const z of [-12, -14]) W.canopyPanels.push(plane(2.6, 0.9, glow(0xfff2dc, 2.2), x, 4.99, z, 0, Math.PI / 2));
W.canopyLights = [-7, 0, 7].map((x) => { const l = new THREE.PointLight(0xffecd2, 26, 24, 1.7); l.position.set(x, 4.6, -13); scene.add(l); return l; });
// ilhas e bombas
function makePump(x, tex, rusty) {
  const g = new THREE.Group(); g.position.set(x, 0, -13); scene.add(g);
  box(1.4, 0.18, 7, M.concrete, 0, 0.09, 0, g);
  const body = rusty ? std({ color: 0x5a3a22, roughness: 1 }) : M.red;
  box(0.9, 1.9, 0.55, body, 0, 1.13, 0, g);
  box(0.95, 0.25, 0.6, rusty ? M.dark : M.white, 0, 2.2, 0, g);
  for (const s of [1, -1]) {
    plane(0.62, 0.32, new THREE.MeshBasicMaterial({ map: tex, color: 0xdddddd }), 0, 1.55, s * 0.28, s > 0 ? 0 : Math.PI, 0, g);
    box(0.12, 0.3, 0.12, M.dark, 0.38, 1.0, s * 0.3, g);
  }
  g.userData.col = solid(x - 0.7, -16.5, x + 0.7, -9.5);
  return g;
}
W.pumps = [makePump(-4.5, pumpTex[0]), makePump(4.5, pumpTex[1])];
W.extraPump = makePump(0, pumpTex[2], true);
// placa de preços
W.priceProc = [box(0.4, 5, 0.4, M.metal, -20, 2.5, -27, scene, true), box(2.5, 3.1, 0.35, M.dark, -20, 6.3, -27)];
const pMat = new THREE.MeshBasicMaterial({ map: priceTex, color: 0xbbbbbb });
W.pricePlanes = [plane(2.3, 2.9, pMat, -20, 6.3, -27.19, Math.PI), plane(2.3, 2.9, pMat, -20, 6.3, -26.81)];
// poste de sódio
box(0.2, 7, 0.2, M.metal, 10, 3.5, -29, scene, true);
box(0.15, 0.15, 1.6, M.metal, 10, 6.95, -29.8);
W.lampHead = box(0.5, 0.15, 0.3, glow(0xffa64a, 2.5), 10, 6.85, -30.5);
W.lamp = new THREE.PointLight(0xff9a3c, 26, 24, 1.6); W.lamp.position.set(10, 6.5, -30.5); scene.add(W.lamp);

// ---- carro estacionado (de ré pra estrada)
W.car = new THREE.Group(); W.car.position.set(-14, 0, -4); scene.add(W.car);
const carMat = std({ color: 0x2c3a4a, roughness: 0.35, metalness: 0.5 });
box(1.8, 0.62, 4.2, carMat, 0, 0.62, 0, W.car);
box(1.62, 0.55, 2.1, M.carGlass, 0, 1.2, -0.15, W.car);
box(1.66, 0.06, 2.0, carMat, 0, 1.49, -0.15, W.car);
for (const [x, z] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) {
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 16), M.dark); w.rotation.z = Math.PI / 2; w.position.set(x, 0.33, z); W.car.add(w);
}
plane(0.52, 0.17, new THREE.MeshBasicMaterial({ map: plateTex, color: 0x999999 }), 0, 0.55, -2.11, Math.PI, 0, W.car);
for (const s of [-1, 1]) box(0.3, 0.1, 0.04, glow(0x550000, 1), s * 0.65, 0.78, -2.1, W.car);
solid(-14.9, -6.1, -13.1, -1.9);

// ---- caminhão parado no acostamento
W.truck = new THREE.Group(); W.truck.position.set(24, 0, -31.2); scene.add(W.truck);
box(2.2, 2.6, 2.4, std({ color: 0x8c8f8a, roughness: 0.6 }), -5, 1.6, 0, W.truck);
box(1.0, 1.0, 2.2, M.carGlass, -6.0, 2.3, 0, W.truck);
box(11, 3.2, 2.5, std({ color: 0x6b5a48, roughness: 0.9 }), 2, 2.0, 0, W.truck);
for (const x of [-5, 0, 1.4, 5.5, 6.9]) for (const s of [-1, 1]) {
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14), M.dark); w.rotation.x = Math.PI / 2; w.position.set(x, 0.5, s * 1.1); W.truck.add(w);
}
W.truckHL = [-1, 1].map((s) => box(0.06, 0.2, 0.35, glow(0x222222), -6.13, 1.0, s * 0.85, W.truck));
W.truckSpot = new THREE.SpotLight(0xfff4d0, 0, 45, 0.35, 0.5, 1.2);
W.truckSpot.position.set(18, 1.1, -31.2); scene.add(W.truckSpot);
W.truckSpot.target.position.set(0, 0.5, -12); scene.add(W.truckSpot.target);
solid(17.5, -32.6, 30, -29.8);

// ---- orelhão
const ore = new THREE.Group(); ore.position.set(-12, 0, 1.6); scene.add(ore);
const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), M.metal); pole.position.y = 1.2; ore.add(pole);
const hood = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), M.orange);
hood.rotation.x = -Math.PI / 2.2; hood.position.set(0, 1.75, -0.15); hood.scale.set(1, 1.1, 1.25); ore.add(hood);
W.oreFone = box(0.24, 0.36, 0.14, M.dark, 0, 1.45, -0.05, ore);
box(0.06, 0.24, 0.06, M.metal, 0.08, 1.48, -0.13, ore);
ore.userData.col = solid(-12.4, 1.2, -11.6, 2.0);

// ---- banheiro externo
box(4, 3, 5, M.wall, 14, 1.5, 3.5, scene, true);
box(4.2, 0.2, 5.2, M.ceil, 14, 3.05, 3.5);
const bsign = label(256, 64, (g, w, h) => { g.fillStyle = '#123'; g.fillRect(0, 0, w, h); g.fillStyle = '#eee'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.fillText('BANHEIRO', w / 2, 45); });
plane(1.0, 0.25, new THREE.MeshBasicMaterial({ map: bsign, color: 0xaaaaaa }), 14, 2.55, 0.99, Math.PI);
plane(0.92, 2.1, new THREE.MeshBasicMaterial({ color: 0x000000 }), 14, 1.05, 0.995, Math.PI);
W.bathInner = new THREE.PointLight(0xff5533, 0, 3, 2); W.bathInner.position.set(14, 1.8, 1.6); scene.add(W.bathInner);
W.doorPivot = new THREE.Group(); W.doorPivot.position.set(13.54, 0, 0.97); scene.add(W.doorPivot);
box(0.92, 2.1, 0.05, std({ color: 0x5d6b5f, roughness: 0.7 }), 0.46, 1.05, 0, W.doorPivot);
box(0.04, 0.04, 0.12, M.metal, 0.82, 1.0, -0.05, W.doorPivot);
box(0.3, 0.1, 0.1, glow(0xffe8b0, 2), 14, 2.85, 0.9);
const bl = new THREE.PointLight(0xffe2a8, 3, 7, 2); bl.position.set(14, 2.6, 0.5); scene.add(bl);
W.bathLamp = bl;

// ---- árvores
{
  const cone = new THREE.ConeGeometry(1.6, 6, 7), trunk = new THREE.CylinderGeometry(0.15, 0.2, 1.4, 6);
  for (let i = 0; i < 110; i++) {
    let x, z;
    do { x = rnd(-90, 90); z = rnd(-110, 50); } while ((z > -42 && z < 18 && x > -34 && x < 34) || (z > -40 && z < -28));
    const s = rnd(0.7, 1.6);
    const t = new THREE.Mesh(cone, M.tree); t.position.set(x, 3.4 * s + 0.6, z); t.scale.setScalar(s); scene.add(t);
    const tr = new THREE.Mesh(trunk, M.tree); tr.position.set(x, 0.7, z); scene.add(tr);
  }
}

// ---- mariposas nas luzes
const moths = [];
{
  const g = new THREE.PlaneGeometry(0.05, 0.05), m = new THREE.MeshBasicMaterial({ color: 0xbbb4a0, side: THREE.DoubleSide });
  for (const [cx, cy, cz] of [[-6, 4.7, -13], [0, 4.7, -13], [6, 4.7, -13], [14, 2.8, 0.6], [10, 6.6, -30.5]]) for (let i = 0; i < 7; i++) {
    const mm = new THREE.Mesh(g, m); scene.add(mm);
    moths.push({ mm, cx, cy, cz, r: rnd(0.3, 1.1), s: rnd(2, 6), p: rnd(7), h: rnd(0.2, 0.6) });
  }
}

// ---- carro que passa na estrada (evento normal, não é anomalia)
W.passer = new THREE.Group(); scene.add(W.passer);
for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), glow(0xfff6dd, 4)); h.position.set(2.2, 0.8, s * 0.7); W.passer.add(h); }
box(4.4, 1.2, 1.9, M.dark, 0, 0.8, 0, W.passer);
W.passLight = new THREE.PointLight(0xfff0d0, 0, 30, 1.5); W.passLight.position.set(3, 1.2, 0); W.passer.add(W.passLight);
W.passer.visible = false;

// ================================================================ ambientação (o posto não pode parecer vazio)
{
  const decal = (tex, w, h, x, z, ry = 0, extra = {}) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.9, ...extra }));
    m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, 0.004, z); scene.add(m); return m;
  };
  // borda zebrada das ilhas (amarelo e preto, como nos postos de verdade)
  const zebra = canvasTex(256, 32, (g, w, h) => { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b21c'; for (let x = -h; x < w + h; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0); g.fill(); } speckle(g, w, h, 300, '0,0,0', 0.4); });
  zebra.wrapS = THREE.RepeatWrapping;
  const zMat = (rep) => { const t = zebra.clone(); t.repeat.set(rep, 1); t.needsUpdate = true; return std({ map: t, roughness: 0.8 }); };
  for (const g of [...W.pumps, W.extraPump]) {
    for (const s of [-1, 1]) {
      plane(7, 0.18, zMat(9), s * 0.701, 0.09, 0, s * Math.PI / 2, 0, g);
      plane(1.4, 0.18, zMat(2), 0, 0.09, s * 3.501, s > 0 ? 0 : Math.PI, 0, g);
    }
  }
  // manchas de óleo e poças no concreto
  const blot = (seed) => canvasTex(128, 128, (g, w, h) => {
    for (let i = 0; i < 9; i++) { const r = rnd(12, 40); const gr = g.createRadialGradient(64 + rnd(-25, 25), 64 + rnd(-25, 25), 1, 64, 64, r + 30); gr.addColorStop(0, `rgba(12,9,6,${rnd(0.35, 0.7)})`); gr.addColorStop(1, 'rgba(12,9,6,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(64 + rnd(-20, 20), 64 + rnd(-20, 20), r, r * rnd(0.5, 1), rnd(3), 0, 7); g.fill(); }
  });
  const oils = [blot(), blot(), blot()];
  for (const [x, z, s] of [[-4.5, -11.2, 1.4], [-3.4, -14.6, 1.1], [4.6, -10.6, 1.6], [3.6, -15.2, 1.2], [5.6, -13.4, 0.9], [-5.8, -12.9, 1], [0.4, -8.2, 2.2], [-1.2, -18.4, 1.7], [-14, -4, 2.4], [-13.4, -1.2, 1.1], [7, -3.5, 1.3], [-2.6, -24, 2], [12, -20, 1.8], [-9, -8, 1.2]]) decal(oils[Math.floor(rnd(3))], s, s, x, z, rnd(6));
  const poca = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 10, 64, 64, 62); gr.addColorStop(0, 'rgba(8,10,12,.85)'); gr.addColorStop(0.75, 'rgba(8,10,12,.7)'); gr.addColorStop(1, 'rgba(8,10,12,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(64, 64, 62, 40, 0.3, 0, 7); g.fill(); });
  for (const [x, z, s] of [[-7.5, -18.5, 3], [8.5, -9, 2.4], [-11, -22, 3.4], [16, -12, 2.6]]) decal(poca, s, s * 0.7, x, z, rnd(6), { roughness: 0.05, metalness: 0.3 });
  // vagas pintadas na frente da loja (à esquerda da porta)
  const tinta = std({ color: 0xcfcabb, roughness: 0.85 });
  for (const x of [-8.6, -6.1, -3.6]) { const l = plane(0.1, 4.2, tinta, x, 0.005, -3.1, 0, -Math.PI / 2); l.material.polygonOffset = true; l.material.polygonOffsetFactor = -2; }
  const stop = plane(5, 0.1, tinta, -6.1, 0.005, -5.25, 0, -Math.PI / 2); stop.material.polygonOffset = true;
  // cones de sinalização
  const coneTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#d4561c'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8e4d8'; g.fillRect(0, 22, w, 10); speckle(g, w, h, 150, '30,20,10', 0.3); });
  const coneMat = std({ map: coneTex, roughness: 0.6 }), baseMat = std({ color: 0x1b1b1b, roughness: 0.9 });
  for (const [x, z] of [[9.6, -7.6], [10.1, -5.2], [22, -28.4], [19.5, -28.6], [-11.2, -9.5]]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 14, 1, true), coneMat); c.position.set(x, 0.38, z); scene.add(c);
    box(0.4, 0.04, 0.4, baseMat, x, 0.02, z);
  }
  // mesa de plástico com as cadeiras e tapete na porta
  const plast = std({ color: 0xd9d6cc, roughness: 0.55 });
  const tampo = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 24), plast); tampo.position.set(3.9, 0.72, -0.95); scene.add(tampo);
  const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 0.72, 12), plast); pe.position.set(3.9, 0.36, -0.95); scene.add(pe);
  solid(3.5, -1.35, 4.3, -0.55);
  box(1.6, 0.015, 0.9, std({ color: 0x2b2420, roughness: 1 }), 0, 0.008, -0.6);
  // placas da estrada: limite de velocidade, aviso do posto e o km 47 (o km da história)
  const signTex = (draw) => canvasTex(128, 128, draw);
  const placas = [
    [-42, signTex((g) => { g.fillStyle = '#eee'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.lineWidth = 14; g.strokeStyle = '#b3201b'; g.stroke(); g.fillStyle = '#111'; g.font = 'bold 54px Arial'; g.textAlign = 'center'; g.fillText('60', 64, 83); })],
    [36, signTex((g, w, h) => { g.fillStyle = '#1d5a2e'; g.fillRect(0, 16, w, 96); g.strokeStyle = '#eee'; g.lineWidth = 4; g.strokeRect(6, 22, w - 12, 84); g.fillStyle = '#eee'; g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.fillText('POSTO 24H', 64, 58); g.font = '18px Arial'; g.fillText('500 m  ←', 64, 88); })],
    [-26, signTex((g, w, h) => { g.fillStyle = '#eee'; g.fillRect(24, 4, 80, 120); g.fillStyle = '#111'; g.font = 'bold 20px Arial'; g.textAlign = 'center'; g.fillText('KM', 64, 44); g.font = 'bold 40px Arial'; g.fillText('47', 64, 92); })],
  ];
  for (const [x, tex] of placas) {
    box(0.08, 2.4, 0.08, M.metal, x, 1.2, -29.6);
    plane(0.9, 0.9, std({ map: tex, roughness: 0.6, side: THREE.DoubleSide }), x, 2.3, -29.65, Math.PI);
  }
  // mais postes ao longo da estrada (sem luz extra: cabeça acesa e uma poça de luz no chão)
  const luzChao = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(255,150,60,.55)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const luzMat = new THREE.MeshBasicMaterial({ map: luzChao, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  for (const x of [-38, 34, 62]) {
    box(0.2, 7, 0.2, M.metal, x, 3.5, -29, scene, true);
    box(0.15, 0.15, 1.6, M.metal, x, 6.95, -29.8);
    box(0.5, 0.15, 0.3, glow(0xffa64a, 2.2), x, 6.85, -30.5);
    const p = plane(9, 9, luzMat, x, 0.02, -31, 0, -Math.PI / 2); p.renderOrder = 1;
  }
  // cerca de arame no fundo e nas laterais do terreno
  const post = new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), postMat = std({ color: 0x4a3a2a, roughness: 1 });
  const fence = [];
  for (let x = -28; x <= 28; x += 2.5) fence.push([x, 15.5]);
  for (let z = -26; z < 15.5; z += 2.5) { fence.push([-28.5, z]); fence.push([28.5, z]); }
  const posts = new THREE.InstancedMesh(post, postMat, fence.length);
  fence.forEach(([x, z], i) => posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.75, z)));
  scene.add(posts);
  const arame = new THREE.LineBasicMaterial({ color: 0x555049 });
  for (const y of [0.5, 0.95, 1.4]) {
    const pts = [[-28.5, -26], [-28.5, 15.5], [28.5, 15.5], [28.5, -26]].map(([x, z]) => new THREE.Vector3(x, y, z));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), arame));
  }
  // mato: tufos espalhados fora do concreto e da estrada
  const matoTex = canvasTex(64, 64, (g, w, h) => { for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${rnd(40, 80)},${rnd(60, 100)},${rnd(25, 45)},${rnd(0.6, 1)})`; g.lineWidth = rnd(1, 2.5); g.beginPath(); const x = rnd(8, 56); g.moveTo(x, h); g.quadraticCurveTo(x + rnd(-6, 6), h * 0.5, x + rnd(-14, 14), rnd(4, 30)); g.stroke(); } });
  const matoMat = new THREE.MeshStandardMaterial({ map: matoTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1 });
  const tufoGeo = new THREE.PlaneGeometry(0.9, 0.7); tufoGeo.translate(0, 0.35, 0);
  const tufos = [];
  while (tufos.length < 700) {
    const x = rnd(-60, 60), z = rnd(-75, 30);
    const noConcreto = x > -30 && x < 30 && z > -30 && z < 0, naEstrada = z > -39.5 && z < -29.5, naLoja = x > -9.5 && x < 16.5 && z > -0.5 && z < 12.5;
    if (!noConcreto && !naEstrada && !naLoja) tufos.push([x, z]);
  }
  const mato = new THREE.InstancedMesh(tufoGeo, matoMat, tufos.length * 2);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), m4 = new THREE.Matrix4();
  tufos.forEach(([x, z], i) => { for (const k of [0, 1]) { e.set(0, rnd(3) + k * Math.PI / 2, 0); q.setFromEuler(e); const s = rnd(0.6, 1.5); sc.set(s, s * rnd(0.8, 1.3), s); pv.set(x, 0, z); mato.setMatrixAt(i * 2 + k, m4.compose(pv, q, sc)); } });
  scene.add(mato);
  // do outro lado da estrada: uma borracharia fechada e um ponto de ônibus vazio
  const portaTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#5c5a55'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 6) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, 2); } speckle(g, w, h, 700, '90,50,20', 0.5); g.fillStyle = '#e8e4d8'; g.font = 'bold 15px Arial'; g.textAlign = 'center'; g.fillText('BORRACHARIA', 64, 30); });
  box(7, 3.4, 5, M.wall, -24, 1.7, -46, scene, true);
  box(7.4, 0.25, 5.4, M.ceil, -24, 3.5, -46);
  plane(3.6, 2.8, std({ map: portaTex, roughness: 0.8, metalness: 0.3 }), -24, 1.4, -43.49, Math.PI);
  for (const [x, y] of [[-25.6, 0.4], [-24.7, 0.3], [-22.3, 0.35]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 18), std({ color: 0x151515, roughness: 0.9 })); t.position.set(x, y, -42.9); t.rotation.set(Math.PI / 2 - 0.2, 0, rnd(1)); scene.add(t); }
  // ponto de ônibus
  const pMetal = std({ color: 0x3d4a55, roughness: 0.5, metalness: 0.5 });
  for (const x of [13.2, 16.8]) box(0.1, 2.5, 0.1, pMetal, x, 1.25, -41.2);
  box(4, 0.08, 1.6, pMetal, 15, 2.5, -41.7);
  box(3.6, 1.6, 0.05, M.glass, 15, 1.4, -42.4);
  box(2.8, 0.06, 0.4, M.wood, 15, 0.5, -42.1);
  solid(12.9, -42.6, 17.1, -40.9);
  // luzes "pintadas" (sem custo de luz real): tubo fluorescente no ponto e lâmpada na porta da borracharia
  const brilho = (cor) => canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, cor); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const poolMat = (cor) => new THREE.MeshBasicMaterial({ map: brilho(cor), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  W.busTube = box(1.6, 0.05, 0.08, glow(0xe8f4ff, 2.4), 15, 2.44, -41.8);
  W.busPool = plane(5, 4, poolMat('rgba(200,225,255,.45)'), 15, 0.03, -41.6, 0, -Math.PI / 2);
  box(0.25, 0.12, 0.12, glow(0xffc070, 2.6), -24, 3.1, -43.35);
  plane(6, 5, poolMat('rgba(255,180,90,.4)'), -24, 0.03, -42, 0, -Math.PI / 2);
  plane(5, 3.2, poolMat('rgba(255,180,90,.3)'), -24, 1.7, -43.45, Math.PI);
}

// ================================================================ figuras
function makeFigure({ face = FACE, body = 0x09090b, layer = 0 } = {}) {
  const g = new THREE.Group();
  const mat = std({ color: body, roughness: 1 });
  const leg = new THREE.CylinderGeometry(0.055, 0.045, 1.08, 6);
  for (const s of [-1, 1]) { const l = new THREE.Mesh(leg, mat); l.position.set(s * 0.1, 0.54, 0); g.add(l); }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.78, 0.2), mat); torso.position.y = 1.45; g.add(torso);
  const arm = new THREE.CylinderGeometry(0.04, 0.03, 1.2, 6);
  for (const s of [-1, 1]) {
    const a = new THREE.Mesh(arm, mat); a.position.set(s * 0.245, 1.22, 0.02); a.rotation.z = s * 0.05; g.add(a);
    const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.04), mat); hnd.position.set(s * 0.275, 0.52, 0.02); g.add(hnd);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.24, 6), mat); neck.position.y = 1.94; g.add(neck);
  const head = new THREE.Group(); head.position.y = 2.07; g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), mat); skull.scale.set(1, 1.25, 1); head.add(skull);
  const fm = new THREE.MeshBasicMaterial({ map: face, transparent: true, alphaTest: 0.05, color: 0x8a8a8a });
  const fc = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.3), fm); fc.position.set(0, -0.01, 0.142); head.add(fc);
  g.traverse((o) => { o.layers.set(layer); if (o.isMesh) o.castShadow = true; });
  g.userData = { head, fm };
  g.visible = false; scene.add(g);
  return g;
}
const fig = makeFigure();
const figCam = makeFigure({ layer: 2 });
const twin = makeFigure({ face: BLANK, body: 0x1e3a62 });
const scareFig = makeFigure();
const selfCam = makeFigure({ face: BLANK, body: 0x1e3a62, layer: 2 }); selfCam.scale.set(1, 0.82, 1); selfCam.visible = true; // você, só no CFTV
const scareLight = new THREE.PointLight(0xff2a1a, 0, 3, 2); scene.add(scareLight);

// ================================================================ jogador
const controls = new PointerLockControls(camera, document.body);
const P = { x: 5.4, z: 4.3, bob: 0, stepAcc: 0 };
const flash = new THREE.SpotLight(0xfff1d8, 0, 26, 0.42, 0.55, 1.4);
flash.castShadow = true; flash.shadow.mapSize.set(512, 512); flash.shadow.camera.near = 0.2;
flash.position.set(0.15, -0.15, 0); camera.add(flash); camera.add(flash.target); flash.target.position.set(0.1, -0.2, -1);
let flashOn = false;
scene.traverse((o) => { if (o.isMesh && !o.material.transparent && o.material.isMeshStandardMaterial) { o.castShadow = true; o.receiveShadow = true; } });

const keys = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyF' && G.state === 'play') { flashOn = !flashOn; sfx.click(); }
  if (e.code === 'KeyE' && noteOpen) { closeNote(); return; }
  if (e.code === 'KeyE' && G.state === 'play') interact();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('mousedown', () => { if (noteOpen) { closeNote(); return; } if (G.state === 'play' && controls.isLocked) interact(); });
controls.addEventListener('unlock', () => { if (G.state === 'play') { G.state = 'paused'; show('pause'); } });
controls.addEventListener('lock', () => { if (G.state === 'paused') { G.state = 'play'; show(null); } });

function collide() {
  const r = 0.32;
  for (let it = 0; it < 2; it++) for (const c of COL) {
    if (!c.on) continue;
    if (P.x > c.x0 - r && P.x < c.x1 + r && P.z > c.z0 - r && P.z < c.z1 + r) {
      const dl = P.x - (c.x0 - r), dr = c.x1 + r - P.x, dn = P.z - (c.z0 - r), df = c.z1 + r - P.z;
      const m = Math.min(dl, dr, dn, df);
      if (m === dl) P.x = c.x0 - r; else if (m === dr) P.x = c.x1 + r; else if (m === dn) P.z = c.z0 - r; else P.z = c.z1 + r;
    }
  }
  P.x = Math.max(-28, Math.min(28, P.x)); P.z = Math.max(-33, Math.min(15, P.z));
}
const fwd = new THREE.Vector3();
function movePlayer(dt) {
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const run = keys.ShiftLeft || keys.ShiftRight, sp = run ? 4.3 : 2.3;
  const dx = (fwd.x * f - fwd.z * s) * sp * dt, dz = (fwd.z * f + fwd.x * s) * sp * dt;
  P.x += dx; P.z += dz; collide();
  const moved = Math.hypot(dx, dz);
  if (moved > 0.0001) {
    P.bob += moved * (run ? 2.6 : 3.2);
    P.stepAcc += moved;
    if (P.stepAcc > (run ? 0.9 : 0.72)) { P.stepAcc = 0; onStep(run); }
  }
  camera.position.set(P.x, EYE + Math.sin(P.bob * 2) * 0.035, P.z);
}
const inside = () => P.x > -9 && P.x < 9 && P.z > 0 && P.z < 12;

// ================================================================ áudio 3D sintetizado
let actx = null, master, noiseBuf, amb = {};
function initAudio() {
  if (actx) { actx.resume(); return; }
  actx = new (window.AudioContext || window.webkitAudioContext)();
  const comp = actx.createDynamicsCompressor(); comp.connect(actx.destination);
  master = actx.createGain(); master.gain.value = 0.9; master.connect(comp);
  noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // vento
  amb.wind = actx.createGain(); amb.wind.gain.value = 0.05;
  loopNoise(filter('lowpass', 380), amb.wind).connect(master);
  // zumbido das lâmpadas da loja (posicional) — sintetizado até o som gravado decodificar
  amb.hum = actx.createGain(); amb.hum.gain.value = 0.035;
  const ho = actx.createOscillator(); ho.type = 'sawtooth'; ho.frequency.value = 120;
  const hf = filter('lowpass', 420); ho.connect(hf).connect(amb.hum).connect(pan(0, 3, 6, 3)); ho.start();
  // estática da TV
  amb.tv = actx.createGain(); amb.tv.gain.value = 0.025;
  const tvNoise = actx.createBufferSource(); tvNoise.buffer = noiseBuf; tvNoise.loop = true;
  tvNoise.connect(filter('bandpass', 2600, 0.7)).connect(amb.tv).connect(pan(-8.2, 2.6, 1.4, 1.2)); tvNoise.start();
  // grilos lá fora (mais baixo dentro da loja)
  amb.night = actx.createGain(); amb.night.gain.value = 0; amb.night.connect(master);
  // sons gravados (CC0, Freesound): quando decodificam, substituem os sintetizados
  decodeSounds().then(() => {
    if (SND.hum) { ho.stop(); amb.hum.gain.value = 0.5; loopBuf('hum', amb.hum); }
    if (SND.estatica) { tvNoise.stop(); amb.tv.gain.value = 0.35; loopBuf('estatica', amb.tv); }
    if (SND.grilos) loopBuf('grilos', amb.night);
  });
  // drone de tensão
  amb.drone = actx.createGain(); amb.drone.gain.value = 0.0;
  const df = filter('lowpass', 170);
  for (const fq of [43.6, 44.1, 65.4]) { const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fq; o.connect(df); o.start(); }
  df.connect(amb.drone).connect(master);
}
// ---- sons gravados: baixa os MP3 no carregamento, decodifica no primeiro clique
const SOUND_NAMES = ['hum', 'grilos', 'caminhao', 'rangido', 'batida', 'passos', 'telefone', 'respira', 'estatica'];
const SND_RAW = {}, SND = {};
let stepCuts = [];
async function fetchSounds() {
  // vozes do ElevenLabs: só as que o script gerou (lista em sounds/voz/index.json)
  const vozes = await fetch('sounds/voz/index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
  await Promise.all(vozes.map((k) => fetch(`sounds/voz/${k}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => { if (b) SND_RAW['voz_' + k] = b; }).catch(() => {})));
  await Promise.all(SOUND_NAMES.map((n) => fetch(`sounds/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => { if (b) SND_RAW[n] = b; }).catch(() => {})));
}
async function decodeSounds() {
  await Promise.all(Object.entries(SND_RAW).map(([n, b]) => actx.decodeAudioData(b.slice(0)).then((buf) => { SND[n] = buf; }).catch(() => {})));
  if (SND.passos) stepCuts = findOnsets(SND.passos);
}
// acha o começo de cada passo na gravação pra tocar um passo por vez
function findOnsets(buf) {
  const d = buf.getChannelData(0), win = Math.floor(buf.sampleRate * 0.01), env = [];
  for (let i = 0; i < d.length; i += win) { let s = 0; for (let j = i; j < Math.min(i + win, d.length); j++) s += d[j] * d[j]; env.push(Math.sqrt(s / win)); }
  const max = Math.max(...env), cuts = [];
  let last = -1e9;
  // limiar relativo ao ruído de fundo local: pega passos fracos e fortes
  for (let i = 8; i < env.length; i++) {
    let bg = 0; for (let j = i - 8; j < i - 2; j++) bg += env[j]; bg /= 6;
    if (env[i] > Math.max(bg * 3, max * 0.06) && i - last > 28) { cuts.push(Math.max(0, (i - 2) * 0.01)); last = i; }
  }
  return cuts.filter((c) => c + 0.32 < buf.duration);
}
function loopBuf(name, dest) { const s = actx.createBufferSource(); s.buffer = SND[name]; s.loop = true; s.connect(dest); s.start(0, rnd(SND[name].duration)); return s; }
function playBuf(name, dest, { vol = 1, rate = 1, offset = 0, dur } = {}) {
  if (!actx || !SND[name]) return false;
  const t = actx.currentTime, s = actx.createBufferSource(), g = actx.createGain();
  s.buffer = SND[name]; s.playbackRate.value = rate; g.gain.value = vol;
  if (dur) { g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur); }
  s.connect(g).connect(dest); s.start(t, offset, dur); return true;
}
function filter(type, f, q = 1) { const b = actx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function loopNoise(f, g) { const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(f).connect(g); s.start(); return g; }
function setPos(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
function pan(x, y, z, ref = 1.5) {
  const p = actx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.4; p.maxDistance = 80;
  setPos(p, x, y, z); p.connect(master); return p;
}
function env(dest, t, a, peak, d) { const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(dest); return g; }
function osc(type, f, dest, t, dur, f2) { const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); o.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o; }
function nz(dest, t, dur) { const s = actx.createBufferSource(); s.buffer = noiseBuf; s.connect(dest); s.start(t, rnd(1)); s.stop(t + dur); return s; }
let distCurve;
const sfx = {
  step(dest = master, v = 0.1) {
    if (!actx) return; const t = actx.currentTime;
    if (stepCuts.length && playBuf('passos', dest, { vol: v * 5, rate: rnd(0.92, 1.08), offset: stepCuts[Math.floor(rnd(stepCuts.length))], dur: 0.32 })) return;
    const f = filter('lowpass', rnd(380, 700)); f.connect(env(dest, t, 0.005, v, 0.09)); nz(f, t, 0.12);
    osc('sine', rnd(70, 90), env(dest, t, 0.004, v * 0.6, 0.06), t, 0.08, 40);
  },
  click() { if (!actx) return; const t = actx.currentTime; osc('square', 2200, env(master, t, 0.001, 0.05, 0.02), t, 0.03); },
  punch() { if (!actx) return; const t = actx.currentTime; const f = filter('bandpass', 1500, 2); f.connect(env(master, t, 0.002, 0.4, 0.15)); nz(f, t, 0.18); osc('square', 180, env(master, t + 0.08, 0.002, 0.12, 0.1), t + 0.08, 0.12, 90); },
  dial() { if (!actx) return; const t = actx.currentTime; osc('sine', 425, env(master, t, 0.01, 0.12, 0.9), t, 1); osc('sine', 425, env(master, t + 1.4, 0.01, 0.12, 0.9), t + 1.4, 1); },
  stinger() {
    if (!actx) return; const t = actx.currentTime;
    osc('sine', 60, env(master, t, 0.01, 0.6, 1.6), t, 1.7, 30);
    const f = filter('bandpass', 2400, 6); f.connect(env(master, t, 0.02, 0.25, 0.9));
    for (const fq of [1800, 1905, 2130]) osc('sawtooth', fq, f, t, 1.0, fq * 0.8);
  },
  scream() {
    if (!actx) return; const t = actx.currentTime;
    if (!distCurve) { distCurve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; distCurve[i] = Math.tanh(x * 6); } }
    const ws = actx.createWaveShaper(); ws.curve = distCurve; ws.connect(env(master, t, 0.015, 0.9, 1.5));
    for (let i = 0; i < 6; i++) osc('sawtooth', rnd(260, 980), ws, t, 1.5, rnd(90, 300));
    const f = filter('highpass', 900); f.connect(ws); nz(f, t, 1.4);
    osc('sine', 45, env(master, t, 0.005, 0.9, 1.2), t, 1.3, 25);
  },
  ring(p) { if (playBuf('telefone', p, { vol: 0.9 })) return; if (!actx) return; const t = actx.currentTime; const g = env(p, t, 0.01, 0.35, 1.0); for (let i = 0; i < 20; i++) { osc('square', i % 2 ? 1150 : 900, g, t + i * 0.05, 0.05); } },
  knock(p) { if (playBuf('batida', p, { vol: 1.2, rate: rnd(0.85, 1) })) return; if (!actx) return; const t = actx.currentTime; for (let i = 0; i < 3; i++) { const k = t + i * rnd(0.22, 0.3); osc('sine', 95, env(p, k, 0.003, 0.9, 0.12), k, 0.15, 55); const f = filter('lowpass', 500); f.connect(env(p, k, 0.002, 0.5, 0.06)); nz(f, k, 0.08); } },
  breath(p) { if (playBuf('respira', p, { vol: 0.9, rate: rnd(0.8, 0.95) })) return; if (!actx) return; const t = actx.currentTime; const f = filter('bandpass', 700, 1.8); f.connect(env(p, t, 0.6, 0.4, 0.9)); nz(f, t, 1.6); },
  heart(v) { if (!actx) return; const t = actx.currentTime; for (const o of [0, 0.16]) osc('sine', 52, env(master, t + o, 0.005, v, 0.13), t + o, 0.16, 38); },
  whisper(p) { if (!actx) return; const t = actx.currentTime; for (let i = 0; i < 8; i++) { const f = filter('bandpass', rnd(1800, 4200), 4); f.connect(env(p, t + i * 0.18, 0.03, 0.18, 0.12)); nz(f, t + i * 0.18, 0.2); } },
  pass(p) { if (playBuf('caminhao', p, { vol: 1.4 })) return; if (!actx) return; const t = actx.currentTime; const f = filter('lowpass', 700); f.connect(env(p, t, 2.5, 0.9, 3)); nz(f, t, 5.6); osc('sawtooth', 48, env(p, t, 2.5, 0.25, 3), t, 5.6); },
  creak() { if (!actx) return; if (playBuf('rangido', pan(P.x + rnd(-8, 8), 2, P.z + rnd(-8, 8), 3), { vol: 0.5, rate: rnd(0.7, 1) })) return; if (!actx) return; const t = actx.currentTime; const f = filter('bandpass', 400, 8); f.connect(env(master, t, 0.3, 0.12, 0.8)); osc('sawtooth', rnd(70, 110), f, t, 1.2, rnd(60, 90)); },
};
function onStep(run) {
  sfx.step(master, run ? 0.14 : 0.09);
  if (G.anom === 'footsteps_follow' && !inside() && actx) {
    const bx = P.x - fwd.x * 3.2, bz = P.z - fwd.z * 3.2;
    setTimeout(() => { if (G.anom === 'footsteps_follow' && G.state === 'play') sfx.step(pan(bx, 0.2, bz, 1), 0.22); }, 300);
  }
}
function updateListener() {
  if (!actx) return; const L = actx.listener, p = camera.position; const d = new THREE.Vector3(); camera.getWorldDirection(d);
  if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = d.x; L.forwardY.value = d.y; L.forwardZ.value = d.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
  else { L.setPosition(p.x, p.y, p.z); L.setOrientation(d.x, d.y, d.z, 0, 1, 0); }
}

// ================================================================ estado do jogo
const G = { state: 'title', hour: 0, anom: null, last: null, seen: new Set(), resets: 0, t0: 0, visited: {}, tension: 0 };
const found = new Set(JSON.parse(localStorage.getItem('posto_found') || '[]'));
const HOURS = ['00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00'];

const lookAtCam = (g, maxTurn = Math.PI) => {
  const a = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z) - g.rotation.y;
  let d = Math.atan2(Math.sin(a), Math.cos(a)); d = Math.max(-maxTurn, Math.min(maxTurn, d));
  g.userData.head.rotation.y += (d - g.userData.head.rotation.y) * 0.08;
  const dy = camera.position.y - (g.position.y + 2.07), dist = Math.hypot(camera.position.x - g.position.x, camera.position.z - g.position.z);
  if (!g.userData.whole) g.userData.head.rotation.x = -Math.atan2(dy, dist) * 0.6;
};
const faceCam = (g) => { g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z); };
const distTo = (o) => Math.hypot(P.x - o.position.x, P.z - o.position.z);
const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
function inView(v) { pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm); return frustum.containsPoint(v); }
function hideFig(g) { g.visible = false; g.userData.head.rotation.set(0, 0, 0); g.scale.setScalar(1); }

// ================================================================ anomalias
// lvl 1 = sutil · 2 = estranho · 3 = te caça
const ANOM = {
  clock_backwards: { lvl: 1, name: 'o relógio da parede andando pra trás', on() { W.clockDir = -9; }, off() { W.clockDir = 1; } },
  plate: { lvl: 1, name: 'a placa do carro dizendo NÃO SAIA', on() { drawPlate('N4O-5A1A'); }, off() { drawPlate('QRT-4E17'); } },
  pump_text: { lvl: 1, name: 'as bombas escrevendo TE VEJO', on() { drawPump(pumpTex[0], 'TE', 'VEJO'); drawPump(pumpTex[1], 'TE', 'VEJO'); }, off() { drawPump(pumpTex[0], '0,00', '0,000'); drawPump(pumpTex[1], '0,00', '0,000'); } },
  price_sign: {
    lvl: 1, name: 'a placa de preços mandando você voltar pra dentro',
    on() { drawPrices([['GASOLINA', '0,00'], ['ETANOL', '0,00'], ['VOLTE', 'PRA'], ['DENTRO', 'JÁ']], true); if (W.totem) W.pricePlanes.forEach((p) => { p.visible = true; }); },
    off() { drawPrices([['GASOLINA', '6,19'], ['ETANOL', '4,29'], ['DIESEL S10', '6,02'], ['GNV', '4,99']]); if (W.totem) W.pricePlanes.forEach((p) => { p.visible = false; }); },
  },
  red_lights: { lvl: 1, name: 'a luz da cobertura avermelhada', on() { W.canopyLights.forEach((l) => l.color.setHex(0xff6a50)); W.canopyPanels.forEach((p) => p.material.color.setRGB(2.4, 1.0, 0.8)); }, off() { W.canopyLights.forEach((l) => l.color.setHex(0xffecd2)); W.canopyPanels.forEach((p) => p.material.color.setRGB(2.2, 2.07, 1.9)); } },
  shelf_empty: { lvl: 1, name: 'a prateleira do fundo vazia', on() { W.gondolas[1].visible = false; }, off() { W.gondolas[1].visible = true; } },
  extra_pump: { lvl: 1, name: 'uma terceira bomba enferrujada no meio', on() { W.extraPump.visible = true; W.extraPump.userData.col.on = true; drawPump(pumpTex[2], '--,--', '--,---'); }, off() { W.extraPump.visible = false; W.extraPump.userData.col.on = false; } },
  truck_lights: { lvl: 1, name: 'o farol do caminhão aceso apontado pro posto', on() { W.truckSpot.intensity = 260; W.truckHL.forEach((h) => h.material.color.setRGB(4, 3.8, 3.4)); }, off() { W.truckSpot.intensity = 0; W.truckHL.forEach((h) => h.material.color.setRGB(0.13, 0.13, 0.13)); } },
  coffee_blood: { lvl: 1, name: 'a máquina de café pingando sangue', on() { W.puddle.visible = true; W.cupFill.material.color.setHex(0x6a0606); }, off() { W.puddle.visible = false; W.cupFill.material.color.setHex(0x2a1508); } },
  rules_poster: { lvl: 1, name: 'uma regra a mais no cartaz', on() { drawPoster(true); }, off() { drawPoster(false); } },
  figure_pump: {
    lvl: 2, name: 'alguém parado entre as bombas',
    on() { fig.position.set(0, 0, -12.6); fig.rotation.y = 0; fig.visible = true; this.gone = false; },
    off() { hideFig(fig); },
    update() { if (this.gone) return; lookAtCam(fig, 1.4); if (distTo(fig) < 4.5) { this.gone = true; hideFig(fig); sfx.stinger(); glitch(0.6); } },
  },
  // regra 4: alguém no vidro puxa conversa. Responder (E) é ser pego; o certo é ligar pra central.
  cliente: {
    lvl: 2, name: 'alguém batendo no vidro e puxando conversa',
    on() { fig.position.set(-2.3, 0, -0.5); fig.rotation.y = 0; fig.visible = true; this.t = 2; this.n = 0; },
    off() { hideFig(fig); },
    update(dt) {
      lookAtCam(fig, 1.2);
      this.t -= dt;
      if (this.t <= 0 && actx) {
        const p = pan(-2.3, 1.5, -0.4, 2);
        sfx.knock(p);
        const k = this.n++ % 2 ? 'cliente2' : 'cliente1';
        setTimeout(() => { if (G.anom === 'cliente') { voz(k, -2.3, 1.6, -0.4); if (distTo(fig) < 14) say(`"${FALAS[k].texto}"`, 3); } }, 900);
        this.t = rnd(7, 10);
      }
    },
  },
  figure_roof: { lvl: 2, name: 'alguém em pé em cima da cobertura', on() { fig.position.set(2.5, 5.7, -11); fig.rotation.y = 0; fig.visible = true; }, off() { hideFig(fig); }, update() { lookAtCam(fig, 2.5); } },
  car_occupied: {
    lvl: 2, name: 'alguém parado colado no carro, te acompanhando com a cabeça',
    on() { fig.position.set(-15.35, 0, -3.2); fig.rotation.y = Math.PI / 2; fig.visible = true; },
    off() { hideFig(fig); }, update() { lookAtCam(fig, 2.2); },
  },
  tv_face: { lvl: 2, name: 'um rosto aparecendo na estática da TV', on() {}, off() {} },
  orelhao: {
    lvl: 2, name: 'o orelhão tocando',
    on() { this.t = 2; this.p = actx ? pan(-12, 1.5, 1.6, 2.5) : null; }, off() { this.p = null; },
    update(dt) { this.t -= dt; if (this.t <= 0 && this.p) { sfx.ring(this.p); this.t = SND.telefone ? Math.min(8, SND.telefone.duration) + 1.5 : 3.2; } },
  },
  bathroom_knock: {
    lvl: 2, name: 'batidas de dentro do banheiro, com a porta entreaberta',
    on() { W.doorPivot.rotation.y = -0.55; this.t = 3; this.p = actx ? pan(14, 1.2, 2.5, 2) : null; }, off() { W.doorPivot.rotation.y = 0; W.bathInner.intensity = 0; this.p = null; },
    update(dt) { W.bathInner.intensity = Math.random() < 0.15 ? 0 : 1.6 + Math.random(); this.t -= dt; if (this.t <= 0 && this.p) { sfx.knock(this.p); this.t = rnd(4, 7); } },
  },
  footsteps_follow: { lvl: 2, name: 'passos atrás de você do lado de fora', on() {}, off() {} },
  lights_off_store: {
    lvl: 2, name: 'as luzes da loja apagadas',
    on() { W.storeOff = true; }, off() { W.storeOff = false; },
  },
  no_road: {
    lvl: 2, name: 'a estrada sumiu',
    on() { W.road.visible = false; W.roadLines.forEach((l) => { l.visible = false; }); W.truck.visible = false; W.lamp.intensity = 0; W.lampHead.visible = false; },
    off() { W.road.visible = true; W.roadLines.forEach((l) => { l.visible = true; }); W.truck.visible = true; W.lamp.intensity = 26; W.lampHead.visible = true; },
  },
  cctv_behind: {
    lvl: 3, name: 'na câmera de segurança, alguém atrás de você',
    on() { figCam.visible = true; }, off() { hideFig(figCam); },
    update() {
      if (!inside()) { figCam.position.set(-7.6, 0, 10.8); figCam.rotation.y = 2.3; return; }
      figCam.position.set(P.x - fwd.x * 0.85, 0, P.z - fwd.z * 0.85); figCam.rotation.y = Math.atan2(fwd.x, fwd.z);
    },
  },
  twin: {
    lvl: 3, name: 'você mesmo, de costas, na porta do banheiro',
    on() { twin.position.set(14, 0, 0.2); twin.rotation.y = 0; twin.visible = true; this.st = 0; this.t = 0; },
    off() { hideFig(twin); },
    update(dt) {
      if (this.st === 0 && distTo(twin) < 3.4) { this.st = 1; sfx.stinger(); glitch(0.7); }
      if (this.st === 1) { twin.userData.head.rotation.y = Math.min(Math.PI, twin.userData.head.rotation.y + dt * 14); this.t += dt; if (this.t > 1.3) { this.st = 2; hideFig(twin); } }
    },
  },
  chaser: {
    lvl: 3, name: 'a coisa na beira da estrada que andava quando você não olhava',
    on() { fig.position.set(rnd(-5, 5), 0, -31); fig.visible = true; this.armed = false; this.bt = 0; this.p = actx ? pan(0, 1.6, -31, 1.5) : null; },
    off() { hideFig(fig); this.p = null; },
    update(dt) {
      faceCam(fig); fig.userData.head.rotation.set(0, 0, 0);
      if (!inside()) this.armed = true;
      const d = distTo(fig);
      G.tension = Math.max(G.tension, Math.max(0, 1 - d / 14));
      if (!this.armed) return;
      const seen = inView(new THREE.Vector3(fig.position.x, 1.6, fig.position.z)) || inView(new THREE.Vector3(fig.position.x, 0.4, fig.position.z));
      if (!seen) {
        const k = Math.min(d, 2.4 * dt) / d;
        fig.position.x += (P.x - fig.position.x) * k; fig.position.z += (P.z - fig.position.z) * k;
      }
      if (this.p) setPos(this.p, fig.position.x, 1.6, fig.position.z);
      this.bt -= dt; if (d < 9 && this.bt <= 0 && this.p) { sfx.breath(this.p); this.bt = 2.2; }
      if (d < 1.2) jumpscare('Ela chegou perto demais.');
    },
  },
};

const TOTAL_ANOM = Object.keys(ANOM).length;
function pickAnom() {
  if (G.hour === 0) return null;
  if (Math.random() < 0.3) return null;
  const max = G.hour <= 1 ? 1 : G.hour <= 2 ? 2 : 3;
  const min = G.hour >= 5 ? 2 : 1;
  const semLuz = G.hour === 4 ? ['lights_off_store', 'red_lights'] : []; // no apagão das 4h elas nem dariam pra ver
  let pool = Object.keys(ANOM).filter((k) => ANOM[k].lvl <= max && ANOM[k].lvl >= min && k !== G.last && !semLuz.includes(k));
  const fresh = pool.filter((k) => !G.seen.has(k)); if (fresh.length) pool = fresh;
  return pool[Math.floor(rnd(pool.length))];
}
function resetWorld() {
  for (const k in ANOM) ANOM[k].off();
  W.doorPivot.rotation.y = 0;
  hideFig(fig); hideFig(figCam); hideFig(twin); hideFig(scareFig);
  scareLight.intensity = 0; fx.uniforms.uRed.value = 0;
}

// ================================================================ fluxo
function show(id) { for (const s of ['title', 'pause', 'end']) $(s).classList.toggle('on', s === id); $('hud').classList.toggle('on', !id && G.state !== 'title'); }
function fade(v) { $('fade').style.opacity = v; }
function big(t, s = '', red = false) { $('bigt').textContent = t; $('bigt').className = 't' + (red ? ' red' : ''); $('bigs').textContent = s; $('big').classList.toggle('on', !!t); }
let sayT = 0;
function say(t, d = 3) { $('say').textContent = t; $('say').classList.add('on'); sayT = d; }
let glitchV = 0; const glitch = (v) => { glitchV = Math.max(glitchV, v); };

function placePlayer() { P.x = 5.4; P.z = 4.3; camera.position.set(P.x, EYE, P.z); camera.rotation.set(0, 0, 0); camera.quaternion.setFromEuler(new THREE.Euler(0, 0, 0, 'YXZ')); }
function beginHour() {
  resetWorld();
  G.anom = pickAnom(); G.last = G.anom; if (G.anom) G.seen.add(G.anom);
  G.visited = { pumps: false, bath: false };
  G.hourT = 0; G.tension = 0;
  W.blackout = G.hour === 4;
  W.note.visible = true; W.secret.visible = !!secretoAtual();
  if (G.anom) ANOM[G.anom].on();
  placePlayer();
}
async function transition(t, s, red, mid) {
  G.state = 'trans';
  fade(1); await wait(750);
  mid?.();
  big(t, s, red); await wait(s ? 3600 : 1900);
  big(''); await wait(300);
  fade(0); G.state = 'play';
  if (!controls.isLocked) { G.state = 'paused'; show('pause'); }
}
function startGame() {
  initAudio();
  G.hour = 0; G.resets = 0; G.reported = 0; G.t0 = performance.now(); G.seen.clear(); G.last = null;
  show(null); $('hud').classList.add('on');
  controls.lock();
  transition(HOURS[0], 'Primeira ronda. Decore como tudo é.', false, beginHour);
}
function decide(reported) {
  const had = !!G.anom;
  if (reported === had) {
    let sub = '';
    if (had) {
      const novo = !found.has(G.anom);
      found.add(G.anom); localStorage.setItem('posto_found', JSON.stringify([...found]));
      G.reported++;
      const fala = CENTRAL.ok[Math.min(G.reported, CENTRAL.ok.length) - 1];
      voz(fala.chave);
      sub = `Central: "${fala.texto}" · ${novo ? 'anomalia nova' : 'anomalia'}: ${ANOM[G.anom].name} (${foundCount()}/${TOTAL_ANOM})`;
    }
    G.hour++;
    if (G.hour >= 6) return dawn();
    transition(HOURS[G.hour], sub, false, beginHour);
  } else {
    // errar volta só uma hora (a pesquisa mostrou que reinício total frustra)
    G.resets++;
    let why = had ? `Você deixou passar ${ANOM[G.anom].name}.` : '';
    if (!had) { const f = CENTRAL.falso[Math.floor(rnd(CENTRAL.falso.length))]; voz(f.chave); why = `Central: "${f.texto}"`; }
    G.hour = Math.max(0, G.hour - 1);
    sfx.stinger();
    transition(HOURS[G.hour], `${why} O relógio voltou uma hora.`, true, beginHour);
  }
}
async function jumpscare(why) {
  if (G.state !== 'play') return;
  G.state = 'scare';
  sfx.scream(); glitch(1.4);
  scareFig.visible = true; scareLight.intensity = 6; fx.uniforms.uRed.value = 0.5;
  G.scareT = 1.15;
  await wait(1150);
  // ser pego custa mais caro: volta duas horas
  G.resets++; G.hour = Math.max(0, G.hour - 2);
  scareFig.visible = false; scareLight.intensity = 0;
  transition(HOURS[G.hour], `${why} O relógio voltou duas horas.`, true, beginHour);
}
// dois finais: quem reportou o que viu (4+ anomalias, até 3 erros) amanhece; quem não reportou, não.
function dawn() {
  G.ending = (G.reported || 0) >= 4 && G.resets <= 3 ? 'bom' : 'ruim';
  G.state = 'dawn'; G.dawnT = 0; G.endRing = false;
  transition(HOURS[6], '', false, () => { resetWorld(); placePlayer(); });
  setTimeout(() => { G.state = 'dawn'; }, 3100);
}
function finish() {
  G.state = 'end'; controls.unlock();
  const s = Math.round((performance.now() - G.t0) / 1000);
  const bom = G.ending === 'bom';
  $('endt').textContent = bom ? '06:00' : '06:00 ?';
  if (bom) voz('final_bom');
  const txt = (bom ? FINAIS.bom : FINAIS.ruim).replace(/\n/g, '<br>');
  const prox = secretoAtual() ? 'tem um papel colado no orelhão' : `descubra ${SECRETOS[0].precisa} anomalias pra achar o que está colado no orelhão`;
  $('estats').innerHTML = txt + (bom
    ? `<br><span style="color:#8a8170">final 1 de 2: o amanhecer · ${prox}</span><br>`
    : `<br>Você errou ${G.resets} vez${G.resets === 1 ? '' : 'es'}. O posto lembra.<br><span style="color:#8a8170">final 2 de 2: o turno que não acaba · reporte 4 anomalias com até 3 erros pra ver o outro</span><br>`) + `
    reinícios: <b>${G.resets}</b> · tempo: <b>${Math.floor(s / 60)}min ${s % 60}s</b><br>
    anomalias descobertas: <b>${foundCount()}/${TOTAL_ANOM}</b>`;
  show('end');
}

// ================================================================ bilhetes (a história em fragmentos)
const paperTex = canvasTex(128, 160, (g, w, h) => {
  g.fillStyle = '#e8dfc6'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(40,40,60,.55)'; g.lineWidth = 2;
  for (let y = 22; y < h - 10; y += 12) { g.beginPath(); g.moveTo(12, y); for (let x = 12; x < w - 14 - rnd(30); x += 6) g.lineTo(x, y + rnd(-1.5, 1.5)); g.stroke(); }
});
const paperMat = std({ map: paperTex, roughness: 0.95 });
W.note = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.26), paperMat);
W.note.rotation.set(-Math.PI / 2, 0, 0.35); W.note.position.set(5.0, 1.04, 2.5); scene.add(W.note);
W.secret = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.21), paperMat);
W.secret.position.set(-12, 1.2, 1.5); W.secret.rotation.y = Math.PI; W.secret.visible = false; scene.add(W.secret);
const foundCount = () => [...found].filter((k) => ANOM[k]).length;
const secretoAtual = () => [...SECRETOS].reverse().find((s) => foundCount() >= s.precisa);
let noteOpen = false;
function openNote(n) {
  noteOpen = true; sfx.click();
  $('notebody').innerHTML = `<h2>${n.de}</h2>` + n.texto.split('\n').map((l) => (l ? `<div>${l}</div>` : '<br>')).join('');
  $('noteview').classList.add('on');
}
function closeNote() { noteOpen = false; $('noteview').classList.remove('on'); }

// ================================================================ vozes (ElevenLabs, opcionais)
function voz(chave, x, y, z) {
  if (!SND['voz_' + chave]) return false;
  return playBuf('voz_' + chave, x === undefined ? master : pan(x, y, z, 2), { vol: 1.3 });
}

// ================================================================ interação
const ray = new THREE.Raycaster(); ray.far = 2.7;
const INTER = [
  { obj: punch, label: () => (G.visited.pumps && G.visited.bath ? 'E  bater o ponto  (tudo normal)' : 'faça a ronda antes: bombas e banheiro'), act() { if (!(G.visited.pumps && G.visited.bath)) return; sfx.punch(); decide(false); } },
  { obj: phone, label: () => 'E  ligar pra central  (tem algo errado)', act() { sfx.dial(); decide(true); } },
  { obj: W.note, label: () => (W.note.visible ? 'E  ler o bilhete' : ''), act() { openNote(BILHETES[G.hour] ?? BILHETES[0]); } },
  { obj: W.secret, label: () => (W.secret.visible ? 'E  ler o papel colado' : ''), act() { const s = secretoAtual(); if (s) openNote(s); } },
  { obj: fig, label: () => (G.anom === 'cliente' && fig.visible ? 'E  responder' : ''), act() { jumpscare('Regra 4: não converse com ninguém depois da meia-noite.'); } },
  {
    obj: ore, label: () => (G.anom === 'orelhao' ? 'E  atender' : ''),
    act() {
      if (G.anom !== 'orelhao') return;
      ANOM.orelhao.p = null; // para de tocar
      if (voz('orelhao')) { say(`"${FALAS.orelhao.texto}"`, 2); setTimeout(() => jumpscare('Regra 5: não atenda o orelhão.'), 1500); }
      else jumpscare('Regra 5: não atenda o orelhão.');
    },
  },
];
let hover = null;
function updateHover() {
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  hover = null;
  for (const it of INTER) { if (ray.intersectObject(it.obj, true).length && it.label()) { hover = it; break; } }
  $('prompt').textContent = hover ? hover.label() : '';
  $('dot').classList.toggle('hot', !!hover);
}
function interact() { if (hover) hover.act(); }

// ================================================================ eventos normais (pra te deixar paranoico)
let passT = rnd(20, 40), passX = 0, passDir = 1, passP = null, creakT = rnd(25, 50);
function ambientEvents(dt) {
  passT -= dt;
  if (passT <= 0 && !W.passer.visible && G.anom !== 'no_road') {
    passDir = Math.random() < 0.5 ? 1 : -1; passX = -150 * passDir;
    W.passer.visible = true; W.passer.position.set(passX, 0, passDir > 0 ? -33 : -36); W.passer.rotation.y = passDir > 0 ? 0 : Math.PI;
    W.passLight.intensity = 60;
    if (actx) { passP = pan(passX, 1, -34, 6); sfx.pass(passP); }
    passT = rnd(35, 80);
  }
  if (W.passer.visible) {
    passX += passDir * (SND.caminhao ? 24 : 55) * dt; W.passer.position.x = passX;
    if (passP) setPos(passP, passX, 1, -34);
    if (Math.abs(passX) > 160) { W.passer.visible = false; W.passLight.intensity = 0; passP = null; }
  }
  creakT -= dt; if (creakT <= 0) { sfx.creak(); creakT = rnd(30, 60); }
}

// ================================================================ laço
let last = performance.now(), cctvFrame = 0, tvFrame = 0, heartT = 0;
function update(dt, time) {
  fx.uniforms.uTime.value = time;
  monMat.uniforms.time.value = time;
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  const playing = G.state === 'play' || G.state === 'dawn';
  if (playing && controls.isLocked) movePlayer(dt);
  if (G.state === 'play') {
    G.hourT += dt;
    if (Math.hypot(P.x, P.z + 13) < 5.5) G.visited.pumps = true;
    if (Math.hypot(P.x - 14, P.z + 0.5) < 4) G.visited.bath = true;
    G.tension *= 0.98;
    if (G.anom && ANOM[G.anom].update) ANOM[G.anom].update(dt);
    ambientEvents(dt);
    updateHover();
    const v = (k) => (G.visited[k] ? '■' : '□');
    $('info').innerHTML = `<b>${HOURS[G.hour]}</b> · ronda ${v('pumps')} bombas ${v('bath')} banheiro<br>anomalias descobertas ${foundCount()}/${TOTAL_ANOM} · F lanterna`;
  } else { $('prompt').textContent = ''; }

  // susto: a cara gruda na sua frente
  if (G.state === 'scare') {
    const d = new THREE.Vector3(); camera.getWorldDirection(d);
    scareFig.position.set(camera.position.x + d.x * 0.5, camera.position.y - 2.07 + Math.sin(time * 60) * 0.02, camera.position.z + d.z * 0.5);
    faceCam(scareFig); scareFig.userData.head.rotation.z = Math.sin(time * 40) * 0.15;
    scareLight.position.set(camera.position.x + d.x * 0.25, camera.position.y + 0.3, camera.position.z + d.z * 0.25);
    camera.position.x += rnd(-0.03, 0.03); camera.position.y += rnd(-0.03, 0.03);
  }

  // relógio de parede: hora do jogo (00h–06h) + segundos reais
  W.clockSpin += dt * W.clockDir;
  W.hands[2].rotation.x = (W.clockSpin / 60) * Math.PI * 2;
  W.hands[1].rotation.x = ((G.hourT || 0) / 3600) * Math.PI * 2 + (W.clockDir < 0 ? W.clockSpin / 60 : 0);
  W.hands[0].rotation.x = (G.hour / 12) * Math.PI * 2;

  // luzes da loja: fluorescente velha piscando
  // apagão das 4h (é normal, avisa o bilhete das 3h): loja e cobertura quase apagadas, só a lanterna
  if (G.state !== 'dawn') {
    const bo = W.blackout && Math.random() > 0.02;
    W.canopyLights.forEach((l) => { l.intensity = bo ? 0 : 26; });
    if (W.blackout) W.canopyPanels.forEach((p) => p.material.color.setRGB(bo ? 0.03 : 1.5, bo ? 0.03 : 1.4, bo ? 0.03 : 1.3));
    else if (W.wasBlackout) (G.anom === 'red_lights' ? ANOM.red_lights.on() : ANOM.red_lights.off());
    W.wasBlackout = W.blackout;
  }
  W.truckHL.forEach((h) => { h.visible = G.anom === 'truck_lights'; });
  // fluorescente velha: de tempos em tempos uma delas oscila por meio segundo (antes piscava 1 quadro, parecia travada)
  W.flickT = (W.flickT ?? 8) - dt; if (W.flickT < -0.5) W.flickT = rnd(6, 14);
  const off = W.storeOff || W.blackout, flick = W.flickT < 0 ? 0.35 + 0.65 * Math.abs(Math.sin(time * 37)) : 1;
  W.storeLights.forEach((l, i) => { l.intensity = off ? (i === 2 && Math.random() < 0.3 ? 12 : 0) : 20 * (i === 1 ? flick : 1); });
  W.storePanels.forEach((p, i) => { const k = off ? (i === 4 && W.storeLights[2].intensity > 0 ? 1 : 0.04) : i === 2 || i === 3 ? flick : 1; p.material.color.setRGB(2.2 * k, 2.3 * k, 2.35 * k); });
  if (amb.hum) amb.hum.gain.value = (SND.hum ? 0.5 : 0.035) * (off ? 0.1 : 1);
  flash.intensity = flashOn ? (Math.random() < 0.01 ? 4 : 28) : 0;
  if (flashOn) renderer.shadowMap.needsUpdate = true;

  // TV: estática (às vezes um rosto)
  if (++tvFrame % 3 === 0) {
    const { g, w, h } = tvTex.userData; const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 200; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    if (G.anom === 'tv_face' && Math.random() < 0.35) { g.globalAlpha = 0.85; g.drawImage(FACE.userData.c, w * 0.25, h * 0.02, w * 0.5, h * 0.96); g.globalAlpha = 1; }
    tvTex.needsUpdate = true;
  }
  // mariposas
  for (const m of moths) { const a = time * m.s + m.p; m.mm.position.set(m.cx + Math.cos(a) * m.r, m.cy + Math.sin(a * 1.7) * m.h, m.cz + Math.sin(a) * m.r); m.mm.rotation.y = a * 3; }

  // grilos: mais baixos dentro da loja; somem quando a estrada some
  if (amb.night) { const alvo = G.anom === 'no_road' ? 0 : inside() ? 0.07 : 0.3; amb.night.gain.value += (alvo - amb.night.gain.value) * 0.04; }
  // tensão: drone + coração
  if (amb.drone) amb.drone.gain.value += ((0.02 + G.tension * 0.12) - amb.drone.gain.value) * 0.05;
  if (G.tension > 0.25) { heartT -= dt; if (heartT <= 0) { sfx.heart(0.2 + G.tension * 0.5); heartT = 1.1 - G.tension * 0.6; } }

  // amanhecer
  if (G.state === 'dawn') {
    G.dawnT += dt / 9;
    const k = Math.min(1, G.dawnT);
    if (G.ending === 'bom') {
      scene.background.copy(NIGHT).lerp(DAWN, k); scene.fog.color.copy(scene.background); scene.fog.density = 0.042 - 0.03 * k;
      W.hemi.intensity = 0.35 + k * 1.6;
    } else {
      // o sol não vem: as luzes morrem e o telefone vermelho toca
      W.storeOff = true; W.canopyLights.forEach((l) => { l.intensity = 26 * Math.max(0, 1 - k * 2); });
      if (k > 0.35 && !G.endRing && actx) { G.endRing = true; sfx.ring(pan(7.15, 1.1, 2.3, 2)); glitch(0.6); setTimeout(() => voz('final_ruim', 7.15, 1.1, 2.3), 2600); }
    }
    if (k >= 1 && G.state === 'dawn') finish();
  }

  glitchV = Math.max(0, glitchV - dt * 1.6);
  fx.uniforms.uGlitch.value = glitchV;
  fx.uniforms.uAb.value = 0.004 + G.tension * 0.01;
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('say').classList.remove('on'); }
  selfCam.position.set(P.x, 0, P.z); selfCam.rotation.y = Math.atan2(fwd.x, fwd.z);
  updateListener();
}
// resolução automática: se o computador não segura ~45 fps durante o jogo, baixa um pouco a resolução interna
const PR_MAX = Math.min(devicePixelRatio, 1.5), PR_MIN = Math.min(0.6, PR_MAX);
let pr = PR_MAX, perfT = 0, perfN = 0;
function adaptResolution(rawDt) {
  if (G.state !== 'play' || document.hidden || rawDt > 0.25) { perfT = perfN = 0; return; } // aba em segundo plano não conta
  perfT += rawDt; perfN++;
  if (perfT < 2.5) return;
  const fps = perfN / perfT; perfT = perfN = 0;
  const alvo = fps < 45 ? Math.max(PR_MIN, pr - 0.15) : fps > 58 ? Math.min(PR_MAX, pr + 0.1) : pr;
  if (Math.abs(alvo - pr) > 0.01) { pr = alvo; renderer.setPixelRatio(pr); composer.setPixelRatio(pr); }
}
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000;
  const dt = Math.min(0.05, rawDt); last = now;
  adaptResolution(rawDt);
  update(dt, now / 1000);
  // CFTV a cada 2 quadros, só quando você está perto do monitor
  if (G.state !== 'title' && ++cctvFrame % 3 === 0 && Math.hypot(P.x - 6.9, P.z - 2.6) < 9) {
    renderer.setRenderTarget(cctvRT); renderer.render(scene, cctvCam); renderer.setRenderTarget(null);
  }
  composer.render();
}

// ================================================================ modelos 3D (Tripo, comprimidos em models/)
// Cada GLB vem normalizado (altura ~1). place() escala, apoia no chão e centraliza.
const MODELS = {};
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const MODEL_NAMES = ['figura', 'bomba', 'orelhao', 'balcao', 'geladeira', 'cafe', 'carro', 'caminhao', 'cadeira', 'extintor', 'gondola', 'cigarros', 'freezer', 'calibrador', 'botijoes', 'kitilha', 'totem', 'cacamba', 'pneus'];
async function loadModels(onProgress) {
  let done = 0;
  await Promise.all(MODEL_NAMES.map((n) => gltfLoader.loadAsync(`models/${n}.glb`)
    .then((g) => { MODELS[n] = g.scene; })
    .catch((e) => console.warn(`modelo ${n} não carregou, fica o procedural`, e))
    .finally(() => onProgress?.(++done / MODEL_NAMES.length))));
}
// dims: tamanho alvo em metros nos eixos do próprio modelo; eixo omitido acompanha a média dos outros
// fit: espaço disponível {x, z} (antes de ry). Se o lado comprido do modelo estiver no eixo errado, gira 90°;
// se não couber, reduz por igual. Assim nada atravessa parede nem sobra flutuando.
function place(name, { dims, x = 0, y = 0, z = 0, ry = 0, parent = scene, layer = 0, fit }) {
  const src = MODELS[name]; if (!src) return null;
  const m = src.clone(true);
  const inner = new THREE.Group(); inner.add(m);
  const measure = () => { inner.updateMatrixWorld(true); return new THREE.Box3().setFromObject(m); };
  let box = measure(), size = box.getSize(new THREE.Vector3());
  if (fit?.x && fit?.z && (size.x < size.z) !== (fit.x < fit.z)) { m.rotation.y = Math.PI / 2; box = measure(); size = box.getSize(new THREE.Vector3()); }
  const c = box.getCenter(new THREE.Vector3());
  const ks = {}; for (const a of ['x', 'y', 'z']) if (dims[a]) ks[a] = dims[a] / size[a];
  const vals = Object.values(ks), avg = vals.reduce((s, v) => s + v, 0) / vals.length;
  const k = { x: ks.x ?? avg, y: ks.y ?? avg, z: ks.z ?? avg };
  if (fit) {
    const s = Math.min(1, fit.x ? fit.x / (size.x * k.x) : 1, fit.z ? fit.z / (size.z * k.z) : 1);
    k.x *= s; k.y *= s; k.z *= s;
  }
  inner.scale.set(k.x, k.y, k.z);
  inner.position.set(-c.x * k.x, -box.min.y * k.y, -c.z * k.z);
  const w = new THREE.Group(); w.add(inner); w.position.set(x, y, z); w.rotation.y = ry; parent.add(w);
  (W.placed ||= []).push({ name, w });
  w.traverse((o) => { o.layers.set(layer); if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return w;
}
// texturas PBR CC0 do Poly Haven (textures/<id>/diff|nor|rough.jpg); se falhar, ficam as de canvas
const texLoader = new THREE.TextureLoader();
async function pbrInto(mat, id, rx, ry, { roughness = 1, normal = 1 } = {}) {
  try {
    const [map, nor, rough] = await Promise.all(['diff', 'nor', 'rough'].map((k) => texLoader.loadAsync(`textures/${id}/${k}.jpg`)));
    map.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map, nor, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; }
    Object.assign(mat, { map, normalMap: nor, roughnessMap: rough, roughness, color: new THREE.Color(0xffffff) });
    mat.normalScale.set(normal, normal);
    mat.needsUpdate = true;
  } catch (e) { console.warn(`textura ${id} não carregou`, e); }
}
async function loadTextures() {
  await Promise.all([
    pbrInto(M.concrete, 'garage_floor', 15, 7.5, { roughness: 0.95 }),
    pbrInto(M.tile, 'worn_tile_floor', 9, 6, { roughness: 0.8 }).then(() => { M.tile.roughnessMap = null; M.tile.roughness = 0.82; M.tile.needsUpdate = true; }), // sem o mapa: um azulejo liso virava um quadrado brilhando
    pbrInto(M.wall, 'worn_plaster_wall', 3, 1, { normal: 0.8 }),
    pbrInto(M.asphalt, 'worn_asphalt', 100, 2, { roughness: 0.75 }), // um pouco mais liso: parece úmido na luz
  ]);
  // a faixa amarela e as bordas brancas viram planos por cima do asfalto
  if (M.asphalt.map !== T.asphalt) {
    const dash = canvasTex(256, 8, (g, w, h) => { g.fillStyle = '#c9a032'; g.fillRect(0, 0, w * 0.55, h); });
    dash.wrapS = THREE.RepeatWrapping; dash.repeat.set(130, 1);
    const lineMat = (map, color) => new THREE.MeshStandardMaterial({ map, color, transparent: true, roughness: 0.6, alphaTest: 0.1 });
    W.roadLines.push(plane(500, 0.14, lineMat(dash, 0xffffff), 0, 0.012, -34.5, 0, -Math.PI / 2));
    for (const z of [-30.45, -38.55]) W.roadLines.push(plane(500, 0.12, lineMat(null, 0xbdb9ad), 0, 0.012, z, 0, -Math.PI / 2));
  }
}
// altura da primeira superfície embaixo de (x, z), olhando só os objetos dados
const downRay = new THREE.Raycaster();
function surfaceY(x, z, targets) {
  scene.updateMatrixWorld(true);
  downRay.set(new THREE.Vector3(x, 8, z), new THREE.Vector3(0, -1, 0));
  const hit = downRay.intersectObjects(targets, true).find((i) => i.object.isMesh && i.object.visible);
  return hit ? hit.point.y : null;
}
// colisão pela caixa real do modelo no mundo
function colFromBox(o, pad = 0) { scene.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return solid(b.min.x - pad, b.min.z - pad, b.max.x + pad, b.max.z + pad); }
const hideProc = (objs) => objs.forEach((o) => { o.visible = false; });
function applyModels() {
  // bombas: o modelo no lugar do corpo; o visor de texto (anomalias) fica por cima
  for (const g of [...W.pumps, W.extraPump]) {
    if (!place('bomba', { dims: { y: 2.05 }, y: 0.18, parent: g })) break;
    hideProc([g.children[1], g.children[2], g.children[4], g.children[6]]);
    g.children[3].position.set(0, 1.48, 0.355); g.children[5].position.set(0, 1.48, -0.355);
    g.children[3].scale.setScalar(0.85); g.children[5].scale.setScalar(0.85);
  }
  // balcão: dois módulos lado a lado, no comprimento do balcão antigo
  if (MODELS.balcao) {
    hideProc(W.counterProc);
    const mods = [4.15, 6.45].map((x) => place('balcao', { dims: { z: 2.3, y: 1.0, x: 0.8 }, x, z: 2.4, ry: Math.PI / 2 }));
    // a altura de 1 m inclui a caixa registradora; o tampo fica mais baixo. Mede o tampo e reescala pra 0,98 m.
    const tampo = () => { const hs = []; for (let x = 3.2; x <= 7.4; x += 0.15) for (const z of [2.25, 2.55]) { const h = surfaceY(x, z, mods); if (h !== null) hs.push(h); } hs.sort((a, b) => a - b); return hs[Math.floor(hs.length * 0.3)]; };
    const t0 = tampo();
    if (t0) mods.forEach((m) => { m.scale.y *= 0.98 / t0; });
    const top = tampo() ?? 1.02;
    // apoia no tampo tudo que estava em cima do balcão antigo (que tinha 1,02 m)
    const dy = top - 1.02;
    for (const o of [phone, W.monGroup]) o.position.y = top;
    W.noteY = top + 0.006; W.note.position.y = W.noteY;
  }
  // geladeiras no fundo, viradas pra dentro da loja
  if (MODELS.geladeira) {
    hideProc(W.fridgeProc);
    for (const x of [-6.75, -4.25]) place('geladeira', { dims: { x: 2.45, y: 2.2 }, x, z: 11.5, ry: Math.PI });
  }
  if (MODELS.cafe) { W.coffeeProc.visible = false; place('cafe', { dims: { y: 0.62 }, x: 2.6, y: 0.9, z: 11.6, ry: Math.PI }); }
  // orelhão: a parte procedural continua invisível pra servir de área de clique
  if (place('orelhao', { dims: { y: 2.35 }, parent: ore, ry: Math.PI })) ore.children.forEach((o) => { if (o.isMesh) o.visible = false; });
  // carro: modelo + a placa (anomalia) na traseira
  if (MODELS.carro) {
    W.car.children.forEach((o) => { if (o.isMesh && o.material.map !== plateTex) o.visible = false; else if (o.isMesh) o.position.set(0, 0.62, -1.99); });
    place('carro', { dims: { z: 3.9, y: 1.5, x: 1.75 }, parent: W.car });
  }
  // caminhão: modelo + os faróis da anomalia
  if (MODELS.caminhao) {
    W.truck.children.forEach((o) => { if (o.isMesh && !W.truckHL.includes(o)) o.visible = false; });
    W.truckHL.forEach((h) => { h.position.x = -5.7; h.scale.set(1, 0.9, 0.8); });
    place('caminhao', { dims: { z: 9, y: 3.5, x: 2.5 }, x: -1.5, parent: W.truck, ry: -Math.PI / 2 });
  }
  // gôndolas de verdade: duas por corredor, 1,6 m (o Sebrae fala em no máximo 1,9 m). A anomalia da prateleira vazia
  // esconde o corredor do fundo inteiro.
  if (MODELS.gondola) {
    hideProc(W.gondolaProc); W.gondolas.forEach((im) => { im.visible = false; });
    W.gondolas = [5, 8.5].map((gz) => {
      const row = new THREE.Group(); scene.add(row);
      // o modelo tem prateleira de um lado só: duas de costas uma pra outra = gôndola de dupla face
      for (const x of [-5.25, -2.75]) for (const s of [-1, 1]) place('gondola', { dims: { y: 1.6 }, x, z: gz + s * 0.22, ry: s > 0 ? 0 : Math.PI, parent: row, fit: { x: 2.4, z: 0.44 } });
      return row;
    });
  }
  // atrás do caixa: o expositor de cigarros, de frente pro balcão (Anvisa: expositor interno, sem luz própria)
  const cig = place('cigarros', { dims: { y: 1.9 }, x: 5.4, z: 5.35, ry: Math.PI, fit: { x: 2.4, z: 0.45 } });
  if (cig) {
    colFromBox(cig);
    // a parede de trás do caixa, onde o expositor fica encostado (sem ela ele parecia solto no meio da loja)
    box(4.6, 2.4, 0.15, M.wall, 5.3, 1.2, 5.7, scene, true);
  }
  // freezer de sorvete encostado na parede da esquerda, perto da porta
  const frz = place('freezer', { dims: { y: 0.9 }, x: -8.2, z: 3.2, ry: Math.PI / 2, fit: { x: 1.6, z: 0.75 } });
  if (frz) colFromBox(frz);
  // pista: calibrador de pneus no canto da cobertura e gaiola de botijões na parede lateral da loja
  const cal = place('calibrador', { dims: { y: 1.5 }, x: 10.6, z: -6.5, ry: -Math.PI / 2 });
  if (cal) colFromBox(cal);
  const gas = place('botijoes', { dims: { y: 1.7 }, x: -10.1, z: 7.5, ry: -Math.PI / 2, fit: { x: 2.0, z: 0.9 } });
  if (gas) colFromBox(gas);
  // kit de ilha (lixeira, porta-papel e balde) na ponta de cada ilha
  for (const g of W.pumps) if (place('kitilha', { dims: { y: 1.25 }, y: 0.18, z: 2.75, ry: Math.PI / 2, parent: g, fit: { x: 1.2, z: 0.6 } })) {}
  // totem de preços: o modelo no lugar do poste; a placa de texto (anomalia) só aparece por cima dos LEDs na anomalia
  // o modelo é atarracado: esticado pra 6 m de altura e 2,4 m de largura, como os totens de beira de estrada
  W.totem = place('totem', { dims: { y: 6, x: 2.4, z: 1.4 }, x: -20, z: -27, ry: 0 });
  if (W.totem) {
    // totem é iluminado por dentro: a própria textura vira brilho (estrela e LEDs acendem à noite)
    W.totem.traverse((o) => { if (o.isMesh && o.material.map) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xffffff); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0.55; } });
    W.priceProc.forEach((o) => { o.visible = false; if (o.userData.col) o.userData.col.on = false; });
    // a placa de texto da anomalia cobre a área dos LEDs (de 1,7 m a 4,5 m)
    W.pricePlanes.forEach((p, i) => { p.visible = false; p.scale.set(0.68, 0.97, 1); p.position.set(-20, 3.1, -27 + (i ? 0.73 : -0.73)); });
    colFromBox(W.totem);
  }
  // caçamba de lixo nos fundos da loja e pilha de pneus perto do calibrador
  const cac = place('cacamba', { dims: { y: 1.5 }, x: 3.5, z: 13.7, fit: { x: 2.6, z: 1.6 } });
  if (cac) colFromBox(cac);
  const pn = place('pneus', { dims: { y: 1.0 }, x: 9.9, z: -3.2, ry: 0.6 });
  if (pn) colFromBox(pn);
  // cadeiras de plástico na frente da loja e extintores
  for (const [x, z, ry] of [[3.3, -1.4, 0.5], [4.5, -1.7, -0.35], [-10.6, 3.2, 2.6]]) if (place('cadeira', { dims: { y: 0.85 }, x, z, ry })) solid(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
  place('extintor', { dims: { y: 0.6 }, x: -8.75, y: 0.3, z: 0.9, ry: Math.PI / 2 });
  place('extintor', { dims: { y: 0.6 }, x: 4.5, y: 0.5, z: -9.12 });
  // a figura: o corpo inteiro vira na sua direção (não tem cabeça separada)
  if (MODELS.figura) for (const [g, layer] of [[fig, 0], [figCam, 2], [scareFig, 0]]) {
    g.children.forEach((o) => { o.visible = false; });
    const pivot = new THREE.Group(); g.add(pivot);
    place('figura', { dims: { y: 2.2, x: 0.5, z: 0.26 }, parent: pivot, layer });
    g.userData.head = pivot; g.userData.whole = true;
  }
}

// ================================================================ boot
for (const k in ANOM) ANOM[k].off();
W.extraPump.visible = false; W.puddle.visible = false;
placePlayer();
camera.position.set(-3, 1.7, -24); camera.lookAt(2, 1.2, 4); // vista do menu
$('start').onclick = startGame;
$('again').onclick = () => { G.state = 'title'; scene.background.copy(NIGHT); scene.fog.color.copy(NIGHT); scene.fog.density = 0.042; W.hemi.intensity = 0.35; W.canopyLights.forEach((l) => { l.intensity = 26; }); startGame(); };
$('resume').onclick = () => controls.lock();
$('found').textContent = foundCount() ? `anomalias descobertas: ${foundCount()}/${TOTAL_ANOM}` : '';
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) { $('mobile').style.display = 'block'; }
await Promise.all([loadModels((p) => { $('loading').textContent = `CARREGANDO O POSTO… ${Math.round(p * 100)}%`; }), loadTextures(), fetchSounds()]);
applyModels();
// pré-compila todos os shaders e sobe todas as texturas agora, no carregamento.
// Sem isso, cada objeto visto pela primeira vez (ao virar 180°/360°) travava um instante.
{
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  scene.traverse((o) => {
    for (const m of o.material ? [].concat(o.material) : []) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) if (m[k]?.isTexture) renderer.initTexture(m[k]);
  });
  camera.layers.enable(2);
  try { await renderer.compileAsync(scene, camera); } catch { renderer.compile(scene, camera); }
  camera.layers.disable(2);
  hidden.forEach((o) => { o.visible = false; });
}
fade(0);
$('loading').remove();
show('title');
requestAnimationFrame(frame);

// ganchos de teste
window.__posto = { G, ANOM, P, W, SND, dawn,
  // perfil de alturas do balcão (pra achar onde as registradoras ocupam o tampo)
  perfil(z = 2.4) { const mods = (W.placed || []).filter((p) => p.name === 'balcao').map((p) => p.w); const out = []; for (let x = 3.0; x <= 7.6; x += 0.1) out.push(`${x.toFixed(1)}:${(surfaceY(x, z, mods) ?? 0).toFixed(2)}`); return out.join(' '); },
  // caixa de cada objeto no mundo (min/max em metros), pra achar o que flutua ou atravessa
  boxes(extra = {}) {
    const r = (v) => v.toArray().map((n) => +n.toFixed(2));
    const out = (W.placed || []).map(({ name, w }) => { const b = new THREE.Box3().setFromObject(w); return { name, min: r(b.min), max: r(b.max) }; });
    for (const [k, o] of Object.entries(extra)) { const b = new THREE.Box3().setFromObject(o); out.push({ name: k, min: r(b.min), max: r(b.max) }); }
    return out;
  },
  objs: { phone, punch, mon: W.monGroup, ore, truckHL: () => W.truckHL, storeLights: () => W.storeLights.map((l) => l.position.toArray()) },
  // renderiza um quadro em w×h e devolve um canvas 2D (usado pra gerar a capa)
  shot(w, h) {
    const ow = innerWidth, oh = innerHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    update(0, performance.now() / 1000); composer.render();
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h);
    renderer.setSize(ow, oh); composer.setSize(ow, oh); camera.aspect = ow / oh; camera.updateProjectionMatrix();
    return c;
  }, get stepCuts() { return stepCuts; }, get actx() { return actx; }, sfx, setAnom(k) { resetWorld(); G.anom = k; if (k) ANOM[k].on(); }, tp(x, z, yaw = 0, pitch = 0) { P.x = x; P.z = z; camera.position.set(x, EYE, z); camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')); }, play() { G.state = 'play'; show(null); $('hud').classList.add('on'); }, flash(v) { flashOn = v; } };
