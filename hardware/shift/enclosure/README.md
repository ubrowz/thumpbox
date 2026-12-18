# A box for the Shift pedal

Two ways to house the [Seed3 Pedal Dev Kit](../firmware/README.md#what-to-buy):

- **3D-printed, from a print service:** `box-shell.stl` and `box-bottom.stl`, made by `box.py`.
- **A box of your own** (wood, a bought metal box): `template.pdf`, a 1:1 drill template, made by `template.py`.

Also worth a look before printing this one: Cold Earth Industries' PDK-1, a 3D-printed box for the same kit, fitted
to a real one, with MIDI, USB and the SD card reachable from outside. In December 2026 it was announced on Instagram,
its files to follow on Printables. Its top panel names the kit's generic controls, not Shift, Dry and Level.

Both take the parts' positions from the kit's KiCad board, Rev4
([ES-Seed3-DevKit-Pedal](https://github.com/daisyaudio/ES-Seed3-DevKit-Pedal), commit ff67e2b).

![The printed box](preview.png)

## The printed box

205.5 × 163.6 × 44 mm. On the right, a rail 10 mm higher over the kit's MIDI sockets (21 mm tall), and over the
jacks along the back a ridge 2 mm higher. Two parts:

- **The shell**: the top and the four walls in one piece.
  - The board hangs under the top on four printed pillars, at its holes H1–H4.
  - Engraved round the Shift knob (VR1): its scale, 13 ticks for −6 … +6 semitones over the pot's 280°, noon 0,
    longer at 0 and ±5 (a fourth). Turn the setting `SCALE` off in `box.py` to leave it out.
  - Through the top: the pots, the LEDs (in short printed tubes, so the light doesn't bleed), the toggles, and the two
    footswitches in front of the board, with ribs under the top round them.
  - In the back wall: OUT RIGHT, OUT LEFT, IN RIGHT, IN LEFT, the power jack and EXPRESSION.
  - In the left wall: a slot for the Seed3's USB-C.
- **The bottom plate**, with a rim that locates it inside the walls, screwed into bosses in the corners.

**Print:** MJF or SLS nylon (PA12) from a print service such as JLCPCB's JLC3DP or Craftcloud: strong enough to stomp
on, accurate, no supports, and it takes self-tapping screws. Upload both STL files; they are in mm. PETG or ASA on
an FDM printer also works (not PLA: it softens at about 55 °C, in a hot car).

**Assemble:**
1. Line the inside with copper foil tape (see the shopping list): the top, the walls, and into the right-hand rail,
   so that it presses on the MIDI sockets' metal shells, which are on the board's ground.
2. Plug the footswitches' cables into FSW_1 (on/off) and FSW_2 (presets). Fit the footswitches through the top:
   FSW2 left, FSW1 right.
3. Put the board in from below, the pots and LEDs into their holes, and screw it to the pillars: 4 × M3 self-tapping
   screws, through H1–H4.
4. Screw on the bottom plate: 4 × M3 self-tapping, and stick on the kit's rubber feet.

**Flashing** needs the Seed3's BOOT and RESET buttons: take off the bottom plate and the board's four screws.
Choosing the delay only needs the USB-C, through the slot.

### Measure before ordering

Measure these on the kit, change them at the top of `box.py` if they differ, and run it again:

| `box.py` | What | Now | Where it comes from |
|---|---|---|---|
| `JACK_H`, `JACK_AXIS` | how high the jacks stand; their axis | 13.0, 6.5 | estimate |
| `DC_H`, `DC_AXIS` | the same for the power jack | 11.0, 6.3 | estimate |
| `SEED_H`, `SEED_USB_AXIS` | the Seed3's top; its USB-C's middle | 10.0, 5.5 | estimate |
| `TOGGLE_HOLES` | do the toggles' bushings reach 15.5 mm above the board? | yes | estimate |
| `FSW_THREAD` | the footswitches' thread | 12.2 (M12) | the kit's description |
| the pots | body 8.2 mm, shaft to 25 mm above the board | | [Alpha's drawing](https://www.thonk.co.uk/wp-content/uploads/2026/05/Alpha-Thonk-SP26010053-RV09AF-40-25K-B1M-0085.pdf) |
| the MIDI sockets | 21 mm tall | | [Switchcraft's 57PC5F drawing](https://cdn.components.ru/media/PDF/5861868.pdf) |

Heights are above the board's top face. The top's underside is 12 mm above the board (`H_UNDER`); where a part stands
higher, the top is raised over it, with 1 mm to spare. Also check that nothing else on the board stands higher than
11 mm: the tallest capacitors are 7.7 mm.

**Run it:**
```
python3 -m venv venv && venv/bin/pip install manifold3d numpy
venv/bin/python box.py
```

## The drill template

`python3 template.py` writes `template.html` and, with Chrome, `template.pdf`: the top and the back wall of a
Hammond 1550J, 1:1 on A4 landscape. The box's size, wall thickness and the board's place in it are at the top of
the script, for a box of another size. Print at 100% and check the 100 mm bar with a ruler before drilling. The notes
on page 2 say what to measure first.
