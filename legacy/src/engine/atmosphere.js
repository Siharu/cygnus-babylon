import {
  Color3,
  Color4,
  Vector3,
  MeshBuilder,
  ShaderMaterial,
  Effect,
  ParticleSystem,
  DynamicTexture,
} from '@babylonjs/core';

export const TOD_ORDER = ['dawn', 'day', 'dusk', 'night'];
export const WEATHER_ORDER = ['clear', 'overcast', 'mist', 'rain'];

const TOD_PRESETS = {
  dawn: {
    label: '06:15',
    zenith: new Color3(0.22, 0.28, 0.44),
    horizon: new Color3(0.84, 0.56, 0.42),
    sunDir: new Vector3(0.68, -0.34, 0.62).normalize(),
    sunColor: new Color3(1.0, 0.76, 0.52),
    sunIntensity: 1.8,
    hemiSky: new Color3(0.68, 0.64, 0.74),
    hemiGround: new Color3(0.32, 0.26, 0.24),
    hemiIntensity: 0.92,
    fogColor: new Color3(0.46, 0.39, 0.42),
    fogBase: 0.009,
    lampFactor: 0.55,
    exposure: 1.15,
  },
  day: {
    label: '13:30',
    zenith: new Color3(0.32, 0.52, 0.78),
    horizon: new Color3(0.76, 0.81, 0.85),
    sunDir: new Vector3(-0.36, -0.84, 0.4).normalize(),
    sunColor: new Color3(1.0, 0.97, 0.9),
    sunIntensity: 2.55,
    hemiSky: new Color3(0.82, 0.89, 0.98),
    hemiGround: new Color3(0.42, 0.39, 0.34),
    hemiIntensity: 1.25,
    fogColor: new Color3(0.68, 0.73, 0.77),
    fogBase: 0.0062,
    lampFactor: 0.0,
    exposure: 1.14,
  },
  dusk: {
    label: '17:45',
    zenith: new Color3(0.16, 0.2, 0.38),
    horizon: new Color3(0.82, 0.44, 0.31),
    sunDir: new Vector3(-0.72, -0.3, -0.6).normalize(),
    sunColor: new Color3(1.0, 0.62, 0.38),
    sunIntensity: 1.65,
    hemiSky: new Color3(0.58, 0.49, 0.64),
    hemiGround: new Color3(0.28, 0.22, 0.22),
    hemiIntensity: 0.86,
    fogColor: new Color3(0.34, 0.27, 0.32),
    fogBase: 0.0105,
    lampFactor: 0.92,
    exposure: 1.22,
  },
  night: {
    label: '22:30',
    zenith: new Color3(0.05, 0.08, 0.16),
    horizon: new Color3(0.14, 0.19, 0.31),
    sunDir: new Vector3(0.38, -0.78, -0.46).normalize(),
    sunColor: new Color3(0.62, 0.76, 1.0),
    sunIntensity: 1.18,
    hemiSky: new Color3(0.36, 0.46, 0.66),
    hemiGround: new Color3(0.16, 0.19, 0.26),
    hemiIntensity: 0.78,
    fogColor: new Color3(0.1, 0.14, 0.22),
    fogBase: 0.0115,
    lampFactor: 1.25,
    exposure: 1.32,
  },
};

const WEATHER_PRESETS = {
  clear: { sunMul: 1.0, hemiMul: 1.0, fogMul: 1.0, rainRate: 0, roughness: 0.84, wet: 0 },
  overcast: { sunMul: 0.66, hemiMul: 1.12, fogMul: 1.35, rainRate: 0, roughness: 0.7, wet: 0.15 },
  mist: { sunMul: 0.58, hemiMul: 1.04, fogMul: 1.95, rainRate: 0, roughness: 0.54, wet: 0.35 },
  rain: { sunMul: 0.5, hemiMul: 0.96, fogMul: 1.65, rainRate: 540, roughness: 0.28, wet: 1.0 },
};

