/* Supply a row's width as the upper bound of a zero-based seat index. */
#include "intervals_wasmtime.h"
#include "bounds_wasmtime.h"
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef wasmtime_component_val_t value;

static value natural(uint32_t n) {
    value v = {.kind = WASMTIME_COMPONENT_LIST};
    wasmtime_component_vallist_new_uninit(&v.of.list, n ? 1 : 0);
    if (n) v.of.list.data[0] = (value){.kind = WASMTIME_COMPONENT_U32, .of.u32 = n};
    return v;
}

static void opened(wasmtime_error_t *error) {
    if (!error) return;
    wasm_name_t text;
    wasmtime_error_message(error, &text);
    fprintf(stderr, "%.*s\n", (int)text.size, text.data);
    wasm_name_delete(&text);
    wasmtime_error_delete(error);
    exit(EXIT_FAILURE);
}

int main(void) {
    intervals_wasmtime *rows = NULL;
    bounds_wasmtime *seats = NULL;
    opened(intervals_wasmtime_open(&rows));
    opened(bounds_wasmtime_open(&seats));

    value range = {.kind = WASMTIME_COMPONENT_RECORD};
    wasmtime_component_valrecord_new_uninit(&range.of.record, 2);
    wasm_name_new(&range.of.record.data[0].name, 2, "lo");
    range.of.record.data[0].val = natural(3);
    wasm_name_new(&range.of.record.data[1].name, 2, "hi");
    range.of.record.data[1].val = natural(10);
    intervals_wasmtime_width_input row = {0};
    intervals_wasmtime_issue order = {0};
    assert(!intervals_wasmtime_width_try_new(rows, &range, &row, &order));
    assert(row.key && !*order.code);
    wasmtime_component_val_delete(&range);

    value width = {0}, number = {0};
    assert(!intervals_wasmtime_width_call(rows, row, &width));
    /* A token from one contract cannot authorize a call to another. */
    bounds_wasmtime_seat_input wrong = {.key = row.key};
    wasmtime_error_t *error = bounds_wasmtime_seat_call(seats, wrong, &number);
    assert(error);
    wasmtime_error_delete(error);
    assert(!intervals_wasmtime_width_drop(rows, &row));
    intervals_wasmtime_close(rows);

    /* The copied number survives the first session. Seven is not a valid
       zero-based index in a row of seven seats. Six is. */
    bounds_wasmtime_seat_input seat = {0};
    bounds_wasmtime_issue issue = {0};
    assert(!bounds_wasmtime_seat_try_new(seats, &width, &width, &seat, &issue));
    assert(!seat.key && issue.argument == 1 && !strcmp(issue.code, "validation.fin"));
    assert(!strcmp(issue.parameters, "{\"boundArgument\":0}"));
    value last = natural(6);
    assert(!bounds_wasmtime_seat_try_new(seats, &width, &last, &seat, &issue));
    assert(seat.key && !*issue.code);
    wasmtime_component_val_delete(&last);
    wasmtime_component_val_delete(&width);
    assert(!bounds_wasmtime_seat_call(seats, seat, &number));
    assert(!bounds_wasmtime_seat_drop(seats, &seat));
    bounds_wasmtime_close(seats);
    assert(number.kind == WASMTIME_COMPONENT_LIST && number.of.list.size == 1);
    assert(number.of.list.data[0].kind == WASMTIME_COMPONENT_U32);
    printf("Seat %u\n", number.of.list.data[0].of.u32);
    wasmtime_component_val_delete(&number);
    return 0;
}
