/* HOST_* are the installed package's four distinct public callback typedefs. */
#include <finreplies.h>
#include <assert.h>
#include <stdio.h>
#include <string.h>

struct state { unsigned calls, next; const char *digit; };
static finreplies_status first(void *ctx, mpz_srcptr n, finreplies_option_nat_value *out, finreplies_error *e) {
    (void)e; struct state *s=ctx; ++s->calls;
    if (s->digit && strcmp(s->digit,"none")==0) return FINREPLIES_STATUS_OK;
    out->has_value=1;
    if (s->digit) assert(mpz_set_str(out->value,s->digit,10)==0); else mpz_set(out->value,n);
    return FINREPLIES_STATUS_OK;
}
static finreplies_status next(void *ctx, mpz_srcptr n, mpz_ptr out, finreplies_error *e) {
    (void)e; ++((struct state*)ctx)->next; mpz_mul_ui(out,n,2); return FINREPLIES_STATUS_OK;
}
static void rejected(finreplies_status status, finreplies_error e, mpz_srcptr out, const char *bound) {
    char message[128]; snprintf(message,sizeof message,"callback result? is not below its Fin %s bound",bound);
    assert(status==FINREPLIES_STATUS_INVALID_ARGUMENT && e.code==FINREPLIES_ERROR_INVALID_ARGUMENT);
    assert(e.message_length==strlen(message) && memcmp(e.message,message,e.message_length)==0 && mpz_cmp_ui(out,777)==0);
}
int main(void) {
    struct state s={0}; finreplies_error e={0};
    mpz_t out,limit; mpz_init(out); mpz_init_set_str(limit,"184467440737095516170",10);
    HOST_MAYBE a={.call=first,.context=&s}; HOST_NONE0 b={.call=first,.context=&s};
    HOST_WIDE c={.call=first,.context=&s}; HOST_TWICE d={.call=first,.context=&s};
    HOST_TWICE_SECOND k={.call=next,.context=&s};
    assert(finreplies_maybe(&a,out,&e)==FINREPLIES_STATUS_OK && mpz_cmp_ui(out,100)==0 && s.calls==4);
    unsigned long initial=mpz_get_ui(out);
    s.digit="none"; assert(finreplies_maybe(&a,out,&e)==FINREPLIES_STATUS_OK && mpz_cmp_ui(out,28)==0);
    assert(finreplies_none0(&b,out,&e)==FINREPLIES_STATUS_OK && mpz_cmp_ui(out,11)==0);
    s.digit="0"; mpz_set_ui(out,777);
    finreplies_status status=finreplies_none0(&b,out,&e); rejected(status,e,out,"0");
    for (unsigned i=0;i<2;++i) {
        s.digit=i?"6":"5"; s.calls=0; mpz_set_ui(out,777);
        status=finreplies_twice(&d,&k,out,&e); rejected(status,e,out,"5"); assert(s.calls==1 && s.next==i);
        s.digit="4"; assert(finreplies_twice(&d,&k,out,&e)==FINREPLIES_STATUS_OK && mpz_cmp_ui(out,150)==0 && s.next==i+1);
    }
    unsigned long recovered=mpz_get_ui(out); s.digit="184467440737095516170"; mpz_set_ui(out,777);
    status=finreplies_wide(&c,out,&e); rejected(status,e,out,s.digit);
    s.digit="184467440737095516169"; assert(finreplies_wide(&c,out,&e)==FINREPLIES_STATUS_OK && mpz_cmp(out,limit)==0);
    gmp_printf("replies:%lu,%lu,%u,%Zd\n",initial,recovered,s.next,out);
    mpz_clear(limit); mpz_clear(out); return 0;
}
