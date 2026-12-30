#include <pthread.h>
#include <unistd.h>

typedef wasmtime_component_val_t val;
typedef wasmtime_error_t error;
typedef wasmtime_context_t context;
typedef wasmtime_component_linker_instance_t imports;
typedef struct { const char *name, *roles; unsigned op; bool returns_owner; } operation;

struct probe_wasmtime {
  wasm_engine_t *engine;
  wasmtime_component_t *component;
  wasmtime_component_linker_t *linker;
  vo_runtime *runtime;
  pid_t pid;
  pthread_t thread;
  bool busy, fail_publish;
  wit_counts counts;
};
typedef struct {
  probe_wasmtime *session;
  unsigned op;
  int status;
  vo_view input[3], pending;
  void (*receive)(void *);
  void *user;
} call;

#define SCOPE {.memory = {.remaining = LB_GRAPH_BYTES}, .nodes = LB_GRAPH_NODES}
#define RESOURCE_TYPE 0x564f3857u
#define OUT_REP 4
static error *bind_import(imports *host, const char *name, wasmtime_component_func_callback_t callback, void *data) {
  return wasmtime_component_linker_instance_add_func(host, name, strlen(name), callback, data, NULL);
}
