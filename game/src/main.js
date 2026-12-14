// Banner of the Hollow Vale — a turn-based tactics campaign in one canvas.
// Four heroes hold a haunted valley against the hollow host across three
// battles. Terrain costs movement and grants cover; archers and mages strike
// from range, the cleric mends, and every hero carries one signature ability.
// Click a hero, click a blue tile to move, click a red-ringed enemy to strike.
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const statusEl = document.getElementById('status');
const W = 1280, H = 720;
let scale = 1, ox = 0, oy = 0;
function resize() {
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  scale = Math.min(cv.width / W, cv.height / H);
  ox = (cv.width - W * scale) / 2; oy = (cv.height - H * scale) / 2;
}
addEventListener('resize', resize); resize();

const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed') || 20261214) >>> 0;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const key = (x, y) => x + ',' + y;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

const COLS = 11, ROWS = 8, TILE = 72, GX = 56, GY = 104;
// terrain: . plain  f forest(+cover, cost2)  h hill(+range/cover, cost2)  w water(blocked)  r ruin(+cover)
const BATTLES = [
  {
    name: 'I. The Broken Ford', objective: 'Defeat the hollow raiders',
    map: [
      '....f..f...',
      '.f....ww.h.',
      '....f.ww...',
      '..h...ww.f.',
      '......ww...',
      '.f..r.ww.h.',
      '....f......',
      '..f....f...',
    ],
    heroes: [[1, 6], [0, 4], [1, 3], [0, 6]],
    foes: [
      ['skeleton', 8, 2], ['skeleton', 9, 4], ['ghoul', 8, 5],
      ['skeleton', 9, 1], ['cultist', 10, 3],
    ],
  },
  {
    name: 'II. Ruins of the Bell', objective: 'Break the cult ambush',
    map: [
      '.f..r...r.f',
      '...rr.f....',
      '.h....ww...',
      '....f.ww.r.',
      '..r...ww...',
      '....h....f.',
      '.f...rr....',
      '...f....h..',
    ],
    heroes: [[1, 7], [0, 5], [2, 6], [0, 7]],
    foes: [
      ['skeleton', 8, 1], ['ghoul', 9, 3], ['cultist', 10, 2], ['skeleton', 8, 5],
      ['ghoul', 10, 6], ['cultist', 9, 0], ['brute', 10, 4],
    ],
  },
  {
    name: 'III. The Hollow Throne', objective: 'Destroy the Hollow King',
    map: [
      'f...h...h.f',
      '....r.r....',
      '.f.......f.',
      '...ww.ww...',
      '..hww.wwh..',
      '....r.r....',
      '.f.......f.',
      '....f.f....',
    ],
    heroes: [[4, 7], [3, 6], [6, 7], [5, 7]],
    foes: [
      ['skeleton', 2, 2], ['skeleton', 8, 2], ['cultist', 3, 1], ['cultist', 7, 1],
      ['ghoul', 1, 4], ['ghoul', 9, 4], ['brute', 4, 2], ['king', 5, 0],
    ],
  },
];
const CLASSES = {
  knight: { name: 'Ser Branna', role: 'Knight', hp: 34, move: 4, range: [1, 1], atk: 11, def: 4,
    ability: 'Shieldwall', abilityDesc: '+6 DEF until next turn', color: '#4a7fc9', accent: '#d9e6f5', glyph: '♞' },
  archer: { name: 'Wren', role: 'Archer', hp: 22, move: 4, range: [2, 3], atk: 10, def: 1,
    ability: 'Piercing Shot', abilityDesc: 'Shot ignores DEF, +4 dmg', color: '#3f9a5f', accent: '#d8f0dc', glyph: '➶' },
  mage: { name: 'Ilya', role: 'Ember Mage', hp: 20, move: 3, range: [1, 2], atk: 12, def: 0,
    ability: 'Fireball', abilityDesc: 'Blast: 8 dmg to target + neighbours', color: '#c95f3a', accent: '#ffe3d0', glyph: '✦' },
  cleric: { name: 'Maren', role: 'Cleric', hp: 24, move: 4, range: [1, 2], atk: 7, def: 2,
    ability: 'Mend', abilityDesc: 'Heal an ally in range for 14', color: '#e8dcc0', accent: '#fff6dd', glyph: '✚' },
};
const FOES = {
  skeleton: { name: 'Hollow Skeleton', hp: 18, move: 4, range: [1, 1], atk: 8, def: 1, color: '#cfd4d8', glyph: '☠' },
  ghoul: { name: 'Vale Ghoul', hp: 22, move: 5, range: [1, 1], atk: 10, def: 0, color: '#7fa653', glyph: '♟' },
  cultist: { name: 'Bell Cultist', hp: 16, move: 3, range: [1, 2], atk: 10, def: 0, color: '#8a5fc9', glyph: '☾' },
  brute: { name: 'Grave Brute', hp: 40, move: 3, range: [1, 1], atk: 13, def: 3, color: '#9a4a4a', glyph: '♜' },
  king: { name: 'THE HOLLOW KING', hp: 58, move: 3, range: [1, 2], atk: 15, def: 4, color: '#3a3f52', glyph: '♚' },
};
const TERRAIN = {
  '.': { name: 'Plain', cost: 1, cover: 0 },
  f: { name: 'Forest', cost: 2, cover: 2 },
  h: { name: 'Hill', cost: 2, cover: 1 },
  r: { name: 'Ruins', cost: 1, cover: 2 },
  w: { name: 'River', cost: 99, cover: 0 },
};

