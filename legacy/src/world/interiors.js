import {
  TransformNode,
  Color3,
  MeshBuilder,
  StandardMaterial,
  PointLight,
} from '@babylonjs/core';
import { fromIso, fromIsoVec } from '../engine/babylonApp.js';
import { createIsoSprite, createGlowSprite } from '../engine/spriteBillboard.js';

// Authentic sprite dimensions & anchors from cygnus-project interior_layout.js & interiors_hub_layout.js
const INT_DEFS = {
  // Relay Control Room
  floor_tile: { p: 'interior/floor_tile.png', w: 388, h: 230, ax: 0.5, c: 0.5109, W: 6.596 },
  wall_back: { p: 'interior/wall_back.png', w: 233, h: 404, ax: 0.5, c: 0.13, W: 3.961 },
  wall_left: { p: 'interior/wall_left.png', w: 233, h: 405, ax: 0.5, c: 0.1321, W: 3.961 },
  door_left: { p: 'interior/door_left.png', w: 247, h: 408, ax: 0.5, c: 0.1373, W: 4.199 },
  window_back: { p: 'interior/window_back.png', w: 233, h: 395, ax: 0.5, c: 0.1342, W: 3.961 },
  window_left: { p: 'interior/window_left.png', w: 233, h: 397, ax: 0.5, c: 0.1335, W: 3.961 },
  pillar: { p: 'interior/pillar.png', w: 112, h: 343, ax: 0.5, c: 0.0849, W: 1.904 },
  rug: { p: 'interior/rug.png', w: 430, h: 253, ax: 0.5, c: 0.5, W: 4.8 },
  cable_bundle: { p: 'interior/cable_bundle.png', w: 459, h: 218, ax: 0.5, c: 0.5, W: 2.4 },
  desk_corner: { p: 'interior/desk_corner.png', w: 361, h: 354, ax: 0.5, c: 0.22, W: 3.5 },
  desk_radio: { p: 'interior/desk_radio.png', w: 400, h: 356, ax: 0.5, c: 0.24, W: 3.9 },
  desk_monitors: { p: 'interior/desk_monitors.png', w: 595, h: 405, ax: 0.5, c: 0.3, W: 4.9 },
  stairs_up: { p: 'interior/stairs_up.png', w: 341, h: 432, ax: 0.5, c: 0.17, W: 3.9 },
  office_chair: { p: 'interior/office_chair.png', w: 285, h: 481, ax: 0.5, c: 0.1541, W: 1.8 },
  crate_blanket: { p: 'interior/crate_blanket.png', w: 292, h: 336, ax: 0.5, c: 0.2, W: 1.9 },
  lantern: { p: 'interior/lantern.png', w: 118, h: 258, ax: 0.5, c: 0.119, W: 0.8 },
  power_strip: { p: 'interior/power_strip.png', w: 376, h: 240, ax: 0.5, c: 0.5, W: 1.8 },
  trash_can: { p: 'interior/trash_can.png', w: 139, h: 212, ax: 0.5, c: 0.1705, W: 1.0 },
  wall_clock: { p: 'interior/wall_clock.png', w: 162, h: 223, ax: 0.5, c: 0.189, W: 1.0 },
  whiteboard: { p: 'interior/whiteboard.png', w: 356, h: 327, ax: 0.5, c: 0.2832, W: 3.2 },
  relay_milk: { p: 'interior/relay_milk.svg', w: 100, h: 120, ax: 0.5, c: 0.05, W: 0.58 },
  first_aid_kit: { p: 'props/first_aid_kit.png', w: 128, h: 128, ax: 0.5, c: 0.1, W: 0.92 },
  crowbar: { p: 'props/crowbar.png', w: 128, h: 128, ax: 0.5, c: 0.15, W: 1.25 },
  battery_pack: { p: 'props/battery_pack.png', w: 128, h: 128, ax: 0.5, c: 0.08, W: 0.9 },

  // Maintenance Depot
  depot_s_floor_panel: { p: 'interior/depot_s_floor_panel.png', w: 349, h: 204, ax: 0.5, c: 0.4564, W: 9.001 },
  depot_s_closed_roller: { p: 'interior/depot_s_closed_roller.png', w: 226, h: 292, ax: 0.5, c: 0.1997, W: 5.339 },
  depot_s_raised_roller: { p: 'interior/depot_s_raised_roller.png', w: 225, h: 290, ax: 0.5, c: 0.1906, W: 5.316 },
  depot_s_frosted_cold_corner: { p: 'interior/depot_s_frosted_cold_corner.png', w: 226, h: 292, ax: 0.5, c: 0.1758, W: 5.339 },
  depot_s_left_wall: { p: 'interior/depot_s_left_wall.png', w: 223, h: 291, ax: 0.5, c: 0.2072, W: 5.268 },
  depot_s_open_personnel: { p: 'interior/depot_s_open_personnel.png', w: 225, h: 289, ax: 0.5, c: 0.2015, W: 5.316 },
  depot_s_hazard_striped: { p: 'interior/depot_s_hazard_striped.png', w: 131, h: 296, ax: 0.5, c: 0.1405, W: 3.095 },
  depot_p_relay_parts: { p: 'interior/depot_p_relay_parts.png', w: 270, h: 414, ax: 0.5, c: 0.2739, W: 4.154 },
  depot_p_frosted_cold_locker: { p: 'interior/depot_p_frosted_cold_locker.png', w: 223, h: 426, ax: 0.5, c: 0.1408, W: 3.431 },
  depot_p_tyre_rack: { p: 'interior/depot_p_tyre_rack.png', w: 279, h: 390, ax: 0.5, c: 0.2749, W: 4.292 },
  depot_p_tool_chest: { p: 'interior/depot_p_tool_chest.png', w: 269, h: 351, ax: 0.5, c: 0.2912, W: 4.138 },
  depot_p_engine_on_rolling: { p: 'interior/depot_p_engine_on_rolling.png', w: 312, h: 406, ax: 0.5, c: 0.3813, W: 4.8 },
  depot_p_engine_hoist: { p: 'interior/depot_p_engine_hoist.png', w: 291, h: 402, ax: 0.5, c: 0.1831, W: 4.477 },
  box_card_open: { p: 'furniture/box_card_open.png', w: 128, h: 128, ax: 0.5, c: 0.25, W: 1.55 },

  // Operators' Cottage
  cottage_s_floor: { p: 'interior/cottage_s_floor.png', w: 307, h: 176, ax: 0.5, c: 0.5511, W: 7.84 },
  cottage_s_left_wall: { p: 'interior/cottage_s_left_wall.png', w: 206, h: 262, ax: 0.5097, c: 0.1412, W: 4.078 },
  cottage_s_right_wall: { p: 'interior/cottage_s_right_wall.png', w: 199, h: 261, ax: 0.5025, c: 0.1418, W: 4.084 },
  cottage_s_door_wall: { p: 'interior/cottage_s_door_wall.png', w: 247, h: 280, ax: 0.502, c: 0.1429, W: 4.051 },
  cottage_p_table: { p: 'interior/cottage_p_table.png', w: 343, h: 282, ax: 0.5, c: 0.3406, W: 4.2 },
  cottage_p_stove: { p: 'interior/cottage_p_stove.png', w: 168, h: 315, ax: 0.5, c: 0.1493, W: 2.0 },
  cottage_p_bed: { p: 'interior/cottage_p_bed.png', w: 303, h: 296, ax: 0.5, c: 0.2866, W: 3.92 },
  cottage_p_armchair: { p: 'interior/cottage_p_armchair.png', w: 311, h: 245, ax: 0.5, c: 0.3554, W: 3.6 },
  cottage_p_wardrobe: { p: 'interior/cottage_p_wardrobe.png', w: 178, h: 276, ax: 0.5, c: 0.1806, W: 2.4 },
  cottage_p_radio: { p: 'interior/cottage_p_radio.png', w: 272, h: 261, ax: 0.5, c: 0.2918, W: 2.8 },
};

