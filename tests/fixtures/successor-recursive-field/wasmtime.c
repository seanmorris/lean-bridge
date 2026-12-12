#include "recursive_wasmtime.h"
#include <assert.h>
#include <stdint.h>
#include <stdio.h>

/* The only input that changes is the tree inside the envelope. */
int main(void) {
  recursive_wasmtime *session = NULL;
  assert(!recursive_wasmtime_open(&session));
  recursive_envelope_outcome_t outcome = {.is_ok = 0};
  recursive_envelope_t input = {.outcome = &outcome}, copy = {0};
  recursive_tree_t children[2] = {
    {.kind = RECURSIVE_TREE_T_KIND_LEAF},
    {.kind = RECURSIVE_TREE_T_KIND_BRANCH}
  };
  children[0].cases.leaf.payload.u32 = 73;
  input.tree = children[0];
  assert(!recursive_wasmtime_value_envelope(session, &input, &copy));
  assert(copy.tree.kind == RECURSIVE_TREE_T_KIND_LEAF && copy.tree.cases.leaf.payload.u32 == 73);
  recursive_envelope_t_clear(&copy);

  input.tree = children[1];
  assert(!recursive_wasmtime_value_envelope(session, &input, &copy));
  assert(copy.tree.kind == RECURSIVE_TREE_T_KIND_BRANCH && copy.tree.cases.branch.children.length == 0);
  recursive_envelope_t_clear(&copy);

  input.tree.kind = UINT32_MAX;
  copy.tree.kind = UINT32_MAX;
  wasmtime_error_t *error = recursive_wasmtime_value_envelope(session, &input, &copy);
  assert(error && !copy._bridge_owner && copy.tree.kind == UINT32_MAX);
  wasmtime_error_delete(error);

  input.tree = children[1];
  input.tree.cases.branch.children.data = children;
  input.tree.cases.branch.children.length = 2;
  assert(!recursive_wasmtime_value_envelope(session, &input, &copy));
  assert(copy._bridge_owner && copy.tree.kind == RECURSIVE_TREE_T_KIND_BRANCH);
  assert(copy.tree.cases.branch.children.length == 2 && copy.tree.cases.branch.children.data != children);
  children[0].cases.leaf.payload.u32 = 99;
  recursive_wasmtime_close(session);
  const recursive_tree_t *nodes = copy.tree.cases.branch.children.data;
  assert(nodes[0].kind == RECURSIVE_TREE_T_KIND_LEAF && nodes[0].cases.leaf.payload.u32 == 73);
  assert(nodes[1].kind == RECURSIVE_TREE_T_KIND_BRANCH && nodes[1].cases.branch.children.length == 0);
  printf("recovered branch: %zu children, retained leaf: %u\n", (size_t)copy.tree.cases.branch.children.length, (unsigned)nodes[0].cases.leaf.payload.u32);
  recursive_envelope_t_clear(&copy);
  return 0;
}
