import { ITEMS } from '../game/items.js';
import { WEAPONS, WEAPON_ORDER } from '../game/weapons.js';
import { SHOP, stash } from '../game/stash.js';

// Menu screens rendered as DOM into #ui. All UI copy in British English.

const ui = () => document.getElementById('ui');

function screen(html, dim = false) {
  const root = ui();
  root.innerHTML = `<div class="screen ${dim ? 'dim' : ''}">${html}</div>`;
  return root.firstElementChild;
}

export function clearMenus() {
  ui().innerHTML = '';
}

const KEYS = `
  <div class="keys">
    <b>W A S D</b> move &nbsp; <b>Shift</b> sprint &nbsp; <b>Mouse</b> aim &nbsp; <b>Left click</b> fire<br>
    <b>R</b> reload &nbsp; <b>1 2 3</b> / <b>wheel</b> switch weapon &nbsp; <b>E</b> search / pick up (hold for containers)<br>
    <b>Q</b> use medkit &nbsp; <b>Tab</b> backpack &nbsp; <b>Esc</b> pause &nbsp; <b>M</b> mute &nbsp; <b>F3</b> frame counter
  </div>`;

// Opens in a new tab so the game stays where it is.
const KOFI = `
  <a class="kofi" href="https://ko-fi.com/johnny48641" target="_blank" rel="noopener">
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <path d="M2 5h9v5a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3zM11 6h1.5a1.75 1.75 0 0 1 0 3.5H11M5 1v2M8 1v2"/>
    </svg>
    Support on Ko-fi
  </a>`;

export function showTitle({ onPlay, onReset }) {
  const s = screen(`
    <div class="panel" style="text-align:center">
      <h1>DEAD GRID</h1>
      <div class="tagline">SCAVENGE · SURVIVE · GET OUT</div>
      <p class="small" style="max-width:460px;margin:0 auto 22px">
        The city went dark years ago, but the maintenance robots never stopped patrolling.
        Drop in, strip what you can, and reach the exfil flare before the grid scraps you.
      </p>
      <button class="primary" data-a="play">Enter the hideout</button>
      <button data-a="reset">Wipe progress</button>
      ${KEYS}
    </div>`);
  s.querySelector('[data-a=play]').onclick = onPlay;
  s.querySelector('[data-a=reset]').onclick = () => {
    if (confirm('Wipe all progress, credits and stash? This cannot be undone.')) onReset();
  };
}

export function showHideout({ save, maps, selectedMap, onSelectMap, onDeploy, onBack, refresh }) {
  const counts = {};
  for (const id of save.items) counts[id] = (counts[id] ?? 0) + 1;
  const ids = Object.keys(counts).sort((a, b) => ITEMS[b].value - ITEMS[a].value);
  const meds = Math.min(3, counts.medkit ?? 0);
  const plates = Math.min(2, counts.armour ?? 0);
  const st = save.stats;

  const s = screen(`
    <div class="panel" style="width:min(940px,94vw);max-height:92vh;overflow:auto">
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap">
        <h2>THE HIDEOUT</h2>
        <div><span class="label">Credits</span> <span class="big">${save.credits}</span> <span class="small">cr</span></div>
      </div>
      <div class="row">
        <div class="col">
          <h3>Stash</h3>
          ${ids.length ? `<div class="items">${ids.map((id) => `
            <div class="item ${ITEMS[id].rare ? 'rare' : ''}">${ITEMS[id].name} ×${counts[id]}<span class="v">${ITEMS[id].value}</span>
              ${ITEMS[id].use ? '' : `<br><button data-sell="${id}" style="padding:2px 8px;font-size:11px;margin:4px 0 0">Sell one</button>`}
            </div>`).join('')}</div>` : '<div class="empty">Nothing stashed. Go and find something.</div>'}
          <div style="margin-top:10px"><button data-a="sellall" ${ids.some((id) => !ITEMS[id].use) ? '' : 'disabled'}>Sell all salvage</button></div>
          <h3>Ammunition</h3>
          <div class="small">Shotgun shells: ${save.ammo.shells} &nbsp;·&nbsp; Power cells: ${save.ammo.cells}</div>
          <h3>Record</h3>
          <div class="small">Raids ${st.raids} · Extracted ${st.extractions} · Lost ${st.deaths} · Robots scrapped ${st.kills} · Best haul ${st.bestHaul} cr</div>
        </div>
        <div class="col">
          <h3>Armoury</h3>
          ${WEAPON_ORDER.map((id) => {
            const w = WEAPONS[id];
            const owned = save.unlocked.includes(id);
            return `<div class="card"><div class="t">${w.name} ${owned ? '<span class="small">— owned</span>' : ''}</div>
              <div class="d">${w.blurb}</div>
              ${owned ? '' : `<button data-unlock="${id}" ${save.credits < w.price ? 'disabled' : ''} style="margin-top:6px">Buy · ${w.price} cr</button>`}
            </div>`;
          }).join('')}
          <h3>Trader</h3>
          ${SHOP.map((e, i) => `<button data-buy="${i}" ${save.credits < e.price ? 'disabled' : ''}>${e.label} · ${e.price}</button>`).join('')}
        </div>
      </div>
      <h3>Deployment</h3>
      <div>${maps.map((m) => `<button data-map="${m.id}" class="${m.id === selectedMap ? 'sel' : ''}">${m.name}</button>`).join('')}</div>
      <div class="small" style="margin:6px 0 12px">${maps.find((m) => m.id === selectedMap).blurb}</div>
      <div class="small">Kit: ${save.unlocked.map((id) => WEAPONS[id].name).join(', ')} · ${meds} medkit${meds === 1 ? '' : 's'} · ${plates} armour plate${plates === 1 ? '' : 's'} fitted.
        <br>Anything you carry in is lost if you don't make it out.</div>
      <div style="margin-top:14px">
        <button class="primary" data-a="deploy">Deploy</button>
        <button data-a="back">Back</button>
      </div>
    </div>`);

  s.querySelectorAll('[data-sell]').forEach((b) => (b.onclick = () => { stash.sell(save, b.dataset.sell); refresh(); }));
  s.querySelector('[data-a=sellall]').onclick = () => { stash.sellValuables(save); refresh(); };
  s.querySelectorAll('[data-unlock]').forEach((b) => (b.onclick = () => { stash.unlock(save, b.dataset.unlock); refresh(); }));
  s.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { stash.buy(save, SHOP[+b.dataset.buy]); refresh(); }));
  s.querySelectorAll('[data-map]').forEach((b) => (b.onclick = () => onSelectMap(b.dataset.map)));
  s.querySelector('[data-a=deploy]').onclick = onDeploy;
  s.querySelector('[data-a=back]').onclick = onBack;
}

