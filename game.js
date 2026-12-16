import * as THREE from 'three';

/* =========================================================================
   SUBWAY RUSH — an endless runner in the spirit of Subway Surfers
   Three.js, single file. Pooled obstacles, instanced coins/track/scenery.
   ========================================================================= */

// ---------- renderer / scene / camera ----------
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x82b4ff);
scene.fog = new THREE.Fog(0x9fb6e6, 55, 160);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 220);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x3a2f2a, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d6, 1.15); sun.position.set(-6, 14, 8); scene.add(sun);
const fill = new THREE.DirectionalLight(0x88aaff, 0.35); fill.position.set(8, 6, -4); scene.add(fill);

// ---------- constants ----------
const LANE_X = [-2.2, 0, 2.2];
const LANE_W = 2.1;
const PLAYER_Z = 4;
const SPAWN_Z = -150;
const KILL_Z = 12;
const GRAVITY = -34;
const JUMP_V = 12.5;
const BASE_SPEED = 15;
const MAX_SPEED = 34;
const SPEED_RAMP = 0.45;

// ---------- shared materials ----------
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0x39445a, roughness: 0.95, metalness: 0 }),
  tie:  new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.95 }),
  rail: new THREE.MeshStandardMaterial({ color: 0xd2d8e4, roughness: 0.4, metalness: 0.6 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xe23b3b, roughness: 0.7 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x4a5670, roughness: 0.9 }),
  blob: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  coin: new THREE.MeshStandardMaterial({ color: 0xffc832, roughness: 0.3, metalness: 0.7, emissive: 0x3a2400, emissiveIntensity: 0.5 }),
  coinCore: new THREE.MeshStandardMaterial({ color: 0x8a5a10, roughness: 0.4, metalness: 0.6 }),
  hurdle: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }),
  hurdleRed: new THREE.MeshStandardMaterial({ color: 0xd83333, roughness: 0.6 }),
  post: new THREE.MeshStandardMaterial({ color: 0x2c3340, roughness: 0.5, metalness: 0.4 }),
  bar: new THREE.MeshStandardMaterial({ color: 0xffb020, roughness: 0.4, emissive: 0x5a3600, emissiveIntensity: 0.5 }),
  sign: new THREE.MeshStandardMaterial({ color: 0xd83333, roughness: 0.5 }),
};
const TRAIN_COLORS = [0xe84a4a, 0x38b6c4, 0xf0a13a, 0xd7dbe0, 0x5a76d6, 0x9b5cd6];
const TRAIN_MAT = TRAIN_COLORS.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.15 }));
const TRAIN_ROOF = TRAIN_COLORS.map(c => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.4), roughness: 0.6 }));

const dummy = new THREE.Object3D();
const tmpCol = new THREE.Color();
const clamp = THREE.MathUtils.clamp;

// =========================================================================
// GROUND / TRACK
// =========================================================================
const floor = new THREE.Mesh(new THREE.BoxGeometry(22, 0.6, 320), M.floor);
floor.position.set(0, -0.3, -110);
scene.add(floor);

// moving ties (instanced) — sell the sense of speed
const TIE_MAX = 52, TIE_SPAN = 132, TIE_GAP = TIE_SPAN / TIE_MAX;
const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(9.5, 0.08, 0.4), M.tie, TIE_MAX);
const tieZ = new Array(TIE_MAX);
for (let i = 0; i < TIE_MAX; i++) {
  tieZ[i] = 8 - i * TIE_GAP;
  dummy.position.set(0, 0.04, tieZ[i]); dummy.rotation.set(0,0,0); dummy.scale.setScalar(1);
  dummy.updateMatrix(); ties.setMatrixAt(i, dummy.matrix);
}
scene.add(ties);

function scrollTies(dt, sp) {
  for (let i = 0; i < TIE_MAX; i++) {
    tieZ[i] += sp * dt;
    if (tieZ[i] > 8) tieZ[i] -= TIE_SPAN;
    dummy.position.set(0, 0.04, tieZ[i]); dummy.rotation.set(0,0,0); dummy.scale.setScalar(1);
    dummy.updateMatrix(); ties.setMatrixAt(i, dummy.matrix);
  }
  ties.instanceMatrix.needsUpdate = true;
}

// static rails (two per lane)
for (let li = 0; li < 3; li++) for (const off of [-0.7, 0.7]) {
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 300), M.rail);
  r.position.set(LANE_X[li] + off, 0.03, -90); scene.add(r);
}
for (const x of [-3.1, 3.1]) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 300), M.stripe);
  s.position.set(x, 0.03, -90); scene.add(s);
}
for (const x of [-4.2, 4.2]) {
  const w = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 320), M.wall);
  w.position.set(x, 0.7, -110); scene.add(w);
}

// moving side scenery (instanced colored blocks = city buildings)
const SCN_MAX = 26, SCN_SPAN = 260;
const scenery = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 1, 1),
  new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.1 }), SCN_MAX);
scenery.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SCN_MAX * 3), 3);
const scn = new Array(SCN_MAX);
const scnPal = [0x6a4f8f, 0x8f4f6a, 0x4f6a8f, 0x7a5a3a, 0x3a6a5a, 0x8f7a4f];
for (let i = 0; i < SCN_MAX; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  scn[i] = { z: 20 - i * (SCN_SPAN / SCN_MAX), h: 4 + Math.abs(Math.sin(i * 12.9)) * 7, w: 1.8 + Math.abs(Math.sin(i * 4.1)) * 2.4, side, d: 5 + Math.abs(Math.sin(i)) * 6 };
  tmpCol.setHex(scnPal[i % scnPal.length]); scenery.setColorAt(i, tmpCol);
}
scene.add(scenery);
function scrollScenery(dt, sp) {
  for (let i = 0; i < SCN_MAX; i++) {
    const s = scn[i];
    s.z += sp * dt; if (s.z > 20) s.z -= SCN_SPAN;
    dummy.position.set(s.side * (4.6 + 1.3 * s.w), s.h / 2, s.z);
    dummy.rotation.set(0, 0, 0); dummy.scale.set(s.w, s.h, s.d);
    dummy.updateMatrix(); scenery.setMatrixAt(i, dummy.matrix);
  }
  scenery.instanceMatrix.needsUpdate = true;
}

// =========================================================================
// COINS (instanced)
// =========================================================================
const COIN_MAX = 90;
const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 18); coinGeo.rotateX(Math.PI / 2);
const coinInnerGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.2, 18); coinInnerGeo.rotateX(Math.PI / 2);
const coins = new THREE.InstancedMesh(coinGeo, M.coin, COIN_MAX);
const coinCore = new THREE.InstancedMesh(coinInnerGeo, M.coinCore, COIN_MAX);
scene.add(coins, coinCore);
const coinData = Array.from({ length: COIN_MAX }, () => ({ active: false, lane: 0, z: 0, spin: 0 }));
let coinCursor = 0;

