/* Compiled code, the linker and the Lean owner table live in a session.
 * A store can only see the current call's grants. Never resolve an arbitrary
 * component-supplied integer as an address or as a persistent slot. */
static error *failure(const char *why) { return wasmtime_error_new(why); }
static bool current(probe_wasmtime *s) {
  return s && getpid()==s->pid && pthread_equal(pthread_self(), s->thread) &&
         lean_bridge_native_component_ready("probe@1.0.0");
}
static error *wrap(context *ctx, unsigned rep, val *out) {
  wasmtime_component_resource_host_t *h = wasmtime_component_resource_host_new(true,rep,RESOURCE_TYPE);
  if (!h) return failure("Cannot allocate WIT resource");
  error *err = wasmtime_component_resource_host_to_any(ctx,h,&out->of.resource);
  wasmtime_component_resource_host_delete(h);
  if (!err) out->kind = WASMTIME_COMPONENT_RESOURCE;
  return err;
}
static error *unwrap(context *ctx, const val *v, bool owned, unsigned rep) {
  if (v->kind!=WASMTIME_COMPONENT_RESOURCE || !v->of.resource ||
      wasmtime_component_resource_any_owned(v->of.resource)!=owned)
    return failure("Wrong WIT ownership");
  wasmtime_component_resource_host_t *h = NULL;
  error *err = wasmtime_component_resource_any_to_host(ctx,v->of.resource,&h);
  if (err) return err;
  bool valid = wasmtime_component_resource_host_rep(h)==rep &&
               wasmtime_component_resource_host_type(h)==RESOURCE_TYPE;
  wasmtime_component_resource_host_delete(h);
  return valid ? NULL : failure("Wrong WIT grant");
}
static error *drop(void *data, context *ctx, uint32_t rep) {
  call *frame = wasmtime_context_get_data(ctx);
  if (!frame || frame->session!=data || !rep || rep>OUT_REP) return failure("Missing WIT grant");
  if (rep==OUT_REP && vo_close(frame->session->runtime,&frame->pending))
    return failure("Cannot drop unpublished View");
  return NULL;
}