export function showPause({ onResume, onAbandon }) {
  const s = screen(`
    <div class="panel" style="text-align:center">
      <h2>PAUSED</h2>
      <button class="primary" data-a="resume">Resume</button>
      <button data-a="abandon">Abandon raid</button>
      <div class="small" style="margin-top:10px">Abandoning ends the raid: you lose what you carried.</div>
      ${KEYS}
    </div>`, true);
  s.querySelector('[data-a=resume]').onclick = onResume;
  s.querySelector('[data-a=abandon]').onclick = () => {
    if (confirm('Abandon the raid? Everything you carried will be lost.')) onAbandon();
  };
}

export function showResult({ result, onContinue }) {
  const title = result.extracted ? 'EXTRACTED' : result.reason === 'time' ? 'MISSING IN ACTION' : result.reason === 'abandon' ? 'ABANDONED' : 'KILLED IN ACTION';
  const sub = result.extracted
    ? 'You made it out. Everything you carried is in your stash.'
    : result.reason === 'time'
      ? 'The grid sealed before you reached the flare. Your kit is gone.'
      : result.reason === 'abandon'
        ? 'You walked away from the raid. Everything you carried stays in the city.'
        : 'The robots will strip what you carried. Your kit is gone.';
  const counts = {};
  for (const id of result.items) counts[id] = (counts[id] ?? 0) + 1;
  const ids = Object.keys(counts);
  const mins = Math.floor(result.time / 60), secs = Math.floor(result.time % 60);
  const s = screen(`
    <div class="panel" style="text-align:center;min-width:min(520px,92vw)">
      <h1 style="font-size:40px;color:${result.extracted ? 'var(--amber)' : 'var(--danger)'}">${title}</h1>
      <div class="small" style="margin-bottom:16px">${sub}</div>
      <div class="small">Time in raid ${mins}:${String(secs).padStart(2, '0')} · Robots scrapped ${result.kills} · Containers searched ${result.searched}</div>
      <h3>${result.extracted ? 'Secured' : 'Lost'} — ${result.value} cr</h3>
      ${ids.length ? `<div class="items" style="justify-content:center">${ids.map((id) => `<div class="item ${ITEMS[id].rare ? 'rare' : ''}">${ITEMS[id].name} ×${counts[id]}<span class="v">${ITEMS[id].value * counts[id]}</span></div>`).join('')}</div>` : '<div class="empty">Empty-handed.</div>'}
      ${result.charity ? '<div class="small" style="margin-top:12px">A fellow scavenger slipped you 60 cr to get back on your feet.</div>' : ''}
      <div style="margin-top:20px"><button class="primary" data-a="go">Return to the hideout</button></div>
    </div>
    ${KOFI}`, true);
  s.classList.add('result');
  s.querySelector('[data-a=go]').onclick = onContinue;
}

export function showLoading(text = 'Dropping in…') {
  screen(`<div class="loading">${text}</div>`, true);
}
