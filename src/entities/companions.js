import { TransformNode, Color3 } from '@babylonjs/core';
import { AnimatedSprite8D } from '../engine/spriteBillboard.js';
import { loadNormalizedGLB } from '../engine/glbLoader.js';
import { resolveCollisions } from '../world/zones.js';

const DEFS = [
  {
    id: 'shu',
    name: 'Shu',
    walkUrl: './assets/companion/shu_walk.png',
    runUrl: './assets/companion/shu_run.png',
    glbUrl: './assets/companion/glb/shu.glb',
    spriteW: 1.55,
    spriteH: 1.72,
    glbH: 1.15,
    offsetX: -1.75,
    offsetZ: -1.25,
    speed: 4.9,
  },
  {
    id: 'bimo',
    name: 'Bimo',
    walkUrl: './assets/companion/bimo_walk.png',
    runUrl: './assets/companion/bimo_run.png',
    glbUrl: './assets/companion/glb/Bimo.glb',
    spriteW: 1.95,
    spriteH: 1.55,
    glbH: 1.0,
    offsetX: 1.85,
    offsetZ: -1.45,
    speed: 4.5,
  },
];

export function createCompanions(app) {
  const { scene, shadowGen } = app;
  let mode = 'sprite'; // 'sprite' | 'glb'
  const items = [];

  for (const def of DEFS) {
    const root = new TransformNode(`comp_${def.id}`, scene);
    const sprite = new AnimatedSprite8D(scene, {
      name: `comp_${def.id}_spr`,
      parent: root,
      width: def.spriteW,
      height: def.spriteH,
      shadowGen,
      emissive: new Color3(0.14, 0.14, 0.15),
      actions: {
        walk: { url: def.walkUrl, cols: 8, rows: 8, fps: 10 },
        run: { url: def.runUrl, cols: 8, rows: 8, fps: 13 },
      },
    });
    items.push({
      def,
      root,
      sprite,
      glb: null,
      glbLoading: false,
      x: def.offsetX,
      z: def.offsetZ,
      faceX: 0,
      faceZ: -1,
    });
  }

  async function ensureGlb(item) {
    if (item.glb || item.glbLoading) return;
    item.glbLoading = true;
    try {
      const g = await loadNormalizedGLB(scene, item.def.glbUrl, {
        targetHeight: item.def.glbH,
        shadowGen,
        name: `comp_${item.def.id}_glb`,
        parent: item.root,
      });
      item.glb = g;
      g.root.setEnabled(mode === 'glb');
    } catch (err) {
      console.warn(`Companion GLB failed (${item.def.id}):`, err);
    } finally {
      item.glbLoading = false;
    }
  }

  async function setModelMode(nextMode) {
    mode = nextMode === 'glb' ? 'glb' : 'sprite';
    for (const item of items) {
      if (mode === 'glb') {
        await ensureGlb(item);
        const hasGlb = Boolean(item.glb);
        item.sprite.setVisible(!hasGlb);
        if (item.glb) item.glb.root.setEnabled(true);
      } else {
        item.sprite.setVisible(true);
        if (item.glb) item.glb.root.setEnabled(false);
      }
    }
  }

  function resetNear(px, pz, hide = false) {
    for (const item of items) {
      item.x = px + item.def.offsetX;
      item.z = pz + item.def.offsetZ;
      item.root.position.set(item.x, 0, item.z);
      item.root.setEnabled(!hide);
    }
  }

  function update(dt, playerState, cameraAlpha, zone) {
    const hide = Boolean(zone?.isInterior);
    for (const item of items) {
      item.root.setEnabled(!hide);
      if (hide) continue;

      const tx = playerState.x + item.def.offsetX;
      const tz = playerState.z + item.def.offsetZ;
      const dx = tx - item.x;
      const dz = tz - item.z;
      const dist = Math.hypot(dx, dz);

      // Snap if far behind
      if (dist > 14) {
        item.x = tx;
        item.z = tz;
      }

      const moving = dist > 0.65;
      const running = dist > 3.6;
      if (moving) {
        const step = Math.min(dist, (running ? item.def.speed * 1.65 : item.def.speed) * dt);
        const nx = dx / dist;
        const nz = dz / dist;
        const res = resolveCollisions(
          item.x + nx * step,
          item.z + nz * step,
          0.38,
          zone.bounds,
          zone.boxes,
          zone.circles,
        );
        item.x = res.x;
        item.z = res.z;
        item.faceX = nx;
        item.faceZ = nz;
      }

      item.root.position.set(item.x, 0, item.z);

      if (mode === 'glb' && item.glb) {
        item.glb.root.rotation.y = Math.atan2(item.faceX, item.faceZ);
        if (moving) {
          item.glb.playClip(running ? ['run', 'walk'] : ['walk', 'idle'], true, running ? 1.2 : 1.0);
        } else {
          item.glb.playClip(['idle', 'walk'], true, 0.85);
        }
      } else {
        item.sprite.setFacingVector(item.faceX, item.faceZ, cameraAlpha);
        item.sprite.setAction(running ? 'run' : 'walk');
        if (moving) {
          item.sprite.update(dt);
        } else {
          item.sprite.frameIndex = 0;
          item.sprite._applyUV();
        }
      }
    }
  }

  return {
    setModelMode,
    getModelMode: () => mode,
    resetNear,
    update,
    dispose() {
      for (const item of items) {
        item.sprite.dispose();
        item.glb?.dispose();
        item.root.dispose(false, true);
      }
    },
  };
}