const S = {
  phase: 'title', t: 0, battle: 0, turn: 1, side: 'player',
  units: [], selected: null, hover: null, reachable: new Map(), targets: [],
  abilityMode: false, log: [], banner: null, floats: [], particles: [],
  anim: null, busy: false, frozen: false, kills: 0, cursor: { x: 1, y: 6 },
};
window.HOLLOWVALE = S;
function announce(t) { statusEl.textContent = t; }
function log(t) { S.log.unshift(t); S.log = S.log.slice(0, 7); announce(t); }
function banner(text, sub) { S.banner = { text, sub, t: 2.8 }; announce(text + '. ' + sub); }

let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; } } if (AC && AC.state === 'suspended') AC.resume(); }
function tone(f, d = 0.12, type = 'triangle', g = 0.05, slide = 0) {
  if (!AC) return;
  const o = AC.createOscillator(), gn = AC.createGain(), t = AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + d);
  gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(gn).connect(AC.destination); o.start(t); o.stop(t + d);
}
const sfx = {
  select: () => tone(660, 0.07, 'sine', 0.035),
  move: () => tone(330, 0.1, 'triangle', 0.04, 90),
  hit: () => { tone(180, 0.14, 'sawtooth', 0.055, -90); },
  shoot: () => tone(980, 0.12, 'sine', 0.04, -620),
  magic: () => { tone(523, 0.2, 'sine', 0.05, 420); },
  heal: () => [659, 880, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'sine', 0.045), i * 80)),
  die: () => tone(392, 0.4, 'triangle', 0.06, -300),
  turn: () => { tone(440, 0.12, 'triangle', 0.05); setTimeout(() => tone(587, 0.16, 'triangle', 0.05), 110); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.06), i * 130)),
};

