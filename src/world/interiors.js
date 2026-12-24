import {
  TransformNode,
  Vector3,
  Color3,
  MeshBuilder,
  PBRMaterial,
  StandardMaterial,
  PointLight,
} from '@babylonjs/core';
import { createTexturedGround } from './zones.js';
import { createPixelBillboard } from '../engine/spriteBillboard.js';

function createRoomShell(scene, root, w, d, h, floorTex, wallColor, trimColor) {
  const floor = createTexturedGround(scene, null, {
    width: w, depth: d, textureUrl: floorTex, tileU: Math.round(w / 2.2), tileV: Math.round(d / 2.2),
    name: 'int_floor', parent: root, reactToRain: false, roughness: 0.76,
    tint: new Color3(1.0, 0.96, 0.9),
    emissiveColor: new Color3(0.08, 0.07, 0.06),
  });

  const wallMat = new PBRMaterial('int_wallMat', scene);
  wallMat.albedoColor = wallColor;
  wallMat.roughness = 0.85;
  wallMat.metallic = 0.04;
  wallMat.emissiveColor = wallColor.scale(0.18);

  const backWall = MeshBuilder.CreateBox('int_backWall', { width: w + 0.4, height: h, depth: 0.35 }, scene);
  backWall.position.set(0, h * 0.5, d * 0.5 + 0.17);
  backWall.material = wallMat;
  backWall.receiveShadows = true;
  backWall.parent = root;

  const leftWall = MeshBuilder.CreateBox('int_leftWall', { width: 0.35, height: h, depth: d + 0.4 }, scene);
  leftWall.position.set(-w * 0.5 - 0.17, h * 0.5, 0);
  leftWall.material = wallMat;
  leftWall.receiveShadows = true;
  leftWall.parent = root;

  const rightWall = MeshBuilder.CreateBox('int_rightWall', { width: 0.35, height: h, depth: d + 0.4 }, scene);
  rightWall.position.set(w * 0.5 + 0.17, h * 0.5, 0);
  rightWall.material = wallMat;
  rightWall.receiveShadows = true;
  rightWall.parent = root;

  // Trim baseboard
  const trimMat = new PBRMaterial('int_trimMat', scene);
  trimMat.albedoColor = trimColor;
  trimMat.roughness = 0.7;
  const trimB = MeshBuilder.CreateBox('int_trimB', { width: w, height: 0.28, depth: 0.12 }, scene);
  trimB.position.set(0, 0.14, d * 0.5 - 0.04);
  trimB.material = trimMat;
  trimB.parent = root;

  // Backlit cutaway windows showing cool night/dusk tint outside
  const winMat = new StandardMaterial('int_winMat', scene);
  winMat.disableLighting = true;
  winMat.emissiveColor = new Color3(0.28, 0.38, 0.54);
  for (const wx of [-w * 0.25, w * 0.25]) {
    const win = MeshBuilder.CreatePlane(`int_win_${wx}`, { width: 2.3, height: 1.5 }, scene);
    win.position.set(wx, 2.7, d * 0.5 - 0.03);
    win.rotation.y = Math.PI;
    win.material = winMat;
    win.parent = root;
  }

  return { floor };
}

function makeRoomMarker(scene, root, x, z, color) {
  const m = MeshBuilder.CreateTorus(`imk_${x}_${z}`, { diameter: 1.18, thickness: 0.042, tessellation: 20 }, scene);
  m.position.set(x, 0.05, z);
  m.parent = root;
  const mat = new StandardMaterial(`imkMat_${x}_${z}`, scene);
  mat.disableLighting = true;
  mat.emissiveColor = color;
  mat.alpha = 0.58;
  m.material = mat;
  return m;
}

