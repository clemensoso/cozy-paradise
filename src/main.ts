import '@fontsource-variable/geist';
import './style.css';
import type { IconNode } from 'lucide';
import { room } from './data/room';
import { computeConflicts, footprint } from './geometry';
import {
  Armchair,
  CircleHelp,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Layout3D,
  LayoutAll,
  LayoutPlan,
  LayoutSplit,
  logoMark,
  Eraser,
  LayoutGrid,
  icon,
  Info,
  Magnet,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
} from './icons';
import { catalog, Store } from './state';
import { renderThumbnails } from './thumbnails';
import type { Placement, Settings } from './types';
import { createPlan2D } from './view2d';
import { createView3D } from './view3d';

const store = new Store();
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  for (const c of children) if (c) e.append(c);
  return e;
}

const name = (id: string) => catalog.get(id)?.name ?? id;
const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

$('#brand-logo').append(logoMark(25));

// ------------------------------------------------------------------ panel sizes

const UI_KEY = 'cozy-paradise:ui';
const app = $('#app');
const sizes = { editor: 400, plan: 560 };
try {
  Object.assign(sizes, JSON.parse(localStorage.getItem(UI_KEY) ?? '{}'));
} catch {
  /* ignore */
}
const MIN = { editor: 300, plan: 320, view: 320 };

function applySizes() {
  const total = app.clientWidth - 28 - 28; // padding + two splitters
  sizes.editor = Math.min(Math.max(sizes.editor, MIN.editor), Math.max(MIN.editor, total - MIN.plan - MIN.view));
  sizes.plan = Math.min(Math.max(sizes.plan, MIN.plan), Math.max(MIN.plan, total - sizes.editor - MIN.view));
  app.style.setProperty('--w-editor', `${sizes.editor}px`);
  app.style.setProperty('--w-plan', `${sizes.plan}px`);
}
if (!localStorage.getItem(UI_KEY)) {
  const total = window.innerWidth - 56;
  sizes.editor = Math.round(Math.min(470, Math.max(340, total * 0.25)));
  sizes.plan = Math.round((total - sizes.editor) / 2);
}
applySizes();
window.addEventListener('resize', applySizes);

document.querySelectorAll<HTMLElement>('.splitter').forEach((sp) => {
  const index = Number(sp.dataset.index);
  sp.addEventListener('pointerdown', (e) => {
    const startX = e.clientX;
    const start = { ...sizes };
    sp.setPointerCapture(e.pointerId);
    sp.classList.add('dragging');
    document.body.classList.add('resizing');
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (index === 0) {
        sizes.editor = start.editor + dx;
        sizes.plan = start.plan; // the 3D panel absorbs the change
      } else {
        sizes.plan = start.plan + dx;
      }
      applySizes();
    };
    const up = () => {
      sp.classList.remove('dragging');
      document.body.classList.remove('resizing');
      sp.removeEventListener('pointermove', move);
      sp.removeEventListener('pointerup', up);
      localStorage.setItem(UI_KEY, JSON.stringify(sizes));
    };
    sp.addEventListener('pointermove', move);
    sp.addEventListener('pointerup', up);
  });
  sp.addEventListener('dblclick', () => {
    localStorage.removeItem(UI_KEY);
    const total = window.innerWidth - 56;
    sizes.editor = Math.round(Math.min(470, Math.max(340, total * 0.25)));
    sizes.plan = Math.round((total - sizes.editor) / 2);
    applySizes();
  });
});

// ------------------------------------------------------------------ views

const plan2d = createPlan2D($('#plan'), store);
const view3d = createView3D($('#view3d'), $('#views'), store);

// ------------------------------------------------------------------ editor tabs

type TabId = 'moebel' | 'regeln' | 'anzeige' | 'hilfe';
const tabs: { id: TabId; label: string; icon: IconNode }[] = [
  { id: 'moebel', label: 'Möbel', icon: Armchair },
  { id: 'regeln', label: 'Regeln', icon: Magnet },
  { id: 'anzeige', label: 'Anzeige', icon: SlidersHorizontal },
  { id: 'hilfe', label: 'Hilfe', icon: CircleHelp },
];
let activeTab: TabId = (localStorage.getItem('cozy-paradise:tab') as TabId) || 'moebel';
const tabBar = $('#tabs');
const body = $('#editor-body');
const pages = new Map<TabId, HTMLElement>();

