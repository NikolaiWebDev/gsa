/* ============================================================
   TEARDOWN WEB — основной файл
   ============================================================ */

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const SKY = 0xcfe2ef;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 55, 140);

/* градиентное небо (купол) вместо плоского цвета фона */
const skyUniforms = {
  topColor: { value: new THREE.Color(0x5f9fd8) },
  bottomColor: { value: new THREE.Color(0xd9eaf6) },
  offset: { value: 14 },
  exponent: { value: 0.75 },
};
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(230, 24, 14),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: [
      'varying vec3 vWorldPosition;',
      'void main() {',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vWorldPosition = wp.xyz;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 topColor;',
      'uniform vec3 bottomColor;',
      'uniform float offset;',
      'uniform float exponent;',
      'varying vec3 vWorldPosition;',
      'void main() {',
      '  float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;',
      '  float t = pow(max(h, 0.0), exponent);',
      '  gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  })
);
skyDome.position.set(24, 8, 24);
skyDome.frustumCulled = false;
skyDome.renderOrder = -1;
scene.add(skyDome);

const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x5b4c3c, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3b3, 2.4);
sun.position.set(85, 95, 55);
sun.target.position.set(24, 0, 24);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -42;
sun.shadow.camera.right = 42;
sun.shadow.camera.top = 42;
sun.shadow.camera.bottom = -42;
sun.shadow.camera.near = 20;
sun.shadow.camera.far = 220;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.06;
scene.add(sun);
scene.add(sun.target);

const flashLight = new THREE.PointLight(0xffa050, 0, 30);
scene.add(flashLight);
// вспышка искр разбитой лампы (мерцает и быстро затухает)
const sparkLight = new THREE.PointLight(0x9fe0ff, 0, 15, 2);
scene.add(sparkLight);

const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 300);
camera.rotation.order = 'YXZ';
const vm = new Viewmodel(window.innerWidth / window.innerHeight);

/* --- текстуры и свечение --- */
const atlas = makeTextureAtlas();
const glowTexture = makeGlowTexture();
const glow = new GlowSystem(scene, glowTexture);

/* --- звёзды для ночи --- */
const starPos = [];
for (let i = 0; i < 420; i++) {
  const a = Math.random() * Math.PI * 2;
  const h = 0.15 + Math.random() * 0.85;
  const r = 150 * Math.sqrt(1 - h * h);
  starPos.push(Math.cos(a) * r, h * 150, Math.sin(a) * r);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
  color: 0xffffff, size: 0.7, transparent: true, opacity: 0.9,
  depthWrite: false, fog: false,
}));
stars.visible = false;
scene.add(stars);

/* облака: мягкие спрайты медленно дрейфуют над миром */
const clouds = [];
{
  const cloudTex = makeCloudTexture();
  for (let i = 0; i < 14; i++) {
    const dayOpacity = 0.16 + Math.random() * 0.16;
    const m = new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, opacity: dayOpacity, depthWrite: false, fog: false,
    });
    const s = new THREE.Sprite(m);
    s.scale.set(28 + Math.random() * 34, 10 + Math.random() * 10, 1);
    s.position.set(Math.random() * 130 - 40, 56 + Math.random() * 26, Math.random() * 130 - 40);
    s.userData.dayOpacity = dayOpacity;
    scene.add(s);
    clouds.push(s);
  }
}

/* --- мир --- */
let world = new VoxelWorld(48, 26, 48);
world.generate();
let view = new ChunkedWorldView(scene, world, atlas);
glow.rebuild(world);

const player = new FirstPersonController(camera, world, new THREE.Vector3(26, 6.1, 42));
player.yaw = 0.9;

const WORLDS = [
  {
    name: 'Стройка',
    desc: 'Ангары, жилой дом, башня, контейнеры и бочки',
    color: '#ff7a4d',
    pos: new THREE.Vector3(26, 6.1, 42),
    yaw: 0.9,
  },
  {
    name: 'Средневековый замок',
    desc: 'Замок и башни, деревня, мельница — постройки рушатся под физикой',
    color: '#c9a86a',
    pos: new THREE.Vector3(24, 6.1, 42),
    yaw: 0,
  },
];
let worldIndex = 0;

const debris = new DebrisSystem(scene, 1800);
// Тени от обломков выключены: 1800 инстансов в shadow-пасс — дорого, а визуально
// почти незаметно. Тени зданий даёт солнце по чанкам мира.
const particles = new ParticleSystem(scene, 1200);
const arcs = new ElectricArcs(scene, 6);
const sound = new SoundFX();

/* --- состояние --- */
const state = {
  tool: 0,
  bombsLeft: 15,
  bombsReserve: Infinity, // запас бесконечный: перезарядка не имеет лимита
  bombs: [],
  rocketsLeft: 10,
  rocketsReserve: Infinity,
  rockets: [],
  pending: [],
  pendingHits: [],    // отложенные удары кувалды (блок ломается в момент контакта)
  pendingSparks: [],  // вторичные искры разбитой лампы
  // Физика обрушений — ТОЛЬКО мир 2 (Средневековье), в остальных мирах не работает
  physicsSeeds: new Set(), // клетки, рядом с которыми могли потерять опору постройки
  fallingBodies: [],       // оторвавшиеся части построек, падающие как единое тело
  physicsTimer: 0,
  cooldown: 0,
  reloadTime: 0,
  running: false,
  paused: true,
  menuOpen: false,
  night: false,
  msgTimer: 0,
  fpsTime: 0,
  fpsFrames: 0,
};

const TOOLS = [
  { name: 'Кувалда', icon: '🔨', cd: 0.34 },
  { name: 'Бомба', icon: '💣', cd: 0.3 },
  { name: 'Плазморез', icon: '🔫', cd: 0.11 },
  { name: 'Ракетница', icon: '🚀', cd: 0.9 },
];

/* --- UI --- */
const el = {
  hud: document.getElementById('hud'),
  start: document.getElementById('start'),
  pause: document.getElementById('pause'),
  worldMenu: document.getElementById('worldMenu'),
  worldList: document.getElementById('worldList'),
  tool: document.getElementById('tool'),
  bombs: document.getElementById('bombs'),
  rockets: document.getElementById('rockets'),
  fly: document.getElementById('fly'),
  night: document.getElementById('night'),
  world: document.getElementById('world'),
  destroyed: document.getElementById('destroyed'),
  percent: document.getElementById('percent'),
  msg: document.getElementById('msg'),
  fps: document.getElementById('fps'),
  bar: document.getElementById('bar'),
};

function message(text) {
  el.msg.textContent = text;
  el.msg.classList.add('show');
  state.msgTimer = 2.2;
}

function setTool(i) {
  state.tool = i;
  vm.setTool(i);
  updateHUD();
  refreshToolSlots();
}

