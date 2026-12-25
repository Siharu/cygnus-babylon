import {
  Engine,
  Scene,
  ArcRotateCamera,
  Vector3,
  Color3,
  Color4,
  DirectionalLight,
  HemisphericLight,
  ShadowGenerator,
  DefaultRenderingPipeline,
  ImageProcessingConfiguration,
} from '@babylonjs/core';

// Exact 45° isometric alignment matching all Cygnus painted buildings, POIs & cutaway interiors:
// logical (lx, lz) maps to Babylon world (lx, -lz) via fromIso(lx, lz).
export const BASE_ALPHA = -Math.PI / 4;
export const BASE_BETA = Math.acos(1 / Math.sqrt(3)); // ~35.264° elevation
export const BASE_RADIUS = 38;

export function fromIso(lx, lz, y = 0) {
  return { x: lx, y, z: -lz };
}

export function fromIsoVec(lx, lz, y = 0) {
  return new Vector3(lx, y, -lz);
}

/**
 * Returns horizontal camera-screen basis vectors in Babylon XZ space.
 * fwd = screen UP (away from camera), right = screen RIGHT.
 */
export function getCameraBasis(camera) {
  const dx = camera.target.x - camera.position.x;
  const dz = camera.target.z - camera.position.z;
  const len = Math.hypot(dx, dz) || 1;
  const fwdX = dx / len;
  const fwdZ = dz / len;
  // Left-handed cross((0,1,0), (fwdX,0,fwdZ)) = (fwdZ, 0, -fwdX)
  return { fwdX, fwdZ, rightX: fwdZ, rightZ: -fwdX };
}

