/* ============================================================
   mesher.js — кубы → меши: обычные грани и отдельно светящиеся
   ============================================================ */

const CHUNK = 16;

const FACES = [
  { d: [1, 0, 0],  c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], sh: 0.86 },
  { d: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], sh: 0.78 },
  { d: [0, 1, 0],  c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], sh: 1.0 },
  { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], sh: 0.55 },
  { d: [0, 0, 1],  c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], sh: 0.92 },
  { d: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], sh: 0.70 },
];

const _c = new THREE.Color();
const ORDER = [0, 1, 2, 0, 2, 3];
// угол квада -> флаги «правый/верхний» — чтобы не аллоцировать массивы UV на вершину
const _QU = [0, 1, 1, 0];
const _QV = [0, 0, 1, 1];

// Детерминированный шум по координатам блока: при перестройке чанка
// текстура/яркость одного и того же блока не «прыгает», как раньше с Math.random().
function blockJitter(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h >>> 0) % 1000) / 1000;
}

function makeGeometry(p, n, c, uv) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (p.length) geo.computeBoundingSphere();
  return geo;
}

function buildChunkGeometry(world, cx, cy, cz) {
  const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
  const x1 = Math.min(x0 + CHUNK, world.sx);
  const y1 = Math.min(y0 + CHUNK, world.sy);
  const z1 = Math.min(z0 + CHUNK, world.sz);

  const sp = [], sn = [], sc = [], su = [];
  const gp = [], gn = [], gc = [], gu = [];

  for (let y = y0; y < y1; y++) {
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        const m = world.get(x, y, z);
        if (m === MAT.EMPTY) continue;
        const info = MAT_INFO[m] || MAT_INFO[MAT.STONE];
        const tile = info.tile === undefined ? 2 : info.tile;
        const emit = info.glow || 0;
        // Светящиеся блоки не джиттерим вообще — лампа горит всегда одинаково;
        // обычный материал получает стабильный разброс яркости по позиции.
        const jitter = emit ? 1 : 0.94 + blockJitter(x, y, z) * 0.12;
        // прямоугольник UV плитки один раз на воксель (раньше — массив на вершину)
        const T = 0.25, inset = 0.004;
        const u0 = (tile % 4) * T + inset, u1 = ((tile % 4) + 1) * T - inset;
        const v0 = Math.floor(tile / 4) * T + inset, v1 = (Math.floor(tile / 4) + 1) * T - inset;

        for (const f of FACES) {
          const nx = x + f.d[0], ny = y + f.d[1], nz = z + f.d[2];
          if (ny >= 0 && world.isSolid(nx, ny, nz)) continue;

          const P = emit ? gp : sp;
          const N = emit ? gn : sn;
          const C = emit ? gc : sc;
          const U = emit ? gu : su;
          _c.setHex(info.color).multiplyScalar(emit ? Math.min(1, emit * 1.25) * jitter : f.sh * jitter);

          for (const i of ORDER) {
            const p = f.c[i];
            P.push(x + p[0], y + p[1], z + p[2]);
            N.push(f.d[0], f.d[1], f.d[2]);
            C.push(_c.r, _c.g, _c.b);
            U.push(_QU[i] ? u1 : u0, _QV[i] ? v1 : v0);
          }
        }
      }
    }
  }
  return {
    solid: makeGeometry(sp, sn, sc, su),
    glow: makeGeometry(gp, gn, gc, gu),
  };
}

// Геометрия произвольного набора вокселей (падающие части построек в 3-м мире):
// только открытые грани, как у обычных чанков, отдельно solid и glow.
function buildVoxelSetGeometry(entries) {
  const set = new Map();
  for (const e of entries) set.set(e.dx + ',' + e.dy + ',' + e.dz, e.m);
  const sp = [], sn = [], sc = [], su = [];
  const gp = [], gn = [], gc = [], gu = [];
  for (const e of entries) {
    const info = MAT_INFO[e.m] || MAT_INFO[MAT.STONE];
    const tile = info.tile === undefined ? 2 : info.tile;
    const emit = info.glow || 0;
    const jitter = emit ? 1 : 0.94 + blockJitter(e.dx, e.dy, e.dz) * 0.12;
    const T = 0.25, inset = 0.004;
    const u0 = (tile % 4) * T + inset, u1 = ((tile % 4) + 1) * T - inset;
    const v0 = Math.floor(tile / 4) * T + inset, v1 = (Math.floor(tile / 4) + 1) * T - inset;
    for (const f of FACES) {
      if (set.has((e.dx + f.d[0]) + ',' + (e.dy + f.d[1]) + ',' + (e.dz + f.d[2]))) continue;
      const P = emit ? gp : sp;
      const N = emit ? gn : sn;
      const C = emit ? gc : sc;
      const U = emit ? gu : su;
      _c.setHex(info.color).multiplyScalar(emit ? Math.min(1, emit * 1.25) * jitter : f.sh * jitter);
      for (const i of ORDER) {
        const p = f.c[i];
        P.push(e.dx + p[0], e.dy + p[1], e.dz + p[2]);
        N.push(f.d[0], f.d[1], f.d[2]);
        C.push(_c.r, _c.g, _c.b);
        U.push(_QU[i] ? u1 : u0, _QV[i] ? v1 : v0);
      }
    }
  }
  return {
    solid: makeGeometry(sp, sn, sc, su),
    glow: makeGeometry(gp, gn, gc, gu),
  };
}

