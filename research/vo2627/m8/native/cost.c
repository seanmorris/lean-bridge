#define _POSIX_C_SOURCE 200809L
#include <probe.h>
#include <views.h>
#include "cost.h"
static vo_runtime *r;
static probe_tree_t tree;
static void clean(void) { VERIFY(!vo_live(r) && !vo_owners(r) && !probe_live()); }
static uint32_t field(const probe_tree_t *leaf) {
  VERIFY(leaf->kind==0 && leaf->cases.leaf.n.length==1);
  return leaf->cases.leaf.n.data[0];
}
static uint32_t sample(int mode) {
  vo_view owner={0};
  uint32_t sum=0;
  int all=mode>=3;
  if(mode%3) VERIFY(!vo_tree(r,&tree,&owner));
  if(mode%3==1) {
    for(unsigned i=all?0:63; i<(all?128u:64u); ++i) {
      vo_view child={0};
      probe_tree_t result={0};
      VERIFY(!vo_child(r,owner,i,&child) && !vo_snapshot_tree(r,child,&result));
      sum+=field(&result);
      probe_tree_t_clear(&result);
      VERIFY(!vo_close(r,&child));
    }
  } else {
    probe_tree_t result={0};
    if(mode%3) VERIFY(!vo_snapshot_tree(r,owner,&result));
    else VERIFY(!probe_tree_graph(&tree,&result));
    VERIFY(result.kind==1 && result.cases.children.xs.length==128);
    for(unsigned i=all?0:63; i<(all?128u:64u); ++i) sum+=field(&result.cases.children.xs.data[i]);
    probe_tree_t_clear(&result);
  }
  if(mode%3) VERIFY(!vo_close(r,&owner));
  return sum;
}
int main(int argc, char **argv) {
  VERIFY(argc==2);
  int seed=atoi(argv[1]);
  uint32_t limbs[128];
  probe_tree_t leaves[128]={0};
  for(unsigned i=0;i<128;++i) {
    limbs[i]=i+1;
    leaves[i].cases.leaf.n.data=&limbs[i];
    leaves[i].cases.leaf.n.length=1;
  }
  tree.kind=1;tree.cases.children.xs.data=leaves;tree.cases.children.xs.length=128;
  uint64_t start=now();
  VERIFY(!probe_open(PROBE_ABI,PROBE_ID) && !vo_open(VO_ABI,VO_COMPONENT,&r));
  printf("open %llu\n",(unsigned long long)(now()-start));
  RUN_BATCHES();
  VERIFY(!vo_destroy(&r));
}
