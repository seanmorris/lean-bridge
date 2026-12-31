#include "probe.h"
#include <lean/lean.h>
#include <stdlib.h>
extern int vo8_active(void), vo8_current(void), vo8_open(unsigned, const char *);
extern size_t *vo8_budget(void), vo8_live(void);
extern void *vo8_allocate(size_t);
extern void vo8_release(void *);
extern const void *vo8_identity(void);
#define LB_GRAPH_MALLOC vo8_allocate
#define LB_GRAPH_FREE vo8_release
#define admitted vo8_active()
#include "native.c"
#undef admitted

#ifdef VIEWS
#define remaining (*vo8_budget())
#define probe_open vo8_open
const void *view_runtime_identity(void) { return vo8_identity(); }
#include "guarded-owners.c"
#else
const void *copy_runtime_identity(void) { return vo8_identity(); }
int probe_open(uint32_t v, const char *id) { return vo8_open(v,id); }
size_t probe_live(void) { return vo8_live(); }
void probe_fail_after(size_t n) { if (vo8_current()) *vo8_budget() = n; }
#endif
