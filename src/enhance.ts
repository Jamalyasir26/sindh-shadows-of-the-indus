// World realism + game feel layer. Hooks the first rendered frame, so main.ts is untouched.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Std = THREE.MeshStandardMaterial;
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

// ---------- Tileable noise textures with matching normal maps ----------
function noise(size: number, cells: number) {
  const g = Array.from({ length: cells * cells }, () => rnd());
  const out = new Float32Array(size * size);
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = (x / size) * cells, fy = (y / size) * cells, ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = s(fx - ix), ty = s(fy - iy);
    const at = (i: number, j: number) => g[(j % cells) * cells + (i % cells)];
    const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * tx;
    const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * tx;
    out[y * size + x] = a + (b - a) * ty;
  }
  return out;
}
function surface(dark: string, light: string, shape: (x: number, y: number, n: number) => number) {
  const size = 256, a = noise(size, 8), b = noise(size, 32), c = noise(size, 96);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    h[i] = shape(x, y, a[i] * .5 + b[i] * .32 + c[i] * .18);
  }
  const make = (fill: (i: number, x: number, y: number, d: Uint8ClampedArray, o: number) => void, srgb: boolean) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const ctx = cv.getContext('2d')!; const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x; fill(i, x, y, img.data, i * 4); img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const d = new THREE.Color(dark).convertLinearToSRGB(), l = new THREE.Color(light).convertLinearToSRGB();
  const map = make((i, _x, _y, px, o) => {
    const v = Math.max(0, Math.min(1, h[i]));
    px[o] = 255 * (d.r + (l.r - d.r) * v); px[o + 1] = 255 * (d.g + (l.g - d.g) * v); px[o + 2] = 255 * (d.b + (l.b - d.b) * v);
  }, true);
  const normal = make((_i, x, y, px, o) => {
    const at = (i: number, j: number) => h[((j + size) % size) * size + ((i + size) % size)];
    const n = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * 3, (at(x, y + 1) - at(x, y - 1)) * 3, 1).normalize();
    px[o] = (n.x * .5 + .5) * 255; px[o + 1] = (n.y * .5 + .5) * 255; px[o + 2] = (n.z * .5 + .5) * 255;
  }, false);
  return { map, normal };
}

function upgradeTextures(scene: THREE.Scene) {
  // main.ts textures are told apart by their repeat value.
  const sets: Record<number, { map: THREE.Texture; normal: THREE.Texture }> = {
    28: surface('#b8955f', '#ecd6a6', (x, y, n) => n + Math.sin((x + y * .35) * Math.PI / 16 + n * 6) * .09),
    22: surface('#2c4a1e', '#7c9c46', (_x, _y, n) => (n - .5) * 1.7 + .5),
    3: surface('#9a8668', '#e0d2b4', (x, y, n) => {
      const row = Math.floor(y / 42), off = (row % 2) * 32;
      return (y % 42 < 3 || (x + off) % 64 < 3) ? .05 : .55 + (n - .5) * .9;
    }),
    2: surface('#3f2817', '#9a6c42', (x, y, n) => (x % 51 < 3 ? .05 : .5 + Math.sin(y * Math.PI / 8 + n * 14) * .22 + (n - .5) * .5)),
  };
  const done = new Set<Std>();
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as Std | undefined;
    if (!m || done.has(m) || !m.isMeshStandardMaterial || !m.map) return;
    const rep = m.map.repeat; const set = sets[rep.x];
    if (!set || !(m.map.image instanceof HTMLCanvasElement)) return;
    done.add(m);
    const map = set.map.clone(), nm = set.normal.clone();
    map.repeat.copy(rep); nm.repeat.copy(rep); map.needsUpdate = nm.needsUpdate = true;
    m.map = map; m.normalMap = nm; m.needsUpdate = true;
  });
}

