// usage: node cdp.mjs <port> eval '<js>'  |  node cdp.mjs <port> shot out.png
import fs from 'node:fs';
const [port, cmd, arg] = process.argv.slice(2);
const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const tab = tabs.find(t => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0;
const call = (method, params = {}) => new Promise(res => { const n = ++id;
  const h = e => { const m = JSON.parse(e.data); if (m.id === n) { ws.removeEventListener('message', h); res(m.result || m.error); } };
  ws.addEventListener('message', h); ws.send(JSON.stringify({ id: n, method, params })); });
if (cmd === 'eval') { const r = await call('Runtime.evaluate', { expression: arg, awaitPromise: true, returnByValue: true, userGesture: true });
  console.log(JSON.stringify(r.result?.value ?? r.exceptionDetails?.exception?.description ?? r)); }
if (cmd === 'shot') { const r = await call('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(arg, Buffer.from(r.data, 'base64')); console.log('saved', arg); }
ws.close();
