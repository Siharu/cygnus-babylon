import { ITEM_DEFS } from '../story/chapter1.js';
import { TOD_ORDER, WEATHER_ORDER } from '../engine/atmosphere.js';

const INTRO_BEATS = [
  { tag: 'WNCORE · 88.7 FM', text: 'Station 01 stopped answering routine checks after an automated carrier loop took over the relay band.' },
  { tag: 'LOG · 3H 12M AGO', text: 'Last voice check: four operators on night shift, last heard heading out toward the Downtown Booster.' },
  { tag: 'CHAPTER 1', text: 'Find out why the station lights are still warm — and follow the signal south through Silvan Forest.' },
];

export function createHud(callbacks) {
  const root = document.createElement('div');
  root.innerHTML = `
    <div class="fade-overlay" id="fadeOverlay"></div>

    <section class="title-screen" id="titleScreen">
      <div class="title-kicker">Cygnus Signal · Babylon.js HD-2D Remake</div>
      <h1>A Different Sky</h1>
      <p class="title-sub">A standalone 3D diorama vertical slice featuring WNCORE Station 01, Relay &amp; Depot cutaway interiors, Silvan Forest, and the Unnamed City.</p>
      <div class="title-actions">
        <button class="btn primary" data-action="new">New Expedition</button>
        <button class="btn" data-action="continue" id="continueBtn" hidden>Continue Save</button>
        <button class="btn" data-action="showcase">Visual Showcase (City Night)</button>
      </div>
      <div class="title-meta">WASD Move · Q/Z Orbit · E Interact · F Light · C Crouch · Space Roll · Click/J/K Combat · M 2D/3D</div>
    </section>

    <section class="intro-screen" id="introScreen" hidden>
      <div class="intro-tag" id="introTag"></div>
      <p class="intro-text" id="introText"></p>
      <div class="intro-hint">CLICK OR PRESS SPACE / ENTER TO CONTINUE · ESC TO SKIP</div>
    </section>

    <div class="hud" id="hud" hidden>
      <div class="hud-card vitals-card">
        <div class="zone-title">
          <span id="zoneName">WNCORE Station 01</span>
          <span id="clockLabel">13:30 · CLEAR</span>
        </div>
        <div class="bar-row"><span>HP</span><div class="bar-track"><div class="bar-fill hp" id="hpBar"></div></div><span id="hpVal">100</span></div>
        <div class="bar-row"><span>STM</span><div class="bar-track"><div class="bar-fill stm" id="stmBar"></div></div><span id="stmVal">100</span></div>
        <div class="bar-row"><span>BAT</span><div class="bar-track"><div class="bar-fill bat" id="batBar"></div></div><span id="batVal">100</span></div>
        <div class="status-pills">
          <span class="pill" id="pillWeapon">Unarmed</span>
          <span class="pill" id="pillLight">Light OFF</span>
          <span class="pill" id="pillMode">2.5D</span>
          <span class="pill warn" id="pillWet" hidden>Wet 0%</span>
        </div>
      </div>

      <div class="hud-card obj-card">
        <div class="obj-label">OBJECTIVE</div>
        <div class="obj-title" id="objTitle">Inspect Relay Room</div>
        <div class="obj-detail" id="objDetail"></div>
        <div class="obj-meta">
          <span id="clueCount">Clues: 0/5</span>
          <span id="enemyCount"></span>
        </div>
      </div>

      <div class="banner" id="banner" hidden></div>

      <div class="interact-pill" id="interactPill" hidden>
        <span class="kbd">E</span>
        <span id="interactText"></span>
      </div>

      <div class="dialogue-bar" id="dialogueBar" hidden>
        <div class="dlg-speaker" id="dlgSpeaker"></div>
        <div class="dlg-text" id="dlgText"></div>
      </div>

      <div class="controls-bar">
        <b>WASD</b> Move · <b>Shift</b> Run · <b>C</b> Crouch · <b>Space</b> Roll<br>
        <b>E</b> Interact · <b>F</b> Light · <b>Q/Z</b> Orbit · <b>LMB/RMB</b> Strike<br>
        <b>Tab</b> Journal · <b>B</b> Bag · <b>O</b> Settings · <b>M</b> 2D/3D
      </div>
    </div>

    <div class="modal-backdrop" id="modalBackdrop" hidden>
      <div class="modal">
        <div class="modal-head">
          <div class="tab-group">
            <button class="tab-btn" data-tab="journal">Field Journal (Tab)</button>
            <button class="tab-btn" data-tab="bag">Field Bag (B)</button>
            <button class="tab-btn" data-tab="settings">Showcase / Settings (O)</button>
          </div>
          <button class="close-btn" id="modalClose">ESC</button>
        </div>
        <div class="modal-body" id="modalBody"></div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const $ = (id) => root.querySelector(`#${id}`);
  const fadeOverlay = $('fadeOverlay');
  const titleScreen = $('titleScreen');
  titleScreen.style.backgroundImage = `linear-gradient(90deg, rgba(8, 11, 16, 0.9) 0%, rgba(8, 11, 16, 0.56) 48%, rgba(8, 11, 16, 0.22) 100%), url('./assets/relay-night.webp')`;

  const introScreen = $('introScreen');
  const hudEl = $('hud');
  const modalBackdrop = $('modalBackdrop');
  const modalBody = $('modalBody');
  const continueBtn = $('continueBtn');

  let activeModal = null;
  let introIdx = 0;
  let introDoneCb = null;
  let dlgTimer = 0;
  let bannerTimer = 0;

  titleScreen.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.dataset.action;
    if (act === 'new') callbacks.onNewGame?.();
    else if (act === 'continue') callbacks.onContinue?.();
    else if (act === 'showcase') callbacks.onShowcase?.();
  });

  function advanceIntro() {
    if (introScreen.hidden) return;
    introIdx++;
    if (introIdx >= INTRO_BEATS.length) {
      finishIntro();
    } else {
      renderIntro();
    }
  }

  function finishIntro() {
    introScreen.hidden = true;
    const cb = introDoneCb;
    introDoneCb = null;
    cb?.();
  }

  function renderIntro() {
    const b = INTRO_BEATS[introIdx];
    $('introTag').textContent = b.tag;
    $('introText').textContent = b.text;
  }

  introScreen.addEventListener('click', advanceIntro);

  root.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.tab));
  });
  $('modalClose').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (ev) => {
    if (ev.target === modalBackdrop) closeModal();
  });

  function setFade(active) {
    fadeOverlay.classList.toggle('active', Boolean(active));
  }

  function showTitle(hasSave) {
    titleScreen.hidden = false;
    introScreen.hidden = true;
    hudEl.hidden = true;
    closeModal();
    continueBtn.hidden = !hasSave;
  }

  function startIntro(onDone) {
    titleScreen.hidden = true;
    hudEl.hidden = true;
    introScreen.hidden = false;
    introIdx = 0;
    introDoneCb = onDone;
    renderIntro();
  }

  function showGameplay() {
    titleScreen.hidden = true;
    introScreen.hidden = true;
    hudEl.hidden = false;
  }

  function showDialogue(speaker, text, seconds = 5.0) {
    $('dlgSpeaker').textContent = speaker;
    $('dlgText').textContent = text;
    $('dialogueBar').hidden = false;
    dlgTimer = seconds;
  }

  function showBanner(text, seconds = 5.0) {
    $('banner').textContent = text;
    $('banner').hidden = false;
    bannerTimer = seconds;
  }

  function renderModalContent(tab) {
    const snap = callbacks.getModalSnapshot?.() || {};
    if (tab === 'journal') {
      const entries = snap.journal || [];
      modalBody.innerHTML = `<div class="journal-grid">${entries
        .map(
          (j) => `
          <article class="polaroid">
            <img src="${j.image}" alt="${j.title}">
            <h4>${j.title}</h4>
            <p>${j.note}</p>
          </article>`,
        )
        .join('')}</div>`;
    } else if (tab === 'bag') {
      const inv = Object.entries(snap.inventory || {});
      if (!inv.length) {
        modalBody.innerHTML = '<p style="color:#a6b0bd">Field bag is empty.</p>';
        return;
      }
      modalBody.innerHTML = `<div class="bag-grid">${inv
        .map(([id, qty]) => {
          const def = ITEM_DEFS[id];
          if (!def) return '';
          return `
            <div class="bag-item">
              <img src="${def.icon}" alt="${def.name}">
              <div>
                <h4>${def.name} <span style="color:#eab354;font-family:var(--mono);font-size:11px">×${qty}</span></h4>
                <p>${def.desc}</p>
                ${def.usable ? `<button class="mini-btn" data-use="${id}">Use</button>` : ''}
              </div>
            </div>`;
        })
        .join('')}</div>`;
      modalBody.querySelectorAll('[data-use]').forEach((b) => {
        b.addEventListener('click', () => {
          callbacks.onUseItem?.(b.dataset.use);
          renderModalContent('bag');
        });
      });
    } else if (tab === 'settings') {
      modalBody.innerHTML = `
        <div class="set-grid">
          <div class="set-group">
            <h4>Time of Day (T)</h4>
            <div class="chip-row">
              ${TOD_ORDER.map((t) => `<button class="chip ${snap.tod === t ? 'active' : ''}" data-tod="${t}">${t.toUpperCase()}</button>`).join('')}
            </div>
          </div>
          <div class="set-group">
            <h4>Weather (Y)</h4>
            <div class="chip-row">
              ${WEATHER_ORDER.map((w) => `<button class="chip ${snap.weather === w ? 'active' : ''}" data-wx="${w}">${w.toUpperCase()}</button>`).join('')}
            </div>
          </div>
          <div class="set-group">
            <h4>Visuals &amp; Audio</h4>
            <div class="chip-row">
              <button class="chip ${snap.modelMode === 'sprite' ? 'active' : ''}" data-mode="sprite">2.5D Sprites</button>
              <button class="chip ${snap.modelMode === 'glb' ? 'active' : ''}" data-mode="glb">3D GLB Models</button>
              <button class="chip ${snap.dof ? 'active' : ''}" data-dof="toggle">DoF: ${snap.dof ? 'ON' : 'OFF'}</button>
              <button class="chip ${snap.muted ? '' : 'active'}" data-mute="toggle">Audio: ${snap.muted ? 'OFF' : 'ON'}</button>
            </div>
          </div>
          <div class="set-group">
            <h4>Zone Quick-Jump (Showcase)</h4>
            <div class="chip-row">
              <button class="chip" data-jump="station">Station 01</button>
              <button class="chip" data-jump="relay_interior">Relay Room</button>
              <button class="chip" data-jump="depot_interior">Depot</button>
              <button class="chip" data-jump="cottage_interior">Cottage</button>
              <button class="chip" data-jump="silvan">Silvan</button>
              <button class="chip" data-jump="city">City ("???")</button>
            </div>
          </div>
        </div>`;

      modalBody.querySelectorAll('[data-tod]').forEach((b) =>
        b.addEventListener('click', () => {
          callbacks.onSetTod?.(b.dataset.tod);
          renderModalContent('settings');
        }),
      );
      modalBody.querySelectorAll('[data-wx]').forEach((b) =>
        b.addEventListener('click', () => {
          callbacks.onSetWeather?.(b.dataset.wx);
          renderModalContent('settings');
        }),
      );
      modalBody.querySelectorAll('[data-mode]').forEach((b) =>
        b.addEventListener('click', async () => {
          await callbacks.onSetModelMode?.(b.dataset.mode);
          renderModalContent('settings');
        }),
      );
      modalBody.querySelector('[data-dof]')?.addEventListener('click', () => {
        callbacks.onToggleDof?.();
        renderModalContent('settings');
      });
      modalBody.querySelector('[data-mute]')?.addEventListener('click', () => {
        callbacks.onToggleMute?.();
        renderModalContent('settings');
      });
      modalBody.querySelectorAll('[data-jump]').forEach((b) =>
        b.addEventListener('click', () => {
          closeModal();
          callbacks.onJumpZone?.(b.dataset.jump);
        }),
      );
    }
  }

  function openModal(tab) {
    activeModal = tab;
    modalBackdrop.hidden = false;
    root.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    renderModalContent(tab);
  }

  function toggleModal(tab) {
    if (activeModal === tab) closeModal();
    else openModal(tab);
  }

  function closeModal() {
    activeModal = null;
    modalBackdrop.hidden = true;
  }

  function updateHud(dt, info) {
    if (dlgTimer > 0) {
      dlgTimer -= dt;
      if (dlgTimer <= 0) $('dialogueBar').hidden = true;
    }
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) $('banner').hidden = true;
    }
    if (!info) return;

    $('zoneName').textContent = info.zoneName;
    $('clockLabel').textContent = `${info.todLabel} · ${info.weather.toUpperCase()}`;

    $('hpBar').style.width = `${Math.max(0, Math.min(100, (info.hp / info.maxHp) * 100))}%`;
    $('hpVal').textContent = Math.round(info.hp);
    $('stmBar').style.width = `${Math.max(0, Math.min(100, info.stamina))}%`;
    $('stmVal').textContent = Math.round(info.stamina);
    $('batBar').style.width = `${Math.max(0, Math.min(100, info.battery))}%`;
    $('batVal').textContent = Math.round(info.battery);

    $('pillWeapon').textContent = info.hasCrowbar ? 'Crowbar' : 'Unarmed';
    $('pillWeapon').className = `pill ${info.hasCrowbar ? 'on' : ''}`;
    $('pillLight').textContent = info.flashlightOn ? 'Light ON' : 'Light OFF';
    $('pillLight').className = `pill ${info.flashlightOn ? 'on' : ''}`;
    $('pillMode').textContent = info.modelMode === 'glb' ? '3D GLB' : '2.5D';
    $('pillMode').className = `pill ${info.modelMode === 'glb' ? 'on' : ''}`;

    const wetEl = $('pillWet');
    if (info.wetness > 5) {
      wetEl.hidden = false;
      wetEl.textContent = `Wet ${Math.round(info.wetness)}%`;
    } else {
      wetEl.hidden = true;
    }

    $('objTitle').textContent = info.objective.title;
    $('objDetail').textContent = info.objective.detail;
    $('clueCount').textContent = `Clues: ${info.clueCount}/5`;
    $('enemyCount').textContent = info.enemyCount > 0 ? `Husks: ${info.enemyCount}` : '';

    const ip = $('interactPill');
    if (info.interactLabel) {
      ip.hidden = false;
      $('interactText').textContent = info.interactLabel;
    } else {
      ip.hidden = true;
    }
  }

  function clearDialogue() {
    dlgTimer = 0;
    $('dialogueBar').hidden = true;
  }

  return {
    setFade,
    showTitle,
    startIntro,
    advanceIntro,
    finishIntro,
    isIntroOpen: () => !introScreen.hidden,
    showGameplay,
    showDialogue,
    clearDialogue,
    showBanner,
    openModal,
    toggleModal,
    closeModal,
    isModalOpen: () => Boolean(activeModal),
    updateHud,
  };
}
