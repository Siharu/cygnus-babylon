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

// Authentic POI sprite aspect ratios & world heights from cygnus-project city_catalog.js & city_layout.js
const POI_H = {
  p1: 14, p2: 14, p3: 13.5, p4: 11.5, p5: 11.5, p6: 14, p7: 13.5, p8: 13, p9: 13, p10: 10, p11: 10.5, p12: 10,
  p13: 10.5, p14: 10.5, p15: 9.5, p16: 10.5, p17: 9, p18: 15, p19: 13, p20: 10.5, p21: 10, p22: 12, p23: 15.5,
  p24: 12, p25: 6, p26: 7.5, p27: 6, p37: 11.5, p40: 6, p41: 7.5, p42: 6.5, p43: 5.5, p44: 5, p45: 6.5,
  p46: 2.8, p47: 2, p48: 2.1, p49: 2.5, p50: 2.1, p51: 1.5, p52: 1.2, p53: 1.8, p54: 3.6, p55: 2.2, p56: 1,
  p57: 8, p58: 1.3, p60: 2.9, p61: 9.5, p62: 2.3, p63: 2.5, p64: 2.4, p65: 1.5, p66: 2.2, p67: 4.4,
  p68: 2.9, p69: 2, p70: 4, p71: 1.7, p72: 2, p73: 2.2, p74: 1.2, p77: 0.9, p78: 0.9,
};

// Original aspect ratios (w / h) from city_catalog.js
const POI_RATIO = {
  p1: 203 / 203, p2: 194 / 204, p3: 154 / 189, p4: 200 / 191, p5: 191 / 197, p6: 174 / 198, p7: 146 / 192,
  p8: 164 / 183, p9: 231 / 192, p10: 268 / 194, p11: 175 / 172, p12: 126 / 152, p13: 126 / 159, p14: 141 / 160,
  p15: 130 / 148, p16: 156 / 159, p17: 129 / 144, p18: 210 / 217, p19: 251 / 200, p20: 196 / 180, p21: 226 / 176,
  p22: 240 / 197, p23: 160 / 189, p24: 193 / 186, p25: 146 / 135, p26: 171 / 134, p27: 130 / 128, p37: 117 / 142,
  p40: 146 / 121, p41: 150 / 134, p42: 165 / 139, p43: 170 / 135, p44: 168 / 120, p45: 170 / 141, p46: 133 / 104,
  p47: 167 / 96, p48: 115 / 95, p49: 91 / 94, p50: 131 / 94, p51: 115 / 87, p52: 80 / 69, p53: 101 / 81,
  p54: 116 / 89, p55: 126 / 86, p56: 127 / 78, p57: 111 / 163, p58: 116 / 77, p60: 131 / 116, p61: 58 / 124,
  p62: 53 / 93, p63: 98 / 114, p64: 99 / 104, p65: 46 / 82, p66: 100 / 99, p67: 68 / 108, p68: 56 / 107,
  p69: 88 / 89, p70: 42 / 112, p71: 89 / 89, p72: 51 / 83, p73: 147 / 92, p74: 54 / 77, p77: 57 / 40, p78: 55 / 41,
};

function poiUrl(k) {
  return `./assets/poi/SRC-${k.slice(1).padStart(3, '0')}_MasterSheetA_Extract.png`;
}

// Authentic urban terrain zones: Main avenue, cross street, sidewalks, northern square, yard & dirt fringes
const CITY_ZONES = [
  { m: 's', r: [-52, -56, 52, 56], soft: 2.0, n: 2.0 },
  { m: 'p', r: [-46, -50, 46, 52], soft: 1.5, n: 1.4 },
  { m: 'a', r: [-6.5, -52, 6.5, 56], soft: 0.7, n: 0.3 }, // main avenue
  { m: 'a', r: [-52, 3.6, 52, 15.2], soft: 0.7, n: 0.3 }, // cross street
  { m: 'p', r: [-14.5, -46, 14.5, -18], soft: 0.9, n: 0.4 }, // northern square plaza
  { m: 'a', r: [11, -48, 44, 1], soft: 1.2, n: 0.8 }, // NE industrial yard
  { m: 'g', r: [-48, -50, -34, -22], soft: 2.4, n: 2.0 }, // overgrown NW edge
  { m: 'g', r: [32, 38, 50, 54], soft: 2.4, n: 2.0 }, // overgrown SE corner
];

