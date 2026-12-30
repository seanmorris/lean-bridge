/* Included after the verified native graph converters. A slot owns a
 * reference to an Array Live.Value of length one, including for borrows.
 * The anchor controls lifetime, independently of Lean reference counts. */
#include "views.h"
#include <pthread.h>
#include <sys/random.h>

typedef lean_object *(*unary)(lean_object *);
typedef struct { unary make, pass, copy; unsigned mask, shape; } binding;
typedef struct {
  lean_object *value;
  uint64_t generation, seal, anchor_generation;
  unsigned site, anchor, ticket;
} cell;
enum { MAX_VIEWS = 4096 };
struct vo_runtime {
  pthread_t thread;
  uint64_t nonce;
  size_t owners, used, snapshots, passes, fail, pins;
  cell slots[MAX_VIEWS];
};
static pthread_mutex_t init_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_t first_thread;
static int started;
static const binding bindings[8];
extern uint32_t live_fits(lean_object *);
extern uint32_t live_kind(lean_object *);
extern uint32_t live_size(lean_object *);
extern lean_object *live_at(lean_object *, uint32_t);
extern lean_object *live_get(lean_object *, lean_object *);
extern lean_object *live_set(lean_object *, uint32_t, lean_object *);
extern lean_object *live_insert(lean_object *, lean_object *, lean_object *);
extern lean_object *live_remove(lean_object *, lean_object *);

_Static_assert(sizeof(probe_checked_nat_t)==80 && sizeof(probe_tree_t)==56 &&
  sizeof(probe_nested_tree_t)==72 && sizeof(probe_tree_entries_t)==48 &&
  sizeof(probe_graph_9e320bfe2751d12fe65a_t)==104 &&
  sizeof(probe_graph_dd733bc1d12cd8b38110_t)==120 &&
  sizeof(ng_allocation)==48 && sizeof(vo_view)==32,"wrong carrier sizes");

static int current(vo_runtime *r) {
  return r && pthread_equal(r->thread,pthread_self()) && r->nonce;
}
static int random_id(uint64_t *id) {
  return getrandom(id,sizeof *id,0)==sizeof *id && *id;
}
static int empty(vo_view v) {
  return !v.runtime && !v.slot && !v.generation && !v.seal;
}
static int ready(vo_runtime *r,vo_view *out) {
  return current(r) && out && empty(*out);
}
static int permits(unsigned site,unsigned bit) {
  return site && site<=7 && (bindings[site].mask & (1u<<bit));
}
static cell *resolve(vo_runtime *r,vo_view v,int ticket) {
  if(!current(r) || v.runtime!=r->nonce || v.slot>=MAX_VIEWS) return NULL;
  cell *s=&r->slots[v.slot];
  if(!s->value || s->generation!=v.generation || s->seal!=v.seal || s->ticket!=(unsigned)ticket) return NULL;
  cell *a=&r->slots[s->anchor];
  return a->value && a->generation==s->anchor_generation ? s : NULL;
}
static cell *use(vo_runtime *r,vo_view v) { return resolve(r,v,0); }
static lean_object *hold(cell *s) { lean_inc(s->value); return s->value; }
static void free_cell(vo_runtime *r,size_t i) {
  cell *s=&r->slots[i];
  if(!s->value) return;
  if(s->anchor==i) --r->owners;
  --r->used;
  lean_dec(s->value);
  s->value=NULL;
}
static void invalidate(vo_runtime *r,size_t i) {
  if(r->slots[i].anchor==i) {
    for(size_t j=0;j<MAX_VIEWS;j++) if(j!=i && r->slots[j].anchor==i) free_cell(r,j);
  }
  free_cell(r,i);
}

