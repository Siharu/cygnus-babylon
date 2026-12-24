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
import { loadNormalizedGLB } from '../engine/glbLoader.js';

function createRelayMast(scene, shadowGen, parent, x, z, baseH) {
  const mastRoot = new TransformNode('relay_mast', scene);
  mastRoot.position.set(x, baseH, z);
  mastRoot.parent = parent;

  const steelMat = new PBRMaterial('mast_steel', scene);
  steelMat.albedoColor = new Color3(0.42, 0.22, 0.2); // weathered red-oxide tower steel
  steelMat.metallic = 0.58;
  steelMat.roughness = 0.52;

  const darkSteel = new PBRMaterial('mast_dark', scene);
  darkSteel.albedoColor = new Color3(0.24, 0.25, 0.27);
  darkSteel.metallic = 0.65;
  darkSteel.roughness = 0.48;

  const height = 8.4;
  // 4 tapered corner legs
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = MeshBuilder.CreateCylinder(`mast_leg_${lx}_${lz}`, { diameterTop: 0.08, diameterBottom: 0.16, height, tessellation: 6 }, scene);
    leg.position.set(lx * 0.58, height * 0.5, lz * 0.58);
    leg.rotation.z = lx * 0.095;
    leg.rotation.x = -lz * 0.095;
    leg.material = steelMat;
    leg.parent = mastRoot;
    if (shadowGen) shadowGen.addShadowCaster(leg, false);
  }

  // Horizontal cross-platforms
  for (const tier of [0.28, 0.58, 0.86]) {
    const w = 1.65 * (1 - tier * 0.58);
    const bar = MeshBuilder.CreateBox(`mast_tier_${tier}`, { width: w, height: 0.14, depth: w }, scene);
    bar.position.y = height * tier;
    bar.material = darkSteel;
    bar.parent = mastRoot;
  }

  // Dish antenna facing south-west
  const dish = MeshBuilder.CreateCylinder('mast_dish', { diameterTop: 1.5, diameterBottom: 0.28, height: 0.4, tessellation: 14 }, scene);
  dish.position.set(-0.68, height * 0.56, -0.58);
  dish.rotation.x = -Math.PI * 0.42;
  dish.rotation.z = Math.PI * 0.14;
  dish.material = darkSteel;
  dish.parent = mastRoot;

  // Spire tip
  const spire = MeshBuilder.CreateCylinder('mast_spire', { diameterTop: 0.04, diameterBottom: 0.09, height: 2.0, tessellation: 6 }, scene);
  spire.position.y = height + 0.9;
  spire.material = darkSteel;
  spire.parent = mastRoot;

  return { tipY: baseH + height + 1.9 };
}

