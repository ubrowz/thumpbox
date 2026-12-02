// Plays synthetic bass notes through the Keys pedal and checks that the note stays the note (no other pitches, no
// octave below), what the hammer adds at the start, and what power chords add.
// Run: node cdp.mjs "$PWD/../index.html" "$(cat keys.js)"
(async () => {
  const sr = 48000, secs = 1.5;
  const url = "data:application/javascript;charset=utf-8," + encodeURIComponent(document.getElementById("fxSrc").textContent);
  function pluck(m, amp, cos){
    const x = new Float32Array(sr * secs), f = 440 * Math.pow(2, (m - 69) / 12), i0 = Math.round(0.1 * sr);
    for (let i = i0; i < x.length; i++){ const t = (i - i0) / sr; let v = 0;
      for (let h = 1; h <= 12; h++) v += (cos ? -Math.cos(2 * Math.PI * f * h * t) : Math.sin(2 * Math.PI * f * h * t + h)) * (h <= 2 ? 1 : 1 / h) * Math.exp(-t * (1.5 + 0.6 * h));
      x[i] = amp * 0.5 * v; }
    return x;
  }
  async function render(input, keys){
    const ctx = new OfflineAudioContext(1, input.length, sr);
    await ctx.audioWorklet.addModule(url);
    const buf = ctx.createBuffer(1, input.length, sr); buf.copyToChannel(input, 0);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const node = new AudioWorkletNode(ctx, "thumpbox-pedals", { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1],
      channelCount: 1, channelCountMode: "explicit", processorOptions: { gain: 1, keys: { on: true, bell: 50, blend: 100, level: 0, power: false, ...keys } } });
    s.connect(node); node.connect(ctx.destination, 0); s.start();
    const t0 = performance.now(); const out = (await ctx.startRendering()).getChannelData(0);
    return { out, ms: performance.now() - t0 };
  }
  const seg = (x, t, d) => x.subarray(Math.round(t * sr), Math.round((t + d) * sr));
  const goertzel = (x, f) => { const w = 2 * Math.PI * f / sr, c = 2 * Math.cos(w); let s1 = 0, s2 = 0, i = 0; const L = x.length;
    for (const v0 of x){ const v = v0 * (0.5 - 0.5 * Math.cos(2 * Math.PI * i++ / L)); const s0 = v + c * s1 - s2; s2 = s1; s1 = s0; } return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)); };
  const db = v => (20 * Math.log10(v)).toFixed(0).padStart(4);
  const name = m => ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][m % 12] + (Math.floor(m / 12) - 1);
  const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
  const res = []; let cpu = 0, fin = true, pk = 0;
  // energy at the harmonics 1..6 vs. "anything else": the half-harmonics (an octave below and between) and quarter-tones off
  for (const [pc, grit] of [[false, false], [true, false], [false, true]]){
    res.push(grit ? "grit:" : pc ? "power chords on:" : "keys, bell 50%:");
    for (const m of [28, 31, 33, 38, 43, 50, 55]){
      const f = 440 * Math.pow(2, (m - 69) / 12);
      for (const [lab, t] of [["start", 0.12], ["later", 0.6]]){
        const r = await render(pluck(m, 0.3), { power: pc, grit }); cpu += r.ms;
        for (const v of r.out){ if (!Number.isFinite(v)) fin = false; pk = Math.max(pk, Math.abs(v)); }
        const w = seg(r.out, t, 0.25), H = [];
        const ref = goertzel(w, f);
        for (let h = 1; h <= 6; h++) H.push(db(goertzel(w, f * h) / ref));
        let other = 0; for (const q of [0.5, 1.5, 2.5]) other = Math.max(other, goertzel(w, f * q));
        if (lab === "start" || !(pc || grit)) res.push(`  ${name(m).padEnd(3)} ${lab}: harmonics 1–6 ${H.join("")} dB · between or below the harmonics (an octave down, halfway) ${db(other / ref)} dB`);
      }
    }
  }
  // the hammer: brightness (2–6 kHz against all) at the start and later, bell 0 vs 100
  for (const bell of [0, 100]){
    const r = await render(pluck(43, 0.3), { bell });
    const bright = x => { const y = new Float32Array(x.length); let a = 0, b = 0; const k = 1 - Math.exp(-2 * Math.PI * 1500 / sr);
      for (let i = 0; i < x.length; i++){ a += (x[i] - a) * k; b += (x[i] - a - b) * k; y[i] = x[i] - a - b; } return rms(y) / rms(x); };
    res.push(`bell ${bell}%: G2 above 1.5 kHz ${db(bright(seg(r.out, 0.1, 0.05)))} dB at the pluck, ${db(bright(seg(r.out, 0.6, 0.2)))} dB 0.5 s on`);
  }
  // level against the bass, and a pluck at full swing (no second hammer)
  { const x = pluck(38, 0.3), r = await render(x, {}); res.push(`D2: keys ${db(rms(seg(r.out, 0.1, 0.8)) / rms(seg(x, 0.1, 0.8)))} dB against the bass`); }
  res.push(`peak ${pk.toFixed(2)} · finite ${fin} · ${(cpu / 42 / secs / 10).toFixed(2)}% CPU (whole chain)`);
  return res.join("\n");
})()
