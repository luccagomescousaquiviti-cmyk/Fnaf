// Regras do jogo, sem gráficos: o anfitrião (ou o jogador solo) é a única autoridade.
import { DOORS, neighbors, distance } from './map.js';

export const HOUR = 60;               // segundos reais por hora do jogo
export const IDS = ['bento', 'lila', 'tico', 'faisca'];
export const NAMES = { bento: 'Bento, o urso', lila: 'Lila, a coelha', tico: 'Tico, o tucano', faisca: 'Faísca, a raposa' };
export const NIGHTS = [[0, 3, 2, 1], [2, 5, 4, 3], [4, 7, 6, 5], [7, 9, 9, 7], [10, 12, 12, 10], [14, 15, 15, 13]];
const EVERY = { bento: 5.6, lila: 4.4, tico: 4.9, faisca: 5.2 };
export const DRAIN = { base: 0.11, officeDoor: 0.2, light: 0.11, monitor: 0.09, extraMonitor: 0.03, door: 0.07 };

export function createGame(levels, rng = Math.random) {
  const doors = {}; for (const id in DOORS) doors[id] = false;
  const s = { t: 0, power: 100, over: null, killer: null, doors, lights: { L: false, R: false },
    mon: {}, anims: {}, blackout: null, usage: 1, events: [], seq: 0, forced: {} };
  IDS.forEach((id, i) => {
    const lv = levels[i] | 0;
    s.anims[id] = { id, level: lv, room: id === 'faisca' ? 'theater' : 'stage', at: null, stage: 0,
      wait: Math.max(8, 48 - lv * 2.5) * (0.7 + rng() * 0.7), timer: 0, bangs: 0, inside: 0, run: 0, blocked: null };
  });
  return s;
}
export const hourOf = s => Math.min(6, Math.floor(s.t / HOUR));
function emit(s, type, data = {}) { s.events.push({ n: ++s.seq, type, ...data }); if (s.events.length > 24) s.events.shift(); }
export const watching = (s, room) => !s.blackout && Object.values(s.mon).includes(room);
export const effLevel = (s, a) => a.level === 0 && hourOf(s) < 3 ? 0 : Math.min(20, a.level + Math.max(0, hourOf(s) - 1));

export function action(s, act, pid = 'p') {
  if (act.type === 'monitor') {
    if (s.blackout || s.over) { delete s.mon[pid]; return; }
    if (act.cam) s.mon[pid] = act.cam; else delete s.mon[pid];
    return;
  }
  if (s.over || s.blackout) return;
  if (act.type === 'door' && DOORS[act.id]) {
    if ((s.forced[act.id] || 0) > s.t) { emit(s, 'jam', { door: act.id }); return; }
    s.doors[act.id] = !s.doors[act.id]; emit(s, 'door', { door: act.id, closed: s.doors[act.id] });
  }
  if (act.type === 'light' && (act.side === 'L' || act.side === 'R')) {
    s.lights[act.side] = !!act.on;
    if (act.on) { emit(s, 'light', { side: act.side });
      if (Object.values(s.anims).some(a => a.at === act.side)) emit(s, 'sting', { side: act.side }); }
  }
}

function drainRate(s) {
  let r = DRAIN.base, bars = 1;
  for (const id in s.doors) if (s.doors[id]) { r += DOORS[id].office ? DRAIN.officeDoor : DRAIN.door; bars++; }
  for (const k of ['L', 'R']) if (s.lights[k]) { r += DRAIN.light; bars++; }
  const m = Object.keys(s.mon).length;
  if (m) { r += DRAIN.monitor + (m - 1) * DRAIN.extraMonitor; bars++; }
  s.usage = bars; return r;
}

function die(s, id) { if (s.over) return; s.over = 'dead'; s.killer = id; s.mon = {}; emit(s, 'jumpscare', { who: id }); }

function retreat(s, a, rng) {
  const options = a.id === 'lila' ? ['dining', 'storage'] : a.id === 'tico' ? ['dining', 'restrooms', 'kitchen'] : ['dining', 'kitchen'];
  a.room = options[Math.floor(rng() * options.length)]; a.at = null; a.bangs = 0; a.wait = 6 + rng() * 8;
  emit(s, 'step', { room: a.room, who: a.id });
}

function goalSide(a, rng) {
  if (a.id === 'lila') return 'L';
  if (a.id === 'tico') return 'R';
  if (!a.goal || rng() < 0.08) a.goal = rng() < 0.3 ? 'L' : 'R';
  return a.goal;
}

