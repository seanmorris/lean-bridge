/* One Lean module and one allocation ledger for the independently loaded DSOs. */
#include "probe.h"
#include <lean/lean.h>
#include <pthread.h>
#include <unistd.h>
#include <stdlib.h>

extern lean_object *initialize_Live(uint8_t);
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pid_t process;
static int initialized;
static _Thread_local int first_thread, admitted;
static size_t allocations, remaining = SIZE_MAX;
__attribute__((constructor)) static void record_process(void) { process = getpid(); }

int vo8_current(void) { return first_thread && process == getpid(); }
int vo8_active(void) { return vo8_current() && admitted; }
int vo8_open(unsigned version, const char *id) {
  if (process != getpid()) return 5;
  admitted = 0;
  if (version != PROBE_ABI || !id || strcmp(id, PROBE_ID)) return 5;
  pthread_mutex_lock(&lock);
  if (!initialized) {
    lean_object *r = initialize_Live(1);
    lean_io_mark_end_initialization();
    initialized = lean_io_result_is_ok(r) ? 1 : -1;
    lean_dec_ref(r);
    first_thread = initialized == 1;
  }
  admitted = initialized == 1 && first_thread;
  pthread_mutex_unlock(&lock);
  return admitted ? 0 : 5;
}
size_t *vo8_budget(void) { return &remaining; }
size_t vo8_live(void) { return vo8_current() ? allocations : 0; }
void *vo8_allocate(size_t n) {
  if (!vo8_current() || !remaining) return NULL;
  if (remaining != SIZE_MAX) --remaining;
  void *p = malloc(n);
  if (p) ++allocations;
  return p;
}
void vo8_release(void *p) {
  if (p) --allocations;
  free(p);
}
const void *vo8_identity(void) { return &initialized; }
