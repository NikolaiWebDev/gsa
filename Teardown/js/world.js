/* ============================================================
   world.js — чистый кубический мир и генерация уровня
   ============================================================ */

const MAT = {
  EMPTY: 0,
  GRASS: 1,
  DIRT: 2,
  CONCRETE: 3,
  WOOD: 4,
  BRICK: 5,
  METAL: 6,
  GLASS: 7,
  ROOF: 8,
  BARREL: 9,   // взрывоопасная бочка
  PLASTIC: 10,
  STONE: 11,
  SAND: 12,
  PINK: 13,     // неоновый розовый
  PURPLE: 14,   // неоновый фиолетовый
  LED: 15,      // голубая подсветка
  BLACK: 16,    // чёрный пол / отделка
  LAMP: 17,     // тёплая лампа
};

// цвет, твёрдость (чем выше — тем сложнее разрушить), взрывоопасность
const MAT_INFO = {
  [MAT.GRASS]:    { color: 0x6f9e53, hardness: 0.7,  tile: 0 },
  [MAT.DIRT]:     { color: 0x8a6347, hardness: 0.6,  tile: 1 },
  [MAT.CONCRETE]: { color: 0xa9a9a2, hardness: 1.15, tile: 2 },
  [MAT.WOOD]:     { color: 0xa4713f, hardness: 0.75, tile: 3 },
  [MAT.BRICK]:    { color: 0x9c5544, hardness: 1.0,  tile: 4 },
  [MAT.METAL]:    { color: 0x87929c, hardness: 1.5,  tile: 5 },
  [MAT.GLASS]:    { color: 0x7ec8d8, hardness: 0.4,  tile: 6 },
  [MAT.ROOF]:     { color: 0x565f6b, hardness: 1.1,  tile: 7 },
  [MAT.BARREL]:   { color: 0xe0472f, hardness: 0.5,  tile: 8, explosive: true },
  [MAT.PLASTIC]:  { color: 0xd8c24a, hardness: 0.55, tile: 13 },
  [MAT.STONE]:    { color: 0x7b7d78, hardness: 1.3,  tile: 9 },
  [MAT.SAND]:     { color: 0xd9c48a, hardness: 0.55, tile: 10 },
  [MAT.PINK]:     { color: 0xff5c9d, hardness: 0.5,  tile: 11, glow: 0.45 },
  [MAT.PURPLE]:   { color: 0x9b5cff, hardness: 0.5,  tile: 11, glow: 0.45 },
  [MAT.LED]:      { color: 0x4aa8ff, hardness: 0.45, tile: 15, glow: 1 },
  [MAT.LAMP]:     { color: 0xffd28a, hardness: 0.45, tile: 14, glow: 1, warm: true },
  [MAT.BLACK]:    { color: 0x2a2d35, hardness: 0.9,  tile: 12 },
};

class VoxelWorld {
  constructor(sx, sy, sz) {
    this.sx = sx;
    this.sy = sy;
    this.sz = sz;
    this.data = new Uint8Array(sx * sy * sz);
    this.initialSolid = 0;
    this.destroyed = 0;
  }

  idx(x, y, z) {
    return x + this.sx * (z + this.sz * y);
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.sx && y >= 0 && y < this.sy && z >= 0 && z < this.sz;
  }

  get(x, y, z) {
    if (y < 0) return MAT.STONE;          // «скала» под землёй
    if (!this.inBounds(x, y, z)) return MAT.EMPTY;
    return this.data[this.idx(x, y, z)];
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== MAT.EMPTY;
  }

  set(x, y, z, m) {
    if (!this.inBounds(x, y, z)) return;
    this.data[this.idx(x, y, z)] = m;
  }

  /* --- инструменты построения --- */

