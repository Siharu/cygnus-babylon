import {
  TransformNode,
  Vector3,
  Color3,
  MeshBuilder,
  StandardMaterial,
  PointLight,
} from '@babylonjs/core';
import { AnimatedSprite8D } from '../engine/spriteBillboard.js';
import { loadNormalizedGLB } from '../engine/glbLoader.js';
import { resolveCollisions } from '../world/zones.js';

const ENEMY_SPECS = {
  skoth: {
    name: 'Skoth',
    hp: 65,
    damage: 16,
    speed: 2.35,
    chaseSpeed: 3.4,
    detectRange: 10.0,
    attackRange: 1.9,
    windup: 0.58,
    radius: 0.55,
    spriteW: 1.55,
    spriteH: 2.3,
    glbH: 1.95,
    glbUrl: './assets/enemies/glb/husks/husk_skoth.glb',
    actions: {
      idle: { url: './assets/enemies/spritesheets/husks/husk_skoth_idle_8d.png', cols: 6, rows: 8, fps: 7 },
      walk: { url: './assets/enemies/spritesheets/husks/husk_skoth_walk_8d.png', cols: 8, rows: 8, fps: 9 },
      attack: { url: './assets/enemies/spritesheets/husks/husk_skoth_attack_primary_8d.png', cols: 6, rows: 8, fps: 12, loop: false },
    },
  },
  jawie: {
    name: 'Jawie',
    hp: 95,
    damage: 24,
    speed: 2.0,
    chaseSpeed: 4.1,
    detectRange: 10.5,
    attackRange: 2.25,
    windup: 0.72,
    radius: 0.65,
    spriteW: 2.15,
    spriteH: 2.15,
    glbH: 1.9,
    glbUrl: './assets/enemies/glb/husks/husk_jawie.glb',
    actions: {
      idle: { url: './assets/enemies/spritesheets/husks/husk_jawie_idle_8d.png', cols: 6, rows: 8, fps: 7 },
      walk: { url: './assets/enemies/spritesheets/husks/husk_jawie_walk_8d.png', cols: 6, rows: 8, fps: 9 },
      attack: { url: './assets/enemies/spritesheets/husks/husk_jawie_attack_primary_8d.png', cols: 6, rows: 8, fps: 12, loop: false },
    },
  },
  glowbub: {
    name: 'Glowbub',
    hp: 58,
    damage: 14,
    speed: 2.2,
    chaseSpeed: 3.1,
    detectRange: 13.0,
    attackRange: 2.1,
    windup: 0.62,
    radius: 0.58,
    lovesLight: true,
    spriteW: 2.0,
    spriteH: 2.0,
    glbH: 1.75,
    glbUrl: './assets/enemies/glb/husks/husk_glowbub.glb',
    actions: {
      idle: { url: './assets/enemies/spritesheets/husks/husk_glowbub_idle_8d.png', cols: 6, rows: 8, fps: 7 },
      walk: { url: './assets/enemies/spritesheets/husks/husk_glowbub_walk_8d.png', cols: 6, rows: 8, fps: 9 },
      attack: { url: './assets/enemies/spritesheets/husks/husk_glowbub_attack_primary_8d.png', cols: 6, rows: 8, fps: 11, loop: false },
      special: { url: './assets/enemies/spritesheets/husks/husk_glowbub_special_8d.png', cols: 6, rows: 8, fps: 10 },
    },
  },
  noire: {
    name: 'Noire',
    hp: 52,
    damage: 19,
    speed: 2.6,
    chaseSpeed: 4.8,
    detectRange: 9.5,
    attackRange: 1.85,
    windup: 0.44,
    radius: 0.5,
    spriteW: 2.0,
    spriteH: 1.72,
    glbH: 1.55,
    glbUrl: './assets/enemies/glb/husks/husk_noire.glb',
    actions: {
      idle: { url: './assets/enemies/spritesheets/husks/husk_noire_idle_8d.png', cols: 6, rows: 8, fps: 8 },
      walk: { url: './assets/enemies/spritesheets/husks/husk_noire_walk_8d.png', cols: 6, rows: 8, fps: 10 },
      run: { url: './assets/enemies/spritesheets/husks/husk_noire_run_8d.png', cols: 6, rows: 8, fps: 14 },
      attack: { url: './assets/enemies/spritesheets/husks/husk_noire_attack_primary_8d.png', cols: 6, rows: 8, fps: 14, loop: false },
    },
  },
  bloater: {
    name: 'Bloater',
    hp: 115,
    damage: 26,
    speed: 1.65,
    chaseSpeed: 2.5,
    detectRange: 9.8,
    attackRange: 2.8,
    windup: 0.82,
    radius: 0.72,
    spriteW: 2.25,
    spriteH: 2.55,
    glbH: 2.3,
    glbUrl: './assets/enemies/glb/husks/husk_bloater.glb',
    actions: {
      idle: { url: './assets/enemies/spritesheets/husks/husk_bloater_idle_8d.png', cols: 6, rows: 8, fps: 6 },
      walk: { url: './assets/enemies/spritesheets/husks/husk_bloater_walk_8d.png', cols: 6, rows: 8, fps: 8 },
      attack: { url: './assets/enemies/spritesheets/husks/husk_bloater_attack_primary_8d.png', cols: 8, rows: 8, fps: 12, loop: false },
      special: { url: './assets/enemies/spritesheets/husks/husk_bloater_special_8d.png', cols: 6, rows: 8, fps: 10 },
    },
  },
};