function spawnCoinLine(lane, z, count) {
  for (let i = 0; i < count; i++) {
    for (let n = 0; n < COIN_MAX; n++) {
      const idx = (coinCursor + n) % COIN_MAX;
      const c = coinData[idx];
      if (!c.active) {
        c.active = true; c.lane = lane; c.z = z - i * 2.2; c.spin = Math.random() * 6;
        coinCursor = (idx + 1) % COIN_MAX; break;
      }
    }
  }
}
function clearCoins() {
  for (let i = 0; i < COIN_MAX; i++) {
    coinData[i].active = false;
    dummy.position.set(0, -100, 0); dummy.rotation.set(0,0,0); dummy.scale.setScalar(0.0001);
    dummy.updateMatrix(); coins.setMatrixAt(i, dummy.matrix); coinCore.setMatrixAt(i, dummy.matrix);
  }
  coins.instanceMatrix.needsUpdate = true; coinCore.instanceMatrix.needsUpdate = true;
}
function scrollCoins(dt, sp, playerLane, onCollect) {
  for (let i = 0; i < COIN_MAX; i++) {
    const c = coinData[i];
    if (c.active) {
      c.z += sp * dt; c.spin += dt * 3.2;
      if (c.lane === playerLane && Math.abs(c.z - PLAYER_Z) < 0.9) { c.active = false; onCollect(); }
      if (c.z > KILL_Z) c.active = false;
    }
    if (c.active) {
      dummy.position.set(LANE_X[c.lane], 1.0, c.z); dummy.rotation.set(0, c.spin, 0); dummy.scale.setScalar(1);
    } else {
      dummy.position.set(0, -100, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.0001);
    }
    dummy.updateMatrix(); coins.setMatrixAt(i, dummy.matrix); coinCore.setMatrixAt(i, dummy.matrix);
  }
  coins.instanceMatrix.needsUpdate = true; coinCore.instanceMatrix.needsUpdate = true;
}

// =========================================================================
// SKATEBOARD PICKUPS (limited) + BOARD EXPLOSIONS
// =========================================================================
const BOARD_PICKUP_MAX = 2;
const bpBoardGeo = new THREE.BoxGeometry(0.72, 0.14, 1.4);
const bpMat = new THREE.MeshStandardMaterial({ color: 0x38b6c4, roughness: 0.3, metalness: 0.4, emissive: 0x0a4a52, emissiveIntensity: 0.8 });
const bpWheelGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10); bpWheelGeo.rotateZ(Math.PI / 2);
const bpWheelMat = new THREE.MeshStandardMaterial({ color: 0x242424, roughness: 0.7 });
const bpGlowMat = new THREE.MeshBasicMaterial({ color: 0x7fe0ea, transparent: true, opacity: 0.32, depthWrite: false });
const boardPickups = [];
for (let i = 0; i < BOARD_PICKUP_MAX; i++) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(bpBoardGeo, bpMat); b.position.y = 0.9; g.add(b);
  for (const sx of [-0.25, 0.25]) for (const sz of [-0.4, 0.4]) {
    const w = new THREE.Mesh(bpWheelGeo, bpWheelMat); w.position.set(sx, 0.62, sz); g.add(w);
  }
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 1.6), bpGlowMat); glow.position.y = 0.9; g.add(glow);
  g.visible = false; scene.add(g);
  boardPickups.push({ active: false, lane: 1, z: 0, bob: Math.random() * 6, group: g });
}
function spawnBoardPickup(lane, z) {
  const p = boardPickups.find(x => !x.active); if (!p) return;
  p.active = true; p.lane = lane; p.z = z; p.bob = Math.random() * 6;
  p.group.position.set(LANE_X[lane], 0, z); p.group.visible = true;
}
function clearBoards() { for (const p of boardPickups) { p.active = false; p.group.visible = false; } }
function scrollBoardPickups(dt, sp, playerLane, onCollect) {
  for (const p of boardPickups) if (p.active) {
    p.z += sp * dt; p.bob += dt * 3;
    p.group.position.z = p.z; p.group.position.y = Math.sin(p.bob) * 0.06;
    // Use actual lane position (laneX) for smoother collection during lane transitions
    const actualLane = Math.round((laneX + 2.2) / 2.2); // 0, 1, or 2
    const inCorrectLane = p.lane === actualLane || p.lane === targetLane;
    if (inCorrectLane && Math.abs(p.z - PLAYER_Z) < 1.5) { p.active = false; p.group.visible = false; onCollect(); }
    else if (p.z > KILL_Z) { p.active = false; p.group.visible = false; }
  }
}

// =========================================================================
// EXPLOSIONS & CAMERA SHAKE
// =========================================================================
let shakeTimer = 0, shakeMag = 0;
function triggerShake(mag = 0.35, dur = 0.35) {
  shakeMag = mag;
  shakeTimer = dur;
}

const EXP_MAX = 4;
const expPool = [];
const expPartGeo = new THREE.SphereGeometry(0.3, 8, 8);
const expRingGeo = new THREE.RingGeometry(0.2, 0.5, 20);
expRingGeo.rotateX(-Math.PI / 2);
const expFlashGeo = new THREE.SphereGeometry(0.8, 12, 12);

for (let i = 0; i < EXP_MAX; i++) {
  const g = new THREE.Group();
  const colors = [0xff4d1a, 0xffa500, 0xffdd33, 0xffffff, 0x38b6c4];
  const parts = [];
  for (let j = 0; j < 18; j++) {
    const col = colors[j % colors.length];
    const m = new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.4,
      metalness: 0.2,
      transparent: true,
      opacity: 1.0,
      emissive: col,
      emissiveIntensity: 0.8
    });
    const p = new THREE.Mesh(expPartGeo, m);
    p.userData = { vel: new THREE.Vector3(), baseScale: 0.5 + Math.random() * 0.5 };
    g.add(p);
    parts.push(p);
  }

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffe680,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const ring = new THREE.Mesh(expRingGeo, ringMat);
  ring.position.y = 0.15;
  g.add(ring);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false
  });
  const flash = new THREE.Mesh(expFlashGeo, flashMat);
  flash.position.y = 0.8;
  g.add(flash);

  g.visible = false;
  scene.add(g);
  expPool.push({ active: false, t: 0, life: 0.7, group: g, parts, ring, flash });
}

function boom(x, y, z, scale = 1.0) {
  const e = expPool.find(p => !p.active);
  if (!e) return;
  e.active = true;
  e.t = 0;
  e.life = 0.7;
  e.group.position.set(x, y, z);
  e.group.visible = true;

  for (const p of e.parts) {
    p.position.set(0, 0.4, 0);
    const theta = Math.random() * Math.PI * 2;
    const phi = (Math.random() - 0.2) * Math.PI * 0.6;
    const spd = (4 + Math.random() * 8) * scale;
    p.userData.vel.set(
      Math.cos(theta) * Math.cos(phi) * spd,
      Math.abs(Math.sin(phi)) * spd + 2,
      Math.sin(theta) * Math.cos(phi) * spd
    );
    p.scale.setScalar(p.userData.baseScale * scale);
    p.material.opacity = 1.0;
  }

  e.ring.scale.setScalar(0.1);
  e.ring.material.opacity = 0.9;
  e.ring.visible = true;

  e.flash.scale.setScalar(scale * 0.5);
  e.flash.material.opacity = 0.95;
  e.flash.visible = true;
}

