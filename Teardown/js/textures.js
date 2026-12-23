/* ============================================================
   textures.js — процедурные текстуры без внешних файлов
   ============================================================ */

const ATLAS_TILES = 4;      // 4x4 плиток по 128 px
const ATLAS_SIZE = 512;

function makeTextureAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS_SIZE;
  const ctx = c.getContext('2d');
  const tile = 128;

  // базовый шум для всех плиток
  const img = ctx.createImageData(ATLAS_SIZE, ATLAS_SIZE);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 226 + Math.random() * 29;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // рисуем узоры в оттенках серого — цвет задаётся вершинами
  for (let id = 0; id < 16; id++) {
    const ox = (id % ATLAS_TILES) * tile;
    const oy = Math.floor(id / ATLAS_TILES) * tile;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.beginPath();
    ctx.rect(0, 0, tile, tile);
    ctx.clip();

    const dark = (a) => { ctx.fillStyle = `rgba(0,0,0,${a})`; };
    const light = (a) => { ctx.fillStyle = `rgba(255,255,255,${a})`; };

    if (id === 3 || id === 7) {          // дерево / шифер — горизонтальные полосы
      for (let y = 0; y < tile; y += 9) {
        dark(0.16 + Math.random() * 0.08);
        ctx.fillRect(0, y, tile, 2 + Math.random() * 2);
        light(0.05);
        ctx.fillRect(0, y + 3, tile, 1);
      }
    } else if (id === 4) {               // кирпич
      dark(0.28);
      for (let y = 0; y < tile; y += 28) ctx.fillRect(0, y, tile, 3);
      for (let y = 0; y < tile; y += 28) {
        const shift = (Math.floor(y / 28) % 2) * 28;
        for (let x = shift; x < tile; x += 56) ctx.fillRect(x, y, 3, 28);
      }
    } else if (id === 5 || id === 12) {  // металл / тёмная отделка
      for (let x = 0; x < tile; x += 5) {
        dark(0.05 + Math.random() * 0.1);
        ctx.fillRect(x, 0, 1, tile);
      }
      dark(0.2);
      ctx.fillRect(0, 0, tile, 4);
      ctx.fillRect(0, tile - 4, tile, 4);
    } else if (id === 6) {               // стекло — блики
      light(0.35);
      ctx.fillRect(10, 0, 18, tile);
      ctx.fillRect(60, 0, 8, tile);
      dark(0.12);
      ctx.fillRect(0, 0, tile, 5);
      ctx.fillRect(0, 0, 5, tile);
    } else if (id === 8) {               // бочка — обручи
      dark(0.3);
      ctx.fillRect(0, 22, tile, 8);
      ctx.fillRect(0, 98, tile, 8);
    } else if (id === 0 || id === 10) {  // трава / песок — крупные вкрапления
      for (let n = 0; n < 110; n++) {
        dark(0.1 + Math.random() * 0.16);
        ctx.fillRect(Math.random() * tile, Math.random() * tile, 2, 2);
      }
    } else if (id === 14) {               // лампа: тёмная рамка, яркий плафон, решётка
      dark(0.62);
      ctx.fillRect(0, 0, tile, tile);
      const panel = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      panel.addColorStop(0, 'rgba(255,255,255,1)');
      panel.addColorStop(0.55, 'rgba(255,250,235,0.96)');
      panel.addColorStop(1, 'rgba(210,200,180,0.9)');
      ctx.fillStyle = panel;
      ctx.fillRect(15, 15, tile - 30, tile - 30);
      // горячая нить/колба в центре
      ctx.beginPath();
      ctx.arc(64, 64, 17, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(64, 64, 25, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(120,105,80,0.55)';
      ctx.lineWidth = 4;
      ctx.stroke();
      // крест-решетка поверх плафона
      dark(0.34);
      ctx.fillRect(60, 15, 8, tile - 30);
      ctx.fillRect(15, 60, tile - 30, 8);
      // винтики по углам рамки
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [cx, cy] of [[8, 8], [120, 8], [8, 120], [120, 120]]) {
        ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 15) {               // LED-панель: сетка ярких диодов
      dark(0.3);
      ctx.fillRect(0, 0, tile, tile);
      light(0.9);
      for (let y = 16; y < tile; y += 32) {
        for (let x = 16; x < tile; x += 32) {
          ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
        }
      }
      dark(0.18);
      for (let y = 0; y < tile; y += 32) ctx.fillRect(0, y, tile, 2);
    } else if (id === 11) {              // неон — мягкие полосы
      light(0.28);
      for (let x = 0; x < tile; x += 32) ctx.fillRect(x, 0, 6, tile);
      dark(0.06);
      ctx.fillRect(0, 0, tile, 3);
      ctx.fillRect(0, tile - 3, tile, 3);
    } else {                             // бетон, камень, земля и пр.
      for (let n = 0; n < 90; n++) {
        dark(0.05 + Math.random() * 0.12);
        const s = 1 + Math.random() * 3;
        ctx.fillRect(Math.random() * tile, Math.random() * tile, s, s);
      }
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const blob = (x, y, r, a) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.6, `rgba(255,255,255,${a * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  blob(70, 78, 52, 0.85); blob(118, 62, 62, 0.95); blob(170, 74, 54, 0.9);
  blob(96, 84, 44, 0.8); blob(146, 86, 46, 0.8); blob(126, 52, 40, 0.7);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.7)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
