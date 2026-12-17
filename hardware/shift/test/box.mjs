// Runs test/box.cpp over the bass line with the footswitch and the shift changing, at a few processor speeds.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), SR = 48000;
let t = readFileSync(join(here, "compare.mjs"), "utf8");
t = t.slice(t.indexOf("// --- signals ---"), t.indexOf("// --- measures ---"));
const { riff } = new Function("SR", "readFileSync", t + "\nreturn { riff };")(SR, readFileSync);
const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), "shiftbox"));
const fi = join(tmp, "in.f32"), fe = join(tmp, "ev.txt"), x = riff(12);
writeFileSync(fi, Buffer.from(x.buffer, x.byteOffset, x.byteLength));
// off; on at +5; to 0; to −7; off; on; +12 with Dry; 0; off
const ev = [[0, 0, 0, 0], [1.0, 1, 5, 0], [3.0, 1, 0, 0], [4.0, 1, -7, 0], [6.0, 0, -7, 0], [7.0, 1, -7, 0],
  [8.5, 1, 12, 30], [10.0, 1, 0, 30], [11.0, 0, 0, 30]];
writeFileSync(fe, ev.map(([s, on, k, d]) => `${Math.round(s * SR)} ${on} ${k} ${d}`).join("\n") + "\n");
let fails = 0;
console.log("ShiftBox: the bypass around the Decoupler (bass line, 12 s: off, +5, 0, −7, off, on, +12 with Dry, 0, off)");
for (const [cap, ms] of [[2400, 3], [1200, 8]]){
  const r = spawnSync(join(here, "../build/box"), [String(SR), fi, fe, String(cap), String(ms)]);
  const s = r.stdout.toString().trim().split("\n");
  console.log(`  ${cap} pairs/sample, ${ms} ms: ${s[0]}${r.status ? "  ✗" : ""}`);
  if (r.status) fails++;
}
rmSync(tmp, { recursive: true, force: true });
console.log(fails ? "ShiftBox FAILED" : "ShiftBox ok");
process.exit(fails ? 1 : 0);
