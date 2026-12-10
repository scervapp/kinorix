// @ts-nocheck
// Animated 3D Kinos (Meshy models). Every form shares one studio look and one animation library per rig type,
// so adding a form is just dropping /art/kino3d/<form>.glb in and listing it in MODELS3D (art.ts).
// Loaded lazily: the page shows the form's still until its model is ready, and keeps the still if WebGL fails.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<any>>();
const load = (url: string) => { if (!cache.has(url)) cache.set(url, loader.loadAsync(url)); return cache.get(url); };
let envTex = null;
const live = new Set<any>();

/** Elemental colour per kind: rim light tint and particles. */
const ELEM = {
  ember: { rim: 0xffb070, fx: [1.0, .55, .15] },
  moss: { rim: 0xb8ff9a, fx: [.45, 1.0, .35] },
  pud: { rim: 0x8fd8ff, fx: [.35, .75, 1.0] },
  air: { rim: 0xd8e4ff, fx: [.8, .85, 1.0] },
};

/** Clip names shared by both rig types (see clips-quad.glb / clips-biped.glb). */
export const ONE_SHOT = new Set(['attack', 'special', 'ko', 'hurt', 'roar', 'happy']);

function retarget(clips, bones) {
  const hipsName = bones.hips ? 'hips' : 'Hips', hb = bones[hipsName];
  return clips.map(c => {
    const k = c.clone();
    // keep rotations; only the hips may move, rescaled to this Kino's size, so shared clips never stretch a body
    k.tracks = k.tracks.filter(t => !t.name.endsWith('.position') || t.name === hipsName + '.position');
    for (const t of k.tracks) if (t.name === hipsName + '.position' && hb) {
      const v = t.values, x0 = v[0], y0 = v[1], z0 = v[2], r = Math.abs(y0) > 1e-6 ? hb.position.y / y0 : 1;
      for (let i = 0; i < v.length; i += 3) { v[i] = hb.position.x + (v[i] - x0) * r; v[i + 1] = hb.position.y + (v[i + 1] - y0) * r; v[i + 2] = hb.position.z + (v[i + 2] - z0) * r; }
    }
    return k;
  });
}

