# Thumpbox

A bass pedalboard in one HTML page: tuner, J-type pickups, compressor, envelope filter, drive and a grand piano. Play the bass through an audio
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

Then open http://127.0.0.1:8766/. From `file://` it works too, except the piano, whose recordings only load from a
served page. Chrome also forgets the microphone permission there, so the device names only show after Start.

## Setup

The same as Tunewarp: wired headphones in the EVO 4, its **monitor mix fully to playback** (or you hear the dry bass on
top), OUT on the EVO 4, input gain so the IN meter reaches the amber segments without CLIP. Into an amp: the EVO 4's
line output, best into the amp's FX Return or Line In. No plug-in headphone amp (such as the NUX Mighty Plug) on the
line output: its own gain and gate crackle on finger noise.

## The pedals

In a fixed order, like a board: **J-type → compressor → envelope filter → drive → piano → level**. Each has a footswitch
(or the keys 1–5) with a light. Switching fades over about 10 ms, so it never clicks. Every pedal keeps running while off, so it
comes in already settled.

- **Tuner**, beside the display rather than on the board: the display always shows the note, how far off it is
  (−50…+50 cents, green within ±3) and its frequency. **MUTE** (or T) silences the output while you tune. **A =** sets
  the reference, 432–446 Hz (440 standard). It listens to the bass before the pedals.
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

### The Piano

It plays a recorded grand piano on the notes you play: the Salamander Grand Piano, a Yamaha C5, the same recordings as
Tunesmith Studio (see `samples/CREDITS.txt`, CC BY 3.0).

- **Blend**: piano against your bass. At 100% you hear only the piano.
- **Sustain**: how long a piano note rings on after the bass note stops or the next one starts, 80 ms to 8 s. Fully up
  is like holding the sustain pedal.
- **Level**: ±12 dB.
- **Power chords** (the switch, or C): each note also plays the octave above, its fifth and the octave above that,
  so the chord sounds an octave higher than your note.
- How hard you pluck sets how loud and how bright the note is.
- **R** saves the last 6 seconds of the bass as played (before the pedals) as a WAV file in Downloads. Press it right
  after a wrong note: the recording shows what the piano heard.

How it works:
- **Finding a pluck:** a quick level follower that jumps well above a slow one. The slow one follows the quick one,
  so a ringing note never looks like a new pluck. A string let go at full swing has its highest peaks first; when the
  slow level followed the signal itself, those short peaks kept it low, and 70 ms later a second pluck was "found". Its
  note could come out an octave low (heard as a G1 after a G2).
- **Plucking a note that still rings:** the finger stops the string first, so the level hardly rises. The finger's
  click (above 1 kHz, twice its recent level) then counts as a pluck.
- **Finding the note:** a normalised correlation on a copy low-passed at 100 Hz, at a quarter of the rate. It waits
  until two readings 1.3 ms apart agree. The low-pass makes the fundamental win over the second harmonic, which on a
  P's open strings is often as strong.
- **Avoiding octave-low notes:** another string ringing along can make the sum repeat only every two or three of the
  note's periods. A G2 with the open D repeats every G1 period, and the piano then played G1. So if the signal repeats
  nearly as well at a half or a third of the period found, that is the note.
- **Playing it:** the nearest recording (they are three semitones apart), sped up or slowed down by at most 1.5
  semitones. Loading makes them mono, skips the silence before the hammer and keeps at most 8 s.
- **Stopping it:** the piano note stops when the bass note is muted or dies away, below 6% of its pluck.
- **The note is rounded against the tuner's A =**, so set that to where your bass is tuned.
- **Correcting the first guess:** a plucked string starts a little sharp and settles, so the first reading can round to
  the next note, more so on a bass tuned off A. In the first 0.3 s, if the settled pitch is the next semitone, the piano
  note already sounding is retuned. That hides in the attack. Only by one semitone: larger moves came from other strings
  ringing on.
- **While a note rings:** a hammer-on, pull-off or slide plays a new note when the pitch is 0.8 to 5 semitones away,
  three readings in a row (about 30 ms), while the note is still above a quarter of its pluck. Octaves and larger jumps
  are taken as other strings ringing on while the played one fades.

Its limits:
- **It comes in late on low notes:** it has to hear a couple of the string's vibrations first. That's about 50 ms on a
  low E, 30 ms on a D, 16 ms on a D3 and 9 ms on a D4. Blend below 100% lets your bass's own attack cover it.
- **One note at a time.** Chords and strings ringing into each other confuse it.
- **One recording per note, at one strength.** Softer plucks are quieter and darker, but it's the same recording.
- **The recordings are loaded on every Start** (about 2 MB, from the `samples` folder).

With two input channels it follows the one being played, as Tunewarp does. Settings are kept in `localStorage`.

## How it runs

One AudioWorklet (the `#fxSrc` script, loaded as a `data:` URL) runs all pedals per sample on the audio thread. The
pedals add no delay, except the piano coming in as above; the DELAY on the display is the audio interface and the
browser. About 2.7% CPU with the four effect pedals on (the J-Type's filters are most of it, nothing while it is off). The
piano adds about 3–5%: most of it is finding the notes.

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

`tests/piano.js` (single plucked notes, the second harmonic as strong as the fundamental):
- Every note is found right, hard and soft: E1, G1, A1, D2, G2, D3, G3, D4.
- The piano comes in after 50, 43, 39, 30, 23, 16, 12 and 9 ms (soft plucks a few ms later).
- A soft pluck (−16 dB) plays about 20 dB softer, and darker.
- It stops when the string is muted.
- A string let go at full swing gives one piano note; the same note plucked again at half strength 0.5 s later, the
  finger stopping it first, gives a second one.
- Real-string cases on E1, A1, G2 and D3, each gives one piano note:
  - in tune but starting 25 ¢ sharp: right at once;
  - 40 ¢ flat: right at once;
  - 45 ¢ sharp: right at once;
  - 35 ¢ sharp and starting 25 ¢ sharper: the first guess is sometimes a semitone high, and is retuned within about
    30 ms.
- A hammer-on a semitone up gives the second note.
- **With other strings ringing along:**
  - With the open E and A, or E, A and D, ringing up to half as loud, every note from E2 to G3 is right, with one
    piano note each.
  - Notes with a weak fundamental (a third of the second harmonic, E1–D2) are not taken an octave up.
  - Only when the open strings ring as loud as the note itself does it sometimes go wrong: a semitone off, or the
    open D taking over as the note fades. A real bass doesn't ring along that loudly.

## Tests

Headless Chrome driven over the DevTools protocol from Node 22 (no npm installs):

```sh
cd tests
node cdp.mjs "$PWD/../index.html" "$(cat pedals.js)"                  # what each pedal does to test signals
node cdp.mjs http://127.0.0.1:8766/ "$(cat piano.js)"                 # the piano: notes found, how late (served, for the samples)
node cdpmic.mjs "$PWD/../index.html" '<expr>' [w h out.png]           # with Chrome's fake microphone, for the UI
```