function clearExplosions() {
  for (const e of expPool) {
    e.active = false;
    e.group.visible = false;
  }
}

function scrollExplosions(dt, sp = 0) {
  for (const e of expPool) if (e.active) {
    e.t += dt;
    const k = Math.min(1, e.t / e.life);
    for (const p of e.parts) {
      p.userData.vel.y -= 14 * dt;
      p.position.x += p.userData.vel.x * dt;
      p.position.y += p.userData.vel.y * dt;
      p.position.z += (p.userData.vel.z + sp * 0.3) * dt;
      p.scale.setScalar(Math.max(0.001, p.userData.baseScale * (1 - k * 0.7)));
      p.material.opacity = Math.max(0, 1 - k);
    }

    const ringScale = 0.2 + k * 8.0;
    e.ring.scale.set(ringScale, ringScale, ringScale);
    e.ring.material.opacity = Math.max(0, 0.9 * (1 - k * 1.2));

    if (k < 0.25) {
      e.flash.scale.setScalar(1 + k * 8);
      e.flash.material.opacity = 0.95 * (1 - k * 3);
    } else {
      e.flash.visible = false;
    }

    if (k >= 1) {
      e.active = false;
      e.group.visible = false;
    }
  }
}

// =========================================================================
// TRAINS (pooled groups)
// =========================================================================
const tBody = new THREE.BoxGeometry(LANE_W, 1.8, 1);
const tRoof = new THREE.BoxGeometry(LANE_W * 0.9, 0.35, 1);
const tGlass = new THREE.BoxGeometry(LANE_W * 0.72, 0.5, 0.2);
const tWheel = new THREE.CylinderGeometry(0.32, 0.32, 0.5, 12); tWheel.rotateZ(Math.PI / 2);
const tWheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.6, metalness: 0.5 });

const trainPool = [];
for (let i = 0; i < 6; i++) {
  const m = i % TRAIN_COLORS.length;
  const g = new THREE.Group();
  const body = new THREE.Mesh(tBody, TRAIN_MAT[m]); body.position.y = 1.25; g.add(body);
  const roof = new THREE.Mesh(tRoof, TRAIN_ROOF[m]); roof.position.y = 2.25; g.add(roof);
  const glass = new THREE.Mesh(tGlass, new THREE.MeshStandardMaterial({ color: 0x1a2233, roughness: 0.3, metalness: 0.5, emissive: 0x112033, emissiveIntensity: 0.4 }));
  glass.position.set(0, 1.5, 0.55); g.add(glass);
  for (const sx of [-0.65, 0.65]) for (const sz of [-0.35, 0.35]) {
    const wh = new THREE.Mesh(tWheel, tWheelMat); wh.position.set(sx, 0.35, sz); g.add(wh);
  }
  g.visible = false; scene.add(g);
  trainPool.push({ active: false, lane: 1, z: 0, len: 8, group: g, body, glass });
}
function spawnTrain(lane, z, len) {
  const t = trainPool.find(x => !x.active); if (!t) return;
  t.active = true; t.lane = lane; t.z = z; t.len = len;
  t.body.scale.set(1, 1, len); t.glass.scale.set(1, 1, 1);
  t.group.position.set(LANE_X[lane], 0, z + len / 2); t.group.visible = true;
}
function clearTrains() { for (const t of trainPool) { t.active = false; t.group.visible = false; } }
function scrollTrains(dt, sp) {
  for (const t of trainPool) if (t.active) {
    t.z += sp * dt; t.group.position.z = t.z + t.len / 2;
    if (t.z > KILL_Z) { t.active = false; t.group.visible = false; }
  }
}

// =========================================================================
// HURDLES (jump) + OVERHEAD BARS (roll) — pooled
// =========================================================================
const hGeoA = new THREE.BoxGeometry(LANE_W, 0.55, 0.25);
const oPostGeo = new THREE.BoxGeometry(0.22, 1.5, 0.22);
const oBarGeo = new THREE.BoxGeometry(LANE_W, 0.18, 0.3);
const oSignGeo = new THREE.BoxGeometry(LANE_W * 0.7, 0.5, 0.1);

const obsPool = [];
for (let i = 0; i < 12; i++) {
  const g = new THREE.Group();
  const hurdle = new THREE.Group();
  const hBase = new THREE.Mesh(hGeoA, M.hurdle); hBase.position.y = 0.4; hurdle.add(hBase);
  const hRed = new THREE.Mesh(new THREE.BoxGeometry(LANE_W * 0.4, 0.55, 0.3), M.hurdleRed); hRed.position.set(0, 0.4, 0); hurdle.add(hRed);
  const overhead = new THREE.Group();
  for (const sx of [-LANE_W / 2, LANE_W / 2]) { const p = new THREE.Mesh(oPostGeo, M.post); p.position.set(sx, 0.75, 0); overhead.add(p); }
  const bar = new THREE.Mesh(oBarGeo, M.bar); bar.position.y = 1.35; overhead.add(bar);
  const sign = new THREE.Mesh(oSignGeo, M.sign); sign.position.set(0, 1.7, 0); overhead.add(sign);
  g.add(hurdle, overhead);
  g.visible = false; scene.add(g);
  obsPool.push({ active: false, lane: 1, z: 0, type: 'hurdle', group: g, hurdle, overhead });
}
function spawnObs(lane, z, type) {
  const o = obsPool.find(x => !x.active); if (!o) return;
  o.active = true; o.lane = lane; o.z = z; o.type = type;
  o.hurdle.visible = (type === 'hurdle'); o.overhead.visible = (type === 'overhead');
  o.group.position.set(LANE_X[lane], 0, z); o.group.visible = true;
}
function clearObs() { for (const o of obsPool) { o.active = false; o.group.visible = false; } }
function scrollObs(dt, sp) {
  for (const o of obsPool) if (o.active) {
    o.z += sp * dt; o.group.position.z = o.z;
    if (o.z > KILL_Z) { o.active = false; o.group.visible = false; }
  }
}

// =========================================================================
// PLAYER CHARACTER
// =========================================================================
const CHARACTERS = [
  { name: 'JETT',  shirt: 0xf4f1e8, jeans: 0x3f6fd0, cap: 0xd92b2b, brim: 0x242424, skin: 0xe8b98a, shoe: 0x242424, hair: 0x5a3a22, board: 0xd92b2b, trim: 0xffc42e },
  { name: 'SKY',   shirt: 0x38b6c4, jeans: 0x2c3550, cap: 0xffb020, brim: 0x242424, skin: 0xc98e5f, shoe: 0xf4f1e8, hair: 0x14161c, board: 0x38b6c4, trim: 0xf4f1e8 },
  { name: 'ROCK',  shirt: 0x9b5cd6, jeans: 0x44405c, cap: 0x5be58f, brim: 0x242424, skin: 0x8a5a34, shoe: 0x5a3a22, hair: 0x14161c, board: 0x9b5cd6, trim: 0x5be58f },
  { name: 'SUNNY', shirt: 0xf28fb6, jeans: 0x8f7a4f, cap: 0xffd83a, brim: 0x242424, skin: 0xf0c9a0, shoe: 0x8f4f6a, hair: 0x8f4f6a, board: 0xf28fb6, trim: 0x5be58f },
];
const MAT_ROUGH = { board: 0.45, trim: 0.5, jeans: 0.7, shirt: 0.7, cap: 0.6, brim: 0.6, skin: 0.7, shoe: 0.6, hair: 0.8 };
let charIndex = parseInt(localStorage.getItem('sr_char') || '0', 10);
if (!(charIndex >= 0 && charIndex < CHARACTERS.length)) charIndex = 0;

