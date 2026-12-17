// Runs the same bass through Thumpbox's Shift as the page has it (PitchShift taken from index.html's #fxSrc, in Node)
// and through the C++ port (built as double and as float), and compares them.
//   node test/compare.mjs [recording.wav ...]       (or: make test WAVS="...")
// The double build must do exactly what the JavaScript does (it does: the same samples, to the bit). The float build
// rounds differently, so now and then it places a jump a sample or a vibration apart; from there on the two waves
// differ while sounding alike, so it is judged by the pitch it makes, against the JavaScript's, and shown for
// information.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "../../../index.html"), "utf8");
const src = html.match(/<script type="text\/plain" id="fxSrc">([\s\S]*?)<\/script>/)[1];
const SR = 48000;
// the worklet's script, with what the audio thread would provide
const { PitchShift } = new Function("sampleRate", "AudioWorkletProcessor", "registerProcessor",
  src + "\nreturn { PitchShift };")(SR, class {}, () => {});

// The Shift pedal as Pedals.process runs it (index.html, "this.sh"): fades, the bypass at 0, DRY; and, as the C++
// pedal does, switching on from idle only on the vibration search's grid.
function runJS(input, events){
  const sh = new PitchShift(SR), mK = 1 - Math.exp(-1 / (0.01 * SR)), out = new Float32Array(input.length);
  let m = 0, sMix = 0, sDry = 0, tS = 0, sAt = 0, sDryT = 0, k = 0;
  for (let i = 0; i < input.length; i++){
    while (k < events.length && events[k].at <= i){ const e = events[k++];
      tS = e.on ? 1 : 0; sAt = e.semis !== 0 ? 1 : 0; sDryT = Math.pow(e.dry / 100, 2); sh.r = Math.pow(2, e.semis / 12); }
    let x = input[i];
    // as ShiftPedal.h: idle, it switches on only where the vibration search is due on its grid
    const wi = sh.w + 1, ready = wi < sh.nextT || (wi - sh.nextT) % 384 === 0;
    const tOn = m <= 1e-4 && !ready ? 0 : tS;
    m += (tOn - m) * mK; sMix += (sAt - sMix) * mK; sDry += (sDryT - sDry) * mK;
    if (m > 1e-4){ const v = sh.step(x), sv = x + (v - x) * sMix; x += (sv + sDry * x * sMix - x) * m; }
    else sh.feed(x);
    out[i] = x;
  }
  return out;
}

const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "shiftcmp"));
function runCpp(kind, input, events){
  const fi = join(tmp, "in.f32"), fo = join(tmp, "out.f32"), fe = join(tmp, "ev.txt");
  writeFileSync(fi, Buffer.from(input.buffer, input.byteOffset, input.byteLength));
  writeFileSync(fe, events.map(e => `${e.at} ${e.on ? 1 : 0} ${e.semis} ${e.dry}`).join("\n") + "\n");
  execFileSync(join(here, `../build/shiftrun_${kind}`), [String(SR), fi, fo, fe]);
  const b = readFileSync(fo);
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
}

