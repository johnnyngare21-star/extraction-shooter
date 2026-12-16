import { ITEMS } from './items.js';
import { WEAPONS } from './weapons.js';

// Persistent progress in localStorage: credits, stash items, unlocked weapons,
// ammunition and lifetime stats. Versioned key so future changes can migrate.

const KEY = 'deadgrid.save.v1';

export const SHOP = [
  { id: 'shells', label: '8 Shotgun Shells', price: 40, give: (s) => (s.ammo.shells += 8) },
  { id: 'cells', label: '30 Power Cells', price: 60, give: (s) => (s.ammo.cells += 30) },
  { id: 'medkit', label: 'Field Medkit', price: 90, give: (s) => s.items.push('medkit') },
  { id: 'armour', label: 'Armour Plate', price: 120, give: (s) => s.items.push('armour') },
];

function fresh() {
  return {
    version: 1,
    credits: 150,
    items: ['medkit'],
    unlocked: ['pistol'],
    ammo: { shells: 0, cells: 0 },
    stats: { raids: 0, extractions: 0, deaths: 0, kills: 0, bestHaul: 0, earned: 0 },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    if (s.version !== 1) return fresh();
    // Fill any fields added later
    return { ...fresh(), ...s, ammo: { ...fresh().ammo, ...s.ammo }, stats: { ...fresh().stats, ...s.stats } };
  } catch {
    return fresh();
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage full or disabled: progress just won't persist */
  }
}

export function resetSave() {
  const s = fresh();
  writeSave(s);
  return s;
}

export const stash = {
  sell(save, id) {
    const i = save.items.indexOf(id);
    if (i < 0) return;
    save.items.splice(i, 1);
    save.credits += ITEMS[id].value;
    writeSave(save);
  },
  sellValuables(save) {
    const keep = [];
    let total = 0;
    for (const id of save.items) {
      if (ITEMS[id].use) keep.push(id);
      else total += ITEMS[id].value;
    }
    save.items = keep;
    save.credits += total;
    writeSave(save);
    return total;
  },
  buy(save, entry) {
    if (save.credits < entry.price) return false;
    save.credits -= entry.price;
    entry.give(save);
    writeSave(save);
    return true;
  },
  unlock(save, weaponId) {
    const w = WEAPONS[weaponId];
    if (save.unlocked.includes(weaponId) || save.credits < w.price) return false;
    save.credits -= w.price;
    save.unlocked.push(weaponId);
    // A starter supply with a new gun
    if (w.ammo === 'shells') save.ammo.shells += 16;
    if (w.ammo === 'cells') save.ammo.cells += 60;
    writeSave(save);
    return true;
  },
  // Build a raid loadout: all unlocked guns, all ammo, up to 3 medkits and 2 plates
  loadout(save) {
    const items = [];
    let meds = 0, plates = 0;
    const rest = [];
    for (const id of save.items) {
      if (id === 'medkit' && meds < 3) {
        meds++;
        items.push(id);
      } else if (id === 'armour' && plates < 2) plates++;
      else rest.push(id);
    }
    save.items = rest;
    const ammo = { ...save.ammo };
    save.ammo = { shells: 0, cells: 0 };
    writeSave(save);
    return { weapons: [...save.unlocked], ammo, items, armour: plates * 50 };
  },
  // After the raid: survivors bring everything home
  settle(save, result) {
    save.stats.raids++;
    save.stats.kills += result.kills;
    if (result.extracted) {
      save.stats.extractions++;
      save.items.push(...result.items);
      save.ammo.shells += result.ammo.shells;
      save.ammo.cells += result.ammo.cells;
      // Unused armour comes back as plates
      const plates = Math.floor(result.armour / 50);
      for (let i = 0; i < plates; i++) save.items.push('armour');
      save.stats.bestHaul = Math.max(save.stats.bestHaul, result.value);
    } else {
      save.stats.deaths++;
    }
    // Never leave the player with literally nothing to fight with
    if (save.credits < 40 && save.items.length === 0 && save.ammo.shells + save.ammo.cells === 0) {
      save.credits += 60;
      result.charity = true;
    }
    writeSave(save);
  },
};
