/* A raw Component Model caller. Mutate real typed node tables in memory,
 * restore every borrowed field before deleting its owning Wasmtime value. */
#include "counts.h"
#include <sys/wait.h>
#include <unistd.h>

typedef wasmtime_component_val_t value;
static probe_wasmtime *s;
static unsigned checks, rejected;
#define CHECK(x) do { ++checks; if (!(x)) { fprintf(stderr,"arena line %d: %s\n",__LINE__,#x); exit(1); } } while (0)
static value *field(value *v,size_t index,const char *name) {
  CHECK(v->kind==WASMTIME_COMPONENT_RECORD && index<v->of.record.size);
  wasmtime_component_valrecord_entry_t *entry=&v->of.record.data[index];
  CHECK(entry->name.size==strlen(name) && !memcmp(entry->name.data,name,entry->name.size));
  return &entry->val;
}
static uint32_t *reference(value *v) {
  value *index=field(v,0,"index");
  CHECK(index->kind==WASMTIME_COMPONENT_U32);
  return &index->of.u32;
}
static value *table(value *v,size_t index,const char *name) {
  value *rows=field(field(v,1,"nodes"),index,name);
  CHECK(rows->kind==WASMTIME_COMPONENT_LIST);
  return rows;
}
static void invalid(value *arg,const char *name) {
  wit_counts before,after;
  value sentinel={.kind=WASMTIME_COMPONENT_U32,.of.u32=0xdeadc0de};
  CHECK(!wit_observe(s,&before));
  wasmtime_error_t *e=probe_wasmtime_call(s,name,arg,1,&sentinel);
  CHECK(e && sentinel.kind==WASMTIME_COMPONENT_U32 && sentinel.of.u32==0xdeadc0de);
  wasmtime_error_delete(e);
  CHECK(!wit_observe(s,&after) && before.stores==after.stores);
  ++rejected;
}
int main(void) {
  CHECK(!probe_wasmtime_open(&s));
  uint32_t words[]={7,37};
  probe_tree_t leaves[2]={
    {.kind=PROBE_TREE_T_KIND_LEAF,.cases.leaf.n={.data=words,.length=1}},
    {.kind=PROBE_TREE_T_KIND_LEAF,.cases.leaf.n={.data=words+1,.length=1}}};
  probe_tree_t tree={.kind=PROBE_TREE_T_KIND_CHILDREN,.cases.children.xs={.data=leaves,.length=2}};
  value v={0},result={0};
  CHECK(!wit_encode_tree(&tree,&v));
  value *trees=table(&v,47,"nodes47"),*arrays=table(&v,20,"nodes20");
  CHECK(trees->of.list.size==3 && arrays->of.list.size==1);
  value *children=&arrays->of.list.data[0];
  CHECK(children->kind==WASMTIME_COMPONENT_LIST && children->of.list.size==2);
  uint32_t *root=reference(field(&v,0,"root"));
  uint32_t *left=reference(&children->of.list.data[0]),*right=reference(&children->of.list.data[1]);
  CHECK(*root==0 && *left==1 && *right==2);
  *root=UINT32_MAX; invalid(&v,"tree"); *root=0;
  *left=3; invalid(&v,"tree");
  *left=0; invalid(&v,"tree"); /* Back edge via the children array. */
  *left=1;
  *right=1; invalid(&v,"tree"); /* Row two is now unreachable. */
  trees->of.list.size=2;
  CHECK(!probe_wasmtime_call(s,"tree",&v,1,&result));
  /* The same acyclic leaf was expanded twice, with independent references. */
  CHECK(table(&result,47,"nodes47")->of.list.size==3);
  value *xs=&table(&result,20,"nodes20")->of.list.data[0];
  CHECK(xs->kind==WASMTIME_COMPONENT_LIST && xs->of.list.size==2);
  CHECK(*reference(&xs->of.list.data[0])!=*reference(&xs->of.list.data[1]));
  wasmtime_component_val_delete(&result);
  trees->of.list.size=3; *right=2;
  value *leaf=&trees->of.list.data[1];
  CHECK(leaf->kind==WASMTIME_COMPONENT_VARIANT);
  char *label=leaf->of.variant.discriminant.data;
  char ch=*label;
  *label='?'; invalid(&v,"tree"); *label=ch;
  value *nat=field(leaf->of.variant.val,0,"n");
  CHECK(nat->kind==WASMTIME_COMPONENT_LIST && nat->of.list.size==1);
  nat->of.list.data[0].of.u32=0; invalid(&v,"tree"); nat->of.list.data[0].of.u32=7;
  value *links=field(&v,1,"nodes");
  char *table_name=links->of.record.data[20].name.data;
  ch=*table_name;
  *table_name='?'; invalid(&v,"tree"); *table_name=ch;
  arrays->of.list.size=262145; invalid(&v,"tree"); arrays->of.list.size=1;
  invalid(&v,"checked"); invalid(&v,"view-tree"); invalid(&v,"no-such-export");
  result=(value){0};
  CHECK(!probe_wasmtime_call(s,"tree",&v,1,&result));
  wasmtime_component_val_delete(&v);
  vo_view live={0};
  CHECK(!wit_view_tree(s,&tree,&live));
  pid_t child=fork();
  CHECK(child>=0);
  if (!child) {
    probe_wasmtime *forked=NULL;
    uint64_t width=29;
    wasmtime_error_t *e=probe_wasmtime_open(&forked);
    int ok=e && !forked && wit_inspect(s,live,&width)==VO_STALE && width==29 &&
           wit_dispose(&s)==VO_STALE && s;
    if (e) wasmtime_error_delete(e);
    _exit(!ok);
  }
  int status=0;
  CHECK(waitpid(child,&status,0)==child && WIFEXITED(status) && !WEXITSTATUS(status));
  ++rejected;
  probe_tree_t kept={0};
  CHECK(!wit_snapshot_tree(s,live,&kept));
  wit_counts c;
  CHECK(!wit_observe(s,&c) && c.stores==4 && c.posts==4 && c.discarded==4 && !c.traps);
  CHECK(c.owners==1 && c.slots==1 && !c.native);
  /* Leave one owner to be reclaimed by closing its session. */
  CHECK(!wit_dispose(&s) && !s && !wit_dispose(&s));
  CHECK(kept.cases.children.xs.data[1].cases.leaf.n.data[0]==37);
  probe_tree_t_clear(&kept);
  CHECK(table(&result,47,"nodes47")->of.list.size==3);
  wasmtime_component_val_delete(&result);
  CHECK(!probe_wasmtime_open(&s));
  uint64_t unchanged=73;
  CHECK(wit_inspect(s,live,&unchanged)==VO_STALE && unchanged==73);
  ++rejected;
  wit_counts after;
  CHECK(!wit_observe(s,&after) && after.traps==1 && after.discarded==1 && !after.slots && !after.owners);
  CHECK(!wit_dispose(&s));
  printf("{\"suite\":\"arena\",\"checks\":%u,\"rejected\":%u,\"posts\":4,"
         "\"traps\":1,\"stores\":5,\"discarded\":5,\"shutdownOwners\":1}\n",checks,rejected);
  return 0;
}
