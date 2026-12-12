// Renders synthetic bass notes through the pedals (OfflineAudioContext) and measures what each one does.
// Run: node cdp.mjs "$PWD/../index.html" "$(cat pedals.js)"
(async () => {
  const sr = 48000, secs = 6;
  // three notes, a soft one between two hard ones: E1, A1, D2, each a decaying harmonic series with a pluck
  const notes = [{ t: 0.2, f: 41.2, a: 0.5 }, { t: 2.2, f: 55, a: 0.08 }, { t: 4.2, f: 73.4, a: 0.45 }];
  const input = new Float32Array(sr * secs);
  for (const nt of notes){
    const i0 = Math.round(nt.t * sr);
    for (let i = i0; i < Math.min(input.length, i0 + 1.8 * sr); i++){
      const t = (i - i0) / sr; let v = 0;
      for (let h = 1; h <= 12; h++) v += Math.sin(2 * Math.PI * nt.f * h * t) / h * Math.exp(-t * (1.2 + 0.5 * h));
      const click = t < 0.004 ? (Math.random() * 2 - 1) * (1 - t / 0.004) * 0.3 : 0;
      input[i] += nt.a * (0.6 * v + click);
    }
  }
  const src = document.getElementById("fxSrc").textContent;
  const url = "data:application/javascript;charset=utf-8," + encodeURIComponent(src);

  async function render(opts, sig = input){
    const ctx = new OfflineAudioContext(1, input.length, sr);
    await ctx.audioWorklet.addModule(url);
    const buf = ctx.createBuffer(1, sig.length, sr); buf.copyToChannel(sig, 0);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const node = new AudioWorkletNode(ctx, "thumpbox-pedals", { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1],
      channelCount: 1, channelCountMode: "explicit", processorOptions: { gain: 1, ...opts } });
    s.connect(node); node.connect(ctx.destination, 0); s.start();
    const t0 = performance.now();
    const out = (await ctx.startRendering()).getChannelData(0);
    return { out, ms: performance.now() - t0 };
  }
  const seg = (x, t, d) => x.subarray(Math.round(t * sr), Math.round((t + d) * sr));
  const peak = x => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return m; };
  const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
  const db = x => (20 * Math.log10(x)).toFixed(1);
  // energy in a band: four one-pole high-passes at lo, then four low-passes at hi
  function band(x, lo, hi){
    const a = 1 - Math.exp(-2 * Math.PI * hi / sr), b = 1 - Math.exp(-2 * Math.PI * lo / sr);
    const L = [0, 0, 0, 0], H = [0, 0, 0, 0]; let s = 0;
    for (const v0 of x){
      let v = v0;
      for (let k = 0; k < 4; k++){ H[k] += (v - H[k]) * b; v -= H[k]; }
      for (let k = 0; k < 4; k++){ L[k] += (v - L[k]) * a; v = L[k]; }
      s += v * v;
    }
    return Math.sqrt(s / x.length);
  }
  const finite = x => x.every(Number.isFinite);
  const res = [];

  const by = await render({});
  let maxd = 0; for (let i = sr; i < input.length; i++) maxd = Math.max(maxd, Math.abs(by.out[i] - input[i]));
  res.push(`bypass: largest difference from the input ${maxd.toExponential(1)} (should be 0) · ${(by.ms / secs / 10).toFixed(2)}% CPU`);

  // compressor: the soft note against the hard ones, before and after
  const loudSoft = x => peak(seg(x, 0.25, 0.3)) / peak(seg(x, 2.25, 0.3));
  const cp = await render({ comp: { on: true, sustain: 70, attack: 30, level: 0 } });
  res.push(`comp: loud/soft ${db(loudSoft(input))} dB in → ${db(loudSoft(cp.out))} dB out; tail of the first note (1.2 s in) ${db(rms(seg(input, 1.4, 0.3)) / rms(seg(input, 0.3, 0.3)))} → ${db(rms(seg(cp.out, 1.4, 0.3)) / rms(seg(cp.out, 0.3, 0.3)))} dB against its start · finite ${finite(cp.out)}`);

  // envelope filter: a steady 110 Hz sawtooth, loud then soft. Its shape is the same, so any change in brightness is the filter
  const saw = new Float32Array(input.length);
  for (let i = 0; i < saw.length; i++){ const t = i / sr; saw[i] = (t < 3 ? 0.3 : 0.01) * (2 * ((t * 110) % 1) - 1); }
  const brightOf = (x, t) => db(band(seg(x, t, 1), 800, 5000) / band(seg(x, t, 1), 50, 300));
  const ev = await render({ env: { on: true, sens: 50, reso: 40, blend: 100 } }, saw);
  res.push(`envelope: brightness loud ${brightOf(saw, 1.5)} → ${brightOf(ev.out, 1.5)} dB, soft ${brightOf(saw, 4.5)} → ${brightOf(ev.out, 4.5)} dB (soft should be much darker) · finite ${finite(ev.out)}`);

  // drive: a pure 82 Hz sine; what it adds above 300 Hz, and what is left below 100 Hz
  const sine = new Float32Array(input.length);
  for (let i = 0; i < sine.length; i++) sine[i] = 0.2 * Math.sin(2 * Math.PI * 82.4 * i / sr);
  const dr = await render({ drive: { on: true, drive: 70, tone: 50, blend: 50 } }, sine);
  const hi = x => band(seg(x, 1, 4), 300, 8000), lo = x => band(seg(x, 1, 4), 30, 120);
  let dc = 0; for (const v of seg(dr.out, 1, 4)) dc += v; dc /= 3 * sr;
  res.push(`drive: harmonics above 300 Hz ${db(hi(dr.out) / lo(dr.out))} dB against the fundamental (sine in: ${db(hi(sine) / lo(sine))} dB) · fundamental ${db(lo(dr.out) / lo(sine))} dB · DC ${dc.toExponential(1)} · finite ${finite(dr.out)}`);

  // flats: a bright roundwound-like A1 (60 harmonics, the higher the quicker they fade), plucked twice.
  // Brightness right at the pluck and half a second on; how far the note has faded 1.2 s in; the fundamental kept
  const rw = new Float32Array(input.length);
  for (const t0 of [0.2, 3.2]){
    const i0 = Math.round(t0 * sr);
    for (let i = i0; i < Math.min(rw.length, i0 + 2.8 * sr); i++){
      const t = (i - i0) / sr; let v = 0;
      for (let h = 1; h <= 60; h++) v += Math.sin(2 * Math.PI * 55 * h * t) / h * Math.exp(-t * (0.8 + 0.12 * h));
      rw[i] += 0.3 * v;
    }
  }
  const brt = (x, t, d) => db(band(seg(x, t, d), 800, 5000) / band(seg(x, t, d), 40, 300));
  const tail = x => db(rms(seg(x, 1.4, 0.3)) / rms(seg(x, 0.25, 0.15)));
  const fund = (x, t) => db(band(seg(x, t, 0.3), 40, 70));
  for (const [nm, f] of [["defaults", { tone: 50, fade: 50, sustain: 50 }], ["sustain 100%", { tone: 50, fade: 50, sustain: 100 }], ["tone 0%, fade 0%, sustain 0%", { tone: 0, fade: 0, sustain: 0 }]]){
    const fl = await render({ flats: { on: true, ...f } }, rw);
    res.push(`flats ${nm}: brightness at the pluck ${brt(rw, 0.2, 0.05)} → ${brt(fl.out, 0.2, 0.05)} dB, 0.5 s on ${brt(rw, 0.7, 0.1)} → ${brt(fl.out, 0.7, 0.1)} dB · 1.2 s in ${tail(rw)} → ${tail(fl.out)} dB against the start · fundamental ${fund(rw, 0.25)} → ${fund(fl.out, 0.25)} dB, second pluck ${fund(rw, 3.25)} → ${fund(fl.out, 3.25)} dB · finite ${finite(fl.out)} · ${(fl.ms / secs / 10).toFixed(2)}% CPU`);
  }

  // J-type: a note's harmonics, each against the input (Goertzel over 2 s), for the pickup at neck, both, bridge
  const goertzel = (x, f) => { const w = 2 * Math.PI * f / sr, c = 2 * Math.cos(w); let s1 = 0, s2 = 0;
    for (const v of x){ const s0 = v + c * s1 - s2; s2 = s1; s1 = s0; } return Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2); };
  for (const [nm, f0] of [["E1 (open E)", 41.2], ["A1 (open A)", 55], ["D2 (open D)", 73.4]]){
    const sw = new Float32Array(input.length);
    for (let i = 0; i < sw.length; i++){ let v = 0; for (let h = 1; h <= 40; h++) v += Math.sin(2 * Math.PI * f0 * h * i / sr) / h; sw[i] = 0.1 * v; }
    res.push(`j-type on ${nm}, harmonics 1–16, dB against the input:`);
    for (const [pn, pu] of [["neck", 0], ["both", 50], ["bridge", 100]]){
      const jt = await render({ jtype: { on: true, tone: 100 }, jfir: jDesign(pu, 100, sr), f0 }, sw);
      const row = []; for (let h = 1; h <= 16; h++){ const f = f0 * h; row.push(db(goertzel(seg(jt.out, 2, 2), f) / goertzel(seg(sw, 2, 2), f)).padStart(5)); }
      res.push(`  ${pn.padEnd(6)}${row.join("")} · finite ${finite(jt.out)}`);
    }
  }
  const jb = await render({ jtype: { on: true, tone: 100 }, jfir: jDesign(50, 100, sr) });
  res.push(`j-type both, before any note (averaged), on the bass notes: ${db(rms(seg(jb.out, 0.2, 5)) / rms(seg(input, 0.2, 5)))} dB overall · peak ${peak(jb.out).toFixed(2)} (in ${peak(input).toFixed(2)}) · ${(jb.ms / secs / 10).toFixed(2)}% CPU`);

  // all at once, turned up
  const all = await render({ gain: 2, flats: { on: true, tone: 100, fade: 100, sustain: 0 }, jtype: { on: true, tone: 100 }, jfir: jDesign(100, 150, sr), f0: 41.2, comp: { on: true, sustain: 100, attack: 0, level: 12 }, env: { on: true, sens: 100, reso: 100, blend: 100 }, drive: { on: true, drive: 100, tone: 100, blend: 100 } });
  res.push(`all on, everything up: out peak ${peak(all.out).toFixed(2)} (limit 1.0) · finite ${finite(all.out)} · ${(all.ms / secs / 10).toFixed(2)}% CPU`);

  const mu = await render({ mute: true });
  res.push(`tuner mute: out peak after the fade ${peak(seg(mu.out, 0.2, 5)).toExponential(1)}`);
  return res.join("\n");
})()
