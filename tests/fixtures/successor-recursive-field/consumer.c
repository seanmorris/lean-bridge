#include "recursive.h"
#include <assert.h>
#include <stdio.h>
#define OK(call) assert((call) == RECURSIVE_STATUS_OK)

int main(void) {
  recursive_envelope_t input, copy;
  recursive_envelope_t_init(&input);
  recursive_envelope_t_init(&copy);
  recursive_envelope_outcome_t outcome;
  recursive_envelope_outcome_t_init(&outcome);
  input.outcome = &outcome;

  OK(recursive_tree_t_select(&input.tree, RECURSIVE_TREE_T_KIND_LEAF));
  input.tree.cases.leaf.payload.u32 = 73;
  OK(recursive_envelope(&input, &copy, NULL));
  assert(copy.tree.kind == RECURSIVE_TREE_T_KIND_LEAF && copy.tree.cases.leaf.payload.u32 == 73);
  OK(recursive_tree_t_select(&input.tree, RECURSIVE_TREE_T_KIND_BRANCH));
  OK(recursive_envelope(&input, &copy, NULL));
  assert(copy.tree.kind == RECURSIVE_TREE_T_KIND_BRANCH && copy.tree.cases.branch.children.length == 0);

  recursive_tree_t children[2];
  recursive_tree_t_init(&children[0]);
  recursive_tree_t_init(&children[1]);
  OK(recursive_tree_t_select(&children[0], RECURSIVE_TREE_T_KIND_LEAF));
  OK(recursive_tree_t_select(&children[1], RECURSIVE_TREE_T_KIND_BRANCH));
  children[0].cases.leaf.payload.u32 = 73;
  input.tree.cases.branch.children.data = children;
  input.tree.cases.branch.children.length = 2;
  mpz_set_si(children[0].cases.leaf.payload.natural, -1);
  recursive_error error = {0};
  assert(recursive_envelope(&input, &copy, &error) == RECURSIVE_STATUS_INVALID_ARGUMENT);
  assert(error.code == RECURSIVE_ERROR_INVALID_ARGUMENT && error.message_length);
  assert(copy.tree.kind == RECURSIVE_TREE_T_KIND_BRANCH && copy.tree.cases.branch.children.length == 0);
  mpz_set_ui(children[0].cases.leaf.payload.natural, 0);
  OK(recursive_envelope(&input, &copy, &error));
  assert(error.code == RECURSIVE_ERROR_NONE && copy.tree.kind == RECURSIVE_TREE_T_KIND_BRANCH);
  assert(copy.tree.cases.branch.children.length == 2 && copy.tree.cases.branch.children.data != children);
  children[0].cases.leaf.payload.u32 = 99;
  recursive_envelope_t_clear(&input);
  recursive_envelope_outcome_t_clear(&outcome);
  recursive_tree_t_clear(&children[0]);
  recursive_tree_t_clear(&children[1]);
  const recursive_tree_t *nodes = copy.tree.cases.branch.children.data;
  assert(nodes[0].kind == RECURSIVE_TREE_T_KIND_LEAF && nodes[0].cases.leaf.payload.u32 == 73);
  assert(nodes[1].kind == RECURSIVE_TREE_T_KIND_BRANCH && nodes[1].cases.branch.children.length == 0);
  printf("recovered branch: %zu children, retained leaf: %u\n", (size_t)copy.tree.cases.branch.children.length, (unsigned)nodes[0].cases.leaf.payload.u32);
  recursive_envelope_t_clear(&copy);
  return 0;
}
