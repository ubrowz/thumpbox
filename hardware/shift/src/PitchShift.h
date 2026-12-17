// Thumpbox's pitch shifter (class PitchShift in index.html's #fxSrc), ported to C++ for a stand-alone pedal. It gives
// the same samples as the JavaScript, to the bit, when Real is double. No dependencies beyond <cmath>, no allocation:
// the two ring buffers are handed in, so on a Daisy Seed they can live in SDRAM.
//
// A read head runs through a ring buffer at the ratio r and, before it overtakes the input (up) or falls too far behind
// (down), jumps by whole vibrations of the note and crossfades; a pluck not read yet is never played twice where it can
// be helped.
//
// One change of schedule against the JavaScript, not of result: the vibration-length search that runs every 384
// samples (the most work, about 160k multiply-add pairs each, all inside one sample) is summed up as the input
// arrives, in the same order the JavaScript adds, so only a few thousand steps are left for the sample it is due.
// That needs the searches on their grid (nextT + 384k). They stay on it while step() runs every sample. A step after a
// pause in the steps, off the grid, does the whole search at once; stepReady() says whether the next step would, so a
// pedal can wait for the grid before switching on (see ShiftPedal).
//
// Real is the type of the arithmetic. With double it does what the JavaScript does (JS numbers are doubles, its
// Float32Arrays are the float buffers here). Positions in the buffer (w, p, q) are always 64-bit, whatever Real is:
// a float would lose the fraction of a sample after a few minutes.
#pragma once
#include <cmath>
#include <cstdint>
#include <algorithm>

namespace thumpbox {

template <typename Real = float>
class PitchShift {
public:
  static constexpr int N = 1 << 17, M = N - 1;     // the input, at the full rate: 2.7 s at 48 kHz
  static constexpr int ND = 1 << 15, MD = ND - 1;  // the input low-passed and decimated, for comparing with itself
  static constexpr int CS_MAX = 1024, EA_MAX = 1024;
  static constexpr int TEVERY = 384;               // the vibration length is measured every 384 samples
  static constexpr int TLAGS_MAX = 512, TPEND_MAX = 12;

  double r = 1;       // the ratio, 2^(semitones/12)
  double d = 0;       // how far the head is behind the input, in samples (for a display)
  uint64_t steps = 0; // multiply-add pairs of the searches so far: the work, for measuring the load
  uint64_t whole = 0; // vibration searches done all at once (off the grid)

  // x: N floats, y: ND floats. sr: 44.1 … 96 kHz.
  PitchShift(double sr, float* x, float* y) : sr_(sr), x_(x), y_(y) {
    for (int i = 0; i < N; i++) x_[i] = 0;
    for (int i = 0; i < ND; i++) y_[i] = 0;
    DEC = sr > 64000 ? 8 : 4;
    const double fc = 1500, Q = std::sqrt(0.5), w0 = 2 * PI * fc / sr, al = std::sin(w0) / (2 * Q), cs = std::cos(w0);
    const double a0 = 1 + al;
    b0 = Real((1 - cs) / 2 / a0); b1 = Real((1 - cs) / a0); b2 = Real((1 - cs) / 2 / a0);
    a1 = Real(-2 * cs / a0); a2 = Real((1 - al) / a0);
    L = jsRound(0.006 * sr);
    Jmin = jsRound(0.0014 * sr);
    Jmax = jsRound(0.040 * sr);
    NW = jsRound(0.010 * sr / DEC);
    NWmax = jsRound(0.056 * sr / DEC);
    RW = jsRound(0.006 * sr);
    csLen = (int)std::ceil(double(Jmax + L) / DEC) + 4;
    T = Jmin;
    Lc = L;
    C = jsRound(0.004 * sr);
    for (int i = 0; i < CS_MAX; i++) cs_[i] = 0;
    // the vibration search's lags (as search() works them out for Jmin … Jmax) and window lengths
    tjLo = (int)std::ceil(double(Jmin) / DEC);
    tjHi = std::min((int)std::floor(double(Jmax) / DEC), csLen - 2);
    for (int j = tjLo; j <= tjHi && j < CS_MAX; j++) nwT_[j] = nwOf(j);
    tnwMax = nwOf(tjHi);
    lastSched = 0;   // the grid starts at nextT = 0: 384, 768, …
  }

