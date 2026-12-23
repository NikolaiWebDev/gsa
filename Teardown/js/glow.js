/* ============================================================
   glow.js — ореолы вокруг светящихся блоков и точечные источники
   - спрайты отбираются детерминированно (хэш координат), а не Math.random():
     раньше при каждой перестройке случайный поднабор ореолов исчезал/появлялся;
   - источники света — фиксированный пул, который переставляется к ближайшим
     к игроку лампам, а не равномерно «где-то по миру» и не пересоздаётся
     (пересоздание PointLight меняет шейдер и даёт хичи).
   ============================================================ */

const GLOW_MAX_SPRITES = 180;
const GLOW_MAX_LIGHTS = 10;

function glowHash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h >>> 0) % 10000) / 10000;
}

class GlowSystem {
  constructor(scene, spriteTexture) {
    this.scene = scene;
    this.texture = spriteTexture;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sprites = [];
    this.spriteMats = new Map(); // color -> общий материал на всех спрайтов цвета
    this.candidates = [];       // сильные источники света: {x,y,z,color,warm}
    this.night = false;
    this.dirty = true;
    this.t = 0;
    this.cooldown = 0;
    this.lightTimer = 0;
    this.maxSprites = GLOW_MAX_SPRITES;
    this.maxLights = GLOW_MAX_LIGHTS;

    this.lights = [];
    for (let i = 0; i < GLOW_MAX_LIGHTS; i++) {
      const l = new THREE.PointLight(0xffd28a, 0, 15, 2);
      l.userData = {
        warm: true,
        phase: Math.random() * Math.PI * 2,
        active: false,
      };
      l.position.set(0, -100, 0);
      this.scene.add(l);
      this.lights.push(l);
    }
  }

  _spriteMat(color, night) {
    const key = color + (night ? ':n' : ':d');
    let m = this.spriteMats.get(key);
    if (!m) {
      m = new THREE.SpriteMaterial({
        map: this.texture,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: night ? 0.72 : 0.34,
      });
      this.spriteMats.set(key, m);
    }
    return m;
  }

  clear() {
    for (const s of this.sprites) this.group.remove(s);
    this.sprites.length = 0;
    for (const m of this.spriteMats.values()) m.dispose();
    this.spriteMats.clear();
    for (const l of this.lights) { l.intensity = 0; l.userData.active = false; l.position.set(0, -100, 0); }
    this.candidates = [];
  }

  rebuild(world) {
    // старые спрайты долой, пул источников сохраняем
    for (const s of this.sprites) this.group.remove(s);
    this.sprites.length = 0;
    for (const m of this.spriteMats.values()) m.dispose();
    this.spriteMats.clear();

    const found = [];
    // Прямой проход по data[] (порядок y→z→x совпадает с индексацией мира):
    // без 60k вызовов get() с проверками границ на каждую перестройку.
    const data = world.data;
    let idx = 0;
    for (let y = 0; y < world.sy; y++) {
      for (let z = 0; z < world.sz; z++) {
        for (let x = 0; x < world.sx; x++) {
          const m = data[idx++];
          if (m === MAT.EMPTY) continue;
          const info = MAT_INFO[m];
          if (!info || !info.glow) continue;
          // Центр ореола — в центре блока, а не у грани: билборд, плоскость которого
          // проходит через грань куба, пересекает её по диагонали и даёт видимый
          // треугольный клин поверх текстуры лампы. Через центр плоскость спрайта
          // режется только по силуэту блока — ореол выглядит естественно.
          let open = false;
          for (const [dx, dy, dz] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) {
            if (!world.isSolid(x + dx, y + dy, z + dz)) { open = true; break; }
          }
          if (!open) continue; // полностью окружён — свет снаружи всё равно не виден
          found.push({
            x: x + 0.5, y: y + 0.5, z: z + 0.5,
            color: info.color,
            warm: info.warm === true,
            strong: info.glow >= 0.9,
            hash: glowHash(x, y, z),
          });
        }
      }
    }

    // Кандидаты в настоящие источники света (только сильные)
    this.candidates = found.filter((e) => e.strong);

    // Детерминированный отбор спрайтов с лимитом: сначала все сильные,
    // потом слабые по хэшу. При разрушении одного блока набор почти не меняется.
    const strong = found.filter((e) => e.strong).sort((a, b) => a.hash - b.hash);
    const weak = found.filter((e) => !e.strong).sort((a, b) => a.hash - b.hash);
    const chosen = strong.concat(weak).slice(0, this.maxSprites);

    for (const e of chosen) {
      const s = new THREE.Sprite(this._spriteMat(e.color, this.night));
      s.position.set(e.x, e.y, e.z);
      const base = e.warm ? 1.9 : (e.strong ? 1.6 : 1.15);
      s.scale.setScalar(base * (this.night ? 1.3 : 1));
      s.userData.base = base;
      s.userData.warm = e.warm;
      s.userData.strong = e.strong;
      s.userData.colorHex = e.color;
      this.group.add(s);
      this.sprites.push(s);
    }
    this.dirty = false;
    this.lightTimer = 0; // переставить свет сразу при следующей проверке
  }

