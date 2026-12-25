import {
  MeshBuilder,
  PBRMaterial,
  StandardMaterial,
  Texture,
  Color3,
  Vector3,
  PointLight,
  TransformNode,
  DynamicTexture,
  ShaderMaterial,
  Effect,
} from '@babylonjs/core';

export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Soft radial ground light pool texture (cached)
let cachedPoolTex = null;
function getLightPoolTexture(scene) {
  if (cachedPoolTex) return cachedPoolTex;
  const dt = new DynamicTexture('lampPoolTex', { width: 128, height: 128 }, scene, false);
  const ctx = dt.getContext();
  ctx.clearRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  dt.update();
  dt.hasAlpha = true;
  cachedPoolTex = dt;
  return dt;
}

// Smooth volumetric lamp cone shader (fades cleanly at bottom and grazing edges!)
Effect.ShadersStore['lampConeVertexShader'] = `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec2 uv;
  uniform mat4 world;
  uniform mat4 worldViewProjection;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main(void) {
    vUv = uv;
    vPosW = (world * vec4(position, 1.0)).xyz;
    vNormalW = normalize(mat3(world) * normal);
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }
`;
Effect.ShadersStore['lampConeFragmentShader'] = `
  precision highp float;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  uniform vec3 uCamPos;
  uniform vec3 uColor;
  uniform float uAlpha;
  void main(void) {
    vec3 viewDir = normalize(uCamPos - vPosW);
    float edge = pow(abs(dot(normalize(vNormalW), viewDir)), 1.65);
    float vert = smoothstep(0.0, 0.58, vUv.y) * (1.0 - smoothstep(0.9, 1.0, vUv.y) * 0.35);
    float a = edge * vert * uAlpha;
    gl_FragColor = vec4(uColor * a * 1.45, a);
  }
`;

export function createTexturedGround(scene, atmosphere, opts) {
  const { width, depth, textureUrl, tileU = 8, tileV = 8, tint, y = 0, name = 'ground', parent } = opts;
  const ground = MeshBuilder.CreateGround(name, { width, height: depth, subdivisions: opts.subdivisions ?? 1 }, scene);
  ground.position.y = y;
  ground.receiveShadows = true;
  ground.isPickable = true;
  if (parent) ground.parent = parent;

  const mat = new PBRMaterial(`${name}_mat`, scene);
  const tex = new Texture(textureUrl, scene);
  tex.uScale = tileU;
  tex.vScale = tileV;
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  mat.albedoTexture = tex;
  mat.albedoColor = tint || new Color3(0.95, 0.95, 0.95);
  mat.metallic = 0.02;
  mat.roughness = opts.roughness ?? 0.86;
  mat.ambientColor = new Color3(0.45, 0.45, 0.45);
  if (opts.emissiveColor) mat.emissiveColor = opts.emissiveColor;
  ground.material = mat;

  let unsub = null;
  if (opts.reactToRain !== false && atmosphere) {
    unsub = atmosphere.onWetness((roughness, wet) => {
      mat.roughness = Math.max(0.28, (opts.roughness ?? 0.86) * (1 - wet * 0.62));
      mat.metallic = 0.02 + wet * (opts.wetMetallic ?? 0.18);
      const dark = 1 - wet * 0.14;
      mat.albedoColor = tint ? tint.scale(dark) : new Color3(dark, dark, dark);
    });
  }

  return {
    mesh: ground,
    mat,
    dispose() {
      if (unsub) unsub();
    },
  };
}

export function createRoadStrip(scene, atmosphere, opts) {
  const { width, depth, x = 0, z = 0, y = 0.015, textureUrl, tileU = 2, tileV = 10, name = 'road', parent, tint } = opts;
  const g = createTexturedGround(scene, atmosphere, {
    width,
    depth,
    textureUrl,
    tileU,
    tileV,
    tint: tint || new Color3(0.88, 0.89, 0.92),
    y,
    name,
    parent,
    wetMetallic: 0.24,
    roughness: opts.roughness ?? 0.78,
  });
  g.mesh.position.x = x;
  g.mesh.position.z = z;
  return g;
}