export function createEnemyManager(app) {
  const { scene, shadowGen } = app;
  let enemies = [];
  let ghuul = null;
  let mode = 'sprite'; // 'sprite' | 'glb'

  function clear() {
    for (const e of enemies) {
      e.sprite.dispose();
      e.glb?.dispose();
      e.root.dispose(false, true);
    }
    enemies = [];
    if (ghuul) {
      ghuul.sprite.dispose();
      ghuul.light?.dispose();
      ghuul.root.dispose(false, true);
      ghuul = null;
    }
  }

  async function ensureEnemyGlb(e) {
    if (e.glb || e.glbLoading) return;
    e.glbLoading = true;
    try {
      const g = await loadNormalizedGLB(scene, e.spec.glbUrl, {
        targetHeight: e.spec.glbH,
        shadowGen,
        name: `en_${e.id}_glb`,
        parent: e.root,
      });
      e.glb = g;
      g.root.setEnabled(mode === 'glb' && e.alive);
    } catch (err) {
      console.warn(`Enemy GLB load failed (${e.id}):`, err);
    } finally {
      e.glbLoading = false;
    }
  }

  async function setModelMode(nextMode) {
    mode = nextMode === 'glb' ? 'glb' : 'sprite';
    await Promise.all(
      enemies.map(async (e) => {
        if (!e.alive) return;
        if (mode === 'glb') {
          await ensureEnemyGlb(e);
          const hasGlb = Boolean(e.glb);
          e.sprite.setVisible(!hasGlb);
          if (e.glb) e.glb.root.setEnabled(true);
        } else {
          e.sprite.setVisible(true);
          if (e.glb) e.glb.root.setEnabled(false);
        }
      }),
    );
  }

  function spawnForZone(zone) {
    clear();
    if (!zone.allowEnemies || !zone.enemySpawns) return;

    for (const sp of zone.enemySpawns) {
      const spec = ENEMY_SPECS[sp.type];
      if (!spec) continue;
      const root = new TransformNode(`en_${sp.id}`, scene);
      root.position.set(sp.x, 0, sp.z);

      const sprite = new AnimatedSprite8D(scene, {
        name: `en_${sp.id}_spr`,
        parent: root,
        width: spec.spriteW,
        height: spec.spriteH,
        shadowGen,
        emissive: new Color3(0.28, 0.26, 0.32), // keep silhouettes & pixel detail crisp at night!
        actions: spec.actions,
      });

      // Red ground telegraph ring (expands during windup!)
      const tele = MeshBuilder.CreateTorus(`en_${sp.id}_tele`, { diameter: spec.attackRange * 1.25, thickness: 0.055, tessellation: 28 }, scene);
      tele.position.y = 0.06;
      tele.parent = root;
      const teleMat = new StandardMaterial(`en_${sp.id}_teleMat`, scene);
      teleMat.disableLighting = true;
      teleMat.emissiveColor = new Color3(1.0, 0.24, 0.16);
      teleMat.alpha = 0;
      tele.material = teleMat;

      // Subtle alert ring (yellow = suspicious, red = chase)
      const alertRing = MeshBuilder.CreateTorus(`en_${sp.id}_ar`, { diameter: 1.25, thickness: 0.04, tessellation: 20 }, scene);
      alertRing.position.y = 0.04;
      alertRing.parent = root;
      const alertMat = new StandardMaterial(`en_${sp.id}_arMat`, scene);
      alertMat.disableLighting = true;
      alertMat.emissiveColor = new Color3(1.0, 0.85, 0.24);
      alertMat.alpha = 0;
      alertRing.material = alertMat;

      // Tiny overhead HP bar shown after first hit
      const hpBg = MeshBuilder.CreatePlane(`en_${sp.id}_hpbg`, { width: 1.1, height: 0.12 }, scene);
      hpBg.position.y = spec.spriteH + 0.26;
      hpBg.billboardMode = 7;
      hpBg.parent = root;
      const hpBgMat = new StandardMaterial(`en_${sp.id}_hpbgM`, scene);
      hpBgMat.disableLighting = true;
      hpBgMat.emissiveColor = new Color3(0.08, 0.08, 0.1);
      hpBg.material = hpBgMat;
      hpBg.setEnabled(false);

      const hpFill = MeshBuilder.CreatePlane(`en_${sp.id}_hp`, { width: 1.04, height: 0.08 }, scene);
      hpFill.position.y = spec.spriteH + 0.26;
      hpFill.position.z = -0.01;
      hpFill.billboardMode = 7;
      hpFill.parent = root;
      const hpFillMat = new StandardMaterial(`en_${sp.id}_hpM`, scene);
      hpFillMat.disableLighting = true;
      hpFillMat.emissiveColor = new Color3(0.95, 0.28, 0.22);
      hpFill.material = hpFillMat;
      hpFill.setEnabled(false);

      const e = {
        id: sp.id,
        type: sp.type,
        spec,
        root,
        sprite,
        glb: null,
        glbLoading: false,
        tele,
        teleMat,
        alertRing,
        alertMat,
        hpBg,
        hpFill,
        x: sp.x,
        z: sp.z,
        faceX: 0,
        faceZ: -1,
        hp: spec.hp,
        maxHp: spec.hp,
        alive: true,
        state: 'patrol', // patrol | suspicious | chase | windup | recover | stagger
        patrol: sp.patrol || [{ x: sp.x, z: sp.z }],
        patrolIdx: 0,
        timer: 0,
        lastSeenX: sp.x,
        lastSeenZ: sp.z,
      };
      enemies.push(e);
    }

    if (mode === 'glb') setModelMode('glb');

    // Scripted Ghuul Specimen B distant sighting
    if (zone.ghuulSighting) {
      const gs = zone.ghuulSighting;
      const root = new TransformNode('ghuul_sighting', scene);
      root.position.set(gs.x, 0, gs.z);
      const sprite = new AnimatedSprite8D(scene, {
        name: 'ghuul_spr',
        parent: root,
        width: 2.3,
        height: 2.85,
        emissive: new Color3(0.24, 0.3, 0.42),
        actions: {
          idle: { url: './assets/enemies/spritesheets/ghuuls/ghuul_specimen_b_idle_8d.png', cols: 6, rows: 8, fps: 5 },
          special: { url: './assets/enemies/spritesheets/ghuuls/ghuul_specimen_b_special_8d.png', cols: 6, rows: 8, fps: 7 },
        },
      });
      const light = new PointLight('ghuul_light', new Vector3(gs.x, 2.2, gs.z), scene);
      light.diffuse = new Color3(0.55, 0.78, 1.0);
      light.intensity = 1.4;
      light.range = 10;
      ghuul = {
        root,
        sprite,
        light,
        cfg: gs,
        seen: false,
        fading: false,
        alpha: 1,
      };
    }
  }

  function handlePlayerStrike(strike, appCtx, sound, onEvent) {
    let hitCount = 0;
    let stealthHit = false;
    const reach = strike.heavy ? 3.2 : 2.55;
    const baseDmg = strike.hasCrowbar ? (strike.heavy ? 44 : 22) : (strike.heavy ? 12 : 6);

    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.x - strike.x;
      const dz = e.z - strike.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.spec.radius * 0.6) continue;
      const dot = (dx * strike.faceX + dz * strike.faceZ) / (dist || 1);
      if (dot < (strike.heavy ? -0.15 : 0.15)) continue;

      const isAmbush = strike.crouching && (e.state === 'patrol' || e.state === 'suspicious');
      const dmg = isAmbush ? baseDmg * 2 : baseDmg;
      if (isAmbush) stealthHit = true;

      e.hp -= dmg;
      e.hpBg.setEnabled(true);
      e.hpFill.setEnabled(true);
      e.hpFill.scaling.x = Math.max(0.02, e.hp / e.maxHp);

      // Knockback + stagger
      const nx = dx / (dist || 1);
      const nz = dz / (dist || 1);
      e.x += nx * (strike.heavy ? 0.95 : 0.45);
      e.z += nz * (strike.heavy ? 0.95 : 0.45);
      e.sprite.triggerFlash(isAmbush ? new Color3(1.0, 0.92, 0.28) : new Color3(1.0, 0.78, 0.65), 0.16);
      e.state = 'stagger';
      e.timer = strike.heavy ? 0.58 : 0.34;
      e.teleMat.alpha = 0;
      hitCount++;

      if (e.hp <= 0) {
        e.alive = false;
        e.root.setEnabled(false);
        onEvent?.(`Neutralized ${e.spec.name}`);
      } else {
        e.glb?.playClip(['hit_front', 'hit', 'stagger', 'idle'], false, 1.1);
      }
    }

    if (hitCount > 0) {
      sound?.playSfx?.(stealthHit ? 'ambush' : strike.heavy ? 'hit_heavy' : 'hit');
      appCtx.addShake(strike.heavy ? 0.32 : 0.18);
      if (stealthHit) onEvent?.('Ambush Strike! 2× damage');
      return strike.heavy ? 0.08 : 0.048; // hit-stop seconds
    }
    return 0;
  }

  function update(dt, player, cameraBasis, zone, appCtx, sound, onSighting, onAlert) {
    const ps = player.state;

    // Scripted Ghuul Sighting
    if (ghuul) {
      ghuul.sprite.setFacingWithBasis(-1, 0, cameraBasis);
      ghuul.sprite.update(dt);
      const dTrig = Math.hypot(ps.x - ghuul.cfg.triggerX, ps.z - ghuul.cfg.triggerZ);
      const dSelf = Math.hypot(ps.x - ghuul.cfg.x, ps.z - ghuul.cfg.z);
      if (!ghuul.seen && dTrig < ghuul.cfg.triggerRadius) {
        ghuul.seen = true;
        ghuul.sprite.setAction('special', true);
        sound?.playSfx?.('ghuul');
        onSighting?.();
      }
      if (ghuul.seen && dSelf < 10.5) {
        ghuul.fading = true;
      }
      if (ghuul.fading) {
        ghuul.alpha = Math.max(0, ghuul.alpha - dt * 1.15);
        ghuul.sprite.mat.alpha = ghuul.alpha;
        ghuul.light.intensity = 1.4 * ghuul.alpha;
        if (ghuul.alpha <= 0.01) {
          ghuul.root.setEnabled(false);
          ghuul.light.setEnabled(false);
        }
      }
    }

    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = ps.x - e.x;
      const dz = ps.z - e.z;
      const dist = Math.hypot(dx, dz);

      const lightBoost = ps.flashlightOn ? (e.spec.lovesLight ? 6.5 : 3.2) : 0;
      const stealthMul = ps.crouching ? 0.56 : 1.0;
      const senseDist = (e.spec.detectRange + lightBoost) * stealthMul;
      const canHear = dist < ps.noiseRadius + 1.2;
      const canSee = dist < senseDist;

      e.alertMat.alpha = e.state === 'suspicious' ? 0.65 : (e.state === 'chase' || e.state === 'windup') ? 0.85 : 0;
      e.alertMat.emissiveColor = e.state === 'suspicious'
        ? new Color3(1.0, 0.84, 0.25)
        : new Color3(1.0, 0.24, 0.18);

      if (e.state === 'stagger') {
        e.timer -= dt;
        e.teleMat.alpha = 0;
        if (e.timer <= 0) {
          e.state = 'chase';
          e.lastSeenX = ps.x;
          e.lastSeenZ = ps.z;
        }
      } else if (e.state === 'windup') {
        e.timer -= dt;
        const pct = 1 - Math.max(0, e.timer / e.spec.windup);
        e.teleMat.alpha = 0.28 + pct * 0.68;
        const sc = 0.65 + pct * 0.5;
        e.tele.scaling.set(sc, 1, sc);
        e.faceX = dx / (dist || 1);
        e.faceZ = dz / (dist || 1);
        if (e.timer <= 0) {
          e.teleMat.alpha = 0;
          if (dist < e.spec.attackRange + 0.85) {
            const nx = dx / (dist || 1);
            const nz = dz / (dist || 1);
            player.takeDamage(e.spec.damage, nx, nz, appCtx, sound);
          }
          e.state = 'recover';
          e.timer = 0.68;
        }
      } else if (e.state === 'recover') {
        e.timer -= dt;
        e.teleMat.alpha = 0;
        if (e.timer <= 0) e.state = 'chase';
      } else if (e.state === 'chase') {
        e.lastSeenX = ps.x;
        e.lastSeenZ = ps.z;
        if (dist > e.spec.detectRange + 10) {
          e.state = 'suspicious';
          e.timer = 3.0;
        } else if (dist <= e.spec.attackRange) {
          e.state = 'windup';
          e.timer = e.spec.windup;
          e.sprite.setAction('attack', true);
          e.glb?.playClip(['attack_primary', 'attack'], false, 1.0);
          sound?.playSfx?.('telegraph');
        } else {
          const nx = dx / (dist || 1);
          const nz = dz / (dist || 1);
          const res = resolveCollisions(
            e.x + nx * e.spec.chaseSpeed * dt,
            e.z + nz * e.spec.chaseSpeed * dt,
            e.spec.radius,
            zone.bounds,
            zone.boxes,
            zone.circles,
          );
          e.x = res.x;
          e.z = res.z;
          e.faceX = nx;
          e.faceZ = nz;
          e.sprite.setAction(e.spec.actions.run ? 'run' : 'walk');
          e.glb?.playClip(['run', 'walk'], true, 1.15);
        }
      } else if (e.state === 'suspicious') {
        e.timer -= dt;
        if (canSee || (canHear && dist < senseDist * 1.15)) {
          e.state = 'chase';
          onAlert?.(e.spec.name);
        } else {
          const sdx = e.lastSeenX - e.x;
          const sdz = e.lastSeenZ - e.z;
          const sd = Math.hypot(sdx, sdz);
          if (sd > 0.8) {
            const res = resolveCollisions(
              e.x + (sdx / sd) * e.spec.speed * dt,
              e.z + (sdz / sd) * e.spec.speed * dt,
              e.spec.radius,
              zone.bounds,
              zone.boxes,
              zone.circles,
            );
            e.x = res.x;
            e.z = res.z;
            e.faceX = sdx / sd;
            e.faceZ = sdz / sd;
            e.sprite.setAction('walk');
            e.glb?.playClip(['walk', 'idle'], true, 0.95);
          } else {
            e.sprite.setAction('idle');
            e.glb?.playClip(['idle'], true, 1.0);
          }
          if (e.timer <= 0) e.state = 'patrol';
        }
      } else {
        // Patrol
        if (canSee || canHear) {
          e.lastSeenX = ps.x;
          e.lastSeenZ = ps.z;
          e.state = canSee && dist < senseDist * 0.72 ? 'chase' : 'suspicious';
          e.timer = 3.5;
          if (e.state === 'chase') onAlert?.(e.spec.name);
        } else {
          const wp = e.patrol[e.patrolIdx % e.patrol.length];
          const wdx = wp.x - e.x;
          const wdz = wp.z - e.z;
          const wd = Math.hypot(wdx, wdz);
          if (wd < 0.75) {
            e.patrolIdx = (e.patrolIdx + 1) % e.patrol.length;
            e.sprite.setAction('idle');
            e.glb?.playClip(['idle'], true, 1.0);
          } else {
            const res = resolveCollisions(
              e.x + (wdx / wd) * e.spec.speed * 0.7 * dt,
              e.z + (wdz / wd) * e.spec.speed * 0.7 * dt,
              e.spec.radius,
              zone.bounds,
              zone.boxes,
              zone.circles,
            );
            e.x = res.x;
            e.z = res.z;
            e.faceX = wdx / wd;
            e.faceZ = wdz / wd;
            e.sprite.setAction('walk');
            e.glb?.playClip(['walk'], true, 0.85);
          }
        }
      }

      e.root.position.set(e.x, 0, e.z);
      if (mode === 'glb' && e.glb) {
        e.glb.root.rotation.y = Math.atan2(e.faceX, e.faceZ);
      } else {
        e.sprite.setFacingWithBasis(e.faceX, e.faceZ, cameraBasis);
        e.sprite.update(dt);
      }
    }
  }

  return {
    spawnForZone,
    setModelMode,
    getModelMode: () => mode,
    handlePlayerStrike,
    update,
    clear,
    getActiveCount: () => enemies.filter((e) => e.alive).length,
    getStats: () => enemies.map((e) => ({ id: e.id, type: e.type, hp: e.hp, state: e.state, alive: e.alive })),
  };
}
