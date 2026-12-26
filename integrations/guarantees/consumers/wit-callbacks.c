/* Included by wit-callbacks.mjs after the ordinary client's callback helpers. */
typedef callbacksubtypes_wasmtime_issue issue_t;
typedef callbacksubtypes_wasmtime session_t;

static void expect_issue(const issue_t *issue, unsigned argument, const char *code, const char *path) {
  check(issue->argument == argument && !strcmp(issue->code, code) && !strcmp(issue->path, path),
        "expected a structured rejection with the exact argument and path");
}

typedef struct {
  session_t *session;
  function_t closure;
  unsigned calls;
  bool reject;
  uint32_t reply;
} nested_t;

static wasmtime_error_t *nested(void *data, const nat_t *input, nat_t *out) {
  nested_t *state = data;
  ++state->calls;
  issue_t inner = {0};
  nat_t zero = {0}, result = {0};
  wasmtime_error_t *error = callbacksubtypes_wasmtime_make_closure_call_checked(
    state->session, state->closure, state->reject ? &zero : input, &result, &inner);
  if (state->reject) {
    assert(error);
    wasmtime_error_delete(error);
    expect_issue(&inner, 0, "validation.closure.argument", "[]");
  } else {
    ok(error);
    check(equal(&result, 1) && !*inner.code, "nested call succeeds");
  }
  callbacksubtypes_scalar_nat_t_clear(&result);
  state->reply = 3;
  *out = natural(&state->reply);
  return NULL;
}

