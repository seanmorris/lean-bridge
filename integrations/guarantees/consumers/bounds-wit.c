#include "bounds_wasmtime.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef wasmtime_component_val_t value;
static unsigned checks;
#define CHECK(condition) do { assert(condition); ++checks; } while (0)

static value natural(uint32_t n) {
    value v = {.kind = WASMTIME_COMPONENT_LIST};
    wasmtime_component_vallist_new_uninit(&v.of.list, n ? 1 : 0);
    if (n) v.of.list.data[0] = (value){.kind = WASMTIME_COMPONENT_U32, .of.u32 = n};
    return v;
}

static void rejected(bounds_wasmtime_issue issue, size_t argument, const char *parameters) {
    CHECK(issue.argument == argument);
    CHECK(!strcmp(issue.code, "validation.fin"));
    CHECK(!strcmp(issue.path, "[]"));
    CHECK(!strcmp(issue.parameters, parameters));
}

int main(void) {
    bounds_wasmtime *s = NULL;
    CHECK(!bounds_wasmtime_open(&s));
    bounds_wasmtime_issue issue = {0};
    bounds_wasmtime_day_input day = {0};
    value weekday = natural(7), out;
    CHECK(!bounds_wasmtime_day_try_new(s, &weekday, &day, &issue) && !day.key);
    rejected(issue, 0, "{\"bound\":\"7\"}");
    weekday.of.list.data[0].of.u32 = 6;
    CHECK(!bounds_wasmtime_day_try_new(s, &weekday, &day, &issue) && day.key && !*issue.code);
    wasmtime_component_val_delete(&weekday);
    CHECK(!bounds_wasmtime_day_call(s, day, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 1 && out.of.list.data[0].of.u32 == 7);
    wasmtime_component_val_delete(&out);
    CHECK(!bounds_wasmtime_day_drop(s, &day));

    bounds_wasmtime_ticket_input ticket = {0};
    value args[] = {natural(100), natural(3), natural(3)};
    CHECK(!bounds_wasmtime_ticket_try_new(s, args, args + 1, args + 2, &ticket, &issue) && !ticket.key);
    rejected(issue, 2, "{\"boundArgument\":1}");
    wasmtime_error_t *err = bounds_wasmtime_call(s, "ticket", args, 3, &out);
    CHECK(err);
    wasmtime_error_delete(err);
    args[2].of.list.data[0].of.u32 = 2;
    CHECK(!bounds_wasmtime_call(s, "ticket", args, 3, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 1 && out.of.list.data[0].of.u32 == 102);
    wasmtime_component_val_delete(&out);
    for (int i = 0; i < 3; ++i) wasmtime_component_val_delete(&args[i]);

    bounds_wasmtime_seat_input seat = {0};
    value empty = natural(0);
    CHECK(!bounds_wasmtime_seat_try_new(s, &empty, &empty, &seat, &issue) && !seat.key);
    rejected(issue, 1, "{\"boundArgument\":0}");
    wasmtime_component_val_delete(&empty);

    /* Test a 2^2048 bound and the last valid index without narrowing to a host integer. */
    value count = {.kind = WASMTIME_COMPONENT_LIST}, index = {.kind = WASMTIME_COMPONENT_LIST};
    wasmtime_component_vallist_new_uninit(&count.of.list, 65);
    wasmtime_component_vallist_new_uninit(&index.of.list, 64);
    for (int i = 0; i < 65; ++i) {
        count.of.list.data[i] = (value){.kind = WASMTIME_COMPONENT_U32, .of.u32 = i == 64};
        if (i < 64) index.of.list.data[i] = (value){.kind = WASMTIME_COMPONENT_U32, .of.u32 = UINT32_MAX};
    }
    CHECK(!bounds_wasmtime_seat_try_new(s, &count, &count, &seat, &issue) && !seat.key);
    rejected(issue, 1, "{\"boundArgument\":0}");
    CHECK(!bounds_wasmtime_seat_try_new(s, &count, &index, &seat, &issue) && seat.key);
    wasmtime_component_val_delete(&count);
    wasmtime_component_val_delete(&index);
    CHECK(!bounds_wasmtime_seat_call(s, seat, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 65);
    for (int i = 0; i < 65; ++i)
        CHECK(out.of.list.data[i].kind == WASMTIME_COMPONENT_U32 && out.of.list.data[i].of.u32 == (uint32_t)(i == 64));
    wasmtime_component_val_delete(&out);
    CHECK(!bounds_wasmtime_seat_drop(s, &seat));
    bounds_wasmtime_close(s);
    printf("bounds-wit:%u\n", checks);
    return 0;
}