class ChunkedWorldView {
  constructor(scene, world, atlas) {
    this.scene = scene;
    this.world = world;
    this.chunks = new Map();
    this.dirty = new Set();
    this.solidMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas });
    // Раньше у glow-материала не было карты — лампы/неон были просто плоскими
    // цветными кубами и «мигали» от случайного джиттера. Теперь текстура есть.
    this.glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas, toneMapped: false });

    this.cx = Math.ceil(world.sx / CHUNK);
    this.cy = Math.ceil(world.sy / CHUNK);
    this.cz = Math.ceil(world.sz / CHUNK);

    this.rebuildAll();
  }

  key(cx, cy, cz) { return `${cx},${cy},${cz}`; }

  rebuildChunk(cx, cy, cz) {
    if (cx < 0 || cy < 0 || cz < 0 || cx >= this.cx || cy >= this.cy || cz >= this.cz) return;
    const key = this.key(cx, cy, cz);
    const geos = buildChunkGeometry(this.world, cx, cy, cz);
    let pair = this.chunks.get(key);

    if (!geos.solid.getAttribute('position').count && !geos.glow.getAttribute('position').count) {
      geos.solid.dispose(); geos.glow.dispose();
      if (pair) {
        this.scene.remove(pair.solid, pair.glow);
        pair.solid.geometry.dispose();
        pair.glow.geometry.dispose();
        this.chunks.delete(key);
      }
      return;
    }

    if (!pair) {
      const solid = new THREE.Mesh(geos.solid, this.solidMaterial);
      solid.castShadow = true;
      solid.receiveShadow = true;
      const glow = new THREE.Mesh(geos.glow, this.glowMaterial);
      glow.renderOrder = 1;
      glow.receiveShadow = false;
      this.scene.add(solid, glow);
      this.chunks.set(key, { solid, glow });
    } else {
      pair.solid.geometry.dispose();
      pair.glow.geometry.dispose();
      pair.solid.geometry = geos.solid;
      pair.glow.geometry = geos.glow;
    }
  }

  dispose() {
    for (const pair of this.chunks.values()) {
      this.scene.remove(pair.solid, pair.glow);
      pair.solid.geometry.dispose();
      pair.glow.geometry.dispose();
    }
    this.chunks.clear();
    this.dirty.clear();
  }

  rebuildAll() {
    this.dispose();
    for (let cy = 0; cy < this.cy; cy++)
      for (let cz = 0; cz < this.cz; cz++)
        for (let cx = 0; cx < this.cx; cx++) this.rebuildChunk(cx, cy, cz);
  }

  markDirty(x, y, z, radius) {
    const r = Math.ceil(radius);
    for (let yy = Math.floor((y - r) / CHUNK); yy <= Math.floor((y + r) / CHUNK); yy++)
      for (let zz = Math.floor((z - r) / CHUNK); zz <= Math.floor((z + r) / CHUNK); zz++)
        for (let xx = Math.floor((x - r) / CHUNK); xx <= Math.floor((x + r) / CHUNK); xx++)
          this.dirty.add(this.key(xx, yy, zz));
  }

  // Бюджет мс на кадр: взрыв помечает много чанков, и перестройка всех сразу
  // давала заметный хич. Теперь за кадр — не больше бюджета (минимум один чанк),
  // остаток перестраивается следующими кадрами.
  flush(budgetMs = 8) {
    if (!this.dirty.size) return;
    const deadline = performance.now() + budgetMs;
    const keys = Array.from(this.dirty);
    for (const key of keys) {
      const [cx, cy, cz] = key.split(',').map(Number);
      this.rebuildChunk(cx, cy, cz);
      this.dirty.delete(key);
      if (performance.now() > deadline) break;
    }
  }
}