function createWallTexture(scene, name, baseColor, seed = 7) {
  const rng = mulberry32(seed);
  const dt = new DynamicTexture(name, { width: 128, height: 128 }, scene, false);
  const ctx = dt.getContext();
  const r = Math.round(baseColor.r * 255);
  const g = Math.round(baseColor.g * 255);
  const b = Math.round(baseColor.b * 255);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle horizontal concrete / siding bands + weathering speckles
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = `rgba(0,0,0,${0.06 + rng() * 0.08})`;
    ctx.fillRect(0, y, 128, 2);
    ctx.fillStyle = `rgba(255,255,255,${0.02 + rng() * 0.04})`;
    ctx.fillRect(0, y + 2, 128, 3);
  }
  for (let i = 0; i < 420; i++) {
    const px = Math.floor(rng() * 128);
    const py = Math.floor(rng() * 128);
    const dark = rng() > 0.45;
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(px, py, 2 + Math.floor(rng() * 3), 2 + Math.floor(rng() * 4));
  }
  // Baseboard grime gradient
  const gr = ctx.createLinearGradient(0, 96, 0, 128);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 96, 128, 32);
  dt.update();
  return dt;
}

function createWindowTexture(scene, name, litRows = 3, litCols = 4, seed = 13) {
  const rng = mulberry32(seed);
  const dt = new DynamicTexture(name, { width: 128, height: 128 }, scene, false);
  const ctx = dt.getContext();
  ctx.fillStyle = '#181e28';
  ctx.fillRect(0, 0, 128, 128);
  const cw = 128 / litCols;
  const ch = 128 / litRows;
  for (let r = 0; r < litRows; r++) {
    for (let c = 0; c < litCols; c++) {
      const lit = rng() > 0.58;
      ctx.fillStyle = lit ? '#ffca78' : '#263244';
      ctx.fillRect(c * cw + 7, r * ch + 9, cw - 14, ch - 18);
      ctx.strokeStyle = '#0c1017';
      ctx.lineWidth = 3;
      ctx.strokeRect(c * cw + 7, r * ch + 9, cw - 14, ch - 18);
      // Window sill highlight
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(c * cw + 6, (r + 1) * ch - 9, cw - 12, 3);
    }
  }
  dt.update();
  return dt;
}

