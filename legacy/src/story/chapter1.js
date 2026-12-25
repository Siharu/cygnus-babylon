export const SAVE_KEY = 'cygnus_babylon_save_v1';

export const ITEM_DEFS = {
  crowbar: {
    name: 'Heavy Crowbar',
    icon: './assets/props/crowbar.png',
    desc: 'Worn depot prybar. Fast swings and heavy stagger strikes.',
    usable: false,
  },
  first_aid_kit: {
    name: 'First Aid Kit',
    icon: './assets/props/first_aid_kit.png',
    desc: 'Restores +55 HP.',
    usable: true,
    use(player) {
      player.heal(55);
      return 'Patched up (+55 HP).';
    },
  },
  battery_pack: {
    name: 'Battery Pack',
    icon: './assets/props/battery_pack.png',
    desc: 'Recharges flashlight +60%.',
    usable: true,
    use(player) {
      player.recharge(60);
      return 'Flashlight recharged (+60%).';
    },
  },
  snack_bar: {
    name: 'Ration Bar',
    icon: './assets/props/snack_bar.png',
    desc: 'Restores +20 HP and full stamina.',
    usable: true,
    use(player) {
      player.heal(20);
      player.restoreStamina(100);
      return 'Ate a ration bar (+20 HP, full stamina).';
    },
  },
  water_bottle: {
    name: 'Water Bottle',
    icon: './assets/props/water_bottle.png',
    desc: 'Restores +15 HP and full stamina.',
    usable: true,
    use(player) {
      player.heal(15);
      player.restoreStamina(100);
      return 'Drank water (+15 HP, full stamina).';
    },
  },
  handheld_radio: {
    name: '88.7 FM Receiver',
    icon: './assets/props/handheld_radio.png',
    desc: 'Tuned to WNCORE carrier frequency. Faint repeating static.',
    usable: false,
  },
};

export const CLUE_DEFS = {
  clue_gate: {
    title: 'Checkpoint Gate Log & Lanyard',
    speaker: 'FIELD LOG',
    text: 'Four muddy boot prints lead south past the raised barrier. A clipped operator lanyard hangs on the fence wire — someone rushed toward Silvan Trail.',
    journalId: 'station',
    polaroid: './assets/journal/station.png',
    note: 'Mud tracks past the raised gate point south into Silvan Forest.',
  },
  clue_radio: {
    title: '88.7 FM Radio Console',
    speaker: '88.7 FM LOG',
    text: 'Last voice check: 3 hours 12 minutes ago. "—carrier drift on the Downtown Booster, going to reset—" Then nothing but the automated loop.',
    journalId: 'relay',
    polaroid: './assets/journal/relay.png',
    note: 'Last voice check 3h 12m ago. Automated loop originates from the Downtown Booster.',
  },
  clue_mugs: {
    title: 'Briefing Table Mugs',
    speaker: 'DRIFTER',
    text: 'Two tin mugs are still faintly warm beside the milk carton. Whoever brewed this left well after the radio cut out.',
    journalId: 'relay',
    polaroid: './assets/journal/relay.png',
    note: 'Mugs still lukewarm — they did not vanish when the radio went dead.',
  },
  item_crowbar: {
    title: 'Heavy Crowbar Acquired',
    speaker: 'DEPOT',
    text: 'Grabbed a solid steel crowbar from the workbench. Left-click / J for quick swing, Right-click / K for heavy stagger, Crouch + strike for 2× ambush.',
    reward: { crowbar: 1 },
  },
  clue_ledger: {
    title: 'Shift Maintenance Ledger',
    speaker: 'LEDGER ENTRY',
    text: '"Booster relay trip — 4-person crew taking utility road south through Silvan into ??? sector. Carry spare cells."',
    note: 'Four-person crew departed south into the Unnamed City.',
  },
  clue_fieldkit: {
    title: 'Dropped Operator Field Kit',
    speaker: 'DRIFTER',
    text: 'An open field kit sits half-hidden by ferns. Inside: an operator badge, a scratched tape reel, and an untouched first-aid pack.',
    reward: { first_aid_kit: 1 },
    journalId: 'silvan',
    polaroid: './assets/journal/silvan.png',
    note: 'Operator field kit abandoned mid-trail. Badge matches the night shift roster.',
  },
  ghuul_sighting: {
    title: 'Unknown Silhouette (East Alley)',
    speaker: 'SHU',
    text: 'Shu drops low and whines softly. Under the flickering alley lamp, something tall stands completely motionless — then slips into the fog before you can close in.',
    journalId: 'sighting',
    polaroid: './assets/journal/sighting.png',
    note: 'Ghuul Specimen B observed at a distance near the east cross-street alley.',
  },
  booster_tape: {
    title: '88.7 FM Black-Box Tape',
    speaker: 'CHAPTER 1 COMPLETE',
    text: 'You pull the warm cassette reel from the Downtown Booster. The automated loop stops — replaced by a faint live voice repeating your callsign from further down the coast.',
    journalId: 'city',
    polaroid: './assets/journal/city.png',
    note: 'Recovered the 88.7 FM black-box tape. Chapter 1 vertical slice complete.',
    completesChapter: true,
  },
};

const CRATE_REWARDS = {
  station_helipad: { battery_pack: 1, snack_bar: 1, label: 'Found Battery Pack and Ration Bar.' },
  relay_medkit: { first_aid_kit: 1, label: 'Found First Aid Kit.' },
  depot_supplies: { battery_pack: 1, water_bottle: 1, label: 'Found Battery Pack and Water Bottle.' },
};

