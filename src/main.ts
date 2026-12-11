import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import './enhance'; // Claude's world-realism + game-feel layer (water, textures, palms, roofs, dressing, sound)

// Sindh: Shadows of the Indus — Phase 1 playable slice.
// Original procedural art only; no external model/texture downloads (keeps first load tiny).
const $ = (id: string) => document.getElementById(id)!;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const dist2D = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a: number, b: number) => a + Math.random() * (b - a);

type Quality = 'low' | 'medium' | 'high';
const isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');
function detectQuality(): Quality {
  const mem = (navigator as any).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mem <= 3 || cores <= 4) return 'low';
  if (mem <= 6 || cores <= 6) return 'medium';
  return 'high';
}
let quality: Quality = detectQuality();

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd4e8);
scene.fog = new THREE.Fog(0xbfe0ea, 70, 260);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 600);

const hemi = new THREE.HemisphereLight(0xcfefff, 0x8a6b45, 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3b3, 2.6);
sun.castShadow = true; sun.shadow.camera.left = -80; sun.shadow.camera.right = 80;
sun.shadow.camera.top = 80; sun.shadow.camera.bottom = -80; sun.shadow.camera.far = 260;
sun.shadow.bias = -0.0004; scene.add(sun); scene.add(sun.target);
const lamp = new THREE.PointLight(0xffb45e, 0, 45, 1.6); lamp.position.set(-40, 8, -5); scene.add(lamp);

// Procedural PBR-ish canvas textures (original, generated at runtime).
function canvasTexture(base: string, speck: string, n = 900, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!; x.fillStyle = base; x.fillRect(0, 0, size, size);
  x.fillStyle = speck;
  for (let i = 0; i < n; i++) { x.globalAlpha = rand(0.05, 0.28); x.fillRect(rand(0, size), rand(0, size), rand(1, 5), rand(1, 5)); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const sandTex = canvasTexture('#d9bd85', '#a9824f'); sandTex.repeat.set(28, 28);
const grassTex = canvasTexture('#4d7c3a', '#2d5525'); grassTex.repeat.set(22, 22);
const stoneTex = canvasTexture('#cbb99a', '#8f7d62'); stoneTex.repeat.set(3, 3);
const woodTex = canvasTexture('#7a5230', '#4e331d'); woodTex.repeat.set(2, 2);
const mat = (color: number, rough = 0.85, metal = 0.02, map?: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map });

interface Collider { x1: number; x2: number; z1: number; z2: number; top: number }
const colliders: Collider[] = [];
const platforms: Collider[] = [];
function box(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, opts: { collide?: boolean; platform?: boolean; ry?: number; shadow?: boolean } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.rotation.y = opts.ry ?? 0;
  m.castShadow = opts.shadow !== false; m.receiveShadow = true; scene.add(m);
  if (opts.collide || opts.platform) {
    const c = { x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, top: y + h / 2 };
    if (opts.collide) colliders.push(c);
    if (opts.platform) platforms.push(c);
  }
  return m;
}
function cyl(x: number, y: number, z: number, r1: number, r2: number, h: number, material: THREE.Material, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
}

// --- Serendib island ---
const sand = new THREE.Mesh(new THREE.CircleGeometry(96, 48), mat(0xffffff, 1, 0, sandTex));
sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0, -22); sand.receiveShadow = true; scene.add(sand);
// Foam line where sea meets shore.
const foam = new THREE.Mesh(new THREE.TorusGeometry(95, 1.1, 6, 72), new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: .55 }));
foam.rotation.x = Math.PI / 2; foam.position.set(0, -.18, -22); foam.scale.set(1, 1, .35); scene.add(foam);
const grass = new THREE.Mesh(new THREE.CircleGeometry(82, 48), mat(0xffffff, 1, 0, grassTex));
grass.rotation.x = -Math.PI / 2; grass.position.set(0, 0.03, -8); grass.receiveShadow = true; scene.add(grass);
// paths
box(0, 0.06, 18, 7, 0.12, 78, mat(0xb99a68, 1, 0, sandTex), { shadow: false });
box(0, 0.06, 8, 96, 0.12, 6, mat(0xb99a68, 1, 0, sandTex), { shadow: false });
box(30, 0.06, -10, 6, 0.12, 48, mat(0xb99a68, 1, 0, sandTex), { shadow: false });