// ---------- Water: ripples, sky reflection, sun glint ----------
let waterUniforms: Record<string, THREE.IUniform> | null = null;
function upgradeWater(scene: THREE.Scene) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh, old = mesh.material as THREE.ShaderMaterial | undefined;
    if (!old?.uniforms?.uDeep) return;
    // Keep the same uTime object: main.ts goes on animating it.
    waterUniforms = { uTime: old.uniforms.uTime, uSun: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: 1 },
      uSky: { value: new THREE.Color(0xbfe0ea) }, uNear: { value: 70 }, uFar: { value: 260 } };
    mesh.material = new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: `uniform float uTime; varying vec3 vW;
        void main(){ vec3 p=position; p.z+=sin(p.x*.11+uTime*1.4)*.14+cos(p.y*.13+uTime*1.1)*.14;
          vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime,uLight,uNear,uFar; uniform vec3 uSun,uSky; varying vec3 vW;
        vec2 wave(vec2 p, vec2 d, float f, float s){ return d*cos(dot(p,d)*f+uTime*s); }
        void main(){
          vec2 p=vW.xz;
          vec2 g=wave(p,vec2(.8,.6),.55,1.6)*.07+wave(p,vec2(-.5,.86),1.1,2.1)*.06
               +wave(p,vec2(.2,-.98),2.3,3.0)*.045+wave(p,vec2(-.93,-.36),4.1,3.7)*.03;
          float dist=length(cameraPosition-vW); g*=1./(1.+dist*.012);
          vec3 n=normalize(vec3(-g.x,1.,-g.y)); vec3 v=normalize(cameraPosition-vW);
          float fr=.03+.97*pow(1.-max(dot(n,v),0.),5.);
          float shore=smoothstep(30.,0.,length(p-vec2(0.,-22.))-95.);
          vec3 body=mix(vec3(.004,.055,.085),vec3(.03,.27,.26),shore)*(.25+.75*uLight);
          vec3 c=mix(body,uSky,clamp(fr,0.,.85));
          c+=vec3(1.,.85,.6)*pow(max(dot(reflect(-v,n),uSun),0.),220.)*4.*uLight;
          c=mix(c,uSky,smoothstep(uNear,uFar,dist));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  });
}

// ---------- Better palms, roofs, hills and ground dressing ----------
function ribbon(length: number, width: number, droop: number, lift: number) {
  const g = new THREE.PlaneGeometry(width, length, 2, 8); g.translate(0, length / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / length, x = p.getX(i) * Math.max(.06, Math.sin(Math.PI * (t * .9 + .08)));
    p.setXYZ(i, x, lift * t - droop * t * t - Math.abs(x) * .35, t * length * .85);
  }
  g.computeVertexNormals(); return g;
}
function clump(count: number, length: number, width: number, droop: number, lift: number, baseY: number) {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const g = ribbon(length * rnd(.75, 1.1), width, droop * rnd(.7, 1.3), lift * rnd(.6, 1.3));
    g.rotateY((i / count) * Math.PI * 2 + rnd(-.3, .3)); g.translate(0, baseY, 0); parts.push(g);
  }
  return mergeGeometries(parts)!;
}
function lumpy(g: THREE.BufferGeometry, amount: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + amount * (Math.sin(x * 3.1 + z * 1.7) * Math.cos(y * 2.3 - z * 2.9));
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals(); return g;
}
const dressing: { mesh: THREE.InstancedMesh; full: number }[] = [];

function upgradeWorld(scene: THREE.Scene) {
  const meshes: THREE.Mesh[] = [];
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  const roofs: THREE.Mesh[] = [];
  const buildings: { x: number; z: number; w: number; d: number }[] = [];
  for (const m of meshes) {
    const material = m.material as Std;
    const params = (m.geometry as any).parameters ?? {};
    const hex = material.color?.getHex?.();
    if ((m as THREE.InstancedMesh).isInstancedMesh) {
      if (hex === 0x2f7a3d) { m.geometry = clump(11, 4.2, 1.15, 3.4, 2.1, 7); material.side = THREE.DoubleSide; material.color.setHex(0x3c7a2c); material.needsUpdate = true; }
      if (hex === 0x3f8a44) { m.geometry = clump(7, .85, .09, .35, .9, -.35); material.side = THREE.DoubleSide; material.color.setHex(0x66903a); material.needsUpdate = true; }
      if (hex === 0x8a6a44) {
        const parts: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 12; i++) { const s = new THREE.CylinderGeometry(.34 - i * .012, .27 - i * .01, .6, 8, 1, true); s.translate(0, .3 + i * .59, 0); parts.push(s); }
        m.geometry = mergeGeometries(parts)!;
      }
      continue;
    }
    if (m.geometry.type === 'ConeGeometry' && params.radialSegments === 4) roofs.push(m);
    if (m.geometry.type === 'ConeGeometry' && params.radialSegments === 7) {
      const g = new THREE.ConeGeometry(55, 62, 40, 18); m.geometry = lumpy(g, .09);
    }
    if (m.geometry.type === 'BoxGeometry' && params.height > 3 && params.width > 6) buildings.push({ x: m.position.x, z: m.position.z, w: params.width, d: params.depth });
  }
  // Pointed toy roofs become flat roofs with parapets and beam ends.
  const wood = new THREE.MeshStandardMaterial({ color: 0x4e331d, roughness: .9 });
  for (const roof of roofs) {
    const r = (roof.geometry as any).parameters.radius as number;
    const h = roof.position.y - 1.2, x = roof.position.x, z = roof.position.z;
    const b = buildings.find((q) => Math.abs(q.x - x) < .1 && Math.abs(q.z - z) < .1);
    if (!b) continue;
    roof.visible = false;
    const stone = new THREE.MeshStandardMaterial({ color: r > 8 ? 0xd9c4a0 : 0xe8d8bb, roughness: .95 });
    const parts: THREE.BufferGeometry[] = [];
    const add = (w: number, ht: number, d: number, px: number, py: number, pz: number) => { const g = new THREE.BoxGeometry(w, ht, d); g.translate(px, py, pz); parts.push(g); };
    add(b.w + .5, .25, b.d + .5, x, h + .02, z);
    for (let i = -b.w / 2; i <= b.w / 2; i += 1.2) { add(.7, .55, .3, x + i, h + .4, z - b.d / 2); add(.7, .55, .3, x + i, h + .4, z + b.d / 2); }
    for (let i = -b.d / 2; i <= b.d / 2; i += 1.2) { add(.3, .55, .7, x - b.w / 2, h + .4, z + i); add(.3, .55, .7, x + b.w / 2, h + .4, z + i); }
    const cap = new THREE.Mesh(mergeGeometries(parts)!, stone); cap.castShadow = cap.receiveShadow = true; scene.add(cap);
    const beams: THREE.BufferGeometry[] = [];
    for (let i = -b.w / 2 + .6; i < b.w / 2; i += 1.4) { const g = new THREE.BoxGeometry(.22, .22, .7); g.translate(x + i, h - .5, z + b.d / 2 + .2); beams.push(g); }
    scene.add(new THREE.Mesh(mergeGeometries(beams)!, wood));
  }
  // Rocks, shrubs and grass, kept off paths, buildings and the market.
  const blocked = (x: number, z: number) =>
    Math.abs(x) < 11 && z > -50 || Math.abs(z - 8) < 5 || (Math.abs(x - 30) < 5 && z > -36 && z < 16) ||
    buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 2 && Math.abs(z - b.z) < b.d / 2 + 2) ||
    (x > 28 && x < 56 && z > -30 && z < -10);
  const scatter = (geo: THREE.BufferGeometry, material: Std, count: number, rMin: number, rMax: number, sMin: number, sMax: number, y: number, shadow: boolean) => {
    const mesh = new THREE.InstancedMesh(geo, material, count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let n = 0;
    for (let i = 0; i < count * 4 && n < count; i++) {
      const a = rnd(0, Math.PI * 2), r = rnd(rMin, rMax), x = Math.cos(a) * r, z = Math.sin(a) * r - 8, s = rnd(sMin, sMax);
      if (blocked(x, z) || z > 52) continue;
      e.set(0, rnd(0, 6.28), 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, y * s, z), q, new THREE.Vector3(s, s, s)); mesh.setMatrixAt(n++, m4);
    }
    mesh.count = n; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh); dressing.push({ mesh, full: n });
  };
  scatter(lumpy(new THREE.IcosahedronGeometry(1, 2), .22), new THREE.MeshStandardMaterial({ color: 0x80786a, roughness: .95 }), 130, 14, 100, .2, 1.1, .35, true);
  scatter(clump(16, 1.2, .38, .8, 1.3, 0), new THREE.MeshStandardMaterial({ color: 0x41702a, roughness: .9, side: THREE.DoubleSide }), 260, 14, 92, .5, 1.3, 0, true);
  scatter(clump(9, .6, .07, .2, .65, 0), new THREE.MeshStandardMaterial({ color: 0x7e9a42, roughness: .95, side: THREE.DoubleSide }), 1600, 8, 80, .5, 1.1, 0, false);
}

// ---------- Sound (synthesised, no downloads) ----------
let audio: AudioContext | null = null, master: GainNode | null = null, hiss: AudioBuffer | null = null, muted = false;
function startAudio() {
  if (audio) { void audio.resume(); return; }
  audio = new AudioContext(); master = audio.createGain(); master.gain.value = muted ? 0 : .8; master.connect(audio.destination);
  hiss = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const sea = audio.createBufferSource(); sea.buffer = hiss; sea.loop = true;
  const low = audio.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 420;
  const swell = audio.createGain(); swell.gain.value = .1;
  const lfo = audio.createOscillator(), depth = audio.createGain(); lfo.frequency.value = .11; depth.gain.value = .06;
  lfo.connect(depth).connect(swell.gain); lfo.start();
  sea.connect(low).connect(swell).connect(master); sea.start();
}
function burst(freq: number, len: number, vol: number, type: BiquadFilterType = 'bandpass') {
  if (!audio || !master || !hiss) return;
  const s = audio.createBufferSource(); s.buffer = hiss;
  const f = audio.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 1.2;
  const g = audio.createGain(), t = audio.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + len);
}
function ring() {
  if (!audio || !master) return;
  const t = audio.currentTime;
  for (const hz of [1900, 2870, 4100]) {
    const o = audio.createOscillator(), g = audio.createGain(); o.type = 'triangle'; o.frequency.value = hz;
    g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.001, t + .35);
    o.connect(g).connect(master); o.start(t); o.stop(t + .36);
  }
}

// ---------- Controls, sound button and objective pointer ----------
function setupUi() {
  addEventListener('pointerdown', startAudio);
  addEventListener('keydown', (e) => { startAudio(); const k = e.key.toLowerCase(); if (k === 'j') burst(2600, .18, .25); if (k === 'k') ring(); });
  document.getElementById('btnAtk')?.addEventListener('pointerdown', () => burst(2600, .18, .25));
  document.getElementById('btnParry')?.addEventListener('pointerdown', ring);
  // Push the touch stick all the way to run.
  const stick = document.getElementById('stick')!;
  let running = false;
  const run = (on: boolean) => { if (on === running) return; running = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: 'Shift' })); };
  stick.addEventListener('pointermove', (e) => {
    if (!e.buttons) return;
    const r = stick.getBoundingClientRect();
    run(Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) > r.width * .46);
  });
  stick.addEventListener('pointerup', () => run(false)); stick.addEventListener('pointercancel', () => run(false));
  const b = document.createElement('button');
  b.textContent = 'Sound: on'; b.style.cssText = 'position:fixed;right:118px;bottom:12px;z-index:8;padding:8px 12px;font-size:13px;margin:0';
  b.onclick = () => { muted = !muted; startAudio(); if (master) master.gain.value = muted ? 0 : .8; b.textContent = muted ? 'Sound: off' : 'Sound: on'; };
  document.body.appendChild(b);
}

const pointer = document.createElement('div');
pointer.style.cssText = 'position:fixed;z-index:5;pointer-events:none;display:none;color:#ffd98a;font:bold 13px Georgia;text-align:center;text-shadow:0 1px 4px #000;transform:translate(-50%,-50%)';
const target = new THREE.Vector3(), previous = new THREE.Vector3(), projected = new THREE.Vector3();
let stride = 0, tick = 0, ready = false;
let sun: THREE.DirectionalLight | null = null, marker: THREE.Object3D | null = null;
const sunOffset = new THREE.Vector3();

function setup(scene: THREE.Scene, camera: THREE.Camera) {
  upgradeTextures(scene); upgradeWater(scene); upgradeWorld(scene);
  scene.traverse((o) => {
    if ((o as THREE.DirectionalLight).isDirectionalLight) sun = o as THREE.DirectionalLight;
    const g = (o as THREE.Mesh).geometry as any;
    if (g?.type === 'TorusGeometry' && g.parameters.radius === 2.6) marker = o;
  });
  if (sun) { const c = sun.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.updateProjectionMatrix(); sun.shadow.normalBias = .03; sunOffset.copy(sun.position).sub(sun.target.position); }
  // main.ts aims the camera at the player every frame; record that point.
  const lookAt = camera.lookAt.bind(camera);
  camera.lookAt = ((v: THREE.Vector3) => { target.copy(v); lookAt(v); }) as THREE.Camera['lookAt'];
  document.body.appendChild(pointer);
}

function frame(scene: THREE.Scene, camera: THREE.Camera) {
  // Sun follows the player so shadows stay sharp and keep a steady angle.
  if (sun) { sun.position.copy(sun.target.position).add(sunOffset); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); }
  const fog = scene.fog as THREE.Fog | null;
  if (waterUniforms && sun && fog) {
    waterUniforms.uSun.value.copy(sun.position).sub(sun.target.position).normalize();
    waterUniforms.uLight.value = Math.min(1, sun.intensity / 2.2);
    waterUniforms.uSky.value.copy(fog.color); waterUniforms.uNear.value = fog.near; waterUniforms.uFar.value = fog.far;
  }
  const moved = Math.hypot(target.x - previous.x, target.z - previous.z);
  if (moved < 1 && target.x < 100 && target.z < 52) { stride += moved; if (stride > 1.7) { stride = 0; burst(380, .12, .2, 'lowpass'); } }
  previous.copy(target);
  if (marker) {
    const metres = Math.round(Math.hypot(marker.position.x - target.x, marker.position.z - target.z));
    projected.copy(marker.position).setY(marker.position.y + 3).project(camera);
    const behind = projected.z > 1;
    let x = (projected.x * (behind ? -1 : 1) + 1) / 2, y = (1 - projected.y) / 2;
    if (behind) y = .8;
    x = Math.max(.07, Math.min(.93, x)); y = Math.max(.24, Math.min(.8, y));
    const menu = document.getElementById('menu')!.style.display !== 'none';
    pointer.style.display = !menu && metres > 5 ? 'block' : 'none';
    pointer.style.left = `${x * 100}%`; pointer.style.top = `${y * 100}%`;
    pointer.textContent = `◆ ${metres} m`;
  }
  if (++tick % 60 === 0) {
    const text = document.getElementById('fps')!.textContent ?? '';
    const share = text.endsWith('low') ? .3 : text.endsWith('medium') ? .6 : 1;
    for (const d of dressing) d.mesh.count = Math.floor(d.full * share);
  }
}

setupUi();
THREE.Scene.prototype.onBeforeRender = function (this: THREE.Scene, _renderer: unknown, _scene: unknown, camera: unknown) {
  const cam = camera as THREE.Camera;
  if (!(cam as THREE.PerspectiveCamera).isPerspectiveCamera || !this.fog) return;
  if (!ready) { ready = true; setup(this, cam); }
  frame(this, cam);
} as THREE.Scene['onBeforeRender'];
