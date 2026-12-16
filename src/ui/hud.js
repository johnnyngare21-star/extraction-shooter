import * as THREE from 'three';
import { ITEMS } from '../game/items.js';

// In-raid HUD: vitals, weapon, pack, interaction prompt, extraction marker,
// toasts, damage vignette and an optional FPS counter. Plain DOM over the canvas.

const el = (tag, cls, parent, html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
};

const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function createHud(root) {
  root.innerHTML = '';
  const vignette = el('div', 'damage-vignette', root);

  const bl = el('div', 'hud-bl', root);
  el('div', 'label', bl, 'Condition');
  const hpBar = el('div', 'bar hp', bl);
  const hpFill = el('i', '', hpBar);
  el('div', 'label', bl, 'Armour');
  const arBar = el('div', 'bar ar', bl);
  const arFill = el('i', '', arBar);
  el('div', 'label', bl, 'Stamina');
  const stBar = el('div', 'bar st', bl);
  const stFill = el('i', '', stBar);
  const medTxt = el('div', 'small', bl);

  const br = el('div', 'hud-br', root);
  const wName = el('div', 'weapon-name', br);
  const ammoTxt = el('div', 'big', br);
  const ammoSub = el('div', 'small', br);
  const slots = el('div', 'slots', br);

  const tl = el('div', 'hud-tl', root);
  const packTxt = el('div', '', tl);
  const packSub = el('div', 'small', tl);

  const tc = el('div', 'hud-tc', root);
  const timerTxt = el('div', 'big', tc);
  const exTxt = el('div', 'small', tc);

  const prompt = el('div', 'prompt', root);
  const promptTxt = el('div', '', prompt);
  const promptBar = el('div', 'bar', prompt);
  const promptFill = el('i', '', promptBar);

  const banner = el('div', 'extract-banner', root);
  const marker = el('div', 'marker', root);
  const markerInner = el('b', '', marker);
  const toasts = el('div', 'toast-wrap', root);
  const inv = el('div', 'inv panel', root);
  const fps = el('div', 'fps', root);
  inv.style.display = 'none';
  fps.style.display = 'none';

  let fpsAcc = 0, fpsN = 0, fpsShow = false;
  const v = new THREE.Vector3();
  let slowT = 0;

  return {
    toast(text) {
      const t = el('div', 'toast', toasts, text);
      setTimeout(() => t.remove(), 3500);
      while (toasts.children.length > 6) toasts.firstChild.remove();
    },
    toggleFps() {
      fpsShow = !fpsShow;
      fps.style.display = fpsShow ? 'block' : 'none';
    },
    update(state, dt, camera) {
      const { player, arsenal, backpack, loot, extraction, raidTime, medkitT } = state;
      // Bars every frame
      hpFill.style.width = `${(player.hp / player.maxHp) * 100}%`;
      arFill.style.width = `${player.armour}%`;
      stFill.style.width = `${player.stamina}%`;
      vignette.style.opacity = Math.min(1, player.hurtFlash + (player.hp < 30 ? 0.35 + Math.sin(performance.now() / 250) * 0.1 : 0));

      // Interaction prompt
      const f = loot.focus;
      if (medkitT > 0) {
        prompt.style.display = 'block';
        promptTxt.textContent = 'Patching up…';
        promptBar.style.display = 'block';
        promptFill.style.width = `${(1 - medkitT / 1.4) * 100}%`;
      } else if (f) {
        prompt.style.display = 'block';
        promptTxt.innerHTML = `<b style="color:var(--amber)">[E]</b> ${f.label}`;
        promptBar.style.display = f.time ? 'block' : 'none';
        promptFill.style.width = `${loot.progress * 100}%`;
      } else prompt.style.display = 'none';

      // Extraction marker: clamp to screen edge when off-screen.
      // Once extracted, both marker and countdown banner go: the results screen takes over.
      if (extraction?.active && !extraction.done) {
        const ex = extraction.active;
        v.set(ex.x, 1, ex.z).project(camera);
        let sx = (v.x * 0.5 + 0.5) * window.innerWidth;
        let sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
        const behind = v.z > 1;
        // Keep the marker inside a safe area clear of the corner panels
        const mx = Math.min(240, window.innerWidth * 0.22), mt = 110, mb = Math.min(200, window.innerHeight * 0.26);
        const off = behind || sx < mx || sx > window.innerWidth - mx || sy < mt || sy > window.innerHeight - mb;
        sx = Math.min(window.innerWidth - mx, Math.max(mx, sx));
        sy = Math.min(window.innerHeight - mb, Math.max(mt, sy));
        marker.style.display = 'block';
        marker.style.left = `${sx}px`;
        marker.style.top = `${sy}px`;
        const d = Math.hypot(ex.x - player.pos.x, ex.z - player.pos.z);
        markerInner.innerHTML = off ? `▲ EXFIL ${Math.round(d)}m` : `◆ ${ex.name.toUpperCase()}`;
        markerInner.style.transform = 'translate(-50%,-50%)';
        banner.innerHTML = extraction.countdown != null
          ? `EXTRACTING<br><span style="font-size:42px">${extraction.countdown.toFixed(1)}</span>`
          : '';
      } else {
        marker.style.display = 'none';
        banner.innerHTML = '';
      }

      // FPS
      fpsAcc += dt;
      fpsN++;
      if (fpsAcc > 0.5) {
        fps.textContent = `${Math.round(fpsN / fpsAcc)} fps`;
        fpsAcc = 0;
        fpsN = 0;
      }

      // Text at ~10 Hz
      slowT -= dt;
      if (slowT > 0) return;
      slowT = 0.1;
      const meds = backpack.count('medkit');
      medTxt.innerHTML = `<b style="color:var(--amber)">[Q]</b> Medkit ×${meds}`;
      const s = arsenal.current;
      wName.textContent = s.def.name;
      const res = arsenal.reserve(s);
      ammoTxt.textContent = s.reloading > 0 ? 'RELOADING' : `${s.mag} / ${res === Infinity ? '∞' : res}`;
      ammoTxt.style.fontSize = s.reloading > 0 ? '18px' : '';
      ammoSub.textContent = s.mag === 0 && res === 0 ? 'Out of ammunition' : '';
      slots.innerHTML = arsenal.slots
        .map((sl, i) => `<span class="${i === arsenal.index ? 'on' : ''} ${sl ? '' : 'locked'}">${i + 1}</span>`)
        .join('');

      packTxt.innerHTML = `<span class="label">Pack</span> ${backpack.weight()} / ${backpack.capacity} kg`;
      packSub.textContent = `Haul worth ${backpack.value()} cr`;

      timerTxt.textContent = fmtTime(raidTime);
      timerTxt.style.color = raidTime < 60 ? 'var(--danger)' : '';
      exTxt.textContent = extraction?.active ? `Exfil: ${extraction.active.name}` : '';

      if (state.showInventory) {
        inv.style.display = 'block';
        const counts = {};
        for (const id of backpack.items) counts[id] = (counts[id] ?? 0) + 1;
        const ids = Object.keys(counts);
        inv.innerHTML = `<h3 style="margin-top:0">Backpack — ${backpack.weight()}/${backpack.capacity} kg</h3>` +
          (ids.length
            ? `<div class="items">${ids.map((id) => `<div class="item ${ITEMS[id].rare ? 'rare' : ''}">${ITEMS[id].name} ×${counts[id]}<span class="v">${ITEMS[id].value * counts[id]}</span></div>`).join('')}</div>`
            : '<div class="empty">Empty</div>') +
          `<h3>Ammunition</h3><div class="small">Shells ${player.ammo.shells} · Power cells ${player.ammo.cells}</div>`;
      } else inv.style.display = 'none';
    },
    destroy() {
      root.innerHTML = '';
    },
  };
}
