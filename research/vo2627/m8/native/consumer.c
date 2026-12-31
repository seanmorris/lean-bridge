/* Verify both public components in one, relocated C11 caller. */
#define _GNU_SOURCE
#include <probe.h>
#include <views.h>
#include <stdio.h>
#include <stdlib.h>
#include <link.h>
#include <unistd.h>
#include <sys/wait.h>

const void *copy_runtime_identity(void);
const void *view_runtime_identity(void);
static unsigned checks, lean, graph, views, copies;
#define CHECK(x) do { ++checks; if (!(x)) { fprintf(stderr, "line %d: %s\n",__LINE__,#x); exit(1); } } while (0)
static int loaded(struct dl_phdr_info *info, size_t size, void *p) {
  (void)size; (void)p;
  const char *s = strrchr(info->dlpi_name, '/');
  if (!s) return 0;
  lean += !strcmp(s+1,"libleanshared.so");
  graph += !strcmp(s+1,"libvo_graph.so");
  views += !strcmp(s+1,"libvo_views.so");
  copies += !strcmp(s+1,"libvo_copies.so");
  return 0;
}
_Static_assert(sizeof(vo_view)==32 && _Alignof(vo_view)==8 && offsetof(vo_view,seal)==24,"token");
_Static_assert(sizeof(probe_tree_t)==56 && offsetof(probe_tree_t,cases.children.xs)==24,"tree");
_Static_assert(sizeof(probe_scalar_nat_t)==32 && offsetof(probe_scalar_nat_t,length)==24,"limbs");

int main(int argc, char **argv) {
  CHECK(argc == 2);
  dl_iterate_phdr(loaded, NULL);
  CHECK(lean==1 && graph==1 && copies==1 && views==1);
  CHECK(view_runtime_identity() == copy_runtime_identity());
  vo_runtime *r = NULL;
  if (!strcmp(argv[1],"views")) {
    CHECK(vo_open(VO_ABI,VO_COMPONENT,&r)==VO_OK);
    CHECK(!probe_open(PROBE_ABI,PROBE_ID));
  } else {
    CHECK(!strcmp(argv[1],"copies"));
    CHECK(!probe_open(PROBE_ABI,PROBE_ID));
    CHECK(vo_open(VO_ABI,VO_COMPONENT,&r)==VO_OK);
  }
  uint32_t limbs[] = {7,0,1};
  probe_tree_t x = {.kind=PROBE_TREE_T_KIND_LEAF,.cases.leaf.n={.data=limbs,.length=3}};
  probe_tree_t input={0}, snapshot={0}, output={0};
  CHECK(!probe_tree_graph(&x,&input));
  vo_view v={0}, next={0};
  CHECK(!vo_tree(r,&input,&v));
  probe_tree_t_clear(&input);
  CHECK(!probe_live() && vo_owners(r)==1);
  CHECK(!vo_pass(r,VO_TREE,v,&next));
  CHECK(!vo_close(r,&v));
  CHECK(!vo_snapshot_tree(r,next,&snapshot));
  CHECK(!vo_close(r,&next));
  CHECK(vo_owners(r)==0 && vo_live(r)==0 && probe_live()>0);
  CHECK(!probe_tree_graph(&snapshot,&output));
  probe_tree_t_clear(&snapshot);
  CHECK(output.cases.leaf.n.length==3 && !memcmp(output.cases.leaf.n.data,limbs,sizeof limbs));
  probe_tree_t_clear(&output);
  CHECK(!probe_live());
  CHECK(!vo_tree(r,&x,&v));
  pid_t pid=fork();
  if (pid==0) {
    vo_runtime *fresh=NULL;
    _exit(probe_open(PROBE_ABI,PROBE_ID)==5 && probe_tree_graph(&x,&output)==5 &&
          vo_open(VO_ABI,VO_COMPONENT,&fresh)==VO_STALE && !fresh &&
          vo_pass(r,VO_TREE,v,&next)==VO_STALE && !next.runtime &&
          vo_destroy(&r)==VO_STALE ? 0 : 1);
  }
  int status=0;
  CHECK(pid>0 && waitpid(pid,&status,0)==pid && status==0);
  CHECK(!vo_snapshot_tree(r,v,&snapshot));
  probe_tree_t_clear(&snapshot);
  CHECK(!vo_close(r,&v));
  CHECK(!vo_destroy(&r) && !r && !probe_live());
  printf("{\"host\":\"c\",\"checks\":%u,\"lean\":%u,\"graph\":%u,\"forkRejected\":true}\n",checks,lean,graph);
}
