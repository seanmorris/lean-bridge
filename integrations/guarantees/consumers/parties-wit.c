#include "parties_wasmtime.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef wasmtime_component_val_t value;
static unsigned checks;
#define CHECK(condition) do { assert(condition); ++checks; } while (0)

static value group(uint32_t size) {
    return (value){.kind = WASMTIME_COMPONENT_U32, .of.u32 = size};
}

static value list(size_t n) {
    value v = {.kind = WASMTIME_COMPONENT_LIST};
    wasmtime_component_vallist_new_uninit(&v.of.list, n);
    return v;
}

int main(void) {
    parties_wasmtime *s = NULL;
    CHECK(!parties_wasmtime_open(&s));
    parties_wasmtime_issue issue = {0};
    parties_wasmtime_guests_input guests = {0};
    value empty = group(0), four = group(4), out;
    CHECK(!parties_wasmtime_guests_try_new(s, &empty, &guests, &issue) && !guests.key);
    CHECK(!strcmp(issue.code, "validation.rejected") && issue.argument == 0);
    CHECK(!strcmp(issue.path, "[]") && !strcmp(issue.parameters, "{}"));
    CHECK(!parties_wasmtime_guests_try_new(s, &four, &guests, &issue) && guests.key && !*issue.code);
    CHECK(!parties_wasmtime_guests_call(s, guests, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_U32 && out.of.u32 == 3);
    wasmtime_component_val_delete(&out);
    CHECK(!parties_wasmtime_guests_drop(s, &guests));

    /* The second constructor adds the guide. Don't normalize the saved copy twice. */
    parties_wasmtime_total_input total = {0};
    value max = group(UINT32_MAX);
    CHECK(!parties_wasmtime_total_try_new(s, &max, &total, &issue) && !total.key);
    CHECK(!strcmp(issue.code, "validation.rejected"));
    CHECK(!parties_wasmtime_total_try_new(s, &four, &total, &issue) && total.key);
    for (int i = 0; i < 2; ++i) {
        CHECK(!parties_wasmtime_total_call(s, total, &out));
        CHECK(out.kind == WASMTIME_COMPONENT_U32 && out.of.u32 == 5);
        wasmtime_component_val_delete(&out);
    }
    CHECK(!parties_wasmtime_total_drop(s, &total));

    parties_wasmtime_rows_input rows = {0};
    value bookings = list(1);
    bookings.of.list.data[0] = list(2);
    value *groups = bookings.of.list.data[0].of.list.data;
    groups[0] = four;
    groups[1] = empty;
    CHECK(!parties_wasmtime_rows_try_new(s, &bookings, &rows, &issue) && !rows.key);
    CHECK(!strcmp(issue.path, "[0,1]") && !strcmp(issue.code, "validation.rejected"));
    groups[1] = group(6);
    CHECK(!parties_wasmtime_rows_try_new(s, &bookings, &rows, &issue) && rows.key && !*issue.path);
    wasmtime_component_val_delete(&bookings);
    CHECK(!parties_wasmtime_rows_call(s, rows, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 1);
    const value *row = out.of.list.data;
    CHECK(row->kind == WASMTIME_COMPONENT_LIST && row->of.list.size == 2);
    CHECK(row->of.list.data[0].of.u32 == 3 && row->of.list.data[1].of.u32 == 5);
    wasmtime_component_val_delete(&out);
    CHECK(!parties_wasmtime_rows_drop(s, &rows));
    parties_wasmtime_close(s);
    printf("parties-wit:%u\n", checks);
    return 0;
}