function makeRoomMarker(scene, root, lx, lz, color) {
  const wp = fromIsoVec(lx, lz, 0.05);
  const m = MeshBuilder.CreateTorus(`imk_${lx}_${lz}`, { diameter: 1.55, thickness: 0.048, tessellation: 22 }, scene);
  m.position.copyFrom(wp);
  m.parent = root;
  m.renderingGroupId = 0;
  const mat = new StandardMaterial(`imkMat_${lx}_${lz}`, scene);
  mat.disableLighting = true;
  mat.disableDepthWrite = true;
  mat.emissiveColor = color;
  mat.alpha = 0.62;
  m.material = mat;
  return { mesh: m, x: wp.x, z: wp.z };
}

function buildIsoInteriorRoom(app, spec) {
  const { scene } = app;
  const root = new TransformNode(`zone_${spec.id}`, scene);
  const disposables = [];
  const boxes = [];
  const circles = [];
  const spriteRefs = {};

  // Warm key & cool accent PointLights
  const key = new PointLight(`${spec.id}_key`, fromIsoVec(spec.key[2], spec.key[4], spec.key[3]), scene);
  key.diffuse = new Color3(spec.key[0][0], spec.key[0][1], spec.key[0][2]);
  key.intensity = spec.key[1];
  key.range = 28;

  const acc = new PointLight(`${spec.id}_acc`, fromIsoVec(spec.acc[2], spec.acc[4], spec.acc[3]), scene);
  acc.diffuse = new Color3(spec.acc[0][0], spec.acc[0][1], spec.acc[0][2]);
  acc.intensity = spec.acc[1];
  acc.range = 16;
  disposables.push({ dispose: () => { key.dispose(); acc.dispose(); } });

  const roomTint = spec.tint ? new Color3(spec.tint[0], spec.tint[1], spec.tint[2]) : new Color3(0.96, 0.94, 0.9);

  // Place every authentic painted floor tile, wall, decal, wallart & prop using exact anchor coords
  spec.items.forEach((it, idx) => {
    const def = INT_DEFS[it.k];
    if (!def) return;
    const isFloor = it.layer === 'floor';
    const W = (it.W ?? def.W) * (isFloor ? 1.06 : 1.0);
    const H = W * (def.h / def.w);
    const wp = fromIsoVec(it.x, it.z, it.y || 0);
    const layer = it.layer || 'prop';

    const spr = createIsoSprite(scene, `./assets/${def.p}`, {
      name: `${spec.id}_${idx}_${it.k}`,
      parent: root,
      position: wp,
      width: W,
      height: H,
      ax: def.ax,
      ay: def.c,
      flip: Boolean(it.flip),
      layer,
      tint: roomTint,
      alphaCutOff: layer === 'floor' || layer === 'decal' ? 0.15 : 0.36,
      emissive: layer === 'floor' || layer === 'wall' ? new Color3(0.24, 0.22, 0.2) : new Color3(0.22, 0.2, 0.19),
      contactShadow: layer === 'prop' && !it.noShadow && !it.y,
      shadowScale: 0.56,
    });
    if (it.id) spriteRefs[it.id] = spr;
    disposables.push(spr);

    if (it.solid) {
      const [rx, rz] = it.solid;
      boxes.push({ x0: it.x - rx, x1: it.x + rx, z0: -it.z - rz, z1: -it.z + rz });
    }
  });

  // Soft additive lantern, monitor & LED glows
  const glows = (spec.glows || []).map(([kind, lx, lz, ly, size, rgb, op], i) => {
    const g = createGlowSprite(scene, {
      name: `${spec.id}_glow_${i}`,
      parent: root,
      position: fromIsoVec(lx, lz, ly),
      size,
      color: new Color3(rgb[0], rgb[1], rgb[2]),
      alpha: op,
      renderingGroupId: 2,
    });
    return { ...g, kind, phase: i * 1.7 };
  });

  const markers = spec.interactables.map((it) => {
    const mk = makeRoomMarker(scene, root, it.lx, it.lz, it.color);
    return { ...mk, cfg: it };
  });

  const interactables = markers.map((mk) => ({
    id: mk.cfg.id,
    x: mk.x,
    z: mk.z,
    radius: mk.cfg.radius ?? 2.3,
    label: mk.cfg.label,
    once: Boolean(mk.cfg.once),
    action: (ctx) => mk.cfg.action(ctx, spriteRefs),
  }));

  // Logical bounds converted cleanly into Babylon XZ
  const b = spec.bounds;
  const bounds = { x0: b.x0, x1: b.x1, z0: -b.z1, z1: -b.z0 };
  const defSp = fromIso(spec.spawn[0], spec.spawn[1]);

  return {
    id: spec.id,
    name: spec.name,
    isInterior: true,
    allowEnemies: false,
    root,
    bounds,
    boxes,
    circles,
    interactables,
    defaultSpawn: { x: defSp.x, z: defSp.z },
    cameraProfile: { radius: spec.radius ?? 26, beta: 0.9553 },
    isSheltered: () => true,
    update(_dt, time) {
      for (const g of glows) {
        if (g.kind === 'lantern') {
          g.mat.alpha = g.baseAlpha * (0.86 + Math.sin(time * 5.2 + g.phase) * 0.14);
        } else if (g.kind === 'mon' || g.kind === 'led') {
          g.mat.alpha = g.baseAlpha * (0.78 + Math.sin(time * 3.4 + g.phase) * 0.22);
        }
      }
      for (let i = 0; i < markers.length; i++) {
        const sc = 0.94 + Math.sin(time * 2.8 + i) * 0.08;
        markers[i].mesh.scaling.set(sc, 1, sc);
      }
    },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
      root.dispose(false, true);
    },
  };
}