const _hudCache = new Map();
function _hudText(node, key, val) {
  if (_hudCache.get(key) !== val) { _hudCache.set(key, val); node.textContent = val; }
}
function updateHUD() {
  const t = TOOLS[state.tool];
  const toolHtml = `${t.icon} <b>${t.name}</b>`;
  if (_hudCache.get('tool') !== toolHtml) { _hudCache.set('tool', toolHtml); el.tool.innerHTML = toolHtml; }
  _hudText(el.bombs, 'bombs', `${state.bombsLeft} / ${state.bombsReserve === Infinity ? '∞' : state.bombsReserve}`);
  _hudText(el.rockets, 'rockets', `${state.rocketsLeft} / ${state.rocketsReserve === Infinity ? '∞' : state.rocketsReserve}`);
  _hudText(el.world, 'world', WORLDS[worldIndex].name);
  const flyDisp = player.fly ? 'inline-block' : 'none';
  if (el.fly.style.display !== flyDisp) el.fly.style.display = flyDisp;
  const boosting = !!(player.fly && (player.keys['ShiftLeft'] || player.keys['ShiftRight'] || player.touchBoost));
  _hudText(el.fly, 'fly', boosting ? '✈ ПОЛЁТ · УСКОРЕНИЕ' : '✈ ПОЛЁТ');
  if (_hudCache.get('boost') !== boosting) { _hudCache.set('boost', boosting); el.fly.classList.toggle('boost', boosting); }
  _hudText(el.destroyed, 'destroyed', world.destroyed.toLocaleString('ru-RU'));
  const p = world.initialSolid ? (world.destroyed / world.initialSolid) * 100 : 0;
  _hudText(el.percent, 'percent', p.toFixed(1) + '%');
  const barW = Math.min(100, p) + '%';
  if (_hudCache.get('bar') !== barW) { _hudCache.set('bar', barW); el.bar.style.width = barW; }
  // классы для сенсорного UI: кнопка «вниз» в полёте, подсветка кнопки бомб
  document.body.classList.toggle('flying', player.fly);
  document.body.classList.toggle('has-bombs', state.bombs.length > 0);
}

function applyTimeOfDay() {
  const n = state.night;
  scene.background.setHex(n ? 0x0d1b2e : 0xcfe2ef);
  scene.fog.color.setHex(n ? 0x0d1b2e : 0xcfe2ef);
  scene.fog.near = n ? 35 : 55;
  scene.fog.far = n ? 115 : 140;
  skyUniforms.topColor.value.setHex(n ? 0x030816 : 0x5f9fd8);
  skyUniforms.bottomColor.value.setHex(n ? 0x0d1b2e : 0xd9eaf6);
  renderer.toneMappingExposure = n ? 1.0 : 1.12;
  hemi.intensity = n ? 0.32 : 0.85;
  hemi.color.setHex(n ? 0x5878b8 : 0xcfe2ff);
  hemi.groundColor.setHex(n ? 0x0e1220 : 0x5b4c3c);
  sun.intensity = n ? 0.4 : 2.4;
  sun.color.setHex(n ? 0x9fb6ff : 0xffe3b3);
  stars.visible = n;
  for (const c of clouds) c.material.opacity = c.userData.dayOpacity * (n ? 0.22 : 1);
  glow.setNight(n);
  el.night.style.display = n ? 'inline-block' : 'none';
  const dnBtn = document.getElementById('tDayNight');
  if (dnBtn) dnBtn.classList.toggle('night-on', n); // одна кнопка, иконка не меняется — ночь видна по подсветке
}

/* --- адаптивное качество: при просадках FPS ступени понижаются сами ---
   Уровень только понижается в течение сессии (без колебаний вверх-вниз).
   Порог — средний FPS за окно 1.6 c ниже 52; первые 3 с — прогрев шейдеров. */
const QUALITY = [
  { pr: Math.min(window.devicePixelRatio || 1, 1.5), shadow: 2048, cast: true, sky: true, clouds: true, sprites: 180, lights: 10, chunkMs: 8 },
  { pr: Math.min(window.devicePixelRatio || 1, 1.25), shadow: 1024, cast: true, sky: true, clouds: true, sprites: 130, lights: 8, chunkMs: 6 },
  { pr: 1.0, shadow: 0, cast: false, sky: true, clouds: false, sprites: 90, lights: 6, chunkMs: 4 },
  { pr: 0.85, shadow: 0, cast: false, sky: false, clouds: false, sprites: 56, lights: 4, chunkMs: 3 },
];
let qLevel = 0;
let chunkBudgetMs = QUALITY[0].chunkMs;
let perfFrames = 0, perfTime = 0, perfTotal = 0, lastQChangeAt = -10;

function applyQuality(level, announce) {
  qLevel = level;
  const q = QUALITY[level];
  renderer.setPixelRatio(q.pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (q.cast && q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  sun.castShadow = q.cast;
  skyDome.visible = q.sky;
  for (const c of clouds) c.visible = q.clouds;
  glow.maxSprites = q.sprites;
  glow.setMaxLights(q.lights);
  glow.dirty = true;
  chunkBudgetMs = q.chunkMs;
  if (announce) message(`⚙ Оптимизация графики включена (уровень ${level}) — должно быть без лагов`);
}

/* --- трассировка луча по кубам (DDA) --- */
function raycastVoxel(origin, dir, maxDist) {
  let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
  const sx = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
  const sy = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
  const sz = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;
  const dx = sx ? Math.abs(1 / dir.x) : Infinity;
  const dy = sy ? Math.abs(1 / dir.y) : Infinity;
  const dz = sz ? Math.abs(1 / dir.z) : Infinity;
  let tx = sx > 0 ? (x + 1 - origin.x) * dx : (sx < 0 ? (origin.x - x) * dx : Infinity);
  let ty = sy > 0 ? (y + 1 - origin.y) * dy : (sy < 0 ? (origin.y - y) * dy : Infinity);
  let tz = sz > 0 ? (z + 1 - origin.z) * dz : (sz < 0 ? (origin.z - z) * dz : Infinity);
  let nx = 0, ny = 0, nz = 0, t = 0;

  for (let step = 0; step < 200 && t <= maxDist; step++) {
    if (world.inBounds(x, y, z) && world.isSolid(x, y, z)) {
      return { x, y, z, nx, ny, nz, dist: t };
    }
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += dx; nx = -sx; ny = 0; nz = 0; }
    else if (ty < tz) { y += sy; t = ty; ty += dy; nx = 0; ny = -sy; nz = 0; }
    else { z += sz; t = tz; tz += dz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}

/* --- разрушение --- */
function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((mm) => mm.dispose());
  });
  scene.remove(obj);
}

// Искры/дуги/«бззз» разбитой лампы (используется и при разрушениях, и при поломке ламп о землю)
function lampBreakEffects(p, m) {
  const big = m === MAT.LAMP;
  particles.sparks(p, big);
  arcs.spawn(p, big);
  const dist = camera.position.distanceTo(p);
  sound.electric((big ? 1 : 0.55) * Math.max(0.12, 1 - dist / 32));
  sparkLight.position.copy(p);
  sparkLight.intensity = big ? 7 : 4;
  if (state.pendingSparks.length < 24) {
    state.pendingSparks.push({ t: 0.07 + Math.random() * 0.22, x: p.x, y: p.y, z: p.z });
  }
}

