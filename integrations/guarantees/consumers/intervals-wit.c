#include "intervals_wasmtime.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef wasmtime_component_val_t value;

static unsigned checks;
#define CHECK(condition) do { assert(condition); ++checks; } while (0)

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
    CHECK(error);
    wasm_name_t message;
    wasmtime_error_message(error, &message);
    size_t n = strlen(reason), i = 0;
    while (i + n <= message.size && memcmp(message.data + i, reason, n)) ++i;
    CHECK(i + n <= message.size);
    CHECK(out.kind == WASMTIME_COMPONENT_U32 && out.of.u32 == 73);
    wasm_name_delete(&message);
    wasmtime_error_delete(error);
    wasmtime_component_val_delete(&input);
}

/* Use the installed component directly, without the session convenience API. */
static value invoke(wasmtime_component_instance_t *instance, wasmtime_context_t *ctx,
                    const char *name, const value *arg) {
    const char api[] = "lean-bridge:intervals/api@1.0.0";
    wasmtime_component_export_index_t *root = wasmtime_component_instance_get_export_index(
        instance, ctx, NULL, api, sizeof api - 1);
    CHECK(root);
    wasmtime_component_export_index_t *index = wasmtime_component_instance_get_export_index(
        instance, ctx, root, name, strlen(name));
    CHECK(index);
    wasmtime_component_func_t fn;
    CHECK(wasmtime_component_instance_get_func(instance, ctx, index, &fn));
    wasmtime_component_export_index_delete(index);
    wasmtime_component_export_index_delete(root);
    value result = {0};
    CHECK(!wasmtime_component_func_call(&fn, ctx, arg, 1, &result, 1));
    return result;
}

static void direct(void) {
    FILE *file = fopen("intervals-1.0.0-wit-wasi/component/intervals.wasm", "rb");
    CHECK(file && !fseek(file, 0, SEEK_END));
    long size = ftell(file);
    CHECK(size > 0);
    rewind(file);
    wasm_byte_vec_t bytes;
    wasm_byte_vec_new_uninitialized(&bytes, (size_t)size);
    CHECK(fread(bytes.data, 1, bytes.size, file) == bytes.size);
    CHECK(!fclose(file));
    wasm_config_t *config = wasm_config_new();
    wasmtime_config_wasm_component_model_set(config, true);
    wasm_engine_t *engine = wasm_engine_new_with_config(config);
    wasmtime_component_t *component = NULL;
    CHECK(!wasmtime_component_new(engine, (const uint8_t *)bytes.data, bytes.size, &component));
    wasm_byte_vec_delete(&bytes);
    wasmtime_component_linker_t *linker = wasmtime_component_linker_new(engine);
    CHECK(!intervals_wasmtime_link(linker));
    wasmtime_store_t *store = wasmtime_store_new(engine, NULL, NULL);
    wasmtime_context_t *ctx = wasmtime_store_context(store);
    wasmtime_component_instance_t instance;
    CHECK(!wasmtime_component_linker_instantiate(linker, ctx, component, &instance));
    wasmtime_component_linker_delete(linker);
    value reversed = interval(9, 1);
    value bad = invoke(&instance, ctx, "try-width", &reversed);
    CHECK(bad.kind == WASMTIME_COMPONENT_RESULT && !bad.of.result.is_ok);
    const value *reason = bad.of.result.val;
    CHECK(reason->kind == WASMTIME_COMPONENT_RECORD && reason->of.record.size == 4);
    const value *code = &reason->of.record.data[1].val;
    CHECK(code->kind == WASMTIME_COMPONENT_STRING && code->of.string.size == 17);
    CHECK(!memcmp(code->of.string.data, "interval.reversed", 17));
    wasmtime_component_val_delete(&bad);
    wasmtime_component_val_delete(&reversed);
    value original = interval(3, 10);
    value ok = invoke(&instance, ctx, "try-width", &original);
    wasmtime_component_val_delete(&original);
    CHECK(ok.kind == WASMTIME_COMPONENT_RESULT && ok.of.result.is_ok);
    const value *owned = ok.of.result.val;
    CHECK(owned->kind == WASMTIME_COMPONENT_RESOURCE);
    CHECK(wasmtime_component_resource_any_owned(owned->of.resource));
    for (int i = 0; i < 2; ++i) {
        value width = invoke(&instance, ctx, "call-width", owned);
        CHECK(width.kind == WASMTIME_COMPONENT_LIST && width.of.list.size == 1);
        CHECK(width.of.list.data[0].of.u32 == 7);
        wasmtime_component_val_delete(&width);
    }
    CHECK(!wasmtime_component_resource_any_drop(ctx, owned->of.resource));
    wasmtime_component_val_delete(&ok);
    wasmtime_store_delete(store);
    wasmtime_component_delete(component);
    wasm_engine_delete(engine);
}

static void failed(wasmtime_error_t *err) {
    CHECK(err);
    wasmtime_error_delete(err);
}

