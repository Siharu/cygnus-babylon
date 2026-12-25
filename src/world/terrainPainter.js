import { MeshBuilder, PBRMaterial, Texture, Color3 } from '@babylonjs/core';

const MAT_KEYS = ['g', 's', 'a', 'p'];
const MAT_FILES = {
  g: 'tile_grass',
  s: 'tile_soil',
  a: 'tile_asphalt',
  p: 'tile_pave',
};

let tileCachePromise = null;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load tile: ${url}`));
    img.src = url;
  });
}

function getTileBuffers(cellPx) {
  if (tileCachePromise && tileCachePromise._cellPx === cellPx) return tileCachePromise;
  const p = (async () => {
    const td = {};
    for (const m of MAT_KEYS) {
      td[m] = [];
      for (let v = 0; v < 4; v++) {
        const img = await loadImage(`./assets/game/${MAT_FILES[m]}${v}.jpg`);
        const c = document.createElement('canvas');
        c.width = c.height = cellPx;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, cellPx, cellPx);
        td[m].push(g.getImageData(0, 0, cellPx, cellPx).data);
      }
    }
    return td;
  })();
  p._cellPx = cellPx;
  tileCachePromise = p;
  return p;
}

const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash2(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const fbm = (x, y) => vnoise(x, y) * 0.6 + vnoise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + vnoise(x * 4.3 + 1, y * 4.3 + 9) * 0.1;

function evalZones(zones, lx, lz, noise = true, grassPatches = true) {
  const cur = { g: 1, s: 0, a: 0, p: 0 };
  for (const q of zones) {
    let d;
    if (q.r) {
      const dx = Math.max(q.r[0] - lx, lx - q.r[2]);
      const dz = Math.max(q.r[1] - lz, lz - q.r[3]);
      d = dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
    } else if (q.c) {
      d = Math.hypot(lx - q.c[0], lz - q.c[1]) - q.c[2];
    } else {
      continue;
    }
    if (noise && q.n) d += (fbm(lx * 0.35, lz * 0.35) - 0.5) * 2 * q.n;
    const w = 1 - sm(-q.soft, q.soft, d);
    cur.g *= 1 - w;
    cur.s *= 1 - w;
    cur.a *= 1 - w;
    cur.p *= 1 - w;
    cur[q.m] += w;
  }
  if (noise && grassPatches) {
    const nz = sm(0.64, 0.74, fbm(lx * 0.09 + 3, lz * 0.09 + 8)) * 0.85;
    const t = cur.g * nz;
    cur.g -= t;
    cur.s += t;
  }
  return cur;
}

/**
 * Bakes a seamless multi-tile FBM-blended ground canvas using Siharu's actual 16 terrain tile JPGs.
 * Logical (lx, lz) maps cleanly onto Babylon ground (x = lx, z_b = -lz) with zero UV inversion mismatch!
 */
export async function bakeBlendedTerrain(scene, atmosphere, opts) {
  const {
    name = 'blendedTerrain',
    width = 98,
    depth = 98,
    gridN = 14,
    cellPx = 64,
    zones = [],
    baseMaterial = 'g',
    grassPatches = true,
    tint = new Color3(1, 1, 1),
    seed = 7,
    parent,
    paintDetails,
  } = opts;

  const td = await getTileBuffers(cellPx);
  const canvasW = gridN * cellPx;
  const canvasH = gridN * cellPx;
  const cv = document.createElement('canvas');
  cv.width = canvasW;
  cv.height = canvasH;
  const ctx = cv.getContext('2d');
  const out = ctx.createImageData(canvasW, canvasH);
  const od = out.data;

  // Seeded 4-variant pick per grid cell
  const vg = {};
  for (const m of MAT_KEYS) {
    vg[m] = new Uint8Array(gridN * gridN);
    for (let i = 0; i < gridN * gridN; i++) {
      vg[m][i] = Math.floor(hash2(i * 13 + seed, m.charCodeAt(0) * 19 + seed) * 4);
    }
  }

  // Coarse weight grid (4x oversampled per cell for crisp smooth edges & fast baking)
  const wRes = gridN * 4 + 1;
  const WG = new Float32Array(wRes * wRes);
  const WS = new Float32Array(wRes * wRes);
  const WA = new Float32Array(wRes * wRes);
  const WP = new Float32Array(wRes * wRes);
  for (let iy = 0; iy < wRes; iy++) {
    const lz = (iy / (wRes - 1) - 0.5) * depth;
    for (let ix = 0; ix < wRes; ix++) {
      const lx = (ix / (wRes - 1) - 0.5) * width;
      const cur = evalZones(zones, lx, lz, true, grassPatches);
      if (baseMaterial !== 'g') {
        const gVal = cur.g;
        cur.g = 0;
        cur[baseMaterial] += gVal;
      }
      const k = iy * wRes + ix;
      WG[k] = cur.g;
      WS[k] = cur.s;
      WA[k] = cur.a;
      WP[k] = cur.p;
    }
  }

  const F = Math.max(4, Math.round(cellPx * 0.14));
  let _r = 0;
  let _g = 0;
  let _b = 0;
  const samp = (m, cx, cz, tx, tz, hn, ha) => {
    const arr = vg[m];
    const bufs = td[m];
    const o = bufs[arr[cz * gridN + cx]];
    const i = (tz * cellPx + tx) * 4;
    let r = o[i];
    let g = o[i + 1];
    let b = o[i + 2];
    if (hn) {
      const n = bufs[arr[cz * gridN + cx + hn]];
      r += (n[i] - r) * ha;
      g += (n[i + 1] - g) * ha;
      b += (n[i + 2] - b) * ha;
    }
    _r = r;
    _g = g;
    _b = b;
  };

  const xi = new Int32Array(canvasW);
  const xf = new Float32Array(canvasW);
  for (let X = 0; X < canvasW; X++) {
    const f = ((X + 0.5) / canvasW) * (wRes - 1);
    xi[X] = Math.min(wRes - 2, Math.floor(f));
    xf[X] = f - xi[X];
  }

  for (let cz = 0; cz < gridN; cz++) {
    for (let tz = 0; tz < cellPx; tz++) {
      const Y = cz * cellPx + tz;
      const fy = ((Y + 0.5) / canvasH) * (wRes - 1);
      const yi = Math.min(wRes - 2, Math.floor(fy));
      const yf = fy - yi;
      let vn = 0;
      let va = 0;
      if (tz < F && cz > 0) {
        vn = -1;
        va = 0.5 * (1 - sm(0, F, tz));
      } else if (tz >= cellPx - F && cz < gridN - 1) {
        vn = 1;
        va = 0.5 * (1 - sm(0, F, cellPx - 1 - tz));
      }
      for (let cx = 0; cx < gridN; cx++) {
        for (let tx = 0; tx < cellPx; tx++) {
          const X = cx * cellPx + tx;
          let hn = 0;
          let ha = 0;
          if (tx < F && cx > 0) {
            hn = -1;
            ha = 0.5 * (1 - sm(0, F, tx));
          } else if (tx >= cellPx - F && cx < gridN - 1) {
            hn = 1;
            ha = 0.5 * (1 - sm(0, F, cellPx - 1 - tx));
          }
          const a0 = xi[X];
          const fx = xf[X];
          const k0 = yi * wRes + a0;
          const k1 = k0 + wRes;
          const bl = (W) => (W[k0] * (1 - fx) + W[k0 + 1] * fx) * (1 - yf) + (W[k1] * (1 - fx) + W[k1 + 1] * fx) * yf;
          let wg = bl(WG);
          let ws = bl(WS);
          let wa = bl(WA);
          let wp = bl(WP);
          const sum = wg + ws + wa + wp || 1;
          wg /= sum;
          ws /= sum;
          wa /= sum;
          wp /= sum;

          let R = 0;
          let G = 0;
          let B = 0;
          for (let q = 0; q < 4; q++) {
            const wq = q === 0 ? wg : q === 1 ? ws : q === 2 ? wa : wp;
            if (wq < 0.004) continue;
            const m = MAT_KEYS[q];
            samp(m, cx, cz, tx, tz, hn, ha);
            let r = _r;
            let g = _g;
            let b = _b;
            if (vn) {
              samp(m, cx, cz + vn, tx, tz, hn, ha);
              r += (_r - r) * va;
              g += (_g - g) * va;
              b += (_b - b) * va;
            }
            R += r * wq;
            G += g * wq;
            B += b * wq;
          }
          const o = (Y * canvasW + X) * 4;
          od[o] = R;
          od[o + 1] = G;
          od[o + 2] = B;
          od[o + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(out, 0, 0);

  // Paint custom road lines, crosswalks, tyre tracks, sidewalks & contact plinths
  const pxX = (lx) => (lx / width + 0.5) * canvasW;
  const pxZ = (lz) => (lz / depth + 0.5) * canvasH;
  const ppuX = canvasW / width;
  const ppuZ = canvasH / depth;
  if (paintDetails) {
    paintDetails(ctx, pxX, pxZ, ppuX, ppuZ);
  }

  const ground = MeshBuilder.CreateGround(name, { width, height: depth, subdivisions: 1 }, scene);
  ground.position.y = 0;
  ground.receiveShadows = true;
  ground.isPickable = true;
  ground.renderingGroupId = 0;
  if (parent) ground.parent = parent;

  const dataUrl = cv.toDataURL('image/jpeg', 0.92);
  const tex = new Texture(dataUrl, scene, false, true, Texture.BILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;

  const mat = new PBRMaterial(`${name}_mat`, scene);
  mat.albedoTexture = tex;
  mat.albedoColor = tint.clone();
  mat.metallic = 0.02;
  mat.roughness = 0.88;
  mat.ambientColor = new Color3(0.42, 0.42, 0.42);
  ground.material = mat;

  let unsub = null;
  if (atmosphere) {
    unsub = atmosphere.onWetness((_r, wet) => {
      mat.roughness = Math.max(0.28, 0.88 * (1 - wet * 0.62));
      mat.metallic = 0.02 + wet * 0.22;
      const dark = 1 - wet * 0.14;
      mat.albedoColor = tint.scale(dark);
    });
  }

  return {
    mesh: ground,
    mat,
    tex,
    dispose() {
      if (unsub) unsub();
      tex.dispose();
      mat.dispose();
      ground.dispose();
    },
  };
}
