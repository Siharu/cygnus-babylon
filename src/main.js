import './ui/styles.css';
import { Vector3, Plane, Ray } from '@babylonjs/core';
import { createBabylonApp } from './engine/babylonApp.js';
import { createAtmosphere } from './engine/atmosphere.js';
import { buildStationZone } from './world/stationZone.js';
import { buildRelayInterior, buildDepotInterior } from './world/interiors.js';
import { buildSilvanZone } from './world/silvanZone.js';
import { buildCityZone } from './world/cityZone.js';
import { createPlayer } from './entities/player.js';
import { createCompanions } from './entities/companions.js';
import { createEnemyManager } from './entities/enemies.js';
import { createStoryState, SAVE_KEY } from './story/chapter1.js';
import { createSoundEngine } from './audio/sound.js';
import { createHud } from './ui/hud.js';

const ZONE_BUILDERS = {
  station: buildStationZone,
  relay_interior: buildRelayInterior,
  depot_interior: buildDepotInterior,
  silvan: buildSilvanZone,
  city: buildCityZone,
};

const canvas = document.getElementById('renderCanvas');
const app = createBabylonApp(canvas);
const atmosphere = createAtmosphere(app);
const sound = createSoundEngine();
const player = createPlayer(app);
const companions = createCompanions(app);
const enemies = createEnemyManager(app);
const story = createStoryState();

let gamePhase = 'TITLE'; // 'TITLE' | 'INTRO' | 'PLAYING'
let currentZone = null;
let transitioning = false;
let timeSec = 0;
let hitStopTimer = 0;
let saveTimer = 0;
let dofEnabled = false;
let modelMode = 'sprite';
let nearbyInteract = null;
let downedCooldown = 0;

// Input state
const keys = new Set();
let mouseAim = null;
const groundPlane = Plane.FromPositionAndNormal(Vector3.Zero(), Vector3.Up());

