#!/usr/bin/env python3
"""A 3D-printed box for the Shift pedal: the Seed3 Pedal Dev Kit, Rev4, with its two footswitches.

Writes box-shell.stl (the top and the four walls, in one piece) and box-bottom.stl (the bottom plate):
  python3 -m venv venv && venv/bin/pip install manifold3d numpy
  venv/bin/python box.py
Sizes are in mm. Meant for a print service: MJF or SLS nylon (PA12) is the first choice (strong, accurate,
takes self-tapping screws); PETG or ASA on an FDM printer also works.

How it goes together: the board hangs under the top on four pillars (at its holes H1-H4), held by four M3
self-tapping screws from below. The pots, LEDs and toggles come up through the top; the jacks and the power
jack sit just inside the back wall, behind holes; the Seed3's USB-C sits just inside the left wall, behind a
slot. The footswitches go through the top in front of the board, their cables to FSW_1 and FSW_2. The bottom
plate closes it with four more M3 self-tapping screws into bosses in the corners.

Where the parts come from: positions from the kit's KiCad board (github.com/daisyaudio/ES-Seed3-DevKit-Pedal,
commit ff67e2b), as in template.py. Heights from the makers' drawings where there is one: the pots (Alpha
RV09AF-40-25K: body 8.2 mm, shaft to 25 mm above the board), the MIDI sockets (Switchcraft 57PC5F: 21 mm
tall). The rest are estimates: they are marked MEASURE below. Measure them on the kit before ordering a print.
"""
import math, os, struct, sys
import numpy as np
from manifold3d import Manifold, CrossSection, JoinType

# ---------------------------------------------------------------- measure these on the kit before ordering
JACK_H = 13.0        # MEASURE: how high the jacks (J2-J6) stand above the board
JACK_AXIS = 6.5      # MEASURE: the height of a jack's axis (the middle of the plug) above the board
DC_AXIS = 6.3        # MEASURE: the same for the power jack (J8)
DC_H = 11.0          # MEASURE: how high the power jack stands
SEED_H = 10.0        # MEASURE: the top of the Seed3 module (its USB-C, its buttons) above the board
SEED_USB_AXIS = 5.5  # MEASURE: the middle of the Seed3's USB-C above the board
TOGGLE_HOLES = True  # MEASURE: do the toggles' bushings reach the top (H_UNDER + TOP above the board)? If so they
                     # need their holes, even unused.
FSW_THREAD = 12.2    # the footswitches' thread (M12); check the kit's

# ---------------------------------------------------------------- the Shift scale, engraved round VR1
# 13 ticks for the knob's −6 … +6 semitones (SW1 adds the octave), spread over the pot's 280°: noon (0) points to the
# back, turning clockwise goes up. 0 and ±5 (a fourth) are longer, ±6 end the scale. The pots are 18 mm apart, so
# the ticks stay within 11 mm: knobs up to about 13 mm across leave them visible and don't cover VR2's.
SCALE = True
SCALE_DEG = 280.0    # the pot's rotation (Alpha RV09A: 280° ± 5°)
SCALE_STEPS = 6      # −6 … +6
SCALE_R = (7.5, 9.5, 11.0)   # the ticks' inner radius, outer radius, and outer radius of the long ones
SCALE_W, SCALE_DEPTH = 0.8, 0.5

# ---------------------------------------------------------------- the box
WALL, TOP, BOTTOM = 3.0, 3.5, 2.5
H_UNDER = 12.0       # the board's top face to the underside of the top: the pots' shafts stand 25 - 12 - 3.5 = 9.5
                     # mm above the top for the knobs
INNER_H = 38.0       # the bottom plate to the underside of the top: room for the footswitches' bodies under the top
GAP_L, GAP_R = 1.0, 1.5   # the board's left and right edges to the walls (left: the Seed3's USB-C close to it)
GAP_BACK = 2.6       # the board's back edge to the back wall: the jacks' noses stand 2.35 mm past the edge
FRONT = 55.0         # the strip in front of the board, for the footswitches
CLEAR = 1.0          # room above every part under the top
R_CORNER = 4.0       # the box's rounded vertical edges

