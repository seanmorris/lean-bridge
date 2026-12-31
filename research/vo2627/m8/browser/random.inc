#include <emscripten.h>
EM_JS(int, random_id, (uint64_t *out), {
  const a = HEAPU8.subarray(out,out+8);
  globalThis.crypto.getRandomValues(a);
  return a.some(x => x !== 0);
});
