import {
  TransformNode,
  Vector3,
  Color3,
  MeshBuilder,
  PBRMaterial,
  StandardMaterial,
  PointLight,
} from '@babylonjs/core';
import { createTexturedGround, createRoadStrip, createPbrBuilding, createStreetLamp, mulberry32 } from './zones.js';
import { createPixelBillboard } from '../engine/spriteBillboard.js';

export async function buildCityZone(app, atmosphere) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_city', scene);
  const bounds = { x0: -32, x1: 32, z0: -40, z1: 40 };
  const boxes = [];
  const circles = [];
  const interactables = [];
  const disposables = [];
  const lamps = [];

  // Cracked urban base + central avenue + cross-street plaza
  disposables.push(createTexturedGround(scene, atmosphere, {
    width: 82, depth: 98, textureUrl: './assets/game/tile_pave1.jpg', tileU: 16, tileV: 20,
    name: 'city_base', parent: root, tint: new Color3(0.76, 0.78, 0.82), wetMetallic: 0.24, roughness: 0.78,
  }));
  disposables.push(createRoadStrip(scene, atmosphere, {
    width: 11.2, depth: 82, x: 0, z: 0, y: 0.02,
    textureUrl: './assets/game/tile_asphalt1.jpg', tileU: 3, tileV: 14,
    name: 'city_ave', parent: root, tint: new Color3(0.72, 0.74, 0.8), roughness: 0.72,
  }));
  disposables.push(createRoadStrip(scene, atmosphere, {
    width: 64, depth: 10.6, x: 0, z: 2, y: 0.025,
    textureUrl: './assets/game/tile_asphalt2.jpg', tileU: 12, tileV: 3,
    name: 'city_cross', parent: root, tint: new Color3(0.72, 0.74, 0.8), roughness: 0.72,
  }));

  // Entrance sign: "???"
  const sign = createPixelBillboard(scene, './assets/poi/sign_unknown.png', {
    name: 'city_sign', parent: root, position: new Vector3(-5.2, 0, 32.5),
    width: 2.3, height: 2.8, shadowGen, shadowProxy: true,
  });
  circles.push({ x: -5.2, z: 32.5, r: 0.45 });
  disposables.push(sign);

  // Real 3D PBR City Blocks flanking the avenue & cross-street
  const blockDefs = [
    // West north block
    { x: -16.5, z: 24.5, w: 12, h: 8.8, d: 11, col: [0.36, 0.35, 0.37], r: 3, c: 4, s: 101 },
    { x: -15.5, z: 13.0, w: 10.5, h: 7.2, d: 8.5, col: [0.39, 0.36, 0.34], r: 2, c: 3, s: 102 },
    // East north block
    { x: 16.5, z: 25.0, w: 12.5, h: 9.6, d: 10.5, col: [0.34, 0.36, 0.39], r: 3, c: 4, s: 103 },
    { x: 15.8, z: 13.4, w: 11.0, h: 6.4, d: 8.8, col: [0.4, 0.38, 0.36], r: 2, c: 3, s: 104 },
    // West south block (leaves shadowed alley around x = -11..-15, z = -10..-18)
    { x: -20.5, z: -13.5, w: 11.5, h: 8.2, d: 14, col: [0.33, 0.34, 0.36], r: 3, c: 3, s: 105 },
    { x: -15.5, z: -29.0, w: 13, h: 10.4, d: 10, col: [0.37, 0.35, 0.35], r: 4, c: 4, s: 106 },
    // East south block (leaves eastern alley for Ghuul sighting at x = 12..24, z = 2)
    { x: 20.5, z: -12.0, w: 11.5, h: 9.0, d: 12, col: [0.35, 0.35, 0.38], r: 3, c: 3, s: 107 },
    { x: 16.2, z: -28.5, w: 12.5, h: 7.8, d: 10.5, col: [0.38, 0.36, 0.33], r: 3, c: 4, s: 108 },
    // Far backdrop silhouette towers north & south
    { x: -28, z: -38, w: 14, h: 13.5, d: 8, col: [0.25, 0.27, 0.31], r: 4, c: 4, s: 109 },
    { x: 28, z: -38, w: 14, h: 12.0, d: 8, col: [0.26, 0.28, 0.32], r: 4, c: 4, s: 110 },
  ];
  blockDefs.forEach((bd, i) => {
    const b = createPbrBuilding(scene, atmosphere, shadowGen, {
      name: `city_blk_${i}`,
      parent: root,
      x: bd.x, z: bd.z, w: bd.w, h: bd.h, d: bd.d,
      wallColor: new Color3(bd.col[0], bd.col[1], bd.col[2]),
      roofColor: new Color3(0.2, 0.21, 0.23),
      windowRows: bd.r,
      windowCols: bd.c,
      seed: bd.s,
      doorSide: bd.x < 0 ? 'east' : 'west',
    });
    boxes.push(b.box);
    disposables.push(b);
  });

  // Grounded POI wreckage, barricades, dumpsters & foliage overgrowth
  const poiProps = [
    { src: 'SRC-046_MasterSheetA_Extract.png', x: -7.0, z: 22.0, w: 3.1, h: 2.3 },
    { src: 'SRC-047_MasterSheetA_Extract.png', x: 6.8, z: 16.5, w: 2.9, h: 1.9 },
    { src: 'SRC-048_MasterSheetA_Extract.png', x: -6.2, z: -5.5, w: 2.4, h: 2.1 },
    { src: 'SRC-055_MasterSheetA_Extract.png', x: 7.4, z: -18.5, w: 2.5, h: 1.9 },
    { src: 'SRC-060_MasterSheetA_Extract.png', x: -8.2, z: -20.5, w: 2.6, h: 2.4 },
    { src: 'SRC-050_MasterSheetA_Extract.png', x: 10.6, z: 5.5, w: 2.4, h: 2.0 },
  ];
  poiProps.forEach((p, i) => {
    const s = createPixelBillboard(scene, `./assets/poi/${p.src}`, {
      name: `city_poi_${i}`, parent: root, position: new Vector3(p.x, 0, p.z),
      width: p.w, height: p.h, shadowGen, shadowProxy: true,
    });
    circles.push({ x: p.x, z: p.z, r: p.w * 0.34 });
    disposables.push(s);
  });

  // Concrete barricades flanking cross-street
  const concMat = new PBRMaterial('city_conc', scene);
  concMat.albedoColor = new Color3(0.42, 0.42, 0.41);
  concMat.roughness = 0.92;
  for (const [bx, bz, rot] of [[-2.6, -2.2, 0.08], [3.1, -1.8, -0.14], [14.5, 2.2, 1.55]]) {
    const bar = MeshBuilder.CreateBox(`city_bar_${bx}_${bz}`, { width: 2.6, height: 1.0, depth: 0.55 }, scene);
    bar.position.set(bx, 0.5, bz);
    bar.rotation.y = rot;
    bar.material = concMat;
    bar.receiveShadows = true;
    bar.parent = root;
    if (shadowGen) shadowGen.addShadowCaster(bar, false);
    circles.push({ x: bx, z: bz, r: 1.15 });
  }

  // Flickering avenue streetlamps (strong warm pools against dark blue night/rain)
  const lampDefs = [
    { x: -5.9, z: 27.0, armDir: 1, flicker: false },
    { x: 5.9, z: 14.5, armDir: -1, flicker: true },
    { x: -5.9, z: 6.2, armDir: 1, flicker: false },
    { x: 5.9, z: -6.5, armDir: -1, flicker: true },
    { x: -5.9, z: -18.5, armDir: 1, flicker: false },
    { x: 18.0, z: 5.8, armDir: -1, flicker: true }, // Ghuul alley lamp
  ];
  lampDefs.forEach((ld, i) => {
    const l = createStreetLamp(scene, atmosphere, shadowGen, {
      name: `ct_lamp_${i}`, parent: root, x: ld.x, z: ld.z, armDir: ld.armDir,
      flicker: ld.flicker, color: i === 5 ? new Color3(0.85, 0.92, 1.0) : new Color3(1.0, 0.72, 0.36),
      range: 15.5,
    });
    lamps.push(l);
    circles.push(l.circle);
    disposables.push(l);
  });

  // Scattered weeds/cracked-edge grass
  const rng = mulberry32(0xc1710);
  const weeds = ['fol_tall_wild_grass.png', 'grass_tuft.png', 'fol_creeping_groundcover.png'];
  for (let i = 0; i < 28; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const gx = side * (6.2 + rng() * 5.2);
    const gz = (rng() - 0.5) * 66;
    const h = 0.65 + rng() * 0.65;
    const w = createPixelBillboard(scene, `./assets/game/${weeds[i % weeds.length]}`, {
      name: `ct_weed_${i}`, parent: root, position: new Vector3(gx, 0, gz),
      width: h * 1.25, height: h, contactShadow: false,
    });
    disposables.push(w);
  }

  // Chapter 1 Climax Objective: Downtown 88.7 FM Signal Booster (south plaza)
  const boosterX = 0;
  const boosterZ = -29.5;
  const bMat = new PBRMaterial('booster_mat', scene);
  bMat.albedoColor = new Color3(0.24, 0.27, 0.3);
  bMat.metallic = 0.55;
  bMat.roughness = 0.5;
  const bBox = MeshBuilder.CreateBox('booster_cab', { width: 2.2, height: 2.4, depth: 1.5 }, scene);
  bBox.position.set(boosterX, 1.2, boosterZ);
  bBox.material = bMat;
  bBox.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(bBox, false);

  const bMast = MeshBuilder.CreateCylinder('booster_mast', { diameterTop: 0.1, diameterBottom: 0.24, height: 6.8, tessellation: 8 }, scene);
  bMast.position.set(boosterX, 5.4, boosterZ);
  bMast.material = bMat;
  bMast.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(bMast, false);

  const bLed = MeshBuilder.CreateSphere('booster_led', { diameter: 0.38, segments: 10 }, scene);
  bLed.position.set(boosterX, 8.85, boosterZ);
  bLed.parent = root;
  const bLedMat = new StandardMaterial('booster_ledMat', scene);
  bLedMat.disableLighting = true;
  bLedMat.emissiveColor = new Color3(0.25, 1.0, 0.72);
  bLed.material = bLedMat;

  const bLight = new PointLight('booster_light', new Vector3(boosterX, 2.2, boosterZ + 1.2), scene);
  bLight.diffuse = new Color3(0.28, 1.0, 0.76);
  bLight.range = 12;
  bLight.intensity = 2.1;
  disposables.push({ dispose: () => bLight.dispose() });
  circles.push({ x: boosterX, z: boosterZ, r: 1.3 });

  const makeMarker = (x, z, color) => {
    const m = MeshBuilder.CreateTorus(`cmk_${x}_${z}`, { diameter: 1.7, thickness: 0.08, tessellation: 24 }, scene);
    m.position.set(x, 0.06, z);
    m.parent = root;
    const mat = new StandardMaterial(`cmkMat_${x}_${z}`, scene);
    mat.disableLighting = true;
    mat.emissiveColor = color;
    mat.alpha = 0.76;
    m.material = mat;
    return m;
  };
  const markers = [
    makeMarker(0, 38.0, new Color3(0.48, 0.86, 1.0)),
    makeMarker(boosterX, boosterZ + 2.4, new Color3(0.28, 1.0, 0.72)),
  ];

  // Curated City Enemy Spawn List (6 Husks)
  const enemySpawns = [
    { id: 'skoth_1', type: 'skoth', x: -2.4, z: 18.5, patrol: [{ x: -3.2, z: 18.5 }, { x: 3.4, z: 15.5 }] },
    { id: 'skoth_2', type: 'skoth', x: 3.2, z: -12.5, patrol: [{ x: 3.2, z: -12.5 }, { x: -3.0, z: -16.5 }] },
    { id: 'glowbub_1', type: 'glowbub', x: 4.8, z: 8.8, patrol: [{ x: 4.8, z: 8.8 }, { x: 1.8, z: 5.8 }] },
    { id: 'jawie_1', type: 'jawie', x: 0.2, z: -4.8, patrol: [{ x: -2.5, z: -4.8 }, { x: 3.2, z: -5.5 }] },
    { id: 'noire_1', type: 'noire', x: -11.5, z: -11.5, patrol: [{ x: -11.5, z: -11.5 }, { x: -8.0, z: -15.5 }] },
    { id: 'bloater_1', type: 'bloater', x: -1.8, z: -22.5, patrol: [{ x: -2.5, z: -22.5 }, { x: 2.8, z: -23.0 }] },
  ];

  // Scripted Ghuul Specimen B distant sighting (strictly sighting/presence, not a boss)
  const ghuulSighting = {
    x: 20.0,
    z: 2.2,
    triggerX: 2.5,
    triggerZ: 2.0,
    triggerRadius: 6.5,
  };

  interactables.push(
    {
      id: 'city_to_silvan',
      x: 0, z: 38.0, radius: 2.8,
      label: 'Return North to Silvan Forest',
      action: (ctx) => ctx.transitionTo('silvan', { x: -0.4, z: -29.2 }),
    },
    {
      id: 'city_booster',
      x: boosterX, z: boosterZ + 2.4, radius: 2.7,
      label: 'Extract 88.7 FM Black-Box Tape',
      action: (ctx) => ctx.story.discoverClue('booster_tape', ctx),
    },
  );

  return {
    id: 'city',
    name: 'Unnamed City ("???")',
    isInterior: false,
    allowEnemies: true,
    root,
    bounds,
    boxes,
    circles,
    interactables,
    enemySpawns,
    ghuulSighting,
    defaultSpawn: { x: 0, z: 35.5 },
    cameraProfile: { radius: 17.8, beta: 1.14 },
    isSheltered: () => false,
    update(dt, time) {
      for (const l of lamps) l.update(time);
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.8);
      bLedMat.emissiveColor.set(0.2 + pulse * 0.15, 0.8 + pulse * 0.2, 0.62 + pulse * 0.18);
      bLight.intensity = 1.6 + pulse * 1.1;
      for (let i = 0; i < markers.length; i++) {
        const sc = 0.94 + Math.sin(time * 2.6 + i) * 0.08;
        markers[i].scaling.set(sc, 1, sc);
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
      root.dispose(false, true);
    },
  };
}