function makeCharacter(pal) {
  const group = new THREE.Group();
  const mat = {};
  for (const key of Object.keys(MAT_ROUGH)) mat[key] = new THREE.MeshStandardMaterial({ color: pal[key], roughness: MAT_ROUGH[key] });
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 1.55), mat.trim); trim.position.y = 0.12; trim.visible = false; group.add(trim);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 1.5), mat.board); board.position.y = 0.22; board.visible = false; group.add(board);

  const legGeo = new THREE.BoxGeometry(0.18, 0.5, 0.2); legGeo.translate(0, -0.25, 0);
  const leftLeg = new THREE.Mesh(legGeo, mat.jeans); leftLeg.position.set(-0.14, 0.74, 0.05);
  const rightLeg = new THREE.Mesh(legGeo, mat.jeans); rightLeg.position.set(0.14, 0.74, 0.05);
  const shoeGeo = new THREE.BoxGeometry(0.2, 0.14, 0.36);
  const ls = new THREE.Mesh(shoeGeo, mat.shoe); ls.position.set(0, -0.46, 0.06); leftLeg.add(ls);
  const rs = new THREE.Mesh(shoeGeo, mat.shoe); rs.position.set(0, -0.46, 0.06); rightLeg.add(rs);
  group.add(leftLeg, rightLeg);

  // upper body (tumbles on roll)
  const upper = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.62, 0.34), mat.shirt); torso.position.y = 1.15; upper.add(torso);
  const armGeo = new THREE.BoxGeometry(0.14, 0.45, 0.14); armGeo.translate(0, -0.225, 0);
  const leftArm = new THREE.Mesh(armGeo, mat.shirt); leftArm.position.set(-0.4, 1.4, 0);
  const rightArm = new THREE.Mesh(armGeo, mat.shirt); rightArm.position.set(0.4, 1.4, 0);
  upper.add(leftArm, rightArm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), mat.skin); head.position.y = 1.58; upper.add(head);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.3), mat.hair); hair.position.set(0, 1.5, -0.07); upper.add(hair);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.4), mat.cap); cap.position.set(0, 1.78, 0.02); upper.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.32), mat.brim); brim.position.set(0, 1.73, 0.32); upper.add(brim);
  group.add(upper);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 18), M.blob); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; group.add(shadow);

  return { group, upper, leftLeg, rightLeg, leftArm, rightArm, shadow, board, trim, mats: mat, bob: 0 };
}
const P = makeCharacter(CHARACTERS[charIndex]);
scene.add(P.group);
P.group.position.set(0, 0, PLAYER_Z);

// =========================================================================
// POLICE + DOG — chase the player from behind the camera
// (he ran because he painted the train; if the cop touches a train's side
//  he comes back, pushed to the rear of the train)
// =========================================================================
function makePolice() {
  const g = new THREE.Group();
  const c = { shirt: 0x2f4c9e, pants: 0x222a44, cap: 0x1a2547, badge: 0xffd83a, skin: 0xd9a877, shoe: 0x14171f, baton: 0xf4f1e8 };
  const mat = {};
  for (const k of Object.keys(c)) mat[k] = new THREE.MeshStandardMaterial({ color: c[k], roughness: 0.7 });
  const legGeo = new THREE.BoxGeometry(0.18, 0.5, 0.2); legGeo.translate(0, -0.25, 0);
  const ll = new THREE.Mesh(legGeo, mat.pants); ll.position.set(-0.14, 0.74, 0.05);
  const rl = new THREE.Mesh(legGeo, mat.pants); rl.position.set(0.14, 0.74, 0.05);
  const shoeGeo = new THREE.BoxGeometry(0.2, 0.14, 0.36);
  const lsh = new THREE.Mesh(shoeGeo, mat.shoe); lsh.position.set(0, -0.46, 0.06); ll.add(lsh);
  const rsh = new THREE.Mesh(shoeGeo, mat.shoe); rsh.position.set(0, -0.46, 0.06); rl.add(rsh);
  g.add(ll, rl);
  const upper = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.62, 0.34), mat.shirt); torso.position.y = 1.15; upper.add(torso);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.1, 0.36), mat.shoe); belt.position.y = 0.92; upper.add(belt);
  const armGeo = new THREE.BoxGeometry(0.14, 0.45, 0.14); armGeo.translate(0, -0.225, 0);
  const la = new THREE.Mesh(armGeo, mat.shirt); la.position.set(-0.4, 1.4, 0);
  const ra = new THREE.Mesh(armGeo, mat.shirt); ra.position.set(0.4, 1.4, 0);
  const baton = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), mat.baton); baton.position.set(0, -0.5, 0.03); ra.add(baton);
  upper.add(la, ra);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), mat.skin); head.position.y = 1.58; upper.add(head);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.42), mat.cap); cap.position.set(0, 1.82, 0.02); upper.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.34), mat.shoe); brim.position.set(0, 1.74, 0.34); upper.add(brim);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.03), mat.badge); badge.position.set(0, 1.84, 0.24); upper.add(badge);
  g.add(upper);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 18), M.blob); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; g.add(shadow);
  g.rotation.y = Math.PI; // back to the camera, running the same way as the player
  scene.add(g);
  return { group: g, upper, ll, rl, la, ra, shadow };
}

function makeDog() {
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: 0xc98544, roughness: 0.75 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.5), coat); body.position.y = 0.36; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), coat); head.position.set(0, 0.5, 0.32); g.add(head);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.12), dark); snout.position.set(0, 0.44, 0.46); g.add(snout);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.04), dark); nose.position.set(0, 0.46, 0.53); g.add(nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.1), dark);
    ear.position.set(s * 0.08, 0.64, 0.28); g.add(ear);
  }
  const legGeo = new THREE.BoxGeometry(0.07, 0.3, 0.07); legGeo.translate(0, -0.15, 0);
  const legs = [];
  for (const [lx, lz] of [[-0.11, 0.18], [0.11, 0.18], [-0.11, -0.18], [0.11, -0.18]]) {
    const leg = new THREE.Mesh(legGeo, dark); leg.position.set(lx, 0.3, lz); g.add(leg); legs.push(leg);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), dark);
  tail.position.set(0, 0.44, -0.28); tail.rotation.x = 0.6; g.add(tail);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), M.blob); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; g.add(shadow);
  g.rotation.y = Math.PI;
  scene.add(g);
  return { group: g, legs, tail };
}
const COP = makePolice();
const DOG = makeDog();
const COP_FOLLOW_Z = 5.0; // just behind the player's back (player z=4, camera z=11) — packed in like the reference, small gap so he reads as behind not on top

