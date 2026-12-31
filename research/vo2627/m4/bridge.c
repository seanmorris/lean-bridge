/* Private, single-threaded fixture runtime. Only one binding set per process. */
#include <lean/lean.h>
#include "probe.h"
#include <stdlib.h>
#include <string.h>

extern lean_object *initialize_Bindings(uint8_t);
static int initialized, admitted;
static size_t allocations;
static size_t remaining = SIZE_MAX;

int probe_open(uint32_t version, const char *identity) {
  admitted = 0;
  if (version != PROBE_ABI || !identity || strcmp(identity, PROBE_ID)) return 5;
  if (!initialized) {
    lean_object *r = initialize_Bindings(1);
    lean_io_mark_end_initialization();
    initialized = lean_io_result_is_ok(r) ? 1 : -1;
    lean_dec_ref(r);
  }
  admitted = initialized == 1;
  return admitted ? 0 : 5;
}

size_t probe_live(void) { return allocations; }
void probe_fail_after(size_t count) { remaining = count; }
static void *tracked_malloc(size_t bytes) {
  if (!remaining) return NULL;
  if (remaining != SIZE_MAX) --remaining;
  void *p = malloc(bytes);
  if (p) ++allocations;
  return p;
}
static void tracked_free(void *p) {
  if (p) --allocations;
  free(p);
}
#define LB_GRAPH_MALLOC tracked_malloc
#define LB_GRAPH_FREE tracked_free
#include "native.c"