export async function buildRelayInterior(app) {
  const T = 4.6666667;
  return buildIsoInteriorRoom(app, {
    id: 'relay_interior',
    name: 'Relay Control Room',
    bounds: { x0: -6.1, x1: 6.1, z0: -5.8, z1: 6.1 },
    spawn: [-4.8, 3.8],
    radius: 38,
    tint: [1.0, 0.95, 0.89],
    key: [[1.0, 0.82, 0.56], 4.2, 0, 5.2, 0.5],
    acc: [[0.38, 0.94, 0.78], 2.2, -1.5, 2.4, -4.6],
    items: [
      { k: 'floor_tile', x: -T, z: -T, layer: 'floor' },
      { k: 'floor_tile', x: -T, z: 0, layer: 'floor' },
      { k: 'floor_tile', x: -T, z: T, layer: 'floor' },
      { k: 'floor_tile', x: 0, z: -T, layer: 'floor' },
      { k: 'floor_tile', x: 0, z: 0, layer: 'floor' },
      { k: 'floor_tile', x: 0, z: T, layer: 'floor' },
      { k: 'floor_tile', x: T, z: -T, layer: 'floor' },
      { k: 'floor_tile', x: T, z: 0, layer: 'floor' },
      { k: 'floor_tile', x: T, z: T, layer: 'floor' },
      { k: 'window_back', x: -T, z: -7.0, layer: 'wall' },
      { k: 'wall_back', x: 0, z: -7.0, layer: 'wall' },
      { k: 'wall_back', x: T, z: -7.0, layer: 'wall' },
      { k: 'wall_left', x: -7.0, z: -T, layer: 'wall' },
      { k: 'window_left', x: -7.0, z: 0, layer: 'wall' },
      { k: 'door_left', x: -7.0, z: T, layer: 'wall' },
      { k: 'pillar', x: 7.0, z: -7.0, layer: 'wall' },
      { k: 'pillar', x: -7.0, z: 7.0, layer: 'wall' },
      { k: 'rug', x: 0.8, z: 0.6, layer: 'decal' },
      { k: 'cable_bundle', x: -2.6, z: -3.2, layer: 'decal' },
      { k: 'power_strip', x: 1.4, z: -3.8, layer: 'decal' },
      { k: 'wall_clock', x: -7.0, z: -4.7, y: 3.7, layer: 'wallart', flip: true },
      { k: 'desk_corner', x: -4.6, z: -4.5, solid: [1.7, 1.7] },
      { k: 'desk_radio', x: -0.2, z: -5.2, solid: [2.0, 0.9] },
      { k: 'desk_monitors', x: -5.6, z: 0.2, solid: [0.95, 2.5] },
      { k: 'stairs_up', x: 5.0, z: -5.0, solid: [1.9, 1.7] },
      { k: 'office_chair', x: -0.4, z: -3.0, flip: true },
      { k: 'office_chair', x: -3.1, z: 0.6 },
      { k: 'crate_blanket', x: 3.6, z: 0.0, solid: [0.85, 0.85] },
      { k: 'lantern', x: 3.6, z: 2.2 },
      { k: 'trash_can', x: -6.0, z: 6.0, solid: [0.5, 0.5] },
      { k: 'relay_milk', x: -0.9, z: -4.9, y: 1.45, noShadow: true },
      { k: 'first_aid_kit', x: 3.2, z: 1.4, id: 'medkit', noShadow: true },
    ],
    glows: [
      ['lantern', 3.6, 2.2, 1.15, 2.8, [1.0, 0.62, 0.25], 0.5],
      ['mon', -0.4, -5.6, 2.3, 2.8, [0.3, 0.82, 1.0], 0.34],
      ['mon', -5.5, 0.2, 2.5, 2.6, [0.3, 0.82, 1.0], 0.32],
    ],
    interactables: [
      {
        id: 'relay_radio', lx: -0.4, lz: -2.15, radius: 2.4, color: new Color3(0.38, 0.96, 0.72),
        label: 'Play 88.7 FM Radio Log',
        action: (ctx) => ctx.story.discoverClue('clue_radio', ctx),
      },
      {
        id: 'relay_mugs', lx: -3.5, lz: 1.7, radius: 2.4, color: new Color3(1.0, 0.78, 0.34),
        label: 'Inspect Control Desk & Mugs',
        action: (ctx) => ctx.story.discoverClue('clue_mugs', ctx),
      },
      {
        id: 'relay_medkit', lx: 3.2, lz: 1.4, radius: 2.2, color: new Color3(0.55, 1.0, 0.62),
        label: 'Take First Aid Kit',
        once: true,
        action: (ctx, refs) => {
          ctx.story.lootCrate('relay_medkit', ctx);
          refs.medkit?.root.setEnabled(false);
        },
      },
      {
        id: 'exit_relay', lx: -5.8, lz: 4.7, radius: 2.4, color: new Color3(0.45, 0.84, 1.0),
        label: 'Leave Relay Station',
        action: (ctx) => ctx.transitionTo('station', fromIso(-10.5, -8.5)),
      },
    ],
  });
}

