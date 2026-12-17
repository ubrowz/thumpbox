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
| 2 | **Enclosure: Hammond [1590Z150](https://www.hammfg.com/part/1590Z150)** | The board is 197 × 100 mm. That rules out the usual pedal boxes: the 1590BB is far too small, and the 1590DD takes boards up to about 178 mm. The 1590Z150 is 221 × 121 × 81 mm, for boards up to about 206.7 × 105.8 mm ([drawing](https://www.hammfg.com/files/parts/pdf/1590Z150PL.pdf)). Deep: more a small multi-effect than a stompbox. |
| 3 | **Mounting hardware** | 4 M3 standoffs and screws, for the board's four corner holes (H1–H4). The pots have no threaded bushing, so they cannot hold the board to the lid; the standoffs do. Their length follows from how close under the lid the board has to sit for the pots to come through. |
| 4 | **Optional: bigger knobs, 3 to 6** | Small ones come on the pots. VR1–VR3 are used. The pots are Alpha RV09 (`RV09AF-40-25K-B10K`, 25 mm shaft): check the shaft (knurled or D) before buying knobs for it. |
| 5 | **Optional: 2 light pipes (5 mm)** | LED1 (on) and LED2 (the preset's colour) are on the board. They show through holes in the lid if the board sits close under it; otherwise light pipes bring them up. |
| 6 | **Tools for the box** | Drill, step drill (about 4–20 mm), centre punch, deburring tool or file, masking tape for marking. Holes in the lid for the pots, toggles, footswitches and the two LEDs; in the sides for IN LEFT, the OUT jacks, the power jack, and the Seed3's USB-C. |

**Power:** the kit's own 9 V supply is enough. From a pedalboard supply instead: an isolated 9 V, centre-negative
outlet with current to spare. Daisy gives the draw only as "firmware dependent"; at least 500 mA is a safety margin,
not a published figure.

**Also needed, probably already at hand:** a Mac with a USB-C port, for flashing, and two instrument cables.

**No soldering:** the board comes assembled, and the footswitches plug in.

**Reachable from outside:** the Seed3's USB-C (on the board's left edge) is how the firmware goes on and how the
delay is chosen (see below): give it a hole in the side, or open the box for it. SW4, SW5, the SD card slot and MIDI
need no holes: FSW2 does the presets.

**Check:**
1. **Before ordering: whether the kit's Seed3 is the 64 MB one.** The firmware puts its 512 KB buffer in SDRAM. The
   Seed3 datasheet gives 64 MB as standard, but one shop mentions a version with less memory.
2. **Before drilling: how the board sits in the 1590Z150.** There is no drill template or recommended box. The jacks
   are on the board's back edge and the pots on its face, so the board hangs under the lid on the standoffs, with the
   jacks through the back wall. Measure with the kit in hand. The kit's KiCad files
   ([Seed3-DevKit-Pedal](https://github.com/daisyaudio/Seed3-DevKit-Pedal)) give the hole positions for a drill
   template.

## The controls

| | |
|---|---|
| **IN LEFT** (J2) | the bass (the kit's 1 MΩ instrument input); IN RIGHT is not used |
| **OUT LEFT, OUT RIGHT** | the pedal, the same on both |
| **VR1 Shift** | −12 … +12 semitones, a step per 1/24 of the knob; noon is 0 |
| **VR2 Dry** | the bass as played, added; halfway is −12 dB, as on the page |
| **VR3 Level** | off … +12 dB; noon (a little either side) is exactly as loud as it comes in; past 0.7 the output is rounded off, as on the page |
| **FSW1** | on / off |
| **FSW2** | tap: the next preset. Hold 1 s while the pedal is off: store Shift and Dry in this preset |
| **SW4, SW5** (the small buttons) | the previous / next preset |
| **LED1** | on |
| **LED2** | the preset's colour: red, yellow, green, cyan, blue, magenta, white. White flash: stored. Blinking red: the pedal came late while heard, or a store refused because it was on |

**Presets** are 7 shifts with their Dry, for a set list, kept in flash with the one in use. Out of the box: −2, +2,
−12 with Dry 100 (an octave below, doubled), −5, +5, +7 with Dry 50 (fifths), +12 with Dry 50. Recalling one sets the
shift and Dry. VR1 and VR2 then leave it alone until they are turned. Storing writes the flash, which holds the main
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
