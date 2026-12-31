#include "probe.h"
#include <gnu/libc-version.h>
#include "views.h"
#include <pthread.h>
#include <unistd.h>
extern const void *copy_runtime_identity(void);
extern const void *view_runtime_identity(void);

static pid_t opening_pid;
static pthread_t opening_thread;
#ifdef MULTIPLICITY
static PerlInterpreter *opening_perl;
#endif
static int retired;
static int lpg_ready(void) { return !retired; }
static void lpg_retire(void) { retired=1; }
static uint32_t lpg_initialize(void) { return probe_open(PROBE_ABI, "@BASE@"); }
static int owner(pTHX) {
    return opening_pid==getpid() && pthread_equal(opening_thread,pthread_self())
#ifdef MULTIPLICITY
        && opening_perl==aTHX
#endif
        ;
}
static void lpg_check_context(pTHX) {
    if (!owner(aTHX) || retired) croak("Unavailable interpreter (status=5)");
}

/* Perl sees a sequence number, never the address of a native session. */
typedef struct session {
    UV id;
    vo_runtime *rt;
    struct session *next;
} session;
static session *sessions;
static UV sequence;
static session **find_session(UV id) {
    session **current=&sessions;
    while (*current && (*current)->id!=id) current=&(*current)->next;
    return current;
}
static vo_runtime *runtime(pTHX_ UV id) {
    lpg_check_context(aTHX);
    session *s=*find_session(id);
    if (!s) croak("Expired session (status=5)");
    return s->rt;
}
static int release_session(session **entry) {
    session *item=*entry;
    if (!item) return 0;
    int status=vo_destroy(&item->rt);
    if (!status) { *entry=item->next; free(item); }
    return status;
}
static void require_ok(pTHX_ int status) {
    if (status) croak("View operation failed (status=%d)",status);
}
static vo_view token(pTHX_ SV *value) {
    vo_view v={0};
    if (!SvPOK(value) || SvUTF8(value) || SvCUR(value)!=sizeof v)
        croak("Invalid token (status=5)");
    memcpy(&v,SvPVX(value),sizeof v);
    return v;
}
static SV *store_token(SV *target, vo_view result) {
    memcpy(SvPVX(target),&result,sizeof result);
    return target;
}
static SV *blank_token(pTHX) {
    vo_view blank={0};
    return sv_2mortal(newSVpvn((char *)&blank,sizeof blank));
}

typedef struct { SV *callback, *error; int jump; } visit_state;
static void visit_perl(void *user) {
    dTHX;
    dJMPENV;
    visit_state *state=user;
    int code;
    /* Trap nonlocal exits until vo_visit has released its pin. */
    JMPENV_PUSH(code);
    if (code==0) {
        dSP;
        ENTER; SAVETMPS;
        PUSHMARK(SP); PUTBACK;
        call_sv(state->callback,G_VOID | G_EVAL);
        if (SvROK(ERRSV) || SvTRUE(ERRSV)) state->error=newSVsv(ERRSV);
        FREETMPS; LEAVE;
    }
    JMPENV_POP;
    state->jump=code;
}

MODULE = LeanBridge::Probe PACKAGE = LeanBridge::Probe
PROTOTYPES: DISABLE

BOOT:
    if (!opening_pid) {
        opening_pid=getpid();
        opening_thread=pthread_self();
#ifdef MULTIPLICITY
        opening_perl=aTHX;
#endif
    }
    lpg_check_context(aTHX);
    if (!copy_runtime_identity() || copy_runtime_identity()!=view_runtime_identity())
        croak("Split runtime");
    require_ok(aTHX_ lpg_initialize());

UV
_open()
  CODE:
    lpg_check_context(aTHX);
    if (sequence==UV_MAX) croak("Session limit");
    session *s=calloc(1,sizeof *s);
    if (!s) croak("Session allocation");
    int status=vo_open(VO_ABI,"@COMPONENT@",&s->rt);
    if (status) { free(s); require_ok(aTHX_ status); }
    s->id=++sequence;
    s->next=sessions;
    sessions=s;
    RETVAL=s->id;
  OUTPUT:
    RETVAL

void
_destroy(UV id)
  CODE:
    lpg_check_context(aTHX);
    require_ok(aTHX_ release_session(find_session(id)));

void
_shutdown()
  CODE:
    if (owner(aTHX)) {
        while (sessions) require_ok(aTHX_ release_session(&sessions));
        if (probe_live()) croak("Leaked graph allocations");
    }

UV
_live()
  CODE:
    lpg_check_context(aTHX);
    RETVAL=probe_live();
  OUTPUT:
    RETVAL

void
_fail_copy(IV count)
  CODE:
    lpg_check_context(aTHX);
    probe_fail_after((size_t)count);

void
_counts(UV id)
  PPCODE:
    vo_runtime *r=runtime(aTHX_ id);
    EXTEND(SP,4);
    mPUSHu(vo_owners(r)); mPUSHu(vo_live(r)); mPUSHu(vo_passes(r)); mPUSHu(vo_snapshots(r));

void
_fail(UV id, IV count)
  CODE:
    vo_fail_after(runtime(aTHX_ id),(size_t)count);

void
_close(UV id, SV *raw)
  CODE:
    lpg_check_context(aTHX);
    vo_view v=token(aTHX_ raw);
    session *s=*find_session(id);
    if (s) {
        int status=vo_close(s->rt,&v);
        if (status!=VO_STALE) require_ok(aTHX_ status);
    }

void
_visit(UV id, SV *raw, SV *callback)
  CODE:
    vo_view v=token(aTHX_ raw);
    visit_state state={callback,NULL,0};
    require_ok(aTHX_ vo_visit(runtime(aTHX_ id),v,visit_perl,&state));
    if (state.jump) JMPENV_JUMP(state.jump);
    if (state.error) croak_sv(sv_2mortal(state.error));

