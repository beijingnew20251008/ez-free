'use strict';

// Personal VLESS-over-WebSocket node for Enzonic Deploy (server mode).
// The platform provides the HTTPS hostname and TLS; this process only
// listens on the injected PORT and speaks VLESS inside WebSocket.
// Personal use only. Set a strong UUID in the environment variables.

const http = require('http');
const net = require('net');
const dgram = require('dgram');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const UUID = (process.env.UUID || process.env.u || '').trim().toLowerCase();
const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 3000);
const WS_PATH = process.env.WS_PATH || '/';
const NAME = process.env.NAME || 'Enzonic-Deploy';
const SUB_TOKEN = process.env.SUB_TOKEN || '';
let SUB_PATH = (process.env.SUB_PATH || '').trim(); // secret path, slash optional
if (SUB_PATH && !SUB_PATH.startsWith('/')) SUB_PATH = `/${SUB_PATH}`;
if (SUB_PATH.length > 1) SUB_PATH = SUB_PATH.replace(/\/+$/, '');
const PREFERRED = (process.env.PREFERRED_IPS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(UUID)) {
  console.error('Set a valid UUID environment variable before starting.');
  process.exit(1);
}

const uuidBytes = Buffer.from(UUID.replace(/-/g, ''), 'hex');

function vlessLink(address, host) {
  const path = encodeURIComponent(`${WS_PATH}?ed=2048`);
  const remark = address === host ? NAME : `${NAME}-${address}`;
  return (
    `vless://${UUID}@${address}:443` +
    `?encryption=none&security=tls&sni=${host}&type=ws&host=${host}` +
    `&path=${path}#${encodeURIComponent(remark)}`
  );
}

