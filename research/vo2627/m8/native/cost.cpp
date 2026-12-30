#include <probe.hpp>
#include "cost.h"
using namespace lean_bridge::probe;
static unsigned field(const Tree& leaf) { return std::get<TreeLeaf>(leaf.value).n.convert_to<unsigned>(); }
int main(int argc,char **argv) {
  VERIFY(argc==2);
  int seed=atoi(argv[1]);
  TreeChildren nodes;
  for (unsigned i=1;i<=128;++i) nodes.xs.emplace_back(TreeLeaf{i});
  Tree tree=std::move(nodes);
  uint64_t start=now();
  Session s;
  printf("open %llu\n",(unsigned long long)(now()-start));
  auto clean=[&]{VERIFY(!s.live() && !s.owners() && !s.arenas());};
  auto sample=[&](int mode) {
    unsigned sum=0;
    const unsigned first=mode<3?63:0,end=mode<3?64:128;
    auto read=[&](const Tree& copy) {
      const auto& xs=std::get<TreeChildren>(copy.value).xs;
      VERIFY(xs.size()==128);
      for (unsigned j=first;j<end;++j) sum+=field(xs[j]);
    };
    if (mode%3==0) read(s.tree(tree));
    else {
      auto root=s.view_tree(tree);
      if (mode%3==1) for(unsigned j=first;j<end;++j) sum+=field(root.child(j).snapshot_tree());
      else read(root.snapshot_tree());
    }
    return sum;
  };
  RUN_BATCHES();
  s.close();
}
