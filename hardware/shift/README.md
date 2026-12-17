# Shift, in C++

Thumpbox's Shift pedal (the `PitchShift` class in `../../index.html`, and the few lines of `Pedals.process` around it),
ported to C++ for a stand-alone pedal, with a test that runs the page's own JavaScript alongside it.

- `src/PitchShift.h`: the shifter. Header-only, no dependencies beyond `<cmath>`, no allocation: the two ring
  buffers (2¹⁷ and 2¹⁵ floats, 640 KB) are handed in, so on a Daisy Seed they can live in SDRAM.
- `src/ShiftPedal.h`: the pedal around it: the footswitch's 10 ms fade, straight through at 0, **Dry**.
- `src/Decoupler.h`: runs the pedal in the main loop, a fixed few milliseconds behind the audio interrupt, so a burst
  of work spreads over several audio blocks (see [The work](#the-work-spread-over-blocks)).
- `src/ShiftBox.h`: the pedal as a box: ShiftPedal behind a Decoupler, with the bypass around the Decoupler, so off or
  at 0 the bass comes through with no delay (see [The bypass](#the-bypass)). What the firmware uses.
- `firmware/`: the firmware for the Daisy Seed3 Pedal Dev Kit, around `ShiftBox` (see its README).
- `test/compare.mjs`: takes `#fxSrc` out of `index.html`, runs it in Node, runs both C++ builds, compares.
- `test/load.mjs` and `test/decouple.cpp`: the work per sample, and the pedal simulated behind a Decoupler on
  processors of several speeds.
- `test/box.mjs` and `test/box.cpp`: the ShiftBox with the footswitch and the shift changing.

```
make test                                  # the comparison and the ShiftBox; needs a C++17 compiler and Node
make test WAVS="take1.wav take2.wav"       # also your own recordings (48 kHz; the R key's WAVs are)
make load                                  # the work, and the delay the Decoupler needs
```

## What the test runs

57 cases: five notes from E1 to D3 at −12 … +12 (the cases of `tests/shift.js`); Dry at 100 and 50; 0 semitones and
off; the footswitch, the shift and Dry changing while a note rings; a bass line at six shifts (plucks, hammer-ons, a
slide, a dead note, rests, hiss); and three minutes with the shift and the footswitch changing every 20 s.

## What it shows

- **The double build gives the same samples as the JavaScript, to the bit, in every case**, the three minutes included.
  The arithmetic is double, like JavaScript's numbers, and the buffers float, like its Float32Arrays; it is built
  with `-ffp-contract=off` so the compiler does not fuse multiply-adds that JavaScript rounds twice.
- The float build rounds differently, so now and then it places a jump a sample or a vibration apart. From there on
  the waves differ, and over a measured stretch the pitch can come out a few cents to some 15 cents off. Shown as a
  warning only: **the pedal runs the double build** (the STM32H750 has a double-precision FPU; see
  [The board](#the-board-daisy-seed3)).
- The port keeps one quirk of the original on purpose. When `search` finds no peak, it falls back to the best lag by
  comparing the float it stored with the double it found. That can miss, and `pick` then stays −1: a jump of −4
  samples. In 2–9% of searches, mostly at note onsets and in noisy passages. It sounds fine, which is why it was never
  noticed. Fixing it belongs in both versions at once, with listening.

## The work, spread over blocks

The searches are nearly all the work, and in the JavaScript each happens inside one sample: about 160k multiply-add
pairs for the vibration length every 384 samples, and up to 200k for an upward jump. That is fine for a browser on a
laptop with 128-sample blocks. On a microcontroller, whose audio interrupt must finish each block in time, it is not.

**The vibration search is summed as the input arrives.** It runs on a fixed grid (every 384 samples), so its
windows are known in advance. Each decimated sample, as it comes in, is added to the sums of the searches that are
due (up to 8 at a time), in the order the JavaScript adds them, so the result is the same to the bit. About 415
pairs per sample, steadily, are left, plus a few thousand at the sample the search is due. That keeps the grid while
`step()` runs every sample. Switched on after being fully off, the pedal waits for the grid, at most 384 samples
(8 ms). The page applies a switch at whatever 128-sample block boundary its message arrives, so this changes nothing
that can be heard. Shifting down now costs at most some 20k pairs in a sample.

**The upward jump searches cannot be done ahead.** Up to about half of them follow a pluck (45% in the bass line at
+12, 7% at +2): the jump that keeps the head
from playing the pluck twice fires as soon as the pluck is heard, and its search needs the head's position at that
moment. Many others change at the last moment for the same reason. So they stay where they are, and the whole pedal
runs behind a `Decoupler`. The audio interrupt only moves samples in and out. The main loop runs the pedal a fixed
few milliseconds behind and is preempted by the interrupt, even mid-search. Late, a sample goes out as played, never
as silence or noise, and is counted. On time, the output is the pedal's, to the bit (`test/decouple.cpp` checks).

`make load` on the desktop (48 kHz):

| case | pairs per sample: average | worst sample | delay needed at 900 / 1200 / 1800 / 2400 pairs per sample period |
|---|---|---|---|
| notes, shifted down | 410–420 | 7–11k | 1 / 1 / 1 / 1 ms |
| notes, shifted up | 430–700 | 165–200k | 6–8 / 4 / 3 / 2 ms |
| bass line, down | 410–415 | 15–20k | 1 / 1 / 1 / 1 ms |
| bass line, +2 … +7 | 435–510 | 170–180k | 8 / 4 / 3 / 2 ms |
| bass line, +12 | 590 | 200k | > 16 / 8 / 6 / 3 ms |

A 480 MHz chip has 10 000 cycles per sample period at 48 kHz, so 1200 pairs per sample is about 8 cycles a pair with
the whole processor on it, and 2400 about 4. What the Daisy's Cortex-M7 manages, in double precision and without
fused multiply-adds (the JavaScript rounds the multiply and the add separately), only the board can say. That is the
first thing to measure on it. Two things should help:
- **Keep the decimated buffer (`y`, 128 KB) in internal RAM** and the full-rate one in SDRAM. The searches read
  mostly `y`.
- **Interleave several lags in the inner loop.** Each lag's sum must keep its own order, but different lags are
  independent, so the processor need not wait for one addition before starting the next.

The Decoupler's delay adds to the Shift's own 7–30 ms, but only while it shifts (see [The bypass](#the-bypass)).
Without the laptop, the audio interface's and the browser's delay go, which is more than this.

## The bypass

Off, or at 0 semitones, the `ShiftBox` passes the bass around the Decoupler: as played, with no delay at all.

Switching between the two paths jumps the sound by the Decoupler's delay. Fading the shift to dry inside the
Decoupler and then switching to the direct bass would play the bass twice, a few milliseconds apart, for a moment: a
comb filter, a thin swish. So the footswitch's fade happens in the box instead. It fades between the shifted sound
out of the Decoupler and the direct bass, over the pedal's 10 ms (the same one-pole curve). For that, the pedal
inside is always on and always shifting: off, or at 0, it keeps running unheard at the last shift that was not 0. So
whatever comes out of the Decoupler is fully shifted, and **Dry** is mixed in there, in time with the shift. The fade
ends exactly at 0 or 1, about 140 ms after a switch (it is inaudible long before), and from there:
- off or at 0: the output is the input, sample for sample;
- fully on: the output is the pedal's, the Decoupler's delay later, to the bit.

`make test` checks both over a bass line with the footswitch and the shift changing, at 2400 and 1200 pairs per
sample. It also checks the switches for clicks: the largest step from one sample to the next near a switch is no
bigger than anywhere else.

The fade's shape is the only difference from the page, which fades the shift into the bass as played inside the
pedal. The pedal also costs the same whether it is heard or not, which matters for the budget but not for the sound.

## The board: Daisy Seed3

From the [Seed3 datasheet](https://daisy.nyc3.cdn.digitaloceanspaces.com/products/seed3/Daisy_Seed3_datasheet.pdf)
(v2.1.0) and [ST's page for the chip](https://www.st.com/en/microcontrollers-microprocessors/stm32h750ib.html):
- **STM32H750**, a Cortex-M7 at 480 MHz, with an FPU that "supports Arm double-precision (IEEE 754 compliant) and
  single-precision data-processing instructions", so the double build runs in hardware. How much slower double is
  than float on it (often said to be about half the speed) is still to be measured; if it is, read the delays above
  one column to the left.
- **64 MB SDRAM**: the 640 KB of buffers fit easily.
- **TI TAC5242 codec**, up to 32-bit, 192 kHz.
- The Seed3's own audio inputs are line level: 20 kΩ, AC-coupled, 3.6 Vpp (about 1 V rms). The
  [Pedal Dev Kit](https://github.com/daisyaudio/Seed3-DevKit-Pedal) has an **instrument input of 1 MΩ**, buffered by
  an OPA1652, so the bass can go straight in.

**Build the firmware with `-ffp-contract=off`.** GCC for ARM fuses a multiply and an add into one instruction
(`VFMA`) by default, which rounds once where the JavaScript rounds twice. The pedal would still work, but it would
no longer give the page's samples, and the comparison could not vouch for it. Keep the usual `-mfpu=fpv5-d16
-mfloat-abi=hard`, so the FPU is used rather than software emulation.