let copX = 0, copZ = COP_FOLLOW_Z;
let copLag = 0; // how far the cop falls behind as player speeds up
let copRunPhase = 0; // speed-synced run phase so legs match world scroll rate

function updateChase(dt) {
  if (state === 'playing') {
    // cop runs at base speed, so as player accelerates, cop falls behind and disappears behind the camera (z > 11)
    copLag += (speed - BASE_SPEED) * 0.32 * dt;
    copZ = COP_FOLLOW_Z + copLag;
  } else if (state === 'crashing') {
    // if player crashes, cop rushes in from behind to catch the player
    copLag += (0 - copLag) * Math.min(1, dt * 10);
    copZ = Math.min(copZ, PLAYER_Z + 0.8 + copLag);
  }

  // cop is behind camera (camera is at z=11)
  const isBehindCam = copZ > 12.5;
  const visible = (state === 'start' || state === 'playing' || state === 'crashing') && !isBehindCam;
  COP.group.visible = visible; DOG.group.visible = visible;
  if (!visible) return;

  copX += (laneX - copX) * Math.min(1, dt * 6);

  const sp = state === 'start' ? 10 : BASE_SPEED;
  copRunPhase += sp * dt * 2.2;
  const swing = Math.sin(copRunPhase);

  const dogX = copX + 0.9;
  const dz = copZ - 0.7;
  COP.group.position.set(copX, Math.abs(swing) * 0.05, copZ);
  COP.ll.rotation.x = swing * 0.6; COP.rl.rotation.x = -swing * 0.6;
  COP.la.rotation.x = -swing * 0.55; COP.ra.rotation.x = swing * 0.55;
  COP.upper.rotation.x = 0.15;
  COP.group.rotation.x = 0;

  const dsw = Math.sin(copRunPhase * 1.2 + 0.5);
  DOG.group.position.set(dogX, Math.abs(dsw) * 0.07, dz);
  DOG.legs[0].rotation.x = dsw * 0.7; DOG.legs[3].rotation.x = dsw * 0.7;
  DOG.legs[1].rotation.x = -dsw * 0.7; DOG.legs[2].rotation.x = -dsw * 0.7;
  DOG.tail.rotation.x = 0.6 + Math.sin(copRunPhase * 1.5) * 0.3;
}

function animateCharacter(runT, crouching, airborne, bank, crashSpin) {
  const swing = Math.sin(runT * 10);
  P.leftLeg.rotation.x = swing * 0.55; P.rightLeg.rotation.x = -swing * 0.55;
  P.leftArm.rotation.x = -swing * 0.5; P.rightArm.rotation.x = swing * 0.5;
  P.upper.rotation.x = crouching ? 0.85 : 0;
  P.upper.position.y = crouching ? -0.45 : 0;
  P.group.rotation.z = bank;
  P.group.rotation.x = airborne ? -0.18 : 0;
  if (crashSpin != null) P.group.rotation.x = crashSpin;
  const bob = crouching ? 0 : Math.abs(Math.sin(runT * 10)) * 0.06;
  P.shadow.scale.setScalar(crouching ? 1.3 : 1);
  P.group.position.y += 0; // y set externally
  P.bob = bob;
}

// =========================================================================
// STATE
// =========================================================================
let state = 'start'; // start | playing | crashing | paused | over
let targetLane = 1, laneX = 0, playerY = 0, vy = 0, rollTimer = 0;
let speed = BASE_SPEED, distance = 0, scoreFloat = 0, coinsCollected = 0, multiplier = 1, runTime = 0;
let skateHits = 0;
let spawnAccum = 0, nextGap = 55, crashTimer = 0, boardSpawned = 0, patternCount = 0;
let best = parseInt(localStorage.getItem('sr_best') || '0', 10) || 0;
let bannerComplete = false;

const MISSIONS = [1000, 3000, 6000, 12000, 25000, 50000];
let missionIndex = 0;

function resetRun() {
  targetLane = 1; laneX = LANE_X[1]; playerY = 0; vy = 0; rollTimer = 0;
  speed = BASE_SPEED; distance = 0; scoreFloat = 0; coinsCollected = 0; multiplier = 1; runTime = 0;
  skateHits = 0; boardSpawned = 0; patternCount = 0;
  spawnAccum = 0; nextGap = 55; crashTimer = 0; bannerComplete = false; missionIndex = 0;
  clearTrains(); clearObs(); clearCoins(); clearBoards(); clearExplosions();
  P.group.position.set(0, 0, PLAYER_Z); P.group.rotation.set(0, 0, 0);
  copX = 0; copLag = 0; copZ = COP_FOLLOW_Z;
  // Restore saved board state from previous run
  if (localStorage.getItem('sr_board') === '1') setBoard(true);
  updateHUD();
}

// ---------- spawning ----------
const randInt = n => Math.floor(Math.random() * n);
function shuffle(a) { const c = a.slice(); for (let i = c.length - 1; i > 0; i--) { const j = randInt(i + 1); [c[i], c[j]] = [c[j], c[i]]; } return c; }
function spawnPattern() {
  const z = SPAWN_Z;
  const blocked = Math.random() < 0.5 ? 1 : 2;
  const blk = shuffle([0, 1, 2]).slice(0, blocked);
  const free = [0, 1, 2].filter(l => !blk.includes(l));
  const trainInfo = [];
  for (const l of blk) {
    const t = Math.random();
    if (t < 0.45) {
      const len = 6 + Math.random() * 8;
      spawnTrain(l, z, len);
      trainInfo.push({ lane: l, len });
    }
    else if (t < 0.72) spawnObs(l, z, 'hurdle');
    else spawnObs(l, z, 'overhead');
  }
  const cl = free[randInt(free.length)];
  spawnCoinLine(cl, z, 6);
  if (free.length > 1 && Math.random() < 0.4) {
    const c2 = free.find(l => l !== cl);
    spawnCoinLine(c2, z - 5, 5);
  }
  // Board spawns in a train's lane, 4 units behind the train's back edge.
  // Player grabs the board, then the train (same lane) reaches them — hit.
  patternCount++;
  if (boardSpawned < BOARD_PICKUP_MAX && patternCount % 6 === 0 && trainInfo.length) {
    boardSpawned++;
    const ti = trainInfo[randInt(trainInfo.length)];
    spawnBoardPickup(ti.lane, z + ti.len + 4);
  }
}

