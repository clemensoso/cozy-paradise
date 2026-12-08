import './style.css';
import { room } from './data/room';
import { computeConflicts, footprint } from './geometry';
import { catalog, Store } from './state';
import type { Settings } from './types';
import { createPlan2D } from './view2d';
import { createView3D } from './view3d';

const store = new Store();
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

createPlan2D($('#plan'), store);
createView3D($('#view3d'), $('#views'), store);

// --- toggles
type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
const toggleDefs: { key: BoolKey; label: string; title: string }[] = [
  { key: 'snap', label: 'Raster', title: 'Möbel rasten am Raster und an Kanten ein' },
  { key: 'collideWalls', label: 'Wände', title: 'Möbel können nicht durch Wände oder Heizungen geschoben werden' },
  { key: 'collideFurniture', label: 'Möbel', title: 'Möbel können sich nicht überlappen' },
  { key: 'respectDoorSwing', label: 'Türbereich', title: 'Der Schwenkbereich der Tür bleibt frei' },
  { key: 'showDimensions', label: 'Abstände', title: 'Abstände des ausgewählten Möbels zu den Wänden anzeigen' },
  { key: 'showCurtains', label: 'Vorhänge', title: 'Vorhänge ein- und ausblenden' },
];
const toggles = $('#toggles');
for (const t of toggleDefs) {
  const label = document.createElement('label');
  label.className = 'toggle';
  label.title = t.title;
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = store.settings[t.key];
  input.addEventListener('change', () => store.setSettings({ [t.key]: input.checked }));
  label.append(input, t.label);
  if (t.key === 'snap') {
    const sel = document.createElement('select');
    for (const g of [1, 5, 10, 25]) {
      const o = document.createElement('option');
      o.value = String(g);
      o.textContent = `${g} cm`;
      sel.appendChild(o);
    }
    sel.value = String(store.settings.gridSize);
    sel.addEventListener('change', () => store.setSettings({ gridSize: Number(sel.value) }));
    label.appendChild(sel);
  }
  toggles.appendChild(label);
}

// --- furniture list
const list = $('#furniture-list');
const rows = new Map<string, HTMLLIElement>();
for (const p of store.placements) {
  const def = catalog.get(p.id)!;
  const li = document.createElement('li');
  li.innerHTML = `<input type="checkbox" title="Anzeigen / ausblenden"><span class="swatch"></span><span class="name"></span><span class="warn"></span><span class="size"></span>`;
  (li.querySelector('.swatch') as HTMLElement).style.background = def.color;
  li.querySelector('.name')!.textContent = def.name;
  li.querySelector('.size')!.textContent = `${def.w}×${def.d}`;
  const cb = li.querySelector('input')!;
  cb.addEventListener('click', (e) => e.stopPropagation());
  cb.addEventListener('change', () => store.setHidden(p.id, !cb.checked));
  li.addEventListener('click', () => {
    if (!store.get(p.id)?.hidden) store.select(p.id);
  });
  rows.set(p.id, li);
  list.appendChild(li);
}

// --- selection + conflicts panel
const selectionEl = $('#selection');
const conflictsEl = $('#conflicts');
const toastEl = $('#toast');
let toastTimer = 0;
let lastToast = 0;

function renderSidebar() {
  const conflicts = computeConflicts(store.placements, catalog, room);
  for (const p of store.placements) {
    const li = rows.get(p.id)!;
    li.classList.toggle('selected', store.selected === p.id);
    li.classList.toggle('hidden-item', !!p.hidden);
    li.querySelector('input')!.checked = !p.hidden;
    const c = conflicts.get(p.id);
    li.querySelector('.warn')!.textContent = c && (c.wall || c.door || c.overlaps.length) ? '!' : '';
  }

  const sel = store.selected ? store.get(store.selected) : null;
  if (sel) {
    const def = catalog.get(sel.id)!;
    const r = footprint(def, sel);
    selectionEl.innerHTML = `
      <h2>Ausgewählt</h2>
      <div class="title"></div>
      <dl>
        <dt>Maße</dt><dd>${def.w} × ${def.d} × ${def.h} cm</dd>
        <dt>Position</dt><dd>x ${Math.round(r.minX)} · y ${Math.round(r.minY)} cm</dd>
        <dt>Drehung</dt><dd>${sel.rot * 90}°</dd>
      </dl>
      <div class="row">
        <button type="button" data-act="ccw" title="Gegen den Uhrzeigersinn (Shift+R)">⟲ 90°</button>
        <button type="button" data-act="cw" title="Im Uhrzeigersinn (R)">⟳ 90°</button>
        <button type="button" data-act="hide" class="subtle">Ausblenden</button>
      </div>`;
    selectionEl.querySelector('.title')!.textContent = def.name;
  } else {
    selectionEl.innerHTML = '';
  }

  const msgs: string[] = [];
  const name = (id: string) => catalog.get(id)?.name ?? id;
  const seen = new Set<string>();
  for (const [id, c] of conflicts) {
    if (c.wall) msgs.push(`${name(id)} steht in einer Wand oder Heizung`);
    if (c.door) msgs.push(`${name(id)} blockiert die Tür`);
    for (const o of c.overlaps) {
      const key = [id, o].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      msgs.push(`${name(id)} überlappt ${name(o)}`);
    }
  }
  if (msgs.length) {
    conflictsEl.innerHTML = '<h2>Konflikte</h2><ul></ul>';
    const ul = conflictsEl.querySelector('ul')!;
    for (const m of msgs) {
      const li = document.createElement('li');
      li.textContent = m;
      ul.appendChild(li);
    }
  } else {
    conflictsEl.innerHTML = '';
  }

  if (store.message && store.message.at !== lastToast) {
    lastToast = store.message.at;
    toastEl.textContent = store.message.text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
}

selectionEl.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest('button')?.dataset.act;
  const id = store.selected;
  if (!act || !id) return;
  if (act === 'cw') store.rotate(id, 1);
  if (act === 'ccw') store.rotate(id, -1);
  if (act === 'hide') store.setHidden(id, true);
});

store.subscribe(renderSidebar);
renderSidebar();

// --- keyboard
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  const id = store.selected;
  if (e.key === 'Escape') return store.select(null);
  if (!id) return;
  if (e.key === 'r' || e.key === 'R') {
    store.rotate(id, e.shiftKey ? -1 : 1);
    e.preventDefault();
    return;
  }
  const step = (store.settings.snap ? store.settings.gridSize : 1) * (e.shiftKey ? 10 : 1);
  const d: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const m = d[e.key];
  if (m) {
    const p = store.get(id)!;
    store.moveTo(id, p.x + m[0], p.y + m[1]);
    e.preventDefault();
  }
});

// --- export / import / reset
$('#btn-export').addEventListener('click', () => {
  const data = JSON.stringify(store.exportLayout(), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  a.download = `cozy-paradise-layout-${stamp}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

const fileInput = $<HTMLInputElement>('#file-import');
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  try {
    const err = store.importLayout(JSON.parse(await file.text()));
    store.notify(err ?? 'Layout geladen.');
  } catch {
    store.notify('Die Datei konnte nicht gelesen werden.');
  }
});

$('#btn-reset').addEventListener('click', () => {
  if (confirm('Layout auf den Ausgangszustand zurücksetzen?')) store.resetLayout();
});
