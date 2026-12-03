// Plays synthetic bass notes through the Shift pedal and measures the pitch that comes out, the delay, and DRY.
// Run: node cdp.mjs "$PWD/../index.html" "$(cat shift.js)"
(async () => {
  const sr = 48000, secs = 1.5;
  const url = "data:application/javascript;charset=utf-8," + encodeURIComponent(document.getElementById("fxSrc").textContent);
  function note(f, secsOn = 1.3){
    const x = new Float32Array(sr * secs), i0 = Math.round(0.1 * sr);
    for (let i = i0; i < Math.min(x.length, i0 + secsOn * sr); i++){ const t = (i - i0) / sr; let v = 0;
      for (let h = 1; h <= 10; h++) v += Math.sin(2 * Math.PI * f * h * t + h) * (h <= 2 ? 1 : 1 / h) * Math.exp(-t * (0.8 + 0.4 * h));
      x[i] = 0.25 * v; }
    return x;
  }
  async function render(input, shift){
    const ctx = new OfflineAudioContext(1, input.length, sr);
    await ctx.audioWorklet.addModule(url);
    const buf = ctx.createBuffer(1, input.length, sr); buf.copyToChannel(input, 0);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const node = new AudioWorkletNode(ctx, "thumpbox-pedals", { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1],
      channelCount: 1, channelCountMode: "explicit", processorOptions: { gain: 1, shift: { on: true, dry: 0, ...shift } } });
    s.connect(node); node.connect(ctx.destination, 0); s.start();
    const t0 = performance.now(); const out = (await ctx.startRendering()).getChannelData(0);
    return { out, ms: performance.now() - t0 };
  }
  const seg = (x, t, d) => x.subarray(Math.round(t * sr), Math.round((t + d) * sr));
  const goertzel = (x, f) => { const w = 2 * Math.PI * f / sr, c = 2 * Math.cos(w); let s1 = 0, s2 = 0, i = 0; const L = x.length;
    for (const v0 of x){ const v = v0 * (0.5 - 0.5 * Math.cos(2 * Math.PI * i++ / L)); const s0 = v + c * s1 - s2; s2 = s1; s1 = s0; }
    return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)); };
  // the strongest frequency within ±70 cents of the expected fundamental, to the cent
  const pitchNear = (x, f) => { let best = 0, bf = f; for (let c = -70; c <= 70; c++){ const ff = f * Math.pow(2, c / 1200), g = goertzel(x, ff); if (g > best){ best = g; bf = ff; } } return 1200 * Math.log2(bf / f); };
  const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
  const res = []; let cpu = 0, n = 0, fin = true;
  for (const [nm, f] of [["E1", 41.2], ["A1", 55], ["D2", 73.4], ["G2", 98], ["D3", 146.8]]){
    const row = [];
    for (const k of [-12, -5, -2, -1, 1, 2, 5, 7, 12]){
      const r = await render(note(f), { semis: k }); cpu += r.ms; n++;
      for (const v of r.out) if (!Number.isFinite(v)) fin = false;
      const w = seg(r.out, 0.4, 0.6), ft = f * Math.pow(2, k / 12), c = pitchNear(w, ft);
      // nothing left at the note as played
      const left = goertzel(w, f) / goertzel(w, ft);
      row.push(`${k > 0 ? "+" + k : k}:${c >= 0 ? "+" : ""}${c.toFixed(0)}¢${left > 0.1 ? " (input " + (20 * Math.log10(left)).toFixed(0) + " dB)" : ""}`);
    }
    res.push(`${nm}: pitch error per shift ${row.join(" ")}`);
  }
  { const x = note(73.4), r = await render(x, { semis: 0 }); let md = 0; for (let i = 0; i < x.length; i++) md = Math.max(md, Math.abs(r.out[i] - x[i]));
    res.push(`shift 0, pedal on: largest difference from the input ${md.toExponential(1)}`); }
  { const x = note(73.4), r = await render(x, { semis: -12, dry: 100 }), w = seg(r.out, 0.4, 0.6);
    res.push(`D2, −12 with dry 100%: the octave below at ${(20 * Math.log10(goertzel(w, 36.7) / goertzel(w, 73.4))).toFixed(1)} dB against the note as played`); }
  { const x = note(73.4), a = await render(x, { semis: 5 }), b = await render(x, { semis: 5, dry: 50 });
    res.push(`dry 50% adds the bass at ${(20 * Math.log10(goertzel(seg(b.out, 0.4, 0.6), 73.4) / goertzel(seg(x, 0.4, 0.6), 73.4))).toFixed(1)} dB (−12 expected)`); }
  { const x = note(98), r = await render(x, { semis: 3, on: false }); let md = 0; for (let i = 0; i < x.length; i++) md = Math.max(md, Math.abs(r.out[i] - x[i]));
    res.push(`pedal off at +3: largest difference from the input ${md.toExponential(1)}`); }
  res.push(`finite ${fin} · ${(cpu / n / secs / 10).toFixed(2)}% CPU (whole chain, shift on)`);
  return res.join("\n");
})()
