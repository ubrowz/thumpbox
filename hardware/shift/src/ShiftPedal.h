// The Shift pedal around the shifter, as Thumpbox's worklet runs it (Pedals.process, "shift"): the footswitch fades
// over about 10 ms, at 0 semitones the bass passes straight through, and DRY adds the bass as played (squared, so
// halfway is −12 dB). Off, the shifter is still fed, so it comes in with the recent past at hand.
//
// One addition: switched on after it has been fully off (the shifter idle), it waits for the shifter's grid, at most
// 384 samples (8 ms), so the vibration search never has to be done all at once. The page itself applies a switch at
// whatever block boundary the message arrives (128 samples), so this changes nothing that can be heard.
#pragma once
#include <cmath>
#include "PitchShift.h"

namespace thumpbox {

template <typename Real = float>
class ShiftPedal {
public:
  using Shifter = PitchShift<Real>;
  ShiftPedal(double sr, float* x, float* y)
      : sh(sr, x, y), mK(Real(1 - std::exp(-1 / (0.01 * sr)))) {}

  void set(bool on, int semis, double dry /* 0 … 100 */) {
    tS = on ? 1 : 0;
    sAt = semis != 0 ? 1 : 0;
    sDryT = Real(std::pow(dry / 100, 2));
    sh.r = std::pow(2.0, semis / 12.0);
  }

  Real process(Real x) {
    const Real tOn = (m <= Real(1e-4) && !sh.stepReady()) ? Real(0) : tS;   // idle: on only on the grid
    m += (tOn - m) * mK; sMix += (sAt - sMix) * mK; sDry += (sDryT - sDry) * mK;
    if (m > Real(1e-4)) {
      const Real v = sh.step(x), sv = x + (v - x) * sMix;
      x += (sv + sDry * x * sMix - x) * m;
    } else sh.feed(x);
    return x;
  }

  // the shifter's delay now, in samples
  double delay() const { return sh.d; }

  PitchShift<Real> sh;

private:
  Real mK, m = 0, sMix = 0, sDry = 0, tS = 0, sAt = 0, sDryT = 0;
};

}  // namespace thumpbox