  // false if the sample rate needs bigger work arrays than this was built with
  bool ok() const {
    return csLen <= CS_MAX && NWmax + 1 <= EA_MAX && tjHi - tjLo + 1 <= TLAGS_MAX
        && (tnwMax * DEC) / TEVERY + 3 <= TPEND_MAX;
  }

  // true if a step() now would not have to do a vibration search all at once
  bool stepReady() const {
    const int64_t wi = w + 1;
    return wi < nextT || (wi - nextT) % TEVERY == 0;
  }

  // one sample into the buffers (also while the pedal is off or at 0, so it comes in with the recent past at hand)
  void feed(Real v) {
    while (npend && pend_[phead].wi <= w) popPend();   // searches whose moment passed without a step
    x_[w & M] = float(v);
    Real u = b0 * v + z[0]; z[0] = b1 * v - a1 * u + z[1]; z[1] = b2 * v - a2 * u;
    Real u2 = b0 * u + z[2]; z[2] = b1 * u - a1 * u2 + z[3]; z[3] = b2 * u - a2 * u2;
    if ((w % DEC) == 0) {
      y_[wd & MD] = float(u2);
      for (int i = 0; i < npend; i++) accumulate(pend_[(phead + i) % TPEND_MAX], wd);
      wd++;
    }
    // a pluck: a sudden burst of the bright click a ringing note does not have
    const Real h = v - pv; pv = v; hfAcc += h * h;
    if ((w & 31) == 31) {
      const Real e = hfAcc / 32;
      if (e > Real(1e-7) && e > 10 * hfAvg && double(w - A) > 0.025 * sr_) A = w - 48;
      hfAvg = Real(0.95) * hfAvg + Real(0.05) * e; hfAcc = 0;
    }
    w++;
    schedule();
  }

  // one sample in, the shifted sample out
  Real step(Real v) {
    feed(v);
    const int64_t wi = w;
    if (p < 0) p = double(wi - DMIN);
    double dd = double(wi) - p;
    if (dd > N - 4096 || (dd < DMIN && f < 0)) { p = double(wi - DMIN); f = -1; dd = DMIN; }
    if (wi >= nextT) {
      if (npend && pend_[phead].wi == wi) { T = search(-1, double(wi - DMIN), Jmin, Jmax, &pend_[phead]); popPend(); }
      else {   // off the grid: all at once, and a new grid from here
        T = search(-1, double(wi - DMIN), Jmin, Jmax); whole++;
        npend = 0; lastSched = wi;
      }
      nextT = wi + TEVERY;
      schedule();
    }
    const double trig = DMIN + L * (r - 1) + 2, upMin = std::fmax(Jmin, std::ceil(L * (r - 1) * 1.15) + 8);
    if (f < 0) {
      bool early = false;
      if (r > 1 && double(A) > p && dd > trig) {
        const double ahead = double(A) - p, dA = dd - ahead * (r - 1) / r;
        const double run = (dA - trig) * r / (r - 1);
        const double Lp = std::floor(ahead / r) - 8;
        if (run < std::fmax(upMin, T) + C && Lp >= 48) { early = true; Lc = (int)std::fmin(L, Lp); }
      }
      if (r > 1 && (early || dd <= trig)) {
        double hi = Jmax + std::ceil(L * (r - 1));
        const double past = p - double(A) - C;
        if (!early && double(A) < p && past >= upMin + 2 * DEC && past < hi) hi = past;
        q = p - search(-1, p, upMin, hi); f = 0;
        if (!early) Lc = L;
      } else if (r <= 1 && dd >= DMIN + T + 8) {
        const double k = std::fmax(1, std::floor(std::fmin(dd - DMIN - 8, Jmax) / T));
        const double lo = std::fmax(Jmin, std::floor(k * T * 0.96));
        const double hi = std::fmin(std::floor(dd - DMIN - 1), std::ceil(k * T * 1.04));
        q = p + search(1, p, lo, hi); f = 0; Lc = L;
      }
    }
    Real o;
    if (f >= 0) {
      const Real g = Real(0.5 - 0.5 * std::cos(PI * f / Lc));
      if (double(wi) - p < DMIN) p = double(wi - DMIN);
      if (double(wi) - q < DMIN) q = double(wi - DMIN);
      o = (1 - g) * read(p) + g * read(q);
      q += r;
      if (++f >= Lc) { p = q; f = -1; }
      else p += r;
    } else {
      o = read(p);
      p += r;
    }
    d = dd;
    return o;
  }

private:
  static constexpr double PI = 3.14159265358979323846;
  static constexpr int DMIN = 4;
  static int jsRound(double v) { return (int)std::floor(v + 0.5); }  // Math.round, for the positive values here
  static int64_t floorDiv(int64_t a, int64_t b) { int64_t q = a / b; return (a % b != 0 && (a < 0) != (b < 0)) ? q - 1 : q; }
  int nwOf(int64_t j) const { return std::min(NWmax, std::max(NW, jsRound(1.3 * double(j)))); }

