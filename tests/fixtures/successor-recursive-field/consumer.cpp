#include "recursive.hpp"
#include <cassert>
#include <cstdio>
namespace api = lean_bridge::recursive;

int main() {
  api::Envelope copy{};
  {
    api::Envelope input{};
    input.outcome = api::Err{std::string{}};
    api::Scalars payload{};
    payload.u32 = 73;
    input.tree = api::TreeLeaf{payload};
    assert(api::envelope(input) == input);
    input.tree = api::TreeBranch{};
    copy = api::envelope(input);
    assert(copy.tree == api::Tree(api::TreeBranch{}));
    payload.natural = -1;
    input.tree = api::TreeBranch{{api::TreeLeaf{payload}, api::TreeBranch{}}};
    try { copy = api::envelope(input); assert(false); }
    catch (const api::Error &error) {
      assert(error.status == RECURSIVE_STATUS_INVALID_ARGUMENT);
      assert(error.code == RECURSIVE_ERROR_INVALID_ARGUMENT && *error.what());
    }
    assert(copy.tree == api::Tree(api::TreeBranch{}));
    payload.natural = 0;
    input.tree = api::TreeBranch{{api::TreeLeaf{payload}, api::TreeBranch{}}};
    copy = api::envelope(input);
    assert(copy == input);
  }
  const auto &children = std::get<api::TreeBranch>(copy.tree.value).children;
  assert(children.size() == 2 && children[1] == api::Tree(api::TreeBranch{}));
  const auto leaf = std::get<api::TreeLeaf>(children[0].value).payload.u32;
  assert(leaf == 73);
  std::printf("recovered branch: %zu children, retained leaf: %u\n", children.size(), (unsigned)leaf);
}
