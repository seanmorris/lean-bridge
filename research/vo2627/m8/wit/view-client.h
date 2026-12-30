/* Apply the existing Linux fixture to WIT callers. No direct View calls. */
#include "counts.h"
#define vo_runtime probe_wasmtime
#define vo_destroy wit_dispose
#define vo_fail_after wit_fail_after
#define vo_checked wit_view_checked
#define vo_tree wit_view_tree
#define vo_close wit_close_view
#define vo_retain wit_retain_view
#define vo_pass(s,site,v,out) wit_pass_view(s,v,site,out)
#define vo_snapshot_checked wit_snapshot_checked
#define vo_snapshot_tree wit_snapshot_tree
#define vo_snapshot_entries wit_snapshot_entries
#define vo_snapshot_nested wit_snapshot_nested
#define vo_child wit_child
#define vo_lookup wit_lookup
#define vo_visit wit_visit
#define vo_replace_fields wit_replace_fields
#define vo_replace_element wit_replace_element
#define vo_replace_variant wit_replace_variant
#define vo_insert wit_insert
#define vo_remove wit_remove
#define vo_transfer wit_transfer
#define vo_take wit_take
static int open_component(uint32_t abi, const char *id, probe_wasmtime **s) {
  if (abi!=VO_ABI || strcmp(id,VO_COMPONENT)) return VO_STALE;
  wasmtime_error_t *e=probe_wasmtime_open(s);
  if (!e) return VO_OK;
  wasmtime_error_delete(e);
  return VO_STALE;
}
#define vo_open open_component
static wit_counts stats(probe_wasmtime *s) {
  wit_counts c={0};
  if (wit_observe(s,&c)) abort();
  return c;
}
#define vo_snapshots(s) stats(s).snapshots
#define vo_passes(s) stats(s).passes
#define vo_live(s) stats(s).slots
#define vo_owners(s) stats(s).owners
static int inspect(probe_wasmtime *s,vo_view v,uint32_t *kind,uint32_t *size) {
  uint64_t result=0;
  int status=wit_inspect(s,v,&result);
  if (!status) { *kind=result>>32; *size=(uint32_t)result; }
  return status;
}
#define vo_info inspect
static int entries_site(probe_wasmtime *s,unsigned site,const probe_tree_entries_t *arg,vo_view *out) {
  if (site==VO_ENTRIES) return wit_view_entries(s,arg,out);
  if (site==VO_ENTRY_TREES) return wit_view_entry_trees(s,arg,out);
  if (site==VO_HASH_TREES) return wit_view_hash_trees(s,arg,out);
  return VO_INVALID;
}
#define vo_entries entries_site
static int nested_site(probe_wasmtime *s,unsigned site,const probe_nested_tree_t *arg,vo_view *out) {
  if (site==VO_NESTED) return wit_view_nested(s,arg,out);
  if (site==VO_NESTED_TREES) return wit_view_nested_trees(s,arg,out);
  return VO_INVALID;
}
#define vo_nested nested_site
