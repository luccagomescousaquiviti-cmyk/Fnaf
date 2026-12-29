import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ROOMS, DOORS, center, neighbors } from './map.js';
import { createGame, step, action, hourOf, IDS, NAMES, NIGHTS } from './sim.js';
import { buildWorld, WALL_H } from './world.js';
import { buildAnimatronic, animate, setDetail } from './animatronics.js';
import { setTextureSize } from './textures.js';
import { initAudio, setVolume, startNight, stopNight, setLoops, sfx } from './audio.js';
import { hostRoom, joinRoom, BROKERS } from './net.js';

const $ = id => document.getElementById(id);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('bf.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('bf.' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};
const opts = store.get('opts', { q: 'medium', fps: 45, vol: 80 });
const brokers = window.BF_BROKERS || BROKERS;   // testes usam um servidor local

/* ---------- renderização ---------- */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.q !== 'low', powerPreference: 'high-performance' });
renderer.shadowMap.enabled = opts.q !== 'low'; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x030305); scene.fog = new THREE.FogExp2(0x0b0a12, .028);
const camera = new THREE.PerspectiveCamera(62, 16 / 9, .08, 60);
let world, chars = {}, composer, bloom, gtao, grade, lights = {}, dust, cones = [];

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, cam: { value: 0 }, glitch: { value: 0 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float time,cam,glitch;varying vec2 v;
    float r(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5453);}
    void main(){vec2 u=v;
      if(glitch>0.){float band=step(.82,r(vec2(floor(v.y*24.),floor(time*30.))));u.x+=band*(r(vec2(time,floor(v.y*24.)))-.5)*.18*glitch;}
      float ab=.0012+glitch*.012;vec3 c=vec3(texture2D(tDiffuse,u+vec2(ab,0.)).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-vec2(ab,0.)).b);
      float l=dot(c,vec3(.299,.587,.114));
      c=mix(c,c*vec3(.86,1.,1.12),1.-smoothstep(0.,.5,l));c=mix(c,c*vec3(1.1,1.02,.9),smoothstep(.45,1.,l));c=(c-.5)*1.07+.5;
      if(cam>.5){c=mix(vec3(l),c,.3)*vec3(.95,1.08,.98)*1.25;c*=.88+.12*sin(v.y*700.);c+=(r(v+fract(time))-.5)*(.08+glitch*.7);}
      else c+=(r(v+fract(time))-.5)*.035;
      vec2 d=v-.5;c*=1.-dot(d,d)*.85;gl_FragColor=vec4(c,1.);}`,
};

function build() {
  setTextureSize({ low: 128, medium: 256, high: 512 }[opts.q]); setDetail({ low: .5, medium: .75, high: 1.15 }[opts.q]);
  world = buildWorld(scene);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .22;
  for (const id of IDS) { chars[id] = buildAnimatronic(id); scene.add(chars[id]); }
  // conjunto fixo de luzes, reposicionado conforme a sala vista (mantém o custo constante)
  lights.hemi = new THREE.HemisphereLight(0x8890b8, 0x3a261c, .55); scene.add(lights.hemi);
  const spot = (color, intensity, angle, shadow) => { const s = new THREE.SpotLight(color, intensity, 30, angle, .65, 1.3);
    if (shadow && opts.q !== 'low') { s.castShadow = true; s.shadow.mapSize.setScalar(opts.q === 'high' ? 1024 : 512); s.shadow.bias = -.0004; s.shadow.normalBias = .03; s.shadow.radius = 4; }
    scene.add(s, s.target); return s; };
  lights.key = spot(0xffd5a0, 40, 1.25, true);
  lights.fill = new THREE.PointLight(0x7d8fd0, 6, 16, 1.5); scene.add(lights.fill);
  lights.bounce = new THREE.PointLight(0xb0603a, 4, 14, 1.6); scene.add(lights.bounce);   // luz indireta quente
  lights.door = { L: spot(0xfff0c8, 0, .7, false), R: spot(0xfff0c8, 0, .7, false) };
  for (const [side, x] of [['L', -4.5], ['R', 4.5]]) { const l = lights.door[side]; l.position.set(x, 3.2, 1.3); l.target.position.set(x * .86, .6, -.2); }
  // facho volumétrico
  const coneMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { a: { value: .1 } }, vertexShader: 'varying float h;varying vec3 n,e;void main(){h=uv.y;n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);e=-m.xyz;gl_Position=projectionMatrix*m;}',
    fragmentShader: 'uniform float a;varying float h;varying vec3 n,e;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.);gl_FragColor=vec4(vec3(1.,.85,.6),a*f*h*h);}' });
  cones = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.25, 1.5, 3.1, 24, 1, true), coneMat()); scene.add(m); return m; });
  // poeira no ar
  const N = { low: 120, medium: 350, high: 700 }[opts.q], p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) p.set([(Math.random() - .5) * 12, Math.random() * 3.3, (Math.random() - .5) * 12], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(p, 3));
  dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xcabfa8, size: .018, transparent: true, opacity: .55, depthWrite: false })); scene.add(dust);

  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  if (opts.q === 'high') { gtao = new GTAOPass(scene, camera, 640, 360); gtao.updateGtaoMaterial({ radius: .35, distanceExponent: 1.5, thickness: 1, samples: 8 }); gtao.blendIntensity = .9; composer.addPass(gtao); }
  if (opts.q !== 'low') { bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), .45, .5, .85); composer.addPass(bloom); }
  composer.addPass(new OutputPass()); grade = new ShaderPass(GradeShader); composer.addPass(grade);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  const ratio = Math.min(devicePixelRatio, { low: .8, medium: 1.15, high: 1.6 }[opts.q]) * Math.min(1, 1100 / Math.max(w, h) * (opts.q === 'high' ? 1.4 : 1));
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer?.setPixelRatio(ratio); composer?.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------- estado da sessão ---------- */
let game = null, mode = 'menu', room = null, players = [], night = 1, levels = NIGHTS[0];
let camRoom = 'stage', monitorOn = false, yaw = 0, lastEvent = 0, paused = false, glitch = 0, scare = null, netTimer = 0, time = 0;
const myId = () => room?.myId || 'host';
const show = id => { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id); };
let toastTimer; function toast(text) { $('toast').textContent = text; $('toast').classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.add('hidden'), 3500); }

function act(a) {
  if (mode !== 'play') return;
  if (room && !room.isHost) room.act(a); else action(game, a, myId());
}
function setMonitor(on) {
  if (!game || game.blackout) on = false;
  if (on === monitorOn) return;
  monitorOn = on; glitch = .35; sfx.cam(); act({ type: 'monitor', cam: on ? camRoom : null });
  if (on) for (const s of ['L', 'R']) act({ type: 'light', side: s, on: false });
}
function selectCam(id) { camRoom = id; glitch = .3; sfx.cam(); act({ type: 'monitor', cam: id }); }

function startGame(cfg) {
  night = cfg.night; levels = cfg.levels;
  game = createGame(levels); mode = 'play'; monitorOn = false; camRoom = 'stage'; yaw = 0; lastEvent = 0; paused = false; scare = null;
  for (const id of IDS) { chars[id].userData.shown = null; chars[id].userData.scare = 0; }
  for (const d of Object.values(world.doors)) d.pos = 0;
  show(null); $('hud').classList.remove('hidden'); $('monitor').classList.add('hidden');
  $('pauseBtn').style.display = 'block'; initAudio(); startNight();
}
function toMenu() {
  room?.close(); room = null; game = null; mode = 'menu'; stopNight(); $('hud').classList.add('hidden'); show('menu');
}
function finish() {
  mode = 'end'; stopNight(); $('hud').classList.add('hidden');
  const win = game.over === 'win';
  if (win) { const u = store.get('unlocked', 1); if (night >= 1 && night <= 5) store.set('unlocked', Math.max(u, night + 1)); }
  $('endTitle').textContent = win ? '06:00 — VOCÊ SOBREVIVEU!' : 'FIM DE JOGO';
  $('endText').textContent = win ? (night === 7 ? 'Noite personalizada vencida.' : `Noite ${night} concluída.`) + (room ? ` Equipe: ${players.map(p => p.name).join(', ')}.` : '')
    : `${NAMES[game.killer]} invadiu o escritório às 0${hourOf(game)}:00.`;
  const host = !room || room.isHost;
  $('againBtn').classList.toggle('hidden', !host); $('nextBtn').classList.toggle('hidden', !(host && win && night < 6));
  if (room?.isHost) room.reopen();
  show('end');
}

/* ---------- eventos de som e efeitos ---------- */
const panOf = r => Math.max(-1, Math.min(1, center(r)[0] / 8));
const near = r => Math.max(.15, 1 - Math.hypot(...center(r)) / 40) * (monitorOn && camRoom === r ? 1.3 : 1);
function handle(e) {
  const d = e.door && DOORS[e.door], pan = d ? Math.sign(d.x) * .8 : e.side === 'L' ? -.8 : .8;
  if (e.type === 'door') sfx.door(pan, d.office ? 1 : .45);
  if (e.type === 'jam') sfx.jam();
  if (e.type === 'step') { sfx.step(panOf(e.room), near(e.room)); if (monitorOn && (e.room === camRoom)) glitch = .8; }
  if (e.type === 'near') sfx.near(pan);
  if (e.type === 'bang') sfx.bang(pan, d.office ? 1 : .5);
  if (e.type === 'forced') sfx.forced(pan);
  if (e.type === 'run') sfx.run(-.8);
  if (e.type === 'kitchen') sfx.kitchen(monitorOn && camRoom === 'kitchen' ? 1.4 : .7);
  if (e.type === 'curtain') sfx.curtain(monitorOn && camRoom === 'theater' ? 1 : .5);
  if (e.type === 'sting') sfx.sting();
  if (e.type === 'blackout') { sfx.blackout(); monitorOn = false; }
  if (e.type === 'win') sfx.win();
  if (e.type === 'jumpscare') { sfx.scream(); scare = { id: e.who, t: 0 }; monitorOn = false; $('hud').classList.add('hidden'); try { navigator.vibrate?.(900); } catch { /* sem vibração */ } }
}

/* ---------- posicionamento dos animatrônicos ---------- */
const HOME = { stage: { bento: [0, -32], lila: [-2.3, -31.8], tico: [2.3, -31.8], faisca: [3.8, -31.8] }, theater: { faisca: [-11.9, -20] } };
const OFF = { bento: [.4, .5], lila: [-.6, -.3], tico: [.7, -.5], faisca: [-.3, .7] };
const CAMS = {
  stage: [[3.6, 3.0, -26.6], [-.5, 1.2, -32]], dining: [[5.5, 3.2, -14.5], [-1.5, .8, -21.5]], theater: [[-6.5, 3.0, -17], [-12, 1.2, -20.5]],
  workshop: [[-6.5, 3.0, -26.6], [-11.5, .9, -32]], westHall: [[-3.4, 3.0, 1.4], [-4.8, 1, -7]], storage: [[-6.5, 3.0, -4.5], [-10.5, .8, -9]],
  eastHall: [[3.4, 3.0, 1.4], [4.8, 1, -7]], kitchen: [[6.5, 3.1, -16.5], [11, .9, -21]], restrooms: [[6.5, 3.1, -4.5], [10, .8, -9.5]],
};
function spotFor(a) {
  if (a.inside > 0) return { p: [a.id === 'lila' ? -1.8 : 1.8, -1.45], look: [0, 1.8], room: 'office' };
  if (a.at) return { p: [a.at === 'L' ? -3.65 : 3.65, -.1], look: [0, .9], room: a.at === 'L' ? 'westHall' : 'eastHall' };
  if (a.id === 'faisca' && a.room === 'theater') return { p: [[-11.9, -11.3, -10.8, -9.6][a.stage], -20], look: [-6, -17], room: 'theater', hidden: a.stage === 0 };
  if (a.run > 0) { const k = 1 - a.run / 2.8; return { p: [-4.3, -13 + k * 12.6], look: [-4.3, 3], room: 'westHall', running: true }; }
  const home = HOME[a.room]?.[a.id], c = center(a.room), cam = CAMS[a.room][0];
  return { p: home || [c[0] + OFF[a.id][0] * (a.room.endsWith('Hall') ? .8 : 2), c[1] + OFF[a.id][1] * 2], look: [cam[0], cam[2]], room: a.room };
}
function placeChars(dt) {
  for (const id of IDS) {
    const a = game.anims[id], m = chars[id], u = m.userData, s = spotFor(a);
    if (scare?.id === id) continue;
    const key = s.room + (a.at || '') + (a.inside > 0);
    if (u.shown !== key) { u.walk = u.shown && !s.running ? 1 : 0; u.shown = key;
      // entra andando pela sala
      m.position.set(s.p[0] + (u.walk ? (s.look[0] > s.p[0] ? -.5 : .5) : 0), 0, s.p[1] - (u.walk && !a.at ? .8 : 0)); }
    const dx = s.p[0] - m.position.x, dz = s.p[1] - m.position.z, dist = Math.hypot(dx, dz);
    if (s.running) { u.walk = 1.6; m.position.set(s.p[0], 0, s.p[1]); m.rotation.y = 0; }
    else if (dist > .03) { const v = Math.min(dist, .7 * dt); m.position.x += dx / dist * v; m.position.z += dz / dist * v; m.rotation.y = Math.atan2(dx, dz); u.walk = 1; }
    else { u.walk = 0; m.rotation.y = Math.atan2(s.look[0] - m.position.x, s.look[1] - m.position.z); }
    m.position.y = id !== 'faisca' && a.room === 'stage' && !a.at ? .4 : (id === 'faisca' && a.room === 'theater') ? .3 * (a.stage < 3) : 0;
    m.visible = !s.hidden;
    animate(m, time, dt);
  }
}

/* ---------- câmera e iluminação ---------- */
function setView(dt) {
  const viewing = monitorOn && !scare ? camRoom : 'office';
  const hidden = viewing === 'office' ? ['office', 'westHall', 'eastHall'] : [viewing, ...neighbors(viewing).map(n => n.room), ...(viewing.endsWith('Hall') ? ['office'] : [])];
  for (const [id, g] of Object.entries(world.rooms)) g.visible = hidden.includes(id);
  const powered = !game || !game.blackout;
  if (viewing === 'office') {
    camera.fov = 66; camera.position.set(0, 1.62, 1.75);
    camera.rotation.set(-.07, yaw, 0, 'YXZ');
    lights.key.position.set(.3, 3.25, .9); lights.key.target.position.set(0, .4, -.8);
    lights.fill.position.set(-2.2, 2.2, 1.5); lights.bounce.position.set(.6, 1.2, -1.2);
  } else {
    const [p, t] = CAMS[viewing]; camera.fov = 70; camera.position.set(...p);
    camera.lookAt(t[0] + Math.sin(time * .35) * .8, t[1], t[2]);
    const [cx, cz] = center(viewing);
    lights.key.position.set(cx, 3.25, cz); lights.key.target.position.set(cx + .01, 0, cz - .5);
    lights.fill.position.set(p[0] * .8 + cx * .2, 2.6, p[2] * .8 + cz * .2); lights.bounce.position.set(t[0], 1.1, t[2]);
  }
  // com o monitor aberto o mapa ocupa a direita: desloca a imagem para a esquerda
  if (viewing === 'office') camera.clearViewOffset(); else camera.setViewOffset(innerWidth, innerHeight, innerWidth * .17, 0, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
  const flicker = Math.random() < .02 ? .35 : 1;
  lights.hemi.intensity = powered ? (viewing === 'office' ? .5 : .75) : .06;
  lights.key.intensity = powered ? (viewing === 'office' ? 17 : 38) * flicker : 0;
  lights.fill.intensity = powered ? 6 : .5; lights.bounce.intensity = powered ? 4 : 0;
  for (const side of ['L', 'R']) lights.door[side].intensity = viewing === 'office' && game?.lights[side] ? 45 * flicker : 0;
  for (const [id, m] of Object.entries(world.lamps)) m.emissiveIntensity = powered ? (id === viewing ? 1.4 * flicker : .8) : 0;
  const vc = viewing === 'office' ? [0, .3] : center(viewing);
  cones[0].position.set(vc[0], 1.75, vc[1]); cones[0].visible = powered; cones[0].material.uniforms.a.value = .07 * flicker;
  ['L', 'R'].forEach((side, i) => { const c = cones[i + 1]; c.position.set(i ? 4.3 : -4.3, 1.75, .3); c.visible = viewing === 'office' && !!game?.lights[side]; c.material.uniforms.a.value = .22 * flicker; });
  dust.position.set(vc[0], 0, vc[1]); dust.rotation.y = time * .015;
  grade.uniforms.cam.value = viewing === 'office' ? 0 : 1;
}

function updateWorld(dt) {
  const powered = !game?.blackout;
  for (const [id, d] of Object.entries(world.doors)) {
    const goal = game?.doors[id] ? 1 : 0; d.pos += Math.max(-dt * 2.6, Math.min(dt * 2.6, goal - d.pos));
    d.leaf.scale.y = Math.max(.001, d.pos); d.leaf.position.y = 2.5 * (1 - d.pos); d.leaf.visible = d.pos > .01;
    d.led.emissive.setHex(!powered ? 0x000000 : goal ? 0xff2222 : 0x22ff55);
    const v = world.rooms[d.data.a].visible || world.rooms[d.data.b].visible; d.group.visible = v;
  }
  for (const s of world.spinners) if (powered || !s.needsPower) s.o.rotation[s.axis] += s.speed * dt;
  const open = (game?.anims.faisca.stage || 0) / 3 * (game?.anims.faisca.room === 'theater' ? 1 : .9);
  world.curtain.forEach((c, i) => { const s = i ? 1 : -1; c.position.z += (-20 + s * open * 1.1 - c.position.z) * Math.min(1, dt * 3); c.scale.z = 1 - open * .5; c.position.z = c.position.z; });
  world.sky.uniforms.t.value = time;
}

/* ---------- jumpscare ---------- */
function updateScare(dt) {
  scare.t += dt;
  const m = chars[scare.id], k = Math.min(1, scare.t / .28), u = m.userData;
  u.scare = 1; u.walk = 0; m.visible = true;
  const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), d = 2.2 - k * 1.15;
  m.position.set(camera.position.x + fwd.x * d + Math.sin(time * 47) * .035, camera.position.y - 1.83 * u.body.scale.y + Math.sin(time * 61) * .03 - (1 - k) * .35, camera.position.z + fwd.z * d);
  m.rotation.y = Math.atan2(-fwd.x, -fwd.z);
  animate(m, time, dt);
  camera.rotation.z = Math.sin(time * 53) * .03;
  lights.bounce.position.copy(camera.position).addScaledVector(fwd, -.2); lights.bounce.position.x += .9; lights.bounce.position.y -= .5; lights.bounce.intensity = .7 + Math.random() * 1.3;
  lights.key.intensity = 9; lights.fill.intensity = 2; if (bloom) bloom.strength = .15;
  grade.uniforms.glitch.value = scare.t > .9 ? (scare.t - .9) * 2 : .12;
  $('flash').style.opacity = scare.t > 1.45 ? Math.min(1, (scare.t - 1.45) * 4) : 0;
  if (scare.t > 1.9) { $('flash').style.opacity = 0; u.scare = 0; scare = null; if (bloom) bloom.strength = .45; finish(); }
}

/* ---------- interface ---------- */
const MAP = { x0: -15, z0: -35, w: 30, h: 39 };
const mx = x => (x - MAP.x0) / MAP.w * 100 + '%', mz = z => (z - MAP.z0) / MAP.h * 100 + '%';
const camBtns = {}, doorBtns = {}, whoTags = {};
{
  const map = $('map');
  for (const [id, r] of Object.entries(ROOMS)) {
    const [x0, x1, z0, z1] = r.r, d = document.createElement('div'); d.className = 'room';
    Object.assign(d.style, { left: mx(x0), top: mz(z0), width: (x1 - x0) / MAP.w * 100 + '%', height: (z1 - z0) / MAP.h * 100 + '%' }); map.appendChild(d);
    let [cx, cz] = center(id); if (id.endsWith('Hall')) cz += 2.3;
    if (!r.cam) { const t = document.createElement('div'); t.className = 'who'; t.textContent = 'VOCÊ'; Object.assign(t.style, { left: mx(cx), top: mz(cz - 1) }); map.appendChild(t); continue; }
    const b = document.createElement('button'); b.className = 'cam'; b.innerHTML = 'CAM<br>' + r.cam; b.dataset.cam = id;
    Object.assign(b.style, { left: mx(cx), top: mz(cz) }); b.onclick = () => selectCam(id); map.appendChild(b); camBtns[id] = b;
    const w = document.createElement('div'); w.className = 'who'; Object.assign(w.style, { left: mx(cx), top: mz(cz + 1.8) }); map.appendChild(w); whoTags[id] = w;
  }
  for (const [id, d] of Object.entries(DOORS)) {
    const b = document.createElement('button'); b.className = 'door'; b.dataset.door = id; b.title = d.name;
    Object.assign(b.style, { left: mx(d.x), top: mz(d.z) }); b.onclick = () => act({ type: 'door', id }); map.appendChild(b); doorBtns[id] = b;
  }
}
for (const side of ['L', 'R']) {
  $('door' + side).onclick = () => act({ type: 'door', id: side });
  const l = $('light' + side);
  l.addEventListener('pointerdown', e => { l.setPointerCapture(e.pointerId); act({ type: 'light', side, on: true }); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) l.addEventListener(ev, () => { if (game?.lights[side]) act({ type: 'light', side, on: false }); else if (room && !room.isHost) act({ type: 'light', side, on: false }); });
}
$('camBtn').onclick = () => setMonitor(!monitorOn);
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = e.clientX; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', e => { if (drag !== null && !monitorOn) { yaw = Math.max(-1.15, Math.min(1.15, yaw + (e.clientX - drag) / innerWidth * 2.6)); drag = e.clientX; } });

const noiseCtx = $('static').getContext('2d'), noiseImg = noiseCtx.createImageData(160, 90);
function updateUI() {
  const h = hourOf(game);
  $('hour').textContent = `0${h}:00`; $('nightLabel').textContent = night === 7 ? 'Personalizada' : 'Noite ' + night;
  $('pct').textContent = Math.ceil(game.power);
  $('usage').innerHTML = '<i></i>'.repeat(game.usage);
  for (const side of ['L', 'R']) { $('door' + side).classList.toggle('on', game.doors[side]); $('light' + side).classList.toggle('lit', game.lights[side]); }
  $('monitor').classList.toggle('hidden', !monitorOn);
  $('sideL').classList.toggle('hidden', monitorOn); $('sideR').classList.toggle('hidden', monitorOn);
  $('camBtn').textContent = monitorOn ? '▼ FECHAR ▼' : '▲ MONITOR ▲'; $('camBtn').disabled = !!game.blackout;
  $('camBtn').style.left = monitorOn ? '22%' : '50%'; $('camBtn').style.width = monitorOn ? '34%' : '44%';
  $('power').style.bottom = monitorOn ? '60px' : '8px';
  const names = Object.fromEntries(players.map(p => [p.id, p.name]));
  $('team').textContent = room ? 'Equipe: ' + players.map(p => `${p.name} ${game.over === 'dead' ? '✖' : game.mon[p.id] ? '📷' + ROOMS[game.mon[p.id]].cam : '●'}`).join('  ') : '';
  if (monitorOn) {
    $('camName').innerHTML = `<b>●</b> CAM ${ROOMS[camRoom].cam} — ${ROOMS[camRoom].name}`;
    for (const [id, b] of Object.entries(camBtns)) { b.classList.toggle('sel', id === camRoom); whoTags[id].textContent = Object.entries(game.mon).filter(([p, r]) => r === id && p !== myId()).map(([p]) => names[p] || '?').join(', '); }
    for (const [id, b] of Object.entries(doorBtns)) b.classList.toggle('on', game.doors[id]);
    const d = noiseImg.data; for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = Math.random() * 255; d[i + 3] = 255; } noiseCtx.putImageData(noiseImg, 0, 0);
  }
}

/* ---------- menus ---------- */
function nightMenu() {
  const unlocked = store.get('unlocked', 1), list = $('nightList'); list.innerHTML = ''; $('custom').classList.add('hidden');
  for (let n = 1; n <= 6; n++) { const b = document.createElement('button'); b.textContent = n <= unlocked ? 'Noite ' + n : `🔒 Noite ${n}`; b.disabled = n > unlocked; b.dataset.night = n;
    b.onclick = () => begin({ night: n, levels: NIGHTS[n - 1] }); list.appendChild(b); }
  const c = document.createElement('button'); c.textContent = 'Personalizada'; c.id = 'customBtn'; list.appendChild(c);
  c.onclick = () => { const box = $('custom'); box.classList.remove('hidden'); const lv = store.get('custom', [5, 5, 5, 5]); box.innerHTML = '';
    IDS.forEach((id, i) => { const row = document.createElement('label'); row.innerHTML = `${NAMES[id]}: <b>${lv[i]}</b><br><input type="range" min="0" max="20" value="${lv[i]}">`;
      row.querySelector('input').oninput = e => { lv[i] = +e.target.value; row.querySelector('b').textContent = lv[i]; }; box.appendChild(row); });
    const go = document.createElement('button'); go.textContent = 'Começar'; go.id = 'goCustom'; go.onclick = () => { store.set('custom', lv); begin({ night: 7, levels: lv }); }; box.appendChild(go); };
  show('nights');
}
function begin(cfg) { if (room) room.start(cfg); startGame(cfg); }

const handlers = {
  onPlayers(list) { players = list.map(p => ({ id: p.id, name: p.name }));
    $('playerList').innerHTML = ''; for (const p of players) { const d = document.createElement('div'); d.textContent = `● ${p.name}${p.id === 'host' ? ' (anfitrião)' : ''}`; $('playerList').appendChild(d); }
    $('lobbyMsg').textContent = `${players.length}/4 jogadores` + (room?.isHost === false ? ' — esperando o anfitrião' : players.length < 2 ? ' — chame pelo menos 1 amigo' : '');
    $('startBtn').disabled = players.length < 2; },
  onAction(a, id) { if (game && mode === 'play') action(game, a, id); },
  onLeave(id) { if (game) delete game.mon[id]; toast('Um jogador saiu.'); },
  onStart(cfg) { startGame(cfg); },
  onState(s) {
    if (!game || mode !== 'play') return;
    const mine = game.mon[myId()]; game = s; if (monitorOn && !s.blackout && mine) game.mon[myId()] = camRoom;
  },
  onEnd(why) { toast(why); room = null; toMenu(); },
};
function enterLobby(r) { room = r; mode = 'lobby'; $('roomCode').textContent = r.code; $('startBtn').classList.toggle('hidden', !r.isHost); handlers.onPlayers(r.isHost ? r.players : players); show('lobby'); }
async function connect(fn) {
  const name = $('nick').value.trim() || 'Guarda' + Math.floor(Math.random() * 90 + 10); store.set('nick', name); initAudio();
  $('multiMsg').textContent = 'Conectando…'; $('createBtn').disabled = $('joinBtn').disabled = true;
  try { enterLobby(await fn(name)); $('multiMsg').textContent = ''; }
  catch (e) { $('multiMsg').textContent = 'Não deu: ' + e.message + ' (verifique a internet)'; }
  $('createBtn').disabled = $('joinBtn').disabled = false;
}
$('soloBtn').onclick = () => { initAudio(); nightMenu(); };
$('multiBtn').onclick = () => { $('nick').value = store.get('nick', ''); $('multiMsg').textContent = ''; show('multi'); };
$('createBtn').onclick = () => connect(n => hostRoom(n, handlers, brokers));
$('joinBtn').onclick = () => connect(n => joinRoom($('codeInput').value, n, handlers, brokers));
$('startBtn').onclick = nightMenu;
$('leaveBtn').onclick = toMenu;
$('shareBtn').onclick = () => { const text = `Entre na minha sala no Plantão na Fornalha: ${room.code}`;
  if (window.Android) window.Android.share(text); else if (navigator.share) navigator.share({ text }).catch(() => {}); else navigator.clipboard?.writeText(room.code).then(() => toast('Código copiado')); };
for (const b of document.querySelectorAll('.back')) b.onclick = () => room && mode === 'lobby' ? show('lobby') : show('menu');
$('optBtn').onclick = () => show('options'); $('helpBtn').onclick = () => show('help');
function markOptions() { for (const b of document.querySelectorAll('[data-q]')) b.classList.toggle('on', b.dataset.q === opts.q); for (const b of document.querySelectorAll('[data-fps]')) b.classList.toggle('on', +b.dataset.fps === opts.fps); $('vol').value = opts.vol; }
for (const b of document.querySelectorAll('[data-q]')) b.onclick = () => { if (opts.q === b.dataset.q) return; opts.q = b.dataset.q; store.set('opts', opts); location.reload(); };
for (const b of document.querySelectorAll('[data-fps]')) b.onclick = () => { opts.fps = +b.dataset.fps; store.set('opts', opts); markOptions(); };
$('vol').oninput = e => { opts.vol = +e.target.value; setVolume(opts.vol / 100); store.set('opts', opts); };
$('pauseBtn').onclick = () => { if (mode !== 'play') return; paused = !room; show('pause'); };
$('resumeBtn').onclick = () => { paused = false; show(null); };
$('quitBtn').onclick = toMenu; $('endMenuBtn').onclick = toMenu;
$('againBtn').onclick = () => begin({ night, levels });
$('nextBtn').onclick = () => begin({ night: night + 1, levels: NIGHTS[night] });
window.bfBack = () => { if (mode === 'play') $('pauseBtn').onclick(); else if (mode !== 'menu') toMenu(); else if ($('menu').classList.contains('hidden')) show('menu'); else window.Android?.exit(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !room) $('pauseBtn').onclick(); });

/* ---------- laço principal ---------- */
let last = performance.now(), acc = 0, simLast = performance.now();
// a simulação do anfitrião usa relógio próprio para não depender da taxa de quadros
setInterval(() => {
  const now = performance.now(); let dt = Math.min(1, (now - simLast) / 1000); simLast = now;
  if (!game || mode !== 'play' || paused || (room && !room.isHost)) return;
  while (dt > 0 && !game.over) { const s = Math.min(.1, dt); step(game, s * (window.BF_SPEED || 1)); dt -= s; }
  if (room?.isHost && (netTimer += 1) >= 3) { netTimer = 0; room.send({ t: 'state', s: game }); }
  if (room?.isHost && game.over) room.send({ t: 'state', s: game });
}, 66);

function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < 1000 / opts.fps - 2) return;
  const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
  if (game && mode === 'play') {
    for (const e of game.events) if (e.n > lastEvent) { lastEvent = e.n; handle(e); }
    if (game.blackout && monitorOn) monitorOn = false;
    if (game.over === 'win') { finish(); }
  }
  if (game && mode === 'play') {
    placeChars(dt); setView(dt); updateWorld(dt); updateUI();
    const danger = IDS.some(i => game.anims[i].at || game.anims[i].run > 0) ? 1 : hourOf(game) / 9;
    setLoops({ monitor: monitorOn, light: game.lights.L || game.lights.R, power: !game.blackout, danger });
    glitch = Math.max(0, glitch - dt); grade.uniforms.glitch.value = monitorOn ? glitch + (Math.random() < .008 ? .5 : 0) : 0;
    if (game.blackout && game.blackout.t < 9) { chars.bento.position.set(-3.5, 0, -.1); chars.bento.rotation.y = 1.2; chars.bento.visible = true; chars.bento.userData.iris.emissiveIntensity = 3; }
    if (scare) updateScare(dt);
  } else if (mode !== 'play') {
    // fundo do menu: o palco
    camera.clearViewOffset();
    for (const [id, g] of Object.entries(world.rooms)) g.visible = id === 'stage';
    for (const d of Object.values(world.doors)) d.group.visible = d.data.a === 'stage' || d.data.b === 'stage';
    camera.fov = 55; camera.position.set(Math.sin(time * .15) * 1.2, 2, -26.8); camera.lookAt(0, 1.6, -32); camera.updateProjectionMatrix();
    for (const id of IDS) { const [x, z] = HOME.stage[id]; chars[id].position.set(x, .4, z); chars[id].rotation.y = 0; chars[id].visible = true; animate(chars[id], time, dt); }
    lights.key.position.set(0, 3.25, -29); lights.key.target.position.set(0, 0, -32); lights.key.intensity = 34; lights.hemi.intensity = .5;
    lights.fill.position.set(-4, 2.5, -28); lights.bounce.position.set(3, 1, -31); lights.door.L.intensity = lights.door.R.intensity = 0;
    cones[0].position.set(0, 1.75, -31); cones[1].visible = cones[2].visible = false; dust.position.set(0, 0, -30); world.sky.uniforms.t.value = time;
    grade.uniforms.cam.value = 0; grade.uniforms.glitch.value = 0;
  }
  grade.uniforms.time.value = time % 100;
  composer.render();
}

setTimeout(() => {
  build(); markOptions(); setVolume(opts.vol / 100); show('menu'); requestAnimationFrame(frame); console.log('BF-PRONTO');
  window.BF = { get game() { return game; }, get mode() { return mode; }, get monitor() { return monitorOn; }, get room() { return room; }, renderer, scene };
}, 50);