export function createStoryState() {
  const state = {
    clues: {},
    looted: {},
    inventory: { handheld_radio: 1, snack_bar: 1 },
    journal: [
      {
        id: 'station',
        title: 'WNCORE Station 01',
        image: './assets/journal/station.png',
        note: 'Arrived on 88.7 FM carrier check. All four operators missing; station lights still hum.',
      },
    ],
    chapterComplete: false,
    zoneVisited: { station: true },
  };

  function addItem(id, qty = 1) {
    state.inventory[id] = (state.inventory[id] || 0) + qty;
  }

  function unlockJournal(id, title, image, note) {
    const existing = state.journal.find((j) => j.id === id);
    if (existing) {
      if (note && !existing.note.includes(note)) existing.note += ' ' + note;
      return;
    }
    state.journal.push({ id, title, image, note });
  }

  function onZoneEnter(zoneId) {
    state.zoneVisited[zoneId] = true;
    if (zoneId === 'relay_interior') {
      unlockJournal('relay', 'Relay Control Room', './assets/journal/relay.png', 'Power is still running. Screens flicker with the 88.7 FM carrier loop.');
    } else if (zoneId === 'silvan') {
      unlockJournal('silvan', 'Silvan Forest Trail', './assets/journal/silvan.png', 'A damp forest road south of the checkpoint gate.');
    } else if (zoneId === 'city') {
      unlockJournal('city', 'Unnamed City ("???")', './assets/journal/city.png', 'Signage scraped bare. Husks patrol beneath broken streetlamps.');
    }
  }

  function discoverClue(id, ctx) {
    const def = CLUE_DEFS[id];
    if (!def) return;
    const isNew = !state.clues[id];
    state.clues[id] = true;

    if (isNew && def.reward) {
      for (const [k, v] of Object.entries(def.reward)) addItem(k, v);
    }
    if (def.polaroid && def.journalId) {
      unlockJournal(def.journalId, def.title, def.polaroid, def.note || '');
    }
    if (def.completesChapter) {
      state.chapterComplete = true;
    }
    ctx?.sound?.playSfx?.(def.completesChapter ? 'chime_big' : 'chime');
    ctx?.ui?.showDialogue?.(def.speaker, def.text, def.completesChapter ? 8.5 : 5.6);
    if (def.completesChapter) {
      ctx?.ui?.showBanner?.('Chapter 1 Complete — Free Exploration Unlocked');
    }
    ctx?.save?.();
  }

  function lootCrate(crateId, ctx) {
    if (state.looted[crateId]) return;
    const rw = CRATE_REWARDS[crateId];
    if (!rw) return;
    state.looted[crateId] = true;
    for (const [k, v] of Object.entries(rw)) {
      if (k === 'label') continue;
      addItem(k, v);
    }
    ctx?.sound?.playSfx?.('chime');
    ctx?.ui?.showDialogue?.('SUPPLY', rw.label, 3.8);
    ctx?.save?.();
  }

  function useItem(itemId, player, sound) {
    const qty = state.inventory[itemId] || 0;
    const def = ITEM_DEFS[itemId];
    if (qty <= 0 || !def?.usable) return null;
    state.inventory[itemId] = qty - 1;
    if (state.inventory[itemId] <= 0) delete state.inventory[itemId];
    const msg = def.use(player);
    sound?.playSfx?.('chime');
    return msg;
  }

  function getObjective(hasCrowbar, zoneId) {
    if (state.chapterComplete) {
      return { title: 'Expedition Debrief', detail: '88.7 FM black-box tape recovered. Explore freely or return to Station 01.' };
    }
    if (!state.clues.clue_radio || !state.clues.clue_mugs) {
      return { title: 'Inspect Relay Room', detail: 'Enter WNCORE Relay Control Room and check the 88.7 FM console and briefing table.' };
    }
    if (!hasCrowbar) {
      return { title: 'Gear Up at Depot', detail: 'Enter the Maintenance Depot east of the yard and take the Heavy Crowbar.' };
    }
    if (zoneId !== 'city') {
      return { title: 'Follow the Carrier South', detail: 'Take the south checkpoint road through Silvan Forest to the Unnamed City.' };
    }
    return { title: 'Recover Booster Tape', detail: 'Reach the glowing 88.7 FM Signal Booster at the southern avenue plaza.' };
  }

  function getClueCount() {
    const tracked = ['clue_gate', 'clue_radio', 'clue_mugs', 'clue_ledger', 'clue_fieldkit'];
    return tracked.filter((k) => state.clues[k]).length;
  }

  function serialize(extra = {}) {
    return {
      v: 1,
      clues: state.clues,
      looted: state.looted,
      inventory: state.inventory,
      journal: state.journal,
      chapterComplete: state.chapterComplete,
      zoneVisited: state.zoneVisited,
      ...extra,
    };
  }

  function hydrate(data) {
    if (!data || data.v !== 1) return false;
    state.clues = data.clues || {};
    state.looted = data.looted || {};
    state.inventory = data.inventory || { handheld_radio: 1 };
    if (Array.isArray(data.journal) && data.journal.length) state.journal = data.journal;
    state.chapterComplete = Boolean(data.chapterComplete);
    state.zoneVisited = data.zoneVisited || { station: true };
    return true;
  }

  return {
    state,
    addItem,
    onZoneEnter,
    discoverClue,
    lootCrate,
    useItem,
    getObjective,
    getClueCount,
    serialize,
    hydrate,
  };
}