PCB_W, PCB_D, PCB_T = 197.0, 100.0, 1.6
W = 2 * WALL + GAP_L + PCB_W + GAP_R
D = 2 * WALL + GAP_BACK + PCB_D + FRONT
Z_TOP = BOTTOM + INNER_H + TOP          # the top's outer face, from the bottom plate's underside
Z_UNDER = Z_TOP - TOP
Z_PCB = Z_UNDER - H_UNDER               # the board's top face
OX = WALL + GAP_L                       # the board's left edge
OYB = WALL + GAP_BACK                   # the board's back edge, from the box's back face

def bx(x):            # board x -> box X (from the left face)
    return OX + x

def by(y):            # board y (from its back edge, to the front) -> box Y (from the front face, to the back)
    return D - OYB - y

# the board's parts, in board coordinates (mm from its back left corner)
POTS = [(120, 46), (138, 46), (156, 46), (120, 70), (138, 70), (156, 70)]   # VR1-VR3 used, VR4-VR6 not
TOGGLES = [(30, 90), (48, 90), (66, 90)]
LEDS = [(156, 89.73), (30, 80.24)]                                          # LED1 on, LED2 the preset
LED_TOP = 8.6                                                               # a 5 mm LED's height
HOLES = [(5, 5), (5, 95), (192, 5), (192, 95)]                              # H1-H4
JACKS = [20.12, 45.12, 70.12, 95.12, 163.12]                                # J5 J3 J4 J2 J6: x of the axis
DC_X = 116.5                                                                # J8
SEED_USB_Y = 62.7                                                           # the Seed3's USB-C, at the left edge
DIN = (175.0, 10.5, 197.0, 79.5)                                            # J11 J1 J10: x0 y0 x1 y1, 21 mm tall
DIN_H = 21.0
FSW_X = [W / 3, 2 * W / 3]                                                  # FSW2 presets, FSW1 on / off
FSW_Y = WALL + FRONT / 2                                                    # box Y, the middle of the front strip

# Raised parts of the top, where a part stands higher than H_UNDER: (box x0, x1, y0, y1, raise)
def raise_for(h):
    return max(0.0, h + CLEAR - H_UNDER)

RAISES = [
    # the back strip, over the jacks and the power jack, across the whole width
    (0.0, W, by(24.0), D, raise_for(max(JACK_H, DC_H))),
    # the right side, over the MIDI sockets, along the whole depth
    (bx(DIN[0] - 2.0), W, 0.0, D, raise_for(DIN_H)),
]


def raise_at(X, Y):
    r = 0.0
    for x0, x1, y0, y1, h in RAISES:
        if x0 <= X <= x1 and y0 <= Y <= y1:
            r = max(r, h)
    return r


# ---------------------------------------------------------------- geometry helpers
SEG = 64

def rounded_rect(x0, y0, x1, y1, r):
    """a rectangle with rounded corners, as a 2D cross-section"""
    sq = CrossSection.square((x1 - x0 - 2 * r, y1 - y0 - 2 * r)).translate((x0 + r, y0 + r))
    return sq.offset(r, JoinType.Round, quality=SEG)


def box(x0, y0, z0, x1, y1, z1):
    return Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))


def cyl(x, y, z0, z1, r, r1=None):
    return Manifold.cylinder(z1 - z0, r, r if r1 is None else r1, SEG).translate((x, y, z0))


def hcyl_y(x, y0, y1, z, r):
    """a cylinder along Y (holes in the back wall)"""
    return Manifold.cylinder(y1 - y0, r, r, SEG).rotate((-90, 0, 0)).translate((x, y0, z))


def slot_x(x0, x1, y, z, w, h, r):
    """a rounded slot through a wall along X (the USB-C)"""
    cs = rounded_rect(-w / 2, -h / 2, w / 2, h / 2, r)
    return cs.extrude(x1 - x0).rotate((0, 90, 0)).translate((x0, y, z))


def union(parts):
    out = parts[0]
    for p in parts[1:]:
        out = out + p
    return out


