#include <stdbool.h>
#include <string.h>
extern int vo8_active(void);
static _Thread_local bool retired;
static void lean_bridge_native_runtime_retire(void) { retired = true; }
static bool lean_bridge_native_component_ready(const char *name) {
  return !retired && vo8_active() && name && !strcmp(name, "probe@1.0.0");
}