function destroyVoxel(x, y, z, vel, scatter = 1) {
  const m = world.get(x, y, z);
  if (m === MAT.EMPTY) return false;
  const info = MAT_INFO[m] || MAT_INFO[MAT.STONE];
  world.set(x, y, z, MAT.EMPTY);
  world.destroyed++;
  view.markDirty(x, y, z, 1);
  if (info.glow) glow.dirty = true;

  const p = new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5);
  const v = vel ? vel.clone() : new THREE.Vector3();
  v.x += (Math.random() - 0.5) * scatter * 3;
  v.y += Math.random() * scatter * 2;
  v.z += (Math.random() - 0.5) * scatter * 3;
  debris.spawn(p, info.color, v, m === MAT.GLASS ? 0.8 : 1);

  if (worldIndex === 1) addPhysicsSeedsAround(x, y, z); // только мир средневековья

  // разбитая лампа: искры, электрические дуги, «бззз» и короткая вспышка
  if (m === MAT.LAMP || m === MAT.LED) lampBreakEffects(p, m);
  return info.explosive === true;
}

/* ============================================================
   ФИЗИКА ОБРУШЕНИЙ — только мир 2 (Средневековье).
   Постройки выше земли (y>=6) — связные компоненты вокселей. Пока у компонента
   есть путь к земле (воксель, под которым твёрдый слой земли y<=5), он стоит.
   Срубили основание — компонент отрывается и падает как единое тело;
   при сильном ударе о землю часть вокселей ломается (сильнее внизу и мягкие материалы),
   уцелевшие встают обратно в мир. В мире 1 этот код никогда не вызывается.
   ============================================================ */
function addPhysicsSeedsAround(x, y, z) {
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (ny >= 6 && world.isSolid(nx, ny, nz)) state.physicsSeeds.add(nx + ',' + ny + ',' + nz);
      }
}

function removeBodyMesh(body) {
  // Материалы общие с чанками мира (view.solidMaterial/glowMaterial) — диспозим только геометрию
  body.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  scene.remove(body.mesh);
  const idx = state.fallingBodies.indexOf(body);
  if (idx >= 0) state.fallingBodies.splice(idx, 1);
}

function processPhysicsSeeds() {
  if (!state.physicsSeeds.size) return;
  const seeds = Array.from(state.physicsSeeds);
  state.physicsSeeds.clear();
  const visited = new Set();

  for (const key of seeds) {
    if (visited.has(key)) continue;
    const [sx, sy, sz] = key.split(',').map(Number);
    if (sy < 6 || !world.isSolid(sx, sy, sz)) continue;

    // flood-fill связной компоненты (только надземная часть y>=6)
    const comp = [];
    const stack = [[sx, sy, sz]];
    visited.add(key);
    let tooBig = false;
    while (stack.length) {
      const [x, y, z] = stack.pop();
      const m = world.get(x, y, z);
      if (m === MAT.EMPTY || y < 6) continue;
      comp.push({ x, y, z, m });
      if (comp.length > 6000) { tooBig = true; break; }
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (ny < 6) continue;
        const nk = nx + ',' + ny + ',' + nz;
        if (!visited.has(nk) && world.isSolid(nx, ny, nz)) {
          visited.add(nk);
          stack.push([nx, ny, nz]);
        }
      }
    }
    if (tooBig || !comp.length) continue;

    // есть ли хоть один воксель, стоящий на слое земли (y<=5)?
    let supported = false;
    for (const v of comp) {
      const by = v.y - 1;
      if (by < 0 || (by <= 5 && world.isSolid(v.x, by, v.z))) { supported = true; break; }
    }
    if (supported) continue;

    // --- компонент потерял опору: отрываем от мира и превращаем в падающее тело ---
    let ox = Infinity, oy = Infinity, oz = Infinity;
    let maxDx = 0, maxDy = 0, maxDz = 0, hasGlow = false;
    for (const v of comp) {
      if (v.x < ox) ox = v.x;
      if (v.y < oy) oy = v.y;
      if (v.z < oz) oz = v.z;
    }
    const rel = comp.map((v) => {
      const r = { dx: v.x - ox, dy: v.y - oy, dz: v.z - oz, m: v.m };
      if (r.dx > maxDx) maxDx = r.dx;
      if (r.dy > maxDy) maxDy = r.dy;
      if (r.dz > maxDz) maxDz = r.dz;
      const inf = MAT_INFO[v.m];
      if (inf && inf.glow) hasGlow = true;
      return r;
    });
    for (const v of comp) {
      world.set(v.x, v.y, v.z, MAT.EMPTY);
      view.markDirty(v.x, v.y, v.z, 1);
    }
    if (hasGlow) glow.dirty = true;

    const geos = buildVoxelSetGeometry(rel);
    const grp = new THREE.Group();
    if (geos.solid.getAttribute('position').count) {
      const sm = new THREE.Mesh(geos.solid, view.solidMaterial);
      sm.castShadow = true;
      sm.receiveShadow = true;
      grp.add(sm);
    }
    if (geos.glow.getAttribute('position').count) {
      const gm = new THREE.Mesh(geos.glow, view.glowMaterial);
      gm.renderOrder = 1;
      grp.add(gm);
    }
    grp.position.set(ox, oy, oz);
    scene.add(grp);
    state.fallingBodies.push({
      voxels: rel, ox, oz, maxDy, sizeX: maxDx + 1, sizeZ: maxDz + 1, hasGlow,
      pos: new THREE.Vector3(ox, oy, oz), velY: 0, mesh: grp,
    });
    if (comp.length >= 40) sound.hit();
  }
}

// Самая высокая позиция, на которой тело ещё не пересекается с твёрдыми вокселями мира
function computeBodyRestY(body) {
  let rest = -Infinity;
  for (const v of body.voxels) {
    const wx = body.ox + v.dx, wz = body.oz + v.dz;
    const wy = Math.floor(body.pos.y + v.dy);
    for (let sy = wy - 1; sy >= -1; sy--) {
      if (world.isSolid(wx, sy, wz)) {
        const cand = (sy + 1) - v.dy;
        if (cand > rest) rest = cand;
        break;
      }
    }
  }
  return rest;
}

