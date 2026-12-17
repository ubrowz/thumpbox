// Simulates the pedal on a processor of a given speed: the audio interrupt every 48 samples, the shifter in the main
// loop behind a Decoupler, each sample charged its searches' work (ShiftPedal's steps) plus a fixed amount for the
// rest. Checks that the output is the shifter's, `delay` samples later, to the bit, and counts samples that came late.
//   decouple <sr> <in.f32> <events.txt> <steps per sample period> <delay ms>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include "ShiftPedal.h"
#include "Decoupler.h"

using Pedal = thumpbox::ShiftPedal<double>;
struct Ev { long at; int on, semis; double dry; };

int main(int argc, char** argv) {
  if (argc != 6) { std::fprintf(stderr, "usage: decouple <sr> <in.f32> <events.txt> <steps/sample> <delay ms>\n"); return 2; }
  const double sr = std::atof(argv[1]), cap = std::atof(argv[4]), ms = std::atof(argv[5]);
  FILE* fi = std::fopen(argv[2], "rb"); if (!fi) { std::perror(argv[2]); return 1; }
  std::fseek(fi, 0, SEEK_END); const long n = std::ftell(fi) / 4; std::fseek(fi, 0, SEEK_SET);
  std::vector<float> in(n);
  if (std::fread(in.data(), 4, n, fi) != (size_t)n) return 1;
  std::fclose(fi);
  std::vector<Ev> ev; { FILE* fe = std::fopen(argv[3], "r"); Ev e;
    while (fe && std::fscanf(fe, "%ld %d %d %lf", &e.at, &e.on, &e.semis, &e.dry) == 4) ev.push_back(e); if (fe) std::fclose(fe); }

  // the reference: the pedal run directly
  std::vector<float> ref(n);
  { std::vector<float> xb(Pedal::Shifter::N), yb(Pedal::Shifter::ND); auto* p = new Pedal(sr, xb.data(), yb.data());
    size_t k = 0;
    for (long i = 0; i < n; i++) { while (k < ev.size() && ev[k].at <= i) { p->set(ev[k].on, ev[k].semis, ev[k].dry); k++; }
      ref[i] = float(p->process(in[i])); }
    delete p; }

  // the same behind a Decoupler, on a processor managing `cap` steps per sample period
  const int BLOCK = 48, BASE = 60;   // BASE: the rest of a sample's work (filters, reading, the fades), in steps
  const int delay = int(ms / 1000 * sr + 0.5);
  std::vector<float> xb(Pedal::Shifter::N), yb(Pedal::Shifter::ND);
  auto* p = new Pedal(sr, xb.data(), yb.data());
  auto* dec = new thumpbox::Decoupler<8192>(delay);
  std::vector<float> out(n);
  size_t k = 0; long idx = 0; double budget = 0;
  auto proc = [&](float x) {
    while (k < ev.size() && ev[k].at <= idx) { p->set(ev[k].on, ev[k].semis, ev[k].dry); k++; }
    const uint64_t s0 = p->sh.steps;
    const float y = float(p->process(x));
    budget -= double(p->sh.steps - s0) + BASE;
    idx++;
    return y;
  };
  for (long b = 0; b < n; b += BLOCK) {
    for (long i = b; i < b + BLOCK && i < n; i++) out[i] = dec->exchange(in[i]);   // the interrupt
    budget += cap * BLOCK;                                                          // the main loop, till the next
    while (budget > 0) if (!dec->serviceOne(proc)) { budget = 0; break; }   // idle time cannot be saved up
  }
  long mismatch = 0;
  for (long i = delay; i < n; i++) if (out[i] != ref[i - delay]) mismatch++;
  std::printf("delay %.1f ms: %u late, %ld differ from the pedal run directly%s\n", ms, dec->late, mismatch,
              dec->late == 0 && mismatch == 0 ? " (identical)" : "");
  delete p; delete dec;
  return 0;
}
