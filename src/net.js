// Multiplayer pela internet usando um servidor público MQTT como repasse (sem IP, sem roteador).
export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
const enc = new TextEncoder(), dec = new TextDecoder();
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head, body) {
  const len = []; let n = body.length; do { let x = n % 128; n = Math.floor(n / 128); len.push(n ? x | 128 : x); } while (n);
  const out = new Uint8Array(1 + len.length + body.length); out[0] = head; out.set(len, 1); out.set(body, 1 + len.length); return out;
}
export function mqtt(url, { clientId, will, onMessage, onClose }) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
    let buf = new Uint8Array(0), ping, ready = false, closed = false, subAck;
    const timer = setTimeout(() => { ws.close(); reject(new Error('tempo esgotado')); }, 7000);
    const send = p => ws.readyState === 1 && ws.send(p);
    const api = {
      publish: (topic, obj) => send(packet(0x30, [...str(topic), ...enc.encode(JSON.stringify(obj))])),
      subscribe: topic => new Promise(ok => { subAck = ok; send(packet(0x82, [0, 1, ...str(topic), 0])); }),
      close: () => { closed = true; clearInterval(ping); send(packet(0xe0, [])); ws.close(); },
    };
    ws.onopen = () => send(packet(0x10, [...str('MQTT'), 4, will ? 0x06 : 0x02, 0, 30, ...str(clientId), ...(will ? [...str(will.topic), ...str(JSON.stringify(will.msg))] : [])]));
    ws.onerror = () => { if (!ready) { clearTimeout(timer); reject(new Error('sem conexão')); } };
    ws.onclose = () => { clearInterval(ping); if (ready && !closed) onClose?.(); else if (!ready) { clearTimeout(timer); reject(new Error('conexão recusada')); } };
    ws.onmessage = e => {
      const nb = new Uint8Array(buf.length + e.data.byteLength); nb.set(buf); nb.set(new Uint8Array(e.data), buf.length); buf = nb;
      while (buf.length >= 2) {
        let len = 0, mul = 1, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.subarray(i, i + len);
        if (type === 2) { clearTimeout(timer); if (body[1] !== 0) { reject(new Error('recusado')); ws.close(); } else { ready = true; ping = setInterval(() => send(packet(0xc0, [])), 15000); resolve(api); } }
        if (type === 9) subAck?.();
        if (type === 3) { const n = body[0] << 8 | body[1]; try { onMessage(JSON.parse(dec.decode(body.subarray(2 + n))), dec.decode(body.subarray(2, 2 + n))); } catch (err) { console.warn(err); } }
        buf = buf.slice(i + len);
      }
    };
  });
}

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand = n => Array.from({ length: n }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
const base = code => `bellafornalha/v1/${code}`;

/* O anfitrião manda na partida; convidados só enviam ações e desenham o estado recebido. */
export async function hostRoom(name, handlers, brokers = BROKERS) {
  let client, code, idx;
  const players = [{ id: 'host', name, seen: Infinity }];
  const h = obj => client.publish(`${base(code)}/h`, obj);
  const lobby = () => { h({ t: 'lobby', players: players.map(p => ({ id: p.id, name: p.name })), started: room.started }); handlers.onPlayers(players); };
  const room = { isHost: true, started: false, myId: 'host', players };
  const onMessage = m => {
    let p = players.find(x => x.id === m.id);
    if (m.t === 'join') {
      if (!p) { if (players.length >= 4) return h({ t: 'deny', id: m.id, why: 'Sala cheia (máximo 4).' });
        if (room.started) return h({ t: 'deny', id: m.id, why: 'A noite já começou.' });
        players.push(p = { id: m.id, name: String(m.name).slice(0, 14) }); }
      p.seen = Date.now(); lobby(); return;
    }
    if (!p) return;
    p.seen = Date.now();
    if (m.t === 'bye') { players.splice(players.indexOf(p), 1); handlers.onLeave(p.id); lobby(); }
    if (m.t === 'act') handlers.onAction(m.a, p.id);
  };
  let lastError;
  for (idx = 0; idx < brokers.length; idx++) {
    code = (idx + 1) + rand(4);
    try {
      client = await mqtt(brokers[idx], { clientId: 'bf-h-' + rand(10), onMessage, onClose: () => handlers.onEnd('A conexão com a internet caiu.'),
        will: { topic: `${base(code)}/h`, msg: { t: 'closed' } } });
      break;
    } catch (e) { lastError = e; client = null; }
  }
  if (!client) throw lastError;
  await client.subscribe(`${base(code)}/c`);
  const watchdog = setInterval(() => {
    for (const p of [...players]) if (Date.now() - p.seen > 9000) { players.splice(players.indexOf(p), 1); handlers.onLeave(p.id); }
    lobby();
  }, 2000);
  Object.assign(room, { code, send: h, start(cfg) { room.started = true; h({ t: 'start', cfg }); }, reopen() { room.started = false; lobby(); },
    close() { clearInterval(watchdog); h({ t: 'closed' }); client.close(); } });
  lobby();
  return room;
}

export async function joinRoom(code, name, handlers, brokers = BROKERS) {
  code = code.toUpperCase().trim();
  const url = brokers[Number(code[0]) - 1];
  if (code.length !== 5 || !url) throw new Error('Código inválido.');
  const id = rand(8);
  let client, joined, lastHost = Date.now(), watchdog, ticker;
  const c = obj => client.publish(`${base(code)}/c`, obj);
  const stop = () => { clearInterval(watchdog); clearInterval(ticker); client.close(); };
  const end = why => { stop(); handlers.onEnd(why); };
  const accepted = new Promise((ok, no) => { joined = { ok, no }; });
  let inRoom = false;
  client = await mqtt(url, { clientId: 'bf-c-' + id, will: { topic: `${base(code)}/c`, msg: { t: 'bye', id } }, onClose: () => end('A conexão com a internet caiu.'),
    onMessage: m => {
      lastHost = Date.now();
      if (m.t === 'deny' && m.id === id) joined.no(new Error(m.why));
      if (m.t === 'lobby' && m.players.some(p => p.id === id)) { inRoom = true; joined.ok(); handlers.onPlayers(m.players); }
      if (!inRoom) return;
      if (m.t === 'start') handlers.onStart(m.cfg);
      if (m.t === 'state') handlers.onState(m.s);
      if (m.t === 'closed') end('O anfitrião saiu da sala.');
    } });
  await client.subscribe(`${base(code)}/h`);
  c({ t: 'join', id, name });
  const timeout = setTimeout(() => joined.no(new Error('Sala não encontrada. Confira o código.')), 8000);
  try { await accepted; } catch (e) { stop(); throw e; } finally { clearTimeout(timeout); }
  ticker = setInterval(() => c({ t: 'hb', id }), 2000);
  watchdog = setInterval(() => { if (Date.now() - lastHost > 10000) end('Perdemos o anfitrião.'); }, 2000);
  return { isHost: false, myId: id, code, act: a => c({ t: 'act', id, a }), close() { c({ t: 'bye', id }); stop(); } };
}