  fill(x0, y0, z0, x1, y1, z1, m) {
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) this.set(x, y, z, m);
  }

  // коробка с полым внутренним пространством (дом)
  hollowBox(x0, y0, z0, x1, y1, z1, wall, floor, roof) {
    this.fill(x0, y0, z0, x1, y0, z1, floor);
    for (let y = y0 + 1; y < y1; y++) {
      this.fill(x0, y, z0, x0, y, z1, wall);
      this.fill(x1, y, z0, x1, y, z1, wall);
      this.fill(x0 + 1, y, z0, x1 - 1, y, z0, wall);
      this.fill(x0 + 1, y, z1, x1 - 1, y, z1, wall);
    }
    this.fill(x0, y1, z0, x1, y1, z1, roof);
  }

  // проём (дверь/окно)
  carve(x0, y0, z0, x1, y1, z1) {
    this.fill(x0, y0, z0, x1, y1, z1, MAT.EMPTY);
  }

  barrel(x, y, z) {
    this.set(x, y, z, MAT.BARREL);
    this.set(x, y + 1, z, MAT.BARREL);
  }

  /* --- уровни --- */

  generate(index = 0) {
    if (index === 1) this.generateMedieval();
    else this.generateYard();
  }

  finish() {
    this.initialSolid = 0;
    for (let i = 0; i < this.data.length; i++) if (this.data[i] !== MAT.EMPTY) this.initialSolid++;
  }

  generateYard() {
    this.data.fill(MAT.EMPTY);
    this.destroyed = 0;

    const SX = this.sx, SZ = this.sz;

    // земля
    this.fill(0, 0, 0, SX - 1, 0, SZ - 1, MAT.GRASS);
    for (let y = 1; y < 3; y++) this.fill(0, y, 0, SX - 1, y, SZ - 1, MAT.DIRT);
    // каменное основание
    for (let y = 3; y < 5; y++) this.fill(0, y, 0, SX - 1, y, SZ - 1, MAT.STONE);

    // асфальтированная площадка
    this.fill(4, 5, 4, SX - 5, 5, SZ - 5, MAT.CONCRETE);

    // === Главный ангар (слева) ===
    this.hollowBox(6, 6, 7, 20, 17, 19, MAT.BRICK, MAT.CONCRETE, MAT.ROOF);
    // ворота
    this.carve(7, 6, 19, 12, 12, 19);
    // окна
    for (let x = 9; x <= 17; x += 4) this.carve(x, 11, 19, x + 1, 13, 19);
    for (let z = 10; z <= 16; z += 4) this.carve(20, 11, z, 20, 13, z + 1);
    // внутренняя перегородка и колонны
    this.fill(13, 6, 8, 13, 14, 18, MAT.WOOD);
    for (const x of [7, 19]) for (const z of [8, 18]) this.fill(x, 6, z, x, 15, z, MAT.CONCRETE);
    // стеллажи с ящиками
    for (let z = 9; z <= 17; z += 3) {
      this.fill(8, 6, z, 11, 6, z + 1, MAT.WOOD);
      this.set(9, 7, z, MAT.PLASTIC);
      this.set(10, 7, z, MAT.WOOD);
    }
    this.barrel(15, 6, 10);
    this.barrel(16, 6, 10);
    this.barrel(15, 6, 16);
    this.barrel(17, 6, 16);

    // === Дом (справа) ===
    this.hollowBox(26, 6, 6, 39, 15, 17, MAT.CONCRETE, MAT.WOOD, MAT.ROOF);
    this.carve(31, 6, 17, 34, 10, 17);            // вход
    for (const z of [8, 12]) this.carve(39, 10, z, 39, 12, z + 1);
    for (const x of [28, 33, 37]) this.carve(x, 10, 6, x + 1, 12, 6);
    // межэтажное перекрытие
    this.fill(27, 11, 7, 38, 11, 16, MAT.WOOD);
    this.carve(31, 11, 14, 34, 11, 16);           // дыра в перекрытии
    // мебель
    this.fill(28, 6, 8, 30, 7, 10, MAT.WOOD);
    this.fill(35, 6, 13, 37, 7, 15, MAT.PLASTIC);
    this.barrel(29, 6, 15);
    this.barrel(30, 6, 15);

    // === Башня (в глубине) ===
    this.hollowBox(19, 6, 27, 26, 24, 34, MAT.STONE, MAT.CONCRETE, MAT.METAL);
    this.carve(22, 6, 34, 23, 10, 34);
    for (let y = 12; y <= 20; y += 4) for (const x of [19, 26]) this.carve(x, y, 30, x, y + 1, 31);
    this.fill(20, 15, 28, 25, 15, 33, MAT.WOOD);
    this.barrel(21, 6, 29);
    this.barrel(22, 6, 29);
    this.barrel(21, 6, 30);

    // === Склад контейнеров (спереди) ===
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 5;
      const z = 35;
      this.hollowBox(x, 6, z, x + 3, 10, z + 2, MAT.METAL, MAT.METAL, MAT.METAL);
      this.carve(x, 6, z + 2, x + 3, 8, z + 2);
      if (i === 1) { this.barrel(x + 1, 6, z + 1); this.barrel(x + 2, 6, z + 1); }
    }

    // === Забор по периметру ===
    // ВАЖНО: периметр (x/z = 2 и 45) вне асфальтовой площадки (4..43) —
    // там земля заканчивается блоком y=4, поэтому забор начинается с y=5,
    // иначе он висит в воздухе с пустотой в один блок под ним.
    for (let x = 2; x < SX - 2; x++) {
      if (x > 10 && x < 15) continue;   // въезд
      this.fill(x, 5, 2, x, 8, 2, MAT.WOOD);
      this.fill(x, 5, SZ - 3, x, 8, SZ - 3, MAT.WOOD);
    }
    for (let z = 2; z < SZ - 2; z++) {
      this.fill(2, 5, z, 2, 8, z, MAT.WOOD);
      this.fill(SX - 3, 5, z, SX - 3, 8, z, MAT.WOOD);
    }
    // въездные ворота
    this.fill(10, 9, 2, 15, 10, 2, MAT.METAL);

    // === Разные бочки и колья на площадке ===
    const spots = [[17, 23], [24, 21], [30, 22], [33, 30], [12, 28], [28, 33], [36, 24]];
    for (const [x, z] of spots) this.barrel(x, 6, z);
    for (const [x, z] of [[6, 24], [7, 24], [41, 20], [41, 21], [16, 38], [17, 38]]) {
      this.fill(x, 6, z, x, 8, z, MAT.WOOD);
    }

    // === тёплые фонари на площадке ===
    for (const [x, z] of [[5, 6], [16, 6], [30, 6], [42, 6], [5, 20], [42, 20], [5, 34], [42, 34]]) {
      this.fill(x, 6, z, x, 10, z, MAT.METAL);
      this.set(x, 11, z, MAT.LAMP);
      this.set(x, 12, z, MAT.METAL);
    }
    // лампы внутри зданий
    for (const [x, z] of [[9, 11], [13, 11], [17, 11], [9, 16], [17, 16]]) this.set(x, 16, z, MAT.LAMP);
    for (const [x, z] of [[29, 9], [34, 9], [37, 14], [29, 14]]) this.set(x, 14, z, MAT.LAMP);
    for (const [x, z] of [[21, 29], [24, 32]]) this.set(x, 23, z, MAT.LAMP);

    this.finish();
  }

  /* --- мир №2: средневековый замок с деревней и мельницей ---
     Особенность: только здесь работает физика обрушений (см. main.js) —
     постройки выше земли (y>=6) могут оторваться и упасть, если срубить основание. */
  generateMedieval() {
    this.data.fill(MAT.EMPTY);
    this.destroyed = 0;
    const SX = this.sx, SZ = this.sz;

    // земля: трава, под ней земля и камень; поверхность — y=5
    this.fill(0, 0, 0, SX - 1, 0, SZ - 1, MAT.GRASS);
    for (let y = 1; y < 3; y++) this.fill(0, y, 0, SX - 1, y, SZ - 1, MAT.DIRT);
    for (let y = 3; y < 5; y++) this.fill(0, y, 0, SX - 1, y, SZ - 1, MAT.STONE);
    this.fill(0, 5, 0, SX - 1, 5, SZ - 1, MAT.GRASS);
    // каменные дороги и площадь
    this.fill(22, 5, 16, 25, 5, 47, MAT.STONE);      // главная дорога от замка на юг
    this.fill(4, 5, 32, 43, 5, 34, MAT.STONE);       // поперечная дорога
    this.fill(18, 5, 18, 29, 5, 23, MAT.STONE);      // площадь перед замком
    this.fill(5, 5, 16, 11, 5, 31, MAT.STONE);       // дорога к мельнице

    // ров вокруг замка (стекло = вода на уровне земли)
    for (let x = 12; x <= 35; x++) { this.set(x, 5, 3, MAT.GLASS); this.set(x, 5, 18, MAT.GLASS); }
    for (let z = 4; z <= 17; z++) { this.set(12, 5, z, MAT.GLASS); this.set(35, 5, z, MAT.GLASS); }
    this.fill(22, 5, 18, 25, 5, 18, MAT.STONE);      // мост через ров по дороге

    // фонарный столб: дерево + тёплая лампа + колпак
    const lampPost = (x, z) => {
      this.fill(x, 6, z, x, 8, z, MAT.WOOD);
      this.set(x, 9, z, MAT.LAMP);
      this.set(x, 10, z, MAT.WOOD);
    };

    // === Замок: куртина стен с зубцами ===
    for (let y = 6; y <= 13; y++) {
      this.fill(14, y, 5, 34, y, 5, MAT.STONE);
      this.fill(14, y, 16, 34, y, 16, MAT.STONE);
      this.fill(14, y, 5, 14, y, 16, MAT.STONE);
      this.fill(34, y, 5, 34, y, 16, MAT.STONE);
    }
    for (let x = 14; x <= 34; x += 2) { this.set(x, 14, 5, MAT.STONE); this.set(x, 14, 16, MAT.STONE); }
    for (let z = 6; z <= 15; z += 2) { this.set(14, 14, z, MAT.STONE); this.set(34, 14, z, MAT.STONE); }
    // ворота: проём, решётка-портикулис по центру, фонари по бокам
    this.carve(22, 6, 16, 25, 9, 16);
    this.fill(22, 9, 16, 25, 9, 16, MAT.WOOD); // поднятая решётка: проход свободен, зубья над головой
    this.set(21, 9, 16, MAT.LAMP);
    this.set(26, 9, 16, MAT.LAMP);
    // мост через ров
    this.fill(22, 6, 17, 25, 6, 19, MAT.STONE);
    this.fill(22, 7, 17, 22, 7, 19, MAT.WOOD);
    this.fill(25, 7, 17, 25, 7, 19, MAT.WOOD);

    // угловые башни: полые, с окнами наружу, зубчатой площадкой и ступенчатой крышей
    const tower = (cx, cz, doorX, doorZ, winFaces) => {
      for (let y = 6; y <= 13; y++)
        for (let dx = -2; dx <= 2; dx++)
          for (let dz = -2; dz <= 2; dz++)
            if (Math.abs(dx) === 2 || Math.abs(dz) === 2) this.set(cx + dx, y, cz + dz, MAT.STONE);
      this.fill(cx - 2, 6, cz - 2, cx + 2, 6, cz + 2, MAT.WOOD); // пол
      for (const [wx, wz] of winFaces) {
        this.set(wx, 11, wz, MAT.GLASS);
        this.set(wx, 12, wz, MAT.GLASS);
      }
      this.carve(doorX, 6, doorZ, doorX, 7, doorZ); // дверь во двор
      this.fill(cx - 2, 14, cz - 2, cx + 2, 14, cz + 2, MAT.STONE); // площадка
      for (const [mx, mz] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, -2], [0, 2], [-2, 0], [2, 0]])
        this.set(cx + mx, 15, cz + mz, MAT.STONE);
      this.fill(cx - 1, 15, cz - 1, cx + 1, 15, cz + 1, MAT.ROOF);
      for (const [px, pz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
        this.set(cx + px, 16, cz + pz, MAT.ROOF);
      this.set(cx, 17, cz, MAT.ROOF);
      // внутри: ящик и факел
      this.set(cx - 1, 7, cz - 1, MAT.WOOD);
      this.set(cx + 1, 7, cz + 1, MAT.WOOD);
      this.set(cx + 1, 8, cz + 1, MAT.LAMP);
    };
    tower(15, 6, 15, 8, [[15, 4], [13, 6]]);    // северо-западная
    tower(33, 6, 33, 8, [[33, 4], [35, 6]]);    // северо-восточная
    tower(15, 15, 15, 13, [[15, 17], [13, 15]]); // юго-западная
    tower(33, 15, 33, 13, [[33, 17], [35, 15]]); // юго-восточная

    // === Донжон (главный замок) внутри двора ===
    this.hollowBox(20, 6, 6, 27, 15, 12, MAT.STONE, MAT.WOOD, MAT.ROOF);
    for (const [px, pz] of [[20, 6], [27, 6], [20, 12], [27, 12]])
      this.fill(px, 6, pz, px, 14, pz, MAT.WOOD); // угловые балки
    for (let x = 20; x <= 27; x++) if ((x + 6) % 2 === 0) this.set(x, 16, 6, MAT.STONE);
    for (let x = 20; x <= 27; x++) if ((x + 12) % 2 === 0) this.set(x, 16, 12, MAT.STONE);
    this.fill(22, 16, 8, 25, 16, 10, MAT.ROOF);
    this.fill(23, 17, 9, 24, 17, 9, MAT.ROOF);
    // стеклянные окна во все стороны
    for (const wx of [21, 22, 25, 26]) { this.set(wx, 9, 12, MAT.GLASS); this.set(wx, 10, 12, MAT.GLASS); }
    for (const wx of [22, 25]) { this.set(wx, 10, 6, MAT.GLASS); this.set(wx, 11, 6, MAT.GLASS); }
    this.set(20, 10, 8, MAT.GLASS); this.set(20, 10, 10, MAT.GLASS);
    this.set(27, 10, 8, MAT.GLASS); this.set(27, 10, 10, MAT.GLASS);
    this.carve(23, 6, 12, 24, 8, 12); // вход
    // верхний этаж и лестница вдоль западной стены
    this.fill(21, 11, 7, 26, 11, 11, MAT.WOOD);
    this.carve(21, 11, 7, 22, 11, 8);
    this.set(21, 7, 11, MAT.WOOD); this.set(21, 8, 10, MAT.WOOD);
    this.set(21, 9, 9, MAT.WOOD); this.set(21, 10, 8, MAT.WOOD);
    // тронный зал: помост, трон, факелы, длинный стол со стульями
    this.fill(22, 7, 7, 25, 7, 7, MAT.BRICK);
    this.fill(23, 8, 7, 24, 9, 7, MAT.BRICK);
    this.set(21, 7, 7, MAT.WOOD); this.set(21, 8, 7, MAT.LAMP);
    this.set(26, 7, 7, MAT.WOOD); this.set(26, 8, 7, MAT.LAMP);
    for (const [lx, lz] of [[22, 9], [25, 9], [22, 10], [25, 10]]) this.set(lx, 7, lz, MAT.WOOD);
    this.fill(22, 8, 9, 25, 8, 10, MAT.WOOD);
    this.set(23, 7, 11, MAT.WOOD); this.set(23, 8, 11, MAT.WOOD);
    this.set(24, 7, 11, MAT.WOOD); this.set(24, 8, 11, MAT.WOOD);
    this.set(21, 7, 11, MAT.WOOD); this.set(21, 8, 11, MAT.WOOD);
    this.set(26, 7, 11, MAT.WOOD);
    // наверху: кровать и столик
    this.set(25, 12, 7, MAT.WOOD); this.set(26, 12, 7, MAT.WOOD);
    this.set(25, 13, 7, MAT.BRICK); this.set(26, 13, 7, MAT.BRICK);
    this.set(22, 12, 10, MAT.WOOD); this.set(22, 13, 10, MAT.WOOD);
    this.set(24, 12, 10, MAT.WOOD);

    // колодец с навесом во дворе
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++)
        if (dx !== 0 || dz !== 0) this.set(17 + dx, 6, 10 + dz, MAT.STONE);
    this.set(17, 6, 10, MAT.GLASS);
    for (const [px, pz] of [[16, 9], [18, 9], [16, 11], [18, 11]])
      this.fill(px, 7, pz, px, 8, pz, MAT.WOOD);
    this.fill(15, 9, 8, 19, 9, 12, MAT.ROOF);
    this.fill(16, 10, 9, 18, 10, 11, MAT.ROOF);
    // конюшня: столбы, крыша, сено
    for (const [px, pz] of [[29, 8], [33, 8], [29, 11], [33, 11]])
      this.fill(px, 6, pz, px, 8, pz, MAT.WOOD);
    this.fill(28, 9, 7, 34, 9, 12, MAT.ROOF);
    this.fill(30, 6, 9, 31, 6, 10, MAT.SAND);
    this.set(30, 7, 9, MAT.SAND);
    this.set(32, 6, 10, MAT.WOOD);
    lampPost(17, 14);
    lampPost(32, 14);

    // === Жилые дома с интерьерами ===
    const house = (x, z, w, d) => {
      this.fill(x, 6, z, x + w - 1, 6, z + d - 1, MAT.WOOD); // пол
      this.set(x + 2, 6, z + 2, MAT.BRICK); this.set(x + 3, 6, z + 2, MAT.BRICK); // ковёр
      this.set(x + 2, 6, z + 3, MAT.BRICK); this.set(x + 3, 6, z + 3, MAT.BRICK);
      for (let y = 7; y <= 9; y++) { // кирпичные стены
        this.fill(x, y, z, x + w - 1, y, z, MAT.BRICK);
        this.fill(x, y, z + d - 1, x + w - 1, y, z + d - 1, MAT.BRICK);
        this.fill(x, y, z, x, y, z + d - 1, MAT.BRICK);
        this.fill(x + w - 1, y, z, x + w - 1, y, z + d - 1, MAT.BRICK);
      }
      for (const [px, pz] of [[x, z], [x + w - 1, z], [x, z + d - 1], [x + w - 1, z + d - 1]])
        this.fill(px, 6, pz, px, 10, pz, MAT.WOOD); // угловые балки
      this.fill(x, 10, z, x + w - 1, 10, z, MAT.WOOD); // верхний венец
      this.fill(x, 10, z + d - 1, x + w - 1, 10, z + d - 1, MAT.WOOD);
      this.fill(x, 10, z, x, 10, z + d - 1, MAT.WOOD);
      this.fill(x + w - 1, 10, z, x + w - 1, 10, z + d - 1, MAT.WOOD);
      this.carve(x + 2, 6, z + d - 1, x + 3, 8, z + d - 1); // дверь на юг
      // стеклянные окна
      this.set(x + 1, 8, z + d - 1, MAT.GLASS); this.set(x + 1, 9, z + d - 1, MAT.GLASS);
      this.set(x + w - 2, 8, z + d - 1, MAT.GLASS); this.set(x + w - 2, 9, z + d - 1, MAT.GLASS);
      this.set(x + 2, 8, z, MAT.GLASS); this.set(x + w - 3, 8, z, MAT.GLASS);
      this.set(x, 8, z + 2, MAT.GLASS); this.set(x + w - 1, 8, z + 2, MAT.GLASS);
      // ступенчатая шатровая крыша
      this.fill(x - 1, 11, z - 1, x + w, 11, z + d, MAT.ROOF);
      this.fill(x, 12, z, x + w - 1, 12, z + d - 1, MAT.ROOF);
      this.fill(x + 1, 13, z + 1, x + w - 2, 13, z + d - 2, MAT.ROOF);
      this.fill(x + 2, 14, z + 2, x + w - 3, 14, z + d - 3, MAT.ROOF);
      this.fill(x + w - 1, 11, z + 1, x + w - 1, 15, z + 1, MAT.STONE); // дымоход
      // интерьер: камин с огнём у задней стены
      this.set(x + 1, 7, z + 1, MAT.LAMP);
      this.set(x, 7, z + 1, MAT.STONE); this.set(x + 2, 7, z + 1, MAT.STONE);
      this.set(x + 1, 8, z + 1, MAT.STONE);
      this.set(x + 1, 9, z + 1, MAT.WOOD);
      // стол со стульями
      this.set(x + 2, 7, z + 2, MAT.WOOD); this.set(x + 3, 7, z + 2, MAT.WOOD);
      this.fill(x + 2, 8, z + 2, x + 3, 8, z + 3, MAT.WOOD);
      this.set(x + 2, 7, z + 4, MAT.WOOD); this.set(x + 2, 8, z + 4, MAT.WOOD);
      this.set(x + 3, 7, z + 1, MAT.WOOD); this.set(x + 3, 8, z + 1, MAT.WOOD);
      // кровать: каркас + одеяло
      this.set(x + w - 3, 7, z + 1, MAT.WOOD); this.set(x + w - 2, 7, z + 1, MAT.WOOD);
      this.set(x + w - 3, 8, z + 1, MAT.BRICK); this.set(x + w - 2, 8, z + 1, MAT.BRICK);
      // ящики и табурет
      this.set(x + 1, 7, z + d - 2, MAT.WOOD); this.set(x + 1, 8, z + d - 2, MAT.WOOD);
      this.set(x + w - 3, 7, z + d - 2, MAT.WOOD);
    };
    house(4, 20, 7, 6);
    house(36, 20, 7, 6);
    house(35, 29, 8, 7); // постоялый двор
    house(6, 38, 6, 5);  // южный коттедж
    // второй стол в постоялом дворе + вывеска-фонарь у двери
    this.set(39, 7, 31, MAT.WOOD); this.set(40, 7, 31, MAT.WOOD);
    this.fill(39, 8, 31, 40, 8, 32, MAT.WOOD);
    this.set(39, 7, 33, MAT.WOOD); this.set(39, 8, 33, MAT.WOOD);
    this.set(40, 7, 30, MAT.WOOD); this.set(40, 8, 30, MAT.WOOD);
    this.fill(36, 6, 36, 36, 9, 36, MAT.WOOD);
    this.fill(36, 9, 36, 38, 9, 36, MAT.WOOD);
    this.set(38, 7, 36, MAT.BRICK); this.set(38, 8, 36, MAT.BRICK);
    this.set(37, 8, 36, MAT.LAMP);

    // === Кузница: каменный пол, открытая сторона, крыша, горн ===
    this.fill(5, 6, 31, 12, 6, 37, MAT.STONE);
    this.fill(5, 7, 31, 12, 9, 31, MAT.STONE);
    this.fill(5, 7, 31, 5, 9, 37, MAT.STONE);
    this.fill(12, 7, 37, 12, 10, 37, MAT.WOOD);
    this.fill(12, 7, 31, 12, 10, 31, MAT.WOOD);
    this.fill(4, 11, 30, 13, 11, 38, MAT.ROOF);
    this.fill(5, 12, 31, 12, 12, 37, MAT.ROOF);
    this.fill(6, 13, 32, 11, 13, 36, MAT.ROOF);
    this.fill(7, 14, 33, 10, 14, 35, MAT.ROOF);
    this.set(6, 7, 32, MAT.STONE); this.set(7, 7, 32, MAT.STONE);
    this.set(6, 8, 32, MAT.LAMP);
    this.fill(6, 9, 32, 6, 15, 32, MAT.STONE);
    this.set(6, 16, 32, MAT.STONE);
    this.set(9, 7, 34, MAT.WOOD); this.set(9, 8, 34, MAT.METAL); // наковальня на пне
    this.set(10, 7, 36, MAT.WOOD); this.set(11, 7, 36, MAT.WOOD);
    this.fill(10, 8, 35, 11, 8, 36, MAT.WOOD);
    this.set(11, 7, 32, MAT.WOOD); this.set(11, 8, 32, MAT.WOOD);
    this.set(7, 7, 36, MAT.WOOD);

    // === Часовня: высокие стеклянные окна, шпиль с крестом, свечи ===
    for (let y = 6; y <= 11; y++) {
      this.fill(38, y, 7, 43, y, 7, MAT.STONE);
      this.fill(38, y, 13, 43, y, 13, MAT.STONE);
      this.fill(38, y, 7, 38, y, 13, MAT.STONE);
      this.fill(43, y, 7, 43, y, 13, MAT.STONE);
    }
    this.fill(38, 6, 7, 43, 6, 13, MAT.WOOD);
    for (const wz of [9, 11]) for (let wy = 8; wy <= 10; wy++) {
      this.set(38, wy, wz, MAT.GLASS);
      this.set(43, wy, wz, MAT.GLASS);
    }
    this.carve(40, 6, 13, 41, 8, 13);
    this.fill(37, 12, 6, 44, 12, 14, MAT.ROOF);
    this.fill(38, 13, 7, 43, 13, 13, MAT.ROOF);
    this.fill(39, 14, 8, 42, 14, 12, MAT.ROOF);
    this.fill(40, 15, 9, 41, 15, 11, MAT.ROOF);
    this.set(40, 14, 13, MAT.WOOD); this.set(40, 15, 13, MAT.WOOD); this.set(40, 16, 13, MAT.WOOD);
    this.set(39, 15, 13, MAT.WOOD); this.set(41, 15, 13, MAT.WOOD);
    this.fill(39, 7, 8, 42, 7, 8, MAT.STONE); // алтарь
    this.set(40, 8, 8, MAT.LAMP); this.set(41, 8, 8, MAT.LAMP);
    this.fill(39, 7, 10, 42, 7, 10, MAT.WOOD); // скамьи
    this.fill(39, 7, 12, 42, 7, 12, MAT.WOOD);

    // === Мельница: сужающийся каменный столб, крылья с парусами ===
    for (let y = 6; y <= 9; y++)
      for (let dx = 5; dx <= 11; dx++)
        for (let dz = 7; dz <= 13; dz++)
          if (dx === 5 || dx === 11 || dz === 7 || dz === 13) this.set(dx, y, dz, MAT.STONE);
    this.fill(5, 10, 7, 11, 10, 13, MAT.WOOD); // межэтажное перекрытие
    this.carve(10, 10, 9, 10, 10, 10);          // люк над лестницей
    for (let y = 11; y <= 16; y++)
      for (let dx = 6; dx <= 10; dx++)
        for (let dz = 8; dz <= 12; dz++)
          if (dx === 6 || dx === 10 || dz === 8 || dz === 12) this.set(dx, y, dz, MAT.STONE);
    this.carve(8, 6, 13, 8, 8, 13); // дверь
    this.set(8, 12, 12, MAT.GLASS);
    this.set(6, 12, 10, MAT.GLASS);
    this.set(5, 8, 10, MAT.GLASS);
    this.fill(5, 17, 7, 11, 17, 13, MAT.ROOF);
    this.fill(6, 18, 8, 10, 18, 12, MAT.ROOF);
    this.fill(7, 19, 9, 9, 19, 11, MAT.ROOF);
    this.set(8, 20, 10, MAT.ROOF);
    // крылья вынесены на 1 клетку вперёд от стены и держатся только за ступицу-ось (8,13,13):
    // плоскость крыльев — z=14. Срубишь ось — крылья оторвутся и упадут целиком.
    this.set(8, 13, 13, MAT.WOOD);
    this.fill(8, 11, 14, 8, 16, 14, MAT.WOOD); // низ с y=11: иначе лопасть касается перекрытия y=10 и не оторвётся
    this.fill(5, 13, 14, 11, 13, 14, MAT.WOOD);
    this.fill(7, 16, 14, 9, 16, 14, MAT.WOOD);
    this.fill(7, 11, 14, 9, 11, 14, MAT.WOOD);
    this.fill(5, 12, 14, 5, 14, 14, MAT.WOOD);
    this.fill(11, 12, 14, 11, 14, 14, MAT.WOOD);
    this.set(9, 14, 14, MAT.SAND); this.set(9, 15, 14, MAT.SAND); this.set(10, 15, 14, MAT.SAND);
    this.set(7, 12, 14, MAT.SAND); this.set(7, 11, 14, MAT.SAND); this.set(6, 11, 14, MAT.SAND);
    // внутри: мешки с зерном, ящики, лестница наверх
    this.set(6, 7, 8, MAT.SAND); this.set(6, 7, 9, MAT.SAND); this.set(7, 7, 8, MAT.SAND);
    this.set(6, 8, 8, MAT.SAND);
    this.set(10, 7, 12, MAT.WOOD); this.set(10, 7, 11, MAT.WOOD);
    this.set(10, 8, 10, MAT.WOOD); this.set(10, 9, 9, MAT.WOOD);

    // === Торговая лавка на площади (СБОКУ от дороги, вход в замок не перегораживает) ===
    for (const [px, pz] of [[14, 19], [19, 19], [14, 23], [19, 23]])
      this.fill(px, 6, pz, px, 8, pz, MAT.WOOD);
    this.fill(13, 9, 18, 20, 9, 24, MAT.BRICK);
    this.fill(14, 10, 19, 19, 10, 23, MAT.BRICK);
    for (const [lx, lz] of [[15, 21], [18, 21], [15, 22], [18, 22]]) this.set(lx, 6, lz, MAT.WOOD);
    this.fill(15, 7, 21, 18, 7, 22, MAT.WOOD);
    this.set(16, 8, 21, MAT.PLASTIC); this.set(17, 8, 22, MAT.PLASTIC); this.set(16, 8, 22, MAT.BRICK);
    this.set(17, 8, 20, MAT.LAMP);

    // фонари вдоль дорог
    lampPost(21, 26); lampPost(26, 33); lampPost(21, 40); lampPost(21, 44);
    lampPost(12, 31); lampPost(33, 35);

    // деревья: ствол одним блоком шириной — срубишь ствол, крона упадёт (физика мира)
    const tree = (x, z) => {
      this.fill(x, 6, z, x, 9, z, MAT.WOOD);
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
          this.set(x + dx, 10, z + dz, MAT.GRASS);
          this.set(x + dx, 11, z + dz, MAT.GRASS);
        }
      for (const [px, pz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
        this.set(x + px, 12, z + pz, MAT.GRASS);
      this.set(x, 13, z, MAT.GRASS);
    };
    for (const [tx, tz] of [[17, 26], [31, 27], [15, 38], [34, 38], [16, 42], [20, 40], [42, 16]])
      tree(tx, tz);

    // огороды и стога сена
    this.fill(16, 5, 28, 20, 6, 28, MAT.WOOD);
    this.fill(30, 5, 36, 34, 6, 36, MAT.WOOD);
    this.fill(28, 6, 39, 29, 7, 39, MAT.SAND); // стог сбоку от дороги, не на ней
    this.fill(28, 5, 42, 30, 5, 43, MAT.DIRT);

    // полуразрушенная башня на юго-востоке
    for (let y = 6; y <= 8; y++)
      for (let dx = 38; dx <= 42; dx++)
        for (let dz = 38; dz <= 42; dz++)
          if (dx === 38 || dx === 42 || dz === 38 || dz === 42) this.set(dx, y, dz, MAT.STONE);
    for (let dx = 38; dx <= 42; dx++)
      for (let dz = 38; dz <= 42; dz++)
        if ((dx === 38 || dx === 42 || dz === 38 || dz === 42) && (dx + dz * 2) % 3 !== 0)
          this.set(dx, 9, dz, MAT.STONE);
    this.fill(38, 6, 38, 42, 6, 42, MAT.DIRT);
    this.set(39, 7, 39, MAT.STONE); this.set(41, 7, 41, MAT.STONE); this.set(40, 7, 40, MAT.DIRT);

    // южные ворота деревни: каменные столбы с фонарями
    this.fill(21, 6, 45, 21, 9, 45, MAT.STONE); this.set(21, 10, 45, MAT.LAMP);
    this.fill(26, 6, 45, 26, 9, 45, MAT.STONE); this.set(26, 10, 45, MAT.LAMP);

    // периметр: деревянный частокол (стоит на земле y=5, как и в остальных мирах)
    for (let x = 2; x < SX - 2; x++) {
      this.fill(x, 5, 2, x, 8, 2, MAT.WOOD);
      if (!(x >= 22 && x <= 25)) this.fill(x, 5, SZ - 3, x, 8, SZ - 3, MAT.WOOD);
    }
    for (let z = 2; z < SZ - 2; z++) {
      this.fill(2, 5, z, 2, 8, z, MAT.WOOD);
      this.fill(SX - 3, 5, z, SX - 3, 8, z, MAT.WOOD);
    }

    this.finish();
  }
}