export function createBabylonApp(canvas) {
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
    powerPreference: 'high-performance',
    adaptToDeviceRatio: true,
  });

  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.05, 0.08, 0.12, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.008;
  scene.fogColor = new Color3(0.1, 0.14, 0.2);

  // Clean rendering group layering:
  // 0 = sky, blended terrain, interior floor tiles, ground light pools & decals
  // 1 = cutaway interior back/left walls & wallart (back-to-front sorted)
  // 2 = all standing sprites (buildings, POIs, props, trees, characters, GLBs)
  scene.setRenderingAutoClearDepthStencil(1, false, false, false);
  scene.setRenderingAutoClearDepthStencil(2, true, false, false);

  // Telephoto HD-2D perspective: keeps isometric art undistorted with subtle real 3D parallax
  const camera = new ArcRotateCamera('hd2dCam', BASE_ALPHA, BASE_BETA, BASE_RADIUS, new Vector3(0, 1.0, 0), scene);
  camera.fov = 0.34;
  camera.minZ = 0.5;
  camera.maxZ = 320;
  camera.lowerBetaLimit = 0.72;
  camera.upperBetaLimit = 1.16;
  camera.lowerRadiusLimit = 16;
  camera.upperRadiusLimit = 80;
  camera.wheelPrecision = 14;
  camera.panningSensibility = 0;

  // Main directional sun/moon light with soft PCF dynamic shadows
  const sunLight = new DirectionalLight('sunLight', new Vector3(-0.45, -0.82, 0.36).normalize(), scene);
  sunLight.position = new Vector3(24, 38, -22);
  sunLight.intensity = 2.0;
  sunLight.diffuse = new Color3(1.0, 0.94, 0.84);
  sunLight.specular = new Color3(0.35, 0.34, 0.32);
  sunLight.shadowMinZ = 2;
  sunLight.shadowMaxZ = 110;

  const hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = 1.05;
  hemiLight.diffuse = new Color3(0.76, 0.84, 0.95);
  hemiLight.groundColor = new Color3(0.34, 0.32, 0.28);

  const shadowGen = new ShadowGenerator(1024, sunLight);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadowGen.bias = 0.0008;
  shadowGen.normalBias = 0.03;
  shadowGen.darkness = 0.54;

  // ACES Filmic tone mapping + gentle bloom + vignette + optional DoF
  const pipeline = new DefaultRenderingPipeline('hd2dPipeline', true, scene, [camera]);
  pipeline.samples = 1;
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = 0.8;
  pipeline.bloomWeight = 0.22;
  pipeline.bloomKernel = 40;
  pipeline.bloomScale = 0.5;

  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.exposure = 1.06;
  pipeline.imageProcessing.contrast = 1.08;
  pipeline.imageProcessing.vignetteEnabled = true;
  pipeline.imageProcessing.vignetteWeight = 1.35;
  pipeline.imageProcessing.vignetteStretch = 0.12;
  pipeline.imageProcessing.vignetteColor = new Color4(0.02, 0.03, 0.05, 1);

  pipeline.depthOfFieldEnabled = false;
  pipeline.depthOfField.focalLength = 95;
  pipeline.depthOfField.fStop = 4.6;
  pipeline.depthOfField.focusDistance = BASE_RADIUS * 1000;

  let targetPos = new Vector3(0, 1.0, 0);
  let targetAlphaOffset = 0;
  let desiredRadius = BASE_RADIUS;
  let desiredBeta = BASE_BETA;
  let shakeMag = 0;
  let shakeTime = 0;

  function addShake(amount) {
    shakeMag = Math.max(shakeMag, amount);
  }

  function nudgeOrbit(dir) {
    // Clamp subtle parallax orbit so painted isometric buildings & walls always read true
    targetAlphaOffset = Math.max(-0.22, Math.min(0.22, targetAlphaOffset + dir));
  }

  function setCameraProfile({ radius, beta, resetOrbit = false } = {}) {
    if (radius !== undefined) desiredRadius = radius;
    if (beta !== undefined) desiredBeta = beta;
    if (resetOrbit) targetAlphaOffset = 0;
  }

  function snapCamera(pos) {
    targetPos.copyFrom(pos);
    camera.target.copyFrom(pos);
    camera.alpha = BASE_ALPHA + targetAlphaOffset;
    camera.beta = desiredBeta;
    camera.radius = desiredRadius;
  }

  function updateCamera(focusPoint, dt) {
    const smooth = 1 - Math.exp(-7.5 * dt);
    targetPos.x += (focusPoint.x - targetPos.x) * smooth;
    targetPos.y += (focusPoint.y - targetPos.y) * smooth;
    targetPos.z += (focusPoint.z - targetPos.z) * smooth;

    const desiredAlpha = BASE_ALPHA + targetAlphaOffset;
    camera.alpha += (desiredAlpha - camera.alpha) * (1 - Math.exp(-6 * dt));
    camera.beta += (desiredBeta - camera.beta) * (1 - Math.exp(-4.5 * dt));
    camera.radius += (desiredRadius - camera.radius) * (1 - Math.exp(-4.5 * dt));

    let sx = 0;
    let sy = 0;
    let sz = 0;
    if (shakeMag > 0.002) {
      shakeTime += dt * 42;
      sx = Math.sin(shakeTime * 1.7) * shakeMag;
      sy = Math.cos(shakeTime * 2.3) * shakeMag * 0.55;
      sz = Math.sin(shakeTime * 1.3 + 1.2) * shakeMag * 0.5;
      shakeMag *= Math.exp(-11 * dt);
    } else {
      shakeMag = 0;
    }

    camera.target.set(targetPos.x + sx, targetPos.y + sy, targetPos.z + sz);

    const sunDir = sunLight.direction;
    sunLight.position.set(
      focusPoint.x - sunDir.x * 36,
      focusPoint.y - sunDir.y * 36,
      focusPoint.z - sunDir.z * 36,
    );

    if (pipeline.depthOfFieldEnabled) {
      pipeline.depthOfField.focusDistance = camera.radius * 1000;
    }
  }

  function setDofEnabled(enabled) {
    pipeline.depthOfFieldEnabled = Boolean(enabled);
  }

  function onResize() {
    engine.resize();
  }
  window.addEventListener('resize', onResize);

  return {
    engine,
    scene,
    camera,
    sunLight,
    hemiLight,
    shadowGen,
    pipeline,
    addShake,
    nudgeOrbit,
    setCameraProfile,
    snapCamera,
    updateCamera,
    setDofEnabled,
    dispose() {
      window.removeEventListener('resize', onResize);
      pipeline.dispose();
      shadowGen.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}