# ---------------------------------------------------------------- the shell
def shell():
    outline = rounded_rect(0, 0, W, D, R_CORNER)
    inner = rounded_rect(WALL, WALL, W - WALL, D - WALL, max(0.5, R_CORNER - WALL))
    outer = outline.extrude(Z_TOP - BOTTOM).translate((0, 0, BOTTOM))
    cavity = inner.extrude(Z_UNDER - BOTTOM + 0.01).translate((0, 0, BOTTOM - 0.01))
    for x0, x1, y0, y1, h in RAISES:
        if h <= 0:
            continue
        zone = CrossSection.square((x1 - x0, y1 - y0)).translate((x0, y0))
        outer = outer + (zone ^ outline).extrude(h + 0.01).translate((0, 0, Z_TOP - 0.01))
        cav = CrossSection.square((x1 - x0 + 2 * WALL, y1 - y0 + 2 * WALL)).translate((x0 - WALL, y0 - WALL))
        # the raised cavity stops a wall's thickness short of the zone's open sides, so the step keeps a wall
        cav_x0 = x0 + (WALL if x0 > 0 else 0)
        cav_x1 = x1 - (WALL if x1 < W else 0)
        cav_y0 = y0 + (WALL if y0 > 0 else 0)
        cav_y1 = y1 - (WALL if y1 < D else 0)
        cav = CrossSection.square((cav_x1 - cav_x0, cav_y1 - cav_y0)).translate((cav_x0, cav_y0)) ^ inner
        cavity = cavity + cav.extrude(h + 0.02).translate((0, 0, Z_UNDER - 0.01))
    s = outer - cavity

    adds, cuts = [], []
    # pillars for the board, at H1-H4: from the board up into the top; M3 self-tapping, 2.6 mm pilot
    for x, y in HOLES:
        X, Y = bx(x), by(y)
        z1 = Z_UNDER + raise_at(X, Y) + 0.5
        adds.append(cyl(X, Y, Z_PCB, z1, 4.0))
        cuts.append(cyl(X, Y, Z_PCB - 0.1, Z_PCB + 10.0, 1.3))
    # bosses for the bottom plate, in the four corners, fused to the walls
    for cx, sx in ((WALL, 1), (W - WALL, -1)):
        for cy, sy in ((WALL, 1), (D - WALL, -1)):
            X, Y = cx + sx * 4.5, cy + sy * 4.5
            adds.append(cyl(X, Y, BOTTOM, BOTTOM + 12.0, 4.5))
            adds.append(box(min(cx, X), min(cy, Y), BOTTOM, max(cx, X), max(cy, Y), BOTTOM + 12.0))
            cuts.append(cyl(X, Y, BOTTOM - 0.1, BOTTOM + 10.0, 1.3))
    # ribs under the top round each footswitch, for stomping
    for X in FSW_X:
        for a in (45, 135, 225, 315):
            rib = box(12.0, -1.25, Z_UNDER - 8.0, 22.0, 1.25, Z_UNDER + 0.01).rotate((0, 0, a))
            adds.append(rib.translate((X, FSW_Y, 0)))
    # light tubes from the top down to just above the LEDs: no light bleeding round them
    for x, y in LEDS:
        X, Y = bx(x), by(y)
        adds.append(cyl(X, Y, Z_PCB + LED_TOP + CLEAR, Z_UNDER + 0.01, 3.75))
    s = s + union(adds)

    # holes in the top
    for x, y in POTS:
        cuts.append(cyl(bx(x), by(y), Z_PCB, Z_TOP + 1, 3.5))
    if TOGGLE_HOLES:
        for x, y in TOGGLES:
            cuts.append(cyl(bx(x), by(y), Z_PCB + 8, Z_TOP + 1, 3.25))
    for x, y in LEDS:
        cuts.append(cyl(bx(x), by(y), Z_PCB + LED_TOP, Z_TOP + 1, 2.6))
    for X in FSW_X:
        cuts.append(cyl(X, FSW_Y, Z_UNDER - 9, Z_TOP + 1, FSW_THREAD / 2))
    if SCALE:
        X, Y = bx(POTS[0][0]), by(POTS[0][1])
        r0, r1, r2 = SCALE_R
        for k in range(-SCALE_STEPS, SCALE_STEPS + 1):
            long_ = k == 0 or abs(k) == 5 or abs(k) == SCALE_STEPS
            tick = box(-SCALE_W / 2, r0, Z_TOP - SCALE_DEPTH, SCALE_W / 2, r2 if long_ else r1, Z_TOP + 1)
            # noon along +Y (the back), clockwise seen from above
            cuts.append(tick.rotate((0, 0, -k * SCALE_DEG / (2 * SCALE_STEPS))).translate((X, Y, 0)))
    # the back wall: the jacks (10 mm: a plug's 6.35 mm sleeve with room) and the power jack (10.5 mm)
    for x in JACKS:
        cuts.append(hcyl_y(bx(x), D - WALL - 1, D + 1, Z_PCB + JACK_AXIS, 5.0))
    cuts.append(hcyl_y(bx(DC_X), D - WALL - 1, D + 1, Z_PCB + DC_AXIS, 5.25))
    # the left wall: the Seed3's USB-C, a slot for the plug's body (14 x 8.5)
    cuts.append(slot_x(-1, WALL + 1, by(SEED_USB_Y), Z_PCB + SEED_USB_AXIS, 14.0, 8.5, 3.0))
    return s - union(cuts)