for (const t of tabs) {
  const btn = h('button', { class: 'pill-btn', type: 'button', role: 'tab', 'data-tab': t.id }, icon(t.icon, 18), h('span', {}, t.label));
  btn.addEventListener('click', () => {
    activeTab = t.id;
    localStorage.setItem('cozy-paradise:tab', t.id);
    showTab();
  });
  tabBar.append(btn);
  const page = h('div', { role: 'tabpanel' });
  pages.set(t.id, page);
  body.append(page);
}

function showTab() {
  tabBar.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => {
    const on = b.dataset.tab === activeTab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  pages.forEach((p, id) => (p.hidden = id !== activeTab));
}

function sectionTitle(text: string, tip?: string) {
  const t = h('h3', { class: 'section-title' }, text);
  if (tip) {
    const i = h('span', { class: 'info', title: tip });
    i.append(icon(Info, 16));
    t.append(i);
  }
  return t;
}

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
const switches = new Map<BoolKey, HTMLInputElement>();
function toggleCard(key: BoolKey, title: string, sub: string) {
  const input = h('input', { type: 'checkbox', class: 'switch' });
  input.addEventListener('change', () => store.setSettings({ [key]: input.checked }));
  switches.set(key, input);
  return h('label', { class: 'toggle-card' }, h('div', { class: 'text' }, h('strong', {}, title), h('small', {}, sub)), input);
}

// --- Möbel
const pMoebel = pages.get('moebel')!;
const cards = h('ul', { class: 'furniture-cards' });
const selectionSection = h('div', { class: 'section' });
const selectionBody = h('div', {});
// width slider for resizable pieces; kept outside the re-rendered part so dragging it isn't interrupted
const sizeInput = h('input', { type: 'range', class: 'range', 'aria-label': 'Breite' });
const sizeValue = h('span', { class: 'value' });
const sizeRow = h('div', { class: 'size-row' }, h('div', { class: 'row' }, h('span', {}, 'Breite'), sizeValue), sizeInput);
selectionSection.append(selectionBody, sizeRow);
sizeInput.addEventListener('input', () => {
  if (store.selected) store.setWidth(store.selected, Number(sizeInput.value));
});
// on release, snap the handle back to the width that actually fits
sizeInput.addEventListener('change', () => {
  const p = store.selected ? store.get(store.selected) : null;
  const def = p ? catalog.get(p.id) : null;
  if (p && def) sizeInput.value = String(p.w ?? def.w);
  sizeInput.blur();
});
const conflictSection = h('div', { class: 'section' });
const roomCount = h('span', { class: 'room-count' });
const roomBtn = (node: IconNode, label: string, fn: () => void) => {
  const b = h('button', { class: 'soft-btn small', type: 'button' }, icon(node, 16), h('span', {}, label));
  b.addEventListener('click', fn);
  return b;
};
const clearBtn = roomBtn(Eraser, 'Raum leeren', () => {
  store.clearRoom();
  store.notify('Raum geleert. Zieh Möbel aus der Liste in den Grundriss.');
});
const showAllBtn = roomBtn(LayoutGrid, 'Alle einblenden', () => store.showAll());
pMoebel.append(
  h('p', { class: 'intro' }, 'Zieh ein Möbelstück in den Grundriss oder die 3D-Ansicht. Dort verschiebst du es, mit R drehst du es um 90°, über das Auge blendest du es aus.'),
  selectionSection,
  h(
    'div',
    { class: 'section' },
    (() => {
      const t = sectionTitle('Möbel', 'Alle Möbel aus der Konfiguration. Ausgeblendete Stücke zählen nicht für Kollisionen.');
      t.append(roomCount);
      return t;
    })(),
    h('div', { class: 'room-bar' }, clearBtn, showAllBtn),
    cards,
  ),
  conflictSection,
);

const thumbs = renderThumbnails(store.placements.map((p) => catalog.get(p.id)!));
const cardEls = new Map<string, HTMLLIElement>();

// drag preview image: a small thumbnail hanging above the cursor
const ghost = h('div', { class: 'drag-ghost' });
document.body.append(ghost);

let dragging: { id: string; snapshot: Placement; selected: string | null; dropped: boolean } | null = null;
let pendingMove = 0;

for (const p of store.placements) {
  const def = catalog.get(p.id)!;
  const img = h('img', { src: thumbs.get(p.id) ?? '', alt: '', draggable: 'false' });
  const eye = h('button', { class: 'icon-btn', type: 'button', title: 'Ein- oder ausblenden' });
  eye.addEventListener('click', (e) => {
    e.stopPropagation();
    store.setHidden(p.id, !store.get(p.id)?.hidden);
  });
  const dims = def.floor ? `${def.w} × ${def.d} cm` : `${def.w} × ${def.d} × ${def.h} cm`;
  const card = h(
    'li',
    { class: 'card', draggable: 'true', 'data-id': p.id },
    h('div', { class: 'thumb' }, img, h('span', { class: 'warn' }), h('span', { class: 'badge' }, 'Nicht im Raum')),
    h(
      'div',
      { class: 'card-body' },
      h('strong', { class: 'name' }, def.name),
      def.desc ? h('small', { class: 'desc' }, def.desc) : null,
      h('div', { class: 'card-foot' }, h('span', { class: 'size' }, dims), eye),
    ),
  );
  card.addEventListener('click', () => {
    if (store.get(p.id)?.hidden) store.addToRoom(p.id);
    else store.select(p.id);
  });
  card.addEventListener('dragstart', (e) => {
    const cur = store.get(p.id)!;
    dragging = { id: p.id, snapshot: { ...cur }, selected: store.selected, dropped: false };
    e.dataTransfer!.setData('text/plain', def.name);
    e.dataTransfer!.effectAllowed = 'move';
    ghost.replaceChildren(h('img', { src: thumbs.get(p.id) ?? '', alt: '' }));
    e.dataTransfer!.setDragImage(ghost, 48, 84);
    card.classList.add('dragging');
    document.body.classList.add('is-dragging');
  });
  card.addEventListener('dragend', () => {
    card.classList.remove('dragging');
    document.body.classList.remove('is-dragging');
    cancelAnimationFrame(pendingMove);
    if (dragging && !dragging.dropped) store.restore(dragging.snapshot, dragging.selected);
    dragging = null;
  });
  cardEls.set(p.id, card);
  cards.append(card);
}

// drop targets: the plan and the 3D view place the piece live while it is dragged over them
for (const [el, view] of [
  [$('#panel-plan'), plan2d],
  [$('#panel-3d'), view3d],
] as const) {
  el.addEventListener('dragover', (e) => {
    if (!dragging) return;
    const pt = view.clientToPlan(e.clientX, e.clientY);
    if (!pt) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
    const id = dragging.id;
    cancelAnimationFrame(pendingMove);
    pendingMove = requestAnimationFrame(() => store.placeAt(id, pt.x, pt.y));
  });
  el.addEventListener('drop', (e) => {
    if (!dragging) return;
    e.preventDefault();
    cancelAnimationFrame(pendingMove);
    const pt = view.clientToPlan(e.clientX, e.clientY);
    if (pt) store.placeAt(dragging.id, pt.x, pt.y);
    dragging.dropped = true;
  });
}

// --- Regeln
const gridSeg = h('div', { class: 'segmented' });
for (const g of [1, 5, 10, 25]) {
  const b = h('button', { type: 'button', 'data-grid': String(g) }, `${g} cm`);
  b.addEventListener('click', () => store.setSettings({ gridSize: g }));
  gridSeg.append(b);
}
pages.get('regeln')!.append(
  h('p', { class: 'intro' }, 'Lege fest, wie sich die Möbel beim Verschieben verhalten. Konflikte werden immer rot markiert, auch wenn eine Regel ausgeschaltet ist.'),
  h(
    'div',
    { class: 'section' },
    sectionTitle('Raster', 'Möbel rasten am Raster und an Wänden oder Kanten anderer Möbel ein.'),
    toggleCard('snap', 'Einrasten', 'Am Raster und an Kanten ausrichten'),
    h('div', { class: 'row' }, h('span', {}, 'Rastergröße'), gridSeg),
  ),
  h(
    'div',
    { class: 'section' },
    sectionTitle('Kollision', 'Eingeschaltete Regeln verhindern, dass ein Möbelstück dorthin geschoben oder gedreht werden kann.'),
    toggleCard('collideWalls', 'Wände und Heizungen', 'Nichts ragt in Wände oder Heizkörper'),
    toggleCard('collideFurniture', 'Andere Möbel', 'Möbel können sich nicht überlappen'),
    toggleCard('respectDoorSwing', 'Türbereich freihalten', 'Der Schwenkbereich der Tür bleibt frei'),
  ),
);

// --- Anzeige
const area = (() => {
  const o = room.outline;
  let a = 0;
  for (let i = 0; i < o.length; i++) {
    const p = o[i];
    const q = o[(i + 1) % o.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2 / 10000;
})();
const valueRow = (label: string, value: string) => h('div', { class: 'row' }, h('span', {}, label), h('span', { class: 'value' }, value));
// window curtains: mount + colours
const mountSeg = h('div', { class: 'segmented' });
for (const [m, label] of [
  ['rod', 'Stange'],
  ['rail', 'Schiene'],
] as const) {
  const b = h('button', { type: 'button', 'data-mount': m }, label);
  b.addEventListener('click', () => store.setSettings({ curtainMount: m }));
  mountSeg.append(b);
}
const colorInputs: { key: 'curtainColor' | 'sheerColor'; input: HTMLInputElement }[] = [];
const colorRow = (key: 'curtainColor' | 'sheerColor', label: string, sub: string, presets: string[]) => {
  const input = h('input', { type: 'color', 'aria-label': label });
  input.addEventListener('input', () => store.setSettings({ [key]: input.value }));
  colorInputs.push({ key, input });
  const swatches = h('div', { class: 'swatches' });
  for (const c of presets) {
    const b = h('button', { type: 'button', class: 'swatch-btn', title: c, 'aria-label': c });
    b.style.background = c;
    b.dataset.color = c;
    b.addEventListener('click', () => store.setSettings({ [key]: c }));
    swatches.append(b);
  }
  const picker = h('label', { class: 'swatch-btn custom', title: 'Eigene Farbe' }, input);
  swatches.append(picker);
  return h('div', { class: 'color-row' }, h('div', { class: 'text' }, h('strong', {}, label), h('small', {}, sub)), swatches);
};

pages.get('anzeige')!.append(
  h('p', { class: 'intro' }, 'Hilfen im Grundriss und Details in der 3D-Ansicht.'),
  h(
    'div',
    { class: 'section' },
    sectionTitle('Hilfen'),
    toggleCard('showDimensions', 'Abstände zu den Wänden', 'Zeigt die freien Maße um das ausgewählte Möbel'),
    toggleCard('showDoor', 'Tür', 'Türblatt und Schwenkbogen ein- oder ausblenden'),
    toggleCard('showCornice', 'Stuck', 'Stuckleisten unter der Decke in 3D'),
  ),
  h(
    'div',
    { class: 'section' },
    sectionTitle('Vorhänge', 'An jedem Fenster hängen zwei Lagen: ein heller Tagesvorhang vor dem Fenster und ein blickdichtes Paar seitlich daneben.'),
    toggleCard('showCurtains', 'Vorhänge anzeigen', 'An den Fenstern ein- oder ausblenden'),
    h('div', { class: 'row' }, h('span', {}, 'Aufhängung'), mountSeg),
    toggleCard('sheerClosed', 'Tagesvorhang zugezogen', 'Aus: seitlich zusammengeschoben'),
    colorRow('curtainColor', 'Blickdicht', 'Seitliche Bahnen', ['#d9cfc0', '#ecd3cf', '#8f8a80', '#4a5a4f', '#2f3a4d', '#7a3b2e', '#1f1f1f']),
    colorRow('sheerColor', 'Tagesvorhang', 'Leicht und halbtransparent', ['#faf8f3', '#efe7d8', '#e6ebe7', '#ece4e2']),
  ),
  h(
    'div',
    { class: 'section' },
    sectionTitle('Raum', 'Grundriss, Fenster und Tür werden in src/data/room.ts festgelegt.'),
    valueRow('Grundfläche', `${fmt(area)} m²`),
    valueRow('Raumhöhe', `${fmt(room.height / 100)} m`),
    valueRow('Fenster', `${room.windows.length} × ${room.windows[0] ? Math.abs(room.windows[0].to.y - room.windows[0].from.y) : 0} cm`),
    valueRow('Außenwand', `${Math.max(...room.wallThickness)} cm`),
  ),
);

// --- Hilfe
const helpRow = (what: string, ...keys: string[]) => h('li', {}, h('span', {}, what), h('span', {}, ...keys.flatMap((k, i) => [i ? ' ' : '', h('kbd', {}, k)])));
pages.get('hilfe')!.append(
  h('p', { class: 'intro' }, 'Verschieben passiert im Grundriss, die 3D-Ansicht folgt live. Ein Klick auf ein Möbel in 3D wählt es ebenfalls aus.'),
  h(
    'div',
    { class: 'section' },
    sectionTitle('Bedienung'),
    h(
      'ul',
      { class: 'help-list' },
      helpRow('Verschieben', 'Ziehen'),
      helpRow('Drehen um 90°', 'R', 'Doppelklick'),
      helpRow('Zurückdrehen', 'Shift', 'R'),
      helpRow('Im Raster schieben', '←', '↑', '→', '↓'),
      helpRow('Zehn Schritte', 'Shift', 'Pfeil'),
      helpRow('Auswahl aufheben', 'Esc'),
      helpRow('Panelbreite zurücksetzen', 'Doppelklick Trenner'),
      helpRow('Layout wechseln', '1', '2', '3', '4'),
    ),
  ),
);

showTab();

// ------------------------------------------------------------------ plan overlays

$('#room-info').textContent = (() => {
  const xs = room.outline.map((p) => p.x);
  const ys = room.outline.map((p) => p.y);
  return `${Math.max(...xs) - Math.min(...xs)} × ${Math.max(...ys) - Math.min(...ys)} cm · ${fmt(room.height / 100)} m`;
})();

const selBar = $('#selection-bar');

// ------------------------------------------------------------------ file toolbar

const fileBar = $('#file-bar');
const fileInput = $<HTMLInputElement>('#file-import');
const resetBtn = h('button', { class: 'icon-btn', type: 'button', 'data-tip': 'Startlayout wiederherstellen', 'aria-label': 'Zurücksetzen' }, icon(Undo2, 19));
const openBtn = h('button', { class: 'pill-btn', type: 'button' }, icon(FolderOpen, 18), h('span', {}, 'Öffnen'));
const exportBtn = h('button', { class: 'pill-btn primary', type: 'button' }, icon(Download, 18), h('span', {}, 'Exportieren'));
fileBar.append(resetBtn, openBtn, exportBtn);

resetBtn.addEventListener('click', () => {
  if (confirm('Layout auf den Ausgangszustand zurücksetzen?')) store.resetLayout();
});
openBtn.addEventListener('click', () => fileInput.click());
exportBtn.addEventListener('click', () => {
  const data = JSON.stringify(store.exportLayout(), null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = `cozy-paradise-layout-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  try {
    store.notify(store.importLayout(JSON.parse(await file.text())) ?? 'Layout geladen.');
  } catch {
    store.notify('Die Datei konnte nicht gelesen werden.');
  }
});

// ------------------------------------------------------------------ render

const toastEl = $('#toast');
let toastTimer = 0;
let lastToast = 0;

function render() {
  const conflicts = computeConflicts(store.placements, catalog, room);
  const hasConflict = (id: string) => {
    const c = conflicts.get(id);
    return !!c && (c.wall || c.door || c.overlaps.length > 0);
  };

  // cards
  let inRoom = 0;
  for (const p of store.placements) {
    const card = cardEls.get(p.id)!;
    if (!p.hidden) inRoom++;
    card.classList.toggle('selected', store.selected === p.id);
    card.classList.toggle('hidden-item', !!p.hidden);
    card.querySelector('.warn')!.replaceChildren(...(hasConflict(p.id) ? [icon(TriangleAlert, 15)] : []));
    const eye = card.querySelector('.icon-btn')!;
    eye.replaceChildren(icon(p.hidden ? EyeOff : Eye, 17));
  }
  roomCount.textContent = `${inRoom} / ${store.placements.length} im Raum`;
  clearBtn.disabled = inRoom === 0;
  showAllBtn.disabled = inRoom === store.placements.length;

  // selection (editor + floating bar)
  const sel = store.selected ? store.get(store.selected) : null;
  selectionBody.replaceChildren();
  selectionSection.hidden = !sel;
  const selDef = sel ? catalog.get(sel.id)! : null;
  sizeRow.hidden = !selDef?.resize;
  if (sel && selDef?.resize) {
    const width = sel.w ?? selDef.w;
    sizeInput.min = String(selDef.resize.min);
    sizeInput.max = String(selDef.resize.max);
    sizeInput.step = String(selDef.resize.step);
    if (document.activeElement !== sizeInput) sizeInput.value = String(width);
    sizeInput.style.setProperty('--pct', `${((width - selDef.resize.min) / (selDef.resize.max - selDef.resize.min)) * 100}%`);
    sizeValue.textContent = `${fmt(width)} cm`;
  }
  selBar.replaceChildren();
  if (sel) {
    const def = catalog.get(sel.id)!;
    const r = footprint(def, sel);
    const btn = (node: IconNode, label: string, fn: () => void, cls = 'soft-btn') => {
      const b = h('button', { class: cls, type: 'button', 'data-tip': label, 'aria-label': label }, icon(node, 18));
      if (cls === 'soft-btn') b.append(h('span', {}, label));
      b.addEventListener('click', fn);
      return b;
    };
    selectionBody.append(
      sectionTitle(def.name),
      valueRow('Maße', `${sel.w ?? def.w} × ${def.d} × ${def.h} cm`),
      valueRow('Position', `x ${Math.round(r.minX)} · y ${Math.round(r.minY)} cm`),
      valueRow('Drehung', `${sel.rot * 90}°`),
      h(
        'div',
        { class: 'selection-actions' },
        btn(RotateCcw, '−90°', () => store.rotate(sel.id, -1)),
        btn(RotateCw, '+90°', () => store.rotate(sel.id, 1)),
        btn(EyeOff, 'Ausblenden', () => store.setHidden(sel.id, true)),
      ),
    );
    selBar.append(
      h(
        'div',
        { class: 'pill selection-pill' },
        h('span', { class: 'sel-name' }, def.name),
        h('span', { class: 'divider' }),
        btn(RotateCcw, 'Gegen den Uhrzeigersinn (Shift+R)', () => store.rotate(sel.id, -1), 'icon-btn'),
        btn(RotateCw, 'Im Uhrzeigersinn (R)', () => store.rotate(sel.id, 1), 'icon-btn'),
        btn(EyeOff, 'Ausblenden', () => store.setHidden(sel.id, true), 'icon-btn'),
      ),
    );
  } else {
    selBar.append(h('div', { class: 'pill hint-pill' }, 'Möbel anklicken zum Auswählen'));
  }

  // conflicts
  const msgs: string[] = [];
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
  conflictSection.replaceChildren(sectionTitle('Konflikte', 'Überlappungen und blockierte Bereiche, unabhängig davon, welche Regeln aktiv sind.'));
  if (msgs.length) {
    conflictSection.append(h('ul', { class: 'conflict-list' }, ...msgs.map((m) => h('li', {}, icon(TriangleAlert, 16), h('span', {}, m)))));
  } else {
    conflictSection.append(h('p', { class: 'ok-note' }, 'Keine Konflikte, alles passt.'));
  }

  // settings
  switches.forEach((input, key) => (input.checked = store.settings[key]));
  gridSeg.classList.toggle('disabled', !store.settings.snap);
  mountSeg.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('active', b.dataset.mount === store.settings.curtainMount));
  mountSeg.classList.toggle('disabled', !store.settings.showCurtains);
  for (const { key, input } of colorInputs) {
    const val = store.settings[key];
    if (input.value !== val) input.value = val;
    const sw = input.closest('.swatches')!;
    let preset = false;
    sw.querySelectorAll<HTMLElement>('[data-color]').forEach((b) => {
      const on = b.dataset.color === val;
      preset ||= on;
      b.classList.toggle('active', on);
    });
    const custom = sw.querySelector<HTMLElement>('.custom')!;
    custom.classList.toggle('active', !preset);
    custom.style.setProperty('--c', val);
  }
  gridSeg.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.grid) === store.settings.gridSize));

  // toast
  if (store.message && store.message.at !== lastToast) {
    lastToast = store.message.at;
    toastEl.textContent = store.message.text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
}

store.subscribe(render);
render();

// ------------------------------------------------------------------ keyboard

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

// ------------------------------------------------------------------ panel layout switcher

type LayoutMode = 'all' | 'split' | 'plan' | '3d';
const layouts: { id: LayoutMode; label: string; key: string; icon: IconNode; show: [boolean, boolean, boolean] }[] = [
  { id: 'all', label: 'Editor, Grundriss und 3D', key: '1', icon: LayoutAll, show: [true, true, true] },
  { id: 'split', label: 'Split: Grundriss und 3D', key: '2', icon: LayoutSplit, show: [false, true, true] },
  { id: 'plan', label: 'Editor und Grundriss', key: '3', icon: LayoutPlan, show: [true, true, false] },
  { id: '3d', label: 'Nur 3D', key: '4', icon: Layout3D, show: [false, false, true] },
];
const LAYOUT_KEY = 'cozy-paradise:layout-mode';
let layout: LayoutMode = (localStorage.getItem(LAYOUT_KEY) as LayoutMode) || 'all';
if (!layouts.some((l) => l.id === layout)) layout = 'all';

const panelEls = [$('#panel-editor'), $('#panel-plan'), $('#panel-3d')];
const splitters = [...document.querySelectorAll<HTMLElement>('.splitter')];
const layoutSwitch = $('#layout-switch');
const brandPill = $('#brand');
const planLeft = $('#panel-plan .top-left');
const planRight = $('#panel-plan .top-right');
const viewLeft = $('#panel-3d .top-left');
const viewRight = $('#panel-3d .top-right');

for (const l of layouts) {
  const b = h('button', { class: 'icon-btn', type: 'button', role: 'radio', 'data-layout': l.id, 'data-tip': `${l.label} (${l.key})`, 'aria-label': l.label }, icon(l.icon, 20));
  b.addEventListener('click', () => setLayout(l.id));
  layoutSwitch.append(b);
}

function setLayout(mode: LayoutMode) {
  layout = mode;
  localStorage.setItem(LAYOUT_KEY, mode);
  const show = layouts.find((l) => l.id === mode)!.show;
  app.dataset.layout = mode;
  panelEls.forEach((p, i) => p.classList.toggle('is-collapsed', !show[i]));
  splitters[0].classList.toggle('is-collapsed', !(show[0] && show[1]));
  splitters[1].classList.toggle('is-collapsed', !(show[1] && show[2]));
  layoutSwitch.querySelectorAll<HTMLElement>('[data-layout]').forEach((b) => {
    const on = b.dataset.layout === mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', String(on));
  });
  // brand + switcher sit top-left in the first visible view, file actions top-right in the last
  if (show[1]) planLeft.prepend(brandPill, layoutSwitch);
  else viewLeft.prepend(brandPill, layoutSwitch);
  if (show[2]) viewRight.prepend(fileBar);
  else planRight.append(fileBar);
}
setLayout(layout);

window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
  const l = layouts.find((x) => x.key === e.key);
  if (l) setLayout(l.id);
});