// --- signals ---
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
// a plucked note, as in tests/shift.js
function note(f, secs = 1.5, on = 1.3){
  const x = new Float32Array(Math.round(SR * secs)), i0 = Math.round(0.1 * SR);
  for (let i = i0; i < Math.min(x.length, i0 + on * SR); i++){ const t = (i - i0) / SR; let v = 0;
    for (let h = 1; h <= 10; h++) v += Math.sin(2 * Math.PI * f * h * t + h) * (h <= 2 ? 1 : 1 / h) * Math.exp(-t * (0.8 + 0.4 * h));
    x[i] = 0.25 * v; }
  return x;
}
// A bass line: plucked notes, hammer-ons (a new pitch without a pluck), a slide, a dead note, rests, string noise.
function riff(secs){
  const x = new Float32Array(Math.round(SR * secs));
  const f = n => 41.2 * Math.pow(2, n / 12);
  const parts = [  // [start s, length s, from semis above E1, to semis, pluck]
    [0.05, 0.45, 0, 0, 1], [0.5, 0.2, 7, 7, 1], [0.7, 0.25, 10, 12, 0], [1.0, 0.5, 5, 5, 1], [1.55, 0.12, null],
    [1.7, 0.6, 3, 10, 1], [2.35, 0.3, 17, 17, 1], [2.65, 0.3, 19, 19, 0], [3.1, 0.9, -5, -5, 1], [4.1, 0.4, 24, 24, 1],
  ];
  const len = 4.6;
  for (let rep = 0; rep * len < secs; rep++) for (const [s0, d, a, b, pluck] of parts){
    const i0 = Math.round((rep * len + s0) * SR), n = Math.round(d * SR);
    if (a === null){ for (let i = 0; i < n && i0 + i < x.length; i++) x[i0 + i] += 0.2 * (rnd() * 2 - 1) * Math.exp(-i / (0.01 * SR)); continue; }
    let ph = 0;
    const amp = 0.18 + 0.12 * rnd();
    for (let i = 0; i < n && i0 + i < x.length; i++){
      const t = i / SR, fi = f(a + (b - a) * Math.min(1, t / (0.6 * d)));
      ph += 2 * Math.PI * fi / SR;
      let v = 0; for (let h = 1; h <= 10; h++) v += Math.sin(h * ph + h) * (h <= 2 ? 1 : 1 / h) * Math.exp(-t * (0.8 + 0.4 * h));
      const env = Math.min(1, i / 24) * Math.min(1, (n - i) / (0.005 * SR));
      const click = pluck ? 0.3 * (rnd() * 2 - 1) * Math.exp(-i / 40) : 0;
      x[i0 + i] += amp * (v * env + click);
    }
  }
  for (let i = 0; i < x.length; i++) x[i] += 2e-4 * (rnd() * 2 - 1);   // hiss
  return x;
}
function readWav(file){
  const b = readFileSync(file), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let o = 12, fmt, sr, ch, bits, data;
  while (o + 8 <= b.length){ const id = b.toString("ascii", o, o + 4), n = dv.getUint32(o + 4, true);
    if (id === "fmt "){ fmt = dv.getUint16(o + 8, true); ch = dv.getUint16(o + 10, true); sr = dv.getUint32(o + 12, true); bits = dv.getUint16(o + 22, true); }
    if (id === "data") data = [o + 8, Math.min(n, b.length - o - 8)];
    o += 8 + n + (n & 1); }
  if (sr !== SR) throw new Error(`${file}: ${sr} Hz, not ${SR}`);
  const bps = bits / 8, n = Math.floor(data[1] / bps / ch), x = new Float32Array(n);
  for (let i = 0; i < n; i++){ const p = data[0] + i * ch * bps;   // the first channel
    x[i] = fmt === 3 ? dv.getFloat32(p, true) : bits === 16 ? dv.getInt16(p, true) / 32768 : bits === 24 ? ((dv.getUint8(p) | dv.getUint8(p + 1) << 8 | dv.getInt8(p + 2) << 16) / 8388608) : NaN; }
  return x;
}

// --- measures ---
const maxDiff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
// the difference, against the reference, in dB
const diffDb = (ref, x) => { const d = new Float32Array(ref.length); for (let i = 0; i < d.length; i++) d[i] = x[i] - ref[i];
  const r = rms(d); return r === 0 ? -Infinity : 20 * Math.log10(r / rms(ref)); };
const goertzel = (x, f) => { const w = 2 * Math.PI * f / SR, c = 2 * Math.cos(w); let s1 = 0, s2 = 0, i = 0; const L = x.length;
  for (const v0 of x){ const v = v0 * (0.5 - 0.5 * Math.cos(2 * Math.PI * i++ / L)); const s0 = v + c * s1 - s2; s2 = s1; s1 = s0; }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)); };
const pitchNear = (x, f) => { let best = 0, bf = f; for (let c = -70; c <= 70; c++){ const ff = f * Math.pow(2, c / 1200), g = goertzel(x, ff); if (g > best){ best = g; bf = ff; } } return 1200 * Math.log2(bf / f); };
const seg = (x, t, d) => x.subarray(Math.round(t * SR), Math.round((t + d) * SR));
const finite = x => x.every(Number.isFinite);

// --- the cases ---
const cases = [];
for (const [nm, f] of [["E1", 41.2], ["A1", 55], ["D2", 73.4], ["G2", 98], ["D3", 146.8]])
  for (const k of [-12, -5, -2, -1, 1, 2, 5, 7, 12])
    cases.push({ name: `${nm} ${k > 0 ? "+" : ""}${k}`, x: note(f), ev: [{ at: 0, on: 1, semis: k, dry: 0 }], pitch: [f * Math.pow(2, k / 12)] });