function landFallingBody(body, restY, impact) {
  body.pos.y = restY;
  const pBase = impact < 7 ? 0 : Math.min(0.8, (impact - 7) / 16);
  for (const v of body.voxels) {
    const wx = body.ox + v.dx, wy = restY + v.dy, wz = body.oz + v.dz;
    const hf = 1 - (body.maxDy ? v.dy / body.maxDy : 0) * 0.5; // низ ломается сильнее верха
    const hard = (MAT_INFO[v.m] || MAT_INFO[MAT.STONE]).hardness;
    let p = Math.min(0.92, (pBase * hf / Math.max(0.3, hard)) * (v.dy === 0 ? 1.25 : 1));
    const canPlace = world.inBounds(wx, wy, wz) && !world.isSolid(wx, wy, wz);
    if (canPlace && Math.random() >= p) {
      world.set(wx, wy, wz, v.m);
      view.markDirty(wx, wy, wz, 1);
      if (v.dy <= 1) addPhysicsSeedsAround(wx, wy, wz);
    } else {
      world.destroyed++;
      const info = MAT_INFO[v.m] || MAT_INFO[MAT.STONE];
      const bp = new THREE.Vector3(wx + 0.5, wy + 0.5, wz + 0.5);
      debris.spawn(bp, info.color, new THREE.Vector3((Math.random() - 0.5) * 5, 1 + Math.random() * 3.5, (Math.random() - 0.5) * 5), 0.9);
      view.markDirty(wx, wy, wz, 1);
      if (v.m === MAT.LAMP || v.m === MAT.LED) lampBreakEffects(bp, v.m);
      addPhysicsSeedsAround(wx, wy, wz);
    }
  }
  if (body.hasGlow) glow.dirty = true;
  if (impact > 3.5) {
    const centre = new THREE.Vector3(body.ox + body.sizeX / 2, restY + 1, body.oz + body.sizeZ / 2);
    const dist = camera.position.distanceTo(centre);
    sound.thud(Math.min(1, impact / 20) * Math.max(0.12, 1 - dist / 35));
    if (dist < 24) player.addShake(Math.min(0.45, impact * 0.018));
  }
  removeBodyMesh(body);
}

function updateFallingBodies(dt) {
  if (worldIndex !== 1 || !state.fallingBodies.length) return;
  for (let i = state.fallingBodies.length - 1; i >= 0; i--) {
    const b = state.fallingBodies[i];
    b.velY = Math.max(b.velY - 22 * dt, -42);
    const restY = computeBodyRestY(b);
    const tentative = b.pos.y + b.velY * dt;
    if (tentative <= restY + 1e-6) {
      landFallingBody(b, restY, Math.abs(b.velY));
    } else {
      b.pos.y = tentative;
      b.mesh.position.y = tentative;
    }
  }
}

function explode(cx, cy, cz, radius = 5.5, power = 1) {
  const minX = Math.floor(cx - radius), maxX = Math.ceil(cx + radius);
  const minY = Math.floor(cy - radius), maxY = Math.ceil(cy + radius);
  const minZ = Math.floor(cz - radius), maxZ = Math.ceil(cz + radius);
  const chains = [];

  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        const m = world.get(x, y, z);
        if (m === MAT.EMPTY) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy, z + 0.5 - cz);
        if (d > radius) continue;
        const falloff = 1 - d / radius;
        const hard = (MAT_INFO[m] || MAT_INFO[MAT.STONE]).hardness;
        if (Math.random() > Math.min(0.995, Math.pow(falloff, 0.7) * power * 1.45 / hard)) continue;

        const dir = new THREE.Vector3(x + 0.5 - cx, y + 0.5 - cy, z + 0.5 - cz);
        if (dir.lengthSq() < 0.01) dir.set(0, 1, 0);
        dir.normalize().multiplyScalar((5 + 15 * falloff) * power);
        dir.y += 3 * falloff;
        const isBomb = destroyVoxel(x, y, z, dir, 2);
        if (isBomb) chains.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, r: 4.5, p: 1.15 });
      }
    }
  }

  particles.burst(new THREE.Vector3(cx, cy, cz), 0xffb347, 70, 11);
  particles.burst(new THREE.Vector3(cx, cy, cz), 0xff5522, 40, 7);
  flashLight.position.set(cx, cy, cz);
  flashLight.intensity = 9;
  player.addShake(0.32 * power);
  sound.explosion(radius > 5);

  // взрыв может подорвать установленные бомбы рядом
  for (let i = state.bombs.length - 1; i >= 0; i--) {
    const b = state.bombs[i];
    if (Math.hypot(b.x - cx, b.y - cy, b.z - cz) < radius) {
      state.pending.push({ t: 0.06 + i * 0.05, x: b.x, y: b.y, z: b.z, r: 6, p: 1.15 });
      disposeObject(b.mesh);
      state.bombs.splice(i, 1);
    }
  }

  for (const c of chains) {
    state.pending.push({ t: 0.12 + Math.random() * 0.3, ...c });
  }
}

/* --- ракетница --- */
function fireRocket(dir) {
  if (state.rocketsLeft <= 0) { message('Ракеты закончились — нажми R для перезарядки'); return; }
  state.rocketsLeft--;

  const pos = camera.position.clone().addScaledVector(dir, 0.95);
  // Красивая крупная модель ракеты (~1.2 м с пламенем): кремовый корпус,
  // красный носовой конус, полосы, сужающийся хвост, сопло, 4 пера-стабилизатора
  // и двухслойное пламя. Раньше была крошка 0.3 м, которую целиком закрывал шлейф частиц.
  const mesh = new THREE.Group();
  const cream = new THREE.MeshStandardMaterial({ color: 0xeee6cd, roughness: 0.38, metalness: 0.25 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc23b2c, roughness: 0.42, metalness: 0.15 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x4a5258, roughness: 0.45, metalness: 0.6 });
  const part = (geo, mat, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.z = z;
    m.castShadow = true;
    mesh.add(m);
    return m;
  };
  const bodyGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.62, 16);
  bodyGeo.rotateX(Math.PI / 2);
  part(bodyGeo, cream, 0);
  const band1Geo = new THREE.CylinderGeometry(0.087, 0.087, 0.07, 16);
  band1Geo.rotateX(Math.PI / 2);
  part(band1Geo, red, -0.27);
  const band2Geo = new THREE.CylinderGeometry(0.087, 0.087, 0.06, 16);
  band2Geo.rotateX(Math.PI / 2);
  part(band2Geo, darkMetal, 0.08);
  const noseGeo = new THREE.ConeGeometry(0.082, 0.27, 16);
  noseGeo.rotateX(-Math.PI / 2);
  part(noseGeo, red, -0.445);
  // сужающийся хвост: узкий конец смотрит назад (+Z после rotateX)
  const tailGeo = new THREE.CylinderGeometry(0.052, 0.082, 0.18, 16);
  tailGeo.rotateX(Math.PI / 2);
  part(tailGeo, darkMetal, 0.40);
  const nozzleGeo = new THREE.CylinderGeometry(0.045, 0.056, 0.09, 12);
  nozzleGeo.rotateX(Math.PI / 2);
  part(nozzleGeo, darkMetal, 0.52);
  // оперение: 4 пера по диагоналям в хвостовой части
  for (let k = 0; k < 4; k++) {
    const holder = new THREE.Group();
    holder.rotation.z = k * Math.PI / 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.19, 0.26), red);
    fin.position.set(0, 0.135, 0.32);
    fin.castShadow = true;
    holder.add(fin);
    mesh.add(holder);
  }
  // пламя: внешний оранжевый конус + внутреннее бело-жёлтое ядро
  const flameGeo = new THREE.ConeGeometry(0.07, 0.36, 12);
  flameGeo.rotateX(Math.PI / 2);
  const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xff9030, transparent: true, opacity: 0.85 }));
  flame.position.z = 0.72;
  mesh.add(flame);
  const innerGeo = new THREE.ConeGeometry(0.042, 0.26, 10);
  innerGeo.rotateX(Math.PI / 2);
  const flameInner = new THREE.Mesh(innerGeo, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.95 }));
  flameInner.position.z = 0.68;
  mesh.add(flameInner);

  mesh.position.copy(pos);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
  scene.add(mesh);

  state.rockets.push({
    pos,
    vel: dir.clone().multiplyScalar(32),
    mesh,
    flame,
    flameInner,
    life: 4.5,
    dist: 0,
  });

  sound.rocket();
  player.addShake(0.12);
  vm.trigger('rocket', 0.42);
  updateHUD();
}

