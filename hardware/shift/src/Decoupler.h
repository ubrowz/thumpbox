// Runs a per-sample process outside the audio interrupt, a fixed number of samples behind, so that a burst of work
// (an upward jump's search: up to some 200k multiply-add pairs, due the moment a pluck is heard) spreads over several
// audio blocks instead of having to fit in one.
//
// The audio callback calls exchange() once per sample: the sample in, and out the processed sample from `delay`
// samples before. The main loop calls service() whenever it can, which processes everything that has come in; the
// audio interrupt preempts it, even in the middle of a search. If a processed sample is not ready in time, exchange()
// gives that sample as played instead, and counts it in `late` (never silence or noise). The process itself carries
// on in order, so it never skips input, and once it has caught up the output is processed again.
//
// One writer and one reader on each index: safe between an interrupt and the main loop on a single core.
#pragma once
#include <atomic>
#include <cstdint>

namespace thumpbox {

template <int CAP>   // a power of two, more than delay + one audio block
class Decoupler {
  static_assert((CAP & (CAP - 1)) == 0, "CAP must be a power of two");
public:
  explicit Decoupler(int delay) : delay_(delay) {
    for (int i = 0; i < CAP; i++) { in_[i] = 0; out_[i] = 0; }
  }

  uint32_t late = 0;   // samples given as played because the process was behind

  // audio interrupt: one sample in, one out
  float exchange(float x) {
    const uint32_t n = wIn_.load(std::memory_order_relaxed);
    in_[n & (CAP - 1)] = x;
    wIn_.store(n + 1, std::memory_order_release);
    if (n < uint32_t(delay_)) return 0;                     // the first `delay` samples: silence while it fills
    const uint32_t k = n - uint32_t(delay_);
    if (done_.load(std::memory_order_acquire) > k) return out_[k & (CAP - 1)];
    late++;
    return in_[k & (CAP - 1)];
  }

  // main loop: processes what has come in, in order. f(float) -> float.
  template <typename F>
  void service(F&& f) {
    uint32_t k = done_.load(std::memory_order_relaxed);
    while (k != wIn_.load(std::memory_order_acquire)) {
      out_[k & (CAP - 1)] = f(in_[k & (CAP - 1)]);
      done_.store(++k, std::memory_order_release);
    }
  }

  // service() one sample at a time, for a simulation that charges each sample's work
  template <typename F>
  bool serviceOne(F&& f) {
    const uint32_t k = done_.load(std::memory_order_relaxed);
    if (k == wIn_.load(std::memory_order_acquire)) return false;
    out_[k & (CAP - 1)] = f(in_[k & (CAP - 1)]);
    done_.store(k + 1, std::memory_order_release);
    return true;
  }

  // main loop: how many samples have come in that are not processed yet
  uint32_t backlog() const {
    return wIn_.load(std::memory_order_acquire) - done_.load(std::memory_order_relaxed);
  }

  // main loop, after something held it up for longer than the delay (writing to flash): drops the input not
  // processed yet, whose outputs become the input as played, so the process is not left behind. The process misses
  // those samples: only for when its output is not heard.
  void resync() {
    const uint32_t w = wIn_.load(std::memory_order_acquire);
    uint32_t k = done_.load(std::memory_order_relaxed);
    if (w - k > uint32_t(CAP)) k = w - uint32_t(CAP);   // older ones are gone anyway
    for (; k != w; k++) out_[k & (CAP - 1)] = in_[k & (CAP - 1)];
    done_.store(w, std::memory_order_release);
  }

  int delay() const { return delay_; }

private:
  int delay_;
  float in_[CAP], out_[CAP];
  std::atomic<uint32_t> wIn_{0}, done_{0};
};

}  // namespace thumpbox