// Core city buildings directly adapted from cygnus-project/src/station/city_layout.js
const CITY_BUILDINGS = [
  // SW avenue shop row & apartments
  ['p11', -14.5, 22.5, 1, [[0.35, 0.62]]],
  ['p14', -14.5, 32.0, 1],
  ['p13', -14.5, 41.2, 1],
  ['p26', -26.0, 22.5, 1, [[0.22, 0.6]]],
  ['p7', -26.0, 32.5, 1],
  ['p12', -26.0, 42.0, 1, [[0.34, 0.56]]],
  // NW cross-street shops, supermarket & clinic
  ['p9', -15.5, -3.5, 0],
  ['p16', -25.0, -3.5, 0],
  ['p6', -35.5, -3.5, 0, [[0.36, 0.78]]],
  ['p4', -26.0, -19.0, 1],
  ['p7', -26.0, -31.0, 1],
  ['p12', -26.0, -42.0, 1, [[0.34, 0.56]]],
  // SE corner shop, fuel stop & market
  ['p10', 16.5, 22.5, 0, [[0.45, 0.68]]],
  ['p20', 31.0, 22.5, 0],
  ['p54', 16.5, 34.5, 0],
  ['p43', 26.5, 34.5, 0],
  ['p40', 36.5, 34.5, 0],
  ['p44', 16.5, 44.0, 0],
  // NE industrial warehouses
  ['p41', 17.5, -6.5, 0],
  ['p21', 28.0, -6.5, 0],
  ['p22', 39.0, -6.5, 0],
  ['p24', 18.0, -22.5, 0],
  ['p19', 29.0, -22.5, 0],
  ['p18', 40.0, -22.5, 0],
  ['p37', 19.0, -37.5, 0],
  ['p20', 30.5, -37.5, 0],
  // Second relay mast at head of northern square (88.7 FM Downtown Booster!)
  ['p23', 0, -41.5, 0],
];

// Authentic street props from city_layout.js
const CITY_PROPS = [
  ['p67', 8.0, 44.0], ['p70', 8.2, 27.5], ['p74', 4.0, 38.5], ['p74', 4.9, 36.2], ['p74', -4.2, 34.0],
  ['p68', -8.8, 19.5], ['p71', -9.0, 26.5], ['p69', -8.8, 33.5], ['p62', -9.0, 39.5],
  ['p65', 10.4, 19.5], ['p65', 11.4, 20.1], ['p64', 23.0, 20.0], ['p74', 9.8, 28.0],
  ['p61', -30, 2.2], ['p61', -14, 2.2], ['p61', 14, 2.2], ['p61', 36, 2.2],
  ['p69', -8.8, 0.2], ['p71', -9.4, -9.0], ['p58', -22, 2.5], ['p58', 22, 2.5],
  ['p48', 14.5, -14.5], ['p51', 15.2, -16.5], ['p46', 14.2, -30.5], ['p53', 26, -29.5],
  // Northern square lit vending machine surrounded by traffic cones!
  ['p68', 0, -28.0],
  ...Array.from({ length: 8 }, (_, i) => [
    'p74',
    +(Math.cos((i * Math.PI) / 4) * 5.2).toFixed(2),
    +(-28 + Math.sin((i * Math.PI) / 4) * 5.2).toFixed(2),
  ]),
  // Weeds
  ['p77', -6.2, 21], ['p78', 6.4, 18], ['p77', -6.5, 42], ['p78', 6.2, 46],
  ['p77', 4.5, -13], ['p78', -7.2, -21], ['p77', 7.2, -39], ['p78', -13, 2.8],
];

const CITY_LAMPS = [
  { lx: -7.4, lz: 24.5, flip: false, flicker: false },
  { lx: 7.4, lz: 31.5, flip: true, flicker: true },
  { lx: 7.4, lz: 44.0, flip: true, flicker: false },
  { lx: -7.4, lz: -8.5, flip: false, flicker: false },
  { lx: 7.4, lz: -8.5, flip: true, flicker: true },
  { lx: -19.5, lz: 2.8, flip: false, flicker: false },
  { lx: 21.0, lz: 15.8, flip: true, flicker: true }, // Ghuul alley lamp
  { lx: -11.5, lz: -28.0, flip: false, flicker: false },
  { lx: 11.5, lz: -28.0, flip: true, flicker: true },
];