static void ownership(intervals_wasmtime *session, intervals_wasmtime_width_input *saved) {
    intervals_wasmtime *other = NULL;
    CHECK(!intervals_wasmtime_open(&other));
    value out = {.kind = WASMTIME_COMPONENT_U32, .of.u32 = 73};
    intervals_wasmtime_width_input alias = *saved;
    failed(intervals_wasmtime_width_call(other, alias, &out));
    failed(intervals_wasmtime_width_drop(other, &alias));
    CHECK(alias.key == saved->key);
    intervals_wasmtime_close(other);
    intervals_wasmtime_width_input forged = {.key = saved->key ^ 1};
    failed(intervals_wasmtime_width_call(session, forged, &out));
    intervals_wasmtime_widths_input wrong = {.key = saved->key};
    failed(intervals_wasmtime_widths_call(session, wrong, &out));
    intervals_wasmtime_issue issue = {0};
    value replacement = interval(0, 5);
    failed(intervals_wasmtime_width_try_new(session, &replacement, saved, &issue));
    CHECK(!*issue.code && saved->key == alias.key);
    CHECK(!intervals_wasmtime_width_drop(session, saved) && !saved->key);
    CHECK(!intervals_wasmtime_width_drop(session, saved));
    value malformed = natural(1);
    failed(intervals_wasmtime_width_try_new(session, &malformed, saved, &issue));
    CHECK(!*issue.code && !saved->key);
    wasmtime_component_val_delete(&malformed);
    CHECK(!intervals_wasmtime_width_try_new(session, &replacement, saved, &issue));
    wasmtime_component_val_delete(&replacement);
    failed(intervals_wasmtime_width_call(session, alias, &out));
    failed(intervals_wasmtime_width_drop(session, &alias));
    CHECK(out.kind == WASMTIME_COMPONENT_U32 && out.of.u32 == 73);
    CHECK(!intervals_wasmtime_width_call(session, *saved, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 1);
    CHECK(out.of.list.data[0].of.u32 == 5);
    wasmtime_component_val_delete(&out);
    /* Leave the replacement for session close. */
}

int main(void) {
    direct();
    intervals_wasmtime *session = NULL;
    CHECK(!intervals_wasmtime_open(&session));
    intervals_wasmtime_issue issue = {0};
    intervals_wasmtime_width_input saved = {0};
    value original = interval(3, 10);
    CHECK(!intervals_wasmtime_width_try_new(session, &original, &saved, &issue));
    CHECK(saved.key && !*issue.code);
    original.of.record.data[1].val.of.list.data[0].of.u32 = 20;
    wasmtime_component_val_delete(&original);
    refused(session, "width", natural(7), "invalid WIT input");
    refused(session, "width", interval(10, 3), "was rejected by Intervals.make");

    value rows = list(2);
    rows.of.list.data[0] = list(0);
    rows.of.list.data[1] = list(1);
    rows.of.list.data[1].of.list.data[0] = interval(10, 3);
    intervals_wasmtime_widths_input matrix = {0};
    CHECK(!intervals_wasmtime_widths_try_new(session, &rows, &matrix, &issue));
    CHECK(!matrix.key && issue.argument == 0);
    CHECK(!strcmp(issue.code, "interval.reversed"));
    CHECK(!strcmp(issue.path, "[1,0,\"hi\"]") && !strcmp(issue.parameters, "{}"));
    refused(session, "widths", rows, "[1][0] was rejected by Intervals.make");

    value equal = interval(0, 0), out;
    CHECK(!intervals_wasmtime_call(session, "width", &equal, 1, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 0);
    wasmtime_component_val_delete(&equal);
    wasmtime_component_val_delete(&out);

    CHECK(!intervals_wasmtime_width_call(session, saved, &out));
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 1);
    CHECK(out.of.list.data[0].of.u32 == 7);
    wasmtime_component_val_delete(&out);
    ownership(session, &saved);

    rows = list(1);
    rows.of.list.data[0] = list(1);
    rows.of.list.data[0].of.list.data[0] = interval(1, 4);
    CHECK(!intervals_wasmtime_widths_try_new(session, &rows, &matrix, &issue));
    CHECK(matrix.key && !*issue.code && !*issue.path && !*issue.parameters);
    wasmtime_component_val_delete(&rows);
    CHECK(!intervals_wasmtime_widths_call(session, matrix, &out));
    const value *v = &out;
    for (int depth = 0; depth < 3; ++depth) {
        CHECK(v->kind == WASMTIME_COMPONENT_LIST && v->of.list.size == 1);
        v = &v->of.list.data[0];
    }
    CHECK(v->kind == WASMTIME_COMPONENT_U32 && v->of.u32 == 3);
    wasmtime_component_val_delete(&out);
    CHECK(!intervals_wasmtime_widths_drop(session, &matrix));

    value input = interval(3, 10);
    CHECK(!intervals_wasmtime_call(session, "width", &input, 1, &out));
    wasmtime_component_val_delete(&input);
    intervals_wasmtime_close(session);
    CHECK(out.kind == WASMTIME_COMPONENT_LIST && out.of.list.size == 1);
    CHECK(out.of.list.data[0].kind == WASMTIME_COMPONENT_U32 && out.of.list.data[0].of.u32 == 7);
    wasmtime_component_val_delete(&out);
    printf("intervals-wit:%u\n", checks);
    return 0;
}