function tileAt(x, y) { return BATTLES[S.battle].map[y][x]; }
function unitAt(x, y) { return S.units.find((u) => u.hp > 0 && u.x === x && u.y === y); }
function makeUnit(kind, x, y, side) {
  const base = side === 'player' ? CLASSES[kind] : FOES[kind];
  return {
    kind, side, x, y, px: x, py: y, name: base.name, role: base.role || base.name,
    hp: base.hp, maxHp: base.hp, move: base.move, range: base.range, atk: base.atk,
    def: base.def, color: base.color, accent: base.accent || '#e8e8e8', glyph: base.glyph,
    ability: base.ability, acted: false, moved: false, shield: 0, flash: 0, bob: rnd() * 6.28,
  };
}
function startBattle(i, keepHp) {
  S.battle = i; S.turn = 1; S.side = 'player'; S.selected = null; S.abilityMode = false;
  const prev = keepHp ? S.units.filter((u) => u.side === 'player') : [];
  S.units = [];
  const kinds = ['knight', 'archer', 'mage', 'cleric'];
  BATTLES[i].heroes.forEach(([x, y], j) => {
    const u = makeUnit(kinds[j], x, y, 'player');
    if (prev[j]) { u.hp = Math.min(u.maxHp, prev[j].hp + 10); } // breather between battles
    S.units.push(u);
  });
  for (const [kind, x, y] of BATTLES[i].foes) S.units.push(makeUnit(kind, x, y, 'enemy'));
  S.phase = 'battle';
  banner(BATTLES[i].name.toUpperCase(), BATTLES[i].objective + ' · your move');
  log(BATTLES[i].name + ' — ' + BATTLES[i].objective + '.');
  select(S.units.find((u) => u.side === 'player' && u.hp > 0) || null);
}
function reachableTiles(u) {
  const seen = new Map([[key(u.x, u.y), 0]]);
  const queue = [[u.x, u.y, 0]];
  while (queue.length) {
    const [x, y, c] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const terr = TERRAIN[tileAt(nx, ny)];
      const nc = c + terr.cost;
      if (nc > u.move) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue; // cannot pass through foes
      if (seen.has(key(nx, ny)) && seen.get(key(nx, ny)) <= nc) continue;
      seen.set(key(nx, ny), nc); queue.push([nx, ny, nc]);
    }
  }
  // cannot end on an occupied tile
  for (const k of [...seen.keys()]) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(x, y);
    if (occ && occ !== u) seen.delete(k);
  }
  return seen;
}
function rangeOf(u) {
  const bonus = tileAt(u.x, u.y) === 'h' && u.range[1] > 1 ? 1 : 0;
  return [u.range[0], u.range[1] + bonus];
}
function targetsFor(u) {
  const [lo, hi] = rangeOf(u);
  return S.units.filter((v) => v.hp > 0 && v.side !== u.side &&
    dist(u, v) >= lo && dist(u, v) <= hi);
}
function refreshSelection() {
  const u = S.selected;
  S.reachable = u && !u.moved && !u.acted ? reachableTiles(u) : new Map();
  S.targets = u && !u.acted ? targetsFor(u) : [];
}
function select(u) {
  S.selected = u; S.abilityMode = false; refreshSelection();
  if (u) { S.cursor = { x: u.x, y: u.y }; sfx.select(); }
}
function floatText(x, y, text, color) {
  S.floats.push({ x: GX + x * TILE + TILE / 2, y: GY + y * TILE + 8, text, color, t: 1.15 });
}
function burst(x, y, color, n = 14) {
  for (let i = 0; i < n; i++) S.particles.push({
    x: GX + x * TILE + TILE / 2, y: GY + y * TILE + TILE / 2,
    vx: (rnd() - 0.5) * 190, vy: -rnd() * 170 - 30, life: 0.5 + rnd() * 0.4, color, r: 2 + rnd() * 3,
  });
}
function damage(attacker, defender, opts = {}) {
  const cover = TERRAIN[tileAt(defender.x, defender.y)].cover;
  let raw = attacker.atk + Math.floor(rnd() * 5) - 2 + (opts.bonus || 0);
  if (!opts.ignoreDef) raw -= defender.def + cover + (defender.shield || 0);
  const dmg = Math.max(1, raw);
  defender.hp -= dmg; defender.flash = 0.35;
  floatText(defender.x, defender.y, '-' + dmg, defender.side === 'player' ? '#ff9a8a' : '#ffe14d');
  burst(defender.x, defender.y, defender.side === 'player' ? '#ff8a7a' : '#ffd94d', 12);
  log(attacker.name + ' hits ' + defender.name + ' for ' + dmg + '.');
  if (defender.hp <= 0) {
    defender.hp = 0; burst(defender.x, defender.y, '#ffffff', 26); sfx.die();
    log(defender.name + ' falls!');
    if (defender.side === 'enemy') S.kills++;
  }
  return dmg;
}
function checkEnd() {
  const heroes = S.units.filter((u) => u.side === 'player' && u.hp > 0);
  const foes = S.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  if (foes.length === 0) {
    if (S.battle >= BATTLES.length - 1) {
      S.phase = 'victory'; sfx.win();
      banner('THE VALE IS FREE', 'The Hollow King is dust. Press Enter to play again.');
    } else {
      S.phase = 'battleWon'; sfx.win();
      banner('BATTLE WON', 'Heroes recover 10 HP. Press Enter for the next battle.');
    }
    return true;
  }
  if (heroes.length === 0) {
    S.phase = 'defeat'; sfx.die();
    banner('THE BANNER FALLS', 'The vale goes dark. Press Enter to try again.');
    return true;
  }
  return false;
}
function afterAction(u) {
  u.acted = true; u.moved = true;
  if (checkEnd()) return;
  const next = S.units.find((v) => v.side === 'player' && v.hp > 0 && !v.acted);
  select(next || null);
  if (!next) log('All heroes have acted — press E to end the turn.');
}
function attack(u, v, opts = {}) {
  if (u.range[1] > 1) sfx.shoot(); else sfx.hit();
  damage(u, v, opts);
  // counterattack if defender survives and attacker is in defender range
  if (v.hp > 0 && !opts.noCounter) {
    const [lo, hi] = rangeOf(v);
    if (dist(u, v) >= lo && dist(u, v) <= hi) {
      setTimeout(() => { if (u.hp > 0 && v.hp > 0) { sfx.hit(); damage(v, u, { bonus: -2 }); checkEnd(); } }, 340);
    }
  }
  afterAction(u);
}
function useAbility(u, target) {
  if (u.kind === 'knight') {
    u.shield = 6; floatText(u.x, u.y, 'SHIELDWALL', '#9fd0ff'); sfx.magic();
    log(u.name + ' raises Shieldwall (+6 DEF).'); afterAction(u); return true;
  }
  if (!target) return false;
  if (u.kind === 'archer') { sfx.shoot(); damage(u, target, { ignoreDef: true, bonus: 4 }); afterAction(u); return true; }
  if (u.kind === 'mage') {
    sfx.magic();
    const victims = S.units.filter((v) => v.hp > 0 && v.side === 'enemy' && dist(v, target) <= 1);
    for (const v of victims) { v.hp -= 8; v.flash = 0.35; floatText(v.x, v.y, '-8', '#ffb27a'); burst(v.x, v.y, '#ff8a3a', 16);
      if (v.hp <= 0) { v.hp = 0; S.kills++; log(v.name + ' burns away!'); } }
    log(u.name + ' hurls a Fireball!');
    afterAction(u); return true;
  }
  if (u.kind === 'cleric') {
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed; floatText(target.x, target.y, '+' + healed, '#8fe3a8');
    burst(target.x, target.y, '#8fe3a8', 16); sfx.heal();
    log(u.name + ' mends ' + target.name + ' for ' + healed + '.');
    afterAction(u); return true;
  }
  return false;
}
function abilityTargets(u) {
  if (u.kind === 'knight') return [u];
  const [lo, hi] = rangeOf(u);
  if (u.kind === 'cleric') return S.units.filter((v) => v.hp > 0 && v.side === 'player' && v.hp < v.maxHp && dist(u, v) <= hi + 1);
  return S.units.filter((v) => v.hp > 0 && v.side === 'enemy' && dist(u, v) >= lo && dist(u, v) <= hi + (u.kind === 'mage' ? 1 : 0));
}
function clickTile(x, y) {
  if (S.phase !== 'battle' || S.side !== 'player' || S.busy) return;
  audio();
  const u = S.selected;
  const clicked = unitAt(x, y);
  if (u && S.abilityMode) {
    const t = abilityTargets(u).find((v) => v.x === x && v.y === y);
    if (t && useAbility(u, t)) { S.abilityMode = false; return; }
    S.abilityMode = false; refreshSelection(); return;
  }
  if (u && !u.acted && clicked && clicked.side === 'enemy' && S.targets.includes(clicked)) {
    attack(u, clicked); return;
  }
  if (clicked && clicked.side === 'player' && !clicked.acted) { select(clicked); return; }
  if (u && !u.moved && !u.acted && S.reachable.has(key(x, y)) && !(x === u.x && y === u.y)) {
    u.x = x; u.y = y; u.moved = true; sfx.move();
    log(u.name + ' moves to ' + TERRAIN[tileAt(x, y)].name.toLowerCase() + '.');
    refreshSelection();
    if (S.targets.length === 0) { /* may still wait / ability */ }
    return;
  }
  if (clicked && clicked.side === 'player') select(clicked);
}
function endTurn() {
  if (S.phase !== 'battle' || S.side !== 'player' || S.busy) return;
  S.side = 'enemy'; S.selected = null; refreshSelection(); sfx.turn();
  banner('ENEMY TURN', 'The hollow host advances…');
  setTimeout(enemyPhase, 650);
}
function enemyPhase() {
  if (S.phase !== 'battle') return;
  const foes = S.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  let i = 0;
  S.busy = true;
  const step = () => {
    if (S.phase !== 'battle') { S.busy = false; return; }
    if (i >= foes.length) {
      S.busy = false; S.side = 'player'; S.turn++;
      for (const u of S.units) { u.acted = false; u.moved = false; if (u.side === 'player') u.shield = 0; }
      banner('TURN ' + S.turn, 'Your move, banner-bearer.');
      sfx.turn();
      select(S.units.find((u) => u.side === 'player' && u.hp > 0) || null);
      return;
    }
    const foe = foes[i++];
    if (foe.hp <= 0) { step(); return; }
    enemyAct(foe);
    if (checkEnd()) { S.busy = false; return; }
    setTimeout(step, 520);
  };
  step();
}
function enemyAct(foe) {
  const heroes = S.units.filter((u) => u.side === 'player' && u.hp > 0);
  if (!heroes.length) return;
  // prefer a target already in range (weakest), else move toward nearest hero
  let inRange = targetsFor(foe);
  if (!inRange.length) {
    const reach = reachableTiles(foe);
    let best = null, bestScore = 1e9;
    for (const k of reach.keys()) {
      const [x, y] = k.split(',').map(Number);
      const d = Math.min(...heroes.map((h) => Math.abs(h.x - x) + Math.abs(h.y - y)));
      const cover = TERRAIN[tileAt(x, y)].cover;
      const score = d * 10 - cover * 3;
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
    if (best) { foe.x = best.x; foe.y = best.y; sfx.move(); }
    inRange = targetsFor(foe);
  }
  if (inRange.length) {
    inRange.sort((a, b) => a.hp - b.hp);
    const target = inRange[0];
    if (foe.range[1] > 1) sfx.shoot(); else sfx.hit();
    damage(foe, target);
    if (target.hp > 0) {
      const [lo, hi] = rangeOf(target);
      if (dist(foe, target) >= lo && dist(foe, target) <= hi) {
        setTimeout(() => { if (foe.hp > 0 && target.hp > 0) { damage(target, foe, { bonus: -2 }); checkEnd(); } }, 300);
      }
    }
  }
}

// ---- update / draw ----
function update(dt) {
  S.t += dt;
  if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
  for (const u of S.units) {
    u.px += (u.x - u.px) * Math.min(1, dt * 7);
    u.py += (u.y - u.py) * Math.min(1, dt * 7);
    u.flash = Math.max(0, u.flash - dt);
  }
  for (const f of S.floats) { f.y -= 42 * dt; f.t -= dt; }
  S.floats = S.floats.filter((f) => f.t > 0);
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; }
  S.particles = S.particles.filter((p) => p.life > 0);
}
function rr2(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(t, x, y, size = 18, color = '#fff', align = 'left', weight = 700) {
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(t, x, y);
}
function drawTile(x, y) {
  const px = GX + x * TILE, py = GY + y * TILE, terr = tileAt(x, y);
  const checker = (x + y) % 2 === 0;
  const base = { '.': checker ? '#5d7d4a' : '#547243', f: '#3d6038', h: '#8a7a52', r: '#6b6f78', w: '#2e6b96' }[terr];
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
  // deterministic speckle
  ctx.fillStyle = 'rgba(255,255,255,.07)';
  for (let i = 0; i < 4; i++) {
    const sx = px + ((x * 37 + y * 17 + i * 23) % 60) + 5, sy = py + ((x * 13 + y * 41 + i * 19) % 60) + 5;
    ctx.fillRect(sx, sy, 4, 3);
  }
  if (terr === 'f') {
    for (const [tx, ty, s] of [[18, 44, 1], [46, 50, 0.8], [34, 30, 0.65]]) {
      ctx.fillStyle = '#4a3520'; ctx.fillRect(px + tx - 3, py + ty, 6, 12);
      ctx.fillStyle = '#24482e';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - 34 * s);
      ctx.lineTo(px + tx - 16 * s, py + ty + 2); ctx.lineTo(px + tx + 16 * s, py + ty + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2f5c3a';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - 42 * s);
      ctx.lineTo(px + tx - 11 * s, py + ty - 12 * s); ctx.lineTo(px + tx + 11 * s, py + ty - 12 * s);
      ctx.closePath(); ctx.fill();
    }
  } else if (terr === 'h') {
    ctx.fillStyle = '#a08c5e';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 58); ctx.lineTo(px + 36, py + 16); ctx.lineTo(px + 64, py + 58);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9b98a';
    ctx.beginPath(); ctx.moveTo(px + 36, py + 16); ctx.lineTo(px + 48, py + 34); ctx.lineTo(px + 28, py + 36);
    ctx.closePath(); ctx.fill();
  } else if (terr === 'r') {
    ctx.fillStyle = '#8b9099';
    ctx.fillRect(px + 10, py + 34, 14, 30); ctx.fillRect(px + 46, py + 22, 14, 42);
    ctx.fillRect(px + 6, py + 28, 58, 9);
    ctx.fillStyle = '#6f747e'; ctx.fillRect(px + 26, py + 52, 20, 12);
  } else if (terr === 'w') {
    ctx.strokeStyle = 'rgba(190,230,255,.65)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20, off = Math.sin(S.t * 2.2 + x + i * 2) * 5;
      ctx.beginPath(); ctx.moveTo(px + 8 + off, wy);
      ctx.quadraticCurveTo(px + 24 + off, wy - 6, px + 40 + off, wy);
      ctx.quadraticCurveTo(px + 54 + off, wy + 6, px + 66 + off, wy); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(10,18,12,.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}
function drawUnit(u) {
  if (u.hp <= 0) return;
  const cx = GX + u.px * TILE + TILE / 2;
  const cy = GY + u.py * TILE + TILE / 2 + Math.sin(S.t * 3 + u.bob) * 2;
  const done = u.side === 'player' && u.acted;
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 7, 0, 0, 6.29); ctx.fill();
  // token disc
  const g = ctx.createRadialGradient(cx - 8, cy - 12, 6, cx, cy, 30);
  g.addColorStop(0, u.flash > 0 ? '#ffffff' : u.accent);
  g.addColorStop(0.45, u.flash > 0 ? '#ffb0a0' : u.color);
  g.addColorStop(1, u.color);
  ctx.globalAlpha = done ? 0.55 : 1;
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 27, 0, 6.29); ctx.fill();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = u.side === 'player' ? '#ffe9b8' : '#ff7a6b';
  ctx.stroke();
  ctx.globalAlpha = 1;
  text(u.glyph, cx, cy + 11, 32, u.kind === 'cleric' ? '#7a5a1e' : 'rgba(12,18,26,.88)', 'center', 900);
  if (u.shield > 0) {
    ctx.strokeStyle = 'rgba(140,200,255,.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 33, 0, 6.29); ctx.stroke();
  }
  // hp bar
  const w = 52, pct = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(8,14,20,.78)'; rr2(cx - w / 2 - 2, cy + 30, w + 4, 11, 5); ctx.fill();
  ctx.fillStyle = pct > 0.5 ? '#57c785' : pct > 0.25 ? '#ffd94d' : '#e2453c';
  if (pct > 0) { rr2(cx - w / 2, cy + 32, w * pct, 7, 3); ctx.fill(); }
  text(u.hp + '', cx, cy + 41, 10.5, '#fff', 'center', 900);
  if (S.selected === u) {
    ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 3.4;
    const px = GX + u.x * TILE, py = GY + u.y * TILE;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
}
function panel(x, y, w, h, alpha = 0.9) {
  ctx.fillStyle = 'rgba(14,20,32,' + alpha + ')'; rr2(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,184,.28)'; ctx.lineWidth = 1.6; rr2(x, y, w, h, 14); ctx.stroke();
}
function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, cv.height);
  bg.addColorStop(0, '#1c2739'); bg.addColorStop(1, '#10161f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  // header
  text('⚑ BANNER OF THE HOLLOW VALE', 56, 48, 27, '#ffe9b8', 'left', 900);
  if (S.phase !== 'title') {
    text(BATTLES[S.battle].name + ' · Turn ' + S.turn + ' · ' +
      (S.side === 'player' ? 'Your move' : 'Enemy turn'),
      56, 78, 17, '#cfe0ee', 'left', 700);
    const foes = S.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
    text('☠ ' + foes + ' foes left', 700, 48, 19, '#ff9a8a', 'right', 900);
  }
  text('[E] End turn   [Q] Ability   [W] Wait   [Tab] Next hero', 1224, 48, 15, 'rgba(255,255,255,.85)', 'right', 700);
  // board frame
  ctx.fillStyle = '#0d141d'; rr2(GX - 10, GY - 10, COLS * TILE + 20, ROWS * TILE + 20, 16); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y);
  // reachable + targets
  if (S.phase === 'battle' && S.side === 'player' && S.selected) {
    for (const k of S.reachable.keys()) {
      const [x, y] = k.split(',').map(Number);
      if (x === S.selected.x && y === S.selected.y) continue;
      ctx.fillStyle = 'rgba(87,184,232,.42)';
      ctx.fillRect(GX + x * TILE + 3, GY + y * TILE + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(GX + x * TILE + TILE / 2, GY + y * TILE + TILE / 2, 5, 0, 6.29); ctx.fill();
    }
    const marks = S.abilityMode ? abilityTargets(S.selected) : S.targets;
    for (const v of marks) {
      ctx.strokeStyle = S.abilityMode && v.side === 'player' ? '#8fe3a8' : '#ff5040';
      ctx.lineWidth = 4;
      const px = GX + v.x * TILE, py = GY + v.y * TILE;
      ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
      text(S.abilityMode ? '✦' : '⚔', px + TILE - 14, py + 24, 20, '#ffe14d', 'center', 900);
    }
  }
  if (S.hover && S.phase === 'battle') {
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.4;
    ctx.strokeRect(GX + S.hover.x * TILE + 2, GY + S.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  for (const u of S.units) drawUnit(u);
  for (const p of S.particles) {
    ctx.globalAlpha = clamp(p.life * 1.6, 0, 1); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1;
  }
  for (const f of S.floats) {
    ctx.globalAlpha = clamp(f.t, 0, 1);
    text(f.text, f.x, f.y, 24, f.color, 'center', 900); ctx.globalAlpha = 1;
  }
  drawSidePanel();
  if (S.banner && S.phase !== 'title') {
    ctx.globalAlpha = clamp(S.banner.t / 0.5, 0, 1);
    panel(240, 300, 560, 104, 0.88);
    text(S.banner.text, 520, 348, 36, '#ffffff', 'center', 900);
    text(S.banner.sub, 520, 382, 18, '#ffe9b8', 'center', 700);
    ctx.globalAlpha = 1;
  }
  if (S.phase === 'title') drawTitle();
  if (S.phase === 'victory' || S.phase === 'defeat' || S.phase === 'battleWon') drawEnd();
}
function drawSidePanel() {
  const x = 880, w = 344;
  panel(x, 104, w, 576);
  const u = S.selected || (S.hover && unitAt(S.hover.x, S.hover.y));
  if (u && S.phase !== 'title') {
    text(u.glyph + ' ' + u.name, x + 24, 146, 23, '#ffffff', 'left', 900);
    text(u.role + (u.side === 'enemy' ? ' · enemy' : ' · hero'), x + 24, 172, 16, '#cfe0ee', 'left', 600);
    // hp
    ctx.fillStyle = 'rgba(255,255,255,.16)'; rr2(x + 24, 186, w - 48, 16, 8); ctx.fill();
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#57c785' : '#e2453c';
    rr2(x + 24, 186, (w - 48) * clamp(u.hp / u.maxHp, 0, 1), 16, 8); ctx.fill();
    text('HP ' + u.hp + ' / ' + u.maxHp, x + w / 2, 199, 13.5, '#0d141d', 'center', 900);
    const [lo, hi] = rangeOf(u);
    const rows = [
      ['⚔ Attack', u.atk], ['🛡 Defence', u.def + (u.shield ? ' (+' + u.shield + ')' : '')],
      ['👢 Move', u.move], ['◎ Range', lo === hi ? lo : lo + '–' + hi],
      ['🌲 Terrain', TERRAIN[tileAt(u.x, u.y)].name + (TERRAIN[tileAt(u.x, u.y)].cover ? ' (+' + TERRAIN[tileAt(u.x, u.y)].cover + ' cover)' : '')],
    ];
    rows.forEach(([k, v], i) => {
      text(k, x + 24, 234 + i * 28, 16.5, '#cfe0ee', 'left', 600);
      text(String(v), x + w - 24, 234 + i * 28, 16.5, '#ffffff', 'right', 900);
    });
    if (u.ability) {
      ctx.fillStyle = S.abilityMode ? 'rgba(255,225,77,.22)' : 'rgba(255,255,255,.07)';
      rr2(x + 24, 382, w - 48, 64, 11); ctx.fill();
      text('✦ [Q] ' + u.ability, x + 40, 410, 18, '#ffe14d', 'left', 900);
      text(CLASSES[u.kind].abilityDesc, x + 40, 434, 14.5, '#e6f2f8', 'left', 600);
    }
    if (u.side === 'player' && !u.acted && S.side === 'player') {
      text(u.moved ? 'Now attack, use [Q], or [W] wait.' : 'Click a blue tile to move.',
        x + 24, 474, 15.5, '#9fd0ff', 'left', 700);
    }
  } else {
    text('Select a hero', x + 24, 150, 22, '#ffffff', 'left', 900);
    text('Blue tiles: movement (forest & hills cost 2).', x + 24, 182, 15, '#cfe0ee', 'left', 600);
    text('Red rings: enemies in weapon range.', x + 24, 206, 15, '#cfe0ee', 'left', 600);
    text('Forest & ruins grant +2 cover, hills +1', x + 24, 230, 15, '#cfe0ee', 'left', 600);
    text('and +1 range for ranged heroes.', x + 24, 254, 15, '#cfe0ee', 'left', 600);
  }
  // hero roster
  text('YOUR BANNER', x + 24, 504, 14, '#ffe9b8', 'left', 900);
  S.units.filter((v) => v.side === 'player').forEach((v, i) => {
    const y = 532 + i * 28;
    ctx.fillStyle = v.color; ctx.beginPath(); ctx.arc(x + 36, y - 6, 11, 0, 6.29); ctx.fill();
    text(v.glyph, x + 36, y - 1, 14, 'rgba(12,18,26,.9)', 'center', 900);
    text(v.name, x + 56, y, 15.5, v.hp > 0 ? '#ffffff' : '#7d8b96', 'left', 700);
    text(v.hp > 0 ? (v.acted ? 'done' : 'ready') + ' · ' + v.hp + ' HP' : 'fallen',
      x + w - 24, y, 14.5, v.hp > 0 ? (v.acted ? '#8a97a5' : '#8fe3a8') : '#e88a8a', 'right', 700);
  });
  // log
  text('BATTLE LOG', x + 24, 648, 13, '#ffe9b8', 'left', 900);
  // (log lines drawn below panel content area if space; keep last 1 visible)
  if (S.log[0]) text(S.log[0].slice(0, 44), x + 24, 668, 13.5, '#cfe0ee', 'left', 600);
}
function drawTitle() {
  ctx.fillStyle = 'rgba(8,12,20,.55)'; ctx.fillRect(0, 0, W, H);
  text('⚑', 640, 150, 64, '#ffe14d', 'center', 900);
  text('BANNER OF THE', 640, 224, 58, '#ffffff', 'center', 900);
  text('HOLLOW VALE', 640, 292, 76, '#ffe9b8', 'center', 900);
  text('Four heroes. Three battles. One haunted valley.', 640, 336, 23, '#cfe0ee', 'center', 700);
  panel(350, 366, 580, 178, 0.9);
  const lines = [
    '♞  Click a hero — blue tiles are movement',
    '⚔  Click a red-ringed enemy to strike (they strike back)',
    '✦  [Q] signature ability · [E] end turn · [W] wait',
    '🌲  Forest & ruins = cover · hills = +1 range',
  ];
  lines.forEach((l, i) => text(l, 640, 408 + i * 36, 19, '#eaf2f8', 'center', 700));
  ctx.globalAlpha = 0.72 + Math.sin(S.t * 4) * 0.28;
  text('PRESS ENTER OR CLICK TO RAISE THE BANNER', 640, 606, 26, '#ffffff', 'center', 900);
  ctx.globalAlpha = 1;
}
function drawEnd() {
  ctx.fillStyle = 'rgba(8,12,20,.5)'; ctx.fillRect(0, 0, W, H);
  panel(340, 190, 600, 330, 0.95);
  const won = S.phase !== 'defeat';
  text(S.phase === 'victory' ? '⚑ THE VALE IS FREE' : S.phase === 'battleWon' ? '⚔ BATTLE WON' : '☠ THE BANNER FALLS',
    640, 262, 42, won ? '#ffe9b8' : '#ff9a8a', 'center', 900);
  const heroes = S.units.filter((u) => u.side === 'player');
  const rows = [
    ['Battle', BATTLES[S.battle].name],
    ['Turns taken', S.turn],
    ['Foes destroyed', S.kills],
    ['Heroes standing', heroes.filter((u) => u.hp > 0).length + ' / 4'],
    ['Party HP', heroes.reduce((a, u) => a + Math.max(0, u.hp), 0)],
  ];
  rows.forEach(([k, v], i) => {
    text(k, 440, 322 + i * 38, 19, '#cfe0ee', 'left', 600);
    text(String(v), 840, 322 + i * 38, 19, '#ffffff', 'right', 900);
  });
  text(S.phase === 'battleWon' ? 'PRESS ENTER — NEXT BATTLE' : 'PRESS ENTER TO PLAY AGAIN',
    640, 496, 23, '#ffd94d', 'center', 900);
}

// ---- input ----
function toTile(e) {
  const rect = cv.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) * devicePixelRatio - ox) / scale;
  const my = ((e.clientY - rect.top) * devicePixelRatio - oy) / scale;
  const x = Math.floor((mx - GX) / TILE), y = Math.floor((my - GY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}
cv.addEventListener('pointermove', (e) => { S.hover = toTile(e); });
cv.addEventListener('pointerdown', (e) => {
  audio();
  if (S.phase === 'title') { S.kills = 0; startBattle(0); return; }
  if (S.phase === 'battleWon') { startBattle(S.battle + 1, true); return; }
  if (S.phase === 'victory' || S.phase === 'defeat') { S.kills = 0; startBattle(0); return; }
  const t = toTile(e);
  if (t) { S.cursor = t; clickTile(t.x, t.y); }
});
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'enter' || k === ' ') {
    e.preventDefault(); audio();
    if (S.phase === 'title') { S.kills = 0; startBattle(0); }
    else if (S.phase === 'battleWon') startBattle(S.battle + 1, true);
    else if (S.phase === 'victory' || S.phase === 'defeat') { S.kills = 0; startBattle(0); }
    else if (S.phase === 'battle') clickTile(S.cursor.x, S.cursor.y);
    return;
  }
  if (S.phase !== 'battle') return;
  const dirs = { arrowup: [0, -1], w: null, arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
  if (k.startsWith('arrow')) {
    e.preventDefault();
    const d = dirs[k];
    S.cursor.x = clamp(S.cursor.x + d[0], 0, COLS - 1);
    S.cursor.y = clamp(S.cursor.y + d[1], 0, ROWS - 1);
    S.hover = { ...S.cursor };
  } else if (k === 'e') endTurn();
  else if (k === 'q' && S.selected && !S.selected.acted && S.side === 'player') {
    audio();
    if (S.selected.kind === 'knight') useAbility(S.selected, S.selected);
    else {
      S.abilityMode = !S.abilityMode; refreshSelection();
      log(S.abilityMode ? 'Choose a target for ' + S.selected.ability + '.' : 'Ability cancelled.');
    }
  } else if (k === 'w' && S.selected && S.side === 'player') {
    log(S.selected.name + ' waits.'); afterAction(S.selected);
  } else if (k === 'tab') {
    e.preventDefault();
    const ready = S.units.filter((u) => u.side === 'player' && u.hp > 0 && !u.acted);
    if (ready.length) {
      const i = ready.indexOf(S.selected);
      select(ready[(i + 1) % ready.length]);
    }
  }
});