  // a vibration search on its way: its window ends at pd (decimated); the sums for each lag, so far
  struct Pending { int64_t wi, pd; Real ab[TLAGS_MAX], eb[TLAGS_MAX]; };

  double sr_;
  float* x_; float* y_;
  float cs_[CS_MAX];
  Real ea_[EA_MAX];
  int nwT_[CS_MAX];
  int DEC, L, Jmin, Jmax, NW, NWmax, RW, csLen, Lc, C, tjLo, tjHi, tnwMax;
  Real b0, b1, b2, a1, a2;
  Real z[4] = {0, 0, 0, 0};
  int64_t w = 0, wd = 0, nextT = 0, A = -1000000000;
  double p = -1, q = 0, T;
  int f = -1;
  Real pv = 0, hfAcc = 0, hfAvg = 0;
  Pending pend_[TPEND_MAX];
  int phead = 0, npend = 0;
  int64_t lastSched;

  void popPend() { phead = (phead + 1) % TPEND_MAX; npend--; }

  // The decimated sample kk into a pending search's sums: for each lag whose window has reached it, as the
  // JavaScript's loop "for k = pd − nw … pd − 1: ab += y[k]·y[k − j]; eb += y[k − j]²" would add it.
  void accumulate(Pending& e, int64_t kk) {
    const int64_t m = e.pd - kk;   // how far before the end of the window
    if (m <= 0) return;
    const Real a = y_[kk & MD];
    int j = tjHi;
    for (; j >= tjLo && nwT_[j] >= m; j--) {
      const Real b = y_[(kk - j) & MD];
      e.ab[j - tjLo] += a * b; e.eb[j - tjLo] += b * b;
    }
    steps += uint64_t(tjHi - j);
  }

  // keeps the searches of the grid ahead pending from before their windows start
  void schedule() {
    for (;;) {
      const int64_t t = lastSched + TEVERY, pd = floorDiv(t - DMIN, DEC);
      if (pd - tnwMax > wd + 1 || npend == TPEND_MAX) break;
      Pending& e = pend_[(phead + npend) % TPEND_MAX]; npend++;
      e.wi = t; e.pd = pd;
      for (int j = 0; j <= tjHi - tjLo; j++) { e.ab[j] = 0; e.eb[j] = 0; }
      // late: catch up (before the first sample the buffer holds zeros, which add nothing)
      for (int64_t kk = std::max<int64_t>(pd - tnwMax, wd > ND ? pd - tnwMax : 0); kk < std::min(pd, wd); kk++) accumulate(e, kk);
      lastSched = t;
    }
  }