export function createPbrBuilding(scene, atmosphere, shadowGen, opts) {
  const {
    name = 'bldg',
    parent,
    x = 0,
    z = 0,
    w = 7,
    h = 4.6,
    d = 5.5,
    wallColor = new Color3(0.46, 0.44, 0.41),
    roofColor = new Color3(0.24, 0.25, 0.27),
    pitched = false,
    seed = 42,
    litWindows = true,
    windowRows = 2,
    windowCols = 3,
    doorSide = 'south',
  } = opts;

  const root = new TransformNode(name, scene);
  root.position.set(x, 0, z);
  if (parent) root.parent = parent;

  const wallTex = createWallTexture(scene, `${name}_wtex`, wallColor, seed);
  const wallMat = new PBRMaterial(`${name}_wallMat`, scene);
  wallMat.albedoTexture = wallTex;
  wallMat.roughness = 0.9;
  wallMat.metallic = 0.04;

  const body = MeshBuilder.CreateBox(`${name}_body`, { width: w, height: h, depth: d }, scene);
  body.position.y = h * 0.5;
  body.material = wallMat;
  body.receiveShadows = true;
  body.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(body, false);

  const roofMat = new PBRMaterial(`${name}_roofMat`, scene);
  roofMat.albedoColor = roofColor;
  roofMat.roughness = 0.82;
  roofMat.metallic = 0.14;

  if (pitched) {
    const roof = MeshBuilder.CreateCylinder(
      `${name}_roof`,
      { diameter: d * 1.15, height: w + 0.7, tessellation: 3 },
      scene,
    );
    roof.rotation.z = Math.PI / 2;
    roof.rotation.x = Math.PI / 6;
    roof.scaling.set(1.0, 1.0, 0.55);
    roof.position.y = h + d * 0.16;
    roof.material = roofMat;
    roof.parent = root;
    if (shadowGen) shadowGen.addShadowCaster(roof, false);
  } else {
    const cap = MeshBuilder.CreateBox(`${name}_cap`, { width: w + 0.36, height: 0.38, depth: d + 0.36 }, scene);
    cap.position.y = h + 0.19;
    cap.material = roofMat;
    cap.parent = root;
    if (shadowGen) shadowGen.addShadowCaster(cap, false);

    const hvac = MeshBuilder.CreateBox(`${name}_hvac`, { width: w * 0.24, height: 0.85, depth: d * 0.24 }, scene);
    hvac.position.set(w * 0.2, h + 0.72, -d * 0.15);
    hvac.material = roofMat;
    hvac.parent = root;
  }

  let unsub = null;
  if (litWindows) {
    const winTex = createWindowTexture(scene, `${name}_winTex`, windowRows, windowCols, seed);
    const winMat = new StandardMaterial(`${name}_winMat`, scene);
    winMat.diffuseTexture = winTex;
    winMat.emissiveTexture = winTex;
    winMat.emissiveColor = new Color3(0.45, 0.38, 0.3);
    winMat.specularColor = new Color3(0.3, 0.35, 0.42);

    const addFacade = (fx, fz, fw, rotY) => {
      const p = MeshBuilder.CreatePlane(`${name}_win_${rotY.toFixed(1)}`, { width: fw, height: Math.max(1.5, h - 1.5) }, scene);
      p.position.set(fx, h * 0.56, fz);
      p.rotation.y = rotY;
      p.material = winMat;
      p.parent = root;
    };
    addFacade(0, -d * 0.5 - 0.04, w * 0.84, 0);
    addFacade(w * 0.5 + 0.04, 0, d * 0.8, Math.PI / 2);
    addFacade(-w * 0.5 - 0.04, 0, d * 0.8, -Math.PI / 2);

    if (atmosphere) {
      unsub = atmosphere.onLampFactor((lf) => {
        const em = 0.28 + Math.min(1.2, lf) * 0.92;
        winMat.emissiveColor.set(em, em * 0.85, em * 0.64);
      });
    }
  }

  if (doorSide !== 'none') {
    const doorMat = new PBRMaterial(`${name}_doorMat`, scene);
    doorMat.albedoColor = new Color3(0.22, 0.17, 0.13);
    doorMat.roughness = 0.8;
    const door = MeshBuilder.CreateBox(`${name}_door`, { width: 1.4, height: 2.25, depth: 0.18 }, scene);
    door.material = doorMat;
    door.parent = root;
    const step = MeshBuilder.CreateBox(`${name}_step`, { width: 2.2, height: 0.16, depth: 1.1 }, scene);
    step.material = roofMat;
    step.parent = root;
    if (doorSide === 'south') {
      door.position.set(0, 1.12, -d * 0.5 - 0.02);
      step.position.set(0, 0.08, -d * 0.5 - 0.45);
    } else if (doorSide === 'east') {
      door.rotation.y = Math.PI / 2;
      door.position.set(w * 0.5 + 0.02, 1.12, 0);
      step.rotation.y = Math.PI / 2;
      step.position.set(w * 0.5 + 0.45, 0.08, 0);
    } else if (doorSide === 'west') {
      door.rotation.y = -Math.PI / 2;
      door.position.set(-w * 0.5 - 0.02, 1.12, 0);
      step.rotation.y = -Math.PI / 2;
      step.position.set(-w * 0.5 - 0.45, 0.08, 0);
    }
  }

  return {
    root,
    box: { x0: x - w * 0.5, x1: x + w * 0.5, z0: z - d * 0.5, z1: z + d * 0.5 },
    dispose() {
      if (unsub) unsub();
    },
  };
}

/**
 * 3D streetlamp with warm practical PointLight, silky gradient volumetric cone, and soft ground pool.
 */