// ---- screenshot poses ----
const shot = params.get('shot');
if (shot) {
  S.frozen = true;
  if (shot === 'title') {
    startBattle(0); S.phase = 'title'; S.banner = null; S.selected = null;
  } else if (shot === 'play') {
    startBattle(0); S.banner = null; S.turn = 3; S.kills = 2;
    const [knight, archer, mage, cleric] = S.units;
    knight.x = 5; knight.y = 4; knight.px = 5; knight.py = 4; knight.hp = 27;
    archer.x = 5; archer.y = 3; archer.px = 5; archer.py = 3;
    mage.x = 3; mage.y = 5; mage.px = 3; mage.py = 5; mage.acted = true;
    cleric.x = 3; cleric.y = 6; cleric.px = 3; cleric.py = 6;
    const foes = S.units.filter((u) => u.side === 'enemy');
    foes[0].x = 8; foes[0].y = 3; foes[0].px = 8; foes[0].py = 3; foes[0].hp = 9;
    foes[1].x = 8; foes[1].y = 5; foes[1].px = 8; foes[1].py = 5;
    foes[2].x = 6; foes[2].y = 5; foes[2].px = 6; foes[2].py = 5; foes[2].hp = 14;
    foes[3].hp = 0; foes[4].x = 9; foes[4].y = 2; foes[4].px = 9; foes[4].py = 2;
    select(archer);
    log('Wren sights the Hollow Skeleton across the ford.');
  } else if (shot === 'throne') {
    startBattle(2); S.banner = null; S.turn = 5; S.kills = 11;
    const [knight, archer, mage, cleric] = S.units;
    knight.x = 5; knight.y = 4; knight.px = 5; knight.py = 4; knight.hp = 19; knight.shield = 6;
    archer.x = 3; archer.y = 5; archer.px = 3; archer.py = 5; archer.hp = 15;
    mage.x = 7; mage.y = 5; mage.px = 7; mage.py = 5;
    cleric.x = 5; cleric.y = 6; cleric.px = 5; cleric.py = 6; cleric.hp = 21;
    select(mage);
    log('Ilya readies a Fireball for the Hollow King.');
  } else if (shot === 'victory') {
    startBattle(2); S.banner = null; S.turn = 8; S.kills = 20;
    for (const u of S.units) if (u.side === 'enemy') u.hp = 0;
    S.units[0].hp = 22; S.units[1].hp = 12; S.units[2].hp = 0; S.units[3].hp = 17;
    S.phase = 'victory'; S.selected = null;
  }
} else {
  startBattle(0); S.phase = 'title'; S.banner = null; S.selected = null;
}
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(S.frozen ? 0.016 : dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