export async function buildCityZone(app, atmosphere) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('zone_city', scene);
  const bounds = { x0: -40, x1: 40, z0: -48, z1: 48 };
  const boxes = [];
  const circles = [];
  const interactables = [];
  const disposables = [];
  const lamps = [];
  const glowRefs = [];

  // Authentic FBM-blended city avenue, cross-street, paved sidewalks, northern square & industrial yard
  const ground = await bakeBlendedTerrain(scene, atmosphere, {
    name: 'city_terrain',
    width: 108,
    depth: 112,
    gridN: 16,
    cellPx: 64,
    zones: CITY_ZONES,
    baseMaterial: 'p',
    grassPatches: false,
    seed: 317,
    parent: root,
    tint: new Color3(0.84, 0.86, 0.9),
    paintDetails(ctx, pxX, pxZ, ppuX, ppuZ) {
      // Double yellow avenue center stripes & crosswalk bars
      ctx.fillStyle = 'rgba(196,162,78,0.52)';
      for (let z = -48; z < 50; z += 5.4) {
        if (z > 2 && z < 16.5) continue;
        ctx.fillRect(pxX(-0.28), pxZ(z), 0.16 * ppuX, 2.8 * ppuZ);
        ctx.fillRect(pxX(0.12), pxZ(z), 0.16 * ppuX, 2.8 * ppuZ);
      }
      ctx.fillStyle = 'rgba(205,205,198,0.42)';
      for (let x = -5.4; x <= 5.4; x += 1.45) {
        ctx.fillRect(pxX(x), pxZ(15.6), 0.72 * ppuX, 2.0 * ppuZ);
        ctx.fillRect(pxX(x), pxZ(1.4), 0.72 * ppuX, 2.0 * ppuZ);
      }
      // Subtle tyre tracks along avenue
      ctx.fillStyle = 'rgba(12,16,22,0.22)';
      ctx.fillRect(pxX(-3.0), pxZ(-48), 0.8 * ppuX, 98 * ppuZ);
      ctx.fillRect(pxX(2.2), pxZ(-48), 0.8 * ppuX, 98 * ppuZ);
    },
  });
  disposables.push(ground);

  // Authentic "???" city limits billboard at the arrival road
  const signPos = fromIsoVec(-7.8, 39.0, 0);
  disposables.push(createIsoSprite(scene, './assets/poi/sign_unknown.png', {
    name: 'city_sign', parent: root, position: signPos, width: 5.2, height: 6.3, ay: 0.06, contactShadow: true,
  }));
  circles.push({ x: signPos.x, z: signPos.z, r: 0.8 });

  // Place all authentic painted POI buildings
  let mastBeaconMat = null;
  let mastBeaconLight = null;
  CITY_BUILDINGS.forEach(([k, lx, lz, flip, winGlows], idx) => {
    const h = POI_H[k] || 10;
    const ratio = POI_RATIO[k] || 1;
    const w = h * ratio;
    const wp = fromIsoVec(lx, lz, 0);
    const spr = createIsoSprite(scene, poiUrl(k), {
      name: `city_bld_${idx}_${k}`,
      parent: root,
      position: wp,
      width: w,
      height: h,
      flip: Boolean(flip),
      ay: 0.06,
      layer: 'building',
      alphaCutOff: 0.34,
      emissive: new Color3(0.2, 0.2, 0.24),
      contactShadow: true,
      shadowScale: 0.62,
    });
    disposables.push(spr);

    const rx = k === 'p23' ? 2.8 : Math.max(2.6, w * 0.36);
    const rz = k === 'p23' ? 2.8 : Math.max(2.4, w * 0.32);
    boxes.push({ x0: lx - rx, x1: lx + rx, z0: -lz - rz, z1: -lz + rz });

    // Lit window glows at dusk/night
    for (const [gx, gy] of winGlows || []) {
      const g = createGlowSprite(scene, {
        name: `cb_gl_${idx}_${gx}`,
        parent: spr.plane,
        position: new Vector3((gx - 0.5) * w, (0.5 - gy) * h + (0.5 - 0.06) * h, -0.05),
        size: 3.0,
        color: new Color3(1.0, 0.72, 0.38),
        alpha: 0.32,
      });
      glowRefs.push(g);
    }

    // Second Relay Mast (p23) = Chapter 1 Climax Signal Booster beacon!
    if (k === 'p23') {
      const bSphere = MeshBuilder.CreateSphere('city_mast_beacon', { diameter: 0.62, segments: 10 }, scene);
      bSphere.position.set(wp.x, h * 0.94, wp.z);
      bSphere.parent = root;
      bSphere.renderingGroupId = 2;
      mastBeaconMat = new StandardMaterial('cityMastBeaconMat', scene);
      mastBeaconMat.disableLighting = true;
      mastBeaconMat.emissiveColor = new Color3(0.28, 1.0, 0.76);
      bSphere.material = mastBeaconMat;

      mastBeaconLight = new PointLight('cityMastLight', new Vector3(wp.x, 3.0, wp.z + 2.5), scene);
      mastBeaconLight.diffuse = new Color3(0.28, 1.0, 0.76);
      mastBeaconLight.range = 16;
      mastBeaconLight.intensity = 2.6;
      disposables.push({ dispose: () => mastBeaconLight.dispose() });
    }
  });

  // Authentic city props, dumpsters, vending machine, cones, utility poles & weeds
  CITY_PROPS.forEach(([k, lx, lz], idx) => {
    const h = POI_H[k] || 2.2;
    const w = h * (POI_RATIO[k] || 1);
    const wp = fromIsoVec(lx, lz, 0);
    const isWeed = k === 'p77' || k === 'p78';
    disposables.push(createIsoSprite(scene, poiUrl(k), {
      name: `city_prp_${idx}_${k}`,
      parent: root,
      position: wp,
      width: w,
      height: h,
      ay: 0.08,
      layer: isWeed ? 'prop' : 'prop',
      contactShadow: !isWeed,
      shadowScale: 0.62,
      emissive: k === 'p68' ? new Color3(0.25, 0.34, 0.38) : new Color3(0.2, 0.2, 0.24),
    }));
    if (!isWeed && k !== 'p74') {
      circles.push({ x: wp.x, z: wp.z, r: Math.max(0.35, w * 0.28) });
    }
  });

  // Reclaiming foliage & rubble
  const rng = mulberry32(0xc1710);
  const foliage = [
    ['fol_banyan_tree.png', -38, -36, 12.5], ['fol_round_canopy_tree.png', -36, 42, 10.8],
    ['fol_wide_branching_tree.png', 36, 42, 10.2], ['fol_slim_canopy_tree.png', -38, -18, 11.4],
    ['fol_dense_bush.png', -19, 17.5, 3.2], ['fol_fern_clump.png', 34, 40, 2.5],
    ['fol_tall_wild_grass.png', 12.5, -34, 2.8], ['fol_thorny_shrub.png', -17.5, 45, 2.6],
  ];
  foliage.forEach(([f, lx, lz, h], idx) => {
    disposables.push(createPixelBillboard(scene, `./assets/game/${f}`, {
      name: `city_fol_${idx}`, parent: root, position: fromIsoVec(lx, lz, 0), width: h * 0.96, height: h,
      contactShadow: h > 5, shadowScale: 0.45,
    }));
  });
  for (const [k, lx, lz] of [['rok_43.png', -35, 0], ['rok_41.png', -33, -14], ['rok_45.png', 9.5, 1.0], ['rok_40.png', 35, 42]]) {
    disposables.push(createPixelBillboard(scene, `./assets/game/${k}`, {
      name: `city_rk_${lx}_${lz}`, parent: root, position: fromIsoVec(lx, lz, 0), width: 2.2, height: 1.6,
    }));
  }

  // Authentic flickering SRC-059 streetlamps with Fresnel cones & ground light pools
  CITY_LAMPS.forEach((ld, i) => {
    const wp = fromIso(ld.lx, ld.lz);
    const l = createStreetLamp(scene, atmosphere, shadowGen, {
      name: `ct_lamp_${i}`, parent: root, x: wp.x, z: wp.z, height: 6.4,
      spriteUrl: './assets/poi/SRC-059_MasterSheetA_Extract.png', flip: ld.flip,
      flicker: ld.flicker,
      withLight: i < 3,
      color: i === 6 ? new Color3(0.82, 0.92, 1.0) : new Color3(1.0, 0.72, 0.36),
      range: 18,
    });
    lamps.push(l);
    circles.push(l.circle);
    disposables.push(l);
  });

  const unsubLamp = atmosphere.onLampFactor((lf) => {
    for (const g of glowRefs) g.mat.alpha = Math.min(0.6, g.baseAlpha * (0.35 + lf * 1.1));
  });
  disposables.push({ dispose: unsubLamp });

  // Ground markers for Silvan exit & Downtown Signal Booster climax
  const makeMarker = (lx, lz, color) => {
    const wp = fromIsoVec(lx, lz, 0.06);
    const m = MeshBuilder.CreateTorus(`cmk_${lx}_${lz}`, { diameter: 2.1, thickness: 0.06, tessellation: 24 }, scene);
    m.position.copyFrom(wp);
    m.parent = root;
    m.renderingGroupId = 0;
    const mat = new StandardMaterial(`cmkMat_${lx}_${lz}`, scene);
    mat.disableLighting = true;
    mat.disableDepthWrite = true;
    mat.emissiveColor = color;
    mat.alpha = 0.65;
    m.material = mat;
    return { mesh: m, x: wp.x, z: wp.z };
  };
  const mExit = makeMarker(0, 46.5, new Color3(0.48, 0.86, 1.0));
  const mBooster = makeMarker(0, -37.5, new Color3(0.28, 1.0, 0.72));
  const markers = [mExit, mBooster];

  // Enemy spawns converted cleanly to Babylon XZ via fromIso()
  const rawSpawns = [
    { id: 'skoth_1', type: 'skoth', lx: -2.4, lz: 26.5, patrol: [[-3.2, 26.5], [3.4, 22.5]] },
    { id: 'glowbub_1', type: 'glowbub', lx: 4.4, lz: 19.5, patrol: [[4.4, 19.5], [1.6, 14.5]] },
    { id: 'jawie_1', type: 'jawie', lx: 0.2, lz: 7.5, patrol: [[-3.0, 7.5], [3.6, 7.0]] },
    { id: 'skoth_2', type: 'skoth', lx: 3.2, lz: -12.5, patrol: [[3.2, -12.5], [-3.0, -16.5]] },
    { id: 'noire_1', type: 'noire', lx: -12.5, lz: -14.0, patrol: [[-12.5, -14.0], [-9.0, -18.5]] },
    { id: 'bloater_1', type: 'bloater', lx: -1.6, lz: -23.5, patrol: [[-3.0, -23.5], [3.0, -23.5]] },
  ];
  const enemySpawns = rawSpawns.map((s) => {
    const p = fromIso(s.lx, s.lz);
    return {
      id: s.id,
      type: s.type,
      x: p.x,
      z: p.z,
      patrol: s.patrol.map(([plx, plz]) => {
        const pp = fromIso(plx, plz);
        return { x: pp.x, z: pp.z };
      }),
    };
  });

  // Scripted Ghuul Specimen B distant sighting down the eastern cross-street
  const gp = fromIso(26, 9.5);
  const tp = fromIso(4, 9.5);
  const ghuulSighting = {
    x: gp.x,
    z: gp.z,
    triggerX: tp.x,
    triggerZ: tp.z,
    triggerRadius: 7.5,
  };

  interactables.push(
    {
      id: 'city_to_silvan',
      x: mExit.x, z: mExit.z, radius: 3.4,
      label: 'Return North to Silvan Forest',
      action: (ctx) => ctx.transitionTo('silvan', fromIso(0, 28.0)),
    },
    {
      id: 'city_booster',
      x: mBooster.x, z: mBooster.z, radius: 3.2,
      label: 'Extract 88.7 FM Black-Box Tape',
      action: (ctx) => ctx.story.discoverClue('booster_tape', ctx),
    },
  );

  const defSp = fromIso(0, 34.5);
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
    defaultSpawn: { x: defSp.x, z: defSp.z },
    cameraProfile: { radius: 50, beta: 0.9553 },
    isSheltered: () => false,
    update(_dt, time) {
      for (const l of lamps) l.update(time);
      if (mastBeaconMat && mastBeaconLight) {
        const pulse = 0.45 + 0.55 * Math.sin(time * 3.8);
        mastBeaconMat.emissiveColor.set(0.2 + pulse * 0.15, 0.8 + pulse * 0.2, 0.62 + pulse * 0.18);
        mastBeaconLight.intensity = 1.8 + pulse * 1.4;
      }
      for (let i = 0; i < markers.length; i++) {
        const sc = 0.94 + Math.sin(time * 2.6 + i) * 0.08;
        markers[i].mesh.scaling.set(sc, 1, sc);
      }
      void rng;
    },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
      root.dispose(false, true);
    },
  };
}
