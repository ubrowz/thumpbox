import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
const [,, file, expr, w, h, out] = process.argv;
const port = 9400 + Math.floor(Math.random()*500);
const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "cdp"));
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--autoplay-policy=no-user-gesture-required","--headless=new","--disable-gpu",`--remote-debugging-port=${port}`,`--user-data-dir=${dir}`,"about:blank"], {stdio:"ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let tgt;
for (let i=0;i<50 && !tgt;i++){ await sleep(200); try{ tgt=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==="page"); }catch{} }
const ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
let id=0; const pend=new Map();
ws.onmessage = m => { const d=JSON.parse(m.data); if (d.id&&pend.has(d.id)){ pend.get(d.id)(d); pend.delete(d.id);} };
const send=(method,params={})=>new Promise(r=>{ const i=++id; pend.set(i,r); ws.send(JSON.stringify({id:i,method,params})); });
await send("Page.enable");
if (w) await send("Emulation.setDeviceMetricsOverride",{width:+w,height:+h,deviceScaleFactor:1,mobile:+w<500});
await send("Page.navigate",{url:/^https?:/.test(file)?file:"file://"+file}); await sleep(1500);
const r = await send("Runtime.evaluate",{expression:expr,awaitPromise:true,returnByValue:true});
if (r.result.exceptionDetails) console.log("EXC", r.result.exceptionDetails.exception?.description);
else console.log(r.result.result.value);
if (out){ const s=await send("Page.captureScreenshot"); writeFileSync(out, Buffer.from(s.result.data,"base64")); }
ws.close(); chrome.kill();