/** Mount a 3D Kino into `host` (which already shows the still). Resolves to a controller, or null if 3D is unavailable. */
export async function mountKino(host: HTMLElement, { form, rig, clip = 'idle', turn = -0.5, kind = 'ember', fx = [], t0 = 0, glow: glowInit = '' }) {
  const canvas = document.createElement('canvas');
  let r;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); } catch { return null; }
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  if (!envTex) envTex = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture;
  scene.environment = envTex; scene.environmentIntensity = .35;
  const el = ELEM[kind] || ELEM.ember;

  const key = new THREE.SpotLight(0xfff1e0, 11, 0, .5, .7, 1.4); key.position.set(1.2, 3.2, 2.2); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.radius = 5; scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fb4ff, .55); fill.position.set(-2.5, 1.2, 2); scene.add(fill);
  const rimL = new THREE.DirectionalLight(el.rim, 2.2); rimL.position.set(-2.2, 1.6, -2.6); scene.add(rimL);
  const rimR = new THREE.DirectionalLight(0xcfe0ff, 1.6); rimR.position.set(2.4, 1.4, -2.2); scene.add(rimR);
  scene.add(new THREE.HemisphereLight(0x8090a8, 0x201814, .35));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.ShadowMaterial({ opacity: .45 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  let gltf, lib;
  // rig 'static': a model whose auto-rig is poor; it shows without skeletal animation and just breathes
  try { [gltf, lib] = await Promise.all([load(`/art/kino3d/${form}.glb`), rig === 'static' ? { animations: [] } : load(`/art/kino3d/clips-${rig}.glb`)]); }
  catch { r.dispose(); return null; }
  if (!host.isConnected) { r.dispose(); return null; }

  // each mount needs its own skinned copy of the cached model
  const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js');
  const kino = clone(gltf.scene); const face = new THREE.Group(), root = new THREE.Group(); face.add(kino); root.add(face); scene.add(root);
  // four-legged Meshy rigs don't all face the same way: turn the head-hips line toward the camera
  const bn = {}; kino.traverse(o => { if (o.isBone) bn[o.name] = o; }); kino.updateMatrixWorld(true);
  const wp = n => bn[n] && bn[n].getWorldPosition(new THREE.Vector3());
  let fwd = null;
  if (wp('head') && wp('hips')) fwd = wp('head').sub(wp('hips'));
  // two-legged Meshy models come out of A-pose already facing +z (checked on all 36)
  if (fwd && (fwd.x || fwd.z)) face.rotation.y = -Math.atan2(fwd.x, fwd.z);
  face.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(face), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const s = 1 / Math.max(sz.x, sz.y, sz.z); face.scale.setScalar(s); face.position.set(-c.x * s, -box.min.y * s, -c.z * s);
  root.rotation.y = turn;
  const rimColor = new THREE.Color(el.rim), rimFlash = new THREE.Vector3();
  kino.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    const m = new THREE.MeshPhysicalMaterial({ map: o.material.map, roughness: .78, metalness: 0, sheen: .35, sheenRoughness: .45, sheenColor: new THREE.Color(0xffc49a), side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.rimColor = { value: rimColor }; sh.uniforms.rimFlash = { value: rimFlash };
      // rimFlash: combat telegraphs (white on a clean block, gold when the finisher is ready, red in sudden heat)
      sh.fragmentShader = 'uniform vec3 rimColor;\nuniform vec3 rimFlash;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.6);\n totalEmissiveRadiance += rimColor * fr * .35 * diffuseColor.rgb * 1.6 + rimFlash * (fr * fr * 2.2 + fr * .25);');
    };
    o.material = m;
  });
  const bones = {}; kino.traverse(o => { if (o.isBone) bones[o.name] = o; });

  // elemental particles from the tail tip (four-legged rigs) or the hips (two-legged)
  // fire comes from the tail tip on four-legged forms and from both hands on two-legged ones
  const tip = bones.tail_07 || bones.tail_06, hands = [bones.LeftHand, bones.RightHand].filter(Boolean);
  const emit = tip ? [[tip, bones.tail_06 || tip]] : hands.length ? hands.map(h => [h, h]) : [[kino, kino]];
  const N = kind === 'ember' ? 260 : 90, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), life = new Float32Array(N).fill(-1), vel = new Float32Array(N * 3);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3)); pg.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const spr = document.createElement('canvas'); spr.width = spr.height = 64; const sx = spr.getContext('2d');
  const rg = sx.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.35, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); sx.fillStyle = rg; sx.fillRect(0, 0, 64, 64);
  const pmat = new THREE.ShaderMaterial({ uniforms: { map: { value: new THREE.CanvasTexture(spr) } }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float size; varying vec3 vC; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*400./-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.a, t.a); }' });
  const pts = new THREE.Points(pg, pmat); pts.frustumCulled = false;
  const fireOn = emit[0][0] !== kino;
  if (fireOn || kind !== 'ember') scene.add(pts);
  const glow = new THREE.PointLight(new THREE.Color(...el.fx), fireOn && kind === 'ember' ? .45 : 0, .9, 2); scene.add(glow);
  const a = new THREE.Vector3(), b = new THREE.Vector3(); let seed = 9;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function particles(dt, t) {
    const pick = () => { const e = emit[Math.floor(rnd() * emit.length)]; e[0].getWorldPosition(a); e[1].getWorldPosition(b); a.lerp(b, .45); };
    pick();
    const ember = kind === 'ember' && fireOn;
    let spawn = Math.round(dt * (ember ? 800 : 60));
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0 && spawn > 0) {
        spawn--; if (emit.length > 1) pick(); life[i] = ember ? .22 + rnd() * .3 : 1 + rnd() * 1.2;
        const ang = rnd() * 6.28, rr = ember ? rnd() * .03 : .15 + rnd() * .35;
        pos[i * 3] = a.x + Math.cos(ang) * rr; pos[i * 3 + 1] = ember ? a.y : rnd() * .5; pos[i * 3 + 2] = a.z + Math.sin(ang) * rr;
        vel[i * 3] = (rnd() - .5) * .12; vel[i * 3 + 1] = ember ? .22 + rnd() * .3 : .05 + rnd() * .1; vel[i * 3 + 2] = (rnd() - .5) * .12;
      }
      if (life[i] > 0) {
        life[i] -= dt; const k = Math.max(life[i], 0) / (ember ? .52 : 2.2);
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (ember) { col[i * 3] = k + .2; col[i * 3 + 1] = .75 * k * k + .08; col[i * 3 + 2] = .35 * k * k * k; size[i] = .13 * (.25 + k); }
        else { const f = Math.sin(Math.PI * Math.min(1, k)); col[i * 3] = el.fx[0] * f * .8; col[i * 3 + 1] = el.fx[1] * f * .8; col[i * 3 + 2] = el.fx[2] * f * .8; size[i] = .03; }
      } else size[i] = 0;
    }
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = pg.attributes.size.needsUpdate = true;
    glow.position.copy(a); glow.position.y += .05; if (ember) glow.intensity = .45 + .15 * Math.sin(t * 23) + .1 * Math.sin(t * 37 + 1);
  }

  /* ---------- game juice: hit-stop, camera shake/zoom, rim telegraphs, impact bursts, squash ---------- */
  const H = sz.y * s; // model height in world units (the model is scaled so its largest side is 1)
  const queue = []; let stopUntil = 0, slowUntil = 0, squashT = -9, squashA = 1, glowMode = glowInit || '';
  let shakeA = 0, zoomTo = 0, zoomCur = 0, zoomUntil = 0; const flashC = new THREE.Vector3(), tmpV = new THREE.Vector3();
  const M = 320, ipos = new Float32Array(M * 3), icol = new Float32Array(M * 3), isz = new Float32Array(M), ilife = new Float32Array(M), imax = new Float32Array(M),
    ivel = new Float32Array(M * 3), igr = new Float32Array(M), ibase = new Float32Array(M * 3), isz0 = new Float32Array(M), iwob = new Float32Array(M);
  const ig = new THREE.BufferGeometry();
  ig.setAttribute('position', new THREE.BufferAttribute(ipos, 3)); ig.setAttribute('color', new THREE.BufferAttribute(icol, 3)); ig.setAttribute('size', new THREE.BufferAttribute(isz, 1));
  const ipts = new THREE.Points(ig, pmat); ipts.frustumCulled = false; scene.add(ipts);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .012; ring.visible = false; scene.add(ring); let ringT = 9;
  const hitLight = new THREE.PointLight(0xffffff, 0, 2.2 * Math.max(H, .5), 2); hitLight.position.set(0, H * .55, .35); scene.add(hitLight);
  let slot = 0;
  function spawn(x, y, z, vx, vy, vz, life, size, r, g, b, grav = 0, wob = 0) {
    const i = slot = (slot + 1) % M;
    ipos[i * 3] = x; ipos[i * 3 + 1] = y; ipos[i * 3 + 2] = z; ivel[i * 3] = vx; ivel[i * 3 + 1] = vy; ivel[i * 3 + 2] = vz;
    ilife[i] = imax[i] = life; isz0[i] = size; ibase[i * 3] = r; ibase[i * 3 + 1] = g; ibase[i * 3 + 2] = b; igr[i] = grav; iwob[i] = wob;
  }
  /** an element-coloured burst where a hit lands: embers, droplets, leaves or wind rings */
  function burst(k, p = 1) {
    const cx = 0, cy = H * .55, cz = .18, c = (ELEM[k] || ELEM.ember).fx, sph = () => { const u = rnd() * 2 - 1, th = rnd() * 6.283, q = Math.sqrt(1 - u * u); return [q * Math.cos(th), u, q * Math.sin(th)]; };
    spawn(cx, cy, cz + .05, 0, 0, 0, .1, .3 * H * Math.min(p, 1.6), .9, .9, .9); // white core flash
    spawn(cx, cy, cz + .04, 0, 0, 0, .24, .32 * H * Math.min(p, 1.6), c[0] * .8, c[1] * .8, c[2] * .8);
    const n = Math.round((k === 'air' ? 48 : k === 'pud' ? 48 : k === 'moss' ? 38 : 46) * p);
    for (let j = 0; j < n; j++) {
      const [dx, dy, dz] = sph();
      if (k === 'ember') { const v = (.8 + rnd() * 1.6) * H; spawn(cx, cy, cz, dx * v, dy * v + .3 * H, dz * v, .3 + rnd() * .35, (.07 + rnd() * .09) * H, .95, .38 + rnd() * .25, .06, .9 * H); }
      else if (k === 'pud') { const v = (.6 + rnd() * 1.3) * H; spawn(cx, cy, cz, dx * v, Math.abs(dy) * v * 1.2 + .4 * H, dz * v, .45 + rnd() * .35, (.07 + rnd() * .07) * H, .5 + rnd() * .2, .82, 1.15, -4.2 * H); }
      else if (k === 'moss') { const v = (.35 + rnd() * .9) * H; spawn(cx, cy, cz, dx * v, Math.abs(dy) * v + .25 * H, dz * v, .8 + rnd() * .5, (.08 + rnd() * .07) * H, .35 + rnd() * .3, .9 + rnd() * .2, .25, -1.1 * H, 4 + rnd() * 5); }
      else { const th = (j / n) * 6.283, v = (1.3 + rnd() * .5) * H, ring2 = j % 2; spawn(cx, cy + (ring2 ? .12 * H : -.08 * H), cz, Math.cos(th) * v, (rnd() - .5) * .2 * H, Math.sin(th) * v * .6, .3 + rnd() * .15, (.06 + rnd() * .05) * H, .8, .88, 1.1); }
    }
    ring.material.color.setRGB(c[0], c[1], c[2]); ring.visible = true; ringT = 0; ring.userData.p = p;
    hitLight.color.setRGB(Math.min(1, c[0] + .3), Math.min(1, c[1] + .3), Math.min(1, c[2] + .3)); hitLight.intensity = .35 * p;
  }
  function impacts(dt) {
    for (let i = 0; i < M; i++) {
      if (ilife[i] <= 0) { isz[i] = 0; continue; }
      ilife[i] -= dt; const k = Math.max(0, ilife[i] / imax[i]);
      ivel[i * 3 + 1] += igr[i] * dt; const drag = Math.exp(-dt * 2.2);
      ivel[i * 3] *= drag; ivel[i * 3 + 2] *= drag;
      ipos[i * 3] += (ivel[i * 3] + (iwob[i] ? Math.sin(ilife[i] * iwob[i] * 3) * .25 * H : 0)) * dt; ipos[i * 3 + 1] += ivel[i * 3 + 1] * dt; ipos[i * 3 + 2] += ivel[i * 3 + 2] * dt;
      const fade = k * k * (3 - 2 * k);
      icol[i * 3] = ibase[i * 3] * fade; icol[i * 3 + 1] = ibase[i * 3 + 1] * fade; icol[i * 3 + 2] = ibase[i * 3 + 2] * fade; isz[i] = isz0[i] * (imax[i] < .3 ? .4 + .6 * k : .5 + .5 * k);
    }
    ig.attributes.position.needsUpdate = ig.attributes.color.needsUpdate = ig.attributes.size.needsUpdate = true;
    if (ring.visible) { ringT += dt; const q = Math.min(1, ringT / .45), e = 1 - Math.pow(1 - q, 3); ring.scale.setScalar(.05 + e * 1.1 * H * (ring.userData.p || 1)); ring.material.opacity = (1 - q) * .85; if (q >= 1) ring.visible = false; }
    hitLight.intensity *= Math.exp(-dt * 14);
  }
  function fire(e) {
    const now = Date.now();
    if (e.k === 'hit') {
      const heavy = e.big || e.crit || e.counter || e.fin;
      play(e.ko ? 'ko' : 'hurt', .08);
      burst(e.kind || kind, e.fin ? 1.8 : heavy ? 1.35 : .85);
      flashC.set(1, .3, .2).multiplyScalar(heavy ? .9 : .5);
      if (heavy) { stopUntil = now + (e.fin ? 110 : 80); shakeA = Math.max(shakeA, (e.fin ? .055 : .035) * H); } else shakeA = Math.max(shakeA, .014 * H);
    } else if (e.k === 'stop') stopUntil = Math.max(stopUntil, now + (e.ms || 80));
    else if (e.k === 'shake') shakeA = Math.max(shakeA, (e.a || .03) * H);
    else if (e.k === 'flash') { const c = new THREE.Color(e.c || '#ffffff'); flashC.set(c.r, c.g, c.b).multiplyScalar(e.s || 1.6); }
    else if (e.k === 'zoom') { zoomTo = e.z || .2; zoomUntil = now + (e.d || 500); }
    else if (e.k === 'slow') slowUntil = now + (e.ms || 600);
    else if (e.k === 'burst') burst(e.kind || kind, e.p || 1);
    else if (e.k === 'play') play(e.clip, .1);
  }
  const GOLD = new THREE.Vector3(1, .72, .18), RED = new THREE.Vector3(1, .16, .06);
  function juice(dt, t, now, frozen) {
    // rim telegraphs: persistent (finisher ready = gold pulse, sudden heat = red flare) plus decaying flashes
    rimFlash.set(0, 0, 0);
    if (glowMode.includes('red')) rimFlash.addScaledVector(RED, .45 + .2 * Math.sin(t * 3.1));
    if (glowMode.includes('gold')) rimFlash.addScaledVector(GOLD, .4 + .35 * Math.sin(t * 6.5));
    rimFlash.add(flashC); flashC.multiplyScalar(Math.exp(-dt * 7));
    // squash-and-stretch: a quick damped spring
    const tau = t - squashT;
    if (tau < 1.4) { const e = Math.sin(tau * 17) * Math.exp(-tau * 5.5) * squashA; root.scale.set(1 + .045 * e, 1 - .09 * e, 1 + .045 * e); } else root.scale.set(1, 1, 1);
    // camera: zoom swoop + shake
    if (now > zoomUntil) zoomTo = 0;
    zoomCur += (zoomTo - zoomCur) * (1 - Math.exp(-dt * (zoomTo > zoomCur ? 9 : 5)));
    tmpV.copy(camBase).sub(camLook).multiplyScalar(1 - zoomCur).add(camLook);
    if (shakeA > 1e-4) { tmpV.x += (rnd() - .5) * 2 * shakeA; tmpV.y += (rnd() - .5) * 2 * shakeA; shakeA *= Math.exp(-dt * (frozen ? 4 : 11)); } else shakeA = 0;
    cam.position.copy(tmpV); cam.lookAt(camLook);
  }
  const cam = new THREE.PerspectiveCamera(30, 1, .01, 50);
  function frame() {
    const w = host.clientWidth || 300, h = host.clientHeight || 300;
    r.setSize(w, h, false); cam.aspect = w / h;
    // fit the Kino's height (and width on narrow boxes) with the feet near the bottom
    const hgt = sz.y * s, wid = Math.max(sz.x, sz.z) * s, t = Math.tan(15 * Math.PI / 180);
    const d = Math.max(hgt / (2 * t) * (rig === 'biped' ? 1.22 : 1.4), wid / (2 * t * cam.aspect) * 1.15, 1.2);
    camBase.set(0, hgt * .5 + d * .1, d); camLook.set(0, hgt * .47, 0);
    cam.position.copy(camBase); cam.lookAt(camLook); cam.updateProjectionMatrix();
  }
  const camBase = new THREE.Vector3(), camLook = new THREE.Vector3();

  const mixer = new THREE.AnimationMixer(kino);
  const clips = Object.fromEntries(retarget(lib.animations, bones).map(k => [k.name, k]));
  let action = null, base = 'idle';
  function play(name, fade = .25) {
    const cl = clips[name] || clips.idle; if (!cl) return;
    const act = mixer.clipAction(cl), once = ONE_SHOT.has(cl.name);
    act.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); act.clampWhenFinished = once && cl.name === 'ko'; act.reset().play();
    if (action && action !== act) action.crossFadeTo(act, fade, false);
    action = act; if (!once) base = cl.name;
  }
  mixer.addEventListener('finished', e => { if (e.action.getClip().name !== 'ko') play(base, .3); });
  play(clip);

  canvas.className = 'k3d-canvas';
  host.appendChild(canvas); host.classList.add('k3d-on'); frame();
  const ro = new ResizeObserver(frame); ro.observe(host);
  const clock = new THREE.Clock();
  const ctl = {
    play, setBase(n) { base = n; play(n); },
    /** switch to a clip from new markup: one-shots play once, loops become the new base */
    set(n) { if (!n) return; if (ONE_SHOT.has(n)) play(n, .15); else if (n !== base) { base = n; play(n, .3); } },
    /** springy squash-and-stretch, for taps and care actions */
    squash(amt = 1) { squashT = clock.elapsedTime; squashA = amt; },
    /** queue combat effects: [{ t: ms after t0, k: 'hit'|'stop'|'shake'|'flash'|'zoom'|'burst'|'slow', ... }] */
    fx(list, at = Date.now()) { for (const e of list) queue.push({ ...e, at: at + (e.t || 0) }); queue.sort((x, y) => x.at - y.at); },
    glow(g) { glowMode = g || ''; },
    dispose() { (host as any).__k3d = null; ro.disconnect(); ig.dispose(); ring.geometry.dispose(); ring.material.dispose(); live.delete(ctl); mixer.stopAllAction(); r.dispose(); r.forceContextLoss(); pg.dispose(); pmat.dispose(); canvas.remove(); host.classList.remove('k3d-on');
      if (host.previousElementSibling) (host.previousElementSibling as HTMLElement).style.visibility = ''; }, // the still comes back
    tick() {
      if (!host.isConnected) return ctl.dispose();
      const dt = Math.min(clock.getDelta(), 1 / 20);
      const now = Date.now();
      while (queue.length && queue[0].at <= now) { const e = queue.shift(); if (now - e.at < 450) fire(e); }
      const frozen = now < stopUntil, ts = now < slowUntil ? .35 : 1;
      mixer.update(frozen ? 0 : dt * ts); if (rig === 'static') { const tt = clock.elapsedTime; face.scale.setScalar(s * (1 + .012 * Math.sin(tt * 2.2))); root.rotation.y = turn + .06 * Math.sin(tt * .7); } juice(dt, clock.elapsedTime, now, frozen); kino.updateMatrixWorld(true); particles(frozen ? 0 : dt * ts, clock.elapsedTime); impacts(frozen ? dt * .15 : dt * ts); r.render(scene, cam);
    },
  };
  (host as any).__k3d = ctl; if (fx && fx.length) ctl.fx(fx, t0 || Date.now());
  live.add(ctl); kick();
  return ctl;
}

let running = false;
function kick() {
  if (running) return; running = true;
  const loop = () => {
    if (!live.size) { running = false; return; }
    if (!document.hidden) for (const k of [...live]) { try { k.tick(); } catch { k.dispose(); } }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
