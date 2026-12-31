/* Experimental session diagnostics. Resource representations never cross stores.
 * Retain a borrowed View before closing its parent. Use the session that
 * issued it for every operation. Ownership moves on transfer and take. */
typedef struct {
  uint64_t stores, discarded, posts, traps, resources, released, imports, rollbacks;
  size_t owners, slots, native, live_stores, passes, snapshots;
} wit_counts;
int wit_observe(probe_wasmtime *, wit_counts *);
int wit_fail_after(probe_wasmtime *, size_t);
int wit_fail_publish(probe_wasmtime *);
int wit_dispose(probe_wasmtime **);
int wit_encode_tree(const probe_tree_t *, wasmtime_component_val_t *);