export async function buildRelayInterior(app) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_relay_interior', scene);
  const w = 13.6;
  const d = 9.8;
  const bounds = { x0: -w * 0.5 + 0.5, x1: w * 0.5 - 0.5, z0: -d * 0.5 + 0.5, z1: d * 0.5 - 0.7 };
  const boxes = [];
  const circles = [];
  const interactables = [];
  const disposables = [];

  const shell = createRoomShell(
    scene, root, w, d, 4.4,
    './assets/game/tile_pave2.jpg',
    new Color3(0.42, 0.44, 0.46),
    new Color3(0.24, 0.26, 0.28),
  );
  disposables.push(shell.floor);

  // Warm overhead desk/ceiling lighting (strong mood contrast against cool windows)
  const mainLamp = new PointLight('relay_mainLamp', new Vector3(0, 3.8, 0.8), scene);
  mainLamp.diffuse = new Color3(1.0, 0.84, 0.58);
  mainLamp.intensity = 5.2;
  mainLamp.range = 20;

  const radioGlow = new PointLight('relay_radioGlow', new Vector3(-3.8, 1.9, 2.7), scene);
  radioGlow.diffuse = new Color3(0.38, 0.96, 0.76);
  radioGlow.intensity = 2.6;
  radioGlow.range = 9.5;
  disposables.push({ dispose: () => { mainLamp.dispose(); radioGlow.dispose(); } });

  // Painted props placed inside the 3D room
  const items = [
    { path: './assets/interior/desk_monitors.png', x: -3.8, z: 3.1, w: 3.2, h: 2.3, r: 1.0 },
    { path: './assets/interior/transmitter_cabinet.png', x: 3.9, z: 3.4, w: 2.4, h: 3.1, r: 0.9 },
    { path: './assets/interior/rack_open.png', x: 1.5, z: 3.4, w: 1.9, h: 2.9, r: 0.75 },
    { path: './assets/interior/filing_cabinet.png', x: -5.8, z: 1.2, w: 1.4, h: 2.1, r: 0.6 },
    { path: './assets/interior/briefing_table.png', x: 0.6, z: -0.2, w: 3.4, h: 1.75, r: 1.1 },
    { path: './assets/interior/folding_chair.png', x: -1.3, z: -0.2, w: 0.95, h: 1.35, r: 0.45 },
    { path: './assets/interior/folding_chair.png', x: 2.5, z: -0.2, w: 0.95, h: 1.35, r: 0.45 },
    { path: './assets/interior/whiteboard.png', x: -0.6, z: 4.65, w: 2.6, h: 1.8, bb: false },
    { path: './assets/interior/wall_clock.png', x: 2.4, z: 4.65, w: 0.78, h: 0.78, bb: false, y: 2.9 },
    { path: './assets/interior/relay_milk.svg', x: 1.1, z: -0.25, w: 0.38, h: 0.46, bb: true, y: 0.88, contact: false },
  ];
  items.forEach((it, idx) => {
    const s = createPixelBillboard(scene, it.path, {
      name: `rl_it_${idx}`,
      parent: root,
      position: new Vector3(it.x, it.y ?? 0, it.z),
      width: it.w,
      height: it.h,
      billboard: it.bb !== false,
      contactShadow: it.contact !== false,
      shadowGen: it.y ? null : shadowGen,
      shadowProxy: !it.y && Boolean(it.r),
    });
    if (it.bb === false) s.plane.rotation.y = Math.PI;
    if (it.r) circles.push({ x: it.x, z: it.z, r: it.r * 0.65 });
    disposables.push(s);
  });

  // Warm rug center
  const rug = createPixelBillboard(scene, './assets/interior/rug.png', {
    name: 'rl_rug', parent: root, position: new Vector3(0.6, 0.02, -0.2),
    width: 4.8, height: 2.8, billboard: false, contactShadow: false,
  });
  rug.plane.rotation.x = Math.PI / 2;
  rug.plane.position.y = 0.025;
  disposables.push(rug);

  // Subtle ambient first-aid kit on shelf edge
  const kit = createPixelBillboard(scene, './assets/props/first_aid_kit.png', {
    name: 'rl_aid', parent: root, position: new Vector3(-4.2, 0.02, -2.0),
    width: 0.85, height: 0.75, contactShadow: true,
  });
  disposables.push(kit);

  const markers = [
    makeRoomMarker(scene, root, -3.4, 1.5, new Color3(0.38, 0.96, 0.72)),
    makeRoomMarker(scene, root, 0.6, -1.7, new Color3(1.0, 0.78, 0.34)),
    makeRoomMarker(scene, root, -4.2, -2.0, new Color3(0.55, 1.0, 0.62)),
    makeRoomMarker(scene, root, 0, -4.1, new Color3(0.45, 0.84, 1.0)),
  ];

  interactables.push(
    {
      id: 'relay_radio',
      x: -3.4, z: 1.5, radius: 2.1,
      label: 'Play 88.7 FM Radio Log',
      action: (ctx) => ctx.story.discoverClue('clue_radio', ctx),
    },
    {
      id: 'relay_mugs',
      x: 0.6, z: -1.7, radius: 2.1,
      label: 'Inspect Briefing Table & Mugs',
      action: (ctx) => ctx.story.discoverClue('clue_mugs', ctx),
    },
    {
      id: 'relay_medkit',
      x: -4.2, z: -2.0, radius: 1.9,
      label: 'Take First Aid Kit',
      once: true,
      action: (ctx) => ctx.story.lootCrate('relay_medkit', ctx),
    },
    {
      id: 'exit_relay',
      x: 0, z: -4.1, radius: 2.1,
      label: 'Exit to Station 01',
      action: (ctx) => ctx.transitionTo('station', { x: -1.5, z: 6.8 }),
    },
  );

  return {
    id: 'relay_interior',
    name: 'Relay Control Room',
    isInterior: true,
    allowEnemies: false,
    root,
    bounds,
    boxes,
    circles,
    interactables,
    defaultSpawn: { x: 0, z: -3.2 },
    cameraProfile: { radius: 11.2, beta: 1.0 },
    isSheltered: () => true,
    update(dt, time) {
      radioGlow.intensity = 1.2 + Math.sin(time * 5.2) * 0.25;
      for (let i = 0; i < markers.length; i++) {
        const sc = 0.94 + Math.sin(time * 2.8 + i) * 0.08;
        markers[i].scaling.set(sc, 1, sc);
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
      root.dispose(false, true);
    },
  };
}

