# Thumpbox

A bass pedalboard in a single HTML page: tuner, compressor, envelope filter and drive. Play the bass through an audio
interface and hear it through the pedals in the headphones, or send it on to an amp. A sibling of
[Tunewarp](https://github.com/ubrowz/tunewarp), with the same panel.

> **Before you try it**
> - **Chrome or Edge on a computer.** Safari and Firefox cannot choose the output; phones and tablets are untested.
> - **An audio interface with an instrument input** (such as the Audient EVO 4), and **wired** headphones in it.
>   The computer's built-in microphone is refused, and Bluetooth is too late to play along.
> - **Tested only on a Mac with Chrome and an EVO 4.**
> - All audio stays in the browser; nothing is sent anywhere.

Serve the folder and open the page in Chrome or Edge, then press Start:

```sh
python3 -m http.server 8766 --bind 127.0.0.1   # in this folder
```

Then open http://127.0.0.1:8766/. From `file://` it works too, but Chrome forgets the microphone permission there, so the
device names only show after Start.

## Setup

The same as Tunewarp: wired headphones in the EVO 4, its **monitor mix fully to playback** (or you hear the dry bass on
top), OUT on the EVO 4, input gain so the IN meter reaches the amber segments without CLIP. Into an amp: the EVO 4's
line output, best into the amp's FX Return or Line In. No plug-in headphone amp (such as the NUX Mighty Plug) on the
line output: its own gain and gate crackle on finger noise.

## The pedals

In a fixed order, like a board: **tuner → compressor → envelope filter → drive → level**. Each has a footswitch (or the
keys 1–4) with a light. Switching fades over about 10 ms, so it never clicks. Every pedal keeps running while off, so it
comes in already settled.

- **Tuner**: the display always shows the note, how far off it is (−50…+50 cents, green within ±3) and its frequency.
  The footswitch mutes the output while you tune. **A =** sets the reference, 432–446 Hz (440 standard). It listens to
  the bass before the pedals.
- **Comp** (compressor): evens out soft and hard notes and lets long notes ring on.
  - **Sustain**: how much; the threshold goes from −6 to −30 dBFS and the ratio from 1.5:1 to 8:1.
  - **Attack**: 0.5–50 ms; slower lets the pluck through. Release is 250 ms.
  - **Level**: ±12 dB on top of an automatic make-up, which keeps a note at −12 dBFS about as loud as it came in.
  - The display shows how much it takes off.
- **Envelope** (auto-wah): a resonant low-pass that opens with how loud you play, 120 Hz to 3.5 kHz.
  - **Sens**: where it opens fully: −6 dBFS at 0%, −36 dBFS at 100%. It is closed 36 dB below that.
  - **Peak**: resonance, Q 0.7–10: more is more quack.
  - **Blend**: filtered against clean.
  - The display shows where the filter is.
- **Drive**: grit with a clean blend, the usual way for bass.
  - The dirty path is high-passed at 120 Hz, pushed into a slightly lopsided tanh (+6 to +40 dB), at twice the rate
    against aliasing, then through a tone low-pass.
  - **Blend** mixes it with the full clean sound, so the low end stays clean.
  - **Drive**, **Tone** (600 Hz–10 kHz), **Blend**.
- **Level** (off … +12 dB; halfway is as loud as it comes in). Past 0.7 the output is rounded off with a tanh instead
  of clipping; the OUT meter's CLIP light shows when it is rounded off hard.

With two input channels it follows the one being played, as Tunewarp does. Settings are kept in `localStorage`.

## How it runs

One AudioWorklet (the `#fxSrc` script, loaded as a `data:` URL) runs all pedals per sample on the audio thread. The
pedals add no delay; the DELAY on the display is the audio interface and the browser. Under 1% CPU with all four on.

## Measured (synthetic signals, headless Chrome, before any real-hardware test)

`tests/pedals.js`:
- **Bypass**: the output is the input, bit for bit.
- **Comp** (Sustain 70%): a note 15.4 dB softer than its neighbours comes out 4 dB softer; a note's tail 1.2 s in goes
  from 17 to 8 dB below its start.
- **Envelope** (defaults): a loud sawtooth comes out 3.5 dB brighter than it went in, the same at −40 dBFS 5 dB darker.
- **Drive** (70%, blend 50%): an 82 Hz sine gets harmonics 18 dB below the fundamental (36 dB before), and the
  fundamental stays (+1.8 dB). No DC.
- **Everything at full**: the output stays within the limit, nothing breaks.
- **Tuner mute**: silence after the fade.

## Tests

Headless Chrome driven over the DevTools protocol from Node 22 (no npm installs):

```sh
cd tests
node cdp.mjs "$PWD/../index.html" "$(cat pedals.js)"                  # what each pedal does to test signals
node cdpmic.mjs "$PWD/../index.html" '<expr>' [w h out.png]           # with Chrome's fake microphone, for the UI
```