const _negZ = new THREE.Vector3(0, 0, -1);

function updateRockets(dt) {
  for (let i = state.rockets.length - 1; i >= 0; i--) {
    const r = state.rockets[i];
    r.life -= dt;
    r.vel.y -= 1.8 * dt;
    const dir = r.vel.clone().normalize();
    const step = r.vel.length() * dt;
    const hit = raycastVoxel(r.pos, dir, step + 0.12);

    const impact = hit ? r.pos.clone().addScaledVector(dir, hit.dist) : null;
    r.pos.addScaledVector(r.vel, dt);
    r.dist += step;

    // Шлейф — СТРОГО за хвостом ракеты (не вокруг неё): раньше частицы спавнились
    // прямо в центре ракеты с разбросом 0.8 м и полностью её закрывали.
    particles.burst(r.pos.clone().addScaledVector(dir, -0.85), 0xffaa44, 2, 0.8, { spread: 0.14, lifeMin: 0.2, lifeMax: 0.5 });
    particles.burst(r.pos.clone().addScaledVector(dir, -1.1), 0x999999, 1, 0.4, { spread: 0.18, lifeMin: 0.4, lifeMax: 0.9 });

    if (hit || r.life <= 0 || r.dist > 140) {
      explode(
        impact ? impact.x : r.pos.x,
        impact ? impact.y : r.pos.y,
        impact ? impact.z : r.pos.z,
        7, 1.5
      );
      disposeObject(r.mesh);
      state.rockets.splice(i, 1);
    } else {
      r.mesh.position.copy(r.pos);
      // ракета следит за вектором скорости (gravity уводит траекторию вниз)
      r.mesh.quaternion.setFromUnitVectors(_negZ, dir);
      if (r.flame) {
        const f = 0.85 + Math.random() * 0.35;
        r.flame.scale.set(f, f, 0.75 + Math.random() * 0.8);
      }
      if (r.flameInner) {
        const f = 0.8 + Math.random() * 0.45;
        r.flameInner.scale.set(f, f, 0.7 + Math.random() * 0.9);
      }
    }
  }
}

/* --- инструменты --- */
// Само разрушение от кувалды — в момент контакта модели с целью (см. pendingHits)
function hammerStrike(hit, dir) {
  sound.hit();
  const d = dir.clone().multiplyScalar(3.5);
  destroyVoxel(hit.x, hit.y, hit.z, d, 1.2);
  for (let ox = -1; ox <= 1; ox++)
    for (let oy = -1; oy <= 1; oy++)
      for (let oz = -1; oz <= 1; oz++) {
        if (!ox && !oy && !oz) continue;
        if (Math.random() < 0.55) destroyVoxel(hit.x + ox, hit.y + oy, hit.z + oz, d, 1);
      }
  player.addShake(0.1);
}

function useTool() {
  if (!state.running || state.paused || state.cooldown > 0) return;
  const dir = player.direction(new THREE.Vector3());
  const origin = camera.position.clone();
  const t = state.tool;
  state.cooldown = TOOLS[t].cd;

  if (t === 2) { // плазморез
    vm.trigger('shoot', 0.16);
    const hit = raycastVoxel(origin, dir, 16);
    if (!hit) { sound.shot(); return; }
    sound.shot();
    const d = new THREE.Vector3().copy(dir).multiplyScalar(2.5);
    destroyVoxel(hit.x, hit.y, hit.z, d, 0.6);
    // маленький радиус вокруг попадания
    for (const [ox, oy, oz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) {
      if (Math.random() < 0.4) destroyVoxel(hit.x + ox, hit.y + oy, hit.z + oz, d, 0.5);
    }
    player.addShake(0.035);
    return;
  }

  if (t === 1) { // установка бомбы
    if (state.bombsLeft <= 0) { message('Бомбы закончились — нажми R для перезарядки'); return; }
    const hit = raycastVoxel(origin, dir, 9);
    if (!hit) return;
    const bx = hit.x + hit.nx, by = hit.y + hit.ny, bz = hit.z + hit.nz;
    if (!world.inBounds(bx, by, bz) || world.isSolid(bx, by, bz)) return;
    const grp = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xd93a2c, roughness: 0.42, metalness: 0.25 });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), coreMat);
    grp.add(core);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x59636c, roughness: 0.45, metalness: 0.8 })
    );
    cap.position.y = 0.35;
    grp.add(cap);
    const fuseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.39, 0),
      new THREE.Vector3(0.09, 0.47, 0.02),
      new THREE.Vector3(0.16, 0.44, 0.05),
    ]);
    grp.add(new THREE.Mesh(
      new THREE.TubeGeometry(fuseCurve, 8, 0.022, 6),
      new THREE.MeshStandardMaterial({ color: 0xcbb27f, roughness: 0.9 })
    ));
    grp.position.set(bx + 0.5, by + 0.5, bz + 0.5);
    scene.add(grp);
    state.bombs.push({ x: bx + 0.5, y: by + 0.5, z: bz + 0.5, mesh: grp, coreMat, t: Math.random() * 6 });
    state.bombsLeft--;
    sound.place();
    vm.trigger('throw', 0.32);
    updateHUD();
    return;
  }

  if (t === 3) { // ракетница
    fireRocket(dir);
    return;
  }

  // кувалда: взмах с замахом, а блок ломается в момент удара (pendingHits)
  vm.trigger('swing', 0.36);
  sound.swing();
  const hit = raycastVoxel(origin, dir, 3.4);
  if (hit) {
    state.pendingHits.push({
      t: vm.swingImpact(0.36),
      hit: { x: hit.x, y: hit.y, z: hit.z },
      dir: dir.clone(),
    });
  }
}

