/** @file Exercise the same append header that the Wasm component receipt authenticates. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {wasmArrayAppendHeader} from "../../src/build/javascript-wasm-owned-sources.mjs";

test("only exclusive, non-full buffers use inline append; all other calls delegate once", async () => {
	const dir = await mkdtemp(join(tmpdir(), "lb-append-"));
	const exe = join(dir, "append");
	try
	{
		const input = `
#include <assert.h>
#include <stdint.h>
#include <stddef.h>
typedef struct object {
  size_t size, capacity;
  int exclusive;
  struct object *values[2];
  uint8_t bytes[2];
} lean_object;
typedef lean_object *lean_obj_arg, *lean_obj_res;
#define lean_is_exclusive(a) ((a)->exclusive)
#define lean_array_size(a) ((a)->size)
#define lean_array_capacity(a) ((a)->capacity)
#define lean_array_cptr(a) ((a)->values)
#define lean_array_set_size(a,n) ((a)->size=(n))
#define lean_sarray_size lean_array_size
#define lean_sarray_capacity lean_array_capacity
#define lean_sarray_cptr(a) ((a)->bytes)
#define lean_sarray_set_size lean_array_set_size
static int calls;
static lean_object fallback;
static lean_object *lean_array_push(lean_object *a, lean_object *v) {
  assert(a && v == &fallback); ++calls; return &fallback;
}
static lean_object *lean_byte_array_push(lean_object *a, uint8_t v) {
  assert(a && v == 255); ++calls; return &fallback;
}
${wasmArrayAppendHeader}
// The Lean compiler emits prototypes even for runtime primitives.
lean_object *lean_array_push(lean_object *, lean_object *);
lean_object *lean_byte_array_push(lean_object *, uint8_t);
int main(void) {
  for (int unique = 0; unique <= 1; unique++)
    for (size_t capacity = 0; capacity <= 2; capacity++)
      for (size_t size = 0; size <= capacity; size++) {
        lean_object a = {size, capacity, unique, {0}, {0}}, b = a;
        calls = 0;
        int fast = unique && size < capacity;
        assert(lean_array_push(&a, &fallback) == (fast ? &a : &fallback));
        assert(lean_byte_array_push(&b, 255) == (fast ? &b : &fallback));
        assert(calls == (fast ? 0 : 2));
        assert(a.size == size + fast && b.size == size + fast);
        for (size_t i = 0; i < 2; ++i) {
          assert(a.values[i] == (fast && i == size ? &fallback : NULL));
          assert(b.bytes[i] == (fast && i == size ? 255 : 0));
        }
      }
  return 0;
}`;
		execFileSync("cc", ["-std=c11", "-O2", "-Wall", "-Werror", "-x", "c", "-", "-o", exe], {input});
		assert.equal(execFileSync(exe).length, 0);
	}
	finally
	{ await rm(dir, {recursive: true, force: true}); }
});
