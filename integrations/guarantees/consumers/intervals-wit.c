#include "intervals_wasmtime.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef wasmtime_component_val_t value;

static value list(size_t count) {
    value v = {.kind = WASMTIME_COMPONENT_LIST};
    wasmtime_component_vallist_new_uninit(&v.of.list, count);
    return v;
}

static value natural(uint32_t x) {
    value v = list(x ? 1 : 0);
    if (x) v.of.list.data[0] = (value){.kind = WASMTIME_COMPONENT_U32, .of.u32 = x};
    return v;
}

static value interval(uint32_t lo, uint32_t hi) {
    value v = {.kind = WASMTIME_COMPONENT_RECORD};
    wasmtime_component_valrecord_new_uninit(&v.of.record, 2);
    wasm_name_new(&v.of.record.data[0].name, 2, "lo");
    v.of.record.data[0].val = natural(lo);
    wasm_name_new(&v.of.record.data[1].name, 2, "hi");
    v.of.record.data[1].val = natural(hi);
    return v;
}

static void refused(intervals_wasmtime *session, const char *name, value input, const char *reason) {
    value out = {.kind = WASMTIME_COMPONENT_U32, .of.u32 = 73};
    wasmtime_error_t *error = intervals_wasmtime_call(session, name, &input, 1, &out);
    assert(error);
    wasm_name_t message;
    wasmtime_error_message(error, &message);
    size_t n = strlen(reason), i = 0;
    while (i + n <= message.size && memcmp(message.data + i, reason, n)) ++i;
    assert(i + n <= message.size);
    assert(out.kind == WASMTIME_COMPONENT_U32 && out.of.u32 == 73);
    wasm_name_delete(&message);
    wasmtime_error_delete(error);
    wasmtime_component_val_delete(&input);
}

int main(void) {
    intervals_wasmtime *session = NULL;
    assert(!intervals_wasmtime_open(&session));
    refused(session, "width", natural(7), "invalid WIT input");
    refused(session, "width", interval(10, 3), "was rejected by Intervals.make");

    value rows = list(2);
    rows.of.list.data[0] = list(0);
    rows.of.list.data[1] = list(1);
    rows.of.list.data[1].of.list.data[0] = interval(10, 3);
    refused(session, "widths", rows, "[1][0] was rejected by Intervals.make");

    value equal = interval(0, 0), out;
    assert(!intervals_wasmtime_call(session, "width", &equal, 1, &out));
    assert(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 0);
    wasmtime_component_val_delete(&equal);
    wasmtime_component_val_delete(&out);

    value input = interval(3, 10);
    assert(!intervals_wasmtime_call(session, "width", &input, 1, &out));
    wasmtime_component_val_delete(&input);
    intervals_wasmtime_close(session);
    assert(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 1);
    assert(out.of.list.data[0].kind == WASMTIME_COMPONENT_U32 && out.of.list.data[0].of.u32 == 7);
    wasmtime_component_val_delete(&out);
    puts("intervals-wit:5");
    return 0;
}
