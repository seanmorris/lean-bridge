/* Only the installed Wasmtime C API and the resource names in its public WIT. */
#include "finreplies_wasmtime.h"
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
typedef wasmtime_component_val_t val;
typedef finreplies_wasmtime_value slot;
typedef finreplies_wasmtime_function handle;
enum mode { echo, none, last, invalid, wide_last, wide_invalid };
struct host { enum mode mode; unsigned entries, drops; };

static void ok(wasmtime_error_t *e) {
    if (!e) return;
    wasm_name_t message; wasmtime_error_message(e,&message);
    fprintf(stderr,"%.*s\n",(int)message.size,message.data);
    wasm_name_delete(&message); wasmtime_error_delete(e); assert(0);
}
static void drop(void *data) { ++((struct host *)data)->drops; }
static wasmtime_error_t *reply(void *data, const val *args, size_t argc, val *out) {
    struct host *s=data; ++s->entries;
    assert(argc==1 && args[0].kind==WASMTIME_COMPONENT_LIST && args[0].of.list.size<=1);
    uint32_t n=0;
    if (args[0].of.list.size) { assert(args[0].of.list.data[0].kind==WASMTIME_COMPONENT_U32); n=args[0].of.list.data[0].of.u32; }
    *out=(val){.kind=WASMTIME_COMPONENT_OPTION};
    if (s->mode==none) return NULL;
    uint32_t limbs[3]={n,0,0}; size_t size;
    if (s->mode==wide_last || s->mode==wide_invalid) { limbs[0]=s->mode==wide_last?9:10; limbs[2]=10; size=3; }
    else {
        if (s->mode==last) limbs[0]=4;
        if (s->mode==invalid) limbs[0]=(n==2?5:0);
        size=limbs[0]?1:0;
    }
    val v={.kind=WASMTIME_COMPONENT_LIST}; wasmtime_component_vallist_new_uninit(&v.of.list,size);
    for (size_t i=0;i<size;++i) v.of.list.data[i]=(val){.kind=WASMTIME_COMPONENT_U32,.of.u32=limbs[i]};
    out->of.option=wasmtime_component_val_new(&v); return NULL;
}
static handle bind(finreplies_wasmtime *s, const char *signature, struct host *host) {
    handle h=0; ok(finreplies_wasmtime_callback_create(s,signature,reply,host,drop,&h)); assert(h); return h;
}
static slot call(finreplies_wasmtime *s, const char *name, handle h) {
    const slot arg={.function=h}; slot out={0};
    ok(finreplies_wasmtime_invoke(s,name,&arg,1,&out)); assert(!out.function && out.value.kind==WASMTIME_COMPONENT_LIST); return out;
}
static uint32_t small(finreplies_wasmtime *s, const char *name, handle h) {
    slot out=call(s,name,h); assert(out.value.of.list.size==1 && out.value.of.list.data[0].kind==WASMTIME_COMPONENT_U32);
    uint32_t n=out.value.of.list.data[0].of.u32; wasmtime_component_val_delete(&out.value); return n;
}
static void rejected(finreplies_wasmtime *s, const char *name, handle h, const char *why) {
    const slot arg={.function=h}; slot out={.value={.kind=WASMTIME_COMPONENT_U32,.of.u32=777}};
    wasmtime_error_t *e=finreplies_wasmtime_invoke(s,name,&arg,1,&out);
    assert(e && !out.function && out.value.kind==WASMTIME_COMPONENT_U32 && out.value.of.u32==777);
    wasm_name_t msg; wasmtime_error_message(e,&msg);
    size_t i=0,len=strlen(why); while (i+len<=msg.size && memcmp(msg.data+i,why,len)!=0) ++i;
    if (i+len>msg.size) fprintf(stderr,"%.*s\n",(int)msg.size,msg.data);
    assert(i+len<=msg.size); wasm_name_delete(&msg); wasmtime_error_delete(e);
}
int main(void) {
    finreplies_wasmtime *s=NULL; ok(finreplies_wasmtime_open(&s));
    struct host a={.mode=echo},b={.mode=none},c={.mode=wide_invalid};
    handle digit=bind(s,"function-76e8f56bb057ea364f61703f",&a);
    handle empty=bind(s,"function-a87d18e9d3a373d2a261d04b",&b);
    handle big=bind(s,"function-7d96122e9343e05faca7c311",&c);
    uint32_t initial=small(s,"maybe",digit); assert(initial==100 && a.entries==4);
    a.mode=none; assert(small(s,"maybe",digit)==28);
    a.mode=invalid; a.entries=0; rejected(s,"maybe",digit,"is not below its Fin 5 bound"); assert(a.entries==3);
    a.mode=last; uint32_t recovered=small(s,"maybe",digit); assert(recovered==200 && a.entries==7);
    assert(small(s,"none0",empty)==11); b.mode=invalid; rejected(s,"none0",empty,"is not below its Fin 0 bound");
    b.mode=none; assert(small(s,"none0",empty)==11 && b.entries==3);
    rejected(s,"wide",big,"is not below its Fin 184467440737095516170 bound"); c.mode=wide_last;
    slot wide=call(s,"wide",big); assert(wide.value.of.list.size==3 && c.entries==2);
    const val *limbs=wide.value.of.list.data;
    for(size_t i=0;i<3;++i) assert(limbs[i].kind==WASMTIME_COMPONENT_U32 && limbs[i].of.u32==(i==1?0u:10u));
    printf("replies:%u,%u,%u,%u,%u\n",(unsigned)initial,(unsigned)recovered,(unsigned)limbs[0].of.u32,(unsigned)limbs[1].of.u32,(unsigned)limbs[2].of.u32);
    wasmtime_component_val_delete(&wide.value);
    ok(finreplies_wasmtime_function_close(s,&digit)); ok(finreplies_wasmtime_function_close(s,&empty)); ok(finreplies_wasmtime_function_close(s,&big));
    assert(!digit && !empty && !big && a.drops==1 && b.drops==1 && c.drops==1);
    finreplies_wasmtime_close(s); return 0;
}
