import {
  TransformNode,
  Color3,
  MeshBuilder,
  PBRMaterial,
  StandardMaterial,
} from '@babylonjs/core';
import { fromIso, fromIsoVec } from '../engine/babylonApp.js';
import { createStreetLamp, mulberry32 } from './zones.js';
import { createPixelBillboard } from '../engine/spriteBillboard.js';
import { bakeBlendedTerrain } from './terrainPainter.js';

const SILVAN_ZONES = [
  { m: 's', r: [-3.2, -36, 3.2, -14], soft: 1.8, n: 1.6 },
  { m: 's', r: [-4.6, -16, 1.2, 4], soft: 2.0, n: 1.8 },
  { m: 's', r: [-2.0, 2, 4.0, 20], soft: 2.0, n: 1.8 },
  { m: 's', r: [-3.0, 18, 3.0, 36], soft: 1.8, n: 1.6 },
  { m: 's', c: [6.5, 0, 5.2], soft: 2.2, n: 1.8 }, // rain shelter clearing
];

export async function buildSilvanZone(app, atmosphere) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_silvan', scene);
  const bounds = { x0: -22, x1: 22, z0: -34, z1: 34 };
  const boxes = [];
  const circles = [];
  const interactables = [];
  const disposables = [];
  const swayers = [];
  const lamps = [];

  // Organic FBM-blended moss grass & winding dirt trail
  const ground = await bakeBlendedTerrain(scene, atmosphere, {
    name: 'silvan_terrain',
    width: 66,
    depth: 86,
    gridN: 12,
    cellPx: 64,
    zones: SILVAN_ZONES,
    seed: 511,
    parent: root,
    tint: new Color3(0.84, 0.9, 0.8),
  });
  disposables.push(ground);

  // Wooden rain shelter lean-to mid-trail (blocks wetness / rain exposure)
  const shelterPos = fromIso(6.5, 0);
  const woodMat = new PBRMaterial('sh_wood', scene);
  woodMat.albedoColor = new Color3(0.28, 0.21, 0.16);
  woodMat.roughness = 0.88;
  const roofMat = new PBRMaterial('sh_roof', scene);
  roofMat.albedoColor = new Color3(0.2, 0.23, 0.2);
  roofMat.roughness = 0.78;
  const sRoof = MeshBuilder.CreateBox('sh_roof_box', { width: 5.8, height: 0.24, depth: 4.8 }, scene);
  sRoof.position.set(shelterPos.x, 3.2, shelterPos.z);
  sRoof.rotation.z = -0.14;
  sRoof.material = roofMat;
  sRoof.parent = root;
  sRoof.renderingGroupId = 2;
  if (shadowGen) shadowGen.addShadowCaster(sRoof, false);

  for (const [px, pz] of [[-2.4, -2.0], [2.4, -2.0], [-2.4, 2.0], [2.4, 2.0]]) {
    const post = MeshBuilder.CreateCylinder(`sh_post_${px}_${pz}`, { diameter: 0.22, height: 3.2, tessellation: 8 }, scene);
    post.position.set(shelterPos.x + px, 1.6, shelterPos.z + pz);
    post.material = woodMat;
    post.parent = root;
    post.renderingGroupId = 2;
    circles.push({ x: shelterPos.x + px, z: shelterPos.z + pz, r: 0.24 });
  }
  const bench = createPixelBillboard(scene, './assets/furniture/bench_wood_sw.png', {
    name: 'sh_bench', parent: root, position: fromIsoVec(6.8, -0.4, 0), width: 2.1, height: 1.15,
  });
  disposables.push(bench);

  // Authentic SRC-059 trail lamps with warm Fresnel cones & ground light pools
  const lampDefs = [
    { lx: -3.8, lz: -21, flip: false },
    { lx: 2.4, lz: -1.5, flip: true },
    { lx: -3.6, lz: 19, flip: false },
  ];
  lampDefs.forEach((ld, i) => {
    const wp = fromIso(ld.lx, ld.lz);
    const l = createStreetLamp(scene, atmosphere, shadowGen, {
      name: `sil_lamp_${i}`, parent: root, x: wp.x, z: wp.z, height: 5.6,
      spriteUrl: './assets/poi/SRC-059_MasterSheetA_Extract.png', flip: ld.flip, range: 15,
    });
    lamps.push(l);
    circles.push(l.circle);
    disposables.push(l);
  });

  // Dense multi-layer forest trees, ferns, wildflowers & moss rocks
  const rng = mulberry32(0x511fa0);
  const trees = [
    ['fol_banyan_tree.png', 12.2], ['fol_round_canopy_tree.png', 11.2],
    ['fol_wide_branching_tree.png', 11.4], ['fol_slim_canopy_tree.png', 11.8],
    ['fol_young_tree.png', 7.4],
  ];
  for (let i = 0; i < 82; i++) {
    const lz = (rng() - 0.5) * 74;
    const side = rng() < 0.5 ? -1 : 1;
    const dist = 6.8 + rng() * 19;
    const pathCenter = Math.sin(lz * 0.1) * 1.8;
    const lx = pathCenter + side * dist;
    if (Math.hypot(lx - 6.5, lz) < 6.0) continue;
    if (Math.abs(lx) < 10.5 && lz > -4 && lz < 14) continue; // keep spawn sightline clear!
    const [file, baseH] = trees[i % trees.length];
    const h = baseH * (0.76 + rng() * 0.34);
    const wp = fromIsoVec(lx, lz, 0);
    const tree = createPixelBillboard(scene, `./assets/game/${file}`, {
      name: `sil_tree_${i}`, parent: root, position: wp, width: h * 0.9, height: h, contactShadow: true, shadowScale: 0.45,
    });
    tree.plane.scaling.x = rng() < 0.5 ? -1 : 1;
    swayers.push({ mesh: tree.plane, phase: rng() * 6.28, amp: 0.02 + rng() * 0.02 });
    if (dist < 13 && i % 3 === 0) circles.push({ x: wp.x, z: wp.z, r: 0.55 });
    disposables.push(tree);
  }

  const undergrowth = [
    'fol_fern_clump.png', 'fol_dense_bush.png', 'fol_broadleaf_plant.png',
    'fol_tall_wild_grass.png', 'fol_white_wildflower_patch.png', 'fol_yellow_flower_patch.png',
  ];
  for (let i = 0; i < 65; i++) {
    const lz = (rng() - 0.5) * 68;
    const side = rng() < 0.5 ? -1 : 1;
    const pathCenter = Math.sin(lz * 0.1) * 1.8;
    const lx = pathCenter + side * (3.2 + rng() * 16);
    if (Math.hypot(lx - 6.5, lz) < 4.2) continue;
    const h = 1.2 + rng() * 1.2;
    const g = createPixelBillboard(scene, `./assets/game/${undergrowth[i % undergrowth.length]}`, {
      name: `sil_und_${i}`, parent: root, position: fromIsoVec(lx, lz, 0), width: h * 1.3, height: h, contactShadow: false,
    });
    swayers.push({ mesh: g.plane, phase: rng() * 6.28, amp: 0.045 });
    disposables.push(g);
  }

  const rocks = ['rok_03.png', 'rok_05.png', 'rok_10.png', 'rok_14.png', 'rok_18.png'];
  for (let i = 0; i < 18; i++) {
    const lz = (rng() - 0.5) * 66;
    const side = i % 2 === 0 ? -1 : 1;
    const lx = side * (4.2 + rng() * 14);
    if (Math.hypot(lx - 6.5, lz) < 4.5) continue;
    const h = 1.1 + rng() * 0.9;
    disposables.push(createPixelBillboard(scene, `./assets/game/${rocks[i % rocks.length]}`, {
      name: `sil_rock_${i}`, parent: root, position: fromIsoVec(lx, lz, 0), width: h * 1.35, height: h,
    }));
  }

  // Dropped operator field kit mid-trail (Clue #5)
  disposables.push(createPixelBillboard(scene, './assets/props/fieldkit_open.png', {
    name: 'sil_fieldkit', parent: root, position: fromIsoVec(-2.2, 4.5, 0), width: 1.3, height: 1.05, contactShadow: true,
  }));

  const makeMarker = (lx, lz, color) => {
    const wp = fromIsoVec(lx, lz, 0.06);
    const m = MeshBuilder.CreateTorus(`smk_${lx}_${lz}`, { diameter: 2.0, thickness: 0.06, tessellation: 24 }, scene);
    m.position.copyFrom(wp);
    m.parent = root;
    m.renderingGroupId = 0;
    const mat = new StandardMaterial(`smkMat_${lx}_${lz}`, scene);
    mat.disableLighting = true;
    mat.disableDepthWrite = true;
    mat.emissiveColor = color;
    mat.alpha = 0.64;
    m.material = mat;
    return { mesh: m, x: wp.x, z: wp.z };
  };
  const mStation = makeMarker(0, -31.0, new Color3(0.48, 0.86, 1.0));
  const mKit = makeMarker(-2.2, 4.5, new Color3(1.0, 0.76, 0.34));
  const mCity = makeMarker(0, 31.0, new Color3(1.0, 0.48, 0.36));
  const markers = [mStation, mKit, mCity];

  interactables.push(
    {
      id: 'silvan_to_station',
      x: mStation.x, z: mStation.z, radius: 3.4,
      label: 'Return to WNCORE Station 01',
      action: (ctx) => ctx.transitionTo('station', fromIso(-21.0, 29.0)),
    },
    {
      id: 'silvan_fieldkit',
      x: mKit.x, z: mKit.z, radius: 2.6,
      label: 'Inspect Dropped Operator Field Kit',
      action: (ctx) => ctx.story.discoverClue('clue_fieldkit', ctx),
    },
    {
      id: 'silvan_to_city',
      x: mCity.x, z: mCity.z, radius: 3.4,
      label: 'Enter Unnamed City ("???")',
      action: (ctx) => ctx.transitionTo('city', fromIso(0, 44.0)),
    },
  );

  const defSp = fromIso(0, -28.0);
  return {
    id: 'silvan',
    name: 'Silvan Forest Trail',
    isInterior: false,
    allowEnemies: false,
    fireflies: true,
    root,
    bounds,
    boxes,
    circles,
    interactables,
    defaultSpawn: { x: defSp.x, z: defSp.z },
    cameraProfile: { radius: 36, beta: 0.9553 },
    isSheltered: (wx, wz) => Math.abs(wx - shelterPos.x) < 3.2 && Math.abs(wz - shelterPos.z) < 2.8,
    update(_dt, time) {
      for (const s of swayers) s.mesh.rotation.z = Math.sin(time * 1.4 + s.phase) * s.amp;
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
