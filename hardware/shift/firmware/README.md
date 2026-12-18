# Thumpbox Shift, on the Daisy Seed3 Pedal Dev Kit

Firmware that makes the [Seed3 Pedal Dev Kit](https://github.com/daisyaudio/Seed3-DevKit-Pedal) a Shift pedal:
Thumpbox's pitch shifter, giving the same samples as the page (see `../README.md`).

> **Not yet run on the board.** Written against libDaisy's `pedal_devkit.h` (daisyaudio/libDaisy at `d74d16d`). It
> builds with Arm GNU Toolchain 16.2 and fits, and the shared code is tested on the desktop. The first steps on the
> board are below.

## What to buy

Nothing is bought yet; this is the list as of December 2026.

| | Item | Notes |
|---|---|---|
| 1 | **[Daisy Seed3 Pedal Dev Kit](https://daisy.audio/products/seed3-development-kit-pedal)** | About €228 incl. VAT, shipped from the Netherlands. In the box: the dev board, **a Seed3**, **a 9 V centre-negative power supply**, **a USB-C cable**, 2 footswitches, 6 rubber feet. The board comes assembled, the Seed3 soldered on and small knobs on the pots. The footswitches plug into two 2-pin connectors (FSW_1, FSW_2), so they go on cables, anywhere on the lid. |
| 2 | **Enclosure: 3D-printed, from a print service** | [`../enclosure/`](../enclosure/): `box-shell.stl` (the top and walls, one piece) and `box-bottom.stl`, 205.5 × 163.6 × 44 mm, with a raised rail on the right over the MIDI sockets. Upload both to a print service (JLCPCB's JLC3DP, Craftcloud, a local one) in **MJF or SLS nylon (PA12)**: strong enough to stomp on, accurate, and it takes self-tapping screws. Roughly €30–70. **Measure the kit before ordering** (see Check, below). |
| 3 | **Screws** | 8 × M3 self-tapping screws for plastic, about 8 mm long (e.g. pan head, "for thermoplastics"): 4 hold the board to the pillars under the top, 4 hold the bottom plate (countersunk heads for those 4, if you want them flush). No standoffs: they are printed in. |
| 4 | **Copper foil tape, about 25 mm wide, a few metres** | Plastic doesn't shield like a metal box, and the kit's 1 MΩ input picks up hum. Line the inside of the top and the walls; run it into the right-hand rail so that it presses against the MIDI sockets' metal shells, which are on the board's ground (pads GND1/GND2 of J1, J10, J11). No soldering. Overlap the strips: the glue doesn't conduct, so press each overlap or fold a little over. |
| 5 | **Optional: other knobs, 3** | Small ones come on the pots. VR1–VR3 are used. The pots are Alpha RV09AF-40-25K (6 mm knurled shaft, 25 mm from the board); in the printed box 9.5 mm of it stands above the top. For Shift (VR1), a knob with a pointer line, to read the scale engraved round it. Keep the knobs at most about 13 mm across: the pots are 18 mm apart, and a bigger knob on VR2 covers VR1's scale. |
| 6 | **Tools** | A screwdriver. |

**Or a box of your own** (wood, or a bought metal box): [`../enclosure/template.pdf`](../enclosure/template.pdf) is a
1:1 drill template for a Hammond 1550J (275 × 175 × 67 mm), made by [`template.py`](../enclosure/template.py), which
also takes other sizes. The usual pedal boxes are too small: the board is 197 × 100 mm and the footswitches need a
strip in front of it.

**Power:** the kit's own 9 V supply is enough. From a pedalboard supply instead: an isolated 9 V, centre-negative
outlet with current to spare. Daisy gives the draw only as "firmware dependent"; at least 500 mA is a safety margin,
not a published figure.

**Also needed, probably already at hand:** a Mac with a USB-C port, for flashing, and two instrument cables.

**No soldering:** the board comes assembled, and the footswitches plug in.

**Reachable from outside:** the Seed3's USB-C, through a slot in the box's left wall: how the delay is chosen
(see below). Flashing also needs the Seed3's BOOT and RESET buttons, which are inside: open the box for that. SW4,
SW5, the SD card slot and MIDI need no holes: FSW2 does the presets.

**Check:**
1. **Before ordering: whether the kit's Seed3 is the 64 MB one.** The firmware puts its 512 KB buffer in SDRAM. The
   Seed3 datasheet gives 64 MB as standard, but one shop mentions a version with less memory.
2. **Before ordering the print: measure the kit.** Daisy gives no box or 3D models of the pots, jacks and toggles,
   so the box ([`../enclosure/box.py`](../enclosure/box.py)) takes the positions from the kit's KiCad files
   ([ES-Seed3-DevKit-Pedal](https://github.com/daisyaudio/ES-Seed3-DevKit-Pedal), Rev4), the pots' and the MIDI
   sockets' heights from their makers' drawings, and estimates the rest. With the kit in hand, measure the values
   marked `MEASURE` at the top of `box.py` (how high the jacks, the power jack, the Seed3 and its USB-C stand; whether
   the toggles reach the top), change them where they differ, and run it again for new STL files. See
   [`../enclosure/README.md`](../enclosure/README.md).

## The controls

| | |
|---|---|
| **IN LEFT** (J2) | the bass (the kit's 1 MΩ instrument input); IN RIGHT is not used |
| **OUT LEFT, OUT RIGHT** | the pedal, the same on both |
| **VR1 Shift** | −6 … +6 semitones, a step per 1/12 of the knob (about 21°); noon is 0. Added to SW1; the sum stays within −12 … +12 |
| **SW1** (the 3-way toggle) | the octave: up +12, middle 0, down −12. If up turns out to be −12, set `SW1_FLIP` in `src/main.cpp` |
| **VR2 Dry** | the bass as played, added; halfway is −12 dB, as on the page |
| **VR3 Level** | off … +12 dB; noon (a little either side) is exactly as loud as it comes in; past 0.7 the output is rounded off, as on the page |
| **FSW1** | on / off |
| **FSW2** | tap: the next preset. Hold 1 s while the pedal is off: store Shift and Dry in this preset |
| **SW4, SW5** (the small buttons) | the previous / next preset |
| **LED1** | on |
| **LED2** | the preset's colour: red, yellow, green, cyan, blue, magenta, white. White flash: stored. Blinking red: the pedal came late while heard, or a store refused because it was on. While the shift is turned: dark for a moment at every semitone, longer (a quarter second) at 0, ±5, ±7 and ±12, to count from |

**Presets** are 7 shifts with their Dry, for a set list, kept in flash with the one in use. Out of the box: −2, +2,
−12 with Dry 100 (an octave below, doubled), −5, +5, +7 with Dry 50 (fifths), +12 with Dry 50. Recalling one sets the
shift and Dry. VR1 and VR2 then leave it alone until they are turned (VR1 also once SW1 is moved). Storing writes the flash, which holds the main
loop up for up to a few hundred milliseconds, so it is done only while the pedal is off, where that is not heard.

Off, or at 0, the bass goes around the pedal with no delay (`ShiftBox`). Level and the rounding-off apply either way.
With no power, expect no sound: nothing in the kit's documentation mentions a relay bypass (its
[schematic](https://daisy.nyc3.cdn.digitaloceanspaces.com/products/seed-3-pedal/ES-Seed3-DevKit-Pedal-Rev3.pdf) would tell).

## Building and flashing

You need the Arm GNU toolchain (`arm-none-eabi-gcc`), `dfu-util` and libDaisy. `brew install --cask
gcc-arm-embedded` installs the toolchain into `/Applications/ArmGNUToolchain` and asks for an admin password. Without
one, the same signed package can be unpacked into your home folder instead (what was done here):

```
brew fetch --cask gcc-arm-embedded
pkgutil --expand-full "$(brew --cache --cask gcc-arm-embedded)" /tmp/armpkg
mv /tmp/armpkg/Payload ~/.local/arm-gnu-toolchain-16.2.rel1
export PATH=~/.local/arm-gnu-toolchain-16.2.rel1/bin:$PATH     # in each terminal, or in ~/.zshrc
```

Then:

```
brew install dfu-util
cd hardware/shift/firmware
git clone --recurse-submodules https://github.com/daisyaudio/libDaisy.git
git -C libDaisy checkout d74d16d          # the version this was written against
make -C libDaisy
make
```

To flash it, hold **BOOT** on the Seed3, tap **RESET**, let go of BOOT, then `make program-dfu`.

The Makefile builds the shared code (`../src`) as C++17 with `-O2` and **`-ffp-contract=off`**. GCC fuses a
multiply and an add into one instruction by default (`vfma`), rounding once where the page rounds twice. That would
not break the pedal, but it would no longer give the page's samples. With the flag there is no `vfma` in the
program; the `vmla` and `vmls` that remain round the product before adding, as the page does.

The build uses 123 KB of the 128 KB internal flash, 377 KB of the 512 KB internal SRAM and 512 KB of SDRAM. That
leaves little room in the flash. If a change makes it too big, build with `APP_TYPE=BOOT_SRAM` and use Daisy's
bootloader (`make program-boot`).

## First steps on the board: choosing the delay

The pedal runs `SHIFT_DELAY_MS` behind the audio (8 ms unless set). How much it needs depends on how fast the
Cortex-M7 does the searches, which the desktop could not tell (see `../README.md`, The work). The firmware measures
it. Open the USB serial port (for example `screen /dev/tty.usbmodem* 115200`); every 2 s it prints:

```
busy 41%  cycles/pair 6.20  cycles/sample 1032  furthest behind 2.8 ms  late 0 (heard 0)
```

- **cycles/pair**: what one multiply-add pair of a search costs. Divide 10 000 by it for the "pairs per sample
  period" of the table in `../README.md`, and read the delay needed there.
- **furthest behind**: the most the pedal fell behind the audio in those 2 s. Play hard at **+12** (the most work)
  with fast plucks for a while: the delay should be comfortably more than the worst value seen.
- **late (heard)**: samples that went out as played because the pedal was not ready, while it was heard. It must stay
  0. LED2 blinks red when it is not.

Then build with that delay, for example `make clean && make SHIFT_DELAY_MS=4 && make program-dfu`.

## What is where

- `src/main.cpp`: the controls, the presets, the level, the measuring. The pedal itself is `../src/ShiftBox.h`.
- Memory: the shifter's full-rate buffer (512 KB) in SDRAM; its decimated buffer (128 KB), which the searches read,
  and the rest of the box (about 175 KB) in the internal SRAM. The box is made after `hw.Init()`, because the SDRAM
  does not run before.
- The pedal runs in the main loop, a sample at a time, with the controls read every millisecond in between. The audio
  interrupt (48-sample blocks at 48 kHz) only moves samples through the Decoupler and applies the level.
