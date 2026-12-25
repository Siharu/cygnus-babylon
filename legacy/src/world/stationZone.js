import {
  TransformNode,
  Vector3,
  Color3,
  MeshBuilder,
  StandardMaterial,
  PointLight,
} from '@babylonjs/core';
import { fromIso, fromIsoVec } from '../engine/babylonApp.js';
import { createIsoSprite, createPixelBillboard, createGlowSprite } from '../engine/spriteBillboard.js';
import { createStreetLamp, mulberry32 } from './zones.js';
import { bakeBlendedTerrain } from './terrainPainter.js';

// Exact WNCORE Station 01 building layout & metadata from cygnus-project/src/station/main.js & meta.js
const BLD_META = {
  relay_station: { file: 'bld_relay_station.png', w: 277, h: 635, ax: 0.4874, top: [0.4946, 0.1244], glows: [[0.6968, 0.8394, 4.0, [0.95, 0.7, 0.35]], [0.4224, 0.8047, 3.0, [0.9, 0.62, 0.3]]] },
  maintenance_depot: { file: 'bld_maintenance_depot.png', w: 394, h: 211, ax: 0.5473, glows: [[0.1463, 0.4982, 2.8, [0.92, 0.68, 0.32]], [0.6027, 0.5515, 2.8, [0.94, 0.7, 0.32]]] },
  utility_shed: { file: 'bld_utility_shed.png', w: 279, h: 205, ax: 0.4617, glows: [[0.7058, 0.4525, 2.6, [0.92, 0.66, 0.28]]] },
  water_tower: { file: 'bld_water_tower.png', w: 212, h: 333, ax: 0.4241, glows: [[0.3858, 0.2723, 1.5, [0.85, 0.68, 0.45]]] },
  watchtower: { file: 'ranger_tower_blender.png', w: 199, h: 274, ax: 0.5, glows: [[0.465, 0.353, 2.8, [0.92, 0.68, 0.32]], [0.535, 0.353, 2.2, [0.92, 0.68, 0.28]]] },
  checkpoint_booth: { file: 'bld_checkpoint_booth.png', w: 337, h: 237, ax: 0.5613, glows: [[0.3512, 0.4462, 3.4, [0.94, 0.72, 0.36]], [0.7363, 0.7, 1.8, [0.92, 0.68, 0.28]]] },
  residential_cottage: { file: 'bld_residential_cottage.png', w: 333, h: 237, ax: 0.5742, glows: [[0.3675, 0.3743, 2.8, [0.92, 0.72, 0.35]], [0.2198, 0.6798, 2.4, [0.92, 0.7, 0.34]], [0.3125, 0.6797, 2.2, [0.94, 0.74, 0.44]]] },
  ruined_building: { file: 'bld_ruined_building.png', w: 375, h: 260, ax: 0.4353, glows: [] },
};

const BLD = {
  station: { k: 'relay_station', x: -14, z: -14, rx: 3.2, rz: 3.2, h: 24.0, L: [[3.13, -0.97, [1.0, 0.72, 0.4], 3.2]] },
  shed: { k: 'utility_shed', x: 0, z: -16, rx: 3, rz: 3, h: 7.4, L: [[3.6, 3.6, [1.0, 0.69, 0.38], 2.2]] },
  depot: { k: 'maintenance_depot', x: -33, z: -8, rx: 6, rz: 3.2, h: 9.2, L: [[0, 5, [1.0, 0.69, 0.38], 2.4]] },
  wtower: { k: 'water_tower', x: 9, z: -30, rx: 2.4, rz: 2.4, h: 15.5 },
  wtch: { k: 'watchtower', x: -27, z: 6, rx: 2.2, rz: 2.2, h: 13.5, L: [[2, 2, [1.0, 0.75, 0.44], 1.6]] },
  booth: { k: 'checkpoint_booth', x: -11.5, z: 9.9, rx: 3, rz: 3, h: 8.2, L: [[3, 3, [1.0, 0.72, 0.4], 2.2]] },
  cottage: { k: 'residential_cottage', x: 15, z: -3, rx: 4, rz: 3.6, h: 9.0, L: [[1.4, 4.6, [1.0, 0.75, 0.44], 2.4]] },
  ruin: { k: 'ruined_building', x: 31, z: -14, rx: 5, rz: 4.5, h: 10.5 },
};

