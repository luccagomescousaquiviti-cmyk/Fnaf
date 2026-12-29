import assert from 'node:assert/strict';
import { createGame, step, action, NIGHTS, HOUR } from '../src/sim.js';
import { DOORS, ROOMS } from '../src/map.js';
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const r of Object.keys(ROOMS)) assert(Object.values(DOORS).some(d => d.a === r || d.b === r), 'sala sem porta ' + r);
let s = createGame(NIGHTS[0]);
for (const id in DOORS) { action(s, { type: 'door', id }); assert(s.doors[id]); action(s, { type: 'door', id }); assert(!s.doors[id]); }
// energia: tudo fechado acaba e apaga
s = createGame([0,0,0,0]); for (const id in DOORS) action(s, { type: 'door', id });
for (let i = 0; i < 3600 && !s.blackout; i++) step(s, 0.1);
assert(s.blackout); assert(Object.values(s.doors).every(v => !v));
// vitória sem inimigos
s = createGame([0,0,0,0], rng(3)); s.anims.bento.level = 0;
for (let i = 0; i < 4000 && !s.over; i++) step(s, 0.1, () => 0.999); assert.equal(s.over, 'win');
// derrota sem fazer nada
let dead = 0; for (let k = 1; k <= 50; k++) { const r = rng(k*77); s = createGame(NIGHTS[4], r); while (!s.over) step(s, 0.1, r); if (s.over === 'dead') dead++; }
assert(dead >= 48, 'parado deveria perder: ' + dead);
// robô defensivo: fecha porta só quando há alguém; mede se dá para vencer
for (let n = 0; n < 6; n++) { let w = 0, p = 0; for (let k = 1; k <= 200; k++) {
  const r = rng(k * 131 + n); s = createGame(NIGHTS[n], r);
  while (!s.over) {
    const A = Object.values(s.anims);
    for (const side of ['L','R']) { const need = A.some(a => a.at === side) || (side === 'L' && (s.anims.faisca.run > 0)); if (need !== s.doors[side]) action(s, { type: 'door', id: side }); }
    action(s, { type: 'monitor', cam: (s.t % 9) < 1.5 ? 'theater' : null });
    step(s, 0.1, r);
  }
  if (s.over === 'win') { w++; p += s.power; } }
  console.log('noite', n + 1, 'vitorias', w / 2 + '%', 'energia média', (p / (w || 1)).toFixed(0));
  assert(w > 0);
}
console.log('sim OK');
