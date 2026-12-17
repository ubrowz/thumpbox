#!/usr/bin/env python3
"""Drill template for the Shift pedal: the Seed3 Pedal Dev Kit in a Hammond 1550J.

Writes template.html (two A4 landscape pages, drawn 1:1) and, if Chrome is found, prints it to template.pdf:
  python3 template.py
Print at 100% ("actual size"), then check the 100 mm bar with a ruler before drilling.

Positions come from the kit's KiCad board, Rev4 (github.com/daisyaudio/ES-Seed3-DevKit-Pedal, commit ff67e2b):
each part's footprint position and rotation, and where its shaft, bushing, LED or plug sits in the footprint.
Board coordinates below are in mm from the board's back left corner (KiCad (50, 55)), x to the right, y to the front.

The box: Hammond 1550J, 275 x 175 mm outside, about 267 x 167 mm inside, walls about 4 mm (check Hammond's drawing).
The board (197 x 100 mm) hangs under the top on standoffs, centred left to right, its back edge GAP_BACK from the
back wall so that the jacks' noses (2.4 mm past the board's edge) clear it. The footswitches are on cables, in the
strip in front of the board.

Not known from the KiCad files (no 3D models for the pots, toggles and MIDI sockets): how high the parts stand, so how
far under the top the board hangs, and so how high the holes in the back wall are. The back wall shows where along it
each hole goes; its height is to be measured with the kit in hand (see the notes on the page).
"""
import os, shutil, subprocess

# --- the box ---
BOX_W, BOX_D = 275.0, 175.0      # outside, left to right and back to front
WALL = 4.0                       # about: (275 - 267) / 2
BOX_H = 67.0                     # outside height with the lid
GAP_BACK = 3.0                   # inside of the back wall to the board's back edge

# --- the board ---
PCB_W, PCB_D = 197.0, 100.0
OX = (BOX_W - PCB_W) / 2         # board's left edge from the box's left edge, outside
OY = WALL + GAP_BACK             # board's back edge from the box's back edge, outside

# (name, board x, board y, hole diameter, what it is, used by the firmware)
TOP = [
    ("VR1", 120.0, 46.0, 7.0, "Shift", True),
    ("VR2", 138.0, 46.0, 7.0, "Dry", True),
    ("VR3", 156.0, 46.0, 7.0, "Level", True),
    ("VR4", 120.0, 70.0, 7.0, "not used", False),
    ("VR5", 138.0, 70.0, 7.0, "not used", False),
    ("VR6", 156.0, 70.0, 7.0, "not used", False),
    ("SW1", 30.0, 90.0, 6.5, "toggle, not used", False),
    ("SW2", 48.0, 90.0, 6.5, "toggle, not used", False),
    ("SW3", 66.0, 90.0, 6.5, "toggle, not used", False),
    ("LED1", 156.0, 89.73, 5.2, "on", True),          # pin 1 at (156, 91), LED centre 1.27 mm along
    ("LED2", 30.0, 80.24, 5.2, "preset colour", True),  # pin 1 at (30, 77), LED centre 3.24 mm along
]
MOUNT = [("H1", 5.0, 5.0), ("H2", 5.0, 95.0), ("H3", 192.0, 5.0), ("H4", 192.0, 95.0)]   # 3.2 mm, for M3
# footswitches: on cables, in front of the board; box coordinates (outside), M12 thread
FRONT_Y = OY + PCB_D + (BOX_D - WALL - (OY + PCB_D)) / 2
FOOT = [("FSW2", BOX_W * 1 / 3, FRONT_Y, 12.2, "presets"), ("FSW1", BOX_W * 2 / 3, FRONT_Y, 12.2, "on / off")]
# the back wall: (name, board x of the plug's axis, hole diameter, what, used)
BACK = [
    ("J5", 20.12, 10.0, "OUT RIGHT", True),
    ("J3", 45.12, 10.0, "OUT LEFT", True),
    ("J4", 70.12, 10.0, "IN RIGHT, not used", False),
    ("J2", 95.12, 10.0, "IN LEFT: the bass", True),
    ("J8", 116.5, 8.0, "9 V power", True),
    ("J6", 163.12, 10.0, "EXPRESSION, not used", False),
]

INK, SOFT, USED, UNUSED = "#111", "#999", "#111", "#888"