function hasSave() {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

function writeSave() {
  if (gamePhase !== 'PLAYING' || !currentZone) return;
  try {
    const payload = story.serialize({
      zoneId: currentZone.id,
      px: player.state.x,
      pz: player.state.z,
      hp: player.state.hp,
      battery: player.state.battery,
      hasCrowbar: player.state.hasCrowbar,
      tod: atmosphere.tod,
      weather: atmosphere.weather,
    });
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota errors */
  }
}

function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function loadZone(zoneId, spawn = null) {
  const builder = ZONE_BUILDERS[zoneId];
  if (!builder) return;

  if (currentZone) {
    enemies.clear();
    currentZone.dispose();
    currentZone = null;
  }

  currentZone = await builder(app, atmosphere);
  atmosphere.setInteriorMode(Boolean(currentZone.isInterior));
  atmosphere.setFirefliesEnabled(Boolean(currentZone.fireflies));
  sound.setAmbience({ isRaining: atmosphere.isRaining, isInterior: Boolean(currentZone.isInterior) });

  const sp = spawn || currentZone.defaultSpawn;
  player.setPosition(sp.x, sp.z);
  companions.resetNear(sp.x, sp.z, Boolean(currentZone.isInterior));
  app.setCameraProfile({
    radius: currentZone.cameraProfile.radius,
    beta: currentZone.cameraProfile.beta,
    resetOrbit: true,
  });
  app.snapCamera(new Vector3(sp.x, 1.0, sp.z));

  enemies.spawnForZone(currentZone);
  story.onZoneEnter(currentZone.id);
}

async function transitionTo(zoneId, spawn = null) {
  if (transitioning) return;
  transitioning = true;
  hud.setFade(true);
  await new Promise((r) => setTimeout(r, 230));
  await loadZone(zoneId, spawn);
  writeSave();
  await new Promise((r) => setTimeout(r, 80));
  hud.setFade(false);
  transitioning = false;
}

const hud = createHud({
  onNewGame: async () => {
    sound.unlock();
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    story.hydrate({ v: 1, clues: {}, looted: {}, inventory: { handheld_radio: 1, snack_bar: 1 }, chapterComplete: false, zoneVisited: { station: true } });
    player.state.hp = 100;
    player.state.stamina = 100;
    player.state.battery = 100;
    player.state.wetness = 0;
    player.state.hasCrowbar = false;
    player.state.flashlightOn = false;
    atmosphere.setTimeOfDay('day');
    atmosphere.setWeather('clear');
    gamePhase = 'INTRO';
    hud.startIntro(async () => {
      await loadZone('station');
      gamePhase = 'PLAYING';
      hud.showGameplay();
      hud.showDialogue('DRIFTER', 'WNCORE Station 01. The lights are still humming, but nobody answered on 88.7 FM. Let’s check the Relay Control Room.', 6.2);
      writeSave();
    });
  },
  onContinue: async () => {
    sound.unlock();
    const s = readSave();
    if (!s) return;
    story.hydrate(s);
    player.state.hp = s.hp ?? 100;
    player.state.battery = s.battery ?? 100;
    player.state.hasCrowbar = Boolean(s.hasCrowbar);
    if (s.tod) atmosphere.setTimeOfDay(s.tod);
    if (s.weather) atmosphere.setWeather(s.weather);
    await loadZone(s.zoneId || 'station', { x: s.px ?? -4.2, z: s.pz ?? -3.5 });
    gamePhase = 'PLAYING';
    hud.showGameplay();
  },
  onShowcase: async () => {
    sound.unlock();
    player.equipCrowbar();
    story.addItem('crowbar', 1);
    story.addItem('first_aid_kit', 2);
    story.addItem('battery_pack', 2);
    player.state.flashlightOn = true;
    atmosphere.setTimeOfDay('night');
    atmosphere.setWeather('rain');
    await loadZone('city', { x: 0, z: 24.5 });
    gamePhase = 'PLAYING';
    hud.showGameplay();
    hud.showBanner('Visual Showcase · Unnamed City · Night Rain · Press M for 3D GLBs', 6.5);
  },
  getModalSnapshot: () => ({
    journal: story.state.journal,
    inventory: story.state.inventory,
    tod: atmosphere.tod,
    weather: atmosphere.weather,
    modelMode,
    dof: dofEnabled,
    muted: sound.isMuted(),
  }),
  onUseItem: (id) => {
    const msg = story.useItem(id, player, sound);
    if (msg) hud.showDialogue('SUPPLY', msg, 3.0);
    writeSave();
  },
  onSetTod: (t) => {
    atmosphere.setTimeOfDay(t);
    writeSave();
  },
  onSetWeather: (w) => {
    atmosphere.setWeather(w);
    sound.setAmbience({ isRaining: atmosphere.isRaining, isInterior: Boolean(currentZone?.isInterior) });
    writeSave();
  },
  onSetModelMode: async (next) => {
    modelMode = next === 'glb' ? 'glb' : 'sprite';
    await Promise.all([companions.setModelMode(modelMode), enemies.setModelMode(modelMode)]);
    hud.showBanner(`Character Mode: ${modelMode === 'glb' ? '3D GLB Models' : '2.5D Pixel Sprites'}`, 2.6);
  },
  onToggleDof: () => {
    dofEnabled = !dofEnabled;
    app.setDofEnabled(dofEnabled);
  },
  onToggleMute: () => {
    sound.setMuted(!sound.isMuted());
  },
  onJumpZone: (zoneId) => transitionTo(zoneId),
});

function interactCtx() {
  return {
    player,
    story,
    sound,
    ui: hud,
    transitionTo,
    save: writeSave,
  };
}

function updateMouseAim(clientX, clientY) {
  const ray = app.scene.createPickingRay(clientX, clientY, null, app.camera);
  const dist = ray.intersectsPlane(groundPlane);
  if (dist !== null) {
    mouseAim = ray.origin.add(ray.direction.scale(dist));
  }
}

window.addEventListener('pointermove', (ev) => {
  if (gamePhase !== 'PLAYING' || hud.isModalOpen()) return;
  updateMouseAim(ev.clientX, ev.clientY);
});

window.addEventListener('pointerdown', (ev) => {
  if (gamePhase !== 'PLAYING' || hud.isModalOpen() || transitioning) return;
  if (ev.target !== canvas) return;
  sound.unlock();
  updateMouseAim(ev.clientX, ev.clientY);
  if (ev.button === 0) {
    player.tryAttack('quick', mouseAim?.x, mouseAim?.z, sound);
  } else if (ev.button === 2) {
    player.tryAttack('heavy', mouseAim?.x, mouseAim?.z, sound);
  }
});

window.addEventListener('contextmenu', (ev) => {
  if (ev.target === canvas) ev.preventDefault();
});

window.addEventListener('keydown', async (ev) => {
  const code = ev.code;
  keys.add(code);

  if (gamePhase === 'INTRO') {
    if (code === 'Space' || code === 'Enter') {
      ev.preventDefault();
      hud.advanceIntro();
    } else if (code === 'Escape') {
      hud.finishIntro();
    }
    return;
  }
  if (gamePhase !== 'PLAYING') return;

  if (code === 'Escape' && hud.isModalOpen()) {
    hud.closeModal();
    return;
  }
  if (code === 'Tab') {
    ev.preventDefault();
    hud.toggleModal('journal');
    return;
  }
  if (code === 'KeyB') {
    hud.toggleModal('bag');
    return;
  }
  if (code === 'KeyO') {
    hud.toggleModal('settings');
    return;
  }
  if (hud.isModalOpen() || transitioning) return;

  sound.unlock();
  if (code === 'KeyF') {
    player.toggleFlashlight(sound);
  } else if (code === 'KeyE' && nearbyInteract) {
    const it = nearbyInteract;
    if (it.once && it._done) return;
    if (it.once) it._done = true;
    await it.action(interactCtx());
  } else if (code === 'Space') {
    ev.preventDefault();
    const ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const iy = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const camYaw = -(app.camera.alpha + Math.PI / 2);
    const rx = ix * Math.cos(camYaw) - iy * Math.sin(camYaw);
    const rz = ix * Math.sin(camYaw) + iy * Math.cos(camYaw);
    player.tryRoll(rx, rz, sound);
  } else if (code === 'KeyJ') {
    player.tryAttack('quick', undefined, undefined, sound);
  } else if (code === 'KeyK') {
    player.tryAttack('heavy', undefined, undefined, sound);
  } else if (code === 'KeyT') {
    const next = atmosphere.cycleTod();
    hud.showBanner(`Time: ${next.toUpperCase()} (${atmosphere.todLabel})`, 2.0);
  } else if (code === 'KeyY') {
    const next = atmosphere.cycleWeather();
    sound.setAmbience({ isRaining: atmosphere.isRaining, isInterior: Boolean(currentZone?.isInterior) });
    hud.showBanner(`Weather: ${next.toUpperCase()}`, 2.0);
  } else if (code === 'KeyM') {
    modelMode = modelMode === 'sprite' ? 'glb' : 'sprite';
    await Promise.all([companions.setModelMode(modelMode), enemies.setModelMode(modelMode)]);
    hud.showBanner(`Character Mode: ${modelMode === 'glb' ? '3D GLB Models' : '2.5D Pixel Sprites'}`, 2.4);
  }
});

window.addEventListener('keyup', (ev) => {
  keys.delete(ev.code);
});

// Expose lightweight debug handle for automated Playwright verification
window.__CYGNUS = {
  getState: () => ({
    phase: gamePhase,
    zoneId: currentZone?.id,
    player: { ...player.state },
    modelMode,
    tod: atmosphere.tod,
    weather: atmosphere.weather,
    clues: story.getClueCount(),
    enemies: enemies.getStats(),
    activeEnemies: enemies.getActiveCount(),
  }),
  jumpZone: (id, sp) => { hud.clearDialogue(); return transitionTo(id, sp); },
  setTod: (t) => atmosphere.setTimeOfDay(t),
  setWeather: (w) => {
    atmosphere.setWeather(w);
    sound.setAmbience({ isRaining: atmosphere.isRaining, isInterior: Boolean(currentZone?.isInterior) });
  },
  setModelMode: async (m) => {
    modelMode = m === 'glb' ? 'glb' : 'sprite';
    await Promise.all([companions.setModelMode(modelMode), enemies.setModelMode(modelMode)]);
  },
  setFlashlight: (on) => { player.state.flashlightOn = Boolean(on); },
  equipCrowbar: () => { player.equipCrowbar(); story.addItem('crowbar', 1); },
  openModal: (tab) => hud.openModal(tab),
  closeModal: () => hud.closeModal(),
  triggerStrike: (heavy = false) => player.tryAttack(heavy ? 'heavy' : 'quick'),
  nudgeOrbit: (d) => app.nudgeOrbit(d),
};

// Initial boot: show Station 01 gently behind title screen
hud.showTitle(hasSave());
loadZone('station').catch((err) => console.error('Initial zone failed:', err));

app.engine.runRenderLoop(() => {
  const dt = Math.min(0.05, app.engine.getDeltaTime() * 0.001);
  timeSec += dt;

  if (gamePhase === 'TITLE') {
    // Gentle scenic orbit of Station 01 behind the title card
    atmosphere.update(dt, new Vector3(0, 1.5, 4));
    currentZone?.update?.(dt, timeSec);
    app.camera.target.set(-1.5, 2.2, 6);
    app.camera.alpha = -Math.PI / 2 + Math.sin(timeSec * 0.18) * 0.25;
    app.scene.render();
    return;
  }

  if (gamePhase === 'PLAYING' && currentZone && !hud.isModalOpen() && !transitioning) {
    if (hitStopTimer > 0) {
      hitStopTimer -= dt;
    } else {
      // Camera orbit keys (Q / Z)
      if (keys.has('KeyQ')) app.nudgeOrbit(-dt * 1.4);
      if (keys.has('KeyZ')) app.nudgeOrbit(dt * 1.4);

      const input = {
        x: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
        y: (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0),
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        crouch: keys.has('KeyC'),
      };

      player.update(dt, {
        input,
        cameraAlpha: app.camera.alpha,
        zone: currentZone,
        isRaining: atmosphere.isRaining,
        aimPoint: mouseAim,
        sound,
        onMeleeStrike: (strike) => {
          const hs = enemies.handlePlayerStrike(strike, app, sound, (msg) => {
            hud.showBanner(msg, 2.4);
          });
          if (hs > 0) hitStopTimer = hs;
        },
      });

      companions.update(dt, player.state, app.camera.alpha, currentZone);

      enemies.update(
        dt,
        player,
        app.camera.alpha,
        currentZone,
        app,
        sound,
        () => story.discoverClue('ghuul_sighting', interactCtx()),
        (name) => hud.showBanner(`${name} spotted you!`, 2.2),
      );

      // Clean downed recovery (never locks screen!)
      if (player.state.hp <= 0 && downedCooldown <= 0) {
        downedCooldown = 2.0;
        hud.showDialogue('SHU', 'Shu pulls you clear of the avenue and drags you back to Station 01.', 4.5);
        transitionTo('station', { x: -4.2, z: -3.5 }).then(() => {
          player.state.hp = 60;
          player.state.stamina = 100;
          downedCooldown = 0;
        });
      }

      // Find nearest interactable
      nearbyInteract = null;
      let bestDist = Infinity;
      for (const it of currentZone.interactables || []) {
        if (it.once && it._done) continue;
        const d = Math.hypot(player.state.x - it.x, player.state.z - it.z);
        if (d < it.radius && d < bestDist) {
          bestDist = d;
          nearbyInteract = it;
        }
      }

      // Periodic autosave ONLY while PLAYING
      saveTimer += dt;
      if (saveTimer >= 15) {
        saveTimer = 0;
        writeSave();
      }
    }

    currentZone.update?.(dt, timeSec);
    atmosphere.update(dt, new Vector3(player.state.x, 1.0, player.state.z));
    app.updateCamera(
      new Vector3(player.state.x + player.state.faceX * 0.9, 1.05, player.state.z + player.state.faceZ * 0.9),
      dt,
    );

    hud.updateHud(dt, {
      zoneName: currentZone.name,
      todLabel: atmosphere.todLabel,
      weather: atmosphere.weather,
      hp: player.state.hp,
      maxHp: player.state.maxHp,
      stamina: player.state.stamina,
      battery: player.state.battery,
      wetness: player.state.wetness,
      hasCrowbar: player.state.hasCrowbar,
      flashlightOn: player.state.flashlightOn,
      modelMode,
      objective: story.getObjective(player.state.hasCrowbar, currentZone.id),
      clueCount: story.getClueCount(),
      enemyCount: enemies.getActiveCount(),
      interactLabel: nearbyInteract?.label || null,
    });
  } else {
    currentZone?.update?.(dt, timeSec);
    atmosphere.update(dt, new Vector3(player.state.x, 1.0, player.state.z));
    hud.updateHud(dt, null);
  }

  app.scene.render();
});
