// Runs the Shift pedal over a file of float32 samples, for comparing with the JavaScript.
//   shiftrun <sample rate> <in.f32> <out.f32> <events.txt>
// events.txt: one change per line, "<sample> <on 0|1> <semitones> <dry 0…100>", applied before that sample.
//   shiftrun <sample rate> <in.f32> <out.f32> <events.txt> load
// also prints the searches' work (multiply-add pairs): on average, in the worst sample and in the worst block.
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <cstring>
#include <algorithm>
#include "ShiftPedal.h"

#ifndef REAL
#define REAL float
#endif

int main(int argc, char** argv) {
  const bool load = argc == 6 && std::strcmp(argv[5], "load") == 0;
  if (argc != 5 && !load) { std::fprintf(stderr, "usage: shiftrun <sr> <in.f32> <out.f32> <events.txt>\n"); return 2; }
  const double sr = std::atof(argv[1]);
  FILE* fi = std::fopen(argv[2], "rb"); if (!fi) { std::perror(argv[2]); return 1; }
  std::fseek(fi, 0, SEEK_END); const long n = std::ftell(fi) / 4; std::fseek(fi, 0, SEEK_SET);
  std::vector<float> in(n), out(n);
  if (std::fread(in.data(), 4, n, fi) != (size_t)n) { std::fprintf(stderr, "short read\n"); return 1; }
  std::fclose(fi);
  struct Ev { long at; int on, semis; double dry; };
  std::vector<Ev> ev;
  FILE* fe = std::fopen(argv[4], "r"); if (!fe) { std::perror(argv[4]); return 1; }
  Ev e; while (std::fscanf(fe, "%ld %d %d %lf", &e.at, &e.on, &e.semis, &e.dry) == 4) ev.push_back(e);
  std::fclose(fe);

  std::vector<float> xb(thumpbox::PitchShift<REAL>::N), yb(thumpbox::PitchShift<REAL>::ND);
  auto* pedal = new thumpbox::ShiftPedal<REAL>(sr, xb.data(), yb.data());
  if (!pedal->sh.ok()) { std::fprintf(stderr, "sample rate too high for the work arrays\n"); return 1; }
  size_t k = 0;
  std::vector<uint32_t> work(n);
  for (long i = 0; i < n; i++) {
    while (k < ev.size() && ev[k].at <= i) { pedal->set(ev[k].on, ev[k].semis, ev[k].dry); k++; }
    const uint64_t s0 = pedal->sh.steps;
    out[i] = float(pedal->process(REAL(in[i])));
    work[i] = uint32_t(pedal->sh.steps - s0);
  }
  if (load) {
    uint64_t total = 0, worst = 0; for (auto v : work) { total += v; worst = std::max<uint64_t>(worst, v); }
    std::printf("avg %.0f/sample, worst sample %llu", double(total) / n, (unsigned long long)worst);
    for (long B : {48L, 128L}) { uint64_t wb = 0, acc = 0;
      for (long i = 0; i < n; i++) { acc += work[i]; if ((i + 1) % B == 0) { wb = std::max(wb, acc); acc = 0; } }
      std::printf(", worst %ld-block %llu", B, (unsigned long long)wb); }
    std::printf(", whole searches %llu\n", (unsigned long long)pedal->sh.whole);
  }
  FILE* fo = std::fopen(argv[3], "wb"); if (!fo) { std::perror(argv[3]); return 1; }
  std::fwrite(out.data(), 4, n, fo); std::fclose(fo);
  delete pedal;
  return 0;
}