def cross(x, y, d, used, label, sub, above=False):
    """a hole: its circle, a cross for the centre punch, the name, the diameter (below it, or above)"""
    c = USED if used else UNUSED
    dash = "" if used else ' stroke-dasharray="1.2 0.8"'
    r = d / 2
    t1, t2 = (y - r - 6.0, y - r - 3.0) if above else (y + r + 4.2, y + r + 7.2)
    return (f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{r:.2f}" fill="none" stroke="{c}" stroke-width="0.25"{dash}/>'
            f'<line x1="{x - r - 2:.2f}" y1="{y:.2f}" x2="{x + r + 2:.2f}" y2="{y:.2f}" stroke="{c}" stroke-width="0.15"/>'
            f'<line x1="{x:.2f}" y1="{y - r - 2:.2f}" x2="{x:.2f}" y2="{y + r + 2:.2f}" stroke="{c}" stroke-width="0.15"/>'
            f'<text x="{x:.2f}" y="{t1:.2f}" font-size="2.6" text-anchor="middle" fill="{c}">{label} ⌀{d:g}</text>'
            f'<text x="{x:.2f}" y="{t2:.2f}" font-size="2.2" text-anchor="middle" fill="{c}">{sub}</text>')


def scale_bar(x, y, upright=False):
    """100 mm, to check the print's scale with a ruler"""
    def ln(a, b, c, d, w):
        return (f'<line x1="{c}" y1="{a}" x2="{d}" y2="{b}" stroke="{INK}" stroke-width="{w}"/>' if upright else
                f'<line x1="{a}" y1="{c}" x2="{b}" y2="{d}" stroke="{INK}" stroke-width="{w}"/>')
    p, q = (y, x) if upright else (x, y)
    s = ln(p, p + 100, q, q, 0.4)
    for i in range(0, 101, 10):
        h = 3 if i % 50 == 0 else 1.5
        s += ln(p + i, p + i, q - h, q, 0.25)
    t = "100 mm: measure before drilling"
    if upright:
        return s + (f'<text x="{x + 3.5}" y="{y + 50}" font-size="2.6" text-anchor="middle" fill="{INK}" '
                    f'transform="rotate(90 {x + 3.5} {y + 50})">{t}</text>')
    return s + f'<text x="{x + 50}" y="{y + 4}" font-size="2.8" text-anchor="middle" fill="{INK}">{t}</text>'


def top_page():
    g = [f'<rect x="0" y="0" width="{BOX_W}" height="{BOX_D}" rx="4" fill="none" stroke="{INK}" stroke-width="0.4"/>',
         f'<rect x="{WALL}" y="{WALL}" width="{BOX_W - 2 * WALL}" height="{BOX_D - 2 * WALL}" rx="2" fill="none" stroke="{SOFT}" stroke-width="0.2" stroke-dasharray="2 1.5"/>',
         f'<rect x="{OX}" y="{OY}" width="{PCB_W}" height="{PCB_D}" fill="none" stroke="{SOFT}" stroke-width="0.3" stroke-dasharray="4 2"/>',
         f'<text x="{OX + PCB_W / 2}" y="{OY + 6}" font-size="2.4" text-anchor="middle" fill="{SOFT}">the board, under the top (dashed)</text>',
         f'<text x="{BOX_W / 2}" y="-3" font-size="3" text-anchor="middle" fill="{INK}">BACK: the jacks and the power</text>',
         f'<text x="{BOX_W / 2}" y="{BOX_D + 5}" font-size="3" text-anchor="middle" fill="{INK}">FRONT: you stand here</text>']
    for n, x, y, d, what, used in TOP:
        g.append(cross(OX + x, OY + y, d, used, n, what, above=(n == "LED2")))
    for n, x, y in MOUNT:
        g.append(cross(OX + x, OY + y, 3.2, True, n, "M3 standoff"))
    for n, x, y, d, what in FOOT:
        g.append(cross(x, y, d, True, n, what))
    g.append(scale_bar(OX / 2 - 3, (BOX_D - 100) / 2 - 10, upright=True))
    return ("Top: Hammond 1550J, seen from above (the closed face of the box; the lid is the bottom). "
            "Print at 100%. Notes on page 2.",
            BOX_W, BOX_D, "".join(g), [], [
                "Solid: drill. Dashed: parts the firmware does not use; drill them only if they would otherwise hit "
                "the top when the board hangs under it.",
                "Tape this on the top, its outline on the box's edges; centre-punch each cross, drill 3 mm pilots, "
                "then step up. Footswitches: M12 thread. The pots' holes take 6 mm shafts.",
                "The footswitches are on cables (FSW_1, FSW_2 on the board): they can move along the front strip."])