// ---------- collision ----------
let invulnTimer = 0;
function collide() {
  if (invulnTimer > 0) return;
  const inLane = l => Math.abs(laneX - LANE_X[l]) < 1.05;
  const crouch = rollTimer > 0;
  const feet = playerY;
  for (const t of trainPool) if (t.active && inLane(t.lane) && t.z < PLAYER_Z + 0.5 && t.z + t.len > PLAYER_Z - 0.5) {
    if (boardOn) {
      t.active = false; t.group.visible = false; // board crumples the train out of the way
      boardExplodes();
      return;
    }
    return crash();
  }
  for (const o of obsPool) if (o.active && inLane(o.lane) && o.z < PLAYER_Z + 0.55 && o.z + 0.6 > PLAYER_Z - 0.55) {
    if (o.type === 'hurdle' && feet < 0.75) return crash();
    if (o.type === 'overhead' && !(crouch && feet < 0.35)) return crash();
  }
}
// hitting a train while on the skateboard: the board explodes and grants an extra life
function boardExplodes() {
  boom(P.group.position.x, 1, PLAYER_Z, 1.4);
  triggerShake(0.4, 0.45);
  setBoard(false);
  invulnTimer = 1.5;
  scoreFloat += 100 * multiplier;
  skateHits++;
  flashBanner('SKATEBOARD EXPLODED', 'BOARD DESTROYED');
  updateHUD();
}
function crash() {
  if (state !== 'playing') return;
  state = 'crashing'; crashTimer = 0.55;
}

// ---------- SUPABASE ----------
const SUPABASE_URL = 'https://zmmxsbtictwpmktaqbqj.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptbXhzYnRpY3R3cG1rdGFxYnFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNjAwMzEsImV4cCI6MjExMjgzNjAzMX0.L9mB2CHzBrjNjkvVQ_NuhFqxPrJRYetmuIVC9SRNWP4';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
const el = {};
['pauseBtn','mult','score','coins','best','lives','banner','bannerText','bannerSub','bannerBarFill','startOverlay','overOverlay','pauseOverlay','finalScore','finalCoins','finalBest','finalHits','startBtn','restartBtn','homeBtn','pauseHomeBtn','resumeBtn','boardRow','boardStatus','loginOverlay','username','password','loginBtn','logoutBtn','top-left','top-right'].forEach(id => el[id] = document.getElementById(id));

let bannerFlash = 0;
function flashBanner(title, sub) {
  el.bannerText.textContent = title;
  el.bannerSub.textContent = sub;
  el.bannerBarFill.style.width = '100%';
  el.banner.classList.add('done'); el.banner.classList.remove('hidden');
  bannerFlash = 1.4;
}
// while a flash is up, updateHUD should not overwrite the banner with mission text

function pad(n) { return String(Math.max(0, Math.floor(n))).padStart(5, '0'); }
function updateHUD() {
  el.mult.textContent = '×' + multiplier;
  el.score.textContent = pad(scoreFloat);
  el.coins.textContent = String(coinsCollected);
  el.best.textContent = 'BEST ' + best;
  el.lives.textContent = String(skateHits);
  el.lives.classList.toggle('has', skateHits > 0);
  // UPDATE BOARD HUD STATUS
  el.boardRow.classList.toggle('active', boardOn);
  el.boardStatus.textContent = boardOn ? 'ON' : 'OFF';
  // DEBUG
  el.lives.title = 'boardOn:' + boardOn + ' skateHits:' + skateHits + ' boardSpawned:' + boardSpawned + ' activeBoards:' + boardPickups.filter(p=>p.active).length;
  if (bannerFlash > 0) return;
  if (missionIndex < MISSIONS.length && (state === 'playing' || state === 'crashing' || state === 'paused')) {
    const target = MISSIONS[missionIndex];
    el.banner.classList.remove('hidden');
    if (!bannerComplete) {
      el.banner.classList.remove('done');
      el.bannerText.textContent = 'SCORE ' + target + ' POINTS IN ONE RUN';
      el.bannerSub.textContent = 'MISSION ACTIVE';
      el.bannerBarFill.style.width = clamp(scoreFloat / target, 0, 1) * 100 + '%';
    }
  }
}
function onCoinCollected() {
  coinsCollected++;
  multiplier = Math.min(5, 1 + Math.floor(coinsCollected / 10));
  scoreFloat += 30 * multiplier;
  if (!bannerComplete && missionIndex < MISSIONS.length && scoreFloat >= MISSIONS[missionIndex]) {
    bannerComplete = true;
    el.banner.classList.add('done');
    el.bannerSub.textContent = '✔ MISSION COMPLETE';
    el.bannerBarFill.style.width = '100%';
    setTimeout(() => { bannerComplete = false; missionIndex++; }, 1600);
  }
  updateHUD();
}

function showOver() {
  best = Math.max(best, Math.floor(scoreFloat));
  localStorage.setItem('sr_best', String(best));
  el.finalScore.textContent = pad(scoreFloat);
  el.finalCoins.textContent = String(coinsCollected);
  el.finalHits.textContent = String(skateHits);
  el.finalBest.textContent = String(best);
  el.overOverlay.classList.remove('hidden');
  el['top-left'].classList.add('hidden');
  el['top-right'].classList.add('hidden');
  state = 'over';
  submitScore(Math.floor(scoreFloat), coinsCollected, skateHits);
  if (!currentUser) loadLeaderboard();
}

// ---------- input ----------
function moveLeft() { if (state === 'playing' && targetLane > 0) targetLane--; }
function moveRight() { if (state === 'playing' && targetLane < 2) targetLane++; }
function jump() { if (state === 'playing' && playerY === 0) { vy = JUMP_V; rollTimer = 0; } }
function roll() { if (state === 'playing') { if (playerY > 0) vy = -22; rollTimer = 0.55; } }
function startGame() {
  if (state !== 'start' && state !== 'over') return;
  resetRun();
  el.startOverlay.classList.add('hidden');
  el.overOverlay.classList.add('hidden');
  el.pauseOverlay.classList.add('hidden');
  el.pauseBtn.innerHTML = '&#10074;&#10074;';
  el['top-left'].classList.remove('hidden');
  el['top-right'].classList.remove('hidden');
  el.banner.classList.remove('hidden');
  state = 'playing';
  updateHUD();
}
function goHome() {
  if (state !== 'over' && state !== 'paused') return;
  if (state === 'paused') resetRun();
  el.pauseOverlay.classList.add('hidden');
  el.overOverlay.classList.add('hidden');
  el.pauseBtn.innerHTML = '&#10074;&#10074;';
  el.banner.classList.add('hidden');
  el['top-left'].classList.add('hidden');
  el['top-right'].classList.add('hidden');
  el.startOverlay.classList.remove('hidden');
  state = 'start';
  loadLeaderboard();
}
el.pauseHomeBtn.addEventListener('click', goHome);
function togglePause() {
  if (state === 'playing') {
    state = 'paused'; el.pauseOverlay.classList.remove('hidden'); el.pauseBtn.innerHTML = '&#9654;';
  } else if (state === 'paused') {
    state = 'playing'; el.pauseOverlay.classList.add('hidden'); el.pauseBtn.innerHTML = '&#10074;&#10074;';
  }
}