// Exact painter-order terrain zones from cygnus-project/src/station/main.js
const ZONES = [
  { m: 's', r: [-49, 11, 49, 22.2], soft: 1.8, n: 1.6 },
  { m: 'a', r: [-49, 13.4, 49, 19.8], soft: 0.8, n: 0.5 },
  { m: 's', r: [-14, -22, 9, -8], soft: 2.4, n: 2 },
  { m: 's', r: [-41, -15, -24, 2], soft: 2.4, n: 2 },
  { m: 's', r: [-34, -9, -18, -5], soft: 2.0, n: 1.8 },
  { m: 's', r: [-29, 2, -25, 13.6], soft: 1.8, n: 1.4 },
  { m: 's', c: [-27, 6, 5], soft: 2, n: 2 },
  { m: 's', c: [9, -30, 5.2], soft: 2.2, n: 1.8 },
  { m: 's', r: [6.5, -31, 11.5, -13], soft: 2.0, n: 1.8 },
  { m: 's', r: [1, -10, 9, -4], soft: 2.0, n: 1.6 },
  { m: 's', r: [8, -9, 23, 5], soft: 2.5, n: 2.4 },
  { m: 's', r: [13.5, 4, 17.2, 13.6], soft: 1.8, n: 1.6 },
  { m: 's', r: [21, -13, 27, -7], soft: 2.0, n: 1.8 },
  { m: 's', r: [-16, 4.5, -7, 13.6], soft: 1.8, n: 1.6 },
  { m: 'p', r: [-15, 5.0, -8, 13.6], soft: 1.0, n: 1.2 },
  { m: 'p', r: [-22.5, -9.6, -1.5, 5.4], soft: 1, n: 1.3 },
  ...['station', 'shed', 'depot', 'cottage', 'wtower', 'wtch'].map((id) => {
    const { x, z, rx, rz } = BLD[id];
    const pad = id === 'station' ? 1.8 : 1.15;
    return { m: id === 'station' ? 'p' : 's', r: [x - rx - pad, z - rz - pad, x + rx + pad, z + rz + pad], soft: 1.05, n: 0.55 };
  }),
  { m: 'p', r: [24, -21, 37, -8], soft: 0.8, n: 3 },
  { m: 's', r: [-22.6, 22, -19.4, 36.5], soft: 1.6, n: 1.4 },
];

