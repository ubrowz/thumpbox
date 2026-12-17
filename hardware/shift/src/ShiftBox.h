// The Shift pedal as a box: ShiftPedal behind a Decoupler, with the bypass going around the Decoupler, so that off,
// or at 0 semitones, the bass comes through as played with no delay at all.
//
// Switching between the two jumps the sound by the Decoupler's delay. Fading the shift to dry inside the Decoupler
// and then switching to the direct bass would play the bass twice, a few milliseconds apart, for a moment: a comb
// filter, a thin swish. So the footswitch's fade is done here instead, between the shifted sound out of the
// Decoupler and the direct bass, over the pedal's 10 ms. For that, the pedal inside is always on and always shifting
// (at the last shift that was not 0), so whatever comes out of the Decoupler is fully shifted; off, or at 0, it keeps
// running unheard. Fully on, the output is the pedal's, `delay` samples later, to the bit.
//
// Threads: audio() in the audio interrupt; set() and service() in the main loop.
#pragma once
#include <atomic>
#include <cmath>
#include "ShiftPedal.h"
#include "Decoupler.h"

namespace thumpbox {

template <int CAP = 8192>
class ShiftBox {
public:
  using Pedal = ShiftPedal<double>;

  // x: Pedal::Shifter::N floats, y: Pedal::Shifter::ND floats; delay in samples (less than CAP minus a block)
  ShiftBox(double sr, float* x, float* y, int delay)
      : pedal_(sr, x, y), dec_(delay), k_(1 - std::exp(-1 / (0.01 * sr))) {
    pedal_.set(true, semis_, dry_);
  }

  // main loop: the footswitch, the shift (−12 … 12) and Dry (0 … 100)
  void set(bool on, int semis, double dry) {
    if (semis != 0) semis_ = semis;   // at 0 the pedal keeps the last shift, unheard
    dry_ = dry;
    pedal_.set(true, semis_, dry_);
    heard_.store(on && semis != 0, std::memory_order_relaxed);
  }

  // audio interrupt: one sample in, one out
  float audio(float x) {
    const uint32_t late0 = dec_.late;
    const float d = dec_.exchange(x);
    if (dec_.late != late0 && g_ > 0) lateHeard_++;
    const double t = heard_.load(std::memory_order_relaxed) ? 1 : 0;
    g_ += (t - g_) * k_;
    if (std::fabs(t - g_) < 1e-6) g_ = t;   // ends exactly at 0 or 1: fully on is the pedal to the bit
    return g_ == 1 ? d : g_ == 0 ? x : float(g_ * d + (1 - g_) * double(x));
  }

  // main loop: runs the pedal on what has come in
  void service() { dec_.service([this](float v) { return float(pedal_.process(v)); }); }
  // the same, one sample at a time, for a simulation that charges each sample's work
  bool serviceOne() { return dec_.serviceOne([this](float v) { return float(pedal_.process(v)); }); }

  // main loop: after it was held up (writing to flash), with the pedal not heard; see Decoupler::resync
  void resync() { dec_.resync(); }

  Pedal& pedal() { return pedal_; }
  uint32_t late() const { return dec_.late; }             // samples the pedal was late with, heard or not
  uint32_t lateHeard() const { return lateHeard_; }       // the same, while it was heard: what matters
  uint32_t backlog() const { return dec_.backlog(); }     // main loop: samples waiting for the pedal
  double fade() const { return g_; }   // 0 the bass as played, 1 fully the pedal; read in the audio interrupt

private:
  Pedal pedal_;
  Decoupler<CAP> dec_;
  double k_, g_ = 0;
  int semis_ = 12;    // before any shift is chosen: some shift, so the pedal has settled by the first
  double dry_ = 0;
  std::atomic<bool> heard_{false};
  volatile uint32_t lateHeard_ = 0;
};

}  // namespace thumpbox