static void checked_callbacks(session_t *session) {
  uint32_t limb = 1;
  nat_t one = natural(&limb), zero = {0}, out = {0};
  state_t state = {0};
  issue_t issue = {0};
  function_t bad = 0, host = 0;
  ok(callbacksubtypes_wasmtime_call_host_callback0_create(
    session, scalar_callback, &state, release, &zero, &bad));
  rejected(callbacksubtypes_wasmtime_value_call_host_check(session, bad, &issue), "recovery");
  expect_issue(&issue, 0, "validation.callback.recovery", "[\"recovery\"]");
  rejected(callbacksubtypes_wasmtime_value_call_host_checked(session, bad, &out, &issue), "recovery");
  expect_issue(&issue, 0, "validation.callback.recovery", "[\"recovery\"]");
  check(!state.calls && !out._bridge_owner, "invalid recovery never enters the callback");
  ok(callbacksubtypes_wasmtime_function_close(session, &bad));
  ok(callbacksubtypes_wasmtime_call_host_callback0_create(
    session, scalar_callback, &state, release, &one, &host));
  ok(callbacksubtypes_wasmtime_value_call_host_check(session, host, &issue));
  check(!state.calls && !*issue.code && !*issue.path, "preflight clears the issue without calling");
  state.behavior = ZERO;
  rejected(callbacksubtypes_wasmtime_value_call_host_checked(session, host, &out, &issue), "constructor");
  expect_issue(&issue, 0, "validation.callback.result", "[\"result\"]");
  check(state.calls == 1 && !out._bridge_owner, "reject reply once");
  state.behavior = FAIL;
  rejected(callbacksubtypes_wasmtime_value_call_host_checked(session, host, &out, &issue),
           "callback subtype sentinel");
  check(state.calls == 2 && !*issue.code && !*issue.path, "application error, not a rejection");
  state.behavior = INCREMENT;
  ok(callbacksubtypes_wasmtime_value_call_host_checked(session, host, &out, &issue));
  check(state.calls == 3 && equal(&out, 2) && !*issue.code, "recover after host failure");
  callbacksubtypes_scalar_nat_t_clear(&out);
  session_t *other = NULL;
  ok(callbacksubtypes_wasmtime_open(&other));
  rejected(callbacksubtypes_wasmtime_value_call_host_check(other, host, &issue), "foreign");
  check(!*issue.code && state.calls == 3, "foreign token is not a validation error");
  use_host(session, host);
  check(state.calls == 4, "the guide snippet calls the host once");
  function_t expired = host;
  ok(callbacksubtypes_wasmtime_function_close(session, &host));
  rejected(callbacksubtypes_wasmtime_value_call_host_checked(session, expired, &out, &issue), "Expired");
  check(!*issue.code && !host && state.releases == 2, "release once for each registration");

  function_t mixed = 0;
  ok(callbacksubtypes_wasmtime_value_make_mixed_closure(session, &zero, &mixed));
  rejected(callbacksubtypes_wasmtime_value_call_host_check(session, mixed, &issue), "incompatible");
  check(!*issue.code, "wrong callable signature");
  rejected(callbacksubtypes_wasmtime_make_mixed_closure_call_checked(
    session, mixed, &one, &zero, &out, &issue), "closure");
  expect_issue(&issue, 1, "validation.closure.argument", "[]");
  ok(callbacksubtypes_wasmtime_make_mixed_closure_call_checked(
    session, mixed, &one, &one, &out, &issue));
  check(!*issue.code && equal(&out, 1), "mixed closure recovers");
  callbacksubtypes_scalar_nat_t_clear(&out);
  ok(callbacksubtypes_wasmtime_function_close(session, &mixed));

  function_t container = 0;
  ok(callbacksubtypes_wasmtime_value_make_container_closure(session, &one, &container));
  typedef callbacksubtypes_make_container_closure_result_argument0_t list_t;
  typedef callbacksubtypes_make_container_closure_result_argument0_element_t option_t;
  option_t items[] = {{.has_value = 1, .value = one}, {.has_value = 1, .value = zero}};
  list_t values = {.data = items, .length = 2};
  option_t result = {0};
  rejected(callbacksubtypes_wasmtime_make_container_closure_call_checked(
    session, container, &values, &result, &issue), "closure");
  expect_issue(&issue, 0, "validation.closure.argument", "[1,\"value\"]");
  items[1].value = one;
  ok(callbacksubtypes_wasmtime_make_container_closure_call_checked(
    session, container, &values, &result, &issue));
  check(!*issue.code && !result.has_value, "nested validation recovers");
  callbacksubtypes_make_container_closure_result_argument0_element_t_clear(&result);
  ok(callbacksubtypes_wasmtime_function_close(session, &container));

  nested_t inner = {.session = other, .reject = true};
  ok(callbacksubtypes_wasmtime_value_make_closure(other, &one, &inner.closure));
  ok(callbacksubtypes_wasmtime_call_host_callback0_create(session, nested, &inner, NULL, &one, &host));
  ok(callbacksubtypes_wasmtime_value_call_host_checked(session, host, &out, &issue));
  check(!*issue.code && equal(&out, 3) && inner.calls == 1, "other session rejection remains local");
  callbacksubtypes_scalar_nat_t_clear(&out);
  ok(callbacksubtypes_wasmtime_function_close(other, &inner.closure));
  callbacksubtypes_wasmtime_close(other);
  inner.session = session;
  inner.reject = false;
  ok(callbacksubtypes_wasmtime_value_make_closure(session, &one, &inner.closure));
  ok(callbacksubtypes_wasmtime_value_call_host_checked(session, host, &out, &issue));
  check(!*issue.code && equal(&out, 3) && inner.calls == 2, "same session reentry");
  callbacksubtypes_scalar_nat_t_clear(&out);
  inner.reject = true;
  rejected(callbacksubtypes_wasmtime_value_call_host_checked(session, host, &out, &issue), "closure");
  check(!*issue.code && !out._bridge_owner && inner.calls == 3, "failure unwinds without mislabeling");
  inner.reject = false;
  ok(callbacksubtypes_wasmtime_value_call_host_checked(session, host, &out, &issue));
  check(!*issue.code && equal(&out, 3) && inner.calls == 4, "recover after reentry failure");
  callbacksubtypes_scalar_nat_t_clear(&out);
  ok(callbacksubtypes_wasmtime_function_close(session, &inner.closure));
  ok(callbacksubtypes_wasmtime_function_close(session, &host));

  function_t handles[1024] = {0};
  state_t many = {0};
  for (unsigned i = 0; i < 1024; ++i)
    ok(callbacksubtypes_wasmtime_call_host_callback0_create(
      session, scalar_callback, &many, release, &one, &handles[i]));
  rejected(callbacksubtypes_wasmtime_call_host_callback0_create(
    session, scalar_callback, &many, release, &one, &host), "capacity");
  check(!host && !many.calls && !many.releases, "registration failure leaves ownership with caller");
  for (unsigned i = 0; i < 1024; ++i) ok(callbacksubtypes_wasmtime_function_close(session, &handles[i]));
  check(many.releases == 1024, "all accepted callbacks released exactly once");
}
