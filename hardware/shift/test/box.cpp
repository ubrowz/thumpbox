// ShiftBox: the bypass around the Decoupler. The audio interrupt every 48 samples, the pedal in the main loop on a
// processor of a given speed (as test/decouple.cpp), and the footswitch and shift changing. Checks:
// - off or at 0: the output is the input, sample for sample, no delay;
// - fully on: the pedal's output `delay` samples later, to the bit (against the pedal run directly with the same
//   changes, at the samples it received them);
// - the switches: the largest step from one sample to the next, against the largest anywhere else: no click.
//   box <sr> <in.f32> <events.txt> <steps per sample period> <delay ms>
// events.txt: "<sample> <on 0|1> <semitones> <dry 0…100>", given to the box at the first block boundary from there.
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <algorithm>
#include "ShiftBox.h"

using Box = thumpbox::ShiftBox<8192>;
using Pedal = Box::Pedal;
struct Ev { long at; int on, semis; double dry; };

int main(int argc, char** argv) {
  if (argc != 6) { std::fprintf(stderr, "usage: box <sr> <in.f32> <events.txt> <steps/sample> <delay ms>\n"); return 2; }
  const double sr = std::atof(argv[1]), cap = std::atof(argv[4]), ms = std::atof(argv[5]);
  FILE* fi = std::fopen(argv[2], "rb"); if (!fi) { std::perror(argv[2]); return 1; }
  std::fseek(fi, 0, SEEK_END); const long n = std::ftell(fi) / 4; std::fseek(fi, 0, SEEK_SET);
  std::vector<float> in(n);
  if (std::fread(in.data(), 4, n, fi) != (size_t)n) return 1;
  std::fclose(fi);
  std::vector<Ev> ev; { FILE* fe = std::fopen(argv[3], "r"); Ev e;
    while (fe && std::fscanf(fe, "%ld %d %d %lf", &e.at, &e.on, &e.semis, &e.dry) == 4) ev.push_back(e); if (fe) std::fclose(fe); }

  const int BLOCK = 48, BASE = 60, delay = int(ms / 1000 * sr + 0.5);
  std::vector<float> xb(Pedal::Shifter::N), yb(Pedal::Shifter::ND);
  auto* box = new Box(sr, xb.data(), yb.data(), delay);
  std::vector<float> out(n);
  std::vector<char> state(n);   // 0 off, 1 fully on, 2 between
  struct Applied { long at; int semis; double dry; };
  std::vector<Applied> applied;   // what the pedal inside got, at which of its samples
  long processed = 0; double budget = 0; size_t k = 0; int psemis = 12; double pdry = 0;
  for (long b = 0; b < n; b += BLOCK) {
    for (long i = b; i < b + BLOCK && i < n; i++) {   // the interrupt
      out[i] = box->audio(in[i]);
      state[i] = box->fade() == 0 ? 0 : box->fade() == 1 ? 1 : 2;
    }
    // the main loop till the next block: first the controls, then the pedal
    while (k < ev.size() && ev[k].at <= b + BLOCK) {
      box->set(ev[k].on, ev[k].semis, ev[k].dry);
      if (ev[k].semis) psemis = ev[k].semis;
      pdry = ev[k].dry;
      applied.push_back({processed, psemis, pdry});
      k++;
    }
    budget += cap * BLOCK;
    while (budget > 0) {
      const uint64_t s0 = box->pedal().sh.steps;
      if (!box->serviceOne()) { budget = 0; break; }
      budget -= double(box->pedal().sh.steps - s0) + BASE;
      processed++;
    }
  }
  // the reference: the pedal run directly, on from the start, getting the same changes at the same samples
  std::vector<float> ref(n);
  { std::vector<float> xr(Pedal::Shifter::N), yr(Pedal::Shifter::ND);
    auto* p = new Pedal(sr, xr.data(), yr.data()); p->set(true, 12, 0);
    size_t a = 0;
    for (long i = 0; i < n; i++) {
      while (a < applied.size() && applied[a].at <= i) { p->set(true, applied[a].semis, applied[a].dry); a++; }
      ref[i] = float(p->process(in[i]));
    }
    delete p; }

  long offN = 0, offBad = 0, onN = 0, onBad = 0;
  for (long i = 0; i < n; i++) {
    if (state[i] == 0) { offN++; if (out[i] != in[i]) offBad++; }
    if (state[i] == 1) { onN++; if (i < delay || out[i] != ref[i - delay]) onBad++; }
  }
  double stepSwitch = 0, stepElse = 0;
  for (long i = 1; i < n; i++) {
    const double s = std::fabs(double(out[i]) - out[i - 1]);
    bool nearSwitch = false;
    for (long j = std::max(0L, i - 1500); j <= std::min(n - 1, i + 1500) && !nearSwitch; j += 50) nearSwitch = state[j] == 2;
    (nearSwitch ? stepSwitch : stepElse) = std::max(nearSwitch ? stepSwitch : stepElse, s);
  }
  long fades = 0; for (long i = 0; i < n; i++) if (state[i] == 2) fades++;
  std::printf("off: %ld samples, %ld not the input | fully on: %ld samples, %ld not the pedal's %ld ms later |"
              " fading: %.0f ms | largest step near a switch %.3f, elsewhere %.3f | late %u\n",
              offN, offBad, onN, onBad, long(ms), fades / sr * 1000, stepSwitch, stepElse, box->late());
  const bool ok = offBad == 0 && onBad == 0 && box->late() == 0 && onN > 0 && stepSwitch <= 1.05 * stepElse;
  std::printf("%s\n", ok ? "ok" : "FAILED");
  delete box;
  return ok ? 0 : 1;
}
