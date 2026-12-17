# Thumpbox Shift for the Daisy Seed3 Pedal Dev Kit.
#   make                          build (libDaisy built first: make -C $(LIBDAISY_DIR))
#   make program-dfu              flash over USB (hold BOOT, tap RESET on the Seed3 first)
#   make SHIFT_DELAY_MS=4         the Decoupler's delay; choose it from the USB log (see README.md)
TARGET = thumpbox-shift
CPP_SOURCES = src/main.cpp

LIBDAISY_DIR ?= libDaisy
SHIFT_DELAY_MS ?= 8

# for the speed of the searches, not the debugger (DEBUG left unset: libDaisy defines it if set at all)
OPT = -O2
# the shared code is C++17
CPP_STANDARD = -std=gnu++17
C_INCLUDES = -I../src

SYSTEM_FILES_DIR = $(LIBDAISY_DIR)/core
include $(SYSTEM_FILES_DIR)/Makefile

# after the include, which sets CPPFLAGS from CFLAGS. GCC fuses a multiply and an add into one instruction by default,
# rounding once where the page's JavaScript rounds twice: off, so the pedal gives the page's samples.
CPPFLAGS += -ffp-contract=off -DSHIFT_DELAY_MS=$(SHIFT_DELAY_MS)
