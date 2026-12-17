// Thumpbox Shift: firmware for the Daisy Seed3 Pedal Dev Kit.
//
// The bass into IN LEFT (J2, 1 MΩ instrument input); the pedal out of both OUT jacks.
//   VR1  Shift   −12 … +12 semitones (snapped; noon is 0)
//   VR2  Dry     the bass as played, added (halfway is −12 dB)
//   VR3  Level   off … +12 dB, noon is as loud as it comes in; past 0.7 rounded off, as on the page
//   FSW1 on / off
//   FSW2 tap: the next of 7 stored shifts (presets, for a set list); hold 1 s while off: store Shift and Dry there
//   SW4 / SW5 (the small buttons): the previous / next preset
//   LED1 on; LED2 the preset's colour; LED2 blinking red: the pedal came late while heard (see the USB log)
// After a preset is recalled, VR1 and VR2 take over again only once turned.
//
// The pedal runs in the main loop behind a Decoupler (ShiftBox.h), SHIFT_DELAY_MS behind the audio interrupt; off, or
// at 0, the bass goes around it with no delay. Over USB serial it reports every 2 s what the processor manages, to
// choose that delay: cycles per multiply-add pair, how far behind it got, and late samples.
#include <new>
#include <cmath>
#include "daisy_seed.h"
#include "pedal_devkit.h"
#include "util/PersistentStorage.h"
#include "ShiftBox.h"

#ifndef SHIFT_DELAY_MS
#define SHIFT_DELAY_MS 8
#endif

using namespace daisy;
using namespace daisy::pedal_devkit;
using Box = thumpbox::ShiftBox<8192>;
using Shifter = Box::Pedal::Shifter;

static Hardware hw;

// the shifter's buffers: the full-rate input (512 KB) in SDRAM, the decimated one (128 KB), which the searches read,
// in internal RAM with the rest
DSY_SDRAM_BSS static float xbuf[Shifter::N];
static float ybuf[Shifter::ND];
alignas(Box) static unsigned char boxMem[sizeof(Box)];
static Box* box = nullptr;   // made after hw.Init(): the SDRAM is not running before

// --- settings, kept in flash ---
constexpr int NPRESETS = 7;
struct Preset { int8_t semis; uint8_t dry; };
struct Settings {
  uint32_t version;
  Preset preset[NPRESETS];
  uint8_t current;
  bool operator!=(const Settings& o) const {
    if (version != o.version || current != o.current) return true;
    for (int i = 0; i < NPRESETS; i++)
      if (preset[i].semis != o.preset[i].semis || preset[i].dry != o.preset[i].dry) return true;
    return false;
  }
};
constexpr uint32_t SETTINGS_VERSION = 1;
static const Settings DEFAULTS = {SETTINGS_VERSION, {{-2, 0}, {2, 0}, {-12, 100}, {-5, 0}, {5, 0}, {7, 50}, {12, 50}}, 0};
static PersistentStorage<Settings>* storage = nullptr;
alignas(PersistentStorage<Settings>) static unsigned char storageMem[sizeof(PersistentStorage<Settings>)];

// --- state the main loop keeps ---
static bool on = false;
static int semis = 0;
static double dry = 0;
static int current = 0;
// a knob takes over only once turned away from where it stood when a preset was recalled
static float vr1At = -1, vr2At = -1;
static bool vr1Free = true, vr2Free = true;
static bool fsw2Saved = false;
static uint32_t flashUntil = 0;   // LED2 white after storing
static uint32_t lateSeen = 0, lateUntil = 0;

// --- the level, in the audio interrupt (as the page: 4·(vol)², smoothed over 30 ms, rounded off past 0.7) ---
static volatile float levelTarget = 1.f;
static float levelNow = 1.f, levelK = 0;

static void AudioCallback(AudioHandle::InputBuffer in, AudioHandle::OutputBuffer out, size_t size) {
  for (size_t i = 0; i < size; i++) {
    levelNow += (levelTarget - levelNow) * levelK;
    float o = box->audio(in[0][i]) * levelNow;
    const float ao = fabsf(o);
    if (ao > 0.7f) o = copysignf(0.7f + 0.3f * tanhf((ao - 0.7f) / 0.3f), o);
    out[0][i] = o;
    out[1][i] = o;
  }
}

static void Apply() { box->set(on, semis, dry); }

static void Recall(int p) {
  current = (p + NPRESETS) % NPRESETS;
  const Preset& pr = storage->GetSettings().preset[current];
  semis = pr.semis;
  dry = pr.dry;
  vr1At = hw.pot[0].Value(); vr2At = hw.pot[1].Value();
  vr1Free = vr2Free = false;
  storage->GetSettings().current = uint8_t(current);
  Apply();
}

static void Store() {
  Settings& s = storage->GetSettings();
  s.preset[current].semis = int8_t(semis);
  s.preset[current].dry = uint8_t(dry + 0.5);
  s.current = uint8_t(current);
  storage->Save();   // blocks while the flash is written: the pedal is off, so nothing heard waits on it
  box->resync();
  flashUntil = System::GetNow() + 300;
}