# ---------------------------------------------------------------- the bottom plate
def bottom():
    outline = rounded_rect(0, 0, W, D, R_CORNER)
    p = outline.extrude(BOTTOM)
    # a rim inside the walls, to locate the plate: 1.5 wide, 2 high, 0.3 clearance; cut away at the corner bosses
    rim_o = rounded_rect(WALL + 0.3, WALL + 0.3, W - WALL - 0.3, D - WALL - 0.3, 0.8)
    rim_i = rounded_rect(WALL + 1.8, WALL + 1.8, W - WALL - 1.8, D - WALL - 1.8, 0.5)
    rim = (rim_o - rim_i).extrude(2.0).translate((0, 0, BOTTOM))
    cuts = []
    for cx, sx in ((WALL, 1), (W - WALL, -1)):
        for cy, sy in ((WALL, 1), (D - WALL, -1)):
            X, Y = cx + sx * 4.5, cy + sy * 4.5
            cuts.append(box(min(cx, X + sx * 6) - 1, min(cy, Y + sy * 6) - 1, BOTTOM - 0.1,
                            max(cx, X + sx * 6) + 1, max(cy, Y + sy * 6) + 1, BOTTOM + 2.1))
            # a countersunk hole for an M3 screw
            cuts.append(cyl(X, Y, -0.1, BOTTOM + 0.1, 1.7))
            cuts.append(cyl(X, Y, -0.1, 1.6, 3.3, 1.7))
    return (p + rim) - union(cuts)


# ---------------------------------------------------------------- output
def write_stl(m, path):
    mesh = m.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3]
    t = np.asarray(mesh.tri_verts)
    with open(path, "wb") as f:
        f.write(b"Thumpbox Shift box".ljust(80, b" "))
        f.write(struct.pack("<I", len(t)))
        for a, b, c in t:
            p0, p1, p2 = v[a], v[b], v[c]
            n = np.cross(p1 - p0, p2 - p0)
            l = np.linalg.norm(n)
            n = n / l if l > 0 else n
            f.write(struct.pack("<12fH", *n, *p0, *p1, *p2, 0))
    return len(t)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    s, b = shell(), bottom()
    for m, name in ((s, "box-shell.stl"), (b, "box-bottom.stl")):
        assert m.status().name == "NoError", m.status()
        lo, hi = m.bounding_box()[:3], m.bounding_box()[3:]
        n = write_stl(m, os.path.join(here, name))
        print(f"{name}: {hi[0]-lo[0]:.1f} x {hi[1]-lo[1]:.1f} x {hi[2]-lo[2]:.1f} mm, "
              f"{m.volume()/1000:.0f} cm3, {n} triangles, genus {m.genus()}")
    print(f"box {W:.1f} x {D:.1f} x {Z_TOP:.1f} mm (+ the raised parts: "
          + ", ".join(f"{h:.1f}" for *_, h in RAISES) + ")")
    print(f"pots' shafts above the top: {25.0 - H_UNDER - TOP:.1f} mm")


if __name__ == "__main__":
    main()
