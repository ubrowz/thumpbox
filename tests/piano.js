// Plays synthetic bass notes into the Piano pedal (OfflineAudioContext) and checks which piano notes it plays, and when.
// Needs the page served, for the samples: node cdp.mjs http://127.0.0.1:8766/ "$(cat piano.js)"
(async () => {
  const sr = 48000;
  const ctx0 = new OfflineAudioContext(1, sr, sr);
  const samples = await pianoSamples(ctx0);
  // notes across the neck: open E, a fretted G on the E, open A, D2, a high G3; plucked, decaying, each with a click
  // single plucked notes across the neck, each rendered on its own: decaying, with a click, muted after 0.9 s.
  // A P bass's open strings have a strong second harmonic: here as strong as the fundamental.
  const notes = [28, 31, 33, 38, 43, 50, 55, 62];
  const secs = 1.6;
  // like a real string: offset cents (the bass's tuning), starting sharp by glide cents and settling over ~60 ms;
  // hammer: at that time (s) the note goes up a semitone without a new pluck (a hammer-on)
  function pluck(m, amp, cents = 0, glide = 0, hammer = 0){
    const x = new Float32Array(sr * secs), f0 = 440 * Math.pow(2, (m - 69) / 12), i0 = Math.round(0.1 * sr);
    const ph = new Float64Array(13);
    for (let i = i0; i < x.length; i++){
      const t = (i - i0) / sr;
      const c = cents + glide * Math.exp(-t / 0.06) + (hammer && t > hammer ? 100 : 0);
      const f = f0 * Math.pow(2, c / 1200); let v = 0;
      for (let h = 1; h <= 12; h++){ ph[h] += 2 * Math.PI * f * h / sr; v += Math.sin(ph[h] + h) * (h <= 2 ? 1 : 1 / h) * Math.exp(-t * (1.5 + 0.6 * h)); }
      const click = t < 0.003 ? (Math.random() * 2 - 1) * (1 - t / 0.003) * 0.3 : 0;
      const stop = t > 0.9 ? Math.max(0, 1 - (t - 0.9) / 0.02) : 1;
      x[i] = amp * (0.5 * v + click) * stop;
    }
    return x;
  }
  function pluckOld(m, amp){
    const x = new Float32Array(sr * secs), f = 440 * Math.pow(2, (m - 69) / 12), i0 = Math.round(0.1 * sr);
    for (let i = i0; i < x.length; i++){
      const t = (i - i0) / sr; let v = 0;
      for (let h = 1; h <= 12; h++) v += Math.sin(2 * Math.PI * f * h * t + h) * (h <= 2 ? 1 : 1 / h) * Math.exp(-t * (1.5 + 0.6 * h));
      const click = t < 0.003 ? (Math.random() * 2 - 1) * (1 - t / 0.003) * 0.3 : 0;
      const stop = t > 0.9 ? Math.max(0, 1 - (t - 0.9) / 0.02) : 1;
      x[i] = amp * (0.5 * v + click) * stop;
    }
    return x;
  }
  const url = "data:application/javascript;charset=utf-8," + encodeURIComponent(document.getElementById("fxSrc").textContent);
  async function render(input, power){
    const ctx = new OfflineAudioContext(1, input.length, sr);
    await ctx.audioWorklet.addModule(url);
    const buf = ctx.createBuffer(1, input.length, sr); buf.copyToChannel(input, 0);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const node = new AudioWorkletNode(ctx, "thumpbox-pedals", { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 1],
      channelCount: 1, channelCountMode: "explicit",
      processorOptions: { gain: 1, piano: { on: true, blend: 100, sustain: 40, level: 0, power }, pianoSamples: samples.map(x => ({ midi: x.midi, data: x.data.slice() })) } });
    const seen = new Set(); let strikes = 0;
    node.port.onmessage = e => { if (e.data.pNote >= 0) seen.add(e.data.pNote); strikes = Math.max(strikes, e.data.pStrikes || 0); };
    s.connect(node); node.connect(ctx.destination, 0); s.start();
    const t0 = performance.now();
    const out = (await ctx.startRendering()).getChannelData(0);
    await new Promise(r => setTimeout(r, 50));
    return { out, seen: [...seen], strikes, ms: performance.now() - t0 };
  }
  const name = m => ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][m % 12] + (Math.floor(m / 12) - 1);
  const res = [];
  for (const amp of [0.3, 0.05]){
    const rows = []; let cpu = 0, worstTail = 0, fin = true, pk = 0;
    for (const m of notes){
      const r = await render(pluck(m, amp), false);
      const i0 = Math.round(0.1 * sr); let on = -1;
      for (let i = i0; i < r.out.length; i++) if (Math.abs(r.out[i]) > 0.003){ on = i; break; }
      for (const v of r.out){ pk = Math.max(pk, Math.abs(v)); if (!Number.isFinite(v)) fin = false; }
      for (const v of r.out.subarray(Math.round(1.3 * sr))) worstTail = Math.max(worstTail, Math.abs(v));
      cpu += r.ms;
      rows.push(`${name(m)} → ${r.seen.map(name).join("/") || "nothing"}${on < 0 ? "" : " +" + ((on - i0) / sr * 1000).toFixed(0) + " ms"}`);
    }
    res.push(`plucked ${amp === 0.3 ? "hard" : "softly"}: ` + rows.join(" · ") + ` · peak ${pk.toFixed(2)} · 0.4 s after the mute ${worstTail.toExponential(1)} · finite ${fin} · ${(cpu / notes.length / secs / 10).toFixed(2)}% CPU`);
  }
  // real-string trouble: tuned off, starting sharp; and a hammer-on
  const rows = [];
  for (const [lab, cents, glide, hammer] of [["in tune, starts 25 ¢ sharp", 0, 25, 0], ["35 ¢ sharp, starts 25 ¢ sharper", 35, 25, 0],
       ["40 ¢ flat, starts 25 ¢ sharp", -40, 25, 0], ["45 ¢ sharp, no glide", 45, 0, 0], ["hammer-on a semitone up at 0.4 s", 0, 15, 0.4]]){
    const list = [];
    for (const m of [28, 33, 43, 50]){ const r = await render(pluck(m, 0.3, cents, glide, hammer), false); list.push(`${name(m)} → ${r.seen.map(name).join("/") || "nothing"} (${r.strikes === 1 ? "1 note" : r.strikes + " notes"})`); }
    rows.push(`  ${lab}: ${list.join(" · ")}`);
  }
  // a real pluck lets go of the string at full swing (all harmonics at their peak together): must not count as two plucks.
  // And the same note plucked again at half the strength 0.5 s later (the finger stops the string first): must count as two.
  { const swing = (m, amp, at) => { const x = new Float32Array(sr * secs), f = 440 * Math.pow(2, (m - 69) / 12);
      for (const [t0, a] of at){ const i0 = Math.round(t0 * sr);
        if (t0 > 0.1) for (let i = i0 - Math.round(0.008 * sr); i < i0; i++) x[i] *= Math.max(0.15, 1 - (i - i0 + 0.008 * sr) / (0.004 * sr));   // the finger touches the string
        if (t0 > 0.1) for (let i = i0; i < x.length; i++) x[i] *= 0.15;
        for (let i = i0; i < x.length; i++){ const t = (i - i0) / sr; let v = 0;
          for (let h = 1; h <= 12; h++) v -= Math.cos(2 * Math.PI * f * h * t) * (h <= 2 ? 1 : 1 / h) * Math.exp(-t * (1.5 + 0.6 * h));
          const click = t < 0.003 ? (Math.random() * 2 - 1) * (1 - t / 0.003) * 0.15 : 0;   // the finger's click
          x[i] += a * (0.5 * v + click) * (i / sr > 1.0 ? Math.max(0, 1 - (i / sr - 1.0) / 0.02) : 1); } }
      return x; };
    const one = [], two = [];
    for (const m of [28, 33, 43, 50]){
      let r = await render(swing(m, 0.3, [[0.1, 0.3]]), false); one.push(`${name(m)} → ${r.seen.map(name).join("/")} (${r.strikes})`);
      r = await render(swing(m, 0.3, [[0.1, 0.3], [0.6, 0.15]]), false); two.push(`${name(m)} → ${r.seen.map(name).join("/")} (${r.strikes})`);
    }
    rows.push(`  starts at full swing, should be 1 note: ${one.join(" · ")}`);
    rows.push(`  plucked again at half strength after 0.5 s, should be 2: ${two.join(" · ")}`); }
  // other strings ringing along (sympathetic resonance): open E and A (and D) underneath at a third of the note's level
  function withOpen(x, opens, lvl){
    const y = x.slice(), ph = opens.map(() => 0);
    for (let i = 0; i < y.length; i++){
      const t = i / sr; let v = 0;
      opens.forEach((m, k) => { const f = 440 * Math.pow(2, (m - 69) / 12); v += Math.sin(2 * Math.PI * f * t + k) + 0.5 * Math.sin(4 * Math.PI * f * t + k); });
      const u = t - 0.1; if (u > 0) y[i] += lvl * v * Math.min(1, u / 0.1) * Math.exp(-u * 0.8);   // they start with the pluck
    }
    return y;
  }
  for (const [lab, opens, lvl] of [["open E and A ringing at a third", [28, 33], 0.05], ["open E, A, D ringing at half", [28, 33, 38], 0.08],
       ["open D ringing as loud as the note", [38], 0.15], ["open A and D as loud", [33, 38], 0.15]]){
    const list = [];
    for (const m of [40, 43, 45, 47, 48, 50, 52, 55]){ const r = await render(withOpen(pluck(m, 0.3), opens, lvl), false); list.push(`${name(m)} → ${r.seen.map(name).join("/") || "nothing"} (${r.strikes})`); }
    rows.push(`  ${lab}: ${list.join(" · ")}`);
  }
  // low notes with a weak fundamental (a P's open strings): must not come out an octave up
  { const list = [];
    for (const m of [28, 29, 31, 33, 35, 38]){
      const x = new Float32Array(sr * secs), f = 440 * Math.pow(2, (m - 69) / 12), i0 = Math.round(0.1 * sr);
      for (let i = i0; i < x.length; i++){ const t = (i - i0) / sr; let v = 0;
        for (let h = 1; h <= 12; h++) v += Math.sin(2 * Math.PI * f * h * t + h) * (h === 1 ? 0.3 : h === 2 ? 1 : 0.8 / h) * Math.exp(-t * (1.5 + 0.6 * h));
        x[i] = 0.3 * 0.5 * v * (t > 0.9 ? Math.max(0, 1 - (t - 0.9) / 0.02) : 1); }
      const r = await render(x, false); list.push(`${name(m)} → ${r.seen.map(name).join("/") || "nothing"} (${r.strikes})`);
    }
    rows.push(`  weak fundamental (a third of the 2nd harmonic): ${list.join(" · ")}`); }
  res.push("real-string cases (the notes the piano played; one note retuned shows as X/Y, 1 note):\n" + rows.join("\n"));
  const pc = await render(pluck(33, 0.3), true);
  let pk = 0; for (const v of pc.out) pk = Math.max(pk, Math.abs(v));
  res.push(`power chord on A1: peak ${pk.toFixed(2)}, notes ${pc.seen.map(name).join("/")} (root; the chord's three notes are played with it)`);
  return res.join("\n");
})()
