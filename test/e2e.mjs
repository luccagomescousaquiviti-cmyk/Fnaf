// Joga no navegador com toques de verdade (tela de celular deitado).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { startBroker } from './broker.mjs';
const { chromium } = createRequire(process.env.PW_PATH || import.meta.url)('playwright');
const url = new URL('../www/index.html', import.meta.url).href;
const server = await startBroker(9802);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const shots = process.env.SHOTS || '/tmp/shots';
async function device(q = 'medium') {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(q => { window.BF_BROKERS = ['ws://127.0.0.1:9802']; if (!localStorage.getItem('bf.opts')) localStorage.setItem('bf.opts', JSON.stringify({ q, fps: 30, vol: 50 })); }, q);
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' || (/THREE|WebGL/.test(m.text()) && !/Performance/.test(m.text()))) errors.push(m.text()); });
  await p.goto(url); await p.waitForSelector('#soloBtn');
  return p;
}
const shot = async (p, n) => { await p.waitForTimeout(900); await p.screenshot({ path: `${shots}/${n}.png` }); };
const G = (p, expr) => p.evaluate(expr);
const p = await device(process.env.Q || 'medium');
await shot(p, '01-menu');
await p.tap('#soloBtn'); await shot(p, '02-noites');
await p.tap('[data-night="1"]'); await shot(p, '03-escritorio');
for (const s of ['L', 'R']) { await p.tap('#door' + s); await p.waitForFunction(s => BF.game.doors[s], s); await shot(p, '04-porta' + s); await p.tap('#door' + s); await p.waitForFunction(s => !BF.game.doors[s], s); }
// luz (segurar) com animatrônico na porta, olhando para o lado
await G(p, () => { BF.game.anims.lila.at = 'L'; BF.game.anims.lila.room = 'westHall'; BF.game.anims.lila.timer = 999; BF.game.anims.tico.at = 'R'; BF.game.anims.tico.room = 'eastHall'; BF.game.anims.tico.timer = 999; });
for (const [side, from, to] of [['L', 250, 600], ['R', 600, 250]]) {
  await p.mouse.move(from, 180); await p.mouse.down(); await p.mouse.move(to, 180, { steps: 5 }); await p.mouse.up();
  const b = await p.locator('#light' + side).boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down();
  await p.waitForFunction(s => BF.game.lights[s], side); await shot(p, '05-luz' + side); await p.mouse.up(); await p.waitForFunction(s => !BF.game.lights[s], side);
  await p.mouse.move(to, 180); await p.mouse.down(); await p.mouse.move(from, 180, { steps: 5 }); await p.mouse.up();
}
await G(p, () => { for (const a of Object.values(BF.game.anims)) { a.at = null; a.wait = 999; } BF.game.anims.lila.room = 'stage'; BF.game.anims.tico.room = 'stage'; });
await p.tap('#camBtn');
let i = 0;
for (const cam of ['stage', 'dining', 'theater', 'workshop', 'westHall', 'storage', 'eastHall', 'kitchen', 'restrooms']) {
  await p.tap(`[data-cam="${cam}"]`); await p.waitForFunction(c => Object.values(BF.game.mon)[0] === c, cam); await shot(p, `06-cam${++i}-${cam}`);
}
const doors = await p.locator('#map .door').evaluateAll(l => l.map(e => e.dataset.door)); assert.equal(doors.length, 10);
for (const d of doors) { await p.tap(`[data-door="${d}"]`); await p.waitForFunction(d => BF.game.doors[d], d); }
await p.tap('[data-cam="dining"]'); await shot(p, '07-salao-portas-fechadas');
for (const d of doors) { await p.tap(`[data-door="${d}"]`); await p.waitForFunction(d => !BF.game.doors[d], d); }
await p.tap('#camBtn');
assert(await G(p, () => BF.game.power < 100));
console.log('portas, luzes e 9 câmeras OK; chamadas de desenho:', await G(p, () => BF.renderer.info.render.calls));
// movimento autônomo
await G(p, () => { for (const a of Object.values(BF.game.anims)) { a.wait = 0; a.level = 20; } window.BF_SPEED = 8; });
await p.waitForFunction(() => Object.values(BF.game.anims).filter(a => a.room !== 'stage' && a.room !== 'theater').length >= 2 || BF.game.over);
console.log('animatrônicos se movem OK');
await p.waitForSelector('#end:not(.hidden)'); assert(await G(p, () => BF.game.over === 'dead')); await shot(p, '08-derrota'); console.log('derrota OK');
await G(p, () => { window.BF_SPEED = 1; });
await p.tap('#againBtn'); await p.waitForFunction(() => BF.mode === 'play');
await G(p, () => { BF.game.anims.bento.room = 'dining'; for (const a of Object.values(BF.game.anims)) { a.wait = 9999; a.level = 0; } });
await p.tap('#camBtn'); await p.tap('[data-cam="dining"]'); await shot(p, '09-bento-salao'); await p.tap('#camBtn');
await G(p, () => { BF.game.anims.tico.inside = 3; }); await p.waitForTimeout(3600); await shot(p, '10-jumpscare');
await p.waitForSelector('#end:not(.hidden)'); await p.tap('#againBtn');
await G(p, () => { BF.game.power = 0.001; }); await p.waitForFunction(() => BF.game.blackout); await shot(p, '11-apagao');
await p.tap('#doorL'); await p.waitForTimeout(500); assert(await G(p, () => !BF.game.doors.L));
await G(p, () => { BF.game.t = 359.9; }); await p.waitForSelector('#end:not(.hidden)'); assert(await G(p, () => BF.game.over === 'win')); await shot(p, '12-vitoria');
await p.reload(); await p.waitForSelector('#soloBtn'); await p.tap('#soloBtn'); assert(await p.locator('[data-night="2"]').isEnabled()); console.log('vitória, apagão e progresso salvo OK');
// dois aparelhos
const a = await device('low'), b = await device('low');
await a.tap('#multiBtn'); await a.fill('#nick', 'Ana'); await a.tap('#createBtn'); await a.waitForSelector('#lobby:not(.hidden)');
const code = await a.textContent('#roomCode');
await b.tap('#multiBtn'); await b.fill('#nick', 'Bia'); await b.fill('#codeInput', code); await b.tap('#joinBtn'); await b.waitForSelector('#lobby:not(.hidden)');
await a.waitForFunction(() => document.querySelectorAll('#playerList div').length === 2); await shot(a, '13-sala');
await a.tap('#startBtn'); await a.tap('[data-night="1"]'); await b.waitForFunction(() => BF.mode === 'play');
await b.tap('#doorL'); await a.waitForFunction(() => BF.game.doors.L); await b.waitForFunction(() => BF.game.doors.L);
await b.tap('#camBtn'); await b.tap('[data-cam="kitchen"]'); await a.waitForFunction(() => Object.values(BF.game.mon).includes('kitchen'));
await a.tap('#camBtn'); await shot(a, '14-anfitriao-monitor');
await a.evaluate(() => { BF.game.t = 130; BF.game.power = 50; }); await b.waitForFunction(() => BF.game.t > 129 && BF.game.power < 51);
await a.evaluate(() => { BF.game.anims.tico.inside = 1; }); await b.waitForSelector('#end:not(.hidden)'); await shot(b, '15-convidado-derrota');
console.log('multiplayer entre dois aparelhos OK');
await browser.close(); server.close();
console.log('erros:', errors.length ? [...new Set(errors)].slice(0, 8) : 'nenhum');
process.exit(errors.length ? 1 : 0);
