#define _POSIX_C_SOURCE 200809L
#include "counts.h"
#include <time.h>

#define EXPECT(x) do { if (!(x)) { fprintf(stderr,"timing line %d: %s\n",__LINE__,#x); exit(1); } } while (0)
static uint64_t now(void) {
  struct timespec t;
  EXPECT(!clock_gettime(CLOCK_MONOTONIC,&t));
  return (uint64_t)t.tv_sec*1000000000u+t.tv_nsec;
}
enum { WIDTH=128, CASES=6, WARM=3, BLOCKS=9 };
static probe_wasmtime *s;
static vo_view kept;
static probe_tree_t tree;
static unsigned read_leaf(probe_tree_t leaf) {
  EXPECT(leaf.kind==PROBE_TREE_T_KIND_LEAF && leaf.cases.leaf.n.length==1);
  return leaf.cases.leaf.n.data[0];
}
static unsigned scan(probe_tree_t *root, bool all) {
  EXPECT(root->kind==PROBE_TREE_T_KIND_CHILDREN && root->cases.children.xs.length==WIDTH);
  const probe_tree_t *data=root->cases.children.xs.data;
  if (!all) return read_leaf(data[63]);
  unsigned sum=0;
  for (int i=0;i<WIDTH;i++) sum+=read_leaf(data[i]);
  return sum;
}
static unsigned work(unsigned mode) {
  probe_tree_t copy={0};
  vo_view root=kept;
  unsigned sum=0;
  if (mode==0 || mode==3) {
    EXPECT(!probe_wasmtime_value_tree(s,&tree,&copy));
    sum=scan(&copy,mode==3);
  } else if (mode==4) {
    EXPECT(!wit_snapshot_tree(s,kept,&copy));
    sum=scan(&copy,true);
  } else {
    if (mode==1) {
      root=(vo_view){0};
      EXPECT(!wit_view_tree(s,&tree,&root));
    }
    for (unsigned i=0; i<(mode==5 ? WIDTH : 1); ++i) {
      vo_view child={0};
      EXPECT(!wit_child(s,root,mode==5?i:63,&child));
      EXPECT(!wit_snapshot_tree(s,child,&copy));
      sum+=read_leaf(copy);
      probe_tree_t_clear(&copy);
      EXPECT(!wit_close_view(s,&child));
    }
    if (mode==1) EXPECT(!wit_close_view(s,&root));
  }
  probe_tree_t_clear(&copy);
  return sum;
}
int main(int argc,char **argv) {
  EXPECT(argc==2);
  unsigned seed=atoi(argv[1]);
  probe_tree_t data[WIDTH]={0};
  uint32_t words[WIDTH];
  for (unsigned i=0; i<WIDTH; ++i) {
    words[i]=i+1;
    data[i].kind=PROBE_TREE_T_KIND_LEAF;
    data[i].cases.leaf.n=(probe_scalar_nat_t){.data=&words[i],.length=1};
  }
  tree=(probe_tree_t){.kind=PROBE_TREE_T_KIND_CHILDREN,.cases.children.xs={.data=data,.length=WIDTH}};
  uint64_t a=now();
  EXPECT(!probe_wasmtime_open(&s));
  uint64_t b=now();
  EXPECT(work(0)==64);
  uint64_t c=now();
  EXPECT(!wit_view_tree(s,&tree,&kept));
  uint64_t d=now();
  printf("{\"open\":%"PRIu64",\"firstCopy\":%"PRIu64",\"root\":%"PRIu64",\"rounds\":[",b-a,c-b,d-c);
  wit_counts stats;
  for (int round=0; round<WARM+BLOCKS; ++round) {
    if (round>=WARM) printf("%s[",round==WARM?"":",");
    for (int step=0; step<CASES; ++step) {
      unsigned mode=(round+step+seed)%CASES;
      a=now();
      unsigned sum=work(mode);
      b=now();
      EXPECT(sum==(mode<3?64:8256));
      EXPECT(!wit_observe(s,&stats) && !stats.native && stats.owners==1 && stats.slots==1 && !stats.live_stores);
      if (round>=WARM) printf("%s[%u,%"PRIu64",%u]",step?",":"",mode,b-a,sum);
    }
    if (round>=WARM) printf("]");
  }
  EXPECT(!wit_close_view(s,&kept));
  EXPECT(!wit_observe(s,&stats) && !stats.owners && !stats.slots && !stats.native &&
         !stats.traps && stats.stores==stats.discarded && stats.stores==stats.posts);
  EXPECT(stats.posts==3+(WARM+BLOCKS)*(1+5+3+1+1+3*WIDTH));
  a=now();
  EXPECT(!wit_dispose(&s));
  b=now();
  printf("],\"posts\":%"PRIu64",\"dispose\":%"PRIu64"}\n",stats.posts,b-a);
  return 0;
}
