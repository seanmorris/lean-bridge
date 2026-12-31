/* One private pipe per session. Only the generated graph readers accept
 * payloads. Protocol errors retire this process and its entire owner table. */
#include "views.h"
#include "wire.inc"
_Static_assert(sizeof(vo_view)==32, "unknown token encoding");

#define CODEC(name,T,n) \
static void input_##name(T *v) { read##n(v,0); } \
static int snap_##name(vo_runtime *r,vo_view v) { \
  T out={0}; int status=vo_snapshot_##name(r,v,&out); \
  if(!status) write##n(&out); \
  T##_clear(&out); return status; \
}
#include "codec.inc"

static int root(vo_runtime *r,unsigned site,vo_view *out) {
  switch(site) {
    case VO_CHECKED: {
      probe_checked_nat_t a={0}; input_checked(&a); return vo_checked(r,&a,out);
    }
    case VO_TREE: {
      probe_tree_t a={0}; input_tree(&a); return vo_tree(r,&a,out);
    }
    case VO_ENTRIES: case VO_ENTRY_TREES: case VO_HASH_TREES: {
      probe_tree_entries_t a={0}; input_entries(&a); return vo_entries(r,site,&a,out);
    }
    case VO_NESTED: case VO_NESTED_TREES: {
      probe_nested_tree_t a={0}; input_nested(&a); return vo_nested(r,site,&a,out);
    }
    default: return VO_INVALID;
  }
}
static int snapshot(vo_runtime *r,unsigned site,vo_view v) {
  switch(site) {
    case VO_CHECKED: return snap_checked(r,v);
    case VO_TREE: return snap_tree(r,v);
    case VO_ENTRIES: case VO_ENTRY_TREES: case VO_HASH_TREES: return snap_entries(r,v);
    case VO_NESTED: case VO_NESTED_TREES: return snap_nested(r,v);
    default: return VO_INVALID;
  }
}
static int perform(vo_runtime *r,uint32_t op) {
  uint32_t site=get_word(), i=get_word();
  vo_view v,next,out={0};
  read_data(&v,sizeof v);
  read_data(&next,sizeof next);
  int status;
  switch(op) {
    case 1: status=root(r,site,&out); break;
    case 2: status=vo_child(r,v,i,&out); break;
    case 3: status=vo_retain(r,v,&out); break;
    case 4: return snapshot(r,site,v);
    case 5: status=vo_pass(r,site,v,&out); break;
    case 6: return vo_close(r,&v);
    case 7: {
      probe_checked_nat_t a={0}; input_checked(&a);
      status=vo_replace_fields(r,v,&a,&out); break;
    }
    case 8: status=vo_replace_element(r,v,i,next,&out); break;
    case 9: status=vo_replace_variant(r,v,next,&out); break;
    case 10: case 11: case 12: {
      size_t length=bytes;
      char *key=reserve(length,1);
      read_data(key,length);
      probe_scalar_string_t k={.data=key,.length=length};
      if(op==10) status=vo_lookup(r,v,&k,&out);
      else if(op==11) status=vo_insert(r,v,&k,next,&out);
      else status=vo_remove(r,v,&k,&out);
      break;
    }
    case 13: status=vo_transfer(r,&v,&out); break;
    case 14: status=vo_take(r,&v,&out); break;
    case 15: {
      uint32_t kind,size;
      status=vo_info(r,v,&kind,&size);
      if(!status) { put_word(kind); put_word(size); }
      return status;
    }
    case 16:
      put_word(vo_owners(r)); put_word(vo_live(r)); put_word(vo_snapshots(r));
      put_word(vo_passes(r)); put_word(probe_live()); return VO_OK;
    case 17: vo_fail_after(r,i==UINT32_MAX ? SIZE_MAX : i); return VO_OK;
    default: return VO_INVALID;
  }
  if(!status) write_data(&out,sizeof out);
  return status;
}

static void reply(uint32_t status) {
  uint32_t size=CAP-response;
  uint32_t header[2]={size+4,status};
  if(fwrite(header,4,2,stdout)!=2 || fwrite(output,1,size,stdout)!=size || fflush(stdout)) exit(7);
}
int main(void) {
  if(atexit(clean)) return 3;
  vo_runtime *r=NULL;
  for(;;) {
    uint32_t length;
    if(fread(&length,4,1,stdin)!=1 || length<4 || length>CAP+76) break;
    bytes=length; memory=response=CAP; nodes=MAX_NODES;
    uint32_t op=get_word();
    int status;
    if(!r) {
      if(op || bytes!=68) break;
      uint32_t version=get_word(); char id[65]={0};
      read_data(id,64);
      status=vo_open(version,id,&r);
    } else if(op==18 && !bytes) {
      status=vo_destroy(&r); reply(status); return status;
    } else {
      status=perform(r,op);
    }
    clean();
    if(bytes || probe_live()) break;
    reply(status);
  }
  vo_destroy(&r);
  return 8;
}
