// Constrói a pizzaria: uma malha por sala, portas animadas, props e efeitos.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROOMS, DOORS, center } from './map.js';
import { tiles, wall, wood, metal, fur, sign } from './textures.js';

export const WALL_H = 3.4, DOOR_W = 1.7, DOOR_H = 2.5;

export function buildWorld(scene) {
  const M = {
    floorDine: tiles([150, 138, 118], [96, 30, 34], 4, .28, 2), floorHall: tiles([110, 104, 96], [46, 44, 46], 4, .34, 3),
    floorKitchen: tiles([170, 172, 168], [140, 146, 148], 6, .2, 4),
    wDine: wall([150, 128, 98], [96, 36, 34], 5), wHall: wall([108, 114, 102], [58, 70, 72], 6), wOffice: wall([120, 104, 92], [72, 52, 40], 7),
    wKitchen: wall([172, 174, 164], [120, 134, 136], 8), wStage: wall([64, 40, 78], [44, 24, 40], 9),
    ceil: wall([82, 76, 70], [82, 76, 70], 10), wood: wood([128, 82, 46], 11), woodDark: wood([74, 46, 28], 12),
    steel: metal([150, 152, 154], .3, 13), iron: metal([74, 72, 68], .5, 14), rust: metal([112, 92, 70], .65, 15, .6),
    red: fur([130, 18, 30], 16), cloth: fur([190, 178, 160], 17),
    plastic: new THREE.MeshStandardMaterial({ color: 0x18181c, roughness: .35 }),
    cheese: new THREE.MeshStandardMaterial({ color: 0xd9a54a, roughness: .6 }), sauce: new THREE.MeshStandardMaterial({ color: 0x8c2415, roughness: .45 }),
    white: new THREE.MeshStandardMaterial({ color: 0xbdb8aa, roughness: .25 }),
  };
  const rooms = {}, doors = {}, spinners = [], lamps = {};

  const add = (p, geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; p.add(m); return m;
  };
  const box = (p, w, h, d, mat, x, y, z, ry = 0, r = .02) => add(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z, ry);
  const cyl = (p, a, b, h, mat, x, y, z, s = 20) => add(p, new THREE.CylinderGeometry(a, b, h, s), mat, x, y, z);
  const ball = (p, r, mat, x, y, z) => add(p, new THREE.SphereGeometry(r, 18, 12), mat, x, y, z);
  const plane = (p, w, h, mat, x, y, z, ry = 0, rx = 0) => { const m = add(p, new THREE.PlaneGeometry(w, h), mat, x, y, z, ry, rx); m.castShadow = false; return m; };
  const poster = (p, tex, w, h, x, y, z, ry) => plane(p, w, h, new THREE.MeshStandardMaterial({ map: tex, roughness: .7 }), x, y, z, ry);

  // painel de parede com UV proporcional ao tamanho
  function panel(p, w, h, mat, x, y, z, ry, v0 = 0) {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / WALL_H, v0 + uv.getY(i) * h / WALL_H);
    const m = add(p, g, mat, x, y, z, ry); m.castShadow = false; return m;
  }
  function shell(id, floor, wm) {
    const g = new THREE.Group(); g.name = id; scene.add(g); rooms[id] = g;
    const [x0, x1, z0, z1] = ROOMS[id].r, w = x1 - x0, d = z1 - z0, [cx, cz] = center(id);
    for (const [mat, y, rx] of [[floor, 0, -Math.PI / 2], [M.ceil, WALL_H, Math.PI / 2]]) {
      const geo = new THREE.PlaneGeometry(w, d), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3, uv.getY(i) * d / 3);
      const m = add(g, geo, mat, cx, y, cz, 0, rx); m.castShadow = false;
    }
    const sides = [{ axis: 'x', at: z0, a: x0, b: x1, ry: 0, n: 1 }, { axis: 'x', at: z1, a: x0, b: x1, ry: Math.PI, n: -1 },
      { axis: 'z', at: x0, a: z0, b: z1, ry: Math.PI / 2, n: 1 }, { axis: 'z', at: x1, a: z0, b: z1, ry: -Math.PI / 2, n: -1 }];
    for (const s of sides) {
      const holes = Object.values(DOORS).filter(o => o.axis === s.axis && (s.axis === 'x' ? o.z === s.at && (o.a === id || o.b === id) : o.x === s.at && (o.a === id || o.b === id)))
        .map(o => s.axis === 'x' ? o.x : o.z).sort((a, b) => a - b);
      const piece = (a, b, y0, y1) => { if (b - a < .01) return; const u = (a + b) / 2, off = s.at + s.n * .02;
        panel(g, b - a, y1 - y0, wm, s.axis === 'x' ? u : off, (y0 + y1) / 2, s.axis === 'x' ? off : u, s.ry, y0 / WALL_H); };
      let cur = s.a;
      for (const h of holes) { piece(cur, h - DOOR_W / 2, 0, WALL_H); piece(h - DOOR_W / 2, h + DOOR_W / 2, DOOR_H, WALL_H); cur = h + DOOR_W / 2; }
      piece(cur, s.b, 0, WALL_H);
      // rodapé
      const len = s.b - s.a; if (!holes.length) box(g, s.axis === 'x' ? len : .06, .14, s.axis === 'x' ? .06 : len, M.woodDark, s.axis === 'x' ? cx : s.at + s.n * .05, .07, s.axis === 'x' ? s.at + s.n * .05 : cz);
    }
    // luminária
    const n = Math.max(1, Math.round(d / 6));
    const lm = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd9a0, emissiveIntensity: 1.2 }); lamps[id] = lm;
    for (let i = 0; i < n; i++) { const z = z0 + d * (i + .5) / n; cyl(g, .28, .4, .14, M.iron, cx, WALL_H - .09, z); add(g, new THREE.CircleGeometry(.26, 24), lm, cx, WALL_H - .17, z, 0, Math.PI / 2); }
    return g;
  }

  shell('office', M.floorHall, M.wOffice); shell('stage', M.wood, M.wStage); shell('dining', M.floorDine, M.wDine);
  shell('theater', M.wood, M.wStage); shell('workshop', M.floorHall, M.wHall); shell('westHall', M.floorHall, M.wHall);
  shell('storage', M.floorHall, M.wHall); shell('eastHall', M.floorHall, M.wHall); shell('kitchen', M.floorKitchen, M.wKitchen); shell('restrooms', M.floorKitchen, M.wKitchen);

  // portas de aço que descem
  const stripes = sign([''], { w: 128, h: 32, bg: '#c9a21a', art: g => { g.fillStyle = '#111'; for (let i = -2; i < 10; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24 + 12, 0); g.lineTo(i * 24 + 44, 32); g.lineTo(i * 24 + 32, 32); g.fill(); } } });
  const stripeMat = new THREE.MeshStandardMaterial({ map: stripes, roughness: .5, metalness: .3 });
  for (const [id, d] of Object.entries(DOORS)) {
    const g = new THREE.Group(); g.position.set(d.x, 0, d.z); g.rotation.y = d.axis === 'z' ? Math.PI / 2 : 0; scene.add(g);
    for (const s of [-1, 1]) box(g, .14, DOOR_H + .2, .26, M.iron, s * (DOOR_W / 2 + .06), (DOOR_H + .2) / 2, 0);
    box(g, DOOR_W + .3, .24, .28, M.iron, 0, DOOR_H + .12, 0);
    const leaf = new THREE.Group(); g.add(leaf);
    box(leaf, DOOR_W, DOOR_H, .09, M.steel, 0, DOOR_H / 2, 0);
    for (let i = 1; i < 7; i++) box(leaf, DOOR_W - .04, .05, .12, M.iron, 0, i * DOOR_H / 7, 0);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) ball(leaf, .025, M.rust, s * (DOOR_W / 2 - .09), .2 + i * .42, .06);
    box(leaf, DOOR_W, .2, .13, stripeMat, 0, .12, 0);
    leaf.position.y = DOOR_H; leaf.scale.y = .001;
    const led = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x22ff55, emissiveIntensity: 2 });
    ball(g, .05, led, DOOR_W / 2 + .06, 1.6, .15); ball(g, .05, led, -DOOR_W / 2 - .06, 1.6, -.15);
    doors[id] = { group: g, leaf, led, pos: 0, data: d };
  }

  /* ---------- escritório ---------- */
  let g = rooms.office;
  box(g, 2.5, .08, .95, M.woodDark, 0, .86, -.65);
  for (const s of [-1, 1]) { box(g, .08, .84, .85, M.iron, s * 1.15, .42, -.65); box(g, .5, .6, .7, M.wood, s * .85, .5, -.65); ball(g, .025, M.steel, s * .85, .55, -.29); }
  // monitor CRT, teclado, caneca, papéis, pizza
  box(g, .62, .46, .42, M.plastic, -.25, 1.17, -.85, .08, .06); box(g, .2, .08, .2, M.plastic, -.25, .93, -.85);
  plane(g, .5, .34, new THREE.MeshStandardMaterial({ color: 0x0a1a14, emissive: 0x1d6a4a, emissiveIntensity: .8, roughness: .1 }), -.233, 1.18, -.632, .08);
  box(g, .55, .03, .2, M.plastic, -.25, .915, -.4, .05);
  for (let i = 0; i < 30; i++) box(g, .037, .015, .035, M.white, -.48 + (i % 10) * .05, .936, -.45 + Math.floor(i / 10) * .045);
  cyl(g, .065, .06, .13, M.sauce, .3, .965, -.42); add(g, new THREE.TorusGeometry(.04, .012, 8, 16), M.sauce, .365, .965, -.42);
  for (let i = 0; i < 4; i++) box(g, .24, .004, .32, M.white, .7 + i * .02, .903 + i * .005, -.5, i * .3);
  cyl(g, .2, .2, .012, M.white, -.95, .906, -.55); add(g, new THREE.CylinderGeometry(.16, .16, .03, 24, 1, false, 0, 4.6), M.cheese, -.95, .927, -.55);
  for (let i = 0; i < 5; i++) cyl(g, .025, .025, .006, M.sauce, -.95 + Math.cos(i) * .09, .946, -.55 + Math.sin(i * 1.7) * .09);
  // ventilador
  const fan = new THREE.Group(); fan.position.set(.82, .9, -.9); fan.rotation.y = -.25; g.add(fan);
  cyl(fan, .13, .15, .05, M.iron, 0, .03, 0); cyl(fan, .025, .025, .24, M.steel, 0, .16, 0);
  cyl(fan, .07, .07, .14, M.iron, 0, .38, -.04).rotation.x = Math.PI / 2;
  for (const r of [.23, .17, .11]) add(fan, new THREE.TorusGeometry(r, .006, 6, 40), M.steel, 0, .38, .1);
  for (let i = 0; i < 12; i++) add(fan, new THREE.CylinderGeometry(.004, .004, .46, 5), M.steel, 0, .38, .1, 0, 0, i * Math.PI / 12);
  const blades = new THREE.Group(); blades.position.set(0, .38, .065); fan.add(blades);
  for (let i = 0; i < 4; i++) { const b = new THREE.Group(); b.rotation.z = i * Math.PI / 2; blades.add(b); const m = add(b, new THREE.SphereGeometry(.09, 16, 8), M.plastic, 0, .105, 0); m.scale.set(.7, 1.1, .12); m.rotation.y = .35; }
  spinners.push({ o: blades, axis: 'z', speed: 18, needsPower: true });
  poster(g, sign(['BELLA FORNALHA', 'Pizza, festa e amigos'], { art: (c, w, h) => { c.fillStyle = '#d9a54a'; c.beginPath(); c.arc(w / 2, h * .36, h * .24, 0, 7); c.fill(); c.fillStyle = '#8c2415'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(w / 2 + Math.cos(i) * h * .14, h * .36 + Math.sin(i) * h * .14, 10, 0, 7); c.fill(); } } }), 1.5, .8, 0, 2.3, -1.96, 0);
  poster(g, sign(['REGRAS', 'Vigie as câmeras', 'Poupe energia'], { bg: '#d8cfb4', fg: '#2a1a14' }), .8, .5, -1.9, 1.9, -1.96, 0);
  poster(g, sign(['PROCURA-SE', 'Guarda noturno'], { bg: '#c9bb94', fg: '#3a1010' }), .7, .55, 1.9, 1.8, -1.96, 0);
  for (const s of [-1, 1]) { box(g, .08, .5, .32, M.iron, s * 2.94, 1.3, -1.15); ball(g, .06, M.sauce, s * 2.88, 1.42, -1.15); ball(g, .06, M.white, s * 2.88, 1.2, -1.15); }
  for (let i = 0; i < 6; i++) add(g, new THREE.TorusGeometry(.5 + i * .12, .012, 6, 40, 2.2), M.plastic, -.8 + i * .3, 3.3, -.9, Math.PI / 2, 0, -2.6);

  /* ---------- palco ---------- */
  g = rooms.stage;
  box(g, 9, .4, 3.4, M.woodDark, 0, .2, -32.2);
  for (let i = 0; i < 46; i++) for (const s of [-1, 1]) cyl(g, .13, .16, 3, M.red, s * (6 - .16 - (i % 23) * .085), 1.9, -33.85 + Math.floor(i / 23) * 2.3, 8);
  for (let i = 0; i < 40; i++) cyl(g, .16, .12, .5, M.red, -5.8 + i * .3, 3.15, -30.45, 8);
  poster(g, sign(['BENTO E A TURMA', 'show a cada hora'], { w: 1024, h: 256, bg: '#1d1438' }), 5, 1.25, 0, 2.3, -33.95, 0);
  const starG = new THREE.OctahedronGeometry(.1), starM = new THREE.MeshStandardMaterial({ color: 0xd9a520, metalness: 1, roughness: .2 });
  for (let i = 0; i < 16; i++) add(g, starG, starM, -5 + (i * 2.7 % 10), 1.6 + (i * 1.3 % 1.4), -33.9);
  for (const x of [-3.5, 0, 3.5]) { cyl(g, .02, .02, 1.3, M.steel, x, 1.05, -30.9); ball(g, .07, M.plastic, x, 1.74, -30.9); }

  /* ---------- salão ---------- */
  g = rooms.dining;
  const hatM = [0x8a1420, 0x1d5c8c, 0xd9a520].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .4 }));
  for (const tx of [-3, .2, 3.4].map(x => x - .2)) for (const tz of [-23.2, -19.8, -16.6]) {
    if (Math.abs(tx) < .5 && tz < -22) continue;
    box(g, 1.7, .06, .9, M.cloth, tx, .8, tz); box(g, 1.72, .22, .92, M.red, tx, .68, tz, 0, .005);
    cyl(g, .07, .1, .66, M.iron, tx, .33, tz);
    for (let i = 0; i < 4; i++) { const x = tx - .6 + i * .4, z = tz + (i % 2 ? .22 : -.22);
      cyl(g, .13, .13, .012, M.white, x, .836, z); add(g, new THREE.ConeGeometry(.07, .2, 20), hatM[i % 3], x + .12, .93, z - .08); cyl(g, .035, .03, .12, hatM[(i + 1) % 3], x - .12, .89, z + .05); }
    for (const s of [-1, 1]) for (const dx of [-.45, .45]) { const cx = tx + dx, cz = tz + s * .78;
      box(g, .42, .06, .42, M.wood, cx, .48, cz); box(g, .42, .48, .05, M.wood, cx, .76, cz + s * .19);
      for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(g, .018, .018, .46, M.iron, cx + a * .17, .23, cz + b * .17, 8); }
  }
  for (let i = 0; i < 60; i++) { const x = -5.7 + i * .195; add(g, new THREE.ConeGeometry(.09, .2, 4), hatM[i % 3], x, 3.02 - Math.sin(i / 60 * Math.PI * 3) ** 2 * .18, -18, 0, Math.PI, 0); }
  poster(g, sign(['FELIZ ANIVERSÁRIO!'], { w: 1024, h: 256, bg: '#3c1030' }), 3.4, .85, 0, 2.75, -25.95, 0);
  // janelas com nuvens volumétricas
  const skyMat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float t;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
      float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){vec3 col=mix(vec3(.05,.07,.16),vec3(.01,.015,.05),v.y);float a=0.;
        for(int i=0;i<10;i++){vec3 p=vec3(v*vec2(4.,3.)+vec2(t*.03,0.),float(i)*.16);float d=smoothstep(.52,.85,n(p)*.65+n(p*2.7)*.35);
          float lit=.12+.5*clamp(d-n(p+vec3(.2,.25,0.))*.6,0.,1.);col=mix(col,vec3(lit*.7,lit*.75,lit),d*(1.-a)*.35);a+=d*(1.-a)*.3;}
        col+=vec3(.9,.92,.8)*smoothstep(.07,.05,distance(v*vec2(1.4,1.),vec2(1.05,.75)))*(1.-a*.7);gl_FragColor=vec4(col,1.);}` });
  for (const [x, ry] of [[-5.96, Math.PI / 2], [5.96, -Math.PI / 2]]) for (const z of [-23.6, -16.4]) {
    plane(g, 2.2, 1.3, skyMat, x, 2.1, z, ry);
    for (const k of [-1.12, 0, 1.12]) box(g, .08, 1.4, .06, M.woodDark, x, 2.1, z + k); for (const y of [1.42, 2.1, 2.78]) box(g, .08, .07, 2.3, M.woodDark, x, y, z);
  }

  /* ---------- teatro da cortina ---------- */
  g = rooms.theater;
  box(g, 3, .3, 5, M.woodDark, -12.4, .15, -20);
  const curtain = [-1, 1].map(s => { const c = new THREE.Group(); c.position.set(-11, 0, -20); g.add(c);
    for (let i = 0; i < 16; i++) cyl(c, .1, .14, 2.9, M.red, (i % 2) * .08, 1.75, s * (.08 + i * .155), 10); return c; });
  box(g, .2, .25, 5.6, M.iron, -11, 3.25, -20);
  poster(g, sign(['EM MANUTENÇÃO', 'não abra a cortina'], { bg: '#c9bb94', fg: '#3a1010' }), 1.1, .7, -10.2, .8, -18.2, Math.PI / 2);
  for (let i = 0; i < 6; i++) box(g, .4, .45, .4, M.wood, -8 + (i % 2) * .5, .22, -22.8 + i * .9, i);

  /* ---------- oficina ---------- */
  g = rooms.workshop;
  box(g, 3.4, .1, 1, M.wood, -11.5, .9, -33.3); for (const x of [-13, -10]) box(g, .1, .9, .9, M.iron, x, .45, -33.3);
  for (let i = 0; i < 4; i++) { const x = -12.8 + i * .85; ball(g, .22, i % 2 ? M.cloth : M.rust, x, 1.17, -33.4); for (const s of [-1, 1]) { ball(g, .045, M.plastic, x + s * .08, 1.2, -33.2); ball(g, .09, M.cloth, x + s * .16, 1.36, -33.4); } }
  for (let i = 0; i < 14; i++) box(g, .05, .03, .3, M.steel, -12.9 + i * .23, .97, -33, i * 1.3);
  for (let i = 0; i < 8; i++) { cyl(g, .05, .05, .7, M.rust, -13.8, .35 + (i % 2) * .1, -31 + i * .5).rotation.z = .3 * (i % 3 - 1); ball(g, .09, M.iron, -13.7, .75, -31 + i * .5); }
  poster(g, sign(['ENDOESQUELETOS', 'peças de reposição'], { bg: '#1c2a22' }), 1.8, .9, -10, 2.2, -33.95, 0);

  /* ---------- depósito e cozinha ---------- */
  const rack = (room, x, z, ry) => { const r = new THREE.Group(); r.position.set(x, 0, z); r.rotation.y = ry; room.add(r);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(r, .06, 2.4, .06, M.iron, sx, 1.2, sz * .28);
    for (let i = 0; i < 4; i++) { box(r, 2.1, .05, .62, M.rust, 0, .25 + i * .65, 0);
      for (let k = 0; k < 5; k++) if ((i + k) % 3) box(r, .34, .28 + (k % 3) * .07, .4, k % 2 ? M.wood : M.cloth, -.8 + k * .4, .42 + i * .65 + (k % 3) * .035, 0, (k - 2) * .08); else { cyl(r, .11, .11, .32, M.sauce, -.8 + k * .4, .45 + i * .65, 0); } } };
  g = rooms.storage; rack(g, -11.6, -11.5, 0); rack(g, -8.6, -11.5, 0); rack(g, -12.5, -8, Math.PI / 2); rack(g, -10, -4.5, Math.PI);
  cyl(g, .04, .04, 2.6, M.wood, -7, 1.3, -4.4, 8).rotation.z = .18; cyl(g, .2, .16, .36, M.iron, -7.4, .18, -4.6);
  g = rooms.kitchen;
  for (let i = 0; i < 4; i++) { const x = 7.4 + i * 1.5; box(g, 1.4, .9, .8, M.steel, x, .45, -23.5); box(g, 1.1, .45, .03, M.plastic, x, .45, -23.08); box(g, .9, .04, .06, M.iron, x, .74, -23.05);
    for (const s of [-.3, .3]) add(g, new THREE.TorusGeometry(.15, .025, 6, 24), M.iron, x + s, .92, -23.5, 0, Math.PI / 2); }
  box(g, 4, .08, 1.2, M.steel, 10.5, .92, -19); for (const x of [8.7, 12.3]) box(g, .08, .9, 1, M.iron, x, .45, -19);
  for (let i = 0; i < 4; i++) { cyl(g, .3, .3, .03, M.cheese, 9.2 + i * .85, .98, -19); for (let k = 0; k < 6; k++) cyl(g, .045, .045, .01, M.sauce, 9.2 + i * .85 + Math.cos(k) * .17, 1, -19 + Math.sin(k) * .17); }
  box(g, 1.2, .8, 6, M.steel, 13.3, 2.6, -20);
  for (let i = 0; i < 9; i++) { const x = 8.5 + i * .5; cyl(g, .008, .008, .35, M.iron, x, 2.35, -19, 6); add(g, new THREE.SphereGeometry(.14 + (i % 3) * .03, 18, 10, 0, 7, Math.PI / 2, Math.PI / 2), M.steel, x, 2.2, -19).material = M.steel; }

  /* ---------- banheiros ---------- */
  g = rooms.restrooms;
  for (let i = 0; i < 4; i++) { box(g, .08, 2.1, 1.8, M.wood, 7 + i * 1.5, 1.15, -11); if (i < 3) { box(g, 1.3, 1.9, .07, M.woodDark, 7.75 + i * 1.5, 1.15, -10.1, i === 1 ? .5 : 0); cyl(g, .22, .17, .42, M.white, 7.75 + i * 1.5, .21, -11.4); box(g, .5, .5, .18, M.white, 7.75 + i * 1.5, .66, -11.85); } }
  for (let i = 0; i < 3; i++) { const x = 8 + i * 1.6; box(g, .7, .14, .45, M.white, x, .9, -4.25); cyl(g, .02, .02, .16, M.steel, x, 1.05, -4.15); plane(g, .7, .9, new THREE.MeshStandardMaterial({ color: 0x8090a0, metalness: 1, roughness: .08 }), x, 1.7, -4.03, Math.PI); }

  /* ---------- corredores ---------- */
  const drawings = [0, 1, 2, 3, 4, 5].map(k => sign([''], { w: 256, h: 256, bg: '#d8d0bc', fg: '#554', art: c => {
    const col = ['#2f6b62', '#b9a9b6', '#2a2833', '#b05428'][k % 4]; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 9;
    c.beginPath(); c.arc(128, 90, 44, 0, 7); c.stroke(); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(128 + s * 38, k % 4 === 1 ? 35 : 48, 16, k % 4 === 1 ? 34 : 16, 0, 0, 7); c.fill(); c.beginPath(); c.arc(128 + s * 17, 84, 7, 0, 7); c.fill(); }
    c.beginPath(); c.arc(128, 100, 20, .3, 2.8); c.stroke(); c.beginPath(); c.moveTo(128, 134); c.lineTo(128, 200); c.lineTo(100, 240); c.moveTo(128, 200); c.lineTo(156, 240); c.moveTo(80, 160); c.lineTo(176, 160); c.stroke(); } }));
  for (const [id, x, s] of [['westHall', -5.96, 1], ['eastHall', 5.96, -1]]) { g = rooms[id];
    [-12, -10.6, -5.6, -4.3, -2.5].forEach((z, i) => poster(g, drawings[(i + (s > 0 ? 0 : 3)) % 6], .55, .55, x, 1.7 + (i % 2) * .15, z, s * Math.PI / 2));
    cyl(g, .07, .07, 16, M.rust, x + s * .25, 3.12, -6, 10).rotation.x = Math.PI / 2;
    cyl(g, .22, .19, .6, M.iron, x + s * .35, .3, -.9); box(g, .3, .42, .12, M.sauce, x + s * .06, 1.4, -11.3, Math.PI / 2);
    for (let i = 0; i < 30; i++) plane(g, .12, .17, M.cloth, x + s * (.3 + (i * 7 % 23) / 10), .006 + i * .0002, -13 + (i * 11 % 29) / 2, i, -Math.PI / 2); }

  /* ---------- junta as malhas paradas de cada sala (menos chamadas de desenho) ---------- */
  const dynamic = new Set([blades, ...curtain]);
  for (const room of Object.values(rooms)) {
    room.updateMatrixWorld(true);
    const byMat = new Map(), used = [];
    room.traverse(o => { if (!o.isMesh) return; for (let p = o; p !== room; p = p.parent) if (dynamic.has(p)) return;
      let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!byMat.has(o.material)) byMat.set(o.material, []); byMat.get(o.material).push(geo); used.push(o); });
    for (const o of used) o.removeFromParent();
    for (const [mat, list] of byMat) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.receiveShadow = true; m.castShadow = true; room.add(m); }
  }
  return { rooms, doors, spinners, lamps, curtain, sky: skyMat, mats: M };
}