function allLinks(host) {
  return [vlessLink(host, host), ...PREFERRED.map((ip) => vlessLink(ip, host))];
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function sendSubscription(req, res, url) {
  const links = allLinks(req.headers.host);
  const format = url.searchParams.get('format') || '';
  const headers = {
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow',
  };
  if (format === 'sub') {
    res.writeHead(200, { ...headers, 'content-type': 'text/plain; charset=utf-8' });
    res.end(Buffer.from(links.join('\n')).toString('base64'));
    return;
  }
  if (format === 'text') {
    res.writeHead(200, { ...headers, 'content-type': 'text/plain; charset=utf-8' });
    res.end(links.join('\n'));
    return;
  }
  const items = links
    .map((link, i) => {
      const remark = decodeURIComponent(link.split('#')[1] || `Link ${i + 1}`);
      const address = link.split('@')[1].split(':')[0];
      return (
        '<section class="card">' +
        `<div class="card-head"><strong>${escapeHtml(remark)}</strong>` +
        `<span class="addr">${escapeHtml(address)}</span>` +
        `<button data-copy="${i}">Copy</button></div>` +
        `<code>${escapeHtml(link)}</code></section>`
      );
    })
    .join('\n');
  const linksJson = JSON.stringify(links).replace(/</g, '\\u003c');
  res.writeHead(200, { ...headers, 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>My links</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--text:#17181c;--muted:#6b7280;--line:#e5e7eb;--accent:#4f46e5;--accent-text:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#111318;--card:#1b1e26;--text:#f3f4f6;--muted:#9ca3af;--line:#2b303c;--accent:#6366f1}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:880px;margin:0 auto;padding:32px 20px 48px}
h1{margin:0 0 6px;font-size:28px;letter-spacing:-.02em}.sub{color:var(--muted);margin:0 0 20px}
.toolbar{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 20px}
button{font:inherit;font-weight:600;border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:10px;padding:8px 16px;cursor:pointer}
button:hover{border-color:var(--accent);color:var(--accent)}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
button.primary:hover{opacity:.9;color:var(--accent-text)}
button.done{border-color:#16a34a;color:#16a34a}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:0 0 14px}
.card-head{display:flex;align-items:center;gap:10px;margin:0 0 10px}
.card-head strong{flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.addr{color:var(--muted);font-size:13px;margin-right:auto}
code{display:block;font:12.5px/1.7 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all;color:var(--muted)}
footer{color:var(--muted);font-size:13.5px;margin-top:24px}footer code{display:inline}
</style></head><body><main>
<h1>My links</h1>
<p class="sub">${links.length} links. Keep this page private.</p>
<div class="toolbar">
<button class="primary" id="copy-all">Copy all links</button>
<button id="copy-sub">Copy subscription URL</button>
<button id="copy-text">Copy as plain text</button>
</div>
${items}
<footer>Add <code>?format=sub</code> to this URL for a client subscription, or <code>?format=text</code> for plain text.</footer>
</main><script>
const links=${linksJson};
async function copyText(text,btn){
  try{await navigator.clipboard.writeText(text)}
  catch(e){const t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove()}
  const old=btn.textContent;btn.textContent='Copied';btn.classList.add('done');
  setTimeout(()=>{btn.textContent=old;btn.classList.remove('done')},1600);
}
document.querySelectorAll('[data-copy]').forEach(btn=>{
  btn.addEventListener('click',()=>copyText(links[Number(btn.dataset.copy)],btn));
});
document.getElementById('copy-all').addEventListener('click',e=>copyText(links.join('\\n'),e.currentTarget));
document.getElementById('copy-text').addEventListener('click',e=>copyText(links.join('\\n'),e.currentTarget));
document.getElementById('copy-sub').addEventListener('click',e=>{
  const u=new URL(location.href);u.search='?format=sub';copyText(u.toString(),e.currentTarget);
});
</script></body></html>`);

}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }

  if (SUB_PATH && url.pathname.replace(/\/+$/, '') === SUB_PATH) {
    sendSubscription(req, res, url);
    return;
  }

  if (url.pathname === '/sub' && SUB_TOKEN && url.searchParams.get('token') === SUB_TOKEN) {
    if (!url.searchParams.get('format')) url.searchParams.set('format', 'sub');
    sendSubscription(req, res, url);
    return;
  }

  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><title>OK</title><p>Service is running.</p>');
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== WS_PATH) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    // VLESS early data (ed=2048) arrives base64url-encoded in this header.
    const early = req.headers['sec-websocket-protocol'];
    let earlyData = null;
    if (early) {
      try {
        earlyData = Buffer.from(early, 'base64url');
      } catch {
        earlyData = null;
      }
    }
    handleConnection(ws, earlyData);
  });
});

function parseVlessHeader(buf) {
  if (buf.length < 18) return null;
  const version = buf[0];
  const id = buf.subarray(1, 17);
  if (!crypto.timingSafeEqual(id, uuidBytes)) return { error: 'uuid' };

  let offset = 17;
  const addonLen = buf[offset++];
  offset += addonLen;
  if (buf.length < offset + 4) return null;

  const command = buf[offset++]; // 1 = TCP, 2 = UDP
  const port = buf.readUInt16BE(offset);
  offset += 2;
  const addrType = buf[offset++];

  let host;
  if (addrType === 1) {
    if (buf.length < offset + 4) return null;
    host = [...buf.subarray(offset, offset + 4)].join('.');
    offset += 4;
  } else if (addrType === 2) {
    const len = buf[offset++];
    if (buf.length < offset + len) return null;
    host = buf.subarray(offset, offset + len).toString('utf8');
    offset += len;
  } else if (addrType === 3) {
    if (buf.length < offset + 16) return null;
    const parts = [];
    for (let i = 0; i < 16; i += 2) parts.push(buf.readUInt16BE(offset + i).toString(16));
    host = parts.join(':');
    offset += 16;
  } else {
    return { error: 'addr' };
  }

  return { version, command, port, host, payload: buf.subarray(offset) };
}

function handleConnection(ws, earlyData) {
  let headerParsed = false;
  let tcpSocket = null;
  let udpSocket = null;
  let pending = earlyData && earlyData.length ? [earlyData] : [];

  const closeAll = () => {
    if (tcpSocket) tcpSocket.destroy();
    if (udpSocket) udpSocket.close();
    if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) ws.close();
  };

  const startTcp = (header) => {
    tcpSocket = net.connect(header.port, header.host, () => {
      if (header.payload.length) tcpSocket.write(header.payload);
    });
    tcpSocket.setNoDelay(true);

    let sentResponseHeader = false;
    tcpSocket.on('data', (chunk) => {
      if (ws.readyState !== ws.OPEN) return;
      if (!sentResponseHeader) {
        sentResponseHeader = true;
        ws.send(Buffer.concat([Buffer.from([header.version, 0]), chunk]));
      } else {
        ws.send(chunk);
      }
    });
    tcpSocket.on('error', closeAll);
    tcpSocket.on('end', closeAll);
    tcpSocket.on('close', closeAll);
  };

  const startUdpDns = (header) => {
    // Only DNS over UDP is relayed; other UDP is not supported on this tier.
    if (header.port !== 53) {
      closeAll();
      return;
    }
    udpSocket = dgram.createSocket('udp4');
    let sentResponseHeader = false;

    const sendPacket = (packet) => {
      if (packet.length < 2) return;
      const len = packet.readUInt16BE(0);
      const data = packet.subarray(2, 2 + len);
      if (data.length) udpSocket.send(data, header.port, header.host);
      const rest = packet.subarray(2 + len);
      if (rest.length >= 2) sendPacket(rest);
    };

    udpSocket.on('message', (msg) => {
      if (ws.readyState !== ws.OPEN) return;
      const framed = Buffer.concat([
        Buffer.from([(msg.length >> 8) & 0xff, msg.length & 0xff]),
        msg,
      ]);
      if (!sentResponseHeader) {
        sentResponseHeader = true;
        ws.send(Buffer.concat([Buffer.from([header.version, 0]), framed]));
      } else {
        ws.send(framed);
      }
    });
    udpSocket.on('error', closeAll);

    if (header.payload.length) sendPacket(header.payload);
    ws.on('message', (data) => sendPacket(Buffer.from(data)));
  };

  const onFirstData = (buf) => {
    const header = parseVlessHeader(buf);
    if (!header) {
      // Header may be split across messages; wait for more.
      pending = [buf];
      return;
    }
    if (header.error) {
      closeAll();
      return;
    }
    headerParsed = true;
    if (header.command === 1) {
      startTcp(header);
      ws.on('message', (data) => {
        if (tcpSocket && tcpSocket.writable) tcpSocket.write(Buffer.from(data));
      });
    } else if (header.command === 2) {
      startUdpDns(header);
    } else {
      closeAll();
    }
  };

  if (pending.length) onFirstData(pending[0]);

  ws.on('message', (data) => {
    if (headerParsed) return; // later messages handled by TCP/UDP handlers
    const buf = pending.length
      ? Buffer.concat([...pending, Buffer.from(data)])
      : Buffer.from(data);
    pending = [];
    onFirstData(buf);
  });

  ws.on('close', closeAll);
  ws.on('error', closeAll);

  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
}

const pingTimer = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);
pingTimer.unref();

console.log(
  `Env port vars: SERVER_PORT=${process.env.SERVER_PORT || ''} ` +
    `PORT=${process.env.PORT || ''} HOST=${process.env.HOST || ''}`
);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Listening on 0.0.0.0:${PORT}, WebSocket path ${WS_PATH}`);
});
