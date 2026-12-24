import {
  TransformNode,
  Vector3,
  Color3,
  MeshBuilder,
  PBRMaterial,
  StandardMaterial,
} from '@babylonjs/core';
import { createTexturedGround, createRoadStrip, createStreetLamp, mulberry32 } from './zones.js';
import { createPixelBillboard } from '../engine/spriteBillboard.js';

export async function buildSilvanZone(app, atmosphere) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_silvan', scene);
  const bounds = { x0: -20, x1: 20, z0: -34, z1: 34 };
  const boxes = [];
  const circles = [];
  const interactables = [];
  const disposables = [];
  const swayers = [];
  const lamps = [];

  // Lush forest ground
  disposables.push(createTexturedGround(scene, atmosphere, {
    width: 56, depth: 82, textureUrl: './assets/game/tile_grass1.jpg', tileU: 12, tileV: 18,
    name: 'silvan_ground', parent: root, tint: new Color3(0.68, 0.78, 0.62),
  }));

  // Winding dirt forest path (north to south segments)
  const pathSegs = [
    { x: 0, z: 24, w: 4.8, d: 18 },
    { x: -1.8, z: 9, w: 4.6, d: 16 },
    { x: 0.6, z: -6, w: 4.8, d: 18 },
    { x: -0.4, z: -23, w: 5.0, d: 18 },
  ];
  pathSegs.forEach((ps, i) => {
    disposables.push(createRoadStrip(scene, atmosphere, {
      width: ps.w, depth: ps.d, x: ps.x, z: ps.z, y: 0.02 + i * 0.001,
      textureUrl: './assets/game/tile_soil2.jpg', tileU: 2, tileV: 5,
      name: `silvan_path_${i}`, parent: root, tint: new Color3(0.72, 0.62, 0.52),
    }));
  });

  // Wooden rain shelter lean-to mid-trail (blocks wetness / rain exposure)
  const shelterX = 5.4;
  const shelterZ = 1.5;
  const woodMat = new PBRMaterial('sh_wood', scene);
  woodMat.albedoColor = new Color3(0.28, 0.21, 0.16);
  woodMat.roughness = 0.88;
  const roofMat = new PBRMaterial('sh_roof', scene);
  roofMat.albedoColor = new Color3(0.2, 0.23, 0.2);
  roofMat.roughness = 0.78;
  const sRoof = MeshBuilder.CreateBox('sh_roof_box', { width: 5.6, height: 0.24, depth: 4.6 }, scene);
  sRoof.position.set(shelterX, 3.05, shelterZ);
  sRoof.rotation.z = -0.16;
  sRoof.material = roofMat;
  sRoof.parent = root;
  if (shadowGen) shadowGen.addShadowCaster(sRoof, false);

  for (const [px, pz] of [[-2.4, -2.0], [2.4, -2.0], [-2.4, 2.0], [2.4, 2.0]]) {
    const post = MeshBuilder.CreateCylinder(`sh_post_${px}_${pz}`, { diameter: 0.22, height: 3.1, tessellation: 8 }, scene);
    post.position.set(shelterX + px, 1.55, shelterZ + pz);
    post.material = woodMat;
    post.parent = root;
    if (shadowGen) shadowGen.addShadowCaster(post, false);
    circles.push({ x: shelterX + px, z: shelterZ + pz, r: 0.22 });
  }
  const bench = createPixelBillboard(scene, './assets/furniture/bench_wood_sw.png', {
    name: 'sh_bench', parent: root, position: new Vector3(shelterX + 0.5, 0, shelterZ + 0.2),
    width: 1.9, height: 1.0,
  });
  disposables.push(bench);

  // Trail lantern posts
  const lampDefs = [
    { x: -3.2, z: 22.0, armDir: 1 },
    { x: 2.2, z: 2.5, armDir: -1 },
    { x: -3.4, z: -18.0, armDir: 1 },
  ];
  lampDefs.forEach((ld, i) => {
    const l = createStreetLamp(scene, atmosphere, shadowGen, {
      name: `sil_lamp_${i}`, parent: root, x: ld.x, z: ld.z, height: 4.2, armDir: ld.armDir,
      color: new Color3(1.0, 0.72, 0.34), range: 13,
    });
    lamps.push(l);
    circles.push(l.circle);
    disposables.push(l);
  });

  // Dense multi-layer forest trees, ferns, wildflowers & moss rocks
  const rng = mulberry32(0x511fa0);
  const trees = [
    'fol_banyan_tree.png', 'fol_round_canopy_tree.png', 'fol_wide_branching_tree.png',
    'fol_slim_canopy_tree.png', 'fol_young_tree.png',
  ];
  for (let i = 0; i < 88; i++) {
    const tz = (rng() - 0.5) * 70;
    const side = rng() < 0.5 ? -1 : 1;
    const dist = 3.8 + rng() * 17.5;
    const pathCenter = Math.sin(tz * 0.08) * 1.6;
    const tx = pathCenter + side * dist;
    if (Math.hypot(tx - shelterX, tz - shelterZ) < 4.5) continue;
    const h = 4.6 + rng() * 3.8;
    const tree = createPixelBillboard(scene, `./assets/game/${trees[i % trees.length]}`, {
      name: `sil_tree_${i}`, parent: root, position: new Vector3(tx, 0, tz),
      width: h * 0.88, height: h, shadowGen, shadowProxy: i % 3 === 0,
    });
    swayers.push({ mesh: tree.plane, phase: rng() * 6.28, amp: 0.025 + rng() * 0.025 });
    if (dist < 14 && i % 3 === 0) circles.push({ x: tx, z: tz, r: 0.55 });
    disposables.push(tree);
  }

  const undergrowth = [
    'fol_fern_clump.png', 'fol_dense_bush.png', 'fol_broadleaf_plant.png',
    'fol_tall_wild_grass.png', 'fol_white_wildflower_patch.png', 'fol_yellow_flower_patch.png',
  ];
  for (let i = 0; i < 65; i++) {
    const gz = (rng() - 0.5) * 66;
    const side = rng() < 0.5 ? -1 : 1;
    const pathCenter = Math.sin(gz * 0.08) * 1.6;
    const gx = pathCenter + side * (2.6 + rng() * 15);
    if (Math.hypot(gx - shelterX, gz - shelterZ) < 3.6) continue;
    const h = 0.85 + rng() * 1.05;
    const g = createPixelBillboard(scene, `./assets/game/${undergrowth[i % undergrowth.length]}`, {
      name: `sil_und_${i}`, parent: root, position: new Vector3(gx, 0, gz),
      width: h * 1.25, height: h, contactShadow: false,
    });
    swayers.push({ mesh: g.plane, phase: rng() * 6.28, amp: 0.055 });
    disposables.push(g);
  }

  const rocks = ['rok_03.png', 'rok_05.png', 'rok_10.png', 'rok_14.png', 'rok_18.png'];
  for (let i = 0; i < 18; i++) {
    const rz = (rng() - 0.5) * 64;
    const side = i % 2 === 0 ? -1 : 1;
    const rx = side * (3.4 + rng() * 13);
    if (Math.hypot(rx - shelterX, rz - shelterZ) < 4.0) continue;
    const h = 0.85 + rng() * 0.8;
    const rk = createPixelBillboard(scene, `./assets/game/${rocks[i % rocks.length]}`, {
      name: `sil_rock_${i}`, parent: root, position: new Vector3(rx, 0, rz),
      width: h * 1.35, height: h,
    });
    disposables.push(rk);
  }

  // Dropped operator field kit mid-trail (Clue #5)
  const kitSprite = createPixelBillboard(scene, './assets/props/fieldkit_open.png', {
    name: 'sil_fieldkit', parent: root, position: new Vector3(-2.1, 0.02, -4.5),
    width: 1.15, height: 0.9, contactShadow: true,
  });
  disposables.push(kitSprite);

  const makeMarker = (x, z, color) => {
    const m = MeshBuilder.CreateTorus(`smk_${x}_${z}`, { diameter: 1.5, thickness: 0.08, tessellation: 24 }, scene);
    m.position.set(x, 0.06, z);
    m.parent = root;
    const mat = new StandardMaterial(`smkMat_${x}_${z}`, scene);
    mat.disableLighting = true;
    mat.emissiveColor = color;
    mat.alpha = 0.72;
    m.material = mat;
    return m;
  };
  const markers = [
    makeMarker(0, 31.2, new Color3(0.48, 0.86, 1.0)),
    makeMarker(-2.1, -4.5, new Color3(1.0, 0.76, 0.34)),
    makeMarker(-0.4, -31.2, new Color3(1.0, 0.48, 0.36)),
  ];

  interactables.push(
    {
      id: 'silvan_to_station',
      x: 0, z: 31.2, radius: 2.8,
      label: 'Return to WNCORE Station 01',
      action: (ctx) => ctx.transitionTo('station', { x: 0, z: -18.5 }),
    },
    {
      id: 'silvan_fieldkit',
      x: -2.1, z: -4.5, radius: 2.2,
      label: 'Inspect Dropped Operator Field Kit',
      action: (ctx) => ctx.story.discoverClue('clue_fieldkit', ctx),
    },
    {
      id: 'silvan_to_city',
      x: -0.4, z: -31.2, radius: 2.8,
      label: 'Descend into Unnamed City ("???")',
      action: (ctx) => ctx.transitionTo('city', { x: 0, z: 35.5 }),
    },
  );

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
    defaultSpawn: { x: 0, z: 29.5 },
    cameraProfile: { radius: 17.5, beta: 1.15 },
    isSheltered: (x, z) => Math.abs(x - shelterX) < 3.0 && Math.abs(z - shelterZ) < 2.6,
    update(dt, time) {
      for (const s of swayers) {
        s.mesh.rotation.z = Math.sin(time * 1.45 + s.phase) * s.amp;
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