cases.push({ name: "D2 −12, dry 100", x: note(73.4), ev: [{ at: 0, on: 1, semis: -12, dry: 100 }] });
cases.push({ name: "D2 +5, dry 50", x: note(73.4), ev: [{ at: 0, on: 1, semis: 5, dry: 50 }] });
cases.push({ name: "G2 0 (straight through)", x: note(98), ev: [{ at: 0, on: 1, semis: 0, dry: 0 }] });
cases.push({ name: "G2 +3, off", x: note(98), ev: [{ at: 0, on: 0, semis: 3, dry: 0 }] });
cases.push({ name: "A1: on, −2 → +5, off", x: note(55, 2.0, 1.8), ev: [{ at: 0, on: 0, semis: -2, dry: 0 }, { at: 0.4 * SR, on: 1, semis: -2, dry: 0 },
  { at: 0.9 * SR, on: 1, semis: 5, dry: 20 }, { at: 1.5 * SR, on: 0, semis: 5, dry: 20 }] });
for (const k of [-12, -7, -2, 2, 5, 12])
  cases.push({ name: `riff ${k > 0 ? "+" : ""}${k}`, x: riff(9.2), ev: [{ at: 0, on: 1, semis: k, dry: 0 }] });
{ // three minutes, the footswitch and the shift changing every 20 s: the positions must not drift
  const x = riff(180), ev = [];
  for (let t = 0, i = 0; t < 180; t += 20, i++) ev.push({ at: t * SR, on: i % 3 !== 2, semis: [-2, 5, -12, 7][i % 4], dry: 0 });
  cases.push({ name: "riff, 3 minutes", x, ev, long: true });
}
for (const f of process.argv.slice(2)) for (const k of [-5, -2, 2, 7])
  cases.push({ name: `${basename(f)} ${k > 0 ? "+" : ""}${k}`, x: readWav(f), ev: [{ at: 0, on: 1, semis: k, dry: 0 }] });

// --- run ---
// double: what the JavaScript does, to rounding (no jump differently placed)
const DOUBLE_MAX = 1e-6;
// float: the pitch within a few cents of the JavaScript's; a warning only (the pedal runs double: float rounding
// moves jumps, and now and then that shows as a pitch a few cents to some 15 cents off over a measured stretch)
const CENTS = 5;
let warns = 0;
let fails = 0;
const pad = (s, n) => String(s).padEnd(n);
console.log(pad("case", 26), pad("double: max diff", 18), pad("float: max diff", 17), pad("float: diff", 12), "pitch error JS / float");
console.log(pad("", 26), pad("(must be ~0)", 18), pad("(information)", 17), pad("(information)", 12), "(⚠ beyond 5¢: a warning only)");
for (const c of cases){
  const t0 = performance.now();
  const js = runJS(c.x, c.ev); const tJ = performance.now() - t0;
  const dbl = runCpp("double", c.x, c.ev);
  const t1 = performance.now();
  const flt = runCpp("float", c.x, c.ev); const tF = performance.now() - t1;
  const md = maxDiff(js, dbl), mf = maxDiff(js, flt), df = diffDb(js, flt);
  let pitch = "", pitchOk = true;
  if (c.pitch){ const a = pitchNear(seg(js, 0.4, 0.6), c.pitch[0]), b = pitchNear(seg(flt, 0.4, 0.6), c.pitch[0]);
    pitch = `${a.toFixed(0)}¢ / ${b.toFixed(0)}¢`; pitchOk = Math.abs(a - b) <= CENTS; }
  const okD = finite(dbl) && md <= DOUBLE_MAX, okF = finite(flt) && pitchOk;
  if (!okD || !finite(flt)) fails++;
  if (finite(flt) && !pitchOk) warns++;
  console.log(pad(c.name, 26), pad(md.toExponential(1) + (okD ? "" : " ✗"), 18), pad(mf.toExponential(1), 17),
    pad((df === -Infinity ? "−∞" : df.toFixed(0)) + " dB" + (okF ? "" : " ⚠"), 12), pitch,
    c.long ? `  (JS ${(tJ / 1000).toFixed(1)} s, C++ float ${(tF / 1000).toFixed(1)} s for 180 s)` : "");
}
rmSync(tmp, { recursive: true, force: true });
console.log((fails ? `\n${fails} of ${cases.length} cases FAILED` : `\nall ${cases.length} cases pass`) +
  (warns ? ` (the float build: ${warns} pitch warning${warns > 1 ? "s" : ""})` : ""));
process.exit(fails ? 1 : 0);