function detonate() {
  if (!state.running || state.paused || !state.bombs.length) return;
  state.bombs.forEach((b, i) => {
    state.pending.push({ t: i * 0.11, x: b.x, y: b.y, z: b.z, r: 6, p: 1.15 });
    disposeObject(b.mesh);
  });
  state.bombs.length = 0;
  message('БАХ! 💥');
}

/* --- миры, перезарядка и сброс --- */
function loadWorld(index, text) {
  worldIndex = index;
  for (const b of state.bombs) disposeObject(b.mesh);
  state.bombs.length = 0;
  for (const r of state.rockets) disposeObject(r.mesh);
  state.rockets.length = 0;
  state.pending.length = 0;
  state.pendingHits.length = 0;
  state.pendingSparks.length = 0;
  for (const b of [...state.fallingBodies]) removeBodyMesh(b);
  state.physicsSeeds.clear();
  state.physicsTimer = 0;
  arcs.clear();
  sparkLight.intensity = 0;
  state.bombsLeft = 15;
  state.bombsReserve = Infinity;
  state.rocketsLeft = 10;
  state.rocketsReserve = Infinity;
  state.cooldown = 0;
  state.reloadTime = 0;
  setTool(0);
  world = new VoxelWorld(48, 26, 48);
  world.generate(index);
  view.dispose();
  view = new ChunkedWorldView(scene, world, atlas);
  glow.rebuild(world);
  player.world = world;
  player.start.copy(WORLDS[index].pos);
  player.reset();
  player.yaw = WORLDS[index].yaw;
  player.updateCamera();
  debris.clear();
  particles.clear();
  flashLight.intensity = 0;
  updateHUD();
  if (text) message(text);
}

function resetGame() { loadWorld(worldIndex, 'Мир восстановлен'); }

function renderWorldMenu() {
  el.worldList.innerHTML = '';
  WORLDS.forEach((w, i) => {
    const btn = document.createElement('button');
    btn.className = 'world-item' + (i === worldIndex ? ' current' : '');
    btn.style.setProperty('--c', w.color);
    btn.innerHTML =
      `<span class="world-thumb"></span>` +
      `<span class="world-info"><b>${i + 1}. ${w.name}</b><small>${w.desc}</small></span>` +
      `<span class="world-tag">${i === worldIndex ? 'СЕЙЧАС' : 'ВЫБРАТЬ'}</span>`;
    btn.addEventListener('click', () => {
      loadWorld(i, 'Мир: ' + w.name);
      closeWorldMenu();
    });
    el.worldList.appendChild(btn);
  });
}

function openWorldMenu() {
  if (!state.running || state.menuOpen) return;
  state.menuOpen = true;
  renderWorldMenu();
  el.worldMenu.style.display = 'flex';
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function closeWorldMenu() {
  if (!state.menuOpen) return;
  state.menuOpen = false;
  el.worldMenu.style.display = 'none';
  if (touchMode) { state.paused = false; el.pause.style.display = 'none'; }
  else if (state.running) lockPointer();
}

function selectWorldFromMenu(i) {
  if (i < 0 || i >= WORLDS.length) return;
  loadWorld(i, 'Мир: ' + WORLDS[i].name);
  closeWorldMenu();
}

function reload() {
  if (state.reloadTime > 0) return;
  const t = state.tool;
  // Запас бесконечный (∞): перезарядка всегда доливает магазин до полного,
  // никакого конечного лимита и списания из резерва.
  if (t === 1) {
    const take = 15 - state.bombsLeft;
    if (take <= 0) { message('Магазин бомб уже полон'); return; }
    state.bombsLeft = 15;
    message(`Перезарядка: +${take} бомб`);
  } else if (t === 3) {
    const take = 10 - state.rocketsLeft;
    if (take <= 0) { message('Магазин ракет уже полон'); return; }
    state.rocketsLeft = 10;
    message(`Перезарядка: +${take} ракет`);
  } else {
    message('Этому инструменту перезарядка не нужна');
    return;
  }
  state.reloadTime = 1;
  sound.place();
  vm.trigger('throw', 0.3);
  updateHUD();
}

/* --- ввод --- */
let touchMode = false; // сенсорное управление активно (телефон/планшет с тачем)
function lockPointer() {
  if (touchMode) { state.paused = false; el.pause.style.display = 'none'; return; }
  try {
    let p;
    try { p = canvas.requestPointerLock({ unadjustedMovement: true }); }
    catch (e) { p = canvas.requestPointerLock(); }
    if (p && typeof p.catch === 'function') {
      p.catch(() => { try { canvas.requestPointerLock(); } catch (_) {} });
    }
  } catch (e) { /* браузер может отказать — игра продолжится без захвата */ }
}

document.addEventListener('keydown', (e) => {
  if (state.menuOpen) {
    e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyM') closeWorldMenu();
    else if (e.code === 'Digit1') selectWorldFromMenu(0);
    else if (e.code === 'Digit2') selectWorldFromMenu(1);
    return;
  }
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Tab', 'ArrowUp', 'ArrowDown', 'ControlLeft', 'ControlRight'].includes(e.code)) e.preventDefault();
  player.keys[e.code] = true;
  player.sprint = !player.fly && (e.shiftKey || e.code === 'ShiftLeft' || e.code === 'ShiftRight');

  if (e.code === 'Space' && !e.repeat && state.running && !state.paused) {
    const toggled = player.tapSpace(performance.now());
    if (toggled !== null) {
      message(toggled ? '✈ Полёт: Space — вверх, Ctrl — вниз, Shift — ускорение' : 'Полёт выключен');
      updateHUD();
    }
  }
  if (e.code === 'Digit1') setTool(0);
  if (e.code === 'Digit2') setTool(1);
  if (e.code === 'Digit3') setTool(2);
  if (e.code === 'Digit4') setTool(3);
  if (e.code === 'KeyE') detonate();
  if (e.code === 'KeyR') reload();
  if (e.code === 'KeyN') resetGame();
  if (e.code === 'KeyM') openWorldMenu();
  if (e.code === 'KeyT') {
    state.night = !state.night;
    applyTimeOfDay();
    message(state.night ? '🌙 Ночь — неон и лампы горят ярче' : '☀ День');
  }
  if (e.code === 'Tab') setTool((state.tool + 1) % TOOLS.length);
  // updateHUD здесь НЕ дёргаем на каждое нажатие: автоповтор WASD шлёт десятки
  // keydown в секунду, и перерисовка HUD на каждое — микро-фризы. Обновляем
  // только когда реально поменялось (тул/полёт выше вызывают сами), а для
  // бейджа ускорения — по Shift.
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') updateHUD();
});

document.addEventListener('keyup', (e) => {
  player.keys[e.code] = false;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { player.sprint = false; updateHUD(); }
});

// Фильтр мыши планшета: Android Chrome с Bluetooth-мышью в pointer lock иногда
// отдаёт в movementX абсолютные/умноженные значения вместо относительных —
// камера от этого дико крутится. Сверяем movement с реальным смещением курсора
// (clientX/Y) и при явном несоответствии берём клиентскую дельту; плюс кламп.
let _lastClientX = null, _lastClientY = null;
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  let dx = e.movementX || 0;
  let dy = e.movementY || 0;
  if (_lastClientX !== null) {
    const cdx = e.clientX - _lastClientX;
    const cdy = e.clientY - _lastClientY;
    if (Math.abs(dx) > 80 && Math.abs(cdx) > 0 && Math.abs(dx) > 3 * Math.abs(cdx)) dx = cdx;
    if (Math.abs(dy) > 80 && Math.abs(cdy) > 0 && Math.abs(dy) > 3 * Math.abs(cdy)) dy = cdy;
  }
  _lastClientX = e.clientX;
  _lastClientY = e.clientY;
  dx = Math.max(-120, Math.min(120, dx));
  dy = Math.max(-120, Math.min(120, dy));
  player.onMouseMove(dx, dy);
});