void
_info(UV id, SV *raw)
  PPCODE:
    uint32_t kind=0, size=0;
    require_ok(aTHX_ vo_info(runtime(aTHX_ id),token(aTHX_ raw),&kind,&size));
    EXTEND(SP,2);
    mPUSHu(kind); mPUSHu(size);

void
_start(UV id, unsigned site, SV *value)
  PPCODE:
    lpg_check_context(aTHX);
    ENTER;
    lpg_scope *scope=lpg_begin(aTHX_ lpg_retire);
    SV *result=blank_token(aTHX);
    vo_view out={0};
    int status=VO_INVALID;
    /* Conversion can run Perl code. Resolve the session only after it returns. */
    if (site==VO_TREE) {
        probe_tree_t t={0};
        lpg_read47(aTHX_ scope,value,&t,0,1);
        status=vo_tree(runtime(aTHX_ id),&t,&out);
    } else if (site==VO_CHECKED) {
        probe_checked_nat_t t={0};
        lpg_read36(aTHX_ scope,value,&t,0,1);
        status=vo_checked(runtime(aTHX_ id),&t,&out);
    } else if (site==VO_NESTED || site==VO_NESTED_TREES) {
        probe_nested_tree_t t={0};
        lpg_read42(aTHX_ scope,value,&t,0,1);
        status=vo_nested(runtime(aTHX_ id),site,&t,&out);
    } else if (site==VO_ENTRIES || site==VO_ENTRY_TREES || site==VO_HASH_TREES) {
        probe_tree_entries_t t={0};
        lpg_read49(aTHX_ scope,value,&t,0,1);
        status=vo_entries(runtime(aTHX_ id),site,&t,&out);
    }
    require_ok(aTHX_ status);
    LEAVE;
    SPAGAIN; SP-=items; XPUSHs(store_token(result,out));

void
_snapshot(UV id, unsigned site, SV *raw)
  PPCODE:
    lpg_check_context(aTHX);
    ENTER;
    lpg_scope *scope=lpg_begin(aTHX_ lpg_retire);
    vo_view v=token(aTHX_ raw);
    SV *result=NULL;
    if (site==VO_TREE) {
        scope->output=lpg_allocate(aTHX_ scope,1,sizeof(probe_tree_t));
        scope->clear=lpg_clear_probe_tree;
        require_ok(aTHX_ vo_snapshot_tree(runtime(aTHX_ id),v,scope->output));
        result=lpg_write47(aTHX_ scope,scope->output,0,1);
    } else if (site==VO_CHECKED) {
        scope->output=lpg_allocate(aTHX_ scope,1,sizeof(probe_checked_nat_t));
        scope->clear=lpg_clear_probe_checked;
        require_ok(aTHX_ vo_snapshot_checked(runtime(aTHX_ id),v,scope->output));
        result=lpg_write36(aTHX_ scope,scope->output,0,1);
    } else if (site==VO_NESTED || site==VO_NESTED_TREES) {
        scope->output=lpg_allocate(aTHX_ scope,1,sizeof(probe_nested_tree_t));
        scope->clear=lpg_clear_probe_nested;
        require_ok(aTHX_ vo_snapshot_nested(runtime(aTHX_ id),v,scope->output));
        result=lpg_write42(aTHX_ scope,scope->output,0,1);
    } else {
        scope->output=lpg_allocate(aTHX_ scope,1,sizeof(probe_tree_entries_t));
        scope->clear=lpg_clear_probe_entries;
        require_ok(aTHX_ vo_snapshot_entries(runtime(aTHX_ id),v,scope->output));
        result=lpg_write49(aTHX_ scope,scope->output,0,1);
    }
    LEAVE;
    SPAGAIN; SP-=items; XPUSHs(result);

void
_operate(UV id, unsigned site, SV *raw, unsigned op, SV *arg, SV *operand)
  PPCODE:
    lpg_check_context(aTHX);
    ENTER;
    lpg_scope *scope=lpg_begin(aTHX_ lpg_retire);
    SV *result=blank_token(aTHX);
    vo_view v=token(aTHX_ raw), out={0}, other={0};
    if (SvOK(operand)) other=token(aTHX_ operand);
    int status=VO_INVALID;
    probe_scalar_string_t key={0};
    probe_checked_nat_t fields={0};
    uint32_t index=0;
    if (op==3 || op==8) index=lpg_unsigned(aTHX_ arg,UINT32_MAX);
    if (op>=4 && op<=6) lpg_read52(aTHX_ scope,arg,&key,0,1);
    if (op==7) lpg_read36(aTHX_ scope,arg,&fields,0,1);
    vo_runtime *r=runtime(aTHX_ id);
    switch (op) {
      case 1: status=vo_retain(r,v,&out); break;
      case 2: status=vo_pass(r,site,v,&out); break;
      case 3: status=vo_child(r,v,index,&out); break;
      case 4: status=vo_lookup(r,v,&key,&out); break;
      case 5: status=vo_insert(r,v,&key,other,&out); break;
      case 6: status=vo_remove(r,v,&key,&out); break;
      case 7: status=vo_replace_fields(r,v,&fields,&out); break;
      case 8: status=vo_replace_element(r,v,index,other,&out); break;
      case 9: status=vo_replace_variant(r,v,other,&out); break;
      case 10: status=vo_transfer(r,&v,&out); break;
      case 11: status=vo_take(r,&v,&out); break;
    }
    require_ok(aTHX_ status);
    LEAVE;
    SPAGAIN; SP-=items; XPUSHs(store_token(result,out));

const char *
_libc()
  CODE:
    RETVAL=gnu_get_libc_version();
  OUTPUT:
    RETVAL
