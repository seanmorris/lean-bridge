/* The three callers use the same values, observation order and timed region. */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <time.h>
#define VERIFY(x) do { if(!(x)) { fprintf(stderr,"failed at line %d\n",__LINE__); abort(); } } while(0)
static uint64_t now(void) {
  struct timespec t;
  VERIFY(!clock_gettime(CLOCK_MONOTONIC,&t));
  return (uint64_t)t.tv_sec * 1000000000u + t.tv_nsec;
}
#define RUN_BATCHES() do { \
  for (int batch = 0; batch < 16; ++batch) { \
    for (int step = 0; step < 6; ++step) { \
      int mode = (step + batch + seed) % 6; \
      uint64_t start = now(), observed = 0; \
      for (int i=0; i<8; ++i) observed += sample(mode); \
      uint64_t elapsed = now()-start; \
      VERIFY(observed == (mode >= 3 ? 8256u : 64u) * 8u); \
      clean(); \
      printf("%d %d %llu %llu\n",batch,mode,(unsigned long long)elapsed,(unsigned long long)observed); \
    } \
  } \
} while (0)
