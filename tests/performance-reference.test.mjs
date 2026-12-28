/**
 * Tests the performance reference behavior.
 *
 * @file
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("independent Lean performance components compile and execute corpus vectors", async () => {
  const output = execFileSync("bash", ["scripts/test-performance-reference.sh"], {
    cwd: process.cwd()
    , encoding: "utf8"
    , env: { ...process.env, NO_COLOR: "1" }
  });
  assert.match(output, /performance reference vectors passed/);

  const ordered = await readFile("build/performance-reference/ordered-search/OrderedSearch.c", "utf8");
  const index = await readFile("build/performance-reference/spatial-index/SpatialIndex.c", "utf8");
  const consumer = await readFile("build/performance-reference/spatial-consumer/SpatialConsumer.c", "utf8");

  assert.match(ordered, /lean_bridge_performance_point_lower_bound/);
  assert.match(index, /lean_bridge_performance_index_size/);
  assert.match(consumer, /lean_bridge_performance_index_range\(/);
  // Lean 4.37 emits a runtime call inside each guarded module initializer.
  // The benchmark functions themselves must never initialize the runtime.
  for(const source of [ordered, index, consumer])
{
    assert.match(source, /if \(_G_initialized\) return lean_io_result_mk_ok\(lean_box\(0\)\);\n_G_initialized = true;\nlean_initialize_runtime_module\(\);\nres = initialize_Init\(builtin\);/u);
    assert.deepEqual(source.split("\n").filter(line => line.includes("lean_initialize_runtime_module")), [
      "void lean_initialize_runtime_module();"
      , "lean_initialize_runtime_module();"
    ]);
}
});
