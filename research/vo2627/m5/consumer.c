/* Only installed headers, a relocatable object and system libraries. */
#include <probe.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef probe_graph_9e320bfe2751d12fe65a_t pair;
typedef probe_graph_dd733bc1d12cd8b38110_t nested_pair;
typedef probe_tree_entries_t dict;
typedef probe_nested_tree_t nested;
static unsigned checks, rejected;
#define CHECK(expr) do { ++checks; if (!(expr)) { fprintf(stderr, "%d: %s\n", __LINE__, #expr); exit(1); } } while (0)
#define CLEAR(type,out) do { type##_clear(&(out)); type##_clear(&(out)); CHECK(!probe_live()); } while (0)
#define REJECT(type,op,input,status) do { \
  type out={0}; unsigned char saved[sizeof out]; \
  memset((unsigned char *)&out + 2*sizeof(void*), 0x55, sizeof out - 2*sizeof(void*)); \
  memcpy(saved, &out, sizeof out); CHECK(op(&(input),&out)==(status)); \
  CHECK(!memcmp(saved, &out, sizeof out)); CHECK(!probe_live()); \
  ++rejected; probe_fail_after(SIZE_MAX); recover(); \
} while (0)
#define STR(x) { .data=(x), .length=sizeof(x)-1 }
static const probe_scalar_string_t keys[]={
  STR(""), STR("\0"), STR("10"), STR("2"), STR("__proto__"), STR("constructor"),
  STR("e\xcc\x81"), STR("\xc3\xa9"), STR("\xee\x80\x80"), STR("\xf0\x90\x80\x80")
};
enum { N=sizeof keys/sizeof *keys };
static const uint32_t words[129]={[0]=91, [128]=1};
static const probe_scalar_nat_t big={.data=words,.length=129};
static int same(probe_scalar_string_t a,probe_scalar_string_t b) {
  return a.length==b.length && (!a.length || !memcmp(a.data,b.data,a.length));
}
static int exact(probe_scalar_nat_t x) {
  return x.length==129 && x.data && x.data!=words && !memcmp(x.data,words,sizeof words);
}
static void recover(void) {
  dict empty={0}, result={0};
  CHECK(probe_open(PROBE_ABI, PROBE_ID)==0);
  CHECK(!probe_hash_trees_graph(&empty,&result));
  CHECK(!result.pairs.length);
  CLEAR(probe_tree_entries_t,result);
}
static void flat(void) {
  pair pairs[N];
  probe_tree_t leaf={.kind=PROBE_TREE_T_KIND_LEAF,.cases.leaf.n=big};
  probe_tree_t parent={.kind=PROBE_TREE_T_KIND_CHILDREN,.cases.children.xs={.data=&leaf,.length=1}};
  for(int i=0;i<N;++i) pairs[i]=(pair){.fst=keys[N-i-1],.snd=parent};
  dict value={.pairs={.data=pairs,.length=N}}, result={0};
  uint32_t (*ops[])(const dict *,dict *)={probe_hash_trees_graph,probe_entry_trees_graph};
  for(int j=0;j<2;++j) {
    CHECK(!ops[j](&value,&result));
    CHECK(result.pairs.length==N && result.pairs.data!=pairs);
    for(int i=0;i<N;++i) {
      CHECK(same(result.pairs.data[i].fst,keys[i]));
      CHECK(exact(result.pairs.data[i].snd.cases.children.xs.data[0].cases.leaf.n));
    }
    CLEAR(probe_tree_entries_t,result);
    pairs[N-1].fst=keys[N-1];
    REJECT(probe_tree_entries_t,ops[j],value,4);
    CHECK(!probe_entries_graph(&value,&result));
    for(int i=0;i<N;++i) CHECK(same(result.pairs.data[i].fst,pairs[i].fst));
    CLEAR(probe_tree_entries_t,result);
    pairs[N-1].fst=(probe_scalar_string_t)STR("\xed\xa0\x80");
    REJECT(probe_tree_entries_t,ops[j],value,1);
    pairs[N-1].fst=keys[0];
    probe_fail_after(2);
    REJECT(probe_tree_entries_t,ops[j],value,3);
  }
  REJECT(probe_tree_entries_t,probe_bad_entries_graph,value,4);
}
static void branches(void) {
  nested_pair children[N];
  nested leaf={.kind=PROBE_NESTED_TREE_T_KIND_LEAF,.cases.leaf.n=big};
  for(int i=0;i<N;++i) children[i]=(nested_pair){.fst=keys[N-i-1],.snd=leaf};
  nested branch={.kind=PROBE_NESTED_TREE_T_KIND_BRANCH,.cases.branch.children.pairs={.data=children,.length=N}};
  nested_pair edge={.fst=keys[0],.snd=branch};
  nested root={.kind=PROBE_NESTED_TREE_T_KIND_BRANCH,.cases.branch.children.pairs={.data=&edge,.length=1}}, result={0};
  CHECK(!probe_nested_trees_graph(&root,&result));
  const nested *copy=&result.cases.branch.children.pairs.data[0].snd;
  CHECK(copy->cases.branch.children.pairs.length==N);
  for(int i=0;i<N;++i) {
    const nested_pair *p=&copy->cases.branch.children.pairs.data[i];
    CHECK(same(p->fst,keys[i]));
    CHECK(exact(p->snd.cases.leaf.n));
  }
  CLEAR(probe_nested_tree_t,result);
  REJECT(probe_nested_tree_t,probe_bad_nested_graph,root,4);
  children[0].fst=keys[0];
  REJECT(probe_nested_tree_t,probe_nested_trees_graph,root,4);
  CHECK(!probe_nested_graph(&root,&result));
  copy=&result.cases.branch.children.pairs.data[0].snd;
  for(int i=0;i<N;++i) CHECK(same(copy->cases.branch.children.pairs.data[i].fst,children[i].fst));
  CLEAR(probe_nested_tree_t,result);
  children[0].fst=keys[N-1];
  probe_fail_after(1);
  REJECT(probe_nested_tree_t,probe_nested_trees_graph,root,3);
  children[1].snd.kind=99;
  REJECT(probe_nested_tree_t,probe_nested_trees_graph,root,1);
}
int main(void) {
  dict empty={0};
  REJECT(probe_tree_entries_t,probe_entry_trees_graph,empty,5);
  CHECK(probe_open(PROBE_ABI,"copy-only")==5);
  REJECT(probe_tree_entries_t,probe_hash_trees_graph,empty,5);
  flat();
  branches();
  printf("{\"host\":\"c\",\"checks\":%u,\"rejected\":%u,\"live\":%zu}\n",checks,rejected,probe_live());
  return 0;
}