// ---------- skateboard toggle (double-tap K) + collected boards ----------
let boardOn = false, lastKPress = 0, boardOnSaved = false;
function setBoard(on) {
  boardOn = on;
  P.board.visible = on;
  P.trim.visible = on;
  localStorage.setItem('sr_board', on ? '1' : '0');
}
// Load saved board state on new run
if (localStorage.getItem('sr_board') === '1') { boardOnSaved = true; setBoard(true); }
function onBoardCollected() {
  setBoard(true);
  scoreFloat += 50 * multiplier;
  updateHUD();
}

// On mobile the game only starts via the PLAY / PLAY AGAIN / HOME buttons.
const isMobile = matchMedia('(pointer:coarse)').matches || ('ontouchstart' in window);

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(k)) e.preventDefault();
  if (k === 'ArrowLeft' || k === 'a') moveLeft();
  else if (k === 'ArrowRight' || k === 'd') moveRight();
  else if (k === 'ArrowUp' || k === 'w' || k === ' ') {
    if (!isMobile && (state === 'start' || state === 'over')) startGame(); else jump();
  }
  else if (k === 'ArrowDown' || k === 's') roll();
  else if (k === 'p' || k === 'P') togglePause();
  else if (k === 'Enter' && !isMobile) startGame();
});

let touchStart = null;
window.addEventListener('touchstart', (e) => { touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }; }, { passive: true });
window.addEventListener('touchend', (e) => {
  if (!touchStart) return;
  const dx = e.changedTouches[0].clientX - touchStart.x, dy = e.changedTouches[0].clientY - touchStart.y;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  if (adx < 24 && ady < 24) {
    // Tapping never starts the game — start is button-only on every device.
    jump();
  }
  else if (adx > ady) { dx > 0 ? moveRight() : moveLeft(); }
  else { dy < 0 ? jump() : roll(); }
  touchStart = null;
}, { passive: true });

el.startBtn.addEventListener('click', startGame);
el.restartBtn.addEventListener('click', startGame);
el.homeBtn.addEventListener('click', goHome);
el.resumeBtn.addEventListener('click', togglePause);
el.pauseBtn.addEventListener('click', togglePause);

// ---------- login / register ----------
async function handleLogin() {
  const username = el.username.value.trim();
  const password = el.password.value;
  if (!username || !password) return alert('Enter username and password');

  try {
    // Check if user exists
    const { data: existing, error: errFetch } = await supabase.from('leaderboard')
      .select('username').eq('username', username).limit(1);

    if (errFetch) throw errFetch;

    if (existing && existing.length > 0) {
      // User exists: verify password
      const { data: user, error: errPwd } = await supabase.from('leaderboard')
        .select('password').eq('username', username).single();
      if (errPwd) throw errPwd;
      if (user.password !== password) return alert('Wrong password');
      currentUser = username;
      localStorage.setItem('sr_user', username);
    } else {
      // New user: insert (fall back to fewer columns if the migration hasn't run yet)
      const { error: errIns } = await supabase.from('leaderboard').insert(
        { username, password, score: 0, coins: 0, skatehits: 0, total_score: 0, total_coins: 0, total_hits: 0 });
      if (errIns) {
        const { error: errIns2 } = await supabase.from('leaderboard').insert(
          { username, password, score: 0, coins: 0, skatehits: 0 });
        if (errIns2) {
          const { error: errIns3 } = await supabase.from('leaderboard').insert({ username, password, score: 0 });
          if (errIns3) throw errIns3;
        }
      }
      currentUser = username;
      localStorage.setItem('sr_user', username);
    }
    showStartScreen();
  } catch (e) {
    alert('Login failed: ' + e.message);
  }
}

function showStartScreen() {
  el.loginOverlay.classList.add('hidden');
  el.startOverlay.classList.remove('hidden');
  loadLeaderboard();
}

function logout() {
  currentUser = null;
  localStorage.removeItem('sr_user');
  el.username.value = '';
  el.password.value = '';
  el.startOverlay.classList.add('hidden');
  el.loginOverlay.classList.remove('hidden');
}

el.loginBtn.addEventListener('click', handleLogin);
el.logoutBtn.addEventListener('click', logout);

// Auto-login if already logged in
if (localStorage.getItem('sr_user')) {
  currentUser = localStorage.getItem('sr_user');
  showStartScreen();
}

// ---------- leaderboard (Top 5) ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

function renderLeaderboard(id, data) {
  if (!data || data.length === 0) return;
  const lbEl = document.getElementById(id);
  if (!lbEl) return;

  const hasStats = 'coins' in data[0];
  const hasTotals = 'total_score' in data[0];
  const gridCls = hasTotals ? 'lbFull ' : (hasStats ? 'lbStats ' : 'lbPlain ');

  // Composite ranking: more score, then more coins, then fewer skate hits.
  const ranked = [...data].sort((a, b) =>
    (b.score || 0) - (a.score || 0) ||
    (b.coins || 0) - (a.coins || 0) ||
    (a.skatehits | 0) - (b.skatehits | 0));
  const top5 = ranked.slice(0, 5);

  const head = '<div class="lbRow lbHead ' + gridCls + '">' +
    '<span>#</span><span class="lbName">PLAYER</span><span>SCORE</span>' +
    (hasStats ? '<span>COINS</span><span>HITS</span>' : '') +
    (hasTotals ? '<span title="Total score">T.SCORE</span><span title="Total coins">T.COINS</span><span title="Total skate hits">T.HITS</span>' : '') +
    '</div>';
  const row = (r, i, isMe, extraStyle, showRank = true) => {
    const numColor = i < 3 ? ['#ffd83a','#d7dde8','#d88a5a'][i] : '#cfd8ff';
    return '<div class="lbRow ' + gridCls + '" style="' + (extraStyle || '') + '">' +
      '<span style="color:' + numColor + ';text-align:right">' + (showRank ? i + 1 : '') + '</span>' +
      '<span class="lbName">' + esc(r.username) + (isMe ? ' <span style="color:#ffd83a">(you)</span>' : '') + '</span>' +
      '<span>' + (r.score | 0) + '</span>' +
      (hasStats ? '<span>' + (r.coins | 0) + '</span><span>' + (r.skatehits | 0) + '</span>' : '') +
      (hasTotals ? '<span style="color:#8fd0ff">' + (r.total_score | 0) + '</span>' +
                   '<span style="color:#8fd0ff">' + (r.total_coins | 0) + '</span>' +
                   '<span style="color:#8fd0ff">' + (r.total_hits | 0) + '</span>' : '') +
    '</div>';
  };
  let html = '<p class="charTitle">TOP 5</p>' + head +
    top5.map((r, i) => row(r, i, currentUser && r.username === currentUser,
      (currentUser && r.username === currentUser) ? 'background:rgba(255,216,58,.12);border-radius:6px' : '')).join('');

  // Surface the current user if they missed the top 5, with their overall rank
  if (currentUser && !top5.some(r => r.username === currentUser)) {
    const idx = ranked.findIndex(r => r.username === currentUser);
    if (idx >= 0) html += row(ranked[idx], idx, true, 'opacity:.7');
  }
  lbEl.innerHTML = html;
}

