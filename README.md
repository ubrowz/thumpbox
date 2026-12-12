# Thumpbox

A bass pedalboard in a single HTML page: a tuner and seven pedals (flatwound strings, J-type pickups, pitch shift,
compressor, envelope filter, drive and electric keys). Play the bass through an audio interface and hear it through the pedals in the
headphones, or send it on to an amp. Each song in a [Threeline](https://ubrowz.github.io/threeline/) playlist can
carry its own board, which loads when the song opens. A sibling of [Tunewarp](https://github.com/ubrowz/tunewarp), with
the same panel.

![How Thumpbox fits together: the bass through the EVO 4 and the seven pedals and back; Threeline's playlist sending each song's board, and Store for song sending it back](architecture.svg)

> **Before you try it**
> - **Chrome or Edge on a computer.** Safari and Firefox cannot choose the output; phones and tablets are untested.
> - **An audio interface with an instrument input** (such as the Audient EVO 4), and **wired** headphones in it.
>   The computer's built-in microphone is refused, and Bluetooth is too late to play along.
> - **Tested only on a Mac with Chrome and an EVO 4.**
> - All audio stays in the browser; nothing is sent anywhere.

**Use it:** https://ubrowz.github.io/thumpbox/ — no install, no server.

**Offline, as an app:** in Chrome, open the link once and use the install button at the right of the address bar (or
⋮ → Cast, save and share → Install page as app). It then opens from the Dock or Launchpad in its own window and works
without internet: it keeps a copy of itself (`sw.js`), refreshed whenever it opens online.

To run it locally instead, serve the folder (`python3 -m http.server 8766 --bind 127.0.0.1`) and open
http://127.0.0.1:8766/; it installs from there too, as a separate app. From `file://` it works as well, but Chrome
forgets the microphone permission there, and it cannot be installed or talk to Threeline.

## Setup

The same as Tunewarp:
- Wired headphones in the EVO 4, and its **monitor mix fully to playback**, or you hear the dry bass on top.
- On the page, IN and OUT on the EVO 4.
- Input gain so the IN meter reaches the amber segments on the hardest notes, without CLIP.
- Into an amp: the EVO 4's line output, best into the amp's FX Return or Line In.
- No plug-in headphone amp (such as the NUX Mighty Plug) on the line output: its own gain and gate crackle on finger
  noise.

## The panel

Drawn like a piece of hardware, 1640 px wide and scaled to the window; below 760 px wide the pedals stack two by two.

- **Display**: the tuner, and along the bottom each pedal's state (where the Flats' filter is, the J-Type's pickup and string, the shift, how much
  the compressor takes off, where the envelope filter is), and the DELAY: the audio interface and the browser, plus
  the shift while it shifts.
- **Tuner**, beside the display: it shows the note, how far off it is (−50…+50 cents, green within ±3) and its
  frequency. **MUTE** (or T) silences the output while you tune. **A =** sets the reference, 432–446 Hz (440
  standard). It listens to the bass as played, before the pedals.
- **Level** (off … +12 dB; halfway is as loud as it comes in). Past 0.7 the output is rounded off with a tanh instead
  of clipping; the OUT meter's CLIP light shows when it is rounded off hard.
- **IN / OUT meters**, with CLIP lights.
- **The message line**, with **Open…**, **Save…** and **Store for “song”** at its right (see
  [Settings per song](#settings-per-song-and-threeline)).
- Keys: **F** and **1–6** the footswitches, **T** mute, **C** and **G** the Keys' switches, **R** save the last 6 seconds played
  (before the pedals) as a WAV file in Downloads, **Space** start or stop. Knobs: drag up or down, scroll, arrow keys;
  double-click for the middle.
- With two input channels it follows the one being played, as Tunewarp does. Settings are kept in `localStorage`.

## The pedals

In a fixed order, like a board: **Flats → J-Type → Shift → Comp → Envelope → Drive → Keys → Level**. Each has a footswitch
(or its key) with a light. Switching fades over about 10 ms, so it never clicks. While off, a pedal keeps its recent
input at hand, so it comes in settled.

- **Flats** (F): makes roundwound strings sound like flatwounds (see [below](#how-the-flats-work)). First, because
  it stands in for the strings.
  - **Tone**: where the sound settles after the pluck, 350 Hz–3.5 kHz (1.1 kHz at the middle); lower is darker.
  - **Fade**: how long the pluck's brightness lasts, 20–500 ms (100 ms at the middle).
  - **Sustain**: how long notes ring. 100% is as played; 50% makes a note fade twice as fast, 0% three times as fast.
  - It cannot take out the squeak of a finger sliding on roundwounds, only soften it with the rest of the highs; and
    the strings still feel like roundwounds.
- **J-Type** (1): makes a Precision bass sound like a Jazz bass's two single coils, per string (see
  [below](#how-the-j-type-works)).
  - **Pickup**: neck … both … bridge, like a J's two volume knobs: one stays full, the other is turned down.
  - **Tone**: like a passive tone knob; 100% is fully open.
  - **Amount**: 100% is how a J would differ, up to 150% to exaggerate it, less to tone it down.
  - It stays as loud as the P by itself. The display shows the pickup setting and the string it follows.
- **Shift** (2): Tunewarp's pitch shifter as a pedal, so the other pedals work on the shifted bass.
  - **Shift**: −12…+12 semitones; play in a singer's key with the fingering you know. Double-click for 0.
  - **Dry**: adds the bass as played, curved like Tunewarp's (halfway is −12 dB). With −12 or +12 it doubles at the
    octave; +7 gives power-chord-like fifths.
  - Right after the J-Type, which imitates the pickups and so belongs before any shifting.
  - At 0 the bass passes straight through. Shifted, it adds Tunewarp's delay: 7–12 ms on average, up to about 30 ms on
    the lowest notes.
- **Comp** (3): evens out soft and hard notes and lets long notes ring on.
  - **Sustain**: how much; the threshold goes from −6 to −30 dBFS and the ratio from 1.5:1 to 8:1.
  - **Attack**: 0.5–50 ms; slower lets the pluck through. Release is 250 ms.
  - **Level**: ±12 dB on top of an automatic make-up, which keeps a note at −12 dBFS about as loud as it came in.
- **Envelope** (4, auto-wah): a resonant low-pass that opens with how loud you play, 120 Hz to 3.5 kHz.
  - **Sens**: where it opens fully: −6 dBFS at 0%, −36 dBFS at 100%. It is closed 36 dB below that.
  - **Peak**: resonance, Q 0.7–10: more is more quack.
  - **Blend**: filtered against clean.
- **Drive** (5): grit with a clean blend, the usual way for bass.
  - The dirty path is high-passed at 120 Hz, pushed into a slightly lopsided tanh (+6 to +40 dB), at twice the rate
    against aliasing, then through a tone low-pass. **Blend** mixes it with the full clean sound, so the low end stays
    clean.
  - **Drive**, **Tone** (600 Hz–10 kHz), **Blend**.
- **Keys** (6): an electric piano made from your own note (see [below](#how-the-keys-work)).
  - **Bell**: the hammer, how bright and bell-like each pluck starts. It fades in about a quarter of a second, the
    highest overtones first.
  - **Blend**: keys against your bass. **Level**: ±12 dB.
  - **Chords** (the switch, or C): a power chord an octave up: the octave, the fifth above it and the next octave.
  - **Grit** (the switch, or G): the keys made by distorting the note instead: an organ-like fuzz.

## Settings per song, and Threeline

A **board** is every pedal (on or off, its knobs and switches) and the level. Not the input and output, the tuner's A
or mute.

- **Save…** writes the board as a `.json` file; **Open…** loads one.
- A board saved before the Flats pedal existed switches it off when it loads.
- **Store for “song”** keeps the board with the song open in Threeline's playlist. From then on, opening that song in
  Threeline (or reaching it with `n`) loads it here: the shift, the drive, everything.

For that, open Threeline and Thumpbox in the same browser, both from ubrowz.github.io, installed as apps or in tabs.
Open a song from Threeline's playlist; the button then names it. Then:
- A song with nothing stored leaves the board as it is.
- Threeline keeps the board with the playlist entry, so the same song can sound different in another gig's list. Its
  rows show "Thumpbox" for songs with a board, **✕ Thumpbox** forgets it, and Save list… puts the boards in the
  playlist file too.
- Thumpbox opened after Threeline asks which song is open and loads its board.
- The browser passes the messages itself (a `BroadcastChannel` named `ubrowz-gig`), so it works offline. Copies opened
  from different addresses (ubrowz.github.io, 127.0.0.1, `file://`) cannot reach each other.

## How it works

### How it runs

One AudioWorklet (the `#fxSrc` script, loaded as a `data:` URL) runs all pedals per sample on the audio thread. The
page sends it the settings; it sends back the meters and what the display shows. Its second output is the bass as
played, for the tuner (a 1 kHz low-pass and an analyser on the page).

The pedals add no delay of their own, except the Shift while it shifts and the clean Keys' upper partials (a few ms).
CPU: about 2.7% with the J-Type, Comp, Envelope and Drive on (the J-Type's filters are most of it), the Shift about
2% more while it shifts, the Keys about 2.4% more. The Flats costs about 0.2% and always runs; any other pedal that is
off costs next to nothing.

### How the Flats work

Flatwounds sound darker than roundwounds in three ways: fewer high overtones, highs that die within a fraction of a
second of the pluck, and a shorter note. The pedal imitates each:
- A pluck is the level jumping up: a quick follower well above a slow one, as for the Keys' hammer.
- A 2-pole low-pass (state-variable, Q 0.6, no peak) opens to four times **Tone** at the pluck and closes back to it
  over **Fade**. So the pluck keeps its edge and the note settles round.
- The sustain: the note's level against its peak since the pluck, raised to a power (0 at 100%, 2 at 0%), is the
  gain. A note that fades 10 dB in a second then fades 20 dB (at 50%) or 30 dB (at 0%), whatever its loudness, and the
  pluck itself is untouched. Without a new pluck (a hammer-on) the note keeps fading from the last one.

Recording the same bass with both kinds of strings, and fitting the filter to the difference, would get closer. The
settings here are a starting point to tune by ear.

### How the Shift works

Tunewarp's pitch-synchronous delay-line shifter, run per sample (see Tunewarp's README, "How it shifts"):
- A read head runs through a ring buffer at the ratio 2^(semitones/12).
- Before it overtakes the input (going up) or falls too far behind (going down), it jumps by a whole number of the
  note's vibrations and crossfades over 6 ms. The vibration length comes from comparing the newest input with itself.
- A pluck not read yet is not played twice where that can be helped: going up, the head jumps early, or lands after
  the click.
- Formants move with the pitch, like a pitch pedal.

### How the Keys work

Neither way works out which note you play, so neither can play a wrong one.

**Clean (the default):** additive, from fixed pitch shifts.
- A copy of the bass, low-passed at 220 Hz (two poles), is mostly the note's fundamental.
- Four read heads, as in the Shift, play it back at 2, 3, 4 and 6 times the speed. That gives the note's 2nd, 3rd,
  4th and 6th harmonics as clean partials, a little behind (up to one jump). A wrong vibration length costs a soft
  blip, not a wrong pitch.
- The body is the note with a little of partials 2–4. A pluck (the quick level jumping above a slow one) sets off
  the hammer: more of every partial, fading over about a quarter of a second, the higher the faster.
- The chord: partials 2, 3 and 4 are exactly the octave, the fifth above it and the double octave.
- Nothing is distorted, so two notes at once sound like two notes.

**Grit:** waveshaping. The low-passed copy is brought to one level and bent by Chebyshev polynomials, which on a pure
tone make exactly its harmonics. On anything else, such as two notes or strings ringing along, they also make sum and
difference tones, as any distortion does: an organ-like fuzz rather than keys.

Both sound like electric keys, not a recorded grand. A grand from samples needs the note itself, and recognising it
reliably from a bass is a project of its own; a first try is on the `piano-experiment` branch.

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

## Measured (synthetic signals, headless Chrome)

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
  harmonics 4–6. On bass notes it comes out as loud as it went in.
- **Flats**, a bright synthetic A1 (60 harmonics, the higher ones fading faster), plucked:

  | | brightness at the pluck | half a second on | level 1.2 s in | fundamental |
  |---|---|---|---|---|
  | defaults | −0.7 dB | −2.9 dB | −9 dB | −1.9 dB |
  | Sustain 100% | −0.7 dB | −2.9 dB | 0 dB | 0 dB |
  | Tone, Fade, Sustain 0% | −6.2 dB | −12.1 dB | −17 dB | −4.2 dB |

  Brightness is 0.8–5 kHz against 40–300 Hz, each against the input. The note's own fade 1.2 s in was −10.7 dB; with
  the defaults it is −19.7 dB. The fundamental is lower only because the note fades sooner.
- **Everything at full**: the output stays within the limit, nothing breaks.
- **Tuner mute**: silence after the fade.

`tests/shift.js` (E1, A1, D2, G2, D3; shifts −12, −5, −2, −1, +1, +2, +5, +7, +12):
- The pitch that comes out is within 4 cents of the shift on every note, most within 1.
- At 0, and with the pedal off at any shift, the output is the input, bit for bit.
- Dry 50% adds the bass at −12 dB; −12 with Dry 100% puts the octave below 14 dB over the note as played.

`tests/keys.js` (E1 to G3, plucked):
- Clean: only the note's harmonics come out. Between them and an octave below, everything is 46–93 dB down, except
  in the first quarter second of a low E: −32 dB, −26 dB with chords (the heads' first jumps).
- Clean, bell 50%: at the pluck, partials 2–4 are 0–16 dB below the fundamental, and half a second on 5–20 dB lower.
  Bell 100% makes the pluck 16 dB brighter above 1.5 kHz than bell 0%; half a second on, they are about the same.
- Chords: partials 2–4 about as loud as the fundamental.
- Grit: only harmonics, 52–94 dB clean between them.
- About as loud as the bass.

These numbers are from synthetic signals only; the sound itself has been judged by ear on a Precision bass through
an EVO 4.

## Tests

Headless Chrome driven over the DevTools protocol from Node 22 (no npm installs):

```sh
cd tests
node cdp.mjs "$PWD/../index.html" "$(cat pedals.js)"                  # what each pedal does to test signals, Flats included
node cdp.mjs "$PWD/../index.html" "$(cat shift.js)"                   # the shift: pitch per note and shift, dry, bypass
node cdp.mjs "$PWD/../index.html" "$(cat keys.js)"                    # the keys, clean and grit: only the note's harmonics, the hammer
node cdpmic.mjs "$PWD/../index.html" '<expr>' [w h out.png]           # with Chrome's fake microphone, for the UI
```

The tests render through an `OfflineAudioContext` and pass the settings as `processorOptions` (port messages arrive too
late in offline rendering). `cdp.mjs` also takes an `http://` address instead of a file.
