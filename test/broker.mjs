// Servidor MQTT mínimo só para testes locais.
import http from 'node:http';
import crypto from 'node:crypto';
export function startBroker(port) {
  const clients = new Set();
  const frame = d => { const n = d.length, h = n < 126 ? Buffer.from([0x82, n]) : n < 65536 ? Buffer.from([0x82, 126, n >> 8, n & 255]) : null;
    if (h) return Buffer.concat([h, d]); const b = Buffer.alloc(10); b[0] = 0x82; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return Buffer.concat([b, d]); };
  const pkt = (head, body) => { const l = []; let n = body.length; do { let x = n % 128; n = Math.floor(n / 128); l.push(n ? x | 128 : x); } while (n); return Buffer.concat([Buffer.from([head, ...l]), body]); };
  const publish = (topic, raw) => { for (const c of clients) if (c.subs.has(topic)) c.sock.write(frame(raw)); };
  const server = http.createServer();
  server.on('upgrade', (req, sock) => {
    const key = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\nSec-WebSocket-Protocol: mqtt\r\n\r\n`);
    const c = { sock, subs: new Set(), will: null }; clients.add(c); let ws = Buffer.alloc(0), mq = Buffer.alloc(0);
    const drop = () => { if (!clients.delete(c)) return; if (c.will) { const t = Buffer.from(c.will[0]); publish(c.will[0], pkt(0x30, Buffer.concat([Buffer.from([t.length >> 8, t.length & 255]), t, Buffer.from(c.will[1])]))); } sock.destroy(); };
    sock.on('close', drop); sock.on('error', drop);
    sock.on('data', d => {
      ws = Buffer.concat([ws, d]);
      for (;;) {
        if (ws.length < 2) break; let n = ws[1] & 127, o = 2;
        if (n === 126) { if (ws.length < 4) break; n = ws.readUInt16BE(2); o = 4; } else if (n === 127) { if (ws.length < 10) break; n = Number(ws.readBigUInt64BE(2)); o = 10; }
        if (ws.length < o + 4 + n) break;
        const mask = ws.subarray(o, o + 4), data = Buffer.from(ws.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) data[i] ^= mask[i % 4];
        const op = ws[0] & 15; ws = ws.subarray(o + 4 + n); if (op === 8) return drop(); if (op <= 2) mq = Buffer.concat([mq, data]);
      }
      while (mq.length >= 2) {
        let len = 0, mul = 1, i = 1, b; do { if (i >= mq.length) return; b = mq[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
        if (mq.length < i + len) return; const type = mq[0] >> 4, body = mq.subarray(i, i + len), raw = Buffer.from(mq.subarray(0, i + len)); mq = mq.subarray(i + len);
        const read = p => [body.subarray(p + 2, p + 2 + body.readUInt16BE(p)).toString(), p + 2 + body.readUInt16BE(p)];
        if (type === 1) { const flags = body[7]; let [, p] = read(10); if (flags & 4) { const [wt, p2] = read(p); const [wm] = read(p2); c.will = [wt, wm]; } sock.write(frame(Buffer.from([0x20, 2, 0, 0]))); }
        if (type === 8) { c.subs.add(read(2)[0]); sock.write(frame(Buffer.from([0x90, 3, body[0], body[1], 0]))); }
        if (type === 3) publish(read(0)[0], raw);
        if (type === 12) sock.write(frame(Buffer.from([0xd0, 0])));
        if (type === 14) { c.will = null; return drop(); }
      }
    });
  });
  return new Promise(ok => server.listen(port, () => ok(server)));
}