function tryMove(s, a, rng) {
  if (rng() * 20 >= effLevel(s, a)) return;
  if (a.id === 'bento' && watching(s, a.room)) return;            // Bento congela quando observado
  const side = goalSide(a, rng), hall = side === 'L' ? 'westHall' : 'eastHall';
  if (a.room === hall && rng() < 0.55) {                          // chegou na porta do escritório
    if (Object.values(s.anims).some(o => o !== a && o.at === side)) return;
    a.at = side; a.timer = Math.max(3.5, 10 - effLevel(s, a) * 0.32) + rng() * 2; a.bangs = 0;
    emit(s, 'near', { side, who: a.id }); return;
  }
  const opts = neighbors(a.room).filter(n => !(n.room === 'stage' || (n.room === 'theater' && a.id !== 'lila')));
  if (!opts.length) return;
  const d0 = distance(a.room, hall);
  const w = opts.map(n => { const d = distance(n.room, hall); return d < d0 ? 3 : d === d0 ? 1 : 0.5; });
  let x = rng() * w.reduce((p, q) => p + q, 0), pick = opts[0];
  for (let i = 0; i < opts.length; i++) { x -= w[i]; if (x <= 0) { pick = opts[i]; break; } }
  if (a.id === 'lila' && rng() < 0.12) {                          // Lila às vezes pula uma sala
    const far = neighbors(pick.room).filter(n => n.room !== 'stage' && n.room !== a.room && !s.doors[n.door] && !s.doors[pick.door]);
    if (far.length) pick = far[Math.floor(rng() * far.length)];
  }
  if (s.doors[pick.door]) { a.blocked = { door: pick.door, to: pick.room, timer: 4 + rng() * 5 }; emit(s, 'bang', { door: pick.door, who: a.id }); return; }
  a.room = pick.room; emit(s, 'step', { room: a.room, who: a.id });
  if (a.id === 'tico' && a.room === 'kitchen') emit(s, 'kitchen', {});
}

function updateFox(s, a, dt, rng) {
  if (a.run > 0) {
    a.run -= dt;
    if (a.run <= 0) {
      if (s.doors.L) { a.bangs++; const cost = 1 + a.bangs * 2; s.power = Math.max(0, s.power - cost);
        emit(s, 'bang', { door: 'L', who: a.id, hard: true });
        a.stage = rng() < 0.3 ? 1 : 0; a.room = 'theater'; a.at = null; a.wait = 8 + rng() * 8; }
      else die(s, a.id);
    }
    return;
  }
  if (a.blocked) {
    a.blocked.timer -= dt;
    if (!s.doors[a.blocked.door] || a.blocked.timer <= 0) { forceOpen(s, a.blocked.door); a.blocked = null; startRun(s, a); }
    return;
  }
  if (a.stage === 3) {
    a.timer -= dt;
    if (a.timer <= 0 || watching(s, 'westHall')) {
      if (s.doors.dt) { a.blocked = { door: 'dt', timer: 6 }; emit(s, 'bang', { door: 'dt', who: a.id }); }
      else startRun(s, a);
    }
    return;
  }
  if (watching(s, 'theater')) { a.wait = Math.max(a.wait, 2.5); return; }
  a.wait -= dt;
  if (a.wait <= 0) { a.wait = EVERY.faisca;
    if (rng() * 20 < effLevel(s, a)) { a.stage++; emit(s, 'curtain', {}); if (a.stage === 3) a.timer = 14 + rng() * 8; } }
}
function startRun(s, a) { a.room = 'westHall'; a.run = 2.8; emit(s, 'run', { side: 'L' }); }
function forceOpen(s, door) { if (s.doors[door]) { s.doors[door] = false; s.forced[door] = s.t + 6; emit(s, 'forced', { door }); } }

export function step(s, dt, rng = Math.random) {
  if (s.over) return;
  s.t += dt;
  if (s.t >= HOUR * 6) { s.over = 'win'; s.mon = {}; s.lights.L = s.lights.R = false; emit(s, 'win'); return; }
  if (s.blackout) {
    s.blackout.t -= dt;
    if (s.blackout.t <= 0) die(s, 'bento');
    return;
  }
  s.power = Math.max(0, s.power - drainRate(s) * dt);
  if (s.power <= 0) {
    for (const id in s.doors) s.doors[id] = false;
    s.lights.L = s.lights.R = false; s.mon = {}; s.usage = 0;
    s.blackout = { t: 9 + rng() * 16 }; emit(s, 'blackout'); return;
  }
  for (const a of Object.values(s.anims)) {
    if (s.over) return;
    if (a.id === 'faisca') { updateFox(s, a, dt, rng); continue; }
    if (a.inside > 0) {                  // já entrou: ataca quando alguém baixa o monitor, ou logo depois
      a.inside -= dt;
      if (a.inside <= 0 || (a.inside < 4.5 && !Object.keys(s.mon).length)) die(s, a.id);
      continue;
    }
    if (a.at) {
      a.timer -= dt;
      if (a.timer <= 0) {
        if (s.doors[a.at]) { emit(s, 'bang', { door: a.at, who: a.id });
          if (++a.bangs >= 2 || rng() < 0.55) retreat(s, a, rng); else a.timer = 2 + rng() * 2; }
        else { a.inside = 5; s.lights[a.at] = false; emit(s, 'enter', { who: a.id }); }
      }
      continue;
    }
    if (a.blocked) {
      a.blocked.timer -= dt;
      if (!s.doors[a.blocked.door]) { a.room = a.blocked.to; a.blocked = null; emit(s, 'step', { room: a.room, who: a.id }); }
      else if (a.blocked.timer <= 0) {
        if (effLevel(s, a) * rng() > 3) { forceOpen(s, a.blocked.door); a.room = a.blocked.to; }
        a.blocked = null;
      }
      continue;
    }
    a.wait -= dt;
    if (a.wait <= 0) { a.wait = EVERY[a.id] * (0.8 + rng() * 0.4); tryMove(s, a, rng); }
  }
}
