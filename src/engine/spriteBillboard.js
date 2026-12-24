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

export function createPixelTexture(scene, url, opts = {}) {
  const tex = new Texture(url, scene, true, true, Texture.NEAREST_SAMPLINGMODE);
  tex.hasAlpha = true;
  tex.wrapU = opts.wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = opts.wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  if (opts.aniso) tex.anisotropicFilteringLevel = opts.aniso;
  return tex;
}

/**
 * Ground-pivoted upright billboard sprite with pixel-crisp alpha-tested shading.
 */
export function createPixelBillboard(scene, url, opts = {}) {
  const width = opts.width ?? 2;
  const height = opts.height ?? 2;
  const billboard = opts.billboard !== false;
  const castProxy = Boolean(opts.shadowGen && opts.shadowProxy);

  const root = new TransformNode(opts.name || 'spriteNode', scene);
  if (opts.parent) root.parent = opts.parent;
  if (opts.position) root.position.copyFrom(opts.position);

  const plane = MeshBuilder.CreatePlane(
    (opts.name || 'sprite') + '_quad',
    { width, height, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  // Shift pivot to bottom edge (y = 0)
  plane.bakeTransformIntoVertices(Matrix.Translation(0, height * 0.5, 0));
  if (billboard) {
    plane.billboardMode = Mesh.BILLBOARDMODE_Y;
  }
  plane.parent = root;
  plane.isPickable = false;

  const tex = createPixelTexture(scene, url);
  const mat = new StandardMaterial((opts.name || 'sprite') + '_mat', scene);
  mat.diffuseTexture = tex;
  mat.opacityTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.transparencyMode = Material.MATERIAL_ALPHATEST;
  mat.alphaCutOff = opts.alphaCutOff ?? 0.42;
  mat.backFaceCulling = false;
  mat.specularColor = Color3.Black();
  mat.ambientColor = new Color3(0.62, 0.62, 0.62);
  mat.emissiveColor = opts.emissive || new Color3(0.18, 0.17, 0.19);
  if (opts.diffuseTint) mat.diffuseColor = opts.diffuseTint;
  if (opts.unlit) {
    mat.disableLighting = true;
    mat.emissiveColor = Color3.White();
  }
  plane.material = mat;

  let contact = null;
  if (opts.contactShadow !== false) {
    contact = MeshBuilder.CreateGround(
      (opts.name || 'sprite') + '_cshadow',
      { width: width * (opts.shadowScale ?? 0.78), height: width * (opts.shadowScale ?? 0.56) },
      scene,
    );
    contact.position.y = 0.025;
    contact.parent = root;
    contact.isPickable = false;
    const cm = new StandardMaterial((opts.name || 'sprite') + '_csmat', scene);
    cm.diffuseTexture = getContactShadowTexture(scene);
    cm.useAlphaFromDiffuseTexture = true;
    cm.disableLighting = true;
    cm.specularColor = Color3.Black();
    cm.zOffset = -1;
    contact.material = cm;
  }

  let proxy = null;
  if (castProxy) {
    proxy = MeshBuilder.CreateCylinder(
      (opts.name || 'sprite') + '_shproxy',
      { diameter: Math.max(0.45, width * 0.38), height: Math.max(0.8, height * 0.85), tessellation: 8 },
      scene,
    );
    proxy.position.y = height * 0.42;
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
    this.plane.billboardMode = Mesh.BILLBOARDMODE_Y;
    this.plane.parent = this.root;
    this.plane.isPickable = false;

    this.mat = new StandardMaterial((opts.name || 'anim8d') + '_mat', scene);
    this.mat.useAlphaFromDiffuseTexture = true;
    this.mat.transparencyMode = Material.MATERIAL_ALPHATEST;
    this.mat.alphaCutOff = opts.alphaCutOff ?? 0.38;
    this.mat.backFaceCulling = false;
    this.mat.specularColor = Color3.Black();
    this.mat.ambientColor = new Color3(0.55, 0.55, 0.55);
    this.baseEmissive = opts.emissive ? opts.emissive.clone() : new Color3(0.14, 0.14, 0.16);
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
    const cm = new StandardMaterial((opts.name || 'anim8d') + '_csmat', scene);
    cm.diffuseTexture = getContactShadowTexture(scene);
    cm.useAlphaFromDiffuseTexture = true;
    cm.disableLighting = true;
    cm.zOffset = -1;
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
   * dx, dz: world facing vector (+Z north, +X east)
   * cameraAlpha: active ArcRotateCamera alpha
   */
  setFacingVector(dx, dz, cameraAlpha) {
    if (dx * dx + dz * dz < 0.0004) return;
    const worldAngle = Math.atan2(dx, dz); // 0 = N (+Z), pi/2 = E (+X), pi = S (-Z), -pi/2 = W (-X)
    const camDelta = cameraAlpha + Math.PI / 2;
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

  setTint(color) {
    this.mat.diffuseColor = color;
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