document.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas) return;
  sound.ensure();
  if (e.button === 0) useTool();
  if (e.button === 2) detonate();
});

document.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('click', () => {
  if (!state.running || touchMode) return;
  if (document.pointerLockElement !== canvas) lockPointer();
});

el.start.addEventListener('click', () => {
  state.running = true;
  el.start.style.display = 'none';
  el.hud.style.display = 'block';
  if (touchMode) { state.paused = false; requestGameFullscreen(); } // на телефоне pointer lock не нужен, а полноэкранный режим по тапу разрешён
  else lockPointer();
  sound.ensure();
  updateHUD();
});

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  _lastClientX = null;
  _lastClientY = null;
  if (touchMode) { state.paused = false; el.pause.style.display = 'none'; return; }
  state.paused = !locked;
  el.pause.style.display = (!locked && state.running && !state.menuOpen) ? 'flex' : 'none';
  if (!locked) player.keys = {};
});

el.pause.addEventListener('click', () => {
  if (touchMode) { state.paused = false; el.pause.style.display = 'none'; return; }
  if (state.running && !state.menuOpen) lockPointer();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  vm.resize(camera.aspect);
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ============================================================
   СЕНСОРНОЕ УПРАВЛЕНИЕ (телефон/планшет с тачем)
   - стик слева: движение, до упора — бег/ускорение полёта;
   - свайп по канвасу (правая часть экрана): обзор;
   - кнопка прыжка: прыжок, дабл-тап — полёт вкл/выкл (как двойной Space),
     в полёте удержание = вверх, кнопка «вниз» = снижение (как Ctrl);
   - огонь (удержание = повтор по кулдауну), смена оружия, слоты 1-4,
     подрыв бомб, перезарядка, меню миров.
   Активируется первым тачем (или ?touch в URL) и не мешает мыши/клавиатуре:
   реальный клик мышью возвращает управление в PC-режим с pointer lock.
   ============================================================ */
let touchFireHeld = false;

function refreshToolSlots() {
  document.querySelectorAll('#toolSlots .tslot').forEach((b) => {
    b.classList.toggle('active', +b.dataset.tool === state.tool);
  });
}

function setTouchMode(on) {
  if (touchMode === on) return;
  touchMode = on;
  document.body.classList.toggle('touch-mode', on);
  if (!on) {
    player.touchMove = { x: 0, z: 0 };
    player.touchBoost = false;
    touchFireHeld = false;
    player.keys['Space'] = false;
    player.keys['ControlLeft'] = false;
    const knob = document.getElementById('joyKnob');
    if (knob) knob.style.transform = '';
  } else {
    refreshToolSlots();
  }
}

function enterTouchMode() {
  if (touchMode) return;
  setTouchMode(true);
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  state.paused = false;
  el.pause.style.display = 'none';
  player.keys = {};
}

// Режимы переключаются сами: тач -> сенсорный UI, настоящая мышь -> pointer lock обратно
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || e.pointerType === 'pen') {
    if (!touchMode) enterTouchMode();
  } else if (e.pointerType === 'mouse' && touchMode && document.pointerLockElement !== canvas) {
    setTouchMode(false);
    lockPointer();
  }
});

/* --- виртуальный стик --- */
const joyBase = document.getElementById('joyBase');
const joyKnob = document.getElementById('joyKnob');
let joyId = null;
function joyUpdate(e) {
  const r = joyBase.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / 48;
  let dy = (e.clientY - cy) / 48;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  if (Math.hypot(dx, dy) < 0.12) { dx = 0; dy = 0; }
  player.touchMove = { x: dx, z: -dy };
  joyKnob.style.transform = `translate(${dx * 42}px, ${dy * 42}px)`;
}
function joyEnd(e) {
  if (e.pointerId !== joyId) return;
  joyId = null;
  player.touchMove = { x: 0, z: 0 };
  joyKnob.style.transform = '';
}
joyBase.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || joyId !== null) return;
  joyId = e.pointerId;
  try { joyBase.setPointerCapture(e.pointerId); } catch (_) {}
  joyUpdate(e);
  e.preventDefault();
});
joyBase.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyUpdate(e); });
joyBase.addEventListener('pointerup', joyEnd);
joyBase.addEventListener('pointercancel', joyEnd);

/* --- обзор свайпом по канвасу --- */
let lookId = null, lookX = 0, lookY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || lookId !== null) return;
  lookId = e.pointerId;
  lookX = e.clientX; lookY = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId) return;
  const dx = (e.clientX - lookX) * 1.6;
  const dy = (e.clientY - lookY) * 1.6;
  lookX = e.clientX; lookY = e.clientY;
  if (state.running && !state.paused && !state.menuOpen) player.onMouseMove(dx, dy);
});
function lookEnd(e) { if (e.pointerId === lookId) lookId = null; }
canvas.addEventListener('pointerup', lookEnd);
canvas.addEventListener('pointercancel', lookEnd);

/* --- кнопки --- */
function bindTouchBtn(node, onDown, onUp) {
  if (!node) return;
  node.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    node.classList.add('pressed');
    try { node.setPointerCapture(e.pointerId); } catch (_) {}
    if (onDown) onDown();
    e.preventDefault();
  });
  const end = () => { node.classList.remove('pressed'); if (onUp) onUp(); };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
}

bindTouchBtn(document.getElementById('tFire'),
  () => { touchFireHeld = true; sound.ensure(); useTool(); },
  () => { touchFireHeld = false; });

bindTouchBtn(document.getElementById('tJump'),
  () => {
    sound.ensure();
    // та же логика, что у Space на ПК: одиночный тап — прыжок, двойной — полёт вкл/выкл
    if (state.running && !state.paused && !state.menuOpen) {
      const toggled = player.tapSpace(performance.now());
      if (toggled !== null) {
        message(toggled ? '✈ Полёт: прыжок — вверх, ⤓ — вниз, стик до упора — ускорение' : 'Полёт выключен');
        updateHUD();
      }
    }
    player.keys['Space'] = true;
  },
  () => { player.keys['Space'] = false; });

