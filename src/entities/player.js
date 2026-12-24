import {
  TransformNode,
  Vector3,
  Color3,
  SpotLight,
  MeshBuilder,
  StandardMaterial,
} from '@babylonjs/core';
import { AnimatedSprite8D } from '../engine/spriteBillboard.js';
import { resolveCollisions } from '../world/zones.js';

export function createPlayer(app) {
  const { scene, shadowGen } = app;
  const root = new TransformNode('player_root', scene);

  const sprite = new AnimatedSprite8D(scene, {
    name: 'drifter',
    parent: root,
    width: 1.48,
    height: 2.22,
    shadowGen,
    emissive: new Color3(0.16, 0.16, 0.18),
    actions: {
      idle: { url: './assets/game/player_idle.png', cols: 6, rows: 8, fps: 7 },
      walk: { url: './assets/game/player.png', cols: 8, rows: 8, fps: 10 },
      run: { url: './assets/game/player_run.png', cols: 8, rows: 8, fps: 13 },
      swing: { url: './assets/game/player_swing.png', cols: 6, rows: 8, fps: 16, loop: false },
      roll: { url: './assets/game/player_roll.png', cols: 8, rows: 8, fps: 18, loop: false },
    },
  });

  // Real dynamic Flashlight SpotLight mounted at chest height
  const flashlight = new SpotLight(
    'player_flashlight',
    new Vector3(0, 1.35, 0),
    new Vector3(0, -0.18, 1).normalize(),
    0.72,
    4.5,
    scene,
  );
  flashlight.diffuse = new Color3(1.0, 0.94, 0.78);
  flashlight.specular = new Color3(0.9, 0.85, 0.7);
  flashlight.intensity = 0;
  flashlight.range = 19;

  // Melee swing visual arc (subtle crisp white-amber crescent on ground)
  const arc = MeshBuilder.CreateDisc('swing_arc', { radius: 2.4, arc: 0.42, tessellation: 18 }, scene);
  arc.rotation.x = Math.PI / 2;
  arc.position.y = 0.9;
  arc.isPickable = false;
  const arcMat = new StandardMaterial('swing_arc_mat', scene);
  arcMat.disableLighting = true;
  arcMat.emissiveColor = new Color3(1.0, 0.82, 0.48);
  arcMat.alpha = 0;
  arcMat.backFaceCulling = false;
  arc.material = arcMat;
  arc.parent = root;

  const state = {
    x: -4.2,
    z: -3.5,
    faceX: 0,
    faceZ: -1,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    battery: 100,
    wetness: 0,
    hasCrowbar: false,
    flashlightOn: false,
    crouching: false,
    rolling: false,
    rollTimer: 0,
    rollCooldown: 0,
    rollDirX: 0,
    rollDirZ: -1,
    invulnTimer: 0,
    attackTimer: 0,
    attackDuration: 0,
    attackType: null,
    attackHitDone: false,
    attackCooldown: 0,
    moving: false,
    sprinting: false,
    noiseRadius: 0,
    arcTimer: 0,
    footTimer: 0,
  };

  function setPosition(x, z) {
    state.x = x;
    state.z = z;
    root.position.set(x, 0, z);
  }

  function toggleFlashlight(sound) {
    if (!state.flashlightOn && state.battery <= 1) {
      sound?.playSfx?.('ui');
      return false;
    }
    state.flashlightOn = !state.flashlightOn;
    sound?.playSfx?.('click');
    return state.flashlightOn;
  }

  function equipCrowbar() {
    state.hasCrowbar = true;
  }

  function heal(amount) {
    state.hp = Math.min(state.maxHp, state.hp + amount);
  }

  function recharge(amount) {
    state.battery = Math.min(100, state.battery + amount);
  }

  function restoreStamina(amount) {
    state.stamina = Math.min(state.maxStamina, state.stamina + amount);
  }

  function tryRoll(inputX, inputZ, sound) {
    if (state.rolling || state.rollCooldown > 0 || state.stamina < 22 || state.attackTimer > 0.08) return false;
    state.stamina = Math.max(0, state.stamina - 22);
    state.rolling = true;
    state.rollTimer = 0.36;
    state.invulnTimer = 0.28;
    state.rollCooldown = 0.55;
    if (Math.hypot(inputX, inputZ) > 0.1) {
      const len = Math.hypot(inputX, inputZ);
      state.rollDirX = inputX / len;
      state.rollDirZ = inputZ / len;
      state.faceX = state.rollDirX;
      state.faceZ = state.rollDirZ;
    } else {
      state.rollDirX = state.faceX;
      state.rollDirZ = state.faceZ;
    }
    sprite.setAction('roll', true);
    sound?.playSfx?.('roll');
    return true;
  }

  function tryAttack(type, aimX, aimZ, sound) {
    if (state.rolling || state.attackTimer > 0 || state.attackCooldown > 0) return false;
    const isHeavy = type === 'heavy';
    const cost = isHeavy ? 28 : 14;
    if (state.stamina < cost) return false;
    state.stamina = Math.max(0, state.stamina - cost);

    if (aimX !== undefined && aimZ !== undefined) {
      const dx = aimX - state.x;
      const dz = aimZ - state.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2) {
        state.faceX = dx / d;
        state.faceZ = dz / d;
      }
    }

    state.attackType = type;
    state.attackDuration = isHeavy ? 0.52 : 0.34;
    state.attackTimer = state.attackDuration;
    state.attackHitDone = false;
    state.attackCooldown = isHeavy ? 0.2 : 0.08;
    sprite.setAction('swing', true);
    sound?.playSfx?.(isHeavy ? 'swing_heavy' : 'swing');
    return true;
  }

  function takeDamage(amount, knockX, knockZ, appCtx, sound) {
    if (state.invulnTimer > 0 || state.hp <= 0) return false;
    state.hp = Math.max(0, state.hp - amount);
    state.invulnTimer = 0.38;
    state.x += knockX * 0.45;
    state.z += knockZ * 0.45;
    sprite.triggerFlash(new Color3(1.0, 0.25, 0.2), 0.18);
    appCtx.addShake(0.28);
    sound?.playSfx?.('hurt');
    return true;
  }

  function update(dt, ctx) {
    const { input, cameraAlpha, zone, isRaining, aimPoint, onMeleeStrike, sound } = ctx;

    // Timers
    if (state.invulnTimer > 0) state.invulnTimer -= dt;
    if (state.rollCooldown > 0) state.rollCooldown -= dt;
    if (state.attackCooldown > 0) state.attackCooldown -= dt;
    if (state.arcTimer > 0) {
      state.arcTimer -= dt;
      arcMat.alpha = Math.max(0, (state.arcTimer / 0.16) * 0.65);
    }

    // Wetness / shelter exposure
    const sheltered = zone?.isSheltered?.(state.x, state.z) ?? false;
    if (isRaining && !sheltered) {
      state.wetness = Math.min(100, state.wetness + dt * 5.2);
    } else {
      state.wetness = Math.max(0, state.wetness - dt * (sheltered ? 12 : 4.5));
    }

    // Flashlight battery drain & orientation
    if (state.flashlightOn) {
      state.battery = Math.max(0, state.battery - dt * 0.62);
      if (state.battery <= 0) state.flashlightOn = false;
    }
    const lightIntensity = state.flashlightOn ? (state.battery < 15 ? 2.4 : 4.6) : 0;
    flashlight.intensity = lightIntensity;
    flashlight.position.set(state.x + state.faceX * 0.25, 1.32, state.z + state.faceZ * 0.25);

    if (aimPoint) {
      const adx = aimPoint.x - state.x;
      const adz = aimPoint.z - state.z;
      const al = Math.hypot(adx, adz);
      if (al > 0.35) {
        flashlight.direction.set(adx / al, -0.16, adz / al).normalize();
      }
    } else {
      flashlight.direction.set(state.faceX, -0.16, state.faceZ).normalize();
    }

    // Convert raw WASD screen input relative to camera alpha
    const camYaw = -(cameraAlpha + Math.PI / 2);
    const cos = Math.cos(camYaw);
    const sin = Math.sin(camYaw);
    const moveX = input.x * cos - input.y * sin;
    const moveZ = input.x * sin + input.y * cos;
    const mag = Math.hypot(moveX, moveZ);
    const nx = mag > 0.05 ? moveX / Math.max(1, mag) : 0;
    const nz = mag > 0.05 ? moveZ / Math.max(1, mag) : 0;

    let vx = 0;
    let vz = 0;
    state.crouching = Boolean(input.crouch) && !state.rolling;

    if (state.rolling) {
      state.rollTimer -= dt;
      vx = state.rollDirX * 10.6;
      vz = state.rollDirZ * 10.6;
      if (state.rollTimer <= 0) {
        state.rolling = false;
      }
    } else if (state.attackTimer > 0) {
      state.attackTimer -= dt;
      const progress = 1 - state.attackTimer / state.attackDuration;
      if (!state.attackHitDone && progress >= (state.attackType === 'heavy' ? 0.45 : 0.32)) {
        state.attackHitDone = true;
        arc.rotation.y = Math.atan2(state.faceX, state.faceZ) - Math.PI * 0.4;
        arcMat.emissiveColor = state.attackType === 'heavy'
          ? new Color3(1.0, 0.56, 0.24)
          : new Color3(1.0, 0.86, 0.52);
        arc.scaling.setAll(state.attackType === 'heavy' ? 1.25 : 0.95);
        state.arcTimer = 0.16;
        onMeleeStrike?.({
          x: state.x,
          z: state.z,
          faceX: state.faceX,
          faceZ: state.faceZ,
          heavy: state.attackType === 'heavy',
          crouching: state.crouching,
          hasCrowbar: state.hasCrowbar,
        });
      }
      vx = nx * 1.1;
      vz = nz * 1.1;
    } else {
      state.moving = mag > 0.05;
      state.sprinting = state.moving && input.sprint && !state.crouching && state.stamina > 3;
      const speed = state.crouching ? 2.6 : state.sprinting ? 7.8 : 4.8;
      vx = nx * speed;
      vz = nz * speed;

      if (state.sprinting) {
        state.stamina = Math.max(0, state.stamina - dt * 16.5);
      } else {
        const wetPenalty = 1 - (state.wetness / 100) * 0.35;
        state.stamina = Math.min(state.maxStamina, state.stamina + dt * 24 * wetPenalty);
      }

      if (state.moving) {
        state.faceX = nx / (Math.hypot(nx, nz) || 1);
        state.faceZ = nz / (Math.hypot(nx, nz) || 1);
        sprite.setAction(state.sprinting ? 'run' : 'walk');
        state.footTimer -= dt;
        if (state.footTimer <= 0) {
          state.footTimer = state.sprinting ? 0.26 : state.crouching ? 0.56 : 0.39;
          sound?.playFootstep?.(zone?.id === 'city' ? 'asphalt' : zone?.isInterior ? 'wood' : 'gravel', state.sprinting ? 1 : state.crouching ? 0.35 : 0.7);
        }
      } else {
        sprite.setAction('idle');
      }
    }

    // Noise radius for enemy hearing
    state.noiseRadius = state.rolling ? 6.5 : state.sprinting ? 11.2 : state.moving ? (state.crouching ? 2.1 : 5.4) : 0.6;

    // Slight crouch squash for visual readability
    sprite.plane.scaling.y = state.crouching ? 0.84 : 1.0;

    // Apply movement & collision
    const resolved = resolveCollisions(
      state.x + vx * dt,
      state.z + vz * dt,
      0.52,
      zone.bounds,
      zone.boxes,
      zone.circles,
    );
    state.x = resolved.x;
    state.z = resolved.z;
    root.position.set(state.x, 0, state.z);

    sprite.setFacingVector(state.faceX, state.faceZ, cameraAlpha);
    sprite.update(dt);
  }

  return {
    root,
    sprite,
    flashlight,
    state,
    setPosition,
    toggleFlashlight,
    equipCrowbar,
    heal,
    recharge,
    restoreStamina,
    tryRoll,
    tryAttack,
    takeDamage,
    update,
    dispose() {
      flashlight.dispose();
      sprite.dispose();
      root.dispose(false, true);
    },
  };
}
