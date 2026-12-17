# The C++ port of Thumpbox's Shift, built for the desktop and checked against the JavaScript in ../../index.html.
#   make test            build, then compare with the JavaScript (WAVS="a.wav b.wav" runs recordings through too)
#   make load            the searches' work, and the pedal simulated behind a Decoupler at several speeds
CXX ?= c++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -ffp-contract=off
B = build

all: $(B)/shiftrun_double $(B)/shiftrun_float $(B)/decouple $(B)/box

$(B)/shiftrun_double: test/shiftrun.cpp src/*.h | $(B)
	$(CXX) $(CXXFLAGS) -DREAL=double -Isrc $< -o $@
$(B)/shiftrun_float: test/shiftrun.cpp src/*.h | $(B)
	$(CXX) $(CXXFLAGS) -DREAL=float -Isrc $< -o $@
$(B)/decouple: test/decouple.cpp src/*.h | $(B)
	$(CXX) $(CXXFLAGS) -Isrc $< -o $@
$(B)/box: test/box.cpp src/*.h | $(B)
	$(CXX) $(CXXFLAGS) -Isrc $< -o $@
$(B):
	mkdir -p $(B)

test: all
	node test/compare.mjs $(WAVS)
	node test/box.mjs

load: all
	node test/load.mjs

clean:
	rm -rf $(B)
.PHONY: all test clean
