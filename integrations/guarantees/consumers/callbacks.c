/* Only public names. No compiler type hashes or internal callback symbols. */
#include <callbacksubtypes.h>
#include <assert.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <string.h>

typedef callbacksubtypes_make_closure_result_t Closure;
typedef callbacksubtypes_make_container_closure_result_argument0_t Options;
typedef callbacksubtypes_make_container_closure_result_argument0_element_t Option;

static int calls;
static callbacksubtypes_status reply(void *context, mpz_srcptr input,
        mpz_ptr out, callbacksubtypes_error *error) {
    ++calls;
    assert(mpz_cmp_ui(input, 1) == 0);
    /* A nested rejected call must not become the outer call's diagnostic. */
    Closure *nested = NULL;
    assert(callbacksubtypes_make_closure(input, &nested, error) == 0);
    callbacksubtypes_issue inner = {0};
    mpz_set_ui(out, 0);
    assert(callbacksubtypes_make_closure_result_call_checked(nested, out, out, &inner, error)
        == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT);
    assert(strcmp(inner.code, "validation.closure.argument") == 0);
    callbacksubtypes_make_closure_result_dispose(&nested);
    mpz_set_ui(out, *(unsigned *)context);
    return CALLBACKSUBTYPES_STATUS_OK;
}

int main(void) {
    callbacksubtypes_issue issue = {0};
    callbacksubtypes_error error = {0};
    mpz_t recovery, out;
    mpz_init_set_ui(recovery, 0);
    mpz_init_set_ui(out, 99);
    unsigned answer = 0;
    callbacksubtypes_call_host_argument0_t host = {reply, &answer, recovery};
    assert(callbacksubtypes_call_host_check(&host, &issue, &error)
        == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT);
    assert(!calls && !issue.argument && !strcmp(issue.code, "validation.callback.recovery"));
    assert(!strcmp(issue.path, "[\"recovery\"]"));
    assert(callbacksubtypes_call_host_checked(&host, out, &issue, &error)
        == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT);
    assert(!calls && !strcmp(issue.code, "validation.callback.recovery"));
    mpz_set_ui(recovery, 1);
    assert(!callbacksubtypes_call_host_check(&host, &issue, &error));
    assert(!calls && !*issue.code);
    assert(callbacksubtypes_call_host_checked(&host, out, &issue, &error)
        == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT);
    assert(calls == 1 && !strcmp(issue.code, "validation.callback.result"));
    assert(!strcmp(issue.path, "[\"result\"]") && mpz_cmp_ui(out, 99) == 0);
    answer = 2;
    assert(!callbacksubtypes_call_host_checked(&host, out, &issue, &error));
    assert(calls == 2 && !*issue.code && mpz_cmp_ui(out, 2) == 0);
    assert(!callbacksubtypes_call_host(&host, out, &error));
    assert(calls == 3);

    callbacksubtypes_make_container_closure_result_t *check = NULL;
    assert(!callbacksubtypes_make_container_closure(recovery, &check, &error));
    Options list = {0};
    Option items[2], result;
    callbacksubtypes_make_container_closure_result_argument0_element_t_init(&result);
    for (unsigned i = 0; i < 2; ++i) {
        callbacksubtypes_make_container_closure_result_argument0_element_t_init(&items[i]);
        items[i].has_value = 1;
        mpz_set_ui(items[i].value, 1 - i);
    }
    list.data = items;
    list.length = 2;
    assert(callbacksubtypes_make_container_closure_result_call_checked(
        check, &list, &result, &issue, &error) == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT);
    assert(!issue.argument && !strcmp(issue.code, "validation.closure.argument"));
    assert(!strcmp(issue.path, "[1,\"value\"]"));
    mpz_set_ui(items[1].value, 3);
    assert(!callbacksubtypes_make_container_closure_result_call_checked(
        check, &list, &result, &issue, &error));
    assert(!*issue.code && !result.has_value);

    callbacksubtypes_make_container_closure_result_t *expired = check;
    callbacksubtypes_make_container_closure_result_dispose(&check);
    assert(!check);
    assert(callbacksubtypes_make_container_closure_result_call_checked(
        expired, &list, &result, &issue, &error) != 0 && !*issue.code);
    callbacksubtypes_make_container_closure_result_dispose(&expired);
    Closure *bogus = (Closure *)(uintptr_t)1;
    assert(callbacksubtypes_make_closure_result_call_checked(bogus, recovery, out, &issue, &error)
        != 0 && !*issue.code);
    callbacksubtypes_make_closure_result_dispose(&bogus);
    assert(!bogus);
    callbacksubtypes_make_mixed_closure_result_t *mixed = NULL;
    assert(!callbacksubtypes_make_mixed_closure(recovery, &mixed, &error));
    mpz_set_ui(recovery, 0);
    assert(callbacksubtypes_make_mixed_closure_result_call_checked(mixed, recovery, recovery,
        out, &issue, &error) == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT);
    assert(issue.argument == 1 && !strcmp(issue.path, "[]"));
    pid_t child = fork();
    assert(child >= 0);
    if (!child) {
        alarm(3);
        callbacksubtypes_status status = callbacksubtypes_make_mixed_closure_result_call_checked(
            mixed, recovery, recovery, out, &issue, &error);
        callbacksubtypes_make_mixed_closure_result_dispose(&mixed);
        _exit(status == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT && !mixed && !*issue.code ? 0 : 1);
    }
    int exit_status = 0;
    assert(waitpid(child, &exit_status, 0) == child);
    assert(WIFEXITED(exit_status) && WEXITSTATUS(exit_status) == 0);
    mpz_set_ui(recovery, 3);
    assert(!callbacksubtypes_make_mixed_closure_result_call(mixed, recovery, recovery, out, &error));
    assert(mpz_cmp_ui(out, 3) == 0);
    callbacksubtypes_make_mixed_closure_result_dispose(&mixed);
    callbacksubtypes_make_container_closure_result_argument0_element_t_clear(&result);
    for (unsigned i = 0; i < 2; ++i)
        callbacksubtypes_make_container_closure_result_argument0_element_t_clear(&items[i]);
    mpz_clears(recovery, out, NULL);
    puts("Callback checks passed");
    return 0;
}