  // Адаптивное качество: сколько источников реально участвует в шейдере.
  // Выключенные полностью убираются из сцены (visible=false), а не просто intensity=0.
  setMaxLights(n) {
    this.maxLights = Math.max(0, Math.min(GLOW_MAX_LIGHTS, n));
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      const on = i < this.maxLights;
      l.visible = on;
      if (!on) { l.intensity = 0; l.userData.active = false; }
    }
    this.lightTimer = 0;
  }

  // Поставить пул источников света на ближайшие к игроку лампы
  _assignLights(playerPos) {
    const cands = this.candidates;
    if (!playerPos || !cands.length) {
      for (const l of this.lights) { l.intensity = 0; l.userData.active = false; }
      return;
    }
    const sorted = cands.slice().sort((a, b) => {
      const da = (a.x - playerPos.x) ** 2 + (a.y - playerPos.y) ** 2 + (a.z - playerPos.z) ** 2;
      const db = (b.x - playerPos.x) ** 2 + (b.y - playerPos.y) ** 2 + (b.z - playerPos.z) ** 2;
      return da - db;
    });
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      if (i >= this.maxLights) { l.intensity = 0; l.userData.active = false; continue; }
      const e = sorted[i];
      if (!e) { l.intensity = 0; l.userData.active = false; l.position.set(0, -100, 0); continue; }
      l.position.set(e.x, e.y, e.z);
      l.color.setHex(e.color);
      l.distance = e.warm ? 16 : 12;
      l.userData.warm = e.warm;
      l.userData.active = true;
    }
  }

  setNight(night) {
    this.night = night;
    for (const m of this.spriteMats.values()) m.opacity = night ? 0.72 : 0.34;
    for (const s of this.sprites) {
      // материал общий на цвет — просто перевесить спрайт на ночной вариант
      s.material = this._spriteMat(s.userData.colorHex, night);
      s.scale.setScalar(s.userData.base * (night ? 1.3 : 1));
    }
  }

  update(dt, world, playerPos) {
    this.t += dt;
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.dirty && this.cooldown <= 0) {
      this.rebuild(world);
      this.cooldown = 0.25;
    }
    // переставляем источники к игроку не каждый кадр, а ~4 раза в секунду
    this.lightTimer -= dt;
    if (this.lightTimer <= 0) {
      this._assignLights(playerPos || null);
      this.lightTimer = 0.25;
    }
    for (const l of this.lights) {
      if (!l.userData.active) continue;
      const base = this.night ? (l.userData.warm ? 13 : 10) : (l.userData.warm ? 5 : 3.5);
      // у каждой лампы своё мерцание, а не синхронное у всех сразу
      const p = l.userData.phase;
      const flicker = 1 + Math.sin(this.t * 9.1 + p) * 0.045 + Math.sin(this.t * 23.7 + p * 2.3) * 0.03;
      l.intensity = base * flicker;
    }
  }
}