bindTouchBtn(document.getElementById('tDown'),
  () => { player.keys['ControlLeft'] = true; },
  () => { player.keys['ControlLeft'] = false; });

bindTouchBtn(document.getElementById('tSwitch'),
  () => { sound.ensure(); setTool((state.tool + 1) % TOOLS.length); });

bindTouchBtn(document.getElementById('tBoom'), () => { sound.ensure(); detonate(); });
bindTouchBtn(document.getElementById('tReload'), () => { sound.ensure(); reload(); });
bindTouchBtn(document.getElementById('tPause'), () => { openWorldMenu(); });

bindTouchBtn(document.getElementById('tDayNight'), () => {
  if (!state.running) return;
  state.night = !state.night;
  applyTimeOfDay();
  message(state.night ? '🌙 Ночь — неон и лампы горят ярче' : '☀ День');
});

bindTouchBtn(document.getElementById('tReset'), () => { resetGame(); });

// Полноэкранный режим: браузер запрещает его автоматически при загрузке —
// нужен тап пользователя. Вызываем по тапу «Начать» (touchMode) и кнопкой ⛶.
function requestGameFullscreen() {
  const root = document.documentElement;
  if (!root.requestFullscreen || document.fullscreenElement) return;
  try {
    const p = root.requestFullscreen();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (_) {}
}
function toggleGameFullscreen() {
  if (document.fullscreenElement) {
    try {
      const p = document.exitFullscreen();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  } else {
    requestGameFullscreen();
  }
}
bindTouchBtn(document.getElementById('tFull'), () => toggleGameFullscreen());
document.addEventListener('fullscreenchange', () => {
  const b = document.getElementById('tFull');
  if (b) b.classList.toggle('pressed', !!document.fullscreenElement);
  window.dispatchEvent(new Event('resize')); // рендер под новый размер экрана
});

document.querySelectorAll('#toolSlots .tslot').forEach((b) => {
  bindTouchBtn(b, () => { sound.ensure(); setTool(+b.dataset.tool); });
});

// тап по фону меню миров — закрыть (на телефоне нет Esc)
el.worldMenu.addEventListener('pointerdown', (e) => {
  if (e.target === el.worldMenu) closeWorldMenu();
});

// принудительный сенсорный режим для отладки/тестов: ?touch в URL
if (new URLSearchParams(window.location.search).has('touch')) setTouchMode(true);

/* --- цикл --- */
let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, rawDt);
  const realDt = Math.min(rawDt, 0.5); // для честного FPS и губернатора (dt выше обрезан для физики)

  if (state.running && !state.paused && !state.menuOpen) {
    player.update(dt);
    if (state.cooldown > 0) state.cooldown -= dt;
    if (touchFireHeld) useTool(); // сенсорная кнопка огня зажата — повтор по кулдауну
    if (state.reloadTime > 0) state.reloadTime -= dt;

    for (let i = state.pendingHits.length - 1; i >= 0; i--) {
      const h = state.pendingHits[i];
      h.t -= dt;
      if (h.t <= 0) { hammerStrike(h.hit, h.dir); state.pendingHits.splice(i, 1); }
    }

    for (let i = state.pendingSparks.length - 1; i >= 0; i--) {
      const s = state.pendingSparks[i];
      s.t -= dt;
      if (s.t <= 0) {
        const c = new THREE.Vector3(s.x, s.y, s.z);
        particles.sparks(c, false);
        arcs.spawn(c, false);
        sparkLight.position.copy(c);
        sparkLight.intensity = Math.max(sparkLight.intensity, 3.5);
        state.pendingSparks.splice(i, 1);
      }
    }

    for (let i = state.pending.length - 1; i >= 0; i--) {
      const p = state.pending[i];
      p.t -= dt;
      if (p.t <= 0) { explode(p.x, p.y, p.z, p.r, p.p); state.pending.splice(i, 1); }
    }

    for (const b of state.bombs) {
      b.t += dt;
      const blink = Math.sin(b.t * 9) > 0;
      b.coreMat.color.setHex(blink ? 0xff3b2f : 0x6e1710);
      b.mesh.scale.setScalar(0.9 + 0.12 * Math.sin(b.t * 9));
    }

    for (const c of clouds) {
      c.position.x += dt * 0.7;
      if (c.position.x > 95) c.position.x = -45;
    }

    updateRockets(dt);
    debris.update(dt, world);
    particles.update(dt);
    arcs.update(dt);
    // Физика обрушений — только средневековый мир (worldIndex 1)
    if (worldIndex === 1) {
      if (state.physicsSeeds.size) {
        state.physicsTimer -= dt;
        if (state.physicsTimer <= 0) {
          processPhysicsSeeds();
          state.physicsTimer = 0.25;
        }
      }
      updateFallingBodies(dt);
    }
    vm.update(dt, Math.hypot(player.vel.x, player.vel.z), player.grounded);
    view.flush(chunkBudgetMs);
    glow.update(dt, world, camera.position);
    if (flashLight.intensity > 0) flashLight.intensity = Math.max(0, flashLight.intensity - dt * 28);
    if (sparkLight.intensity > 0) {
      // мерцающая вспышка искр: случайные провалы + быстрое затухание
      sparkLight.intensity = Math.max(0, sparkLight.intensity * (0.55 + Math.random() * 0.6) - dt * 9);
    }
    if (state.msgTimer > 0) {
      state.msgTimer -= dt;
      if (state.msgTimer <= 0) el.msg.classList.remove('show');
    }

    state.fpsFrames++;
    state.fpsTime += realDt;
    if (state.fpsTime > 0.5) {
      el.fps.textContent = Math.round(state.fpsFrames / state.fpsTime) + ' FPS';
      state.fpsFrames = 0; state.fpsTime = 0;
      updateHUD();
    }

    // Губернатор качества: окно 1.6 c, средний FPS ниже 52 -> ступень ниже.
    // Паузы таба (rawDt > 0.25 c) окно сбрасывают, чтобы не штрафовать за сворачивание.
    if (rawDt > 0.25) { perfFrames = 0; perfTime = 0; }
    else {
      perfFrames++; perfTime += realDt; perfTotal += realDt;
      if (perfTime >= 1.6) {
        const avgFps = perfFrames / perfTime;
        perfFrames = 0; perfTime = 0;
        if (perfTotal > 3 && avgFps < 52 && qLevel < QUALITY.length - 1 && perfTotal - lastQChangeAt > 2) {
          lastQChangeAt = perfTotal;
          applyQuality(qLevel + 1, true);
        }
      }
    }
  }

  renderer.render(scene, camera);
  vm.render(renderer);
}

applyTimeOfDay();
updateHUD();
requestAnimationFrame(animate);
