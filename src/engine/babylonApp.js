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

export const BASE_ALPHA = -Math.PI / 2;
export const BASE_BETA = 1.15;
export const BASE_RADIUS = 17.5;

export function createBabylonApp(canvas) {
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
    powerPreference: 'high-performance',
    adaptToDeviceRatio: true,
  });

  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.08, 0.1, 0.14, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.01;
  scene.fogColor = new Color3(0.14, 0.17, 0.22);

  // HD-2D tilted perspective camera (+X right, +Z north/into screen, -Z south/toward viewer)
  const camera = new ArcRotateCamera('hd2dCam', BASE_ALPHA, BASE_BETA, BASE_RADIUS, new Vector3(0, 1.4, 0), scene);
  camera.fov = 0.56;
  camera.minZ = 0.25;
  camera.maxZ = 280;
  camera.lowerBetaLimit = 0.62;
  camera.upperBetaLimit = 1.28;
  camera.lowerRadiusLimit = 8.5;
  camera.upperRadiusLimit = 26;
  camera.wheelPrecision = 24;
  camera.panningSensibility = 0;

  // Main directional sun/moon light with PCF dynamic shadows
  const sunLight = new DirectionalLight('sunLight', new Vector3(-0.45, -0.82, 0.36).normalize(), scene);
  sunLight.position = new Vector3(18, 32, -14);
  sunLight.intensity = 2.1;
  sunLight.diffuse = new Color3(1.0, 0.94, 0.84);
  sunLight.specular = new Color3(0.45, 0.43, 0.38);
  sunLight.shadowMinZ = 2;
  sunLight.shadowMaxZ = 90;

  const hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = 0.9;
  hemiLight.diffuse = new Color3(0.74, 0.82, 0.94);
  hemiLight.groundColor = new Color3(0.32, 0.3, 0.27);

  const shadowGen = new ShadowGenerator(1024, sunLight);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadowGen.bias = 0.0008;
  shadowGen.normalBias = 0.025;
  shadowGen.darkness = 0.52;

  // Post-processing pipeline (ACES Filmic + subtle bloom + vignette + optional DoF)
  const pipeline = new DefaultRenderingPipeline('hd2dPipeline', true, scene, [camera]);
  pipeline.samples = 1;
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = 0.76;
  pipeline.bloomWeight = 0.26;
  pipeline.bloomKernel = 48;
  pipeline.bloomScale = 0.5;

  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.exposure = 1.08;
  pipeline.imageProcessing.contrast = 1.08;
  pipeline.imageProcessing.vignetteEnabled = true;
  pipeline.imageProcessing.vignetteWeight = 1.6;
  pipeline.imageProcessing.vignetteStretch = 0.15;
  pipeline.imageProcessing.vignetteColor = new Color4(0.02, 0.03, 0.05, 1);

  pipeline.depthOfFieldEnabled = false;
  pipeline.depthOfField.focalLength = 85;
  pipeline.depthOfField.fStop = 4.2;
  pipeline.depthOfField.focusDistance = BASE_RADIUS * 1000;

  // Camera follow + subtle shake + Q/E orbit offset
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
    targetAlphaOffset = Math.max(-0.58, Math.min(0.58, targetAlphaOffset + dir));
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

    // Keep shadow frustum centered near player
    const sunDir = sunLight.direction;
    sunLight.position.set(
      focusPoint.x - sunDir.x * 28,
      focusPoint.y - sunDir.y * 28,
      focusPoint.z - sunDir.z * 28,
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
