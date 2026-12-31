#include "probe_wasmtime.h"
#include <stdio.h>
#include <stdlib.h>
#include <inttypes.h>
static inline void counts(const char *suite,unsigned checks,unsigned rejected,wit_counts c) {
  printf("{\"suite\":\"%s\",\"checks\":%u,\"rejected\":%u,"
    "\"stores\":%"PRIu64",\"discarded\":%"PRIu64",\"posts\":%"PRIu64",\"traps\":%"PRIu64","
    "\"imports\":%"PRIu64",\"resources\":%"PRIu64",\"consumed\":%"PRIu64",\"rollbacks\":%"PRIu64","
    "\"owners\":%zu,\"slots\":%zu,\"native\":%zu}\n",
    suite,checks,rejected,c.stores,c.discarded,c.posts,c.traps,c.imports,c.resources,c.released,
    c.rollbacks,c.owners,c.slots,c.native);
}