// Animated water (custom shader, cheap on phones).
const waterUniforms = { uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x075e78) }, uShallow: { value: new THREE.Color(0x35b6c4) } };
const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 700, 48, 48), new THREE.ShaderMaterial({
  uniforms: waterUniforms, transparent: true,
  vertexShader: `uniform float uTime; varying vec2 vUv; varying float vWave;
    void main(){ vUv=uv; vec3 p=position; float w=sin(p.x*0.11+uTime*1.4)*0.22+cos(p.y*0.13+uTime*1.1)*0.22; p.z+=w; vWave=w;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
  fragmentShader: `uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; varying vec2 vUv; varying float vWave;
    void main(){ float sparkle=smoothstep(0.75,1.0,sin((vUv.x+vUv.y)*260.0+uTime*2.0)*0.5+0.5);
    vec3 c=mix(uDeep,uShallow,0.45+vWave*0.7)+sparkle*0.12; gl_FragColor=vec4(c,0.92); }`,
}));
water.rotation.x = -Math.PI / 2; water.position.y = -0.38; scene.add(water);

// Clouds (flattened sphere clusters) and a visible sun disc.
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: .88 });
const cloudGroup = new THREE.Group(); scene.add(cloudGroup);
for (let i = 0; i < 16; i++) {
  const cloud = new THREE.Group();
  for (let j = 0; j < 4; j++) { const puff = new THREE.Mesh(new THREE.SphereGeometry(rand(3, 6), 12, 8), cloudMat); puff.scale.y = .38; puff.position.set(j * rand(2.5, 4) - 5, rand(-.5, .5), rand(-1.5, 1.5)); cloud.add(puff); }
  cloud.position.set(rand(-170, 170), rand(42, 68), rand(-190, 60)); cloudGroup.add(cloud);
}
const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
scene.add(sunDisc);
// Distant headland + Adam's Peak silhouette.
const peak = new THREE.Mesh(new THREE.ConeGeometry(55, 62, 7), mat(0x46685a, 1));
peak.position.set(-150, 24, -170); scene.add(peak);
const peak2 = peak.clone(); peak2.scale.setScalar(0.65); peak2.position.set(150, 14, -150); scene.add(peak2);

// Buildings: market houses, stalls, Abu al-Hasan's house, mosque.
const wallMats = [mat(0xf0dfc2, .9, 0, stoneTex), mat(0xe4c9a2, .9, 0, stoneTex), mat(0xd8b48c, .9, 0, stoneTex)];
const roofMats = [mat(0x9c4a2f, .95), mat(0x7c5a34, .95), mat(0x315d63, .8)];
function house(x: number, z: number, w: number, d: number, h: number, i = 0) {
  box(x, h / 2, z, w, h, d, wallMats[i % 3], { collide: true, platform: true });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 2.4, 4), roofMats[i % 3]);
  roof.position.set(x, h + 1.2, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; scene.add(roof);
  box(x, 1.1, z + d / 2 + 0.06, 1.3, 2.2, 0.12, mat(0x4a2f1c, .9), { shadow: false });
  box(x - w / 4, h * 0.62, z + d / 2 + 0.06, 1, 1, 0.1, mat(0x2b4a55, .35, .2), { shadow: false });
  box(x + w / 4, h * 0.62, z + d / 2 + 0.06, 1, 1, 0.1, mat(0xffc978, .4), { shadow: false });
}
[[-16, 28, 10, 8, 5], [16, 30, 11, 8, 6], [-20, 2, 10, 9, 6], [20, 0, 12, 9, 5], [-14, -20, 11, 8, 6],
 [14, -24, 10, 8, 5], [34, 24, 10, 8, 6], [-34, 30, 10, 8, 5], [46, -2, 11, 9, 6], [-52, -24, 10, 8, 5],
 [8, -42, 12, 9, 6], [-24, -44, 10, 8, 5]].forEach((b, i) => house(b[0], b[1], b[2], b[3], b[4], i));
// Abu al-Hasan's house (mission 4 courtyard)
house(-28, -34, 14, 10, 7, 1);
box(-28, 0.08, -24, 18, 0.16, 10, mat(0xc7a873, 1, 0, stoneTex), { shadow: false });
// Market stalls with awnings + goods
const awningColors = [0xb33a3a, 0x1f7a6d, 0xd9a441, 0x315d9c, 0x7a3a7d];
for (let i = 0; i < 10; i++) {
  const x = i % 2 ? 8.5 : -8.5, z = 34 - Math.floor(i / 2) * 9;
  box(x, 0.8, z, 4.4, 1.6, 2.6, mat(0xffffff, .9, 0, woodTex), { collide: true });
  const aw = box(x, 2.9, z, 5.2, 0.16, 3.6, mat(awningColors[i % 5], .95)); aw.rotation.z = i % 2 ? 0.14 : -0.14;
  for (let g = 0; g < 5; g++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mat([0xe07b2a, 0xc22f2f, 0x6aa84f, 0xf2c14e][g % 4], .7));
    s.position.set(x - 1.6 + g * 0.8, 1.85, z + rand(-.6, .6)); s.castShadow = true; scene.add(s);
  }
  cyl(x - 2.2, 1.5, z - 1.5, .09, .09, 3, mat(0x5d3d22, .9), 6); cyl(x + 2.2, 1.5, z - 1.5, .09, .09, 3, mat(0x5d3d22, .9), 6);
}
// Crates, barrels, lamps
for (let i = 0; i < 26; i++) {
  const x = rand(-55, 55), z = rand(-48, 44); if (Math.abs(x) < 6 || Math.abs(z - 8) < 5) continue;
  if (i % 2) box(x, .55, z, 1.1, 1.1, 1.1, mat(0xffffff, .95, 0, woodTex), { collide: true, platform: true, ry: rand(0, 3) });
  else cyl(x, .65, z, .48, .55, 1.3, mat(0x8a5a33, .9, 0, woodTex), 12);
}
// Mosque + minaret with parkour platforms (mission 5)
box(-42, 3.5, -8, 18, 7, 14, mat(0xf3e7cf, .85, 0, stoneTex), { collide: true, platform: true });
const dome = new THREE.Mesh(new THREE.SphereGeometry(6.4, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x1f7a6d, .45, .25));
dome.position.set(-42, 7, -8); dome.castShadow = true; scene.add(dome);
cyl(-42, 14.4, -8, .12, .3, 2.2, mat(0xd9a441, .35, .8), 8);
box(-42, 1.6, 0.1, 3, 3.2, .2, mat(0x274b3f, .8), { shadow: false });
cyl(-31, 9, -8, 1.7, 2.2, 18, mat(0xeadfc6, .85, 0, stoneTex), 16);
colliders.push({ x1: -33, x2: -29, z1: -10, z2: -6, top: 18 });
cyl(-31, 18.4, -8, 2.7, 2.7, .8, mat(0x1f7a6d, .6), 16);
platforms.push({ x1: -33.7, x2: -28.3, z1: -10.7, z2: -5.3, top: 18.8 });
const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.5, 16), mat(0x1f7a6d, .55, .15));
spire.position.set(-31, 21, -8); spire.castShadow = true; scene.add(spire);
// Spiral ledges up the minaret — jump between them.
for (let i = 0; i < 9; i++) {
  const a = i * 0.95, y = 1.6 + i * 1.95;
  box(-31 + Math.cos(a) * 3.1, y, -8 + Math.sin(a) * 3.1, 2.5, .35, 2.5, mat(0xd8c49c, .9, 0, stoneTex), { platform: true });
}
box(-27.5, .55, -2, 2.2, 1.1, 2.2, mat(0xffffff, .95, 0, woodTex), { collide: true, platform: true });
box(-28.6, 1.15, -4.6, 2.2, .35, 2.2, mat(0xd8c49c, .9), { platform: true });
// Stables (mission 3)
box(42, 2.2, -22, 14, 4.4, 8, mat(0xe8d3ac, .95, 0, woodTex), { collide: true, platform: true });
const stableRoof = box(42, 5, -22, 15, .3, 9.5, mat(0x7c5a34, .95)); stableRoof.rotation.z = .08;
for (let i = 0; i < 9; i++) { box(31 + i * 2.6, .8, -13, .22, 1.6, .22, mat(0x6b4423, .95)); }
box(41.4, 1.25, -13, 21, .18, .18, mat(0x6b4423, .95)); box(41.4, .55, -13, 21, .18, .18, mat(0x6b4423, .95));
// Harbor pier + posts + lanterns
box(2, .55, 68, 7, 1.1, 34, mat(0xffffff, .95, 0, woodTex), { platform: true });
for (let z = 54; z < 84; z += 6) { cyl(-1.2, .2, z, .28, .28, 2.4, mat(0x4e331d, .95), 8); cyl(5.2, .2, z, .28, .28, 2.4, mat(0x4e331d, .95), 8); }
for (const z of [56, 68, 80]) { cyl(5, 2.4, z, .1, .1, 3, mat(0x333333, .6, .5), 6); const gl = new THREE.Mesh(new THREE.SphereGeometry(.34, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffc978, emissive: 0xff9d2e, emissiveIntensity: 1.4 })); gl.position.set(5, 4.1, z); scene.add(gl); }

// Palms (instanced trunks + fronds for performance)
const palmSpots: THREE.Vector3[] = [];
for (let i = 0; i < 90; i++) {
  const a = rand(0, Math.PI * 2), r = rand(38, 104);
  const x = Math.cos(a) * r, z = Math.sin(a) * r - 6;
  if (Math.abs(x) < 9 && z > -55) continue;
  palmSpots.push(new THREE.Vector3(x, 0, z));
}
const trunkGeo = new THREE.CylinderGeometry(.22, .38, 7, 7); trunkGeo.translate(0, 3.5, 0);
const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x8a6a44, 1), palmSpots.length);
const frondParts: THREE.BufferGeometry[] = [];
for (let i = 0; i < 7; i++) {
  const blade = new THREE.ConeGeometry(.55, 4.6, 5);
  blade.scale(1, 1, .18); blade.translate(0, 2.1, 0); blade.rotateZ(1.15); blade.rotateY(i / 7 * Math.PI * 2); blade.translate(0, 7.3, 0);
  frondParts.push(blade);
}
const frondGeo = mergeGeometries(frondParts)!;
const fronds = new THREE.InstancedMesh(frondGeo, mat(0x2f7a3d, .95), palmSpots.length);
{ const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  palmSpots.forEach((p, i) => { e.set(rand(-.09, .09), rand(0, 6), rand(-.09, .09)); q.setFromEuler(e);
    m4.compose(p, q, new THREE.Vector3(1, rand(.8, 1.3), 1)); trunks.setMatrixAt(i, m4); fronds.setMatrixAt(i, m4); }); }
trunks.castShadow = fronds.castShadow = true; scene.add(trunks, fronds);
// Grass tufts / flowers (instanced)
const tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(.32, .8, 5), mat(0x3f8a44, 1), 500);
{ const m4 = new THREE.Matrix4(); for (let i = 0; i < 500; i++) { const a = rand(0, 6.28), r = rand(6, 78);
  m4.makeTranslation(Math.cos(a) * r, .35, Math.sin(a) * r - 8); tuft.setMatrixAt(i, m4); } }
scene.add(tuft);

// Monsoon rain particles
const RAIN = 2600;
const rainPos = new Float32Array(RAIN * 3);
for (let i = 0; i < RAIN; i++) { rainPos[i * 3] = rand(-70, 70); rainPos[i * 3 + 1] = rand(0, 45); rainPos[i * 3 + 2] = rand(-70, 70); }
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbfe6ff, size: .16, transparent: true, opacity: .75 }));
rain.visible = false; scene.add(rain);

// --- Characters (stylized procedural humanoids, animated in code) ---
interface Human { group: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; head: THREE.Mesh; marker: THREE.Mesh; phase: number }
function makeHuman(tunic: number, skin: number, accent: number, opts: { sword?: boolean; veil?: boolean; turban?: boolean } = {}): Human {
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(.34, .46, 1.05, 10), mat(tunic, .9));
  torso.position.y = 1.15; torso.castShadow = true; g.add(torso);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(.4, .09, 8, 16), mat(accent, .8));
  sash.rotation.x = Math.PI / 2; sash.position.y = .82; g.add(sash);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.31, 16, 12), mat(skin, .65));
  head.position.y = 2.02; head.castShadow = true; g.add(head);
  if (opts.turban) { const t = new THREE.Mesh(new THREE.TorusGeometry(.25, .11, 8, 16), mat(accent, .9)); t.rotation.x = Math.PI / 2.15; t.position.y = 2.2; g.add(t); const cap = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 8), mat(accent, .9)); cap.scale.y = .62; cap.position.y = 2.3; g.add(cap); }
  if (opts.veil) { const v = new THREE.Mesh(new THREE.ConeGeometry(.48, 1.15, 12, 1, true), mat(accent, .9)); v.position.y = 1.95; g.add(v); }
  const mkLimb = (x: number, y: number, len: number, color: number, r = .13) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .85, len, 8), mat(color, .9));
    limb.position.y = -len / 2; limb.castShadow = true; pivot.add(limb); g.add(pivot); return pivot;
  };
  const armL = mkLimb(-.48, 1.58, .82, tunic), armR = mkLimb(.48, 1.58, .82, tunic);
  const legL = mkLimb(-.2, .68, .68, 0x4a3a28, .16), legR = mkLimb(.2, .68, .68, 0x4a3a28, .16);
  if (opts.sword) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(.055, 1.05, .13), mat(0xd7dee6, .25, .9));
    blade.position.set(0, -1.25, 0); blade.rotation.z = .18; armR.add(blade);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(.3, .06, .2), mat(0xd9a441, .35, .8));
    guard.position.set(0, -.78, 0); armR.add(guard);
  }
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(.24), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  marker.position.y = 2.85; marker.visible = false; g.add(marker);
  scene.add(g);
  return { group: g, armL, armR, legL, legR, head, marker, phase: rand(0, 6) };
}
function animateHuman(h: Human, speed: number, dt: number, t: number) {
  h.phase += dt * (2 + speed * 1.7);
  const s = clamp(speed / 5, 0, 1.25), swing = Math.sin(h.phase) * .75 * s;
  h.legL.rotation.x = swing; h.legR.rotation.x = -swing;
  if (h.armR.rotation.x > -2.4) { h.armL.rotation.x = -swing * .8; h.armR.rotation.x = swing * .8; }
  h.marker.rotation.y = t * 3; h.marker.position.y = 2.85 + Math.sin(t * 3 + h.phase) * .12;
}

// Dhow (lateen rig)
const boat = new THREE.Group(); scene.add(boat);
{
  const hullMat = mat(0xffffff, .8, 0, woodTex);
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.1, .7, 13, 10, 1), hullMat);
  hull.rotation.z = Math.PI / 2; hull.rotation.y = Math.PI / 2; hull.scale.set(1, 1, .62); hull.position.y = .7; hull.castShadow = true; boat.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, .25, 10.5), mat(0xa97c4c, .9, 0, woodTex));
  deck.position.y = 1.65; deck.castShadow = true; boat.add(deck);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4, 8), hullMat);
  bow.rotation.x = -Math.PI / 2.4; bow.position.set(0, 1.6, -7); boat.add(bow);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.14, .2, 10, 8), mat(0x5d3d22, .9));
  mast.position.set(0, 6.4, -.5); mast.castShadow = true; boat.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 11, 8), mat(0x5d3d22, .9));
  yard.position.set(0, 8.2, -.5); yard.rotation.z = .72; boat.add(yard);
  const sailShape = new THREE.Shape(); sailShape.moveTo(0, 0); sailShape.lineTo(4.6, 3.4); sailShape.lineTo(-3.4, -3.2); sailShape.closePath();
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), new THREE.MeshStandardMaterial({ color: 0xf3ead2, side: THREE.DoubleSide, roughness: .95 }));
  sail.position.set(.1, 6.4, -.45); sail.castShadow = true; boat.add(sail); boat.userData.sail = sail;
  for (let i = 0; i < 4; i++) { const crate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(0x8a5a33, .95, 0, woodTex)); crate.position.set(rand(-1, 1), 2.3, 2.5 + i * .4); boat.add(crate); }
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffc978, emissive: 0xff9d2e, emissiveIntensity: 1.6 }));
  lantern.position.set(0, 3.2, 5.4); boat.add(lantern);
  const sternPost = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 1.7, 8), mat(0x5d3d22, .9));
  sternPost.position.set(0, 2.4, 5.4); boat.add(sternPost);
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 12), new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0, depthWrite: false }));
  wake.rotation.x = -Math.PI / 2; wake.position.set(0, -.25, 10); boat.add(wake); boat.userData.wake = wake;
}
boat.position.set(-14, 0, 104);

// White stallion
const horse = new THREE.Group(); scene.add(horse);
{
  const white = mat(0xf2ede2, .75), mane = mat(0xd8cfbc, .95);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.62, 1.7, 6, 12), white);
  body.rotation.z = Math.PI / 2; body.position.y = 1.65; body.castShadow = true; horse.add(body);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.3, .48, 1.25, 10), white);
  neck.position.set(1.45, 2.25, 0); neck.rotation.z = -.75; neck.castShadow = true; horse.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, .42, .42), white);
  head.position.set(2.15, 2.75, 0); head.rotation.z = -.35; head.castShadow = true; horse.add(head);
  const maneM = new THREE.Mesh(new THREE.BoxGeometry(1.1, .75, .16), mane);
  maneM.position.set(1.25, 2.55, 0); maneM.rotation.z = -.75; horse.add(maneM);
  for (const [x, z] of [[-.95, -.32], [-.95, .32], [.95, -.32], [.95, .32]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.14, .11, 1.55, 8), white);
    leg.position.set(x, .78, z); leg.castShadow = true; horse.add(leg);
  }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(.09, .2, 1.4, 8), mane);
  tail.position.set(-1.65, 1.7, 0); tail.rotation.z = .5; horse.add(tail);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(1, .22, 1.05), mat(0x7a2f2f, .85));
  saddle.position.y = 2.3; horse.add(saddle);
}
horse.position.set(38, 0, -17); horse.rotation.y = -.6;

// Objective marker (beam + ring)
const markerBeam = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 26, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xe8b85c, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }));
const markerRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, .2, 8, 32), new THREE.MeshBasicMaterial({ color: 0xe8b85c }));
markerRing.rotation.x = Math.PI / 2; scene.add(markerBeam, markerRing);
function setMarker(p: THREE.Vector3) { markerBeam.position.set(p.x, p.y + 13, p.z); markerRing.position.set(p.x, Math.max(.25, p.y + .25), p.z); }

// --- Actors & AI state machines ---
const zubair = makeHuman(0x14532d, 0x9a6a48, 0xd9a441, { sword: true, turban: true });
const salma = makeHuman(0x7c2d4e, 0xa9744f, 0xf3d9a4, { veil: true });
salma.group.position.set(2, 0, 50); salma.marker.material = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
const dilip = makeHuman(0x9c5a1e, 0x8a5a3a, 0x315d9c, { turban: true }); dilip.group.position.set(6, 0, 52);
interface Crowd { h: Human; home: THREE.Vector3; target: THREE.Vector3; wait: number }
const crowd: Crowd[] = [];
const crowdGroups = [new THREE.Vector3(-6, 0, 24), new THREE.Vector3(7, 0, 12), new THREE.Vector3(-5, 0, -2), new THREE.Vector3(6, 0, 38)];
for (let i = 0; i < 30; i++) {
  const g = crowdGroups[i % crowdGroups.length];
  const h = makeHuman([0x8a5a33, 0x315d63, 0x7a3a3a, 0x54683a, 0x6b4a7a][i % 5], [0x8a5a3a,0x9a6a48,0xa9744f,0x7a4a30][i % 4], 0xd9c9a3, { turban: i % 3 === 0, veil: i % 4 === 0 });
  h.group.position.set(g.x + rand(-3, 3), 0, g.z + rand(-3, 3));
  crowd.push({ h, home: g.clone(), target: h.group.position.clone(), wait: rand(0, 3) });
}
type BanditState = 'wait' | 'chase' | 'windup' | 'strike' | 'stunned' | 'down';
interface Bandit { h: Human; state: BanditState; posture: number; timer: number; targetSalma: boolean }
const bandits: Bandit[] = [];
function spawnBandits() {
  for (const b of bandits) scene.remove(b.h.group); bandits.length = 0;
  const spots = [[-20, -18], [-36, -18], [-28, -14]];
  for (const [x, z] of spots) {
    const h = makeHuman(0x3f3a33, 0x8a5a3a, 0xb33a3a, { sword: true });
    h.group.position.set(x, 0, z); h.marker.material = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    bandits.push({ h, state: 'chase', posture: 100, timer: rand(.2, 1), targetSalma: Math.random() < .45 });
  }
}

// --- Game state / save ---
interface Save { mission: number; quality: string; sync: string[]; done: boolean }
let save: Save = { mission: 0, quality: 'auto', sync: [], done: false };
try { const raw = localStorage.getItem('sindh-phase1-save'); if (raw) save = { ...save, ...JSON.parse(raw) }; } catch { /* private mode */ }
function persist() { try { localStorage.setItem('sindh-phase1-save', JSON.stringify(save)); } catch { /* ignore */ } }

const MISSIONS = [
  { title: '1.1 · Horizon’s Call', text: 'Sail the dhow to the golden ring and dock at Mahatittha harbour.' },
  { title: '1.2 · The Unveiling', text: 'Follow Salma through the market. Stay close; sneak (C) beside crowd groups to blend.' },
  { title: '1.3 · The White Stallion', text: 'Go to the royal stables and calm the white stallion.' },
  { title: '1.4 · First Light', text: 'Bandits! Protect Salma — parry (K), then strike. Non-lethal only.' },
  { title: '1.5 · The Call to Prayer', text: 'Climb the minaret ledges and synchronize at the top. Try Nazar-e-Batin (V).' },
  { title: 'Sequence 1 Complete', text: 'The Pearl of Serendib is yours. Free-roam, or start a new game from Pause.' },
];
let mission = 0, playing = false, paused = false;
let hp = 100, posture = 100, salmaHp = 100;
let sailing = true, boatHeading = Math.PI, boatSpeed = 0, boatBumps = 0, missionTimer = 0;
let salmaPath: THREE.Vector3[] = [], salmaIdx = 0, blends = new Set<number>(), lostSight = false;
let qteActive = false, qteValue = 0, qteDir = 1, qteWins = 0, qteMisses = 0;
let insight = false, sneaking = false, raining = false, dayT = 0.32;
let attackTimer = 0, parryTimer = 0, parryCooldown = 0, riposteTimer = 0, bowCooldown = 0, hurtFlash = 0;
const arrows: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];

const player = { pos: new THREE.Vector3(-14, 2.2, 104), velY: 0, heading: Math.PI, speedNow: 0, grounded: true };
let camYaw = 0, camPitch = 0.34, camDist = 8;

function toast(msg: string, ms = 4200) {
  const el = $('toast'); el.textContent = msg; el.style.opacity = '1';
  clearTimeout((toast as any)._t); (toast as any)._t = setTimeout(() => el.style.opacity = '0', ms);
}
function setObjective() {
  const m = MISSIONS[Math.min(mission, 5)];
  $('objTitle').textContent = m.title; $('objText').textContent = m.text;
  $('salmaWrap').style.display = mission === 3 ? 'block' : 'none';
}
function awardSync(id: string, label: string) {
  if (!save.sync.includes(id)) { save.sync.push(id); toast(`Full synchronization: ${label}`, 5000); }
}
function startMission(n: number, fresh = true) {
  mission = n; missionTimer = 0; save.mission = n; persist(); setObjective();
  qteActive = false; $('qte').style.display = 'none';
  if (n === 0) {
    sailing = true; boat.position.set(-14, 0, 104); boatHeading = Math.PI; boatSpeed = 0; boatBumps = 0;
    player.pos.set(-14, 2.2, 104); setMarker(new THREE.Vector3(11, 0, 68));
    if (fresh) toast('Dilip Singh: “Wind from the north-east, Zubair. Bring her in gently — the harbour master is watching.”');
  } else if (n === 1) {
    sailing = false; player.pos.set(4, 1.2, 58); salma.group.position.set(2, 0, 50);
    salmaPath = [new THREE.Vector3(-4, 0, 36), new THREE.Vector3(6, 0, 22), new THREE.Vector3(-5, 0, 8), new THREE.Vector3(4, 0, -6), new THREE.Vector3(-12, 0, -14)];
    salmaIdx = 0; blends.clear(); lostSight = false; setMarker(salma.group.position);
    if (fresh) toast('Salma: “You sail like a poet and walk like a guard. Keep up — and try not to look like either.”');
  } else if (n === 2) {
    sailing = false; if (fresh) player.pos.set(-8, 0, -12);
    horse.position.set(38, 0, -17); qteWins = 0; qteMisses = 0; setMarker(horse.position);
    if (fresh) toast('Stable master: “That white devil has thrown three riders. Calm him, if your hands are as steady as your tongue.”');
  } else if (n === 3) {
    sailing = false; salmaHp = 100; hp = Math.max(hp, 70);
    salma.group.position.set(-28, 0, -24); if (fresh) player.pos.set(-22, 0, -20);
    spawnBandits(); setMarker(new THREE.Vector3(-28, 0, -24));
    if (fresh) toast('Salma: “Zubair — behind you!”  Parry as their blades fall (K), then riposte. No killing.');
  } else if (n === 4) {
    sailing = false; if (fresh) player.pos.set(-24, 0, 2);
    setMarker(new THREE.Vector3(-31, 18.8, -8));
    if (fresh) toast('The adhan rolls over Serendib. Climb the minaret ledges and see the island whole.');
  } else {
    sailing = false; save.done = true; persist(); setMarker(new THREE.Vector3(0, 0, 52));
    toast('Sequence 1 complete — The Pearl of Serendib. Phase 1 slice finished; free-roam or new game from Pause.', 7000);
  }
}
function completeMission() {
  if (mission === 0 && boatBumps === 0 && missionTimer < 180) awardSync('1.1', 'Docked without collision, under 3 minutes');
  if (mission === 1 && !lostSight && blends.size >= 3) awardSync('1.2', 'Never lost sight; blended with 3 groups');
  if (mission === 2 && qteMisses === 0) awardSync('1.3', 'Stallion calmed without a miss');
  if (mission === 3 && salmaHp >= 100) awardSync('1.4', 'Salma unharmed; non-lethal defence');
  if (mission === 4 && missionTimer < 120) awardSync('1.5', 'Synchronized in under 2 minutes');
  startMission(Math.min(mission + 1, 5));
}

// --- Input: keyboard / mouse / touch / gamepad ---
const keys = new Set<string>();
const joy = { x: 0, y: 0 };
let jumpQueued = false, actQueued = false, attackQueued = false, parryQueued = false, bowQueued = false;
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys.add(k);
  if (k === ' ') { jumpQueued = true; e.preventDefault(); }
  if (k === 'e') actQueued = true;
  if (k === 'j') attackQueued = true;
  if (k === 'k') parryQueued = true;
  if (k === 'f') bowQueued = true;
  if (k === 'c') sneaking = !sneaking;
  if (k === 'v') toggleInsight();
  if (k === 'r') toggleRain();
  if (k === 'p' || k === 'escape') togglePause();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
let dragging = false, lastPX = 0, lastPY = 0;
renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastPX = e.clientX; lastPY = e.clientY; });
addEventListener('pointerup', () => dragging = false);
addEventListener('pointermove', e => {
  if (!dragging) return;
  camYaw -= (e.clientX - lastPX) * 0.005; camPitch = clamp(camPitch + (e.clientY - lastPY) * 0.004, 0.05, 1.15);
  lastPX = e.clientX; lastPY = e.clientY;
});
addEventListener('wheel', e => camDist = clamp(camDist + Math.sign(e.deltaY) * 1.2, 5, 18));
renderer.domElement.addEventListener('dblclick', () => attackQueued = true);
// Touch joystick
{
  const stick = $('stick'), knob = $('knob'); let id: number | null = null;
  const setKnob = (dx: number, dy: number) => knob.style.transform = `translate(${dx}px,${dy}px)`;
  stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); });
  stick.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = 44;
    if (len > max) { dx *= max / len; dy *= max / len; }
    joy.x = dx / max; joy.y = dy / max; setKnob(dx, dy);
  });
  const end = (e: PointerEvent) => { if (e.pointerId === id) { id = null; joy.x = joy.y = 0; setKnob(0, 0); } };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const bind = (id2: string, fn: () => void) => $(id2).addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
  bind('btnAtk', () => attackQueued = true); bind('btnParry', () => parryQueued = true);
  bind('btnJump', () => jumpQueued = true); bind('btnAct', () => actQueued = true);
  bind('btnBow', () => bowQueued = true); bind('btnSneak', () => sneaking = !sneaking);
  bind('btnView', () => toggleInsight());
  // Camera drag on empty right-hand area
  let camId: number | null = null, cx = 0, cy = 0;
  addEventListener('pointerdown', e => { if (e.clientX > innerWidth * .42 && (e.target as HTMLElement).tagName === 'CANVAS') { camId = e.pointerId; cx = e.clientX; cy = e.clientY; } });
  addEventListener('pointermove', e => { if (e.pointerId === camId) { camYaw -= (e.clientX - cx) * .006; camPitch = clamp(camPitch + (e.clientY - cy) * .005, .05, 1.15); cx = e.clientX; cy = e.clientY; } });
  addEventListener('pointerup', e => { if (e.pointerId === camId) camId = null; });
}
function inputVector() {
  let x = joy.x, y = joy.y;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) y += 1;
  const gp = navigator.getGamepads?.()[0];
  if (gp) {
    if (Math.abs(gp.axes[0]) > .18) x += gp.axes[0];
    if (Math.abs(gp.axes[1]) > .18) y += gp.axes[1];
    if (Math.abs(gp.axes[2]) > .18) camYaw -= gp.axes[2] * .045;
    if (Math.abs(gp.axes[3]) > .18) camPitch = clamp(camPitch + gp.axes[3] * .03, .05, 1.15);
    const press = (i: number) => gp.buttons[i]?.pressed;
    if (press(0)) jumpQueued = true; if (press(2)) attackQueued = true;
    if (press(1)) parryQueued = true; if (press(3)) actQueued = true;
  }
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y, mag: Math.min(1, len) };
}
function toggleInsight() {
  insight = !insight;
  $('insightTint').style.opacity = insight ? '1' : '0';
  salma.marker.visible = insight;
  for (const b of bandits) b.h.marker.visible = insight && b.state !== 'down';
  for (const c of crowd) c.h.marker.visible = insight;
  if (insight) toast('Nazar-e-Batin — blue: ally · green: calm · red: hostile intent.', 2600);
}
function toggleRain() {
  raining = !raining; rain.visible = raining;
  (scene.fog as THREE.Fog).near = raining ? 35 : 70; (scene.fog as THREE.Fog).far = raining ? 150 : 260;
  toast(raining ? 'Monsoon rain sweeps Serendib.' : 'The rain clears.', 2200);
}
function applyQuality(q: Quality) {
  quality = q;
  renderer.setPixelRatio(q === 'low' ? 1 : q === 'medium' ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  sun.castShadow = q !== 'low';
  const size = q === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  tuft.count = q === 'low' ? 150 : q === 'medium' ? 320 : 500;
  fronds.count = trunks.count = q === 'low' ? Math.floor(palmSpots.length * .55) : palmSpots.length;
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// --- World queries: ground height + AABB collision (lightweight physics) ---
function groundHeight(x: number, z: number, y: number) {
  let g = (Math.hypot(x, z + 8) < 116 && z < 62) ? 0 : -1.4; // island / shallows
  if (x > -1.5 && x < 5.5 && z > 51 && z < 85) g = Math.max(g, 1.1); // pier
  for (const p of platforms) if (x >= p.x1 && x <= p.x2 && z >= p.z1 && z <= p.z2 && p.top <= y + .65) g = Math.max(g, p.top);
  return g;
}
function collide(pos: THREE.Vector3, radius = .55) {
  for (const c of colliders) {
    if (pos.y >= c.top - .4) continue;
    const nx = clamp(pos.x, c.x1, c.x2), nz = clamp(pos.z, c.z1, c.z2);
    const dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 < 1e-5) { pos.x = c.x2 + radius; continue; }
      const d = Math.sqrt(d2); pos.x = nx + dx / d * radius; pos.z = nz + dz / d * radius;
    }
  }
  const r = Math.hypot(pos.x, pos.z);
  if (r > 128) { pos.x *= 128 / r; pos.z *= 128 / r; }
}

// --- Combat ---
function nearestBandit(maxD: number) {
  let best: Bandit | null = null, bd = maxD;
  for (const b of bandits) { if (b.state === 'down') continue; const d = dist2D(player.pos, b.h.group.position); if (d < bd) { bd = d; best = b; } }
  return best;
}
function damageBandit(b: Bandit, amount: number, label: string) {
  b.posture -= amount; b.state = 'stunned'; b.timer = .55;
  b.h.group.position.x += Math.sin(player.heading) * .5; b.h.group.position.z += Math.cos(player.heading) * .5;
  toast(label, 1600);
  if (b.posture <= 0) { b.state = 'down'; b.h.group.rotation.x = -Math.PI / 2; b.h.group.position.y = .45; b.h.marker.visible = false; toast('Bandit disarmed and down — alive, as mercy demands.', 2600); }
}
function hurtPlayer(amount: number) {
  if (parryTimer > 0) return;
  hp = clamp(hp - amount, 0, 100); posture = clamp(posture - 18, 0, 100); hurtFlash = 1;
  if (hp <= 0) { hp = 55; posture = 80; toast('You stagger back, breath ragged — but you do not fall. (Checkpoint restored)', 3600); }
}
function doAttack() {
  if (attackTimer > 0 || sailing) return;
  attackTimer = .42; zubair.armR.rotation.x = -2.6;
  const b = nearestBandit(2.6);
  if (b) {
    const riposte = riposteTimer > 0;
    damageBandit(b, riposte ? 55 : 26, riposte ? 'Riposte! His guard shatters.' : 'Shamshir rings against his guard.');
    riposteTimer = 0;
  }
}
function doParry() {
  if (parryCooldown > 0 || sailing) return;
  parryTimer = .24; parryCooldown = .55; zubair.armR.rotation.x = -1.5; zubair.armR.rotation.z = -.7;
}
function doBow() {
  if (bowCooldown > 0 || sailing) return;
  bowCooldown = .8;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .95, 6), mat(0xd8c49c, .7));
  mesh.position.copy(player.pos).add(new THREE.Vector3(0, 1.7, 0));
  const dir = new THREE.Vector3(Math.sin(player.heading), .12, Math.cos(player.heading));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  scene.add(mesh); arrows.push({ mesh, vel: dir.multiplyScalar(34), life: 2.2 });
  toast('Blunt practice arrow loosed.', 1200);
}

// --- Mission logic ---
function updateMission(dt: number) {
  missionTimer += dt;
  const prompt = $('prompt'); prompt.style.display = 'none';
  if (mission === 0) {
    const target = new THREE.Vector3(11, 0, 68);
    if (dist2D(boat.position, target) < 5.5 && Math.abs(boatSpeed) < 4.5) {
      toast('Docked at Mahatittha. Dilip Singh takes the ropes.');
      completeMission();
    } else if (dist2D(boat.position, target) < 16) { prompt.textContent = 'Ease off — slow down to dock'; prompt.style.display = 'block'; }
  } else if (mission === 1) {
    setMarker(salma.group.position);
    const d = dist2D(player.pos, salma.group.position);
    if (d > 26) lostSight = true;
    crowdGroups.forEach((g, i) => { if (sneaking && dist2D(player.pos, g) < 4.5 && !blends.has(i)) { blends.add(i); toast(`Blended with the crowd (${blends.size}/3).`, 2200); } });
    if (salmaIdx < salmaPath.length) {
      const t = salmaPath[salmaIdx];
      if (d < 22) moveActor(salma, t, 2.35, dt);
      if (dist2D(salma.group.position, t) < 1.4) salmaIdx++;
    } else if (d < 4) {
      toast('Salma: “Tomorrow, the stables. Father’s white stallion needs a calmer hand than mine.”');
      completeMission();
    } else { prompt.textContent = 'Reach Salma'; prompt.style.display = 'block'; }
  } else if (mission === 2) {
    const d = dist2D(player.pos, horse.position);
    horse.rotation.z = qteActive ? Math.sin(performance.now() * .012) * .1 : 0;
    if (!qteActive && d < 4.2) {
      prompt.textContent = isTouch ? 'Tap ACT to calm the stallion' : 'Press E to calm the stallion'; prompt.style.display = 'block';
      if (actQueued) { qteActive = true; qteValue = 0; qteDir = 1; $('qte').style.display = 'block'; $('qteCount').textContent = `Calmed ${qteWins}/3`; }
    } else if (qteActive) {
      qteValue += qteDir * dt * .95;
      if (qteValue > 1) { qteValue = 1; qteDir = -1; } if (qteValue < 0) { qteValue = 0; qteDir = 1; }
      $('qteNeedle').style.left = `${qteValue * 100}%`;
      if (d > 7) { qteActive = false; $('qte').style.display = 'none'; }
      else if (actQueued) {
        if (qteValue > .42 && qteValue < .58) {
          qteWins++; $('qteCount').textContent = `Calmed ${qteWins}/3`;
          toast(qteWins < 3 ? 'Easy… easy. His breathing slows.' : 'The stallion bows his head to your hand.', 2400);
          if (qteWins >= 3) { qteActive = false; $('qte').style.display = 'none'; completeMission(); }
        } else {
          qteMisses++; qteWins = Math.max(0, qteWins - 1); $('qteCount').textContent = `Calmed ${qteWins}/3`;
          toast('He rears! Breathe, and try again.', 2200);
        }
      }
    }
  } else if (mission === 3) {
    if (bandits.length && bandits.every(b => b.state === 'down')) {
      toast('Salma: “You spared them. Father was right about you.”');
      completeMission();
    }
  } else if (mission === 4) {
    if (dist2D(player.pos, new THREE.Vector3(-31, 0, -8)) < 3.4 && player.pos.y > 17.8) {
      toast('Synchronization — Serendib unfolds: harbour, market, mosque, and the road to Sindh beyond the sea.', 6500);
      completeMission();
    }
  }
  actQueued = false;
}
function moveActor(h: Human, target: THREE.Vector3, speed: number, dt: number) {
  const p = h.group.position, dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz);
  if (d < .05) { animateHuman(h, 0, dt, performance.now() / 1000); return; }
  p.x += dx / d * speed * dt; p.z += dz / d * speed * dt;
  h.group.rotation.y = Math.atan2(dx, dz);
  p.y = Math.max(0, groundHeight(p.x, p.z, p.y + 1));
  animateHuman(h, speed, dt, performance.now() / 1000);
}
function updateBandits(dt: number) {
  for (const b of bandits) {
    if (b.state === 'down') continue;
    const p = b.h.group.position;
    const targetPos = b.targetSalma ? salma.group.position : player.pos;
    const d = dist2D(p, targetPos);
    b.timer -= dt;
    if (b.state === 'stunned') { if (b.timer <= 0) b.state = 'chase'; animateHuman(b.h, 0, dt, performance.now() / 1000); continue; }
    if (b.state === 'chase') {
      if (d > 2.1) moveActor(b.h, targetPos, 3.4, dt);
      else if (b.timer <= 0) { b.state = 'windup'; b.timer = .62; b.h.armR.rotation.x = -2.8; }
    } else if (b.state === 'windup') {
      b.h.group.rotation.y = Math.atan2(targetPos.x - p.x, targetPos.z - p.z);
      if (b.timer <= 0) {
        b.state = 'strike'; b.timer = .5; b.h.armR.rotation.x = -.4;
        const inRange = d < 2.7;
        if (inRange && !b.targetSalma) {
          if (parryTimer > 0) { riposteTimer = 1.6; b.posture -= 45; b.state = 'stunned'; b.timer = 1.1; toast('Perfect parry — Mukafaat! Strike now (J) to riposte.', 2400); if (b.posture <= 0) damageBandit(b, 0, 'His guard breaks.'); }
          else hurtPlayer(13);
        } else if (inRange && b.targetSalma) {
          if (dist2D(player.pos, p) < 2.8 && parryTimer > 0) { riposteTimer = 1.6; b.state = 'stunned'; b.timer = 1.1; toast('You turn the blade away from Salma!', 2400); }
          else { salmaHp = clamp(salmaHp - 12, 0, 100); toast('Salma is struck — get between them!', 2200); if (salmaHp <= 0) { salmaHp = 60; hp = Math.max(hp, 50); toast('Salma falls back behind the crates. (Checkpoint restored)', 3200); } }
        }
      }
    } else if (b.state === 'strike') { if (b.timer <= 0) { b.state = 'chase'; b.timer = rand(.7, 1.4); b.targetSalma = Math.random() < .4; } }
    animateHuman(b.h, b.state === 'chase' && d > 2.1 ? 3.4 : 0, dt, performance.now() / 1000);
  }
}
function updateCrowd(dt: number) {
  for (const c of crowd) {
    c.wait -= dt;
    if (c.wait <= 0) { c.target.set(c.home.x + rand(-4, 4), 0, c.home.z + rand(-4, 4)); c.wait = rand(2, 6); }
    if (dist2D(c.h.group.position, c.target) > .5) moveActor(c.h, c.target, 1.15, dt);
    else animateHuman(c.h, 0, dt, performance.now() / 1000);
  }
}

// --- Realistic Zubair: rigged GLB with blended animations ---
// The procedural figure stays as an instant fallback until the GLB loads.
const zubairModel = new THREE.Group(); zubairModel.visible = false; scene.add(zubairModel);
const assetStatus = document.createElement('div');
assetStatus.id = 'assetStatus'; assetStatus.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:30;color:#fff;background:rgba(0,0,0,.55);padding:3px 8px;border-radius:6px;font:11px system-ui;pointer-events:none';
assetStatus.textContent = 'Zubair GLB: loading… · HDRI: loading…';
document.body.appendChild(assetStatus);
let zubairState = 'loading…', hdriState = 'loading…';
function refreshAssetStatus() { assetStatus.textContent = `Zubair GLB: ${zubairState} · HDRI: ${hdriState}`; }
let zubairMixer: THREE.AnimationMixer | null = null;
const zubairActions = new Map<string, THREE.AnimationAction>();
let zubairClip = '';
function playZubairClip(name: string, fade = .22) {
  if (!zubairMixer || zubairClip === name) return;
  const next = zubairActions.get(name); if (!next) return;
  const prev = zubairActions.get(zubairClip);
  next.reset().setEffectiveWeight(1).fadeIn(fade).play();
  if (prev && prev !== next) prev.fadeOut(fade);
  zubairClip = name;
}
{
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load('assets/zubair.glb', (gltf) => {
    const model = gltf.scene;
    model.scale.setScalar(1.04);
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    zubairModel.add(model);
    zubairMixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) {
      const action = zubairMixer.clipAction(clip);
      if (/slash|block|jump/i.test(clip.name)) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; }
      zubairActions.set(clip.name, action);
    }
    zubairModel.visible = true;
    zubair.group.visible = false;
    zubairState = 'loaded (rigged GLB)';
    // The Ara export carries a WeaponR socket (child of RightHand) but no
    // sword mesh, so attach the game's sword to that socket. The socket's
    // local +Z points along the grip (roughly the fingers' direction), so
    // the blade runs along +Z: grip behind the guard, blade out past it.
    // (The old build put the sword on RightHand with rotation.x = PI/2.4,
    // which turned the blade sideways — on screen only the gold guard
    // showed and the blade was a thin edge-on line.)
    const socket = model.getObjectByName('WeaponR') ?? model.getObjectByName('RightHand');
    if (socket) {
      const sword = new THREE.Group();
      const grip = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, .22), mat(0x4a2f1c, .9));
      grip.position.z = -.08; sword.add(grip);
      const pommel = new THREE.Mesh(new THREE.BoxGeometry(.09, .09, .05), mat(0xd9a441, .35, .8));
      pommel.position.z = -.2; sword.add(pommel);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(.3, .17, .05), mat(0xd9a441, .35, .8));
      guard.position.z = .02; sword.add(guard);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(.12, .045, .75), mat(0xd7dee6, .25, .9));
      blade.position.z = .425; sword.add(blade);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.085, .12, 4), mat(0xd7dee6, .25, .9));
      tip.rotation.x = Math.PI / 2; tip.scale.set(.7, 1, .27); tip.position.z = .86; sword.add(tip);
      socket.add(sword);
    }
    refreshAssetStatus();
    playZubairClip('Idle', 0);
  }, undefined, (err) => { zubairState = 'failed — simple figure kept'; refreshAssetStatus(); toast('Realistic Zubair model failed to load — keeping the simple figure.', 4000); });
}
function updateZubairModel(dt: number) {
  if (!zubairMixer || !zubairModel.visible) return;
  zubairModel.position.copy(player.pos);
  zubairModel.rotation.y = player.heading;
  let clip = 'Idle';
  if (attackTimer > .18) clip = 'Sword slash';
  else if (parryTimer > 0) clip = 'Sword block';
  else if (!player.grounded && !sailing) clip = 'Jump';
  else if (sneaking && !sailing) clip = 'Crouch idle';
  else if (player.speedNow > 6.4) clip = 'Run';
  else if (player.speedNow > .4 && !sailing) clip = 'Walk';
  else if (mission === 3) clip = 'Sword idle (guard)';
  playZubairClip(clip);
  const walkScale = clip === 'Walk' ? clamp(player.speedNow / 4.2, .6, 1.5) : clip === 'Run' ? clamp(player.speedNow / 7.5, .7, 1.3) : 1;
  const action = zubairActions.get(zubairClip); if (action) action.timeScale = walkScale;
  zubairMixer.update(dt);
}

// --- Player / boat update ---
function updatePlayer(dt: number) {
  const input = inputVector();
  attackTimer = Math.max(0, attackTimer - dt); parryTimer = Math.max(0, parryTimer - dt);
  parryCooldown = Math.max(0, parryCooldown - dt); riposteTimer = Math.max(0, riposteTimer - dt);
  bowCooldown = Math.max(0, bowCooldown - dt); hurtFlash = Math.max(0, hurtFlash - dt * 2);
  posture = clamp(posture + dt * 7, 0, 100);
  if (attackQueued) doAttack();
  if (parryQueued) doParry();
  if (bowQueued) doBow();
  attackQueued = parryQueued = bowQueued = false;

  if (sailing) {
    // Wind from NE: fastest on a beam reach, slowest head-to-wind.
    const windDir = Math.PI * .75;
    const angle = Math.abs(((boatHeading - windDir) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    const windFactor = .45 + .55 * Math.sin(angle);
    const throttle = -input.y; // W / stick up = sail on
    boatSpeed = lerp(boatSpeed, throttle * 9.5 * windFactor, dt * .55);
    boatHeading -= input.x * dt * .85 * clamp(Math.abs(boatSpeed) / 5, .25, 1);
    const nx = boat.position.x + Math.sin(boatHeading) * boatSpeed * dt;
    const nz = boat.position.z + Math.cos(boatHeading) * boatSpeed * dt;
    // Bump the pier / shallows instead of sailing through them.
    if ((nx > -1.5 && nx < 5.5 && nz > 50 && nz < 86) || (Math.hypot(nx, nz + 8) < 74 && nz < 58)) {
      if (Math.abs(boatSpeed) > 2.5) { boatBumps++; toast('The hull scrapes — ease her in gently.', 2200); }
      boatSpeed *= -.18;
    } else { boat.position.x = nx; boat.position.z = nz; }
    boat.position.y = Math.sin(performance.now() * .0011) * .16;
    boat.rotation.set(Math.sin(performance.now() * .0009) * .025, boatHeading + Math.PI, Math.sin(performance.now() * .0013) * .04);
    (boat.userData.sail as THREE.Mesh).rotation.y = Math.sin(performance.now() * .0016) * .08;
    ((boat.userData.wake as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = clamp(Math.abs(boatSpeed) / 14, 0, .5);
    player.pos.copy(boat.position).add(new THREE.Vector3(Math.sin(boatHeading) * -3.4, 2.1, Math.cos(boatHeading) * -3.4));
    player.heading = boatHeading + Math.PI;
    player.speedNow = Math.abs(boatSpeed);
    $('wind').textContent = `Wind NE · sail ${Math.round(windFactor * 100)}% · ${Math.abs(boatSpeed).toFixed(1)} kn`;
    jumpQueued = false;
  } else {
    const sprint = keys.has('shift');
    const speed = sneaking ? 2.6 : sprint ? 8.2 : 5.2;
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    // Camera-relative movement.
    const mx = (input.x * cos + input.y * sin), mz = (-input.x * sin + input.y * cos);
    const mag = input.mag;
    if (mag > .08) {
      player.pos.x += mx * speed * dt; player.pos.z += mz * speed * dt;
      const targetHeading = Math.atan2(mx, mz);
      let diff = targetHeading - player.heading;
      while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
      player.heading += diff * Math.min(1, dt * 11);
    }
    player.speedNow = mag * speed;
    collide(player.pos);
    const ground = groundHeight(player.pos.x, player.pos.z, player.pos.y);
    if (jumpQueued && player.grounded) { player.velY = 8.3; player.grounded = false; }
    jumpQueued = false;
    player.velY -= 19 * dt;
    player.pos.y += player.velY * dt;
    if (player.pos.y <= ground) { player.pos.y = ground; player.velY = 0; player.grounded = true; }
    else if (player.pos.y > ground + .05) player.grounded = false;
    // Swimming in the shallows.
    if (ground < -1 && player.pos.y < -.25) { player.pos.y = -.25; player.velY = 0; player.grounded = true; }
  }
  zubair.group.position.copy(player.pos);
  zubair.group.rotation.y = player.heading;
  zubair.group.scale.y = sneaking && !sailing ? .82 : 1;
  if (attackTimer <= 0 && parryTimer <= 0) { zubair.armR.rotation.z = 0; }
  animateHuman(zubair, player.speedNow, dt, performance.now() / 1000);
  if (hurtFlash > 0) zubair.head.material = mat(0xc0392b, .6); else zubair.head.material = mat(0x9a6a48, .65);
}

// Arrows
function updateArrows(dt: number) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i]; a.life -= dt; a.vel.y -= 9.5 * dt;
    a.mesh.position.addScaledVector(a.vel, dt);
    a.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.vel.clone().normalize());
    let hit = a.life <= 0 || a.mesh.position.y < 0;
    for (const b of bandits) {
      if (b.state !== 'down' && a.mesh.position.distanceTo(b.h.group.position.clone().add(new THREE.Vector3(0, 1.4, 0))) < 1) {
        damageBandit(b, 34, 'Blunt arrow thuds home — he staggers.'); hit = true;
      }
    }
    if (hit) { scene.remove(a.mesh); arrows.splice(i, 1); }
  }
}

// Day/night + weather ambience
function updateSky(dt: number) {
  dayT = (dayT + dt / 420) % 1; // ~7-minute day
  const ang = dayT * Math.PI * 2 - Math.PI / 2;
  const elev = Math.sin(ang);
  sun.position.set(Math.cos(ang) * 120, Math.max(8, elev * 130), 55);
  sun.intensity = clamp(elev, 0, 1) * 2.6 + .12;
  sun.color.setHSL(.09, .75, clamp(.55 + elev * .2, .45, .72));
  hemi.intensity = .35 + clamp(elev, 0, 1) * .85;
  if (hdriReady) {
    // Brighter curve than Step 1 (0.18 + elev*0.85): the old one left the
    // HDRI muted even at midday. backgroundIntensity up to ~1.1 keeps the
    // clouds bright and readable; the floor keeps night dark.
    const glow = clamp(.45 + elev * .7, .18, 1.1) * (raining ? .55 : 1);
    scene.backgroundIntensity = glow;
    scene.environmentIntensity = .25 + glow * .5;
    (scene.fog as THREE.Fog).color.setHex(raining ? 0x5d7d8c : elev > .18 ? 0xbfe0ea : elev > -.08 ? 0xf2a56b : 0x10263d);
  } else {
    const day = new THREE.Color(0x9fd4e8), dusk = new THREE.Color(0xf2a56b), night = new THREE.Color(0x10263d);
    const sky = elev > .25 ? day : elev > -.08 ? dusk : night;
    (scene.background as THREE.Color).lerp(raining ? new THREE.Color(0x5d7d8c) : sky, dt * .8);
    (scene.fog as THREE.Fog).color.copy(scene.background as THREE.Color);
  }
  lamp.intensity = elev < .18 ? 55 : 0;
  $('clock').textContent = elev > .55 ? 'Midday' : elev > .18 ? 'Morning / afternoon' : elev > -.08 ? 'Maghrib — dusk' : 'Night';
  if (raining) {
    const p = rainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < RAIN; i++) {
      let y = p.getY(i) - dt * 26; if (y < 0) y = 45;
      p.setY(i, y); p.setX(i, player.pos.x + ((p.getX(i) - player.pos.x + 70) % 140) - 70 + dt * 3);
    }
    p.needsUpdate = true;
  }
}

// --- Menu / pause / boot ---
function togglePause() {
  if (!playing) return;
  paused = !paused;
  $('menu').style.display = paused ? 'flex' : 'none';
  $('resumeBtn').style.display = paused ? 'inline-block' : 'none';
  if (paused) { save.mission = mission; persist(); toast('Saved on this device.', 2000); }
}
function begin(fromSave: boolean) {
  const qSel = ($('quality') as HTMLSelectElement).value;
  save.quality = qSel; persist();
  applyQuality(qSel === 'auto' ? detectQuality() : qSel as Quality);
  hp = 100; posture = 100; salmaHp = 100; sneaking = false;
  if (insight) toggleInsight();
  playing = true; paused = false; $('menu').style.display = 'none';
  const start = fromSave ? clamp(save.mission, 0, 5) : 0;
  if (!fromSave) { save.sync = []; save.done = false; }
  startMission(start);
  // Fullscreen landscape where the browser allows it (must come from a tap).
  try { document.documentElement.requestFullscreen?.().then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => {}); } catch { /* iOS Safari */ }
}
($('quality') as HTMLSelectElement).value = save.quality || 'auto';
$('startBtn').addEventListener('click', () => begin(false));
$('continueBtn').addEventListener('click', () => begin(true));
$('resetBtn').addEventListener('click', () => { save = { mission: 0, quality: save.quality, sync: [], done: false }; persist(); begin(false); });
$('pauseBtn').addEventListener('click', togglePause);
// Resume returns to the exact moment paused — it never restarts the mission.
$('resumeBtn').addEventListener('click', () => { if (paused) togglePause(); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline is a bonus, never a blocker */ });
}
applyQuality(quality);
let hdriReady = false;
new RGBELoader().load('assets/sky.hdr', (tex) => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(tex).texture;
  scene.background = tex;
  scene.backgroundIntensity = 0.95;
  scene.environmentIntensity = 0.8;
  renderer.toneMappingExposure = 1.18;
  hdriReady = true;
  hdriState = 'loaded';
  // The HDRI carries its own sun, so the procedural sun disc stays hidden.
  // The procedural clouds are hidden too: checked side-by-side in the
  // local build, their flat white puffs read as pasted-on stickers against
  // the HDRI's photographic clouds — the HDRI sky reads better on its own.
  sunDisc.visible = false;
  cloudGroup.visible = false;
  refreshAssetStatus();
}, undefined, () => { hdriState = 'failed — procedural sky kept'; refreshAssetStatus(); });
startMission(0, false);
playing = false;
setObjective();

// --- Main loop with FPS meter + gentle auto-quality step-down ---
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsTimer = 0, lowFpsTime = 0;
function loop(now: number) {
  requestAnimationFrame(loop);
  const dt = clamp((now - last) / 1000, 0, .05); last = now;
  const t = now / 1000;
  waterUniforms.uTime.value = t;
  markerBeam.rotation.y = t * .8;
  markerRing.scale.setScalar(1 + Math.sin(t * 3) * .08);
  if (playing && !paused) {
    updatePlayer(dt); updateZubairModel(dt); updateMission(dt); updateBandits(dt); updateCrowd(dt); updateArrows(dt);
    if (mission !== 1) animateHuman(salma, 0, dt, t);
    animateHuman(dilip, 0, dt, t);
    horse.position.y = qteActive ? Math.abs(Math.sin(t * 6)) * .18 : 0;
  }
  updateSky(playing && !paused ? dt : dt * .15);
  // Camera follow
  const target = player.pos.clone().add(new THREE.Vector3(0, 2.1, 0));
  const camPos = target.clone().add(new THREE.Vector3(
    Math.sin(camYaw) * Math.cos(camPitch) * camDist,
    Math.sin(camPitch) * camDist,
    Math.cos(camYaw) * Math.cos(camPitch) * camDist));
  camPos.y = Math.max(camPos.y, groundHeight(camPos.x, camPos.z, camPos.y) + .7);
  camera.position.lerp(camPos, playing ? Math.min(1, dt * 7) : 1);
  camera.lookAt(target);
  sun.target.position.copy(player.pos); sunDisc.position.copy(sun.position).multiplyScalar(2.6).add(player.pos);
  // HUD bars
  ($('hp').firstElementChild as HTMLElement).style.width = `${hp}%`;
  ($('posture').firstElementChild as HTMLElement).style.width = `${posture}%`;
  ($('salmaBar').firstElementChild as HTMLElement).style.width = `${salmaHp}%`;
  // FPS + auto step-down if a phone is struggling
  fpsAcc += dt; fpsN++; fpsTimer += dt;
  if (fpsTimer > .6) {
    const fps = Math.round(fpsN / Math.max(fpsAcc, .001));
    $('fps').textContent = `${fps} FPS · ${quality}`;
    if (playing && fps < 24 && quality !== 'low') { lowFpsTime += fpsTimer; if (lowFpsTime > 4) { applyQuality(quality === 'high' ? 'medium' : 'low'); toast('Quality lowered automatically for smoother play.', 3000); lowFpsTime = 0; } }
    else lowFpsTime = 0;
    fpsAcc = 0; fpsN = 0; fpsTimer = 0;
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