export async function buildDepotInterior(app) {
  return buildIsoInteriorRoom(app, {
    id: 'depot_interior',
    name: 'Maintenance Depot',
    bounds: { x0: -7.2, x1: 7.2, z0: -4.6, z1: 4.6 },
    spawn: [0, -1.8],
    radius: 39,
    tint: [0.96, 0.96, 0.94],
    key: [[1.0, 0.82, 0.56], 4.4, 0, 5.2, 0],
    acc: [[0.58, 0.82, 1.0], 2.0, 4.5, 2.2, -3.5],
    items: [
      { k: 'depot_s_floor_panel', x: -5.49, z: -2.74, layer: 'floor' },
      { k: 'depot_s_floor_panel', x: 0, z: -2.74, layer: 'floor' },
      { k: 'depot_s_floor_panel', x: 5.49, z: -2.74, layer: 'floor' },
      { k: 'depot_s_floor_panel', x: -5.49, z: 2.74, layer: 'floor' },
      { k: 'depot_s_floor_panel', x: 0, z: 2.74, layer: 'floor' },
      { k: 'depot_s_floor_panel', x: 5.49, z: 2.74, layer: 'floor' },
      { k: 'depot_s_closed_roller', x: -5.49, z: -5.49, layer: 'wall', flip: true },
      { k: 'depot_s_raised_roller', x: 0, z: -5.49, layer: 'wall', flip: true },
      { k: 'depot_s_frosted_cold_corner', x: 5.49, z: -5.49, layer: 'wall', flip: true },
      { k: 'depot_s_left_wall', x: -8.23, z: -2.74, layer: 'wall' },
      { k: 'depot_s_open_personnel', x: -8.23, z: 2.74, layer: 'wall' },
      { k: 'depot_s_hazard_striped', x: 8.23, z: -5.49, layer: 'wall' },
      { k: 'depot_s_hazard_striped', x: -8.23, z: 5.49, layer: 'wall' },
      { k: 'depot_p_relay_parts', x: -5.22, z: -4.28, solid: [0.85, 0.85] },
      { k: 'depot_p_frosted_cold_locker', x: 5.68, z: -4.43, solid: [0.75, 0.75] },
      { k: 'depot_p_tyre_rack', x: -6.99, z: -2.62, solid: [0.9, 1.5] },
      { k: 'depot_p_tool_chest', x: -7.02, z: 3.02, flip: true, solid: [0.9, 1.4] },
      { k: 'depot_p_engine_on_rolling', x: 2.26, z: 0.6, solid: [1.3, 1.3] },
      { k: 'depot_p_engine_hoist', x: -1.65, z: 1.1, solid: [0.9, 0.9] },
      { k: 'box_card_open', x: 5.5, z: 3.3, solid: [0.55, 0.55] },
      { k: 'crowbar', x: -5.2, z: 2.4, id: 'crowbar', noShadow: true },
      { k: 'battery_pack', x: 4.5, z: 2.5, id: 'battery', noShadow: true },
    ],
    glows: [
      ['led', 5.4, -4.1, 2.2, 2.4, [0.55, 0.85, 1.0], 0.3],
      ['lantern', -5.2, 2.4, 0.9, 2.0, [1.0, 0.64, 0.25], 0.32],
    ],
    interactables: [
      {
        id: 'pickup_crowbar', lx: -5.2, lz: 2.4, radius: 2.4, color: new Color3(1.0, 0.56, 0.24),
        label: 'Take Heavy Crowbar',
        once: true,
        action: (ctx, refs) => {
          ctx.player.equipCrowbar();
          ctx.story.discoverClue('item_crowbar', ctx);
          refs.crowbar?.root.setEnabled(false);
        },
      },
      {
        id: 'depot_ledger', lx: -3.6, lz: -3.0, radius: 2.4, color: new Color3(1.0, 0.78, 0.34),
        label: 'Read Shift Maintenance Ledger',
        action: (ctx) => ctx.story.discoverClue('clue_ledger', ctx),
      },
      {
        id: 'depot_supplies', lx: 4.5, lz: 2.5, radius: 2.3, color: new Color3(0.55, 1.0, 0.62),
        label: 'Take Battery Pack & Water',
        once: true,
        action: (ctx, refs) => {
          ctx.story.lootCrate('depot_supplies', ctx);
          refs.battery?.root.setEnabled(false);
        },
      },
      {
        id: 'exit_depot', lx: 0, lz: -3.9, radius: 2.4, color: new Color3(0.45, 0.84, 1.0),
        label: 'Leave Through the Shutter',
        action: (ctx) => ctx.transitionTo('station', fromIso(-30.0, -2.5)),
      },
    ],
  });
}

