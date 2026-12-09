#define _GNU_SOURCE
#include "nativefin_wasmtime.h"
#include <inttypes.h>
#include <link.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef wasmtime_component_val_t value;
typedef __uint128_t wide;
static nativefin_wasmtime *session;
static value nat(wide x) {
    size_t n = 0;
    for (wide rest = x; rest; rest >>= 32) ++n;
    value v = {.kind = WASMTIME_COMPONENT_LIST};
    wasmtime_component_vallist_new_uninit(&v.of.list, n);
    for (size_t i = 0; i < n; ++i, x >>= 32)
        v.of.list.data[i] = (value){.kind = WASMTIME_COMPONENT_U32, .of.u32 = (uint32_t)x};
    return v;
}
static value call(const char *name, value *args, size_t n) {
    value result = {0};
    wasmtime_error_t *error = nativefin_wasmtime_call(session, name, args, n, &result);
    if (error) { fprintf(stderr, "unexpected failure in %s\n", name); exit(1); }
    for (size_t i = 0; i < n; ++i) wasmtime_component_val_delete(&args[i]);
    return result;
}
static wide unary(const char *name, wide input) {
    value arg = nat(input), result = call(name, &arg, 1);
    if (result.kind != WASMTIME_COMPONENT_LIST || result.of.list.size > 4) exit(1);
    wide n = 0;
    for (size_t i = result.of.list.size; i > 0; --i) {
        value *limb = &result.of.list.data[i-1];
        if (limb->kind != WASMTIME_COMPONENT_U32 || (i == result.of.list.size && limb->of.u32 == 0)) exit(1);
        n = (n << 32) | limb->of.u32;
    }
    wasmtime_component_val_delete(&result);
    return n;
}
static void decimal(wide n) {
    if (n >= 10) decimal(n / 10);
    putchar('0' + (int)(n % 10));
}
static int loaded(struct dl_phdr_info *info, size_t size, void *state) {
    (void)size;
    if (!info->dlpi_name[0]) return 0;
    if (strpbrk(info->dlpi_name, "\"\\\n")) exit(1);
    bool *comma = state;
    printf("%s\"%s\"", *comma ? "," : "", info->dlpi_name);
    *comma = true;
    return 0;
}
int main(void) {
    if (nativefin_wasmtime_open(&session)) return 1;
    for (unsigned i = 0; i < 10; ++i) if (unary("mirror", i) != 9-i) return 1;
    wide max = ((wide)1 << 70) - 1;
    wide only = unary("only", 0), wrap = unary("wrap", 14), huge = unary("succ-huge", max);
    value args[] = {nat(11), nat(3), {.kind = WASMTIME_COMPONENT_STRING}};
    wasm_name_new(&args[2].of.string, 4, "slot");
    value label = call("label", args, 3);
    if (only != 7 || wrap != 0 || huge != max || label.kind != WASMTIME_COMPONENT_STRING ||
        label.of.string.size != 7 || memcmp(label.of.string.data, "slot:14", 7) != 0) return 1;
    printf("{\"hostVersion\":\"%s\",\"checks\":14,\"rejections\":0,\"results\":[\"direct-fin: ", WASMTIME_VERSION);
    decimal(only); putchar(' '); decimal(wrap); putchar(' '); decimal(huge);
    printf(" %.*s\\n\"],\"loadedLibraries\":[", (int)label.of.string.size, label.of.string.data);
    wasmtime_component_val_delete(&label);
    nativefin_wasmtime_close(session);
    bool comma = false;
    dl_iterate_phdr(loaded, &comma);
    puts("]}");
    return 0;
}