export async function buildStationZone(app, atmosphere) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_station', scene);
  const disposables = [];
  const boxes = [];
  const circles = [];
  const interactables = [];
  const swayers = [];
  const lamps = [];

  const bounds = { x0: -25, x1: 25, z0: -23, z1: 23 };

  // Base grass terrain
  const baseGround = createTexturedGround(scene, atmosphere, {
    width: 68,
    depth: 64,
    textureUrl: './assets/game/tile_grass0.jpg',
    tileU: 13,
    tileV: 12,
    name: 'station_grass',
    parent: root,
    tint: new Color3(0.86, 0.9, 0.82),
  });
  disposables.push(baseGround);

  // Gravel courtyard & central concrete pad
  disposables.push(createRoadStrip(scene, atmosphere, {
    width: 24, depth: 20, x: 0, z: 2.5, y: 0.015,
    textureUrl: './assets/game/tile_soil1.jpg', tileU: 5, tileV: 5,
    name: 'station_yard', parent: root, tint: new Color3(0.84, 0.8, 0.75),
  }));
  disposables.push(createRoadStrip(scene, atmosphere, {
    width: 10.5, depth: 10.5, x: -1.5, z: 7.2, y: 0.024,
    textureUrl: './assets/game/tile_pave0.jpg', tileU: 4, tileV: 4,
    name: 'station_pad', parent: root, tint: new Color3(0.88, 0.89, 0.9),
  }));
  // Southern road heading to Silvan Forest
  disposables.push(createRoadStrip(scene, atmosphere, {
    width: 6.4, depth: 26, x: 0, z: -13, y: 0.02,
    textureUrl: './assets/game/tile_asphalt0.jpg', tileU: 2, tileV: 7,
    name: 'station_south_road', parent: root, tint: new Color3(0.78, 0.79, 0.82),
  }));

  // Hero 3D Relay Station operations house + tall lattice red-oxide mast (north center)
  const relayHouse = createPbrBuilding(scene, atmosphere, shadowGen, {
    name: 'relay_operations_house',
    parent: root,
    x: -1.5,
    z: 12.2,
    w: 6.4,
    h: 3.7,
    d: 5.0,
    wallColor: new Color3(0.47, 0.46, 0.44),
    roofColor: new Color3(0.24, 0.25, 0.27),
    pitched: false,
    windowRows: 1,
    windowCols: 3,
    seed: 21,
    doorSide: 'south',
  });
  disposables.push(relayHouse);
  boxes.push(relayHouse.box);

  const mast = createRelayMast(scene, shadowGen, root, -1.5, 12.2, 4.0);

  // Pulsing red aircraft warning beacon atop relay mast
  const relayBeacon = MeshBuilder.CreateSphere('relay_beacon', { diameter: 0.36, segments: 8 }, scene);
  relayBeacon.position.set(-1.5, mast.tipY, 12.2);
  relayBeacon.parent = root;
  const beaconMat = new StandardMaterial('beaconMat', scene);
  beaconMat.disableLighting = true;
  beaconMat.emissiveColor = new Color3(1.0, 0.14, 0.1);
  relayBeacon.material = beaconMat;
  const relayBeaconLight = new PointLight('beaconLight', new Vector3(-1.5, mast.tipY, 12.2), scene);
  relayBeaconLight.diffuse = new Color3(1.0, 0.22, 0.14);
  relayBeaconLight.range = 14;
  relayBeaconLight.intensity = 2.2;
  disposables.push({ dispose: () => relayBeaconLight.dispose() });

  // Warm doorway porch glow over Relay entrance
  const relayDoorLight = new PointLight('relay_doorLight', new Vector3(-1.5, 2.7, 9.0), scene);
  relayDoorLight.diffuse = new Color3(1.0, 0.78, 0.45);
  relayDoorLight.range = 9;
  relayDoorLight.intensity = 1.6;
  disposables.push({ dispose: () => relayDoorLight.dispose() });

  // Hero 3D GLB: Maintenance Depot (east)
  try {
    const depotGlb = await loadNormalizedGLB(scene, './assets/game/maintenance_depot.glb', {
      targetHeight: 4.8,
      shadowGen,
      name: 'station_depot_glb',
      parent: root,
      yawOffset: -Math.PI / 2,
    });
    depotGlb.root.position.set(12.2, 0, 4.5);
    disposables.push(depotGlb);
    boxes.push({ x0: 9.0, x1: 15.6, z0: 1.4, z1: 7.6 });
  } catch {
    const fb = createPbrBuilding(scene, atmosphere, shadowGen, {
      name: 'depot_fallback', parent: root, x: 12.2, z: 4.5, w: 6.2, h: 4.4, d: 5.2,
      wallColor: new Color3(0.36, 0.38, 0.39), roofColor: new Color3(0.28, 0.22, 0.18), doorSide: 'west',
    });
    disposables.push(fb);
    boxes.push(fb.box);
  }

  // Operator Cottage (west)
  const cottage = createPbrBuilding(scene, atmosphere, shadowGen, {
    name: 'operator_cottage',
    parent: root,
    x: -12.6,
    z: 3.4,
    w: 6.4,
    h: 3.8,
    d: 5.2,
    wallColor: new Color3(0.49, 0.44, 0.38),
    roofColor: new Color3(0.27, 0.21, 0.18),
    pitched: true,
    windowRows: 1,
    windowCols: 2,
    seed: 11,
    doorSide: 'east',
  });
  disposables.push(cottage);
  boxes.push(cottage.box);

  // Checkpoint Booth (west side of southern road)
  const booth = createPbrBuilding(scene, atmosphere, shadowGen, {
    name: 'checkpoint_booth',
    parent: root,
    x: -6.2,
    z: -14.2,
    w: 3.2,
    h: 2.9,
    d: 3.0,
    wallColor: new Color3(0.42, 0.44, 0.41),
    roofColor: new Color3(0.24, 0.26, 0.25),
    pitched: false,
    windowRows: 1,
    windowCols: 2,
    seed: 33,
    doorSide: 'east',
  });
  disposables.push(booth);
  boxes.push(booth.box);

  // Checkpoint Gate framing the south exit road (magenta chroma-key stripped to clean RGBA!)
  const gateSprite = createPixelBillboard(scene, './assets/poi/DRIFTER_Checkpoint_Gate_Raised_Crosswise.png', {
    name: 'station_checkpoint_gate',
    parent: root,
    width: 7.4,
    height: 4.9,
    position: new Vector3(0.2, 0, -15.6),
    billboard: false,
    contactShadow: false,
  });
  gateSprite.plane.rotation.y = Math.PI;
  disposables.push(gateSprite);

  // Helipad marking ring (west courtyard) + parked WNCORE helicopter (wncore31.glb!)
  const padMat = new PBRMaterial('helipad_mat', scene);
  padMat.albedoColor = new Color3(0.28, 0.29, 0.31);
  padMat.roughness = 0.85;
  const hpad = MeshBuilder.CreateCylinder('helipad_disc', { diameter: 8.6, height: 0.05, tessellation: 28 }, scene);
  hpad.position.set(-12.2, 0.025, -4.8);
  hpad.material = padMat;
  hpad.receiveShadows = true;
  hpad.parent = root;

  const ringMat = new StandardMaterial('helipad_ring', scene);
  ringMat.disableLighting = true;
  ringMat.emissiveColor = new Color3(0.84, 0.64, 0.22);
  const ring = MeshBuilder.CreateTorus('helipad_torus', { diameter: 7.0, thickness: 0.14, tessellation: 32 }, scene);
  ring.position.set(-12.2, 0.06, -4.8);
  ring.material = ringMat;
  ring.parent = root;

  try {
    const heliGlb = await loadNormalizedGLB(scene, './assets/game/wncore31.glb', {
      targetHeight: 3.6,
      shadowGen,
      name: 'station_wncore_heli',
      parent: root,
      yawOffset: 0.52,
    });
    heliGlb.root.position.set(-12.2, 0.05, -4.8);
    disposables.push(heliGlb);
    circles.push({ x: -12.2, z: -4.8, r: 2.8 });
  } catch (err) {
    console.warn('WNCORE helicopter GLB failed:', err);
  }

  // Working amber streetlamps
  const lampDefs = [
    { x: -5.6, z: 7.4, armDir: 1 },
    { x: 6.8, z: 5.8, armDir: -1 },
    { x: 4.2, z: -12.6, armDir: -1 },
  ];
  lampDefs.forEach((ld, i) => {
    const l = createStreetLamp(scene, atmosphere, shadowGen, {
      name: `st_lamp_${i}`, parent: root, x: ld.x, z: ld.z, armDir: ld.armDir,
    });
    lamps.push(l);
    circles.push(l.circle);
    disposables.push(l);
  });

  // Grounded supply crate beside helipad edge & barrels near depot
  const crateProps = [
    { file: 'crate_wood_closed.png', x: -6.8, z: -6.2, w: 1.5, h: 1.3 },
    { file: 'barrel_metal_rust.png', x: 7.8, z: 1.2, w: 0.9, h: 1.25 },
    { file: 'barrel_metal_olive.png', x: 8.6, z: 1.7, w: 0.9, h: 1.25 },
    { file: 'bench_wood_se.png', x: -7.5, z: 4.6, w: 1.9, h: 1.05 },
  ];
  crateProps.forEach((p, idx) => {
    const s = createPixelBillboard(scene, `./assets/furniture/${p.file}`, {
      name: `st_prop_${idx}`, parent: root, position: new Vector3(p.x, 0, p.z),
      width: p.w, height: p.h, shadowGen, shadowProxy: true,
    });
    circles.push({ x: p.x, z: p.z, r: p.w * 0.36 });
    disposables.push(s);
  });

  // Perimeter foliage & rocks
  const rng = mulberry32(0x51a710);
  const trees = [
    'fol_banyan_tree.png', 'fol_round_canopy_tree.png', 'fol_wide_branching_tree.png', 'fol_slim_canopy_tree.png',
  ];
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2;
    const dist = 21 + rng() * 6.5;
    const tx = Math.cos(angle) * dist * 1.1;
    const tz = Math.sin(angle) * dist;
    if (Math.abs(tx) < 5.5 && tz < -10) continue;
    const url = `./assets/game/${trees[i % trees.length]}`;
    const h = 4.6 + rng() * 2.8;
    const t = createPixelBillboard(scene, url, {
      name: `st_tree_${i}`, parent: root, position: new Vector3(tx, 0, tz),
      width: h * 0.85, height: h, shadowGen, shadowProxy: i % 2 === 0,
    });
    swayers.push({ mesh: t.plane, phase: rng() * 6.28, amp: 0.025 + rng() * 0.02 });
    disposables.push(t);
  }
  const bushes = ['fol_dense_bush.png', 'fol_fern_clump.png', 'fol_tall_wild_grass.png', 'grass_tuft.png'];
  for (let i = 0; i < 34; i++) {
    const bx = (rng() - 0.5) * 44;
    const bz = (rng() - 0.5) * 40;
    if (Math.abs(bx) < 9.5 && Math.abs(bz - 2) < 9) continue;
    if (Math.abs(bx) < 4.5 && bz < -5) continue;
    if (bx > 7 && bx < 16 && bz > 0 && bz < 9) continue;
    if (bx < -8 && bx > -17 && bz > -1 && bz < 8) continue;
    if (Math.hypot(bx + 12.2, bz + 4.8) < 5.4) continue;
    const h = 0.85 + rng() * 0.85;
    const b = createPixelBillboard(scene, `./assets/game/${bushes[i % bushes.length]}`, {
      name: `st_bush_${i}`, parent: root, position: new Vector3(bx, 0, bz),
      width: h * 1.15, height: h, contactShadow: false,
    });
    swayers.push({ mesh: b.plane, phase: rng() * 6.28, amp: 0.045 });
    disposables.push(b);
  }
  const rocks = ['rok_01.png', 'rok_02.png', 'rok_04.png', 'rok_09.png'];
  for (let i = 0; i < 12; i++) {
    const rx = (rng() - 0.5) * 40;
    const rz = (rng() - 0.5) * 34;
    if (Math.abs(rx) < 10 && Math.abs(rz - 2) < 10) continue;
    if (Math.abs(rx) < 4.5 && rz < -5) continue;
    if (Math.hypot(rx + 12.2, rz + 4.8) < 5.4) continue;
    const h = 0.8 + rng() * 0.7;
    const rk = createPixelBillboard(scene, `./assets/game/${rocks[i % rocks.length]}`, {
      name: `st_rock_${i}`, parent: root, position: new Vector3(rx, 0, rz),
      width: h * 1.3, height: h,
    });
    disposables.push(rk);
  }

  function makeMarker(x, z, color) {
    const m = MeshBuilder.CreateTorus(`mk_${x}_${z}`, { diameter: 1.45, thickness: 0.045, tessellation: 24 }, scene);
    m.position.set(x, 0.05, z);
    m.parent = root;
    const mat = new StandardMaterial(`mkMat_${x}_${z}`, scene);
    mat.disableLighting = true;
    mat.emissiveColor = color;
    mat.alpha = 0.56;
    m.material = mat;
    return m;
  }

  const mRelay = makeMarker(-1.5, 8.6, new Color3(1.0, 0.76, 0.32));
  const mDepot = makeMarker(8.0, 4.5, new Color3(1.0, 0.76, 0.32));
  const mGate = makeMarker(-2.4, -14.2, new Color3(0.45, 0.86, 1.0));
  const mCrate = makeMarker(-6.8, -7.8, new Color3(0.55, 1.0, 0.62));
  const mSilvan = makeMarker(0, -21.2, new Color3(0.48, 0.92, 0.68));
  const markers = [mRelay, mDepot, mGate, mCrate, mSilvan];

  interactables.push(
    {
      id: 'enter_relay',
      x: -1.5, z: 8.6, radius: 2.3,
      label: 'Enter Relay Control Room',
      action: (ctx) => ctx.transitionTo('relay_interior', { x: 0, z: -3.2 }),
    },
    {
      id: 'enter_depot',
      x: 8.0, z: 4.5, radius: 2.3,
      label: 'Enter Maintenance Depot',
      action: (ctx) => ctx.transitionTo('depot_interior', { x: 0, z: -3.2 }),
    },
    {
      id: 'clue_lanyard',
      x: -2.4, z: -14.2, radius: 2.4,
      label: 'Inspect Gate Logbook & Lanyard',
      action: (ctx) => ctx.story.discoverClue('clue_gate', ctx),
    },
    {
      id: 'crate_helipad',
      x: -6.8, z: -7.8, radius: 2.3,
      label: 'Search Helipad Supply Crate',
      once: true,
      action: (ctx) => ctx.story.lootCrate('station_helipad', ctx),
    },
    {
      id: 'to_silvan',
      x: 0, z: -21.2, radius: 2.8,
      label: 'Follow Trail to Silvan Forest',
      action: (ctx) => ctx.transitionTo('silvan', { x: 0, z: 29.5 }),
    },
  );

  return {
    id: 'station',
    name: 'WNCORE Station 01',
    isInterior: false,
    allowEnemies: false,
    root,
    bounds,
    boxes,
    circles,
    interactables,
    defaultSpawn: { x: -1.8, z: 1.0 },
    cameraProfile: { radius: 20.5, beta: 1.15 },
    isSheltered: () => false,
    update(dt, time) {
      const p = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(time * 2.4)), 4);
      beaconMat.emissiveColor.set(p, p * 0.14, p * 0.1);
      relayBeaconLight.intensity = p * 2.6;

      for (const s of swayers) {
        s.mesh.rotation.z = Math.sin(time * 1.65 + s.phase) * s.amp;
      }
      for (const l of lamps) l.update(time);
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
