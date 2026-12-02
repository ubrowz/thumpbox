# Thumpbox

A bass pedalboard in a single HTML page: tuner, J-type pickups, compressor, envelope filter and drive. Play the bass through an audio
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

In a fixed order, like a board: **tuner → J-type → compressor → envelope filter → drive → level**. Each has a footswitch (or the
keys 1–5) with a light. Switching fades over about 10 ms, so it never clicks. Every pedal keeps running while off, so it
comes in already settled.

- **Tuner**: the display always shows the note, how far off it is (−50…+50 cents, green within ±3) and its frequency.
  The footswitch mutes the output while you tune. **A =** sets the reference, 432–446 Hz (440 standard). It listens to
  the bass before the pedals.
- **J-Type**: makes a Precision bass sound like a Jazz bass's two single coils, per string (see below).
  - **Pickup**: neck … both … bridge, like a J's two volume knobs: one stays full, the other is turned down.
  - **Tone**: like a passive tone knob; 100% is fully open.
  - **Amount**: 100% is how a J would differ, up to 150% to exaggerate it, less to tone it down.
  - It stays as loud as the P by itself.
  - The display shows the pickup setting and the string it follows.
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

### How the J-Type works

A pickup at a distance *d* from the bridge hears a string's vibration at frequency *f* as sin(π·f·d / (f_open·L)), with
f_open the open string and L the scale length. Where that is near zero, the pickup misses that harmonic. Fretting does not
change it, because a shorter string vibrates faster by the same factor. So it depends only on which string is played. A
J's two pickups add up, so some harmonics cancel and others double: the scooped mids and the growl of both on.

For each string the pedal has a filter that turns what the P pickup hears into what the J pickups would hear: their
ratio, as a 512-tap minimum-phase filter, so no delay to speak of. Where the P pickup hears almost nothing, the lift is
limited to about +10 dB.

The tuner's note picks the string: the lowest-sounding way to play it, frets 0–4, as in first position. When you change
strings, it fades to the new filter over 30 ms. Before the first note it uses a filter averaged over the strings.

One more filter swaps the pickups themselves: a P's humbucker resonates lower than a J's single coils (about 2.9 kHz
against 3.8 kHz, higher with both on).

The positions are approximate, from the saddles of a 34" Fender: P 155 mm, J neck 165 mm, J bridge 90 mm.

Its limits:
- A note played higher up on a lower string (an A on the E string's 5th fret) gets the filter of the string it is
  usually played on.
- The first 50–100 ms of a note on a new string still go through the previous string's filter, because the tuner needs
  that long.
- With chords, it follows whichever note the tuner hears.
- Harmonics the P pickup barely hears can only be lifted a little.
- The pickup positions and resonance differ per bass and cable; Amount and Tone are there for that.

A first version averaged over all strings and a third of an octave. That flattened the pickups' effect from ±10–25 dB
per harmonic to ±3 dB, and it was hard to hear.

With two input channels it follows the one being played, as Tunewarp does. Settings are kept in `localStorage`.

**R** saves the last 6 seconds of the bass as played (before the pedals) as a WAV file in Downloads, for instance to
show what a pedal did with a passage. The piano pedal experiment is on the `piano-experiment` branch: it isn't reliable
enough yet to play with.

## How it runs

One AudioWorklet (the `#fxSrc` script, loaded as a `data:` URL) runs all pedals per sample on the audio thread. The
pedals add no delay; the DELAY on the display is the audio interface and the browser. About 2.7% CPU with all five on (the J-Type's filters are most of it; nothing while it is off).

## Measured (synthetic signals, headless Chrome, before any real-hardware test)

`tests/pedals.js`:
- **Bypass**: the output is the input, bit for bit.
- **Comp** (Sustain 70%): a note 15.4 dB softer than its neighbours comes out 4 dB softer; a note's tail 1.2 s in goes
  from 17 to 8 dB below its start.
- **Envelope** (defaults): a loud sawtooth comes out 3.5 dB brighter than it went in, the same at −40 dBFS 5 dB darker.
- **Drive** (70%, blend 50%): an 82 Hz sine gets harmonics 18 dB below the fundamental (36 dB before), and the
  fundamental stays (+1.8 dB). No DC.
- **J-Type**, harmonics of an open E, dB against the input (other open strings give nearly the same):

  | harmonic | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|
  | neck | 0 | 0 | 0 | −1 | −14 | 0 | +2 | −1 | −1 | −11 | −1 | +4 |
  | both | 0 | 0 | 0 | +2 | +3 | −2 | −24 | −9 | −10 | −8 | −14 | −20 |
  | bridge | −6 | −2 | −2 | +3 | +8 | +8 | +2 | −9 | −7 | −7 | +3 | +3 |

  "Both" scoops harmonics 7–12 (on the E string, about 290–500 Hz). "Bridge" thins out the fundamental and lifts
  harmonics 4–6. On bass notes it comes out as loud as it went in. About 1.5% extra CPU while it is on.
- **Everything at full**: the output stays within the limit, nothing breaks.
- **Tuner mute**: silence after the fade.

## Tests

Headless Chrome driven over the DevTools protocol from Node 22 (no npm installs):

```sh
cd tests
node cdp.mjs "$PWD/../index.html" "$(cat pedals.js)"                  # what each pedal does to test signals
node cdpmic.mjs "$PWD/../index.html" '<expr>' [w h out.png]           # with Chrome's fake microphone, for the UI
```