def back_page():
    g = [f'<rect x="0" y="0" width="{BOX_W}" height="{BOX_H}" rx="3" fill="none" stroke="{INK}" stroke-width="0.4"/>',
         f'<text x="2" y="-2.5" font-size="2.6" fill="{INK}">the top</text>',
         f'<text x="2" y="{BOX_H + 4}" font-size="2.6" fill="{INK}">the lid (bottom)</text>']
    # the line the holes' centres go on: its height is measured, see the notes; drawn 15 mm down as a placeholder
    yl = 15.0
    g.append(f'<line x1="0" y1="{yl}" x2="{BOX_W}" y2="{yl}" stroke="{INK}" stroke-width="0.2" stroke-dasharray="3 2"/>')
    g.append(f'<text x="2" y="{yl - 1.5}" font-size="2.4" fill="{INK}">'
             f'centre line: move to the measured height (see below)</text>')
    for n, x, d, what, used in BACK:
        # seen from behind the box, left and right swap: the board's x runs from right to left
        g.append(cross(BOX_W - (OX + x), yl, d, used, n, what))
    g.append(scale_bar(BOX_W / 2 - 50, BOX_H + 12))
    return ("Back wall, seen from behind (left and right are the other way round from the top)",
            BOX_W, BOX_H + 16, "".join(g),
            ["The holes go where they are drawn along the wall. Their height is not known from the KiCad files: with "
             "the board on its standoffs under the top, measure from the top's outside face to the middle of a jack's "
             "nose, and move the centre line there (the power jack's centre may differ: measure it too).",
             "Holes: 10 mm for the jacks (a plug's 6.35 mm sleeve, with room), 8 mm for the power plug. Widen if a "
             "cable's plug body does not reach.",
             "No hole for the Seed3's USB-C: it is 35 mm in from the left wall. Open the box to flash it, or fit a short "
             "USB-C panel-mount extension."], [])


def page(title, w, h, body, notes, more=()):
    """one A4 landscape page: the drawing 1:1 (with 4 mm round it for the labels), then notes"""
    vb_w, vb_h = w + 8, h + 14
    ns = "".join(f"<li>{n}</li>" for n in list(notes) + list(more))
    return (f'<section><h1>{title}</h1>'
            f'<svg width="{vb_w}mm" height="{vb_h}mm" viewBox="-4 -7 {vb_w} {vb_h}" font-family="Helvetica, Arial">'
            f'{body}</svg>' + (f'<ul>{ns}</ul>' if ns else '') + '</section>')


def top_and_back():
    t_title, t_w, t_h, t_body, _, t_notes = top_page()
    b_title, b_w, b_h, b_body, b_notes, _ = back_page()
    return page(t_title, t_w, t_h, t_body, []) + page(b_title, b_w, b_h, b_body, ["<b>Top:</b> " + n for n in t_notes],
                                                      ["<b>Back wall:</b> " + n for n in b_notes])


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    html = ("<!DOCTYPE html><html><head><meta charset='utf-8'><title>Shift pedal: drill template</title><style>"
            "@page { size: A4 landscape; margin: 5mm; } body { margin: 0; font-family: Helvetica, Arial; }"
            "section { page-break-after: always; } h1 { font-size: 11pt; margin: 0 0 1mm; }"
            "ul { font-size: 8pt; margin: 1mm 0 0; padding-left: 5mm; } li { margin: 0.6mm 0; }"
            "</style></head><body>" + top_and_back() + "</body></html>")
    out = os.path.join(here, "template.html")
    with open(out, "w") as f:
        f.write(html)
    print("wrote", out)
    chrome = next((c for c in ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                               shutil.which("google-chrome") or "", shutil.which("chromium") or ""]
                   if c and os.path.exists(c)), None)
    if chrome:
        pdf = os.path.join(here, "template.pdf")
        subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                        f"--print-to-pdf={pdf}", "file://" + out], check=True, capture_output=True)
        print("wrote", pdf)


if __name__ == "__main__":
    main()
