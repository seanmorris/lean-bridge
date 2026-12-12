/* Compile against either installed public SDK, without the Lean author project. */
#ifdef TARIFF_WIT
#include "tariff_quotes_wasmtime.h"
#define Q(n) tariff_quotes_wasmtime_##n
#define S(n) TARIFF_QUOTES_WASMTIME_##n
#else
#include "tariff_quotes.h"
#define Q(n) tariff_quotes_##n
#define S(n) TARIFF_QUOTES_##n
#endif
#include <assert.h>
#include <inttypes.h>
#include <stdio.h>

typedef Q(session) session;
typedef Q(result) owner;
typedef Q(status) status;
typedef Q(pack_quote_argument0_t) quote;
struct state { unsigned fields, visits, replies; int fail; quote reply; };

static void drop(owner **o) { assert(*o && Q(result_release)(o)==S(OK) && !*o); }
static status price(void *p, session *s, uint32_t n, uint32_t *out, owner **o) {
    (void)s; struct state *a=p; assert(!*o); ++a->fields;
    if (a->fail) return S(CALLBACK_FAILED);
    *out=40u+n; return S(OK);
}
static status visit(void *p, session *s, quote f, uint32_t n, uint32_t *out, owner **o) {
    struct state *a=p; owner *held=NULL; assert(!*o && f); ++a->visits;
    if (a->fail) return S(CALLBACK_FAILED);
    assert(Q(pack_quote_argument0_t_call)(s,f,n,out,&held)==S(OK));
    drop(&held); return S(OK);
}
static status choose(void *p, session *s, uint32_t n, quote *out, owner **o) {
    (void)s; struct state *a=p; assert(n==7 && !*o); ++a->replies;
    if (a->fail) return S(CALLBACK_FAILED);
    *out=a->reply; return S(OK);
}

int main(void) {
    session *s=NULL; assert(Q(session_open)(&s)==S(OK));
    struct state state={0};
    Q(tariff_t_host_input) field={.quote={.call=price,.context=&state}};
    Q(visit_application_quote_argument1_t_host) visitor={.call=visit,.context=&state};
    owner *o=NULL, *control=NULL;
    Q(tariff_t) fallback={0}; assert(Q(make_tariff)(s,700,&fallback,&control)==S(OK));
    Q(staged_quote_argument0_t_host) stage={.call=choose,.context=&state,.recovery=&fallback.quote};
    for (uint32_t base=40; base<=90; base+=50) {
        Q(tariff_t) src={0}, repacked={0}; owner *initial=NULL, *lease=NULL;
        assert(Q(make_tariff)(s,base,&src,&initial)==S(OK));
        Q(pack_quote_argument0_t_host) input={.closure=src.quote};
        assert(Q(pack_quote)(s,&input,&repacked,&lease)==S(OK)); drop(&initial);
        input.closure=repacked.quote; state.reply=repacked.quote;

        uint32_t n=12345;
        state.fail=1;
        assert(Q(apply_tariff_with_host_fields)(s,&field,2,&n,&o)==S(CALLBACK_FAILED) && n==12345 && !o);
        assert(Q(visit_application_quote)(s,&input,&visitor,3,&n,&o)==S(CALLBACK_FAILED) && n==12345 && !o);
        assert(Q(staged_quote)(s,&stage,7,4,&n,&o)==S(CALLBACK_FAILED) && n==12345 && !o);
        state.fail=0;
        uint32_t wrap,field_value,visited,chosen;
        assert(Q(pack_quote_argument0_t_call)(s,repacked.quote,UINT32_MAX,&wrap,&o)==S(OK) && wrap==base-1); drop(&o);
        assert(Q(apply_tariff_with_host_fields)(s,&field,2,&field_value,&o)==S(OK) && field_value==42); drop(&o);
        assert(Q(visit_application_quote)(s,&input,&visitor,3,&visited,&o)==S(OK) && visited==base+3); drop(&o);
        assert(Q(staged_quote)(s,&stage,7,4,&chosen,&o)==S(OK) && chosen==base+4); drop(&o);
        drop(&lease);
        assert(Q(pack_quote_argument0_t_call)(s,repacked.quote,0,&n,&o)==S(INVALID_ARGUMENT) && n==12345 && !o);
        printf("tariff:%" PRIu32 ",%" PRIu32 ",%" PRIu32 ",%" PRIu32 "\n",wrap,field_value,visited,chosen);
    }
    assert(state.fields==4 && state.visits==4 && state.replies==4);
    printf("callbacks:%u,%u,%u\n",state.fields,state.visits,state.replies);
    drop(&control); assert(Q(session_close)(&s)==S(OK) && !s); return 0;
}
