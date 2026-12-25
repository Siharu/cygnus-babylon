import {
  MeshBuilder,
  Mesh,
  StandardMaterial,
  Texture,
  Color3,
  Matrix,
  Material,
  DynamicTexture,
  TransformNode,
  VertexBuffer,
} from '@babylonjs/core';

let cachedShadowTex = null;
function getContactShadowTexture(scene) {
  if (cachedShadowTex) return cachedShadowTex;
  const dt = new DynamicTexture('contactShadowTex', { width: 64, height: 64 }, scene, false);
  const ctx = dt.getContext();
  ctx.clearRect(0, 0, 64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(6,8,12,0.58)');
  g.addColorStop(0.55, 'rgba(6,8,12,0.28)');
  g.addColorStop(1, 'rgba(6,8,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  dt.update();
  dt.hasAlpha = true;
  cachedShadowTex = dt;
  return dt;
}

let cachedGlowTex = null;
export function getSoftGlowTexture(scene) {
  if (cachedGlowTex) return cachedGlowTex;
  const dt = new DynamicTexture('softGlowTex', { width: 64, height: 64 }, scene, false);
  const ctx = dt.getContext();
  ctx.clearRect(0, 0, 64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.42)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  dt.update();
  dt.hasAlpha = true;
  cachedGlowTex = dt;
  return dt;
}

export function createPixelTexture(scene, url, opts = {}) {
  const sampling = opts.smooth ? Texture.BILINEAR_SAMPLINGMODE : Texture.NEAREST_SAMPLINGMODE;
  const tex = new Texture(url, scene, true, true, sampling);
  tex.hasAlpha = true;
  tex.wrapU = opts.wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = opts.wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  if (opts.aniso) tex.anisotropicFilteringLevel = opts.aniso;
  return tex;
}

function flipPlaneUVs(plane) {
  const uvs = plane.getVerticesData(VertexBuffer.UVKind);
  if (!uvs) return;
  const next = new Float32Array(uvs.length);
  for (let i = 0; i < uvs.length; i += 2) {
    next[i] = 1 - uvs[i];
    next[i + 1] = uvs[i + 1];
  }
  plane.setVerticesData(VertexBuffer.UVKind, next);
}

/**
 * Screen-aligned pixel-crisp isometric sprite with exact (ax, ay) anchor, layer ordering, and optional flip.
 * Matches Three.js Sprite rendering used across Cygnus buildings, POIs, and cutaway interiors.
 * ax: 0..1 from LEFT, ay: 0..1 from BOTTOM.
 */
export function createIsoSprite(scene, url, opts = {}) {
  const width = opts.width ?? 4;
  const height = opts.height ?? 4;
  const flip = Boolean(opts.flip);
  const rawAx = opts.ax ?? 0.5;
  const ax = flip ? 1 - rawAx : rawAx;
  const ay = opts.ay ?? 0.0;
  const layer = opts.layer || 'prop'; // 'floor' | 'decal' | 'wall' | 'wallart' | 'prop' | 'building'

  const root = new TransformNode(opts.name || 'isoSpr', scene);
  if (opts.parent) root.parent = opts.parent;
  if (opts.position) root.position.copyFrom(opts.position);

  const plane = MeshBuilder.CreatePlane(
    (opts.name || 'isoSpr') + '_q',
    { width, height, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  // Shift geometry so local anchor (ax, ay) sits at (0, 0, 0)
  plane.bakeTransformIntoVertices(Matrix.Translation((0.5 - ax) * width, (0.5 - ay) * height, 0));
  if (flip) flipPlaneUVs(plane);
  plane.billboardMode = opts.billboard === false ? Mesh.BILLBOARDMODE_NONE : (opts.billboardMode ?? Mesh.BILLBOARDMODE_ALL);
  plane.parent = root;
  plane.isPickable = false;

  const tex = createPixelTexture(scene, url, { smooth: opts.smooth });
  const mat = new StandardMaterial((opts.name || 'isoSpr') + '_m', scene);
  mat.diffuseTexture = tex;
  mat.opacityTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.transparencyMode = Material.MATERIAL_ALPHATEST;
  mat.alphaCutOff = opts.alphaCutOff ?? 0.38;
  mat.backFaceCulling = false;
  mat.specularColor = Color3.Black();
  mat.ambientColor = new Color3(0.68, 0.68, 0.68);
  mat.emissiveColor = opts.emissive || new Color3(0.18, 0.17, 0.19);
  if (opts.tint) mat.diffuseColor = opts.tint;
  if (opts.unlit) {
    mat.disableLighting = true;
    mat.emissiveColor = opts.tint || Color3.White();
  }
  plane.material = mat;

  // Render layer assignment matching Three.js interior & outdoor painter contract
  if (layer === 'floor') {
    plane.renderingGroupId = 0;
    mat.disableDepthWrite = true;
    plane.alphaIndex = opts.alphaIndex ?? -100;
  } else if (layer === 'decal') {
    plane.renderingGroupId = 0;
    mat.disableDepthWrite = true;
    plane.alphaIndex = opts.alphaIndex ?? -40;
  } else if (layer === 'wall') {
    plane.renderingGroupId = 1;
    mat.disableDepthWrite = true;
    // Sort back-to-front in Babylon space (larger x - z is nearer camera at (+d,+d,-d))
    plane.alphaIndex = opts.alphaIndex ?? Math.round((root.position.x - root.position.z) * 10);
  } else if (layer === 'wallart') {
    plane.renderingGroupId = 1;
    mat.disableDepthWrite = true;
    plane.alphaIndex = opts.alphaIndex ?? 1000;
  } else {
    plane.renderingGroupId = 2;
    plane.alphaIndex = opts.alphaIndex ?? 0;
  }

  let contact = null;
  if (opts.contactShadow && layer !== 'floor' && layer !== 'decal' && layer !== 'wall' && layer !== 'wallart') {
    contact = MeshBuilder.CreateGround(
      (opts.name || 'isoSpr') + '_cs',
      { width: width * (opts.shadowScale ?? 0.68), height: width * (opts.shadowScale ?? 0.42) },
      scene,
    );
    contact.position.y = 0.025;
    contact.parent = root;
    contact.isPickable = false;
    contact.renderingGroupId = 0;
    const cm = new StandardMaterial((opts.name || 'isoSpr') + '_csm', scene);
    cm.diffuseTexture = getContactShadowTexture(scene);
    cm.useAlphaFromDiffuseTexture = true;
    cm.disableLighting = true;
    cm.disableDepthWrite = true;
    contact.material = cm;
  }

  let proxy = null;
  if (opts.shadowGen && opts.shadowProxy && (layer === 'prop' || layer === 'building')) {
    proxy = MeshBuilder.CreateCylinder(
      (opts.name || 'isoSpr') + '_sp',
      { diameter: Math.max(0.5, width * 0.34), height: Math.max(1.0, height * 0.72), tessellation: 8 },
      scene,
    );
    proxy.position.y = height * 0.36;
    proxy.parent = root;
    proxy.isPickable = false;
    proxy.visibility = 0.0005;
    opts.shadowGen.addShadowCaster(proxy, false);
  }

  return {
    root,
    plane,
    mat,
    tex,
    contact,
    proxy,
    setFlipX(flipped) {
      plane.scaling.x = flipped ? -1 : 1;
    },
    dispose() {
      if (proxy && opts.shadowGen) opts.shadowGen.removeShadowCaster(proxy);
      root.dispose(false, true);
    },
  };
}

/**
 * Ground-pivoted upright billboard sprite (convenience wrapper used for foliage, rocks, and props).
 */
export function createPixelBillboard(scene, url, opts = {}) {
  if (opts.billboard === false) {
    return createIsoSprite(scene, url, { ...opts, billboard: false, layer: opts.layer || 'prop' });
  }
  const width = opts.width ?? 2;
  const height = opts.height ?? 2;
  const root = new TransformNode(opts.name || 'spriteNode', scene);
  if (opts.parent) root.parent = opts.parent;
  if (opts.position) root.position.copyFrom(opts.position);

  const plane = MeshBuilder.CreatePlane(
    (opts.name || 'sprite') + '_quad',
    { width, height, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  plane.bakeTransformIntoVertices(Matrix.Translation(0, height * 0.5, 0));
  plane.billboardMode = Mesh.BILLBOARDMODE_Y;
  plane.parent = root;
  plane.isPickable = false;
  plane.renderingGroupId = opts.renderingGroupId ?? 2;

  const tex = createPixelTexture(scene, url);
  const mat = new StandardMaterial((opts.name || 'sprite') + '_mat', scene);
  mat.diffuseTexture = tex;
  mat.opacityTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.transparencyMode = Material.MATERIAL_ALPHATEST;
  mat.alphaCutOff = opts.alphaCutOff ?? 0.4;
  mat.backFaceCulling = false;
  mat.specularColor = Color3.Black();
  mat.ambientColor = new Color3(0.65, 0.65, 0.65);
  mat.emissiveColor = opts.emissive || new Color3(0.18, 0.17, 0.19);
  if (opts.diffuseTint) mat.diffuseColor = opts.diffuseTint;
  plane.material = mat;

  let contact = null;
  if (opts.contactShadow !== false) {
    contact = MeshBuilder.CreateGround(
      (opts.name || 'sprite') + '_cshadow',
      { width: width * (opts.shadowScale ?? 0.72), height: width * (opts.shadowScale ?? 0.46) },
      scene,
    );
    contact.position.y = 0.025;
    contact.parent = root;
    contact.isPickable = false;
    contact.renderingGroupId = 0;
    const cm = new StandardMaterial((opts.name || 'sprite') + '_csmat', scene);
    cm.diffuseTexture = getContactShadowTexture(scene);
    cm.useAlphaFromDiffuseTexture = true;
    cm.disableLighting = true;
    cm.disableDepthWrite = true;
    contact.material = cm;
  }

  let proxy = null;
  if (opts.shadowGen && opts.shadowProxy) {
    proxy = MeshBuilder.CreateCylinder(
      (opts.name || 'sprite') + '_shproxy',
      { diameter: Math.max(0.45, width * 0.35), height: Math.max(0.8, height * 0.8), tessellation: 8 },
      scene,
    );
    proxy.position.y = height * 0.4;
    proxy.parent = root;
    proxy.isPickable = false;
    proxy.visibility = 0.0005;
    opts.shadowGen.addShadowCaster(proxy, false);
  }

  return {
    root,
    plane,
    mat,
    tex,
    contact,
    proxy,
    setFlipX(flipped) {
      plane.scaling.x = flipped ? -1 : 1;
    },
    dispose() {
      if (proxy && opts.shadowGen) opts.shadowGen.removeShadowCaster(proxy);
      root.dispose(false, true);
    },
  };
}

/**
 * Soft additive glow sprite for windows, monitors, beacons & lanterns.
 */
export function createGlowSprite(scene, opts = {}) {
  const size = opts.size ?? 2.4;
  const plane = MeshBuilder.CreatePlane(opts.name || 'glowSpr', { width: size, height: size }, scene);
  if (opts.parent) plane.parent = opts.parent;
  if (opts.position) plane.position.copyFrom(opts.position);
  plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
  plane.isPickable = false;
  plane.renderingGroupId = opts.renderingGroupId ?? 2;

  const mat = new StandardMaterial((opts.name || 'glowSpr') + '_m', scene);
  mat.diffuseTexture = getSoftGlowTexture(scene);
  mat.useAlphaFromDiffuseTexture = true;
  mat.disableLighting = true;
  mat.disableDepthWrite = true;
  mat.emissiveColor = opts.color ? opts.color.clone() : new Color3(1.0, 0.72, 0.36);
  mat.alpha = opts.alpha ?? 0.42;
  mat.alphaMode = 2; // ALPHA_ADD
  plane.material = mat;
  return { mesh: plane, mat, baseAlpha: opts.alpha ?? 0.42 };
}

/**
 * 8-direction animated spritesheet billboard (rows: N, NE, E, SE, S, SW, W, NW).
 */
export class AnimatedSprite8D {
  constructor(scene, opts) {
    this.scene = scene;
    this.width = opts.width ?? 1.4;
    this.height = opts.height ?? 2.1;
    this.sheets = {};
    this.currentAction = null;
    this.frameTimer = 0;
    this.frameIndex = 0;
    this.dirRow = 4; // S (facing camera)
    this.flashTimer = 0;

    this.root = new TransformNode(opts.name || 'anim8d', scene);
    if (opts.parent) this.root.parent = opts.parent;

    this.plane = MeshBuilder.CreatePlane(
      (opts.name || 'anim8d') + '_quad',
      { width: this.width, height: this.height, sideOrientation: Mesh.DOUBLESIDE },
      scene,
    );
    this.plane.bakeTransformIntoVertices(Matrix.Translation(0, this.height * 0.5, 0));
    this.plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.plane.parent = this.root;
    this.plane.isPickable = false;
    this.plane.renderingGroupId = 2;

    this.mat = new StandardMaterial((opts.name || 'anim8d') + '_mat', scene);
    this.mat.useAlphaFromDiffuseTexture = true;
    this.mat.transparencyMode = Material.MATERIAL_ALPHATEST;
    this.mat.alphaCutOff = opts.alphaCutOff ?? 0.38;
    this.mat.backFaceCulling = false;
    this.mat.specularColor = Color3.Black();
    this.mat.ambientColor = new Color3(0.65, 0.65, 0.65);
    this.baseEmissive = opts.emissive ? opts.emissive.clone() : new Color3(0.24, 0.24, 0.26);
    this.mat.emissiveColor = this.baseEmissive.clone();
    this.plane.material = this.mat;

    // Ground contact disc
    this.contact = MeshBuilder.CreateGround(
      (opts.name || 'anim8d') + '_cshadow',
      { width: this.width * 0.72, height: this.width * 0.52 },
      scene,
    );
    this.contact.position.y = 0.03;
    this.contact.parent = this.root;
    this.contact.isPickable = false;
    this.contact.renderingGroupId = 0;
    const cm = new StandardMaterial((opts.name || 'anim8d') + '_csmat', scene);
    cm.diffuseTexture = getContactShadowTexture(scene);
    cm.useAlphaFromDiffuseTexture = true;
    cm.disableLighting = true;
    cm.disableDepthWrite = true;
    this.contact.material = cm;

    // Thin shadow caster proxy
    this.proxy = null;
    this.shadowGen = opts.shadowGen || null;
    if (this.shadowGen) {
      this.proxy = MeshBuilder.CreateCylinder(
        (opts.name || 'anim8d') + '_shproxy',
        { diameter: Math.max(0.45, this.width * 0.42), height: this.height * 0.86, tessellation: 8 },
        scene,
      );
      this.proxy.position.y = this.height * 0.43;
      this.proxy.parent = this.root;
      this.proxy.isPickable = false;
      this.proxy.visibility = 0.0005;
      this.shadowGen.addShadowCaster(this.proxy, false);
    }

    for (const [name, cfg] of Object.entries(opts.actions || {})) {
      const tex = createPixelTexture(scene, cfg.url);
      this.sheets[name] = {
        tex,
        cols: cfg.cols,
        rows: cfg.rows ?? 8,
        fps: cfg.fps ?? 9,
        loop: cfg.loop !== false,
      };
    }

    const first = Object.keys(this.sheets)[0];
    if (first) this.setAction(first, true);
  }

  setAction(name, reset = false) {
    const resolved = this.sheets[name] ? name : Object.keys(this.sheets)[0];
    if (!resolved) return;
    if (this.currentAction === resolved && !reset) return;
    this.currentAction = resolved;
    this.frameTimer = 0;
    this.frameIndex = 0;
    const s = this.sheets[resolved];
    this.mat.diffuseTexture = s.tex;
    this.mat.opacityTexture = s.tex;
    s.tex.uScale = 1 / s.cols;
    s.tex.vScale = 1 / s.rows;
    this._applyUV();
  }

  /**
   * Projects Babylon facing vector (dx, dz) onto active camera screen basis { fwdX, fwdZ, rightX, rightZ }.
   */
  setFacingWithBasis(dx, dz, basis) {
    if (dx * dx + dz * dz < 0.0004 || !basis) return;
    const sx = dx * basis.rightX + dz * basis.rightZ;
    const sy = dx * basis.fwdX + dz * basis.fwdZ;
    const angle = Math.atan2(sx, sy); // 0 = N (screen UP), +pi/2 = E (screen RIGHT), pi = S (screen DOWN)
    this.dirRow = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
    this._applyUV();
  }

  // Legacy helper kept for compatibility
  setFacingVector(dx, dz, cameraAlpha) {
    const camDelta = cameraAlpha + Math.PI / 2;
    const worldAngle = Math.atan2(dx, dz);
    let rel = worldAngle + camDelta;
    while (rel < 0) rel += Math.PI * 2;
    while (rel >= Math.PI * 2) rel -= Math.PI * 2;
    this.dirRow = Math.round(rel / (Math.PI / 4)) % 8;
    this._applyUV();
  }

  triggerFlash(color = new Color3(1.0, 0.9, 0.72), duration = 0.14) {
    this.flashTimer = duration;
    this.mat.emissiveColor = color.clone();
  }

  setVisible(visible) {
    this.root.setEnabled(Boolean(visible));
  }

  update(dt) {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.mat.emissiveColor = this.baseEmissive.clone();
      }
    }
    const s = this.sheets[this.currentAction];
    if (!s) return;
    this.frameTimer += dt;
    const frameDur = 1 / s.fps;
    while (this.frameTimer >= frameDur) {
      this.frameTimer -= frameDur;
      if (s.loop) {
        this.frameIndex = (this.frameIndex + 1) % s.cols;
      } else {
        this.frameIndex = Math.min(s.cols - 1, this.frameIndex + 1);
      }
    }
    this._applyUV();
  }

  _applyUV() {
    const s = this.sheets[this.currentAction];
    if (!s) return;
    s.tex.uOffset = this.frameIndex / s.cols;
    s.tex.vOffset = 1 - (this.dirRow + 1) / s.rows;
  }

  dispose() {
    if (this.proxy && this.shadowGen) this.shadowGen.removeShadowCaster(this.proxy);
    Object.values(this.sheets).forEach((s) => s.tex.dispose());
    this.root.dispose(false, true);
  }
}