/* Always consumes x. Commit a complete slot before publishing its token. */
static int publish(vo_runtime *r,unsigned site,cell *parent,lean_object *x,
                   int missing,int check,vo_view *out) {
  if(lean_array_size(x)!=1) { lean_dec(x); return missing; }
  if(check) {
    lean_inc(x);
    if(!live_fits(x)) { lean_dec(x); return VO_LIMIT; }
  }
  if(r->fail==0) { lean_dec(x); return VO_ALLOC; }
  size_t i=0;
  while(i<MAX_VIEWS && (r->slots[i].value || r->slots[i].generation==UINT64_MAX)) ++i;
  if(i==MAX_VIEWS) { lean_dec(x); return VO_LIMIT; }
  uint64_t seal;
  if(!random_id(&seal)) { lean_dec(x); return VO_ALLOC; }
  if(r->fail!=SIZE_MAX) --r->fail;
  cell *s=&r->slots[i];
  ++s->generation; s->seal=seal; s->site=site; s->value=x; s->ticket=0;
  s->anchor=parent ? parent->anchor : (unsigned)i;
  s->anchor_generation=r->slots[s->anchor].generation;
  ++r->used;
  if(!parent) ++r->owners;
  *out=(vo_view){r->nonce,i,s->generation,s->seal};
  return VO_OK;
}
static int own(vo_runtime *r,unsigned site,lean_object *x,int changed,vo_view *out) {
  return publish(r,site,NULL,x,VO_REJECTED,changed,out);
}
int vo_open(uint32_t abi,const char *component,vo_runtime **out) {
  if(!out || *out || abi!=VO_ABI || !component || strcmp(component,VO_COMPONENT)) return VO_INVALID;
  pthread_mutex_lock(&init_lock);
  if(!started) {
    first_thread=pthread_self();
    started=probe_open(PROBE_ABI,PROBE_ID) ? -1 : 1;
  }
  int ok=started==1 && pthread_equal(first_thread,pthread_self());
  pthread_mutex_unlock(&init_lock);
  if(!ok) return VO_STALE;
  vo_runtime *r=calloc(1,sizeof *r);
  if(!r || !random_id(&r->nonce)) { free(r); return VO_ALLOC; }
  r->thread=pthread_self(); r->fail=SIZE_MAX;
  *out=r;
  return VO_OK;
}
int vo_destroy(vo_runtime **p) {
  if(!p) return VO_INVALID;
  vo_runtime *r=*p;
  if(!r) return VO_OK;
  if(!current(r)) return VO_STALE;
  if(r->pins) return VO_BUSY;
  for(size_t i=0;i<MAX_VIEWS;i++) free_cell(r,i);
  r->nonce=0; free(r); *p=NULL;
  return VO_OK;
}
int vo_close(vo_runtime *r,vo_view *v) {
  if(!v || !current(r)) return VO_STALE;
  if(empty(*v)) return VO_OK;
  if(!use(r,*v) && !resolve(r,*v,1)) return VO_STALE;
  invalidate(r,v->slot); *v=(vo_view){0};
  return VO_OK;
}
int vo_retain(vo_runtime *r,vo_view v,vo_view *out) {
  cell *s=use(r,v);
  if(!s) return VO_STALE;
  if(!ready(r,out)) return VO_INVALID;
  return own(r,s->site,hold(s),0,out);
}
int vo_pass(vo_runtime *r,unsigned site,vo_view v,vo_view *out) {
  cell *s=use(r,v);
  if(!s) return VO_STALE;
  if(!ready(r,out) || site!=s->site || !permits(site,4)) return VO_INVALID;
  int status=own(r,site,bindings[site].pass(hold(s)),0,out);
  if(!status) ++r->passes;
  return status;
}
int vo_visit(vo_runtime *r,vo_view v,void (*callback)(void *),void *user) {
  cell *s=use(r,v);
  if(!s) return VO_STALE;
  if(!callback) return VO_INVALID;
  if(r->pins>=128) return VO_LIMIT;
  lean_object *pinned=hold(s);
  ++r->pins; callback(user); --r->pins;
  lean_dec(pinned);
  return VO_OK;
}
static int move_view(vo_runtime *r,vo_view *v,vo_view *out,int ticket) {
  cell *s=v ? resolve(r,*v,ticket) : NULL;
  if(!s) return VO_STALE;
  if(!ready(r,out) || s->anchor!=v->slot) return VO_INVALID;
  uint64_t seal;
  if(!random_id(&seal)) return VO_ALLOC;
  for(size_t j=0;j<MAX_VIEWS;j++) if(j!=v->slot && r->slots[j].anchor==v->slot) free_cell(r,j);
  s->ticket=!ticket; s->seal=seal; *out=*v; out->seal=seal; *v=(vo_view){0};
  return VO_OK;
}
int vo_transfer(vo_runtime *r,vo_view *v,vo_view *out) { return move_view(r,v,out,0); }
int vo_take(vo_runtime *r,vo_view *v,vo_view *out) { return move_view(r,v,out,1); }
int vo_info(vo_runtime *r,vo_view v,uint32_t *kind,uint32_t *size) {
  cell *s=use(r,v);
  if(!s) return VO_STALE;
  if(!kind || !size || size==kind) return VO_INVALID;
  *kind=live_kind(hold(s)); *size=live_size(hold(s));
  return VO_OK;
}
static unsigned child_site(cell *s) {
  return bindings[s->site].shape==3 ? VO_TREE : s->site;
}
int vo_child(vo_runtime *r,vo_view v,uint32_t index,vo_view *out) {
  cell *s=use(r,v);
  if(!s) return VO_STALE;
  if(!ready(r,out)) return VO_INVALID;
  return publish(r,child_site(s),s,live_at(hold(s),index),VO_MISSING,0,out);
}
void vo_fail_after(vo_runtime *r,size_t n) { if(current(r)) r->fail=n; }
size_t vo_owners(vo_runtime *r) { return current(r) ? r->owners : 0; }
size_t vo_live(vo_runtime *r) { return current(r) ? r->used : 0; }
size_t vo_snapshots(vo_runtime *r) { return current(r) ? r->snapshots : 0; }
size_t vo_passes(vo_runtime *r) { return current(r) ? r->passes : 0; }
#define SHAPE_checked 1
#define SHAPE_tree 2
#define SHAPE_entries 3
#define SHAPE_nested 4
#define BUDGET ((ng_budget){.bytes=16u*1024u*1024u,.nodes=262144})
#define GRAPH(name,T,conv) \
static int make_##name(vo_runtime *r,unsigned site,const T *a,vo_view *out) { \
  if(!ready(r,out) || !permits(site,0) || bindings[site].shape!=SHAPE_##name) return VO_INVALID; \
  ng_budget budget=BUDGET; \
  int status=conv##_check(a,0,1,&budget); \
  if(status) return status; \
  return own(r,site,bindings[site].make(conv##_in(a)),1,out); \
} \
int vo_snapshot_##name(vo_runtime *r,vo_view v,T *out) { \
  cell *s=use(r,v); \
  if(!s) return VO_STALE; \
  if(!out || out->_bridge_owner || out->_bridge_release || bindings[s->site].shape!=SHAPE_##name) return VO_INVALID; \
  ng_budget budget=BUDGET; budget.bytes-=sizeof *out; \
  ng_arena arena={.head=NULL,.budget=&budget}; T value={0}; \
  size_t prior=remaining; remaining=r->fail; \
  int status=conv##_out(&value,bindings[s->site].copy(hold(s)),0,&arena); \
  r->fail=remaining; remaining=prior; \
  if(status) { ng_release(arena.head); return status; } \
  value._bridge_owner=arena.head; value._bridge_release=arena.head ? ng_release : NULL; \
  *out=value; ++r->snapshots; return VO_OK; \
}
#include "sites.inc"

int vo_checked(vo_runtime *r,const probe_checked_nat_t *a,vo_view *out) {
  return make_checked(r,VO_CHECKED,a,out);
}
int vo_tree(vo_runtime *r,const probe_tree_t *a,vo_view *out) {
  return make_tree(r,VO_TREE,a,out);
}
int vo_entries(vo_runtime *r,unsigned site,const probe_tree_entries_t *a,vo_view *out) {
  return make_entries(r,site,a,out);
}
int vo_nested(vo_runtime *r,unsigned site,const probe_nested_tree_t *a,vo_view *out) {
  return make_nested(r,site,a,out);
}
int vo_replace_fields(vo_runtime *r,vo_view v,const probe_checked_nat_t *a,vo_view *out) {
  cell *s=use(r,v);
  if(!s) return VO_STALE;
  if(!permits(s->site,6)) return VO_INVALID;
  return make_checked(r,s->site,a,out);
}
int vo_replace_element(vo_runtime *r,vo_view v,uint32_t index,vo_view next,vo_view *out) {
  cell *s=use(r,v),*n=use(r,next);
  if(!s || !n) return VO_STALE;
  if(!ready(r,out) || !permits(s->site,7) || n->site!=child_site(s)) return VO_INVALID;
  return own(r,s->site,live_set(hold(s),index,hold(n)),1,out);
}
int vo_replace_variant(vo_runtime *r,vo_view v,vo_view next,vo_view *out) {
  cell *s=use(r,v),*n=use(r,next);
  if(!s || !n) return VO_STALE;
  if(!ready(r,out) || !permits(s->site,8) || n->site!=s->site) return VO_INVALID;
  return own(r,s->site,bindings[s->site].pass(hold(n)),0,out);
}
static int dictionary_op(vo_runtime *r,vo_view v,const probe_scalar_string_t *key,
                         unsigned op,const vo_view *next,vo_view *out) {
  cell *s=use(r,v),*n=next ? use(r,*next) : NULL;
  if(!s || (next && !n)) return VO_STALE;
  if(!ready(r,out) || !permits(s->site,op) || (n && n->site!=child_site(s))) return VO_INVALID;
  if(s->site==VO_NESTED_TREES && live_kind(hold(s))!=4) return VO_INVALID;
  ng_budget budget=BUDGET;
  int status=KEY_CHECK(key,0,1,&budget);
  if(status) return status;
  lean_object *k=lean_mk_string_from_bytes(key->length ? key->data : "",key->length);
  if(op==9) return publish(r,child_site(s),s,live_get(hold(s),k),VO_MISSING,0,out);
  if(n) return own(r,s->site,live_insert(hold(s),k,hold(n)),1,out);
  return publish(r,s->site,NULL,live_remove(hold(s),k),VO_MISSING,1,out);
}
int vo_lookup(vo_runtime *r,vo_view v,const probe_scalar_string_t *k,vo_view *out) {
  return dictionary_op(r,v,k,9,NULL,out);
}
int vo_insert(vo_runtime *r,vo_view v,const probe_scalar_string_t *k,vo_view next,vo_view *out) {
  return dictionary_op(r,v,k,10,&next,out);
}
int vo_remove(vo_runtime *r,vo_view v,const probe_scalar_string_t *k,vo_view *out) {
  return dictionary_op(r,v,k,11,NULL,out);
}
