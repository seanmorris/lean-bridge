#include <parties.h>
#include <assert.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    parties_guests_input one = {0};
    parties_rows_input many = {0};
    parties_issue issue = {0};
    parties_error error = {0};
    uint32_t guests = 99;
    assert(parties_guests_try_new(0, &one, &issue, &error) == PARTIES_STATUS_INVALID_ARGUMENT);
    assert(!one.key && !one.nonce && !strcmp(issue.code, "validation.rejected"));
    assert(!strcmp(issue.path, "[]") && !strcmp(issue.parameters, "{}"));
    assert(parties_guests_try_new(4, &one, &issue, &error) == PARTIES_STATUS_OK);
    assert(!issue.code[0] && !issue.path[0] && !issue.parameters[0]);
    assert(parties_guests_try_new(5, &one, NULL, NULL) == PARTIES_STATUS_INVALID_ARGUMENT);
    parties_guests_input forged = {one.key, one.nonce ^ 1};
    assert(parties_guests_call(forged, &guests, NULL) == PARTIES_STATUS_INVALID_ARGUMENT && guests == 99);
    assert(parties_guests_drop(&forged) == PARTIES_STATUS_INVALID_ARGUMENT);
    assert(parties_guests_call(one, &guests, NULL) == PARTIES_STATUS_OK && guests == 3);
    assert(parties_guests(0, &guests, &error) == PARTIES_STATUS_INVALID_ARGUMENT && guests == 3);
    assert(parties_guests(2, &guests, NULL) == PARTIES_STATUS_OK && guests == 1);

    uint32_t values[] = {2, 4, 0};
    parties_array_uint32_span rows[] = {{.data = values, .length = 1}, {.data = values, .length = 3}};
    parties_array_array_uint32_span input = {.data = rows, .length = 2}, output = {0};
    assert(parties_rows_try_new(&input, &many, &issue, &error) == PARTIES_STATUS_INVALID_ARGUMENT);
    assert(!many.key && !many.nonce && !strcmp(issue.code, "validation.rejected"));
    assert(!issue.argument && !strcmp(issue.path, "[1,2]"));
    rows[1].length = SIZE_MAX;
    assert(parties_rows_try_new(&input, &many, &issue, &error) == PARTIES_STATUS_INVALID_ARGUMENT);
    assert(!issue.code[0] && !many.key && !many.nonce);
    rows[1].length = 3;
    values[2] = 6;
    assert(parties_rows_try_new(&input, &many, &issue, &error) == PARTIES_STATUS_OK);
    memset(values, 0, sizeof values);
    memset(rows, 0, sizeof rows);
    for (int i = 0; i < 2; ++i) {
        assert(parties_rows_call(many, &output, &error) == PARTIES_STATUS_OK);
        assert(output.length == 2 && output.data[1].length == 3);
        assert(output.data[0].data[0] == 1 && output.data[1].data[2] == 5);
        parties_array_array_uint32_span_clear(&output);
    }
    parties_rows_input wrong = {one.key, one.nonce};
    assert(parties_rows_call(wrong, &output, NULL) == PARTIES_STATUS_INVALID_ARGUMENT);
    pid_t pid = fork();
    assert(pid >= 0);
    if (!pid) _exit(parties_rows_drop(&many) == PARTIES_STATUS_INVALID_ARGUMENT ? 0 : 1);
    int status;
    assert(waitpid(pid, &status, 0) == pid && WIFEXITED(status) && !WEXITSTATUS(status));
    assert(parties_rows_drop(&many) == PARTIES_STATUS_OK && !many.key && !many.nonce);
    parties_guests_input stale = one;
    assert(parties_guests_drop(&one) == PARTIES_STATUS_OK);
    assert(parties_guests_try_new(7, &one, NULL, NULL) == PARTIES_STATUS_OK);
    assert(parties_guests_call(stale, &guests, NULL) == PARTIES_STATUS_INVALID_ARGUMENT);
    assert(parties_guests_drop(&stale) == PARTIES_STATUS_INVALID_ARGUMENT);
    assert(parties_guests_drop(&one) == PARTIES_STATUS_OK);
    return 0;
}