  Real read(double pos) const {
    const int64_t i = (int64_t)std::floor(pos);
    const Real t = Real(pos - double(i));
    const Real xm = x_[(i - 1) & M], x0 = x_[i & M], x1 = x_[(i + 1) & M], x2 = x_[(i + 2) & M];
    const Real c1 = Real(0.5) * (x1 - xm), c2 = xm - Real(2.5) * x0 + 2 * x1 - Real(0.5) * x2;
    const Real c3 = Real(0.5) * (x2 - xm) + Real(1.5) * (x0 - x1);
    return ((c3 * t + c2) * t + c1) * t + x0;
  }

  // The best jump from head pos in direction dir (−1 back, +1 ahead), between minJ and maxJ; with pre, the sums
  // already made for it. (The JavaScript also has a "need" argument for giving up; every call passes 0, so it is
  // left out, and 0 written where it is used.)
  double search(int dir, double pos, double minJ, double maxJ, const Pending* pre = nullptr) {
    const float* y = y_; float* cs = cs_; Real* ea = ea_;
    const int D = DEC;
    const int64_t pd = (int64_t)std::floor(pos / D);
    const int64_t jLo = (int64_t)std::ceil(minJ / D);
    int64_t jHi = std::min<int64_t>((int64_t)std::floor(maxJ / D), csLen - 2);
    if (dir > 0) jHi = std::min<int64_t>(jHi, wd - pd - 1);
    if (jHi < jLo) return std::fmax(minJ, std::fmin(double(Jmin), maxJ));
    // the energy of the window before pos, for every length, from the far end in
    ea[0] = 0;
    for (int k = 1; k <= NWmax; k++) { const Real v = y[(pd - k) & MD]; ea[k] = ea[k - 1] + v * v; }
    steps += NWmax;
    if (ea[NW] < Real(1e-9) * NW) return std::fmax(minJ, double(Jmin));   // silence: the shortest jump will do
    Real best = -2;
    for (int64_t j = jLo; j <= jHi; j++) {
      const int64_t o = dir * j;
      const int nw = nwOf(j);
      Real ab = 0, eb = 0;
      if (pre) { ab = pre->ab[j - tjLo]; eb = pre->eb[j - tjLo]; }
      else {
        for (int64_t k = pd - nw; k < pd; k++) { const Real b = y[(k + o) & MD]; ab += y[k & MD] * b; eb += b * b; }
        steps += nw;
      }
      const Real c = ab / std::sqrt(ea[nw] * eb + Real(1e-20));
      cs[j] = float(c); if (c > best) best = c;
    }
    // the shortest jump that is about as good as the best: a single vibration, not two. Only a real peak: a low note
    // looks much like itself a moment later, so the short end of the range is no match by being high.
    const Real floorC = std::max(Real(0), best - Real(0.03));
    int64_t pick = -1;
    for (int64_t j = jLo + 1; j < jHi; j++) {
      const float c = cs[j];
      if (c >= floorC && c >= cs[j - 1] && c > cs[j + 1]) { pick = j; break; }
    }
    // no peak: the best. The JavaScript compares the float it stored with the double it found, which can miss; then
    // pick stays −1. Kept as it is, so the two agree.
    if (pick < 0) for (int64_t j = jLo; j <= jHi; j++) if (Real(cs[j]) == best) { pick = j; break; }
    // to the sample, at the full rate
    const float* x = x_;
    const int64_t ip = (int64_t)std::floor(pos);
    Real ea2 = 0;
    for (int64_t k = ip - RW; k < ip; k++) { const Real v = x[k & M]; ea2 += v * v; }
    steps += RW;
    double J = double(pick * D);
    Real bc = -2;
    const double lo = std::fmax(minJ, double(pick * D - D - 1)), hi = std::fmin(maxJ, double(pick * D + D + 1));
    for (int64_t jj = (int64_t)std::ceil(lo); double(jj) <= hi; jj++) {
      const int64_t o = dir * jj;
      Real ab = 0, eb = 0;
      for (int64_t k = ip - RW; k < ip; k++) { const Real b = x[(k + o) & M]; ab += x[k & M] * b; eb += b * b; }
      steps += RW;
      const Real c = ab / std::sqrt(ea2 * eb + Real(1e-20));
      if (c > bc) { bc = c; J = double(jj); }
    }
    return J;
  }
};

}  // namespace thumpbox