export async function buildDepotInterior(app) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_depot_interior', scene);
  const w = 13.6;
  const d = 9.8;
  const bounds = { x0: -w * 0.5 + 0.5, x1: w * 0.5 - 0.5, z0: -d * 0.5 + 0.5, z1: d * 0.5 - 0.7 };
  const boxes = [];
  const circles = [];
  const interactables = [];
  const disposables = [];

  const shell = createRoomShell(
    scene, root, w, d, 4.4,
    './assets/game/tile_asphalt2.jpg',
    new Color3(0.3, 0.31, 0.32),
    new Color3(0.72, 0.54, 0.16), // hazard trim
  );
  disposables.push(shell.floor);

  const workLamp = new PointLight('depot_workLamp', new Vector3(-0.5, 3.8, 0.8), scene);
  workLamp.diffuse = new Color3(1.0, 0.85, 0.62);
  workLamp.intensity = 5.4;
  workLamp.range = 20;

  const coldGlow = new PointLight('depot_coldGlow', new Vector3(4.5, 2.0, 2.8), scene);
  coldGlow.diffuse = new Color3(0.58, 0.84, 1.0);
  coldGlow.intensity = 2.2;
  coldGlow.range = 9.5;
  disposables.push({ dispose: () => { workLamp.dispose(); coldGlow.dispose(); } });

  const items = [
    { path: './assets/interior/depot_p_engine_hoist.png', x: -4.1, z: 2.3, w: 2.8, h: 2.8, r: 0.9 },
    { path: './assets/interior/depot_p_tool_chest.png', x: -1.1, z: 3.4, w: 2.4, h: 1.85, r: 0.8 },
    { path: './assets/interior/depot_p_tyre_rack.png', x: 1.8, z: 3.5, w: 2.2, h: 2.1, r: 0.75 },
    { path: './assets/interior/depot_p_frosted_cold_locker.png', x: 4.5, z: 3.2, w: 2.1, h: 2.7, r: 0.8 },
    { path: './assets/interior/depot_p_relay_parts.png', x: 4.3, z: -0.6, w: 2.2, h: 1.6, r: 0.7 },
    { path: './assets/furniture/crate_stack.png', x: -4.5, z: -1.2, w: 2.0, h: 1.9, r: 0.75 },
  ];
  items.forEach((it, idx) => {
    const s = createPixelBillboard(scene, it.path, {
      name: `dp_it_${idx}`, parent: root, position: new Vector3(it.x, 0, it.z),
      width: it.w, height: it.h, shadowGen, shadowProxy: true,
    });
    if (it.r) circles.push({ x: it.x, z: it.z, r: it.r * 0.65 });
    disposables.push(s);
  });

  // Prominent Crowbar pickup sprite on work area
  const crowbar = createPixelBillboard(scene, './assets/props/crowbar.png', {
    name: 'dp_crowbar', parent: root, position: new Vector3(-1.1, 0.25, 1.8),
    width: 1.05, height: 0.65, contactShadow: true,
  });
  disposables.push(crowbar);

  const supplies = createPixelBillboard(scene, './assets/props/battery_pack.png', {
    name: 'dp_battery', parent: root, position: new Vector3(3.1, 0.02, -0.6),
    width: 0.8, height: 0.8, contactShadow: true,
  });
  disposables.push(supplies);

  const markers = [
    makeRoomMarker(scene, root, -1.1, 1.8, new Color3(1.0, 0.56, 0.24)),
    makeRoomMarker(scene, root, 1.8, 1.8, new Color3(1.0, 0.78, 0.34)),
    makeRoomMarker(scene, root, 3.1, -0.6, new Color3(0.55, 1.0, 0.62)),
    makeRoomMarker(scene, root, 0, -4.1, new Color3(0.45, 0.84, 1.0)),
  ];

  interactables.push(
    {
      id: 'pickup_crowbar',
      x: -1.1, z: 1.8, radius: 2.1,
      label: 'Take Heavy Crowbar',
      once: true,
      action: (ctx) => {
        ctx.player.equipCrowbar();
        ctx.story.discoverClue('item_crowbar', ctx);
        crowbar.setFlipX(false);
        crowbar.root.setEnabled(false);
      },
    },
    {
      id: 'depot_ledger',
      x: 1.8, z: 1.8, radius: 2.1,
      label: 'Read Shift Maintenance Ledger',
      action: (ctx) => ctx.story.discoverClue('clue_ledger', ctx),
    },
    {
      id: 'depot_supplies',
      x: 3.1, z: -0.6, radius: 1.9,
      label: 'Take Battery Pack & Water',
      once: true,
      action: (ctx) => ctx.story.lootCrate('depot_supplies', ctx),
    },
    {
      id: 'exit_depot',
      x: 0, z: -4.1, radius: 2.1,
      label: 'Exit to Station 01',
      action: (ctx) => ctx.transitionTo('station', { x: 7.4, z: 4.5 }),
    },
  );

  return {
    id: 'depot_interior',
    name: 'Maintenance Depot',
    isInterior: true,
    allowEnemies: false,
    root,
    bounds,
    boxes,
    circles,
    interactables,
    defaultSpawn: { x: 0, z: -3.2 },
    cameraProfile: { radius: 11.2, beta: 1.0 },
    isSheltered: () => true,
    update(dt, time) {
      const f = Math.sin(time * 18.0) > 0.92 ? 0.65 : 1.0;
      workLamp.intensity = 2.75 * f;
      for (let i = 0; i < markers.length; i++) {
        const sc = 0.94 + Math.sin(time * 2.8 + i) * 0.08;
        markers[i].scaling.set(sc, 1, sc);
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
      root.dispose(false, true);
    },
  };
}
