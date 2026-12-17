// The searches' work, for choosing the processor and the Decoupler's delay. Notes and the bass line at several
// shifts, through the C++ double build:
// - avg and worst: multiply-add pairs per sample, on average and in the worst single sample;
// - then, for a processor managing c pairs per sample period (a 480 MHz chip at 48 kHz has 10 000 cycles a sample, so
//   c = 1200 is about 8 cycles a pair with the whole processor on it), the shortest delay of those tried at which the
//   pedal behind a Decoupler never comes late; it is then identical to the pedal run directly.
//   node test/load.mjs            (make load)
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), SR = 48000, bin = n => join(here, "../build", n);
let t = readFileSync(join(here, "compare.mjs"), "utf8");
t = t.slice(t.indexOf("// --- signals ---"), t.indexOf("// --- measures ---"));
const { note, riff } = new Function("SR", "readFileSync", t + "\nreturn { note, riff };")(SR, readFileSync);
const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "shiftload"));
const fi = join(tmp, "in.f32"), fe = join(tmp, "ev.txt");
const CAPS = [900, 1200, 1800, 2400], DELAYS = [1, 2, 3, 4, 6, 8, 12, 16];
console.log("case".padEnd(13), "avg".padStart(5), "worst".padStart(8), "  shortest delay without a late sample, at c pairs per sample:",
  CAPS.map(c => String(c).padStart(7)).join(""));
for (const [nm, x] of [["E1 note", note(41.2, 3, 2.9)], ["D3 note", note(146.8, 3, 2.9)], ["riff", riff(46)]])
  for (const k of [-12, -2, 2, 7, 12]){
    writeFileSync(fi, Buffer.from(x.buffer, x.byteOffset, x.byteLength));
    writeFileSync(fe, `0 1 ${k} 0\n`);
    const l = execFileSync(bin("shiftrun_double"), [String(SR), fi, join(tmp, "out.f32"), fe, "load"]).toString();
    const avg = l.match(/avg (\d+)/)[1], worst = l.match(/worst sample (\d+)/)[1];
    const cells = CAPS.map(c => {
      for (const ms of DELAYS){
        const r = execFileSync(bin("decouple"), [String(SR), fi, fe, String(c), String(ms)]).toString();
        if (r.includes("identical")) return `${ms} ms`;
      }
      return "> 16 ms";
    });
    console.log(`${nm} ${(k > 0 ? "+" : "") + k}`.padEnd(13), avg.padStart(5), worst.padStart(8), " ".repeat(62), cells.map(s => s.padStart(7)).join(""));
  }
rmSync(tmp, { recursive: true, force: true });
