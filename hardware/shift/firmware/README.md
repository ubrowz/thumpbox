# Thumpbox Shift, on the Daisy Seed3 Pedal Dev Kit

Firmware that makes the [Seed3 Pedal Dev Kit](https://github.com/daisyaudio/Seed3-DevKit-Pedal) a Shift pedal:
Thumpbox's pitch shifter, giving the same samples as the page (see `../README.md`).

> **Not yet run on the board.** Written against libDaisy's `pedal_devkit.h` (daisyaudio/libDaisy at `d74d16d`). It
> builds with Arm GNU Toolchain 16.2 and fits, and the shared code is tested on the desktop. The first steps on the
> board are below.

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