Effect.ShadersStore['hd2dSkyVertexShader'] = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 worldViewProjection;
  varying vec3 vPos;
  void main(void) {
    vPos = position;
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }
`;

Effect.ShadersStore['hd2dSkyFragmentShader'] = `
  precision highp float;
  varying vec3 vPos;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uCloudiness;
  uniform float uTime;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main(void) {
    vec3 dir = normalize(vPos);
    float h = clamp(dir.y * 0.95 + 0.08, 0.0, 1.0);
    vec3 col = mix(uHorizon, uZenith, pow(h, 0.65));

    float s = max(dot(dir, normalize(-uSunDir)), 0.0);
    col += uSunColor * pow(s, 16.0) * 0.35 * (1.0 - uCloudiness * 0.55);

    vec2 uv = dir.xz / (max(dir.y, 0.14)) * 1.1 + vec2(uTime * 0.012, uTime * 0.005);
    float cl = noise(uv) * 0.65 + noise(uv * 2.1 + 3.4) * 0.35;
    float cloudMask = smoothstep(0.45 - uCloudiness * 0.18, 0.78, cl) * smoothstep(0.04, 0.35, dir.y);
    col = mix(col, mix(uHorizon, uZenith, 0.25) * 1.14, cloudMask * (0.28 + uCloudiness * 0.45));

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createSoftDotTexture(scene, name, r, g, b, tall = false) {
  const w = 32;
  const h = 32;
  const dt = new DynamicTexture(name, { width: w, height: h }, scene, false);
  const ctx = dt.getContext();
  ctx.clearRect(0, 0, w, h);
  if (tall) {
    const grad = ctx.createLinearGradient(0, 2, 0, 30);
    grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
    grad.addColorStop(0.35, `rgba(${r},${g},${b},0.62)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0.08)`);
    ctx.fillStyle = grad;
    ctx.fillRect(15, 2, 2, 28);
  } else {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.35, `rgba(${r},${g},${b},0.72)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  dt.update();
  return dt;
}

export function createAtmosphere(app) {
  const { scene, sunLight, hemiLight, pipeline } = app;

  let tod = 'day';
  let weather = 'clear';
  let interiorMode = false;
  let firefliesEnabled = false;
  let timeSec = 0;

  const skyDome = MeshBuilder.CreateSphere('skyDome', { diameter: 220, segments: 24 }, scene);
  skyDome.infiniteDistance = true;
  skyDome.isPickable = false;
  const skyMat = new ShaderMaterial('hd2dSkyMat', scene, 'hd2dSky', {
    attributes: ['position'],
    uniforms: ['worldViewProjection', 'uZenith', 'uHorizon', 'uSunDir', 'uSunColor', 'uCloudiness', 'uTime'],
  });
  skyMat.backFaceCulling = false;
  skyDome.material = skyMat;
  skyDome.renderingGroupId = 0;

  const rainTex = createSoftDotTexture(scene, 'rainStreakTex', 200, 220, 245, true);
  const rainEmitter = MeshBuilder.CreateBox('rainEmitter', { size: 0.1 }, scene);
  rainEmitter.isVisible = false;
  const rain = new ParticleSystem('rainFX', 900, scene);
  rain.particleTexture = rainTex;
  rain.emitter = rainEmitter;
  rain.minEmitBox = new Vector3(-20, 14, -20);
  rain.maxEmitBox = new Vector3(20, 18, 20);
  rain.color1 = new Color4(0.8, 0.88, 0.98, 0.44);
  rain.color2 = new Color4(0.65, 0.74, 0.88, 0.25);
  rain.minSize = 0.34;
  rain.maxSize = 0.56;
  rain.minLifeTime = 0.42;
  rain.maxLifeTime = 0.65;
  rain.emitRate = 0;
  rain.direction1 = new Vector3(-2.4, -28, -1.6);
  rain.direction2 = new Vector3(-1.4, -24, -0.8);
  rain.minEmitPower = 0.9;
  rain.maxEmitPower = 1.25;
  rain.billboardMode = ParticleSystem.BILLBOARDMODE_Y;
  rain.start();

  const flyTex = createSoftDotTexture(scene, 'fireflyTex', 255, 224, 130, false);
  const flyEmitter = MeshBuilder.CreateBox('flyEmitter', { size: 0.1 }, scene);
  flyEmitter.isVisible = false;
  const fireflies = new ParticleSystem('firefliesFX', 64, scene);
  fireflies.particleTexture = flyTex;
  fireflies.emitter = flyEmitter;
  fireflies.minEmitBox = new Vector3(-14, 0.5, -18);
  fireflies.maxEmitBox = new Vector3(14, 3.6, 18);
  fireflies.color1 = new Color4(1.0, 0.9, 0.45, 0.95);
  fireflies.color2 = new Color4(0.75, 1.0, 0.45, 0.7);
  fireflies.minSize = 0.18;
  fireflies.maxSize = 0.34;
  fireflies.minLifeTime = 2.8;
  fireflies.maxLifeTime = 5.4;
  fireflies.emitRate = 0;
  fireflies.minEmitPower = 0.2;
  fireflies.maxEmitPower = 0.55;
  fireflies.direction1 = new Vector3(-0.7, -0.25, -0.7);
  fireflies.direction2 = new Vector3(0.7, 0.45, 0.7);
  fireflies.blendMode = ParticleSystem.BLENDMODE_ADD;
  fireflies.start();

  const lampCallbacks = new Set();
  const wetCallbacks = new Set();

  function applyState() {
    const t = TOD_PRESETS[tod];
    const w = WEATHER_PRESETS[weather];

    if (interiorMode) {
      skyDome.setEnabled(false);
      scene.clearColor = new Color4(0.045, 0.052, 0.072, 1);
      scene.fogColor = new Color3(0.06, 0.065, 0.088);
      scene.fogDensity = 0.011;
      sunLight.intensity = 0.45;
      sunLight.diffuse = new Color3(0.84, 0.86, 0.92);
      hemiLight.intensity = 1.18;
      hemiLight.diffuse = new Color3(0.86, 0.8, 0.74);
      hemiLight.groundColor = new Color3(0.42, 0.36, 0.3);
      pipeline.imageProcessing.exposure = 1.32;
      rain.emitRate = 0;
      fireflies.emitRate = 0;
      lampCallbacks.forEach((fn) => fn(1.0));
      wetCallbacks.forEach((fn) => fn(0.82, 0));
      return;
    }

    skyDome.setEnabled(true);
    const cloudiness = weather === 'clear' ? 0.15 : weather === 'overcast' ? 0.72 : weather === 'mist' ? 0.82 : 0.92;
    skyMat.setColor3('uZenith', t.zenith);
    skyMat.setColor3('uHorizon', t.horizon);
    skyMat.setVector3('uSunDir', t.sunDir);
    skyMat.setColor3('uSunColor', t.sunColor);
    skyMat.setFloat('uCloudiness', cloudiness);

    sunLight.direction = t.sunDir.clone();
    sunLight.diffuse = t.sunColor.clone();
    sunLight.intensity = t.sunIntensity * w.sunMul;
    hemiLight.diffuse = t.hemiSky.clone();
    hemiLight.groundColor = t.hemiGround.clone();
    hemiLight.intensity = t.hemiIntensity * w.hemiMul;

    scene.fogColor = t.fogColor.clone();
    scene.fogDensity = t.fogBase * w.fogMul;
    scene.clearColor = new Color4(t.horizon.r * 0.65, t.horizon.g * 0.65, t.horizon.b * 0.7, 1);

    pipeline.imageProcessing.exposure = t.exposure + (weather === 'rain' ? 0.08 : 0);

    rain.emitRate = w.rainRate;
    const isNightish = tod === 'dusk' || tod === 'night';
    fireflies.emitRate = firefliesEnabled && isNightish && weather !== 'rain' ? 16 : 0;

    const effectiveLamp = Math.min(1.4, t.lampFactor + (weather === 'mist' || weather === 'rain' ? 0.25 : 0));
    lampCallbacks.forEach((fn) => fn(effectiveLamp));
    wetCallbacks.forEach((fn) => fn(w.roughness, w.wet));
  }

  function setTimeOfDay(next) {
    if (!TOD_PRESETS[next]) return;
    tod = next;
    applyState();
  }

  function setWeather(next) {
    if (!WEATHER_PRESETS[next]) return;
    weather = next;
    applyState();
  }

  function cycleTod() {
    const idx = TOD_ORDER.indexOf(tod);
    setTimeOfDay(TOD_ORDER[(idx + 1) % TOD_ORDER.length]);
    return tod;
  }

  function cycleWeather() {
    const idx = WEATHER_ORDER.indexOf(weather);
    setWeather(WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length]);
    return weather;
  }

  function setInteriorMode(enabled) {
    interiorMode = Boolean(enabled);
    applyState();
  }

  function setFirefliesEnabled(enabled) {
    firefliesEnabled = Boolean(enabled);
    applyState();
  }

  function update(dt, focusPoint) {
    timeSec += dt;
    skyMat.setFloat('uTime', timeSec);
    if (focusPoint) {
      rainEmitter.position.copyFrom(focusPoint);
      flyEmitter.position.copyFrom(focusPoint);
    }
  }

  function onLampFactor(fn) {
    lampCallbacks.add(fn);
    return () => lampCallbacks.delete(fn);
  }

  function onWetness(fn) {
    wetCallbacks.add(fn);
    return () => wetCallbacks.delete(fn);
  }

  applyState();

  return {
    get tod() { return tod; },
    get todLabel() { return TOD_PRESETS[tod].label; },
    get weather() { return weather; },
    get isRaining() { return !interiorMode && weather === 'rain'; },
    get isInterior() { return interiorMode; },
    setTimeOfDay,
    setWeather,
    cycleTod,
    cycleWeather,
    setInteriorMode,
    setFirefliesEnabled,
    onLampFactor,
    onWetness,
    update,
    dispose() {
      rain.dispose();
      fireflies.dispose();
      rainTex.dispose();
      flyTex.dispose();
      rainEmitter.dispose();
      flyEmitter.dispose();
      skyDome.dispose();
      skyMat.dispose();
    },
  };
}
