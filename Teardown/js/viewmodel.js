/* ============================================================
   viewmodel.js — предметы в руках от первого лица
   Рендерится отдельной сценой поверх основного кадра,
   поэтому оружие никогда не протыкает стены и не обрезается.

   Ключевое устройство: у каждой модели есть pivot в точке хвата,
   анимации крутятся вокруг него. Руки не моделируются (предметы парят,
   как в Minecraft). Голова кувалды повёрнута в плоскость взмаха, поэтому
   удар приходится торцом головы, а не длинной гранью плашмя. Взмах кувалды
   анимируется ключевыми кадрами: замах назад -> резкий удар вперёд ->
   доводка и возврат (а не туда-сюда по одному синусу).
   ============================================================ */

// Ключевые кадры анимаций: t — доля длительности, rx/ry/rz — повороты pivot,
// px/py/pz — смещения pivot. Между кадрами плавная интерполяция.
const VM_ANIMS = {
  swing: [
    { t: 0.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
    { t: 0.30, rx: 0.55, ry: 0.10, rz: -0.16, px: 0.01, py: 0.05, pz: 0.05 },   // замах назад за плечо
    { t: 0.48, rx: -1.30, ry: -0.22, rz: 0.38, px: 0.02, py: -0.07, pz: -0.13 }, // УДАР вперёд-вниз
    { t: 0.62, rx: -1.02, ry: -0.16, rz: 0.28, px: 0.01, py: -0.04, pz: -0.09 }, // доводка
    { t: 0.80, rx: -0.22, ry: -0.04, rz: 0.07, px: 0, py: -0.01, pz: -0.02 },
    { t: 1.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
  ],
  throw: [
    { t: 0.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
    { t: 0.32, rx: 0.38, ry: 0, rz: 0.06, px: 0, py: -0.05, pz: 0.05 },
    { t: 0.55, rx: -0.62, ry: -0.06, rz: -0.06, px: 0.01, py: 0.10, pz: -0.11 },
    { t: 1.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
  ],
  shoot: [
    { t: 0.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
    { t: 0.16, rx: 0.14, ry: 0, rz: 0.02, px: 0, py: 0.012, pz: 0.085 },
    { t: 0.45, rx: 0.04, ry: 0, rz: 0, px: 0, py: 0.004, pz: 0.03 },
    { t: 1.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
  ],
  rocket: [
    { t: 0.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
    { t: 0.14, rx: 0.20, ry: 0, rz: 0.03, px: 0, py: 0.02, pz: 0.15 },
    { t: 0.5, rx: 0.06, ry: 0, rz: 0, px: 0, py: 0.006, pz: 0.05 },
    { t: 1.0, rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 },
  ],
};
const SWING_IMPACT = 0.48; // доля анимации взмаха, когда молоток достигает цели

class Viewmodel {
  constructor(aspect) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.01, 20);
    this.resize(aspect);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(1.5, 2.5, 3);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fb4ff, 1.0);
    rim.position.set(-2.5, 0.6, -1.5);
    this.scene.add(rim);
    const bounce = new THREE.DirectionalLight(0xffd9ae, 0.45);
    bounce.position.set(0.4, -2, 1.2);
    this.scene.add(bounce);

    this.flashTip = null;    // вспышка выстрела плазмореза
    this.glowTipMat = null;  // светящаяся кромка излучателя (пульсирует)
    this.bombSpark = null;   // искра на фитиле бомбы

    this.models = [this.makeHammer(), this.makeBomb(), this.makeCutter(), this.makeRocket()];
    for (const m of this.models) { m.visible = false; this.scene.add(m); }

    this.active = 0;
    this.models[0].visible = true;
    this.t = 0;
    this.anim = 0;
    this.animDur = 0;
    this.animKind = '';
  }

  /* --- материалы и примитивы --- */
  mat(color, rough = 0.65, metal = 0.05) {
    return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  }
  glowMat(color, intensity = 1.4) {
    return new THREE.MeshStandardMaterial({
      color: 0x101418, emissive: color, emissiveIntensity: intensity, roughness: 0.4,
    });
  }
  basic(color) { return new THREE.MeshBasicMaterial({ color }); }

  box(parent, w, h, d, x, y, z, m, rx = 0, ry = 0, rz = 0) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    parent.add(o); return o;
  }
  cyl(parent, rTop, rBot, len, x, y, z, m, rx = 0, ry = 0, rz = 0, seg = 16) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, seg), m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    parent.add(o); return o;
  }
  sph(parent, r, x, y, z, m, sx = 1, sy = 1, sz = 1) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), m);
    o.position.set(x, y, z); o.scale.set(sx, sy, sz);
    parent.add(o); return o;
  }
  torus(parent, R, tube, x, y, z, m, rx = 0, ry = 0, rz = 0) {
    const o = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 10, 24), m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    parent.add(o); return o;
  }
  finishModel(root, pivot, scale = 1) {
    root.add(pivot);
    root.scale.setScalar(scale);
    root.userData.pivot = pivot;
    root.userData.base = { pos: root.position.clone(), rot: root.rotation.clone() };
    return root;
  }

  /* --- кувалда: pivot в точке хвата, голова молотка сверху --- */
  makeHammer() {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    const wood = this.mat(0x9a6635, 0.72, 0);
    const leather = this.mat(0x4a3421, 0.88, 0);
    const steel = this.mat(0xaeb9c2, 0.38, 0.85);
    const steelLight = this.mat(0xccd6df, 0.32, 0.55);
    const steelDark = this.mat(0x59636c, 0.48, 0.8);

    // рукоять: от набалдашника внизу (y=-0.13) до головы (y=0.51)
    this.cyl(pivot, 0.023, 0.029, 0.64, 0, 0.19, 0, wood, 0, 0, 0, 12);
    // кожаная обмотка хвата
    this.cyl(pivot, 0.0335, 0.0335, 0.19, 0, 0, 0, leather, 0, 0, 0, 12);
    for (const y of [-0.07, -0.035, 0, 0.035, 0.07]) {
      this.torus(pivot, 0.034, 0.0055, 0, y, 0, this.mat(0x33241a, 0.9, 0), Math.PI / 2);
    }
    // набалдашник
    this.cyl(pivot, 0.032, 0.03, 0.035, 0, -0.125, 0, steelDark, 0, 0, 0, 12);
    this.sph(pivot, 0.026, 0, -0.148, 0, steel, 1, 0.62, 1);

    // Голова молотка повёрнута на 90° вокруг рукояти: её длинная ось лежит
    // В плоскости взмаха (вперёд-назад), а не поперёк. Поэтому при ударе
    // по цели/земле бьёт торец головы (маленькая площадь), а не длинная
    // боковая грань плашмя — как раньше («------» вместо «--»).
    const head = new THREE.Group();
    head.position.set(0, 0.47, 0);
    head.rotation.y = Math.PI / 2;
    pivot.add(head);
    this.box(head, 0.30, 0.115, 0.115, 0, 0, 0, steel);
    // боевые поверхности чуть шире и светлее (ступеньки «фаски»)
    this.box(head, 0.04, 0.132, 0.132, -0.16, 0, 0, steelLight);
    this.box(head, 0.04, 0.132, 0.132, 0.16, 0, 0, steelLight);
    this.box(head, 0.02, 0.104, 0.104, -0.189, 0, 0, this.mat(0xdfe8ef, 0.22, 0.55));
    this.box(head, 0.02, 0.104, 0.104, 0.189, 0, 0, this.mat(0xdfe8ef, 0.22, 0.55));
    // центральная втулка, через которую проходит рукоять
    this.box(head, 0.10, 0.136, 0.136, 0, 0, 0, steelDark);
    // болты сквозь голову
    for (const bx of [-0.09, 0.09]) {
      this.cyl(head, 0.013, 0.013, 0.165, bx, 0, 0, steelDark, Math.PI / 2, 0, 0, 10);
    }

    // поза: рукоять диагональю вверх-вправо. Yaw всего +0.15 — голова почти
    // торцом по лучу зрения («--», удар маленьким торцом), только чуть-чуть
    // довёрнута носиком к центру экрана, а не от центра. Сильный yaw нельзя:
    // тогда голова разворачивается планкой поперёк («-----») и бьёт плашмя.
    root.position.set(0.32, -0.34, -0.82);
    root.rotation.set(-0.42, 0.15, -0.30);
    return this.finishModel(root, pivot, 0.9);
  }

  /* --- бомба: pivot под сферой --- */
  makeBomb() {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    const body = this.mat(0x32373f, 0.42, 0.35);
    const red = this.mat(0xc23b2c, 0.5, 0.1);
    const steelDark = this.mat(0x59636c, 0.45, 0.8);

    this.sph(pivot, 0.115, 0, 0.15, 0, body);
    this.torus(pivot, 0.114, 0.014, 0, 0.15, 0, red, Math.PI / 2);
    // крышка с насечками-кольцами
    this.cyl(pivot, 0.041, 0.049, 0.045, 0, 0.265, 0, steelDark, 0, 0, 0, 14);
    this.torus(pivot, 0.045, 0.007, 0, 0.252, 0, this.mat(0xb9c4cd, 0.35, 0.85), Math.PI / 2);
    this.torus(pivot, 0.043, 0.007, 0, 0.278, 0, this.mat(0xb9c4cd, 0.35, 0.85), Math.PI / 2);
    // изогнутый фитиль
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.015, 0.285, 0),
      new THREE.Vector3(0.055, 0.34, 0.01),
      new THREE.Vector3(0.10, 0.35, 0.03),
      new THREE.Vector3(0.12, 0.305, 0.05),
    ]);
    const fuse = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.009, 6), this.mat(0xcbb27f, 0.9, 0));
    pivot.add(fuse);
    this.bombSpark = this.sph(pivot, 0.0105, 0.122, 0.302, 0.052, this.basic(0xffa030));
    // табличка спереди, ниже красного пояса
    this.box(pivot, 0.072, 0.046, 0.014, 0, 0.095, 0.102, this.mat(0xe6e2d4, 0.7, 0), -0.35);
    this.box(pivot, 0.052, 0.016, 0.016, 0, 0.102, 0.107, red, -0.35);

    root.position.set(0.34, -0.32, -0.74);
    root.rotation.set(-0.35, -0.15, 0.12);
    return this.finishModel(root, pivot, 0.95);
  }

  /* --- плазморез: pivot в рукояти, ствол вперёд (-Z) --- */
  makeCutter() {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    const gunmetal = this.mat(0x5a6875, 0.48, 0.25);
    const dark = this.mat(0x323c44, 0.7, 0.15);
    const steel = this.mat(0xaebbc6, 0.34, 0.55);
    const steelDark = this.mat(0x6d7984, 0.5, 0.5);

    this.box(pivot, 0.125, 0.135, 0.36, 0, 0.07, -0.02, gunmetal);
    this.box(pivot, 0.09, 0.05, 0.28, 0, 0.155, -0.04, dark);
    // ствол и кожух с кольцами
    this.cyl(pivot, 0.034, 0.04, 0.24, 0, 0.08, -0.30, steel, Math.PI / 2, 0, 0, 14);
    this.cyl(pivot, 0.052, 0.052, 0.15, 0, 0.08, -0.26, dark, Math.PI / 2, 0, 0, 14);
    for (const z of [-0.205, -0.26, -0.315]) {
      this.torus(pivot, 0.053, 0.008, 0, 0.08, z, steelDark);
    }
    // излучатель: светящаяся кромка + вспышка при выстреле
    this.cyl(pivot, 0.027, 0.032, 0.06, 0, 0.08, -0.445, steel, Math.PI / 2, 0, 0, 12);
    this.glowTipMat = this.glowMat(0x6ff0ff, 1.3);
    this.cyl(pivot, 0.018, 0.018, 0.014, 0, 0.08, -0.478, this.glowTipMat, Math.PI / 2, 0, 0, 12);
    this.flashTip = this.sph(pivot, 0.05, 0, 0.08, -0.52, this.basic(0xaef4ff));
    this.flashTip.visible = false;
    // рёбра охлаждения сверху
    for (let i = 0; i < 4; i++) {
      this.box(pivot, 0.15, 0.016, 0.045, 0, 0.148, -0.14 - i * 0.055, steelDark);
    }
    // боковая энергетическая ячейка: светящийся цилиндр в стальных кольцах
    const cellY = 0.07;
    this.cyl(pivot, 0.031, 0.031, 0.20, 0.083, cellY, -0.02, this.glowMat(0x35c8e8, 1.1), Math.PI / 2, 0, 0, 12);
    for (const z of [-0.1, -0.02, 0.06]) {
      this.torus(pivot, 0.034, 0.008, 0.083, cellY, z, steelDark);
    }
    // вентиляция на левой стороне
    for (let i = 0; i < 3; i++) {
      this.box(pivot, 0.012, 0.018, 0.09, -0.066, 0.045 + i * 0.032, -0.05, dark);
    }
    // целик с светящейся точкой
    this.box(pivot, 0.024, 0.055, 0.028, 0, 0.20, -0.24, dark);
    this.sph(pivot, 0.0105, 0, 0.222, -0.24, this.basic(0x7dffb0));

    // рукоять под углом
    this.box(pivot, 0.075, 0.19, 0.105, 0, -0.07, 0.10, dark, 0.28);
    this.box(pivot, 0.085, 0.03, 0.115, 0, -0.168, 0.125, steelDark, 0.28);
    // спусковая скоба и крючок
    this.torus(pivot, 0.046, 0.009, 0, -0.015, 0.015, steelDark, 0, Math.PI / 2, 0);
    this.box(pivot, 0.014, 0.045, 0.02, 0, -0.005, 0.045, steelDark, 0.3);

    root.position.set(0.19, -0.23, -0.76);
    root.rotation.set(-0.05, 0.10, 0.03);
    return this.finishModel(root, pivot, 0.95);
  }

  /* --- ракетница: pivot в задней рукояти, труба вперёд --- */
  makeRocket() {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    const olive = this.mat(0x5c6e58, 0.5, 0.18);
    const dark = this.mat(0x2f362c, 0.75, 0.12);
    const steelDark = this.mat(0x6d7984, 0.5, 0.5);
    const steel = this.mat(0xaeb9c2, 0.38, 0.5);

    // труба с раструбом у дула (Cylinder повёрнут на 90°: +Y смотрит назад, к стрелку)
    this.cyl(pivot, 0.078, 0.078, 0.88, 0, 0.03, -0.20, olive, Math.PI / 2, 0, 0, 18);
    this.cyl(pivot, 0.079, 0.099, 0.17, 0, 0.03, -0.70, this.mat(0x4c5e4a, 0.5, 0.18), Math.PI / 2, 0, 0, 18);
    this.torus(pivot, 0.098, 0.013, 0, 0.03, -0.782, steelDark);
    // кольца по трубе
    for (const z of [-0.45, -0.15, 0.15]) {
      this.torus(pivot, 0.082, 0.010, 0, 0.03, z, dark);
    }
    // задняя крышка
    this.cyl(pivot, 0.086, 0.08, 0.08, 0, 0.03, 0.265, dark, Math.PI / 2, 0, 0, 16);
    // заряженная ракета торчит из дула
    const loaded = new THREE.Group();
    const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.20, 12), this.mat(0xe8e2cc, 0.45, 0.1));
    rBody.rotation.x = Math.PI / 2; rBody.position.z = -0.80;
    loaded.add(rBody);
    const rNose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 12), this.mat(0xc23b2c, 0.45, 0.1));
    rNose.rotation.x = -Math.PI / 2; rNose.position.z = -0.955;
    loaded.add(rNose);
    loaded.position.y = 0.03;
    pivot.add(loaded);
    this.rocketTip = loaded;

    // верхняя планка и кольцевой прицел с точкой
    this.box(pivot, 0.032, 0.028, 0.5, 0, 0.122, -0.2, dark);
    this.box(pivot, 0.026, 0.05, 0.03, 0, 0.165, -0.32, dark);
    this.torus(pivot, 0.036, 0.008, 0, 0.205, -0.34, steelDark);
    this.sph(pivot, 0.010, 0, 0.205, -0.34, this.basic(0x7dffb0));

    // рукояти: задняя и передняя упорная
    this.box(pivot, 0.07, 0.17, 0.09, 0, -0.10, 0.14, dark, 0.15);
    this.box(pivot, 0.06, 0.13, 0.075, 0, -0.105, -0.30, dark, -0.18);
    this.box(pivot, 0.09, 0.025, 0.10, 0, -0.182, 0.155, steelDark, 0.15);

    root.position.set(0.25, -0.22, -0.68);
    root.rotation.set(-0.03, 0.15, 0.02);
    return this.finishModel(root, pivot, 0.92);
  }

  setTool(i) {
    if (i === this.active) return;
    const oldPivot = this.models[this.active].userData.pivot;
    oldPivot.rotation.set(0, 0, 0);
    oldPivot.position.set(0, 0, 0);
    this.models[this.active].visible = false;
    this.active = i;
    this.models[i].visible = true;
    this.anim = 0;
    this.animDur = 0;
    this.animKind = '';
  }

  trigger(kind, dur = 0.35) {
    this.anim = 0;
    this.animDur = dur;
    this.animKind = kind;
  }

  // момент контакта молотка с целью (для синхронизации разрушения со взмахом)
  swingImpact(dur = 0.36) { return dur * SWING_IMPACT; }

  _evalAnim(kind, p, out) {
    const keys = VM_ANIMS[kind] || VM_ANIMS.shoot;
    let a = keys[0], b = keys[keys.length - 1];
    for (let i = 1; i < keys.length; i++) {
      if (p <= keys[i].t) { a = keys[i - 1]; b = keys[i]; break; }
    }
    const span = Math.max(1e-5, b.t - a.t);
    let u = Math.max(0, Math.min(1, (p - a.t) / span));
    u = u * u * (3 - 2 * u); // smoothstep внутри сегмента
    for (const f of ['rx', 'ry', 'rz', 'px', 'py', 'pz']) {
      out[f] = (a[f] || 0) + ((b[f] || 0) - (a[f] || 0)) * u;
    }
    return out;
  }

  update(dt, speed, grounded) {
    this.t += dt;
    if (this.animDur > 0) {
      this.anim += dt;
      if (this.anim >= this.animDur) { this.animDur = 0; this.animKind = ''; }
    }
    const p = this.animDur > 0 ? this.anim / this.animDur : 0;

    const m = this.models[this.active];
    const b = m.userData.base;
    const pivot = m.userData.pivot;
    const move = Math.min(1, speed / 6) * (grounded ? 1 : 0.4);
    const bobX = Math.cos(this.t * 4.2) * 0.009 * move;
    const bobY = (Math.sin(this.t * 8.4) * 0.012 + Math.sin(this.t * 2.1) * 0.006) * move;

    m.position.copy(b.pos);
    m.position.x += bobX;
    m.position.y += bobY;
    m.rotation.copy(b.rot);

    pivot.position.set(0, 0, 0);
    pivot.rotation.set(0, 0, 0);
    if (this.animDur > 0 && this.animKind) {
      const o = this._evalAnim(this.animKind, p, this._animOut || (this._animOut = { rx: 0, ry: 0, rz: 0, px: 0, py: 0, pz: 0 }));
      pivot.rotation.set(o.rx, o.ry, o.rz);
      pivot.position.set(o.px, o.py, o.pz);
    }
    // лёгкое «дыхание» в покое
    pivot.rotation.z += Math.sin(this.t * 1.7) * 0.008;
    pivot.rotation.x += Math.sin(this.t * 1.3 + 1.0) * 0.006;

    if (this.flashTip) {
      const shooting = this.active === 2 && this.animKind === 'shoot' && p < 0.3;
      this.flashTip.visible = shooting;
      if (shooting) this.flashTip.scale.setScalar(0.8 + Math.random() * 0.9);
    }
    if (this.glowTipMat) {
      const hot = this.active === 2 && this.animKind === 'shoot' && p < 0.4;
      this.glowTipMat.emissiveIntensity = hot ? 3.2 : 1.25 + Math.sin(this.t * 7) * 0.35;
    }
    if (this.bombSpark) {
      this.bombSpark.visible = this.active === 1;
      if (this.bombSpark.visible) {
        this.bombSpark.scale.setScalar(0.6 + Math.random() * 0.55);
        this.bombSpark.material.color.setHSL(0.07 + Math.random() * 0.04, 1, 0.5 + Math.random() * 0.2);
      }
    }
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    // Портретный телефон: горизонтальный FOV узкий, молот по правому краю
    // уезжает за кадр. Сдвигаем камеру косвенно (вправо-назад), чтобы
    // предметы оставались в кадре; на широком экране без изменений.
    if (aspect < 1) {
      this.camera.position.set(0.30 * (1 - aspect), 0, 0.35 * (1 - aspect));
    } else {
      this.camera.position.set(0, 0, 0);
    }
    this.camera.updateProjectionMatrix();
  }

  render(renderer) {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
  }
}
