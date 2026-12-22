#include <intervals.h>
#include <assert.h>
#include <stdio.h>
#include <string.h>
#include <pthread.h>

#define OK(call) assert((call) == INTERVALS_STATUS_OK)
#define REJECT(call) assert((call) == INTERVALS_STATUS_INVALID_ARGUMENT)

static void *wrong_thread(void *ptr) {
    intervals_width_input copy = *(const intervals_width_input *)ptr;
    mpz_t result;
    mpz_init(result);
    REJECT(intervals_width_call(copy, result, NULL));
    REJECT(intervals_width_drop(&copy));
    mpz_clear(result);
    return NULL;
}

int main(void) {
    intervals_interval range;
    intervals_interval_init(&range);
    intervals_error error = {0};
    intervals_issue issue;
    intervals_width_input input = {0};
    mpz_t result;
    mpz_init_set_ui(result, 42);
    mpz_set_ui(range.lo, 10);
    mpz_set_ui(range.hi, 3);
    REJECT(intervals_width(&range, result, &error));
    REJECT(intervals_width_try_new(&range, &input, &issue, &error));
    assert(!strcmp(issue.code, "interval.reversed") && issue.argument == 0);
    assert(!strcmp(issue.path, "[\"hi\"]") && !strcmp(issue.parameters, "{}"));
    REJECT(intervals_width_call(input, result, &error));
    assert(mpz_cmp_ui(result, 42) == 0);
    mpz_set_si(range.lo, -1);
    REJECT(intervals_width_try_new(&range, &input, &issue, &error));
    assert(!issue.code[0]);
    mpz_set_ui(range.lo, 3);
    mpz_set_ui(range.hi, 10);
    OK(intervals_width_try_new(&range, &input, &issue, &error));
    assert(!issue.code[0]);
    REJECT(intervals_width_try_new(&range, &input, &issue, &error));
    mpz_set_ui(range.hi, 1);
    intervals_interval_clear(&range);
    OK(intervals_width_call(input, result, &error));
    assert(mpz_cmp_ui(result, 7) == 0);
    intervals_width_input stale = input, forged = input;
    forged.nonce ^= 1;
    REJECT(intervals_width_call(forged, result, &error));
    REJECT(intervals_width_drop(&forged));
    forged.key = UINT64_MAX;
    REJECT(intervals_width_call(forged, result, &error));
    pthread_t worker;
    assert(!pthread_create(&worker, NULL, wrong_thread, &input));
    assert(!pthread_join(worker, NULL));
    OK(intervals_width_drop(&input));
    REJECT(intervals_width_drop(&input));
    REJECT(intervals_width_call(stale, result, &error));

    intervals_interval items[3];
    for (size_t i = 0; i < 3; i++) {
        intervals_interval_init(&items[i]);
        mpz_set_ui(items[i].lo, 3);
        mpz_set_ui(items[i].hi, i == 0 ? 10 : i == 1 ? 3 : 1);
    }
    intervals_array_lean_intervals_interval_span row[] = {
        {0}, {.data = items, .length = 3}
    };
    intervals_array_array_lean_intervals_interval_span rows = {.data = row, .length = 2};
    intervals_widths_input table = {0};
    intervals_array_array_nat_span widths;
    intervals_array_array_nat_span_init(&widths);
    REJECT(intervals_widths_try_new(&rows, &table, &issue, &error));
    assert(!strcmp(issue.code, "interval.reversed"));
    assert(!strcmp(issue.path, "[1,2,\"hi\"]"));
    mpz_set_ui(items[2].hi, 5);
    OK(intervals_widths_try_new(&rows, &table, NULL, &error));
    for (size_t i = 0; i < 3; i++) intervals_interval_clear(&items[i]);
    REJECT(intervals_width_drop(&stale));
    intervals_width_input wrong_kind;
    memcpy(&wrong_kind, &table, sizeof wrong_kind);
    REJECT(intervals_width_call(wrong_kind, result, &error));
    REJECT(intervals_width_drop(&wrong_kind));
    for (int i = 0; i < 2; ++i) {
        OK(intervals_widths_call(table, &widths, &error));
        assert(widths.length == 2 && widths.data[0].length == 0 && widths.data[1].length == 3);
        assert(mpz_cmp_ui(widths.data[1].data[0], 7) == 0);
        assert(mpz_cmp_ui(widths.data[1].data[1], 0) == 0);
        assert(mpz_cmp_ui(widths.data[1].data[2], 2) == 0);
    }
    OK(intervals_widths_drop(&table));
    assert(!strcmp(issue.path, "[1,2,\"hi\"]"));
    printf("%s %s widths=7,0,2\n", issue.code, issue.path);
    intervals_array_array_nat_span_clear(&widths);
    mpz_clear(result);
    return 0;
}