export async function buildCottageInterior(app) {
  return buildIsoInteriorRoom(app, {
    id: 'cottage_interior',
    name: "Operators' Cottage",
    bounds: { x0: -7.1, x1: 7.1, z0: -4.4, z1: 4.5 },
    spawn: [-5.2, 2.1],
    radius: 40,
    tint: [0.98, 0.91, 0.85],
    key: [[1.0, 0.76, 0.48], 4.2, -2, 5, 0],
    acc: [[1.0, 0.56, 0.28], 2.4, -6.5, 2, -4],
    items: [
      ...[-5.54, 0, 5.54].flatMap((x) => [
        { k: 'cottage_s_floor', x, z: -2.77, layer: 'floor' },
        { k: 'cottage_s_floor', x, z: 2.77, layer: 'floor' },
        { k: 'cottage_s_right_wall', x, z: -5.54, layer: 'wall' },
      ]),
      { k: 'cottage_s_left_wall', x: -8.31, z: -2.77, layer: 'wall' },
      { k: 'cottage_s_door_wall', x: -8.31, z: 2.77, layer: 'wall', flip: true },
      { k: 'cottage_p_stove', x: -6.95, z: -4.2, solid: [0.7, 0.7] },
      { k: 'cottage_p_wardrobe', x: -7.36, z: -1.05, flip: true, solid: [0.7, 0.95] },
      { k: 'cottage_p_radio', x: -4.3, z: -5.3, y: 1.65, noShadow: true },
      ...[-1.45, 1.25, 3.95, 6.65].map((x) => ({
        k: 'cottage_p_bed', x, z: -3.52, W: 3.92, solid: [0.95, 1.45],
      })),
      { k: 'cottage_p_table', x: -3.83, z: 2.58, solid: [1.0, 1.7] },
      { k: 'cottage_p_armchair', x: 6.31, z: 3.5, flip: true, solid: [0.9, 1.3] },
    ],
    glows: [
      ['lantern', -6.95, -4.2, 1.1, 2.8, [1.0, 0.48, 0.16], 0.42],
      ['lantern', 5.53, 4.28, 1.84, 2.35, [1.0, 0.54, 0.24], 0.38],
      ['led', -4.3, -5.3, 2.35, 1.0, [1.0, 0.58, 0.18], 0.35],
    ],
    interactables: [
      {
        id: 'cottage_table', lx: -2.0, lz: 2.4, radius: 2.5, color: new Color3(1.0, 0.78, 0.34),
        label: 'Inspect Kitchen Table & Cups',
        action: (ctx) => ctx.ui.showDialogue('DRIFTER', 'Four coats still on hangers. Three beds made tight, one quilt pulled back. Two tin cups on the table — still faintly warm.', 5.8),
      },
      {
        id: 'cottage_stove', lx: -5.5, lz: -3.0, radius: 2.3, color: new Color3(1.0, 0.58, 0.28),
        label: 'Check Stove & Ration Shelf',
        once: true,
        action: (ctx) => {
          ctx.story.addItem('snack_bar', 1);
          ctx.story.addItem('first_aid_kit', 1);
          ctx.sound.playSfx('chime');
          ctx.ui.showDialogue('COTTAGE', 'The kettle has not boiled dry. Took a Ration Bar and First Aid Kit left by the door.', 4.4);
          ctx.save();
        },
      },
      {
        id: 'exit_cottage', lx: -7.0, lz: 1.9, radius: 2.3, color: new Color3(0.45, 0.84, 1.0),
        label: 'Step Outside',
        action: (ctx) => ctx.transitionTo('station', fromIso(15.2, 3.2)),
      },
    ],
  });
}