static int SemisOf(float v, int was) {
  // −12 … +12 across the knob, each a step of 1/24; a little hysteresis so it does not flicker between two
  const float s = v * 24.f - 12.f;
  if (fabsf(s - was) < 0.6f) return was;
  int k = int(lroundf(s));
  return k < -12 ? -12 : k > 12 ? 12 : k;
}

static void Controls(uint32_t now) {
  hw.UpdateAllControls();
  bool changed = false;
  // knobs
  const float v1 = hw.pot[0].Value(), v2 = hw.pot[1].Value(), v3 = hw.pot[2].Value();
  if (!vr1Free && fabsf(v1 - vr1At) > 0.03f) vr1Free = true;
  if (!vr2Free && fabsf(v2 - vr2At) > 0.03f) vr2Free = true;
  if (vr1Free) { const int k = SemisOf(v1, semis); if (k != semis) { semis = k; changed = true; } }
  if (vr2Free) { const double d = v2 * 100.0; if (fabs(d - dry) > 1.0) { dry = d; changed = true; } }
  const float vol = (v3 > 0.47f && v3 < 0.53f) ? 0.5f : v3;   // noon is exactly as loud as it comes in
  levelTarget = 4.f * vol * vol;
  // footswitches and buttons
  if (hw.fsw_1.RisingEdge()) { on = !on; changed = true; }
  if (hw.fsw_2.Pressed() && hw.fsw_2.TimeHeldMs() >= 1000.f && !fsw2Saved) {
    fsw2Saved = true;
    if (!on) Store();
    else lateUntil = now + 600;   // on: refuse (writing the flash would hold the pedal up), blink red
  }
  if (hw.fsw_2.FallingEdge()) {
    if (!fsw2Saved) Recall(current + 1);
    fsw2Saved = false;
  }
  if (hw.sw4.RisingEdge()) Recall(current - 1);
  if (hw.sw5.RisingEdge()) Recall(current + 1);
  if (changed) Apply();
  // lights
  hw.led1.Set(on ? 1.f : 0.f);
  if (box->lateHeard() != lateSeen) { lateSeen = box->lateHeard(); lateUntil = now + 1000; }
  static const float rgb[NPRESETS][3] = {{1, 0, 0}, {1, 1, 0}, {0, 1, 0}, {0, 1, 1}, {0, 0, 1}, {1, 0, 1}, {1, 1, 1}};
  if (now < flashUntil) hw.led2.Set(1, 1, 1);
  else if (now < lateUntil) hw.led2.Set((now / 100) % 2 ? 1.f : 0.f, 0, 0);
  else hw.led2.Set(rgb[current][0], rgb[current][1], rgb[current][2]);
  hw.led1.Update();
  hw.led2.Update();
}

int main() {
  hw.Init();   // the Seed at 480 MHz, the controls, the ADC
  const float sr = hw.seed.AudioSampleRate();
  box = new (boxMem) Box(sr, xbuf, ybuf, int(SHIFT_DELAY_MS * sr / 1000.f + 0.5f));
  storage = new (storageMem) PersistentStorage<Settings>(hw.seed.qspi);
  storage->Init(DEFAULTS);
  if (storage->GetSettings().version != SETTINGS_VERSION) storage->RestoreDefaults();
  levelK = 1.f - expf(-1.f / (0.03f * sr));

  // the cycle counter, for measuring the work
  CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
  DWT->LAR = 0xC5ACCE55;
  DWT->CYCCNT = 0;
  DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

  hw.seed.StartLog(false);
  for (int i = 0; i < 100; i++) { hw.UpdateAllControls(); System::Delay(1); }   // let the knobs' readings settle
  Recall(storage->GetSettings().current % NPRESETS);
  hw.seed.StartAudio(AudioCallback);

  uint32_t lastMs = 0, lastLog = 0, maxBacklog = 0;
  uint64_t busyCycles = 0, pairs0 = box->pedal().sh.steps, samples = 0;
  uint32_t logStart = DWT->CYCCNT;
  for (;;) {
    const uint32_t now = System::GetNow();
    if (now != lastMs) { lastMs = now; Controls(now); }
    const uint32_t b = box->backlog();
    if (b > maxBacklog) maxBacklog = b;
    const uint32_t c0 = DWT->CYCCNT;
    if (box->serviceOne()) { busyCycles += DWT->CYCCNT - c0; samples++; }
    if (now - lastLog >= 2000) {
      const uint64_t pairs = box->pedal().sh.steps - pairs0;
      const uint32_t elapsed = DWT->CYCCNT - logStart;
      // busy includes the audio interrupt when it lands mid-sample, so cycles per pair is a little high, not low
      hw.seed.PrintLine("busy %d%%  cycles/pair %d.%02d  cycles/sample %d  furthest behind %d.%d ms  late %d (heard %d)",
                        int(100.0 * busyCycles / elapsed),
                        int(pairs ? busyCycles / pairs : 0), int(pairs ? (busyCycles * 100 / pairs) % 100 : 0),
                        int(samples ? busyCycles / samples : 0),
                        int(maxBacklog * 1000 / sr), int(maxBacklog * 10000 / sr) % 10,
                        int(box->late()), int(box->lateHeard()));
      lastLog = now; logStart = DWT->CYCCNT; busyCycles = 0; samples = 0; maxBacklog = 0;
      pairs0 = box->pedal().sh.steps;
    }
  }
}
