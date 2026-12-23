/* ============================================================
   effects.js — обломки, частицы, звук и вспышки
   ============================================================ */

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

class DebrisSystem {
  constructor(scene, max = 1600) {
    this.max = max;
    this.items = [];
    const geo = new THREE.BoxGeometry(0.96, 0.96, 0.96);
    const mat = new THREE.MeshLambertMaterial();
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = max;
    this._drawn = 0;
    scene.add(this.mesh);
    // скрыть все неиспользуемые экземпляры
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, _dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  spawn(pos, colorHex, vel, size = 1) {
    if (this.items.length >= this.max) {
      // O(1) вместо shift() (сдвигал весь массив из 1800 элементов на каждый спавн)
      this.items[0] = this.items[this.items.length - 1];
      this.items.pop();
    }
    this.items.push({
      pos: pos.clone(),
      vel: vel.clone(),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      av: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
      color: colorHex,
      size: size,
      life: 14 + Math.random() * 6,
    });
  }

  clear() {
    this.items.length = 0;
    this._drawn = 0;
    this.mesh.count = 0;
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    for (let i = 0; i < this.max; i++) this.mesh.setMatrixAt(i, _dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  collide(p, vel, size) {
    const w = this._world;
    if (!w) return;
    const r = size * 0.48;
    const x0 = Math.floor(p.x - r), x1 = Math.floor(p.x + r);
    const y0 = Math.floor(p.y - r), y1 = Math.floor(p.y + r);
    const z0 = Math.floor(p.z - r), z1 = Math.floor(p.z + r);

    for (let pass = 0; pass < 2; pass++) {
      let hit = false;
      for (let y = y0; y <= y1 && !hit; y++) {
        for (let z = z0; z <= z1 && !hit; z++) {
          for (let x = x0; x <= x1; x++) {
            if (!w.isSolid(x, y, z)) continue;
            // минимальное穿透 по осям
            const px = Math.min(p.x + r - x, x + 1 - (p.x - r));
            const py = Math.min(p.y + r - y, y + 1 - (p.y - r));
            const pz = Math.min(p.z + r - z, z + 1 - (p.z - r));
            if (px <= 0 || py <= 0 || pz <= 0) continue;
            if (px < py && px < pz) {
              p.x += (p.x < x + 0.5 ? -px : px);
              vel.x *= -0.28; vel.y *= 0.86; vel.z *= 0.86;
            } else if (py < pz) {
              p.y += (p.y < y + 0.5 ? -py : py);
              vel.y *= -0.24; vel.x *= 0.78; vel.z *= 0.78;
            } else {
              p.z += (p.z < z + 0.5 ? -pz : pz);
              vel.z *= -0.28; vel.x *= 0.86; vel.y *= 0.86;
            }
            hit = true;
            break;
          }
        }
      }
      if (!hit) break;
    }
  }

  update(dt, world) {
    this._world = world;
    let i = 0;
    for (let n = this.items.length - 1; n >= 0; n--) {
      const it = this.items[n];
      it.life -= dt;
      if (it.life <= 0 || it.pos.y < -12) {
        // swap-remove O(1) вместо splice O(n) на каждую смерть
        const last = this.items.length - 1;
        if (n !== last) this.items[n] = this.items[last];
        this.items.pop();
        continue;
      }

      it.vel.y -= 23 * dt;
      it.pos.addScaledVector(it.vel, dt);
      this.collide(it.pos, it.vel, it.size);

      it.rot.x += it.av.x * dt;
      it.rot.y += it.av.y * dt;
      it.rot.z += it.av.z * dt;
      it.av.multiplyScalar(1 - Math.min(1, 0.6 * dt));

      if (it.pos.y < 4.5) { it.pos.y = 4.5; it.vel.y = Math.abs(it.vel.y) * 0.2; }

      _dummy.position.copy(it.pos);
      _dummy.rotation.copy(it.rot);
      const fade = Math.min(1, it.life / 2);
      _dummy.scale.setScalar(it.size * fade);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      _col.setHex(it.color);
      this.mesh.setColorAt(i, _col);
      i++;
    }
    // Хвост зануляем только один раз — когда число отрисованных реально уменьшилось,
    // а не все max экземпляров каждый кадр. Раньше это были лишние ~1800 матриц/кадр.
    let hidTail = false;
    if (i < this._drawn) {
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      for (let k = i; k < this._drawn; k++) this.mesh.setMatrixAt(k, _dummy.matrix);
      hidTail = true;
    }
    this._drawn = i;
    this.mesh.count = i;

    if (i > 0 || hidTail) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
}

class ParticleSystem {
  constructor(scene, max = 900) {
    this.max = max;
    this.i = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = [];
    this.life = new Float32Array(max);
    this.grav = new Float32Array(max).fill(1);
    for (let i = 0; i < max; i++) {
      this.pos[i * 3 + 1] = -1000;
      this.vel.push(new THREE.Vector3());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    // мягкая круглая точка вместо квадратного gl_Points —
    // иначе искры выглядят как летящие квадратики
    const sc = document.createElement('canvas');
    sc.width = sc.height = 64;
    const sctx = sc.getContext('2d');
    const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
    const mat = new THREE.PointsMaterial({
      size: 0.3, vertexColors: true, transparent: true, map: new THREE.CanvasTexture(sc),
      opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  // opts: { grav, lifeMin, lifeMax, spherical, rawColors, spread }
  burst(center, colorHex, count = 24, power = 5, opts = {}) {
    _col.setHex(colorHex);
    const spread = opts.spread !== undefined ? opts.spread : 0.8;
    for (let n = 0; n < count; n++) {
      const i = this.i;
      this.i = (this.i + 1) % this.max;
      this.pos[i * 3] = center.x + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 1] = center.y + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 2] = center.z + (Math.random() - 0.5) * spread;
      if (opts.rawColors) {
        this.col[i * 3] = _col.r; this.col[i * 3 + 1] = _col.g; this.col[i * 3 + 2] = _col.b;
      } else {
        this.col[i * 3] = Math.min(1, _col.r + 0.35);
        this.col[i * 3 + 1] = _col.g * 0.7;
        this.col[i * 3 + 2] = _col.b * 0.4;
      }
      if (opts.spherical) {
        // равномерный шар направлений — для искр разлетающихся во все стороны
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        const sp = power * (0.35 + Math.random() * 0.85);
        this.vel[i].set(
          Math.sin(ph) * Math.cos(th) * sp,
          Math.cos(ph) * sp,
          Math.sin(ph) * Math.sin(th) * sp
        );
      } else {
        this.vel[i].set(
          (Math.random() - 0.5) * power * 2,
          Math.random() * power,
          (Math.random() - 0.5) * power * 2
        );
      }
      this.grav[i] = opts.grav !== undefined ? opts.grav : 1;
      const lifeMin = opts.lifeMin !== undefined ? opts.lifeMin : 0.5;
      const lifeMax = opts.lifeMax !== undefined ? opts.lifeMax : 1.3;
      this.life[i] = lifeMin + Math.random() * (lifeMax - lifeMin);
    }
    this._colDirty = true;
  }

  // Электрические искры при разбитии лампы: ярко, быстро, во все стороны,
  // почти без гравитации и с короткой жизнью
  sparks(center, big = true) {
    const n = big ? 42 : 20;
    this.burst(center, 0xfff2b0, n, big ? 7.5 : 5, {
      grav: 0.35, lifeMin: 0.18, lifeMax: 0.65, spherical: true, rawColors: true, spread: 0.5,
    });
    this.burst(center, 0x7fd4ff, Math.round(n * 0.7), big ? 9 : 6, {
      grav: 0.25, lifeMin: 0.12, lifeMax: 0.5, spherical: true, rawColors: true, spread: 0.4,
    });
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -1000; continue; }
      this.vel[i].y -= 16 * this.grav[i] * dt;
      this.vel[i].multiplyScalar(1 - Math.min(1, 1.4 * this.grav[i] * dt * 0.35));
      this.pos[i * 3] += this.vel[i].x * dt;
      this.pos[i * 3 + 1] += this.vel[i].y * dt;
      this.pos[i * 3 + 2] += this.vel[i].z * dt;
    }
    // груз на GPU только когда частицы реально двигались/рождались,
    // а не каждый кадр вхолостую
    if (any) this.points.geometry.attributes.position.needsUpdate = true;
    if (this._colDirty) {
      this.points.geometry.attributes.color.needsUpdate = true;
      this._colDirty = false;
    }
  }

  clear() {
    for (let i = 0; i < this.max; i++) { this.life[i] = 0; this.pos[i * 3 + 1] = -1000; }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// Ломаные электрические дуги при разбитии лампы: несколько зигзагов из центра,
// перегенерируются каждые ~45 мс, пока не погаснут
class ElectricArcs {
  constructor(scene, max = 6) {
    this.arcs = [];
    this.branches = 5;
    this.points = 5; // точек на ветке
    for (let i = 0; i < max; i++) {
      const segCount = this.branches * (this.points - 1);
      const pos = new Float32Array(segCount * 2 * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xaee9ff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const line = new THREE.LineSegments(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      this.arcs.push({ line, geo, mat, life: 0, maxLife: 1, center: new THREE.Vector3(), jitterT: 0 });
    }
  }

  spawn(center, big = true) {
    let arc = this.arcs.find((a) => a.life <= 0) || this.arcs[0];
    arc.center.copy(center);
    arc.maxLife = big ? 0.5 : 0.28;
    arc.life = arc.maxLife;
    arc.jitterT = 0;
    arc.line.visible = true;
    this._regenerate(arc, big);
  }

  _regenerate(arc, big = true) {
    const attr = arc.geo.getAttribute('position');
    const arr = attr.array;
    let w = 0;
    const dir = new THREE.Vector3();
    const pt = new THREE.Vector3();
    const prev = new THREE.Vector3();
    for (let b = 0; b < this.branches; b++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      dir.set(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
      pt.copy(arc.center);
      for (let p = 1; p < this.points; p++) {
        prev.copy(pt);
        // ломаная: каждый шаг отклоняем направление случайно
        dir.x += (Math.random() - 0.5) * 1.1;
        dir.y += (Math.random() - 0.5) * 1.1;
        dir.z += (Math.random() - 0.5) * 1.1;
        dir.normalize();
        const step = (big ? 0.26 : 0.17) * (0.6 + Math.random() * 0.8);
        pt.addScaledVector(dir, step);
        arr[w++] = prev.x; arr[w++] = prev.y; arr[w++] = prev.z;
        arr[w++] = pt.x; arr[w++] = pt.y; arr[w++] = pt.z;
      }
    }
    attr.needsUpdate = true;
  }

  update(dt) {
    for (const arc of this.arcs) {
      if (arc.life <= 0) continue;
      arc.life -= dt;
      if (arc.life <= 0) { arc.line.visible = false; arc.mat.opacity = 0; continue; }
      arc.jitterT -= dt;
      if (arc.jitterT <= 0) { this._regenerate(arc); arc.jitterT = 0.045; }
      arc.mat.opacity = (0.45 + Math.random() * 0.55) * Math.min(1, arc.life / arc.maxLife + 0.25);
    }
  }

  clear() {
    for (const arc of this.arcs) { arc.life = 0; arc.line.visible = false; arc.mat.opacity = 0; }
  }
}

class SoundFX {
  constructor() {
    this.ctx = null;
    this.noise = null;
    this._lastElectric = 0;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  _noise(dur, gain, freq, type = 'lowpass', offset = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + offset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.15), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur);
  }

  _tone(freq, dur, gain, endFreq) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(endFreq || freq * 0.4, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur);
  }

  // Разбитая лампа: «бззз» — пила на ~110 Гц с быстрой амплитудной модуляцией,
  // треск искр и звон разбитого стекла в начале. intensity — 0..1 (громкость по расстоянию)
  electric(intensity = 1) {
    this.ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastElectric < 0.09) return; // взрыв снёс много ламп сразу — не складываем громкость в кашу
    this._lastElectric = now;
    const vol = Math.max(0.06, Math.min(1, intensity));
    const t = now;

    // стекло лампы в начале
    this._noise(0.16, 0.18 * vol, 4200, 'highpass');
    this._tone(1900, 0.13, 0.08 * vol, 500);

    // гудение сети: две пилы + тремоло ~27 Гц
    const dur = 0.65;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    g.connect(this.ctx.destination);

    const lfo = this.ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(27, t);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(0.07 * vol, t);
    lfoGain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    lfo.connect(lfoGain).connect(g.gain);
    lfo.start(t); lfo.stop(t + dur);

    for (const [freq, detune] of [[110, 0], [117, 6], [55, -4]]) {
      const o = this.ctx.createOscillator();
      o.type = freq < 100 ? 'square' : 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.45, t + dur);
      o.detune.setValueAtTime(detune, t);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(freq < 100 ? 0.5 : 0.32, t);
      o.connect(og).connect(g);
      o.start(t); o.stop(t + dur);
    }

    // треск искр поверх гудения
    const cracks = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < cracks; i++) {
      this._noise(0.03 + Math.random() * 0.05, (0.1 + Math.random() * 0.14) * vol,
        2800 + Math.random() * 2500, 'highpass', Math.random() * 0.45);
    }
  }

  // Глухой удар об землю (падение постройки в 3-м мире), v — 0..1
  thud(v = 0.5) {
    this.ensure();
    if (!this.ctx) return;
    const vol = Math.max(0.05, Math.min(1, v));
    this._noise(0.28, 0.4 * vol, 420);
    this._tone(85, 0.3, 0.42 * vol, 38);
    this._noise(0.12, 0.18 * vol, 1800, 'bandpass');
  }

  // Свист взмаха кувалды (до удара)
  swing() {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.4, t);
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(1900, t + 0.13);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 0.22);
  }

  explosion(big) {
    this.ensure();
    this._noise(big ? 1.0 : 0.55, big ? 0.85 : 0.5, big ? 1400 : 900);
    this._tone(big ? 90 : 130, big ? 0.7 : 0.4, big ? 0.5 : 0.3, 35);
  }
  hit() { this.ensure(); this._noise(0.16, 0.32, 700); this._tone(180, 0.12, 0.2, 80); }
  shot() { this.ensure(); this._noise(0.1, 0.22, 2600, 'highpass'); this._tone(640, 0.09, 0.14, 220); }
  rocket() { this.ensure(); this._noise(0.45, 0.5, 1800, 'bandpass'); this._tone(200, 0.4, 0.22, 650); }
  place() { this.ensure(); this._tone(520, 0.12, 0.16, 780); }
}
