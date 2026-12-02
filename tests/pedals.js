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

  // all at once, turned up
  const all = await render({ gain: 2, comp: { on: true, sustain: 100, attack: 0, level: 12 }, env: { on: true, sens: 100, reso: 100, blend: 100 }, drive: { on: true, drive: 100, tone: 100, blend: 100 } });
  res.push(`all on, everything up: out peak ${peak(all.out).toFixed(2)} (limit 1.0) · finite ${finite(all.out)} · ${(all.ms / secs / 10).toFixed(2)}% CPU`);

  const mu = await render({ mute: true });
  res.push(`tuner mute: out peak after the fade ${peak(seg(mu.out, 0.2, 5)).toExponential(1)}`);
  return res.join("\n");
})()