export async function buildStationZone(app, atmosphere) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_station', scene);
  const disposables = [];
  const boxes = [];
  const circles = [];
  const interactables = [];
  const swayers = [];
  const lamps = [];
  const glowRefs = [];
  const lampLights = [];

  const bounds = { x0: -38, x1: 38, z0: -38, z1: 38 };

  // Authentic FBM-blended 14×14 multi-tile terrain (grass, soil, asphalt, pavement)
  const ground = await bakeBlendedTerrain(scene, atmosphere, {
    name: 'station_terrain',
    width: 98,
    depth: 98,
    gridN: 14,
    cellPx: 64,
    zones: ZONES,
    seed: 101,
    parent: root,
    tint: new Color3(0.95, 0.96, 0.94),
    paintDetails(ctx, pxX, pxZ, ppuX, ppuZ) {
      // Subtle tyre tracks & weathered asphalt edges
      ctx.fillStyle = 'rgba(22,26,30,0.22)';
      ctx.fillRect(pxX(-48), pxZ(15.1), 96 * ppuX, 0.55 * ppuZ);
      ctx.fillRect(pxX(-48), pxZ(17.5), 96 * ppuX, 0.55 * ppuZ);

      // Yellow dashed road center line + checkpoint stop line & crosswalk
      ctx.fillStyle = 'rgba(182,148,74,0.62)';
      for (let x = -48; x < 48; x += 5.6) {
        if (x > -13.5 && x < -6.5) continue;
        ctx.fillRect(pxX(x), pxZ(16.55) - 0.08 * ppuZ, 2.4 * ppuX, 0.16 * ppuZ);
      }
      ctx.fillStyle = 'rgba(205,194,162,0.52)';
      ctx.fillRect(pxX(-14.2), pxZ(13.6), 0.34 * ppuX, 6.0 * ppuZ);
      for (let z = 14.1; z < 19.4; z += 1.15) {
        ctx.fillRect(pxX(-12.6), pxZ(z), 1.6 * ppuX, 0.36 * ppuZ);
      }

      // Soft contact plinths beneath the painted buildings
      ctx.fillStyle = 'rgba(8,12,16,0.12)';
      for (const id of ['station', 'cottage', 'shed', 'depot', 'booth', 'ruin']) {
        const { x, z, rx, rz } = BLD[id];
        for (let i = 0; i < 5; i++) {
          const pad = 0.08 + i * 0.14;
          ctx.fillRect(pxX(x - rx - pad), pxZ(z - rz - pad), 2 * (rx + pad) * ppuX, 2 * (rz + pad) * ppuZ);
        }
      }
    },
  });
  disposables.push(ground);

  // Place ALL 8 authentic painted WNCORE Station buildings
  let relayBeaconMat = null;
  let relayBeaconLight = null;
  for (const [id, b] of Object.entries(BLD)) {
    const meta = BLD_META[b.k];
    const pos = fromIsoVec(b.x, b.z, 0);
    const h = b.h;
    const w = h * (meta.w / meta.h);

    const spr = createIsoSprite(scene, `./assets/game/${meta.file}`, {
      name: `st_bld_${id}`,
      parent: root,
      position: pos,
      width: w,
      height: h,
      ax: meta.ax,
      ay: 0.04,
      layer: 'building',
      alphaCutOff: 0.32,
      emissive: new Color3(0.16, 0.15, 0.17),
      shadowGen,
      shadowProxy: false,
      contactShadow: true,
      shadowScale: 0.62,
    });
    disposables.push(spr);

    // Collision box converted cleanly to Babylon XZ
    boxes.push({ x0: b.x - b.rx, x1: b.x + b.rx, z0: -b.z - b.rz, z1: -b.z + b.rz });

    // Practical glow accents handle window warmth cleanly without blowing WebGL2's 14-UBO light limit
    for (const [gx, gy, gSize, gc] of meta.glows || []) {
      const localX = (gx - meta.ax) * w;
      const localY = (1 - gy) * h;
      const g = createGlowSprite(scene, {
        name: `st_gl_${id}_${gx}`,
        parent: spr.plane,
        position: new Vector3(localX, localY + (0.5 - 0.04) * h - h * 0.5, -0.05),
        size: gSize,
        color: new Color3(gc[0], gc[1], gc[2]),
        alpha: 0.28,
      });
      glowRefs.push(g);
    }

    // Red aircraft beacon atop the real painted Relay Station mast
    if (id === 'station') {
      const topX = (meta.top[0] - meta.ax) * w;
      const topY = (1 - meta.top[1]) * h;
      const bSphere = MeshBuilder.CreateSphere('relay_beacon', { diameter: 0.58, segments: 10 }, scene);
      bSphere.position.set(pos.x + topX * 0.707, topY, pos.z + topX * 0.707);
      bSphere.parent = root;
      bSphere.renderingGroupId = 2;
      relayBeaconMat = new StandardMaterial('beaconMat', scene);
      relayBeaconMat.disableLighting = true;
      relayBeaconMat.emissiveColor = new Color3(1.0, 0.14, 0.1);
      bSphere.material = relayBeaconMat;

      relayBeaconLight = new PointLight('beaconLight', bSphere.position.clone(), scene);
      relayBeaconLight.diffuse = new Color3(1.0, 0.22, 0.14);
      relayBeaconLight.range = 16;
      relayBeaconLight.intensity = 2.4;
      disposables.push({ dispose: () => relayBeaconLight.dispose() });
    }
  }

  // Authentic SRC-059 painted streetlamps along courtyard & road
  const lampDefs = [
    { lx: -6.5, lz: 2.5, flip: false },
    { lx: 8.5, lz: 11.8, flip: true },
    { lx: -21.5, lz: 11.8, flip: false },
  ];
  lampDefs.forEach((ld, i) => {
    const wp = fromIso(ld.lx, ld.lz);
    const l = createStreetLamp(scene, atmosphere, shadowGen, {
      name: `st_lamp_${i}`,
      parent: root,
      x: wp.x,
      z: wp.z,
      height: 6.2,
      spriteUrl: './assets/poi/SRC-059_MasterSheetA_Extract.png',
      flip: ld.flip,
    });
    lamps.push(l);
    circles.push(l.circle);
    disposables.push(l);
  });

  // Grounded supply crate, barrels & bench near courtyard
  const props = [
    { file: 'crate_wood_closed.png', lx: -4.2, lz: 4.2, w: 1.8, h: 1.5 },
    { file: 'barrel_metal_rust.png', lx: -26.5, lz: -5.5, w: 1.1, h: 1.5 },
    { file: 'barrel_metal_olive.png', lx: -25.4, lz: -6.2, w: 1.1, h: 1.5 },
    { file: 'bench_wood_se.png', lx: 9.8, lz: 3.4, w: 2.2, h: 1.2 },
  ];
  props.forEach((p, idx) => {
    const wp = fromIsoVec(p.lx, p.lz, 0);
    const s = createIsoSprite(scene, `./assets/furniture/${p.file}`, {
      name: `st_prop_${idx}`, parent: root, position: wp, width: p.w, height: p.h, ay: 0.1, contactShadow: true,
    });
    circles.push({ x: wp.x, z: wp.z, r: p.w * 0.34 });
    disposables.push(s);
  });

  // Dense authentic perimeter forest, undergrowth, reeds south of road, and road boulders
  const rng = mulberry32(0x5eed01);
  const trees = [
    ['fol_banyan_tree.png', 13.5], ['fol_round_canopy_tree.png', 11.8],
    ['fol_slim_canopy_tree.png', 12.6], ['fol_wide_branching_tree.png', 11.8],
    ['fol_young_tree.png', 7.8], ['fol_sapling.png', 5.2],
  ];
  const bushes = ['fol_dense_bush.png', 'fol_low_wide_bush.png', 'fol_thorny_shrub.png', 'fol_flowering_bush.png', 'fol_tropical_banana_plant.png'];
  const plants = ['fol_fern_clump.png', 'fol_tall_wild_grass.png', 'fol_yellow_flower_patch.png', 'fol_broadleaf_plant.png', 'fol_white_wildflower_patch.png'];
  const rocks = ['rok_01.png', 'rok_02.png', 'rok_04.png', 'rok_05.png', 'rok_09.png'];

  const isBlockedForPlant = (lx, lz, pad = 2.0) => {
    if (lz > 10.5 && lz < 22.8) return true; // main asphalt road
    if (lx > -25.5 && lx < -16.5 && lz > 20) return true; // south forest trail
    if (lx > -24 && lx < 2 && lz > -11 && lz < 11) return true; // central courtyard
    for (const b of Object.values(BLD)) {
      if (Math.abs(lx - b.x) < b.rx + pad && Math.abs(lz - b.z) < b.rz + pad) return true;
    }
    return false;
  };

  for (let i = 0; i < 68; i++) {
    const lx = (rng() - 0.5) * 90;
    const lz = (rng() - 0.5) * 90;
    if (Math.hypot(lx + 6, lz + 4) < 28) continue;
    if (isBlockedForPlant(lx, lz, 4.2)) continue;
    const [file, baseH] = trees[i % trees.length];
    const h = baseH * (0.78 + rng() * 0.28);
    const wp = fromIsoVec(lx, lz, 0);
    const t = createPixelBillboard(scene, `./assets/game/${file}`, {
      name: `st_tree_${i}`, parent: root, position: wp, width: h * 0.92, height: h, contactShadow: true, shadowScale: 0.45,
    });
    t.plane.scaling.x = rng() < 0.5 ? -1 : 1;
    swayers.push({ mesh: t.plane, phase: rng() * 6.28, amp: 0.018 + rng() * 0.018 });
    disposables.push(t);
  }
  for (let i = 0; i < 54; i++) {
    const lx = (rng() - 0.5) * 82;
    const lz = (rng() - 0.5) * 82;
    if (isBlockedForPlant(lx, lz, 2.2)) continue;
    const h = 2.1 + rng() * 1.4;
    const b = createPixelBillboard(scene, `./assets/game/${bushes[i % bushes.length]}`, {
      name: `st_bush_${i}`, parent: root, position: fromIsoVec(lx, lz, 0), width: h * 1.25, height: h, contactShadow: false,
    });
    swayers.push({ mesh: b.plane, phase: rng() * 6.28, amp: 0.032 });
    disposables.push(b);
  }
  for (let i = 0; i < 38; i++) {
    const lx = (rng() - 0.5) * 70;
    const lz = (rng() - 0.5) * 70;
    if (isBlockedForPlant(lx, lz, 1.5)) continue;
    const h = 1.2 + rng() * 1.0;
    const pl = createPixelBillboard(scene, `./assets/game/${plants[i % plants.length]}`, {
      name: `st_plant_${i}`, parent: root, position: fromIsoVec(lx, lz, 0), width: h * 1.35, height: h, contactShadow: false,
    });
    swayers.push({ mesh: pl.plane, phase: rng() * 6.28, amp: 0.042 });
    disposables.push(pl);
  }
  // Marsh reeds & cattails south of the road
  for (let i = 0; i < 20; i++) {
    const lx = (rng() - 0.5) * 78;
    const lz = 23.0 + rng() * 4.5;
    if (lx > -24 && lx < -18) continue;
    const h = 2.8 + rng() * 1.6;
    const rd = createPixelBillboard(scene, `./assets/game/${i % 2 ? 'fol_cattails.png' : 'fol_marsh_reeds.png'}`, {
      name: `st_reed_${i}`, parent: root, position: fromIsoVec(lx, lz, 0), width: h * 0.9, height: h, contactShadow: false,
    });
    swayers.push({ mesh: rd.plane, phase: rng() * 6.28, amp: 0.045 });
    disposables.push(rd);
  }
  // Large boulders closing east & west road ends
  for (const sx of [-34, 34]) {
    for (const [k, dx, lz] of [['rok_01.png', -0.6, 13.8], ['rok_04.png', 0.5, 16.8], ['rok_02.png', -0.3, 19.6]]) {
      const wp = fromIsoVec(sx + dx, lz, 0);
      const rk = createPixelBillboard(scene, `./assets/game/${k}`, {
        name: `st_rb_${sx}_${lz}`, parent: root, position: wp, width: 4.8, height: 3.8, contactShadow: true,
      });
      circles.push({ x: wp.x, z: wp.z, r: 1.5 });
      disposables.push(rk);
    }
  }
  for (let i = 0; i < 14; i++) {
    const lx = (rng() - 0.5) * 76;
    const lz = (rng() - 0.5) * 76;
    if (isBlockedForPlant(lx, lz, 2.5)) continue;
    const rk = createPixelBillboard(scene, `./assets/game/${rocks[i % rocks.length]}`, {
      name: `st_rk_${i}`, parent: root, position: fromIsoVec(lx, lz, 0), width: 2.2, height: 1.7, contactShadow: true,
    });
    disposables.push(rk);
  }

  // Subscribe building lights & window glows to atmosphere lamp factor
  const unsubLamp = atmosphere.onLampFactor((lf) => {
    for (const ll of lampLights) ll.light.intensity = ll.base * (0.35 + lf * 0.95);
    for (const g of glowRefs) g.mat.alpha = Math.min(0.6, g.baseAlpha * (0.35 + lf * 1.1));
  });
  disposables.push({ dispose: unsubLamp });

  // Grounded interaction markers
  const makeMarker = (lx, lz, color) => {
    const wp = fromIsoVec(lx, lz, 0.06);
    const m = MeshBuilder.CreateTorus(`mk_${lx}_${lz}`, { diameter: 2.1, thickness: 0.06, tessellation: 24 }, scene);
    m.position.copyFrom(wp);
    m.parent = root;
    m.renderingGroupId = 0;
    const mat = new StandardMaterial(`mkMat_${lx}_${lz}`, scene);
    mat.disableLighting = true;
    mat.disableDepthWrite = true;
    mat.emissiveColor = color;
    mat.alpha = 0.62;
    m.material = mat;
    return { mesh: m, x: wp.x, z: wp.z };
  };

  const mRelay = makeMarker(-11.2, -9.8, new Color3(1.0, 0.78, 0.34));
  const mDepot = makeMarker(-31.0, -3.5, new Color3(1.0, 0.78, 0.34));
  const mCottage = makeMarker(15.2, 2.0, new Color3(1.0, 0.78, 0.34));
  const mBooth = makeMarker(-9.0, 12.6, new Color3(0.45, 0.86, 1.0));
  const mCrate = makeMarker(-4.2, 5.8, new Color3(0.55, 1.0, 0.62));
  const mSilvan = makeMarker(-21.0, 32.0, new Color3(0.48, 0.92, 0.68));
  const markers = [mRelay, mDepot, mCottage, mBooth, mCrate, mSilvan];

  interactables.push(
    {
      id: 'enter_relay',
      x: mRelay.x, z: mRelay.z, radius: 3.1,
      label: 'Enter Relay Control Room',
      action: (ctx) => ctx.transitionTo('relay_interior', fromIso(-4.8, 3.8)),
    },
    {
      id: 'enter_depot',
      x: mDepot.x, z: mDepot.z, radius: 3.2,
      label: 'Enter Maintenance Depot',
      action: (ctx) => ctx.transitionTo('depot_interior', fromIso(0, -1.5)),
    },
    {
      id: 'enter_cottage',
      x: mCottage.x, z: mCottage.z, radius: 3.1,
      label: "Enter Operators' Cottage",
      action: (ctx) => ctx.transitionTo('cottage_interior', fromIso(-5.2, 2.1)),
    },
    {
      id: 'clue_lanyard',
      x: mBooth.x, z: mBooth.z, radius: 3.0,
      label: 'Inspect Checkpoint Booth & Lanyard',
      action: (ctx) => ctx.story.discoverClue('clue_gate', ctx),
    },
    {
      id: 'crate_helipad',
      x: mCrate.x, z: mCrate.z, radius: 2.6,
      label: 'Search Yard Supply Crate',
      once: true,
      action: (ctx) => ctx.story.lootCrate('station_helipad', ctx),
    },
    {
      id: 'to_silvan',
      x: mSilvan.x, z: mSilvan.z, radius: 3.6,
      label: 'Follow Trail to Silvan Forest',
      action: (ctx) => ctx.transitionTo('silvan', fromIso(0, -28)),
    },
  );

  const defSp = fromIso(-8.5, -2.5);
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
    defaultSpawn: { x: defSp.x, z: defSp.z },
    cameraProfile: { radius: 64, beta: 0.9553 },
    isSheltered: () => false,
    update(_dt, time) {
      if (relayBeaconMat && relayBeaconLight) {
        const p = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(time * 2.4)), 4);
        relayBeaconMat.emissiveColor.set(p, p * 0.14, p * 0.1);
        relayBeaconLight.intensity = p * 3.0;
      }
      for (const s of swayers) s.mesh.rotation.z = Math.sin(time * 1.45 + s.phase) * s.amp;
      for (const l of lamps) l.update(time);
      for (let i = 0; i < markers.length; i++) {
        const sc = 0.94 + Math.sin(time * 2.6 + i) * 0.08;
        markers[i].mesh.scaling.set(sc, 1, sc);
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
      root.dispose(false, true);
    },
  };
}
