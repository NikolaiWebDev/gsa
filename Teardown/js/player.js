/* ============================================================
   player.js — управление от первого лица и столкновения с кубами
   ============================================================ */

class FirstPersonController {
  constructor(camera, world, start) {
    this.camera = camera;
    this.world = world;
    this.start = start.clone();

    this.pos = start.clone();       // положение «ног»
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.eye = 1.62;
    this.height = 1.8;
    this.radius = 0.28;

    this.grounded = false;
    this.sprint = false;
    this.boost = false;               // Shift в полёте — ускорение
    this.fly = false;                 // режим полёта (двойной Space)
    this._lastSpace = 0;
    this.keys = {};
    this.touchMove = null;   // {x: стрейф -1..1, z: вперёд -1..1} от сенсорного стика
    this.touchBoost = false;
    this.shake = 0;
    this._shakeVec = new THREE.Vector3();
    // переиспользуемые временные векторы — без аллокаций на каждый кадр
    this._f = new THREE.Vector3();
    this._r = new THREE.Vector3();
    this._old = new THREE.Vector3();
    this._step = new THREE.Vector3();
    this._probe = new THREE.Vector3();

    camera.rotation.order = 'YXZ';
    this.updateCamera();
  }

  reset() {
    this.pos.copy(this.start);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.shake = 0;
    this.fly = false;
    this.boost = false;
    this.touchMove = null;
    this.touchBoost = false;
    this._lastSpace = 0;
    this.keys = {};
    this.updateCamera();
  }

  // Возвращает true/false при переключении полёта, null при обычном нажатии
  tapSpace(now) {
    if (now - this._lastSpace < 330) {
      this.fly = !this.fly;
      this.vel.y = 0;
      this._lastSpace = 0;
      return this.fly;
    }
    this._lastSpace = now;
    return null;
  }

  onMouseMove(dx, dy) {
    this.yaw -= dx * 0.0022;
    this.pitch -= dy * 0.0022;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
  }

  forward(out) {
    out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    return out;
  }

  right(out) {
    out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    return out;
  }

  direction(out) {
    out.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    return out.normalize();
  }

  collides(p) {
    const w = this.world;
    const r = this.radius;
    const x0 = Math.floor(p.x - r), x1 = Math.floor(p.x + r);
    const y0 = Math.floor(p.y + 0.02), y1 = Math.floor(p.y + this.height - 0.01);
    const z0 = Math.floor(p.z - r), z1 = Math.floor(p.z + r);
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++)
          if (w.isSolid(x, y, z)) return true;
    return false;
  }

  update(dt) {
    const k = this.keys;
    // Стик, выжатый до упора, = бег на земле и ускорение в полёте
    const touchMag = this.touchMove ? Math.hypot(this.touchMove.x, this.touchMove.z) : 0;
    this.touchBoost = touchMag >= 0.92;
    // В полёте Shift — ускорение (boost), а не снижение.
    this.boost = this.fly && (!!(k['ShiftLeft'] || k['ShiftRight']) || this.touchBoost);
    const flySpeed = this.boost ? 24 : 10;
    const speed = this.fly ? flySpeed : ((this.sprint || this.touchBoost) ? 9.5 : 5.4);
    const accel = this.fly ? (this.boost ? 8 : 12) : (this.grounded ? 22 : 7);

    const f = this.forward(this._f);
    const r = this.right(this._r);
    let ix = 0, iz = 0;
    if (k['KeyW']) iz += 1;
    if (k['KeyS']) iz -= 1;
    if (k['KeyD']) ix += 1;
    if (k['KeyA']) ix -= 1;
    // Сенсорный стик (телефон): аналоговая величина, x — стрейф, z — вперёд.
    // Отклонение на половину = половина скорости; до упора = бег/ускорение полёта.
    if (this.touchMove) { ix += this.touchMove.x; iz += this.touchMove.z; }
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }

    const targetX = (f.x * iz + r.x * ix) * speed;
    const targetZ = (f.z * iz + r.z * ix) * speed;
    this.vel.x += (targetX - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (targetZ - this.vel.z) * Math.min(1, accel * dt);

    if (this.fly) {
      // Space — вверх, Ctrl — вниз, Shift — ускорение полёта
      let vy = 0;
      if (k['Space']) vy += 1;
      if (k['ControlLeft'] || k['ControlRight']) vy -= 1;
      const vyTarget = vy * (this.boost ? 14 : 9);
      this.vel.y += (vyTarget - this.vel.y) * Math.min(1, 10 * dt);
      this.grounded = false;
    } else {
      if (k['Space'] && this.grounded) {
        this.vel.y = 7.6;
        this.grounded = false;
      }
      this.vel.y -= 22 * dt;
      if (this.vel.y < -30) this.vel.y = -30;
    }

    // движение по осям с простым шагом вверх
    const old = this._old.copy(this.pos);
    for (const axis of ['x', 'y', 'z']) {
      this.pos[axis] += this.vel[axis] * dt;
      if (!this.collides(this.pos)) continue;

      if (axis !== 'y' && this.grounded && !this.fly) {
        const step = this._step.copy(this.pos);
        step.y = old.y + 1.02;
        if (!this.collides(step)) { this.pos.copy(step); continue; }
      }
      this.pos[axis] = old[axis];
      if (axis === 'y') {
        if (this.vel.y < 0) this.grounded = true;
        this.vel.y = 0;
      } else {
        this.vel[axis] = 0;
      }
    }

    // не провалиться сквозь мир
    if (this.pos.y < 5) { this.pos.y = 5; this.vel.y = 0; this.grounded = true; }

    // проверка опоры
    const probe = this._probe.copy(this.pos);
    probe.y -= 0.08;
    this.grounded = this.fly ? false : this.collides(probe);

    this.updateCamera();
  }

  updateCamera() {
    this.camera.position.set(this.pos.x, this.pos.y + this.eye, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    if (this.shake > 0.001) {
      const s = this.shake;
      this._shakeVec.set(
        (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * s
      );
      this.camera.position.add(this._shakeVec);
      this.shake *= 0.86;
    } else this.shake = 0;
  }

  addShake(v) { this.shake = Math.min(1.2, this.shake + v); }
}