#define SNAPSHOT(tag,suffix,type,index) case tag: { \
  type owned={0}; status=vo_snapshot_##suffix(r,a,&owned); \
  if (!status && !lb_graph_encode_##index(&owned,&scope,result)) \
    status=scope.memory.failure ? scope.memory.failure : VO_INVALID; \
  type##_clear(&owned); break; }
static int dispatch(call *frame, val *args, val *result) {
  vo_runtime *r = frame->session->runtime;
  vo_view a=frame->input[0], b=frame->input[1], c=frame->input[2], *out=&frame->pending;
  lb_graph_scope scope=SCOPE;
  probe_checked_nat_t checked={0};
  probe_tree_t tree={0};
  probe_tree_entries_t entries={0};
  probe_nested_tree_t nested={0};
  probe_scalar_string_t key={0};
  uint32_t kind=0, size=0;
  int status=VO_INVALID;
  switch (frame->op) {
    case 1:
      if (lb_graph_decode_36(args,&scope,&checked)) status=vo_checked(r,&checked,out);
      break;
    case 2:
      if (lb_graph_decode_47(args,&scope,&tree)) status=vo_tree(r,&tree,out);
      break;
    case 3: case 5: case 6:
      if (lb_graph_decode_49(args,&scope,&entries)) status=vo_entries(r,frame->op,&entries,out);
      break;
    case 4: case 7:
      if (lb_graph_decode_42(args,&scope,&nested)) status=vo_nested(r,frame->op,&nested,out);
      break;
    SNAPSHOT(8,checked,probe_checked_nat_t,36)
    SNAPSHOT(9,tree,probe_tree_t,47)
    SNAPSHOT(10,entries,probe_tree_entries_t,49)
    SNAPSHOT(11,nested,probe_nested_tree_t,42)
    case 12: status=vo_retain(r,a,out); break;
    case 13: status=vo_pass(r,args[1].of.u32,a,out); break;
    case 14: status=vo_child(r,a,args[1].of.u32,out); break;
    case 15: case 19: case 20:
      if (lb_in_52(&args[1],&scope.memory,&key)) {
        if (frame->op==15) status=vo_lookup(r,a,&key,out);
        if (frame->op==19) status=vo_insert(r,a,&key,c,out);
        if (frame->op==20) status=vo_remove(r,a,&key,out);
      }
      break;
    case 16:
      if (lb_graph_decode_36(&args[1],&scope,&checked)) status=vo_replace_fields(r,a,&checked,out);
      break;
    case 17: status=vo_replace_element(r,a,args[1].of.u32,c,out); break;
    case 18: status=vo_replace_variant(r,a,b,out); break;
    case 21: status=vo_transfer(r,&a,out); break;
    case 22: status=vo_take(r,&a,out); break;
    case 23: status=vo_close(r,&a); break;
    case 24: status=vo_visit(r,a,frame->receive,frame->user); break;
    case 25: status=vo_info(r,a,&kind,&size); break;
  }
  if (!status && frame->op==25)
    *result=(val){.kind=WASMTIME_COMPONENT_U64,.of.u64=((uint64_t)kind<<32)|size};
  else if (!status && frame->op>=23)
    *result=(val){.kind=WASMTIME_COMPONENT_U32,.of.u32=size};
  lb_scope_close(&scope.memory);
  return status;
}
#undef SNAPSHOT

static error *live(void *data, context *ctx, const wasmtime_component_func_type_t *type,
                   val *args, size_t n, val *results, size_t count) {
  (void)type;
  operation *op=data;
  call *frame=wasmtime_context_get_data(ctx);
  if (!frame || op->op!=frame->op || !current(frame->session) || !frame->session->busy ||
      n!=strlen(op->roles) || count!=1) return failure("Wrong invocation");
  ++frame->session->counts.imports;
  for (size_t i=0; i<n; ++i) if (op->roles[i]!='-') {
    error *err=unwrap(ctx,&args[i],op->roles[i]=='o',i+1);
    if (err) return err;
  }
  frame->status=dispatch(frame,args,results);
  if (frame->status) return failure("Rejected View operation");
  if (!op->returns_owner) return NULL;
  return wrap(ctx,OUT_REP,results);
}

static error *connect_imports(probe_wasmtime *s) {
  imports *root=wasmtime_component_linker_root(s->linker), *host=NULL;
  error *err=wasmtime_component_linker_instance_add_instance(root,IMPORT_NAME,strlen(IMPORT_NAME),&host);
  if (!err) {
    wasmtime_component_resource_type_t *type=wasmtime_component_resource_type_new_host(RESOURCE_TYPE);
    err=wasmtime_component_linker_instance_add_resource(host,"view",4,type,drop,s,NULL);
    wasmtime_component_resource_type_delete(type);
    if (!err) err=copies(host);
    for (size_t i=0; !err && i<sizeof ops/sizeof *ops; ++i)
      err=bind_import(host,ops[i].name,live,&ops[i]);
    wasmtime_component_linker_instance_delete(host);
  }
  wasmtime_component_linker_instance_delete(root);
  return err;
}

int wit_dispose(probe_wasmtime **address) {
  if (!address) return VO_INVALID;
  probe_wasmtime *s=*address;
  if (!s) return VO_OK;
  if (s->pid!=getpid() || !pthread_equal(s->thread,pthread_self())) return VO_STALE;
  if (s->busy) return VO_BUSY;
  int status=vo_destroy(&s->runtime);
  if (status) return status;
  if (s->linker) wasmtime_component_linker_delete(s->linker);
  if (s->component) wasmtime_component_delete(s->component);
  if (s->engine) wasm_engine_delete(s->engine);
  free(s);
  *address=NULL;
  return VO_OK;
}
void probe_wasmtime_close(probe_wasmtime *s) { (void)wit_dispose(&s); }
static _Thread_local bool in_call;
error *probe_wasmtime_open(probe_wasmtime **out) {
  if (!out || *out || in_call || retired || probe_open(PROBE_ABI,PROBE_ID)) return failure("Cannot admit session");
  probe_wasmtime *s=calloc(1,sizeof *s);
  if (!s) return failure("Cannot allocate session");
  s->thread=pthread_self(); s->pid=getpid();
  if (vo_open(VO_ABI,VO_COMPONENT,&s->runtime)) { free(s); return failure("Cannot open View runtime"); }
  wasm_config_t *config=wasm_config_new();
  wasmtime_config_wasm_component_model_set(config,true);
  s->engine=wasm_engine_new_with_config(config);
  error *err=wasmtime_component_new(s->engine,lb_component,sizeof lb_component,&s->component);
  if (!err) {
    s->linker=wasmtime_component_linker_new(s->engine);
    err=connect_imports(s);
  }
  if (err) { wit_dispose(&s); return err; }
  *out=s;
  return NULL;
}
static error *run(wasmtime_component_instance_t *instance, context *ctx, bool api,
                  const char *name, const val *args, size_t n, val *out) {
  wasmtime_component_export_index_t *parent=NULL;
  if (api) {
    parent=wasmtime_component_instance_get_export_index(instance,ctx,NULL,EXPORT_NAME,strlen(EXPORT_NAME));
    if (!parent) return failure("Missing public interface");
  }
  wasmtime_component_export_index_t *index=wasmtime_component_instance_get_export_index(instance,ctx,parent,name,strlen(name));
  if (parent) wasmtime_component_export_index_delete(parent);
  if (!index) return failure("Missing component export");
  wasmtime_component_func_t function;
  bool found=wasmtime_component_instance_get_func(instance,ctx,index,&function);
  wasmtime_component_export_index_delete(index);
  if (!found) return failure("Missing function");
  return wasmtime_component_func_call(&function,ctx,args,n,out,1);
}

static error *invoke(call *frame,const char *name,const val *args,size_t n,val *out) {
  probe_wasmtime *s=frame->session;
  if (!current(s) || s->busy || in_call) { frame->status=VO_BUSY; return failure("Reentry"); }
  s->busy=in_call=true;
  operation *op=frame->op ? &ops[frame->op-1] : NULL;
  wasmtime_store_t *store=wasmtime_store_new(s->engine,frame,NULL);
  if (!store) { s->busy=in_call=false; return failure("Cannot allocate store"); }
  ++s->counts.stores;
  context *ctx=wasmtime_store_context(store);
  wasmtime_component_instance_t instance;
  val result={0}, temp[3]={0};
  error *err=wasmtime_component_linker_instantiate(s->linker,ctx,s->component,&instance);
  if (!err && op) {
    if (n!=strlen(op->roles) || n>3) err=failure("Arity mismatch");
    for (size_t i=0; !err && i<n; ++i) {
      if (op->roles[i]=='-') temp[i]=args[i];
      else err=wrap(ctx,i+1,&temp[i]);
    }
  }
  if (!err) {
    err=run(&instance,ctx,true,name,op?temp:args,n,&result);
    if (err) ++s->counts.traps;
  }
  if (!err) {
    val post={0};
    err=run(&instance,ctx,false,"post-count",NULL,0,&post);
    if (!err && (post.kind!=WASMTIME_COMPONENT_U32 || post.of.u32!=1))
      err=failure("Missing canonical post-return or dirty scratch");
    if (!err) ++s->counts.posts;
    wasmtime_component_val_delete(&post);
  }
  if (op) {
    if (!err && op->returns_owner) err=unwrap(ctx,&result,true,OUT_REP);
    for (size_t i=0; i<3; ++i) if (temp[i].kind==WASMTIME_COMPONENT_RESOURCE) {
      if (!err && op->roles[i]=='b') err=wasmtime_component_resource_any_drop(ctx,temp[i].of.resource);
      wasmtime_component_val_delete(&temp[i]);
    }
    if (!err && op->returns_owner && op->op<21 && s->fail_publish) {
      s->fail_publish=false;
      frame->status=VO_ALLOC;
      err=failure("Injected failure after lift");
    }
    if (err && frame->pending.runtime) {
      ++s->counts.rollbacks;
      vo_close(s->runtime,&frame->pending);
    }
    if (!err && op->returns_owner) ++s->counts.resources;
    if (!err && op->roles[0]=='o') ++s->counts.released;
  }
  if (err || (op && op->returns_owner)) wasmtime_component_val_delete(&result);
  else *out=result;
  wasmtime_store_delete(store);
  ++s->counts.discarded;
  s->busy=in_call=false;
  return err;
}

int wit_observe(probe_wasmtime *s,wit_counts *out) {
  if (!current(s) || !out) return VO_INVALID;
  *out=s->counts;
  out->owners=vo_owners(s->runtime); out->slots=vo_live(s->runtime);
  out->snapshots=vo_snapshots(s->runtime); out->passes=vo_passes(s->runtime);
  out->native=probe_live(); out->live_stores=out->stores-out->discarded;
  return 0;
}
int wit_fail_after(probe_wasmtime *s,size_t n) {
  if (!current(s) || s->busy) return VO_INVALID;
  vo_fail_after(s->runtime,n); return 0;
}
int wit_fail_publish(probe_wasmtime *s) {
  if (!current(s) || s->busy) return VO_INVALID;
  s->fail_publish=true; return 0;
}
int wit_encode_tree(const probe_tree_t *tree,val *out) {
  if (!out || !tree) return VO_INVALID;
  lb_graph_scope scope=SCOPE;
  val result={0};
  int status=lb_graph_encode_47(tree,&scope,&result) ? VO_OK : VO_INVALID;
  if (!status) *out=result;
  else wasmtime_component_val_delete(&result);
  lb_scope_close(&scope.memory);
  return status;
}
