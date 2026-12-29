// Planta da Pizzaria Bella Fornalha. x0,x1,z0,z1 em metros; o escritório olha para -z.
export const ROOMS = {
  office:    { name: 'Escritório',       r: [-3, 3, -2, 3] },
  stage:     { name: 'Palco Principal',  r: [-6, 6, -34, -26], cam: 1 },
  dining:    { name: 'Salão de Festas',  r: [-6, 6, -26, -14], cam: 2 },
  theater:   { name: 'Teatro da Cortina',r: [-14, -6, -24, -16], cam: 3 },
  workshop:  { name: 'Oficina',          r: [-14, -6, -34, -26], cam: 4 },
  westHall:  { name: 'Corredor Oeste',   r: [-6, -3, -14, 2], cam: 5 },
  storage:   { name: 'Depósito',         r: [-13, -6, -12, -4], cam: 6 },
  eastHall:  { name: 'Corredor Leste',   r: [3, 6, -14, 2], cam: 7 },
  kitchen:   { name: 'Cozinha',          r: [6, 14, -24, -16], cam: 8 },
  restrooms: { name: 'Banheiros',        r: [6, 13, -12, -4], cam: 9 },
};
// axis 'x' = porta em parede que corre no eixo x; 'z' = parede que corre no eixo z.
export const DOORS = {
  L:  { a: 'westHall', b: 'office',   x: -3,  z: 0,   axis: 'z', office: true, name: 'Porta Esquerda' },
  R:  { a: 'eastHall', b: 'office',   x: 3,   z: 0,   axis: 'z', office: true, name: 'Porta Direita' },
  sd: { a: 'stage',    b: 'dining',   x: 0,   z: -26, axis: 'x', name: 'Palco' },
  sw: { a: 'stage',    b: 'workshop', x: -6,  z: -30, axis: 'z', name: 'Oficina' },
  dt: { a: 'dining',   b: 'theater',  x: -6,  z: -20, axis: 'z', name: 'Teatro' },
  dk: { a: 'dining',   b: 'kitchen',  x: 6,   z: -20, axis: 'z', name: 'Cozinha' },
  dw: { a: 'dining',   b: 'westHall', x: -4.5,z: -14, axis: 'x', name: 'Acesso Oeste' },
  de: { a: 'dining',   b: 'eastHall', x: 4.5, z: -14, axis: 'x', name: 'Acesso Leste' },
  ws: { a: 'westHall', b: 'storage',  x: -6,  z: -8,  axis: 'z', name: 'Depósito' },
  er: { a: 'eastHall', b: 'restrooms',x: 6,   z: -8,  axis: 'z', name: 'Banheiros' },
};
export const center = id => { const [a, b, c, d] = ROOMS[id].r; return [(a + b) / 2, (c + d) / 2]; };
export const neighbors = room => Object.entries(DOORS).filter(([, d]) => !d.office && (d.a === room || d.b === room))
  .map(([id, d]) => ({ door: id, room: d.a === room ? d.b : d.a }));
export function distance(from, to) {
  const seen = { [from]: 0 }, q = [from];
  while (q.length) { const r = q.shift(); if (r === to) return seen[r];
    for (const n of neighbors(r)) if (seen[n.room] === undefined) { seen[n.room] = seen[r] + 1; q.push(n.room); } }
  return 99;
}