async function loadLeaderboard() {
  try {
    // Stepwise column fallback so the table always renders:
    // full (per-run + totals) -> stats only -> score only.
    let data = null, err;
    for (const cols of [
      'username, score, coins, skatehits, total_score, total_coins, total_hits',
      'username, score, coins, skatehits',
      'username, score'
    ]) {
      ({ data, error: err } = await supabase.from('leaderboard').select(cols));
      if (!err) break;
      data = null;
    }
    if (err) { console.warn('Leaderboard load failed', err.message); return; }
    renderLeaderboard('leaderboard', data);
    renderLeaderboard('overBoard', data);
  } catch(e) { console.warn('Leaderboard load failed', e); }
}

async function submitScore(score, coins, hits) {
  if (!currentUser) return;
  try {
    let me, hasStats = true, hasTotals = true;
    {
      const r = await supabase.from('leaderboard')
        .select('score, coins, skatehits, total_score, total_coins, total_hits')
        .eq('username', currentUser).limit(1);
      if (!r.error) { me = r.data; }
      else {
        // Column fallback: try stats only, then score only.
        const r2 = await supabase.from('leaderboard')
          .select('score, coins, skatehits').eq('username', currentUser).limit(1);
        if (!r2.error) {
          hasTotals = false; me = r2.data;
        } else {
          hasStats = false; hasTotals = false;
          const fb = await supabase.from('leaderboard')
            .select('score').eq('username', currentUser).limit(1);
          if (fb.error) throw fb.error;
          me = fb.data;
        }
      }
    }

    if (me && me.length > 0) {
      // Per-run columns keep the best of each stat so a better run is never lost.
      const patch = { score: Math.max(me[0].score || 0, score | 0) };
      if (hasStats) {
        patch.coins = Math.max(me[0].coins || 0, coins | 0);
        patch.skatehits = Math.max(me[0].skatehits | 0, hits | 0); // best (highest) hits per run
      }
      if (hasTotals) {
        // Lifetime totals accumulate every run.
        patch.total_score = (me[0].total_score | 0) + (score | 0);
        patch.total_coins = (me[0].total_coins | 0) + (coins | 0);
        patch.total_hits  = (me[0].total_hits  | 0) + (hits | 0);
      }
      const { error } = await supabase.from('leaderboard').update(patch).eq('username', currentUser);
      if (error) throw error;
    } else {
      // Defensive: row missing (shouldn't happen for a logged-in user).
      const payload = { username: currentUser, score: score | 0 };
      if (hasStats) { payload.coins = coins | 0; payload.skatehits = hits | 0; }
      if (hasTotals) { payload.total_score = score | 0; payload.total_coins = coins | 0; payload.total_hits = hits | 0; }
      const { error } = await supabase.from('leaderboard').upsert(payload);
      if (error) throw error;
    }
    loadLeaderboard();
  } catch(e) { console.warn('Score submit failed', e.message || e); alert('Score save failed: ' + (e.message || e)); }
}

// ---------- character select ----------
function applyCharacter(i, save) {
  charIndex = i;
  const pal = CHARACTERS[i];
  for (const key of Object.keys(P.mats)) P.mats[key].color.setHex(pal[key]);
  document.querySelectorAll('.charCard').forEach(c => c.classList.toggle('selected', c.dataset.i === String(i)));
  if (save) localStorage.setItem('sr_char', String(i));
}
function buildCharPanel(container) {
  if (!container) return;
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  CHARACTERS.forEach((c, i) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'charCard' + (i === charIndex ? ' selected' : '');
    card.dataset.i = String(i);
    card.innerHTML =
      '<span class="ccface" style="background:linear-gradient(180deg,' + hex(c.cap) + ' 0 24%,' +
      hex(c.skin) + ' 24% 58%,' + hex(c.shirt) + ' 58% 100%)"></span>' +
      '<span class="ccname">' + c.name + '</span>';
    card.addEventListener('click', () => applyCharacter(i, true));
    container.appendChild(card);
  });
}
buildCharPanel(document.getElementById('charList'));
buildCharPanel(document.getElementById('charList2'));

// =========================================================================
// MAIN LOOP
// =========================================================================
let lastT = performance.now();
function effSpeed() {
  if (state === 'playing') return speed;
  if (state === 'start') return 10; // ambient run-in
  return 0;
}

function update(dt) {
  const sp = effSpeed();
  runTime += sp * dt / 12;
  scrollTies(dt, sp);
  scrollScenery(dt, sp);
  updateChase(dt);

  if (state === 'playing' || state === 'crashing') {
    if (state === 'playing') {
      speed = speed + SPEED_RAMP * dt;
      distance += sp * dt;
      scoreFloat += sp * dt * 1.5 * multiplier;
    }

    // lane easing
    const targetX = LANE_X[targetLane];
    laneX += (targetX - laneX) * Math.min(1, dt * 12);
    P.group.position.x = laneX;

    // vertical
    if (playerY > 0 || vy > 0) { playerY += vy * dt; vy += GRAVITY * dt; if (playerY <= 0) { playerY = 0; vy = 0; } }
    if (rollTimer > 0) rollTimer -= dt;
    if (invulnTimer > 0) invulnTimer -= dt;

    const crouch = rollTimer > 0;
    P.group.position.y = playerY + P.bob;
    const bank = clamp((targetX - laneX) * 0.4, -0.5, 0.5);
    animateCharacter(runTime, crouch, playerY > 0, bank, state === 'crashing' ? Math.min(1.2, (0.55 - crashTimer) * 3) : 0);

    if (state === 'playing') {
      // spawn
      spawnAccum += sp * dt;
      if (spawnAccum >= nextGap) { spawnPattern(); spawnAccum = 0; nextGap = 22 + Math.random() * 18; }

      scrollCoins(dt, sp, targetLane, onCoinCollected);
      scrollBoardPickups(dt, sp, targetLane, onBoardCollected);
      scrollTrains(dt, sp);
      scrollObs(dt, sp);
      scrollExplosions(dt);
      collide();
      if (bannerFlash > 0) { bannerFlash -= dt; if (bannerFlash <= 0) updateHUD(); }
      else updateHUD();
    }

    if (state === 'crashing') {
      crashTimer -= dt;
      if (crashTimer <= 0) showOver();
    }
  } else if (state === 'start') {
    laneX = 0; P.group.position.x = 0; P.group.position.y = 0;
    animateCharacter(runTime, false, false, 0, 0);
  } else if (state === 'over') {
    // frozen behind overlay
  }
}

function cameraFollow() {
  const cx = laneX * 0.4;
  camera.position.set(cx, 4.0 + (state === 'playing' ? P.bob : 0), 11);
  camera.lookAt(cx, 1.3, -2);
}

renderer.setAnimationLoop(() => {
  const now = performance.now();
  let dt = (now - lastT) / 1000; lastT = now;
  dt = Math.min(dt, 0.05);
  if (state !== 'paused') update(dt);
  cameraFollow();
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

updateHUD();