export function createStreetLamp(scene, atmosphere, shadowGen, opts) {
  const {
    name = 'lamp', parent, x = 0, z = 0, height = 5.4, armDir = 1,
    flicker = false, color = new Color3(1.0, 0.74, 0.38), range = 16,
    spriteUrl = null, flip = false, withLight = true,
  } = opts;

  const root = new TransformNode(name, scene);
  root.position.set(x, 0, z);
  if (parent) root.parent = parent;

  let bulbX = armDir * 1.28;
  let bulbY = height - 0.26;
  let glowSpr = null;

  if (spriteUrl) {
    // Authentic painted streetlamp sprite (SRC-059)
    const w = height * (51 / 139);
    const poleSpr = MeshBuilder.CreatePlane(`${name}_spr`, { width: w, height, sideOrientation: 2 }, scene);
    poleSpr.position.y = height * 0.5;
    if (flip) poleSpr.scaling.x = -1;
    poleSpr.billboardMode = 7; // BILLBOARDMODE_ALL
    poleSpr.parent = root;
    poleSpr.isPickable = false;
    poleSpr.renderingGroupId = 2;
    const pTex = new Texture(spriteUrl, scene, true, true, Texture.NEAREST_SAMPLINGMODE);
    pTex.hasAlpha = true;
    const pMat = new StandardMaterial(`${name}_sprMat`, scene);
    pMat.diffuseTexture = pTex;
    pMat.opacityTexture = pTex;
    pMat.useAlphaFromDiffuseTexture = true;
    pMat.transparencyMode = 1; // ALPHATEST
    pMat.alphaCutOff = 0.35;
    pMat.specularColor = Color3.Black();
    pMat.ambientColor = new Color3(0.65, 0.65, 0.65);
    pMat.emissiveColor = new Color3(0.18, 0.17, 0.19);
    poleSpr.material = pMat;

    // Soft additive bulb glow pinned cleanly to the lamp hood pixel coordinate
    const hoodGlow = MeshBuilder.CreatePlane(`${name}_hglow`, { width: 1.9, height: 1.9 }, scene);
    hoodGlow.parent = poleSpr;
    hoodGlow.position.set(-0.22 * w, height * 0.42, -0.05);
    hoodGlow.isPickable = false;
    hoodGlow.renderingGroupId = 2;
    const hgMat = new StandardMaterial(`${name}_hgMat`, scene);
    hgMat.diffuseTexture = getLightPoolTexture(scene);
    hgMat.useAlphaFromDiffuseTexture = true;
    hgMat.disableLighting = true;
    hgMat.disableDepthWrite = true;
    hgMat.emissiveColor = color.clone();
    hgMat.alpha = 0.72;
    hgMat.alphaMode = 2;
    hoodGlow.material = hgMat;
    glowSpr = { mesh: hoodGlow, mat: hgMat };

    // Approximate world offset along camera-right axis for ground pool & cone
    bulbX = flip ? 0.35 : -0.35;
    bulbY = height * 0.78;
  } else {
    const metalMat = new PBRMaterial(`${name}_metal`, scene);
    metalMat.albedoColor = new Color3(0.16, 0.18, 0.21);
    metalMat.metallic = 0.72;
    metalMat.roughness = 0.48;

    const pole = MeshBuilder.CreateCylinder(`${name}_pole`, { diameterTop: 0.12, diameterBottom: 0.2, height, tessellation: 8 }, scene);
    pole.position.y = height * 0.5;
    pole.material = metalMat;
    pole.parent = root;
    pole.renderingGroupId = 2;
    if (shadowGen) shadowGen.addShadowCaster(pole, false);

    const base = MeshBuilder.CreateCylinder(`${name}_base`, { diameter: 0.44, height: 0.35, tessellation: 8 }, scene);
    base.position.y = 0.175;
    base.material = metalMat;
    base.parent = root;
    base.renderingGroupId = 2;

    const arm = MeshBuilder.CreateBox(`${name}_arm`, { width: 1.45, height: 0.1, depth: 0.1 }, scene);
    arm.position.set(armDir * 0.65, height - 0.1, 0);
    arm.material = metalMat;
    arm.parent = root;
    arm.renderingGroupId = 2;

    const bulb = MeshBuilder.CreateSphere(`${name}_bulb`, { diameter: 0.34, segments: 8 }, scene);
    bulb.position.set(bulbX, bulbY, 0);
    bulb.parent = root;
    bulb.renderingGroupId = 2;
    const bulbMat = new StandardMaterial(`${name}_bulbMat`, scene);
    bulbMat.disableLighting = true;
    bulbMat.emissiveColor = color.clone();
    bulb.material = bulbMat;
    glowSpr = { mesh: bulb, mat: bulbMat, solid: true };
  }

  // Silky Fresnel + vertical gradient cone
  const cone = MeshBuilder.CreateCylinder(
    `${name}_cone`,
    { diameterTop: 0.3, diameterBottom: 5.2, height: bulbY, tessellation: 20, openEnded: true },
    scene,
  );
  cone.position.set(bulbX, bulbY * 0.5, 0);
  cone.parent = root;
  cone.isPickable = false;
  cone.renderingGroupId = 2;
  const coneMat = new ShaderMaterial(`${name}_coneMat`, scene, 'lampCone', {
    attributes: ['position', 'normal', 'uv'],
    uniforms: ['world', 'worldViewProjection', 'uCamPos', 'uColor', 'uAlpha'],
    needAlphaBlending: true,
  });
  coneMat.setColor3('uColor', color);
  coneMat.setFloat('uAlpha', 0.16);
  coneMat.setVector3('uCamPos', scene.activeCamera ? scene.activeCamera.globalPosition : new Vector3(0, 12, -16));
  coneMat.onBindObservable.add(() => {
    if (scene.activeCamera) coneMat.setVector3('uCamPos', scene.activeCamera.globalPosition);
  });
  coneMat.backFaceCulling = false;
  coneMat.depthWrite = false;
  coneMat.alphaMode = 2;
  cone.material = coneMat;

  // Soft additive ground pool glow (renderingGroupId = 0 so it sits cleanly under sprites/feet)
  const pool = MeshBuilder.CreateGround(`${name}_pool`, { width: 8.6, height: 8.6 }, scene);
  pool.position.set(bulbX, 0.04, 0);
  pool.parent = root;
  pool.isPickable = false;
  pool.renderingGroupId = 0;
  const poolMat = new StandardMaterial(`${name}_poolMat`, scene);
  poolMat.diffuseTexture = getLightPoolTexture(scene);
  poolMat.useAlphaFromDiffuseTexture = true;
  poolMat.disableLighting = true;
  poolMat.disableDepthWrite = true;
  poolMat.emissiveColor = color.clone();
  poolMat.alpha = 0.28;
  poolMat.alphaMode = 2;
  pool.material = poolMat;

  // Only allocate real dynamic PointLight when requested (keeps scene well under WebGL2 14-UBO limit!)
  let light = null;
  if (withLight) {
    light = new PointLight(`${name}_plight`, new Vector3(x + bulbX, bulbY - 0.1, z), scene);
    light.diffuse = color.clone();
    light.specular = color.scale(0.32);
    light.range = range;
    light.intensity = 2.4;
  }

  let baseFactor = 1;
  const unsub = atmosphere
    ? atmosphere.onLampFactor((lf) => {
        baseFactor = lf;
        if (light) light.intensity = 2.6 * lf;
        coneMat.setFloat('uAlpha', Math.min(0.18, lf * 0.14));
        poolMat.alpha = Math.min(0.34, lf * 0.28);
        cone.setEnabled(lf > 0.05);
        pool.setEnabled(lf > 0.05);
        if (glowSpr) {
          glowSpr.mesh.setEnabled(lf > 0.05);
          if (glowSpr.solid) glowSpr.mat.emissiveColor = color.scale(0.3 + lf * 0.95);
          else glowSpr.mat.alpha = Math.min(0.85, lf * 0.72);
        }
      })
    : null;

  const phase = (x * 0.73 + z * 0.41) % 6.28;
  return {
    root,
    light,
    circle: { x, z, r: 0.35 },
    update(time) {
      if (!flicker) return;
      const w = Math.sin(time * 9.3 + phase) * Math.sin(time * 23.1 + phase * 1.7);
      const mul = w > 0.72 ? 0.3 : w > 0.55 ? 0.68 : 1.0;
      if (light) light.intensity = 2.6 * baseFactor * mul;
      coneMat.setFloat('uAlpha', Math.min(0.18, baseFactor * 0.14 * mul));
      poolMat.alpha = Math.min(0.34, baseFactor * 0.28 * mul);
      if (glowSpr && !glowSpr.solid) glowSpr.mat.alpha = Math.min(0.85, baseFactor * 0.72 * mul);
    },
    dispose() {
      if (unsub) unsub();
      if (light) light.dispose();
    },
  };
}

