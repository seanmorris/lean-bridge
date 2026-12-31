/* Output growth through the same typed carrier, in a separate component. */
#include "probe.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static unsigned checks, rejected;
#define CHECK(x) do { ++checks; if (!(x)) { fprintf(stderr, "%d: %s\n",__LINE__,#x); exit(1); } } while(0)
#define DROP(T,x) do { T##_clear(&(x)); T##_clear(&(x)); CHECK(!probe_live()); } while(0)
#define REJECT(T,op,in,status) do { \
  T out={0}; unsigned char saved[sizeof out]; \
  memset((char*)&out+2*sizeof(void*),0x33,sizeof out-2*sizeof(void*)); \
  memcpy(saved,&out,sizeof out); CHECK(probe_##op##_graph(&(in),&out)==(status)); \
  CHECK(!memcmp(saved,&out,sizeof out)); CHECK(!probe_live()); ++rejected; \
  probe_fail_after(SIZE_MAX); recover(); \
} while(0)

static void recover(void) {
  probe_outline_t in={.kind=PROBE_OUTLINE_T_KIND_TIP}, out={0};
  CHECK(!probe_outline_graph(&in,&out));
  CHECK(out.kind==PROBE_OUTLINE_T_KIND_NODE && out.cases.node.children.items.length==1);
  DROP(probe_outline_t,out);
}
static void depth(void) {
  probe_tree_t trees[64]={{.kind=PROBE_TREE_T_KIND_LEAF}}, tree={0};
  probe_outline_t outlines[43]={{.kind=PROBE_OUTLINE_T_KIND_TIP}}, outline={0};
  probe_nested_tree_t nested[32]={{.kind=PROBE_NESTED_TREE_T_KIND_LEAF}}, result={0};
  probe_graph_dd733bc1d12cd8b38110_t pairs[31];
  for(int i=1;i<=63;++i) trees[i]=(probe_tree_t){.kind=PROBE_TREE_T_KIND_CHILDREN,
    .cases.children.xs={.data=trees+i-1,.length=1}};
  for(int i=1;i<=42;++i) outlines[i]=(probe_outline_t){.kind=PROBE_OUTLINE_T_KIND_NODE,
    .cases.node.children.items={.data=outlines+i-1,.length=1}};
  for(int i=1;i<=31;++i) {
    pairs[i-1]=(probe_graph_dd733bc1d12cd8b38110_t){.snd=nested[i-1]};
    nested[i]=(probe_nested_tree_t){.kind=PROBE_NESTED_TREE_T_KIND_BRANCH,
      .cases.branch.children.pairs={.data=pairs+i-1,.length=1}};
  }
  CHECK(!probe_tree_graph(&trees[62],&tree));
  CHECK(tree.kind==PROBE_TREE_T_KIND_CHILDREN && tree.cases.children.xs.length==1);
  DROP(probe_tree_t,tree);
  REJECT(probe_tree_t,tree,trees[63],2);
  CHECK(!probe_outline_graph(&outlines[41],&outline));
  CHECK(outline.kind==PROBE_OUTLINE_T_KIND_NODE && outline.cases.node.children.items.length==1);
  DROP(probe_outline_t,outline);
  REJECT(probe_outline_t,outline,outlines[42],2);
  CHECK(!probe_nested_graph(&nested[30],&result));
  CHECK(result.kind==PROBE_NESTED_TREE_T_KIND_BRANCH && result.cases.branch.children.pairs.length==1);
  DROP(probe_nested_tree_t,result);
  REJECT(probe_nested_tree_t,nested,nested[31],2);
  probe_fail_after(4);
  REJECT(probe_nested_tree_t,nested,nested[30],3);
}
static void width(void) {
  uint32_t n=131070;
  probe_tree_t in={.kind=PROBE_TREE_T_KIND_LEAF,.cases.leaf.n={.data=&n,.length=1}}, out={0};
  CHECK(!probe_tree_graph(&in,&out));
  CHECK(out.cases.children.xs.length==n);
  CHECK(out.cases.children.xs.data[n-1].kind==PROBE_TREE_T_KIND_LEAF);
  DROP(probe_tree_t,out);
  ++n;
  REJECT(probe_tree_t,tree,in,2);
}
static void bytes(void) {
  probe_eq_box_stringto_beq_x69293ace6600_t in={.item={.data="16777064",.length=8}}, out={0};
  CHECK(!probe_standard_graph(&in,&out));
  CHECK(out.item.length==16777064 && out.item.data[0]=='x' && out.item.data[out.item.length-1]=='x');
  DROP(probe_eq_box_stringto_beq_x69293ace6600_t,out);
  in.item.data="16777065";
  REJECT(probe_eq_box_stringto_beq_x69293ace6600_t,standard,in,2);
}
int main(void) {
  CHECK(!probe_open(PROBE_ABI,PROBE_ID));
  depth();
  width();
  bytes();
  printf("{\"host\":\"c\",\"checks\":%u,\"rejected\":%u,\"live\":%zu}\n",checks,rejected,probe_live());
  return 0;
}
