import * as THREE from 'three';

// Procedural detail maps (generated once, shared by every fighter).

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

// height field (Float32Array, size*size, 0..1) -> tangent-space normal map
function heightToNormal(h, size, strength) {
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (-dx * inv * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
      img.data[i + 2] = (inv * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// tileable value noise
function valueNoise(size, cells, seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const grid = Array.from({ length: cells * cells }, rnd);
  const g = (x, y) => grid[((y % cells + cells) % cells) * cells + ((x % cells + cells) % cells)];
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = x / size * cells, fy = y / size * cells;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = g(ix, iy), b = g(ix + 1, iy), c = g(ix, iy + 1), d = g(ix + 1, iy + 1);
      out[y * size + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}

function tex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

let cache = null;
export function detailMaps() {
  if (cache) return cache;
  const S = 256;

  // ---- skin: pores + soft bumps
  const low = valueNoise(S, 8, 7), mid = valueNoise(S, 32, 3);
  const skinH = new Float32Array(S * S);
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < S * S; i++) skinH[i] = low[i] * 0.5 + mid[i] * 0.25;
  for (let k = 0; k < 2600; k++) { // pores
    const x = Math.floor(rnd() * S), y = Math.floor(rnd() * S);
    skinH[y * S + x] -= 0.35 + rnd() * 0.3;
  }
  const skinNormal = tex(heightToNormal(skinH, S, 2.2), 6);

  // roughness: sweat sheen patches (darker = shinier)
  const [rc, rctx] = canvas(S);
  const rimg = rctx.createImageData(S, S);
  const sweat = valueNoise(S, 12, 11);
  for (let i = 0; i < S * S; i++) {
    const v = 0.62 - Math.max(0, sweat[i] - 0.45) * 0.9 + (mid[i] - 0.5) * 0.1;
    const b = Math.max(0, Math.min(1, v)) * 255;
    rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = b; rimg.data[i * 4 + 3] = 255;
  }
  rctx.putImageData(rimg, 0, 0);
  const skinRough = tex(rc, 4);

  // ---- cloth: weave + fold wrinkles
  const clothH = new Float32Array(S * S);
  const folds = valueNoise(S, 6, 5), foldsB = valueNoise(S, 14, 9);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const weave = (Math.sin(x * Math.PI * 0.5) * Math.sin(y * Math.PI * 0.5)) * 0.08;
      // wrinkles run around limbs (horizontal bands that wobble)
      const wob = folds[i] * 6;
      const wr = Math.pow(Math.abs(Math.sin((y / S) * Math.PI * 9 + wob)), 3) * 0.35 * foldsB[i];
      clothH[i] = weave + wr + folds[i] * 0.3;
    }
  }
  const clothNormal = tex(heightToNormal(clothH, S, 3.0), 2);

  // ---- hair: fine strands running along V (crown -> nape on sphere caps), clumped
  const hairH = new Float32Array(S * S);
  const clump = valueNoise(S, 16, 21), wave = valueNoise(S, 4, 33);
  const strand = Array.from({ length: S }, () => rnd());
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const xs = (x + Math.floor(wave[y * S + x] * 18)) % S;
      hairH[y * S + x] = strand[xs] * 0.55 + clump[y * S + xs] * 0.45;
    }
  }
  const hairNormal = tex(heightToNormal(hairH, S, 3.5), 1);
  hairNormal.repeat.set(3, 1);
  const [hc, hctx] = canvas(S);
  const himg = hctx.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const b = (0.3 + hairH[i] * 0.45) * 255;
    himg.data[i * 4] = himg.data[i * 4 + 1] = himg.data[i * 4 + 2] = b; himg.data[i * 4 + 3] = 255;
  }
  hctx.putImageData(himg, 0, 0);
  const hairRough = tex(hc, 1);
  hairRough.repeat.set(3, 1);

  cache = { skinNormal, skinRough, clothNormal, hairNormal, hairRough };
  return cache;
}
