#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "callables.h"

struct state { unsigned seen; int fail; };
static void check(int ok) { if (!ok) abort(); }
static callables_status observe(void *opaque, uint8_t value, callables_error *error)
{
    struct state *state = opaque;
    check(value == 0);
    ++state->seen;
    if (!state->fail) return CALLABLES_STATUS_OK;
    *error = (callables_error){CALLABLES_ERROR_INVALID_ARGUMENT, "unit felt wrong", 15};
    return CALLABLES_STATUS_DECLARED_ERROR;
}
int main(void)
{
    struct state state = {0};
    callables_error error = {0};
    callables_callback931987aafb5308e9a820 callback = {observe, &state};
    check(callables_call_unit(0, &callback, &error) == CALLABLES_STATUS_OK);
    check(callables_twice_unit(0, &callback, &error) == CALLABLES_STATUS_OK);
    check(state.seen == 3);
    check(callables_call_unit(1, &callback, &error) == CALLABLES_STATUS_INVALID_ARGUMENT);
    check(callables_call_unit(UINT8_MAX, &callback, &error) == CALLABLES_STATUS_INVALID_ARGUMENT);
    check(callables_call_unit(0, NULL, &error) == CALLABLES_STATUS_INVALID_ARGUMENT);
    check(state.seen == 3);
    state.fail = 1;
    check(callables_twice_unit(0, &callback, &error) == CALLABLES_STATUS_DECLARED_ERROR);
    check(error.code == CALLABLES_ERROR_INVALID_ARGUMENT && error.message_length == 15);
    check(memcmp(error.message, "unit felt wrong", 15) == 0 && state.seen == 4);
    state.fail = 0;
    check(callables_call_unit(0, &callback, &error) == CALLABLES_STATUS_OK && state.seen == 5);
    puts("c: canonical zero x5; nonzero and null rejected; declared error; recovered");
}
