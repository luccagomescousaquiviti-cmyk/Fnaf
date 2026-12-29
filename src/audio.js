// Todo o som é sintetizado (WebAudio): música original, ambiente e efeitos.
let ctx, master, noiseBuf, amb, staticGain, buzzGain, fanGain, musicTimer, tension = 0, volume = .8;
export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = volume; const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
function env(peak, attack, dur, pan = 0) {
  const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(master); } else g.connect(master);
  return g;
}
function tone(freq, dur, { type = 'sine', vol = .2, to, attack = .01, pan = 0, delay = 0 } = {}) {
  if (!ctx) return; const run = () => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime); if (to) o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + dur);
    o.connect(env(vol, attack, dur, pan)); o.start(); o.stop(ctx.currentTime + dur + .05); };
  delay ? setTimeout(run, delay * 1000) : run();
}
function noise(dur, { freq = 1000, q = 1, type = 'bandpass', vol = .3, attack = .005, pan = 0, delay = 0 } = {}) {
  if (!ctx) return; const run = () => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); f.connect(env(vol, attack, dur, pan)); s.start(0, Math.random()); s.stop(ctx.currentTime + dur + .05); };
  delay ? setTimeout(run, delay * 1000) : run();
}
function loop(make) { const g = ctx.createGain(); g.gain.value = 0; g.connect(master); for (const n of make(g)) n.start(); return g; }
function noiseLoop(out, freq, type, q = 1) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; s.connect(f); f.connect(out); return s; }
function osc(out, freq, type = 'sine') { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(out); return o; }

export function startNight() {
  if (!ctx) return; stopNight();
  amb = loop(g => [osc(g, 43), osc(g, 43.7), osc(g, 65.2, 'triangle')]); amb.gain.value = .07;
  fanGain = loop(g => [noiseLoop(g, 420, 'lowpass'), osc(g, 58, 'triangle')]); fanGain.gain.value = .09;
  staticGain = loop(g => [noiseLoop(g, 3200, 'bandpass', .5)]);
  buzzGain = loop(g => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.connect(g); return [osc(f, 120, 'sawtooth'), noiseLoop(f, 2500, 'bandpass', 4)]; });
  // caixinha de música desafinada, melodia sorteada numa escala menor
  const scale = [220, 246.9, 261.6, 293.7, 329.6, 349.2, 415.3, 440]; let i = 3;
  musicTimer = setInterval(() => {
    i = Math.max(0, Math.min(7, i + Math.floor(Math.random() * 5) - 2));
    if (Math.random() < .7) tone(scale[i] * (Math.random() < .2 ? 2 : 1) * (1 + (Math.random() - .5) * .012), 2.6, { vol: .035 + tension * .02, type: 'triangle' });
    if (Math.random() < .07) noise(1.5, { freq: 200 + Math.random() * 500, q: 8, vol: .12, attack: .4, pan: Math.random() * 2 - 1 });   // estalos da pizzaria
    if (tension > .5 && Math.random() < tension) { tone(55, .2, { vol: .22 }); tone(52, .2, { vol: .16, delay: .22 }); }
  }, 820);
}
export function stopNight() {
  clearInterval(musicTimer); for (const g of [amb, fanGain, staticGain, buzzGain]) if (g) g.disconnect(); amb = fanGain = staticGain = buzzGain = null;
}
export function setLoops({ monitor, light, power, danger }) {
  if (!staticGain) return; staticGain.gain.value = monitor ? .025 : 0; buzzGain.gain.value = light ? .07 : 0; fanGain.gain.value = power ? (monitor ? .03 : .09) : 0; amb.gain.value = power ? .07 : .03; tension = danger;
}
export const sfx = {
  click: () => tone(900, .06, { type: 'square', vol: .08 }),
  cam: () => { noise(.22, { freq: 2600, vol: .22 }); tone(1400, .08, { type: 'square', vol: .05 }); },
  door: (pan = 0, vol = 1) => { noise(.45, { freq: 600, q: 2, vol: .35 * vol, pan }); tone(160, .4, { type: 'sawtooth', to: 70, vol: .12 * vol, pan }); noise(.35, { freq: 130, type: 'lowpass', vol: .9 * vol, delay: .36, pan }); tone(520, .5, { type: 'triangle', vol: .08 * vol, delay: .37, pan }); },
  jam: () => tone(110, .25, { type: 'square', vol: .15 }),
  step: (pan = 0, vol = 1) => { for (let i = 0; i < 3; i++) { noise(.18, { freq: 170, type: 'lowpass', vol: .8 * vol, delay: i * .38, pan }); noise(.07, { freq: 2400, q: 6, vol: .1 * vol, delay: i * .38 + .06, pan }); } },
  near: pan => { noise(.6, { freq: 900, q: 12, vol: .25, attack: .2, pan }); tone(75, .9, { type: 'sawtooth', vol: .09, attack: .3, pan }); },
  bang: (pan = 0, vol = 1) => { for (let i = 0; i < 4; i++) { noise(.3, { freq: 110, type: 'lowpass', vol: 1.1 * vol, delay: i * .24, pan }); tone(310 + i * 23, .35, { type: 'square', vol: .05 * vol, delay: i * .24, pan }); } },
  run: pan => { for (let i = 0; i < 12; i++) noise(.12, { freq: 200, type: 'lowpass', vol: .25 + i * .07, delay: i * .2, pan }); },
  kitchen: (vol = 1) => { for (let i = 0; i < 6; i++) tone(500 + Math.random() * 1400, .5, { type: 'triangle', vol: .09 * vol, delay: i * .13 + Math.random() * .1, pan: .5 }); },
  curtain: vol => noise(1, { freq: 700, vol: .2 * vol, attack: .3, pan: -.6 }),
  sting: () => { [196, 208, 415, 440].forEach(f => tone(f, 1.1, { type: 'sawtooth', vol: .12 })); },
  forced: (pan = 0) => { noise(.7, { freq: 1500, q: 9, vol: .3, pan }); tone(90, .7, { type: 'sawtooth', vol: .12, pan }); },
  blackout: () => { tone(300, 2.2, { type: 'sawtooth', to: 30, vol: .2 }); [0, 1, 2, 3, 4, 5, 6, 7].forEach(i => tone([523, 494, 440, 392, 440, 349, 330, 262][i] * 1.01, 1.4, { vol: .1, type: 'triangle', delay: 3 + i * .8 })); },
  scream: () => { for (const f of [380, 517, 731]) tone(f, 1.5, { type: 'sawtooth', to: f * 1.9, vol: .28, attack: .02 }); tone(95, 1.5, { type: 'square', vol: .3 }); noise(1.6, { freq: 1900, q: .7, vol: .8, attack: .02 }); },
  win: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 1.3, { vol: .2, delay: i * .32, type: 'triangle' })); },
};