export function resolveCollisions(x, z, radius, bounds, boxes = [], circles = []) {
  let rx = Math.max(bounds.x0 + radius, Math.min(bounds.x1 - radius, x));
  let rz = Math.max(bounds.z0 + radius, Math.min(bounds.z1 - radius, z));

  for (const b of boxes) {
    const cx = Math.max(b.x0, Math.min(b.x1, rx));
    const cz = Math.max(b.z0, Math.min(b.z1, rz));
    const dx = rx - cx;
    const dz = rz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 0.00001) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      } else {
        const left = Math.abs(rx - b.x0);
        const right = Math.abs(b.x1 - rx);
        const back = Math.abs(b.z1 - rz);
        const front = Math.abs(rz - b.z0);
        const m = Math.min(left, right, back, front);
        if (m === left) rx = b.x0 - radius;
        else if (m === right) rx = b.x1 + radius;
        else if (m === front) rz = b.z0 - radius;
        else rz = b.z1 + radius;
      }
    }
  }

  for (const c of circles) {
    const dx = rx - c.x;
    const dz = rz - c.z;
    const minD = radius + c.r;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD * minD && d2 > 0.00001) {
      const d = Math.sqrt(d2);
      const push = minD - d;
      rx += (dx / d) * push;
      rz += (dz / d) * push;
    }
  }

  return { x: rx, z: rz };
}
