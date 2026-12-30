/* The PHP side of one half of the wasm32 M4 to M6 package.
 *
 * PHP-Wasm has no FFI. This Zend extension is its stand-in: it links the
 * package's C entry points, and gives PHP blocks of memory and calls by
 * name. Every call goes through a stub that generate.mjs wrote from the
 * installed headers, so the wasm32 compiler settles each calling convention.
 *
 * It is compiled twice. -DEXT_VIEWS gives php8.4-vo_views.so with the vo_*
 * functions. Without it the result is php8.4-vo_copies.so with the probe_*
 * functions. Either loads alone, at startup or through dl().
 */
#include <php.h>
#include <zend_exceptions.h>
#include <zend_smart_str.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

_Static_assert(sizeof(void *) == 4 && sizeof(size_t) == 4 && sizeof(zend_long) == 4, "PHP-Wasm is wasm32");
_Static_assert(PHP_VERSION_ID == 80401, "PHP headers must match PHP-Wasm 8.4.1");

typedef struct {
  const char *name;
  int32_t (*call)(const uint32_t *);
  uint8_t count, returns;
} ext_function;

#ifdef EXT_VIEWS
#include <ext/random/php_random_csprng.h>
#include <sys/types.h>
#include "views.h"
/* The owner code draws its nonces from getrandom. PHP-Wasm's main module
 * exports no such function, and a side module cannot bring its own libc.
 * PHP's source of random bytes stands in. */
ssize_t getrandom(void *buffer, size_t length, unsigned flags) {
  (void)flags;
  return php_random_bytes(buffer, length, false) == SUCCESS ? (ssize_t)length : -1;
}
#define EXT_NAME "vo_views"
const void *view_runtime_identity(void);
static int32_t stub_identity(const uint32_t *a) { (void)a; return (int32_t)(uintptr_t)view_runtime_identity(); }
#define EXT_EXTRA_FUNCTIONS {"view_runtime_identity", stub_identity, 0, 1}
#include "stubs-views.inc"
#else
#include "probe.h"
#define EXT_NAME "vo_copies"
const void *copy_runtime_identity(void);
static int32_t stub_identity(const uint32_t *a) { (void)a; return (int32_t)(uintptr_t)copy_runtime_identity(); }
#define EXT_EXTRA_FUNCTIONS {"copy_runtime_identity", stub_identity, 0, 1}
#include "stubs-copies.inc"
#endif
#include "layout.inc"

/* Blocks this extension handed to PHP and has not taken back. */
static size_t blocks;

/* A range PHP may read or write: inside the linear memory and not at zero. */
static bool in_memory(zend_long address, zend_long length) {
  uint64_t start = (uint32_t)address, size = (uint64_t)__builtin_wasm_memory_size(0) * 65536;
  return length >= 0 && start != 0 && start + (uint64_t)length <= size;
}

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_call, 0, 1, IS_LONG, 1)
  ZEND_ARG_TYPE_INFO(0, name, IS_STRING, 0)
  ZEND_ARG_VARIADIC_TYPE_INFO(0, arguments, IS_LONG, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_alloc, 0, 1, IS_LONG, 0)
  ZEND_ARG_TYPE_INFO(0, bytes, IS_LONG, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_free, 0, 1, IS_VOID, 0)
  ZEND_ARG_TYPE_INFO(0, address, IS_LONG, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_read, 0, 2, IS_STRING, 0)
  ZEND_ARG_TYPE_INFO(0, address, IS_LONG, 0)
  ZEND_ARG_TYPE_INFO(0, length, IS_LONG, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_write, 0, 2, IS_VOID, 0)
  ZEND_ARG_TYPE_INFO(0, address, IS_LONG, 0)
  ZEND_ARG_TYPE_INFO(0, bytes, IS_STRING, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_release, 0, 2, IS_VOID, 0)
  ZEND_ARG_TYPE_INFO(0, address, IS_LONG, 0)
  ZEND_ARG_TYPE_INFO(0, size, IS_LONG, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_count, 0, 0, IS_LONG, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_text, 0, 0, IS_STRING, 0)
ZEND_END_ARG_INFO()
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_table, 0, 0, IS_ARRAY, 0)
ZEND_END_ARG_INFO()

/* call(string $name, int ...$arguments): ?int
 * Arguments are addresses and 32-bit numbers. Nothing is converted: a float
 * or a numeric string is a TypeError whatever the caller's typing mode. */
static ZEND_NAMED_FUNCTION(ext_call) {
  zend_string *name;
  zval *arguments = NULL;
  uint32_t count = 0, words[8];
  ZEND_PARSE_PARAMETERS_START(1, -1)
    Z_PARAM_STR(name)
    Z_PARAM_VARIADIC('*', arguments, count)
  ZEND_PARSE_PARAMETERS_END();
  const ext_function *found = NULL;
  for (size_t i = 0; i < sizeof ext_functions / sizeof *ext_functions; i++)
    if (zend_string_equals_cstr(name, ext_functions[i].name, strlen(ext_functions[i].name))) found = &ext_functions[i];
  if (!found) {
    zend_value_error("%s has no function %s", EXT_NAME, ZSTR_VAL(name));
    RETURN_THROWS();
  }
  if (count != found->count) {
    zend_argument_count_error("%s takes %u arguments, %u given", found->name, (unsigned)found->count, (unsigned)count);
    RETURN_THROWS();
  }
  for (uint32_t i = 0; i < count; i++) {
    if (Z_TYPE(arguments[i]) != IS_LONG) {
      zend_argument_type_error(i + 2, "must be of type int, %s given", zend_zval_value_name(&arguments[i]));
      RETURN_THROWS();
    }
    words[i] = (uint32_t)Z_LVAL(arguments[i]);
  }
  int32_t result = found->call(words);
  if (found->returns) RETURN_LONG(result);
}

/* alloc(int $bytes): int. A zeroed block, or 0 when there is no memory. */
static ZEND_NAMED_FUNCTION(ext_alloc) {
  zend_long bytes;
  ZEND_PARSE_PARAMETERS_START(1, 1)
    Z_PARAM_LONG(bytes)
  ZEND_PARSE_PARAMETERS_END();
  if (bytes < 0) {
    zend_argument_value_error(1, "must not be negative");
    RETURN_THROWS();
  }
  void *block = calloc(1, bytes ? (size_t)bytes : 1);
  if (block) blocks++;
  RETURN_LONG((zend_long)(int32_t)(uintptr_t)block);
}

/* free(int $address): void. Only for a block that alloc returned. */
static ZEND_NAMED_FUNCTION(ext_free) {
  zend_long address;
  ZEND_PARSE_PARAMETERS_START(1, 1)
    Z_PARAM_LONG(address)
  ZEND_PARSE_PARAMETERS_END();
  if (!address) return;
  blocks--;
  free((void *)(uintptr_t)(uint32_t)address);
}

/* read(int $address, int $length): string */
static ZEND_NAMED_FUNCTION(ext_read) {
  zend_long address, length;
  ZEND_PARSE_PARAMETERS_START(2, 2)
    Z_PARAM_LONG(address)
    Z_PARAM_LONG(length)
  ZEND_PARSE_PARAMETERS_END();
  if (!length) RETURN_EMPTY_STRING();
  if (!in_memory(address, length)) {
    zend_value_error("%s cannot read %d bytes at %u", EXT_NAME, (int)length, (unsigned)(uint32_t)address);
    RETURN_THROWS();
  }
  RETURN_STRINGL((const char *)(uintptr_t)(uint32_t)address, (size_t)length);
}

/* write(int $address, string $bytes): void */
static ZEND_NAMED_FUNCTION(ext_write) {
  zend_long address;
  zend_string *bytes;
  ZEND_PARSE_PARAMETERS_START(2, 2)
    Z_PARAM_LONG(address)
    Z_PARAM_STR(bytes)
  ZEND_PARSE_PARAMETERS_END();
  if (!ZSTR_LEN(bytes)) return;
  if (ZSTR_LEN(bytes) > INT32_MAX || !in_memory(address, (zend_long)ZSTR_LEN(bytes))) {
    zend_value_error("%s cannot write %zu bytes at %u", EXT_NAME, ZSTR_LEN(bytes), (unsigned)(uint32_t)address);
    RETURN_THROWS();
  }
  memcpy((void *)(uintptr_t)(uint32_t)address, ZSTR_VAL(bytes), ZSTR_LEN(bytes));
}

/* release(int $address, int $size): void
 * What a C caller does with a successful output: take its owner and its
 * release function, zero the output, then release the owner. */
static ZEND_NAMED_FUNCTION(ext_release) {
  zend_long address, size;
  ZEND_PARSE_PARAMETERS_START(2, 2)
    Z_PARAM_LONG(address)
    Z_PARAM_LONG(size)
  ZEND_PARSE_PARAMETERS_END();
  if (size < (zend_long)(2 * sizeof(void *)) || !in_memory(address, size)) {
    zend_value_error("%s cannot release %d bytes at %u", EXT_NAME, (int)size, (unsigned)(uint32_t)address);
    RETURN_THROWS();
  }
  void **output = (void **)(uintptr_t)(uint32_t)address;
  void *owner = output[0];
  void (*release)(void *) = (void (*)(void *))output[1];
  memset(output, 0, (size_t)size);
  if (owner && release) release(owner);
}

/* blocks(): int. Blocks handed out and not yet freed. */
static ZEND_NAMED_FUNCTION(ext_blocks) {
  ZEND_PARSE_PARAMETERS_NONE();
  RETURN_LONG((zend_long)blocks);
}

/* layout(): string. One row per carrier type, as the compiler laid it out. */
static ZEND_NAMED_FUNCTION(ext_layout) {
  ZEND_PARSE_PARAMETERS_NONE();
  smart_str out = {0};
  ext_layout_rows(&out);
  RETURN_STR(smart_str_extract(&out));
}

/* functions(): array. Name to [argument count, returns a value]. */
static ZEND_NAMED_FUNCTION(ext_table) {
  ZEND_PARSE_PARAMETERS_NONE();
  array_init(return_value);
  for (size_t i = 0; i < sizeof ext_functions / sizeof *ext_functions; i++) {
    zval row;
    array_init(&row);
    add_next_index_long(&row, ext_functions[i].count);
    add_next_index_bool(&row, ext_functions[i].returns);
    add_assoc_zval(return_value, ext_functions[i].name, &row);
  }
}

#ifdef EXT_VIEWS
ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_visit, 0, 3, IS_LONG, 0)
  ZEND_ARG_TYPE_INFO(0, runtime, IS_LONG, 0)
  ZEND_ARG_TYPE_INFO(0, view, IS_LONG, 0)
  ZEND_ARG_TYPE_INFO(0, block, IS_CALLABLE, 0)
  ZEND_ARG_TYPE_INFO(0, guarded, _IS_BOOL, 0)
ZEND_END_ARG_INFO()

typedef struct {
  zend_fcall_info info;
  zend_fcall_info_cache cache;
  bool guarded, bailed;
} ext_visit_state;

/* Runs inside vo_visit, while the package pins the view. An exception stays
 * pending and the engine throws it once the PHP function returns. exit and
 * a fatal error are a longjmp. The guard stops that jump here, so that the
 * package's frame returns and unpins. The jump resumes afterwards. */
static void ext_visit_callback(void *user) {
  ext_visit_state *state = user;
  zval result;
  ZVAL_UNDEF(&result);
  state->info.retval = &result;
  if (state->guarded) {
    zend_try {
      zend_call_function(&state->info, &state->cache);
    } zend_catch {
      state->bailed = true;
    } zend_end_try();
  } else {
    zend_call_function(&state->info, &state->cache);
  }
  if (!state->bailed) zval_ptr_dtor(&result);
}

/* visit(int $runtime, int $view, callable $block, bool $guarded = true): int
 * $guarded = false is the control: nothing stops a jump out of the block. */
static ZEND_NAMED_FUNCTION(ext_visit) {
  zend_long runtime, view;
  ext_visit_state state = {0};
  bool guarded = true;
  ZEND_PARSE_PARAMETERS_START(3, 4)
    Z_PARAM_LONG(runtime)
    Z_PARAM_LONG(view)
    Z_PARAM_FUNC(state.info, state.cache)
    Z_PARAM_OPTIONAL
    Z_PARAM_BOOL(guarded)
  ZEND_PARSE_PARAMETERS_END();
  if (!in_memory(view, sizeof(vo_view))) {
    zend_argument_value_error(2, "must be the address of a view");
    RETURN_THROWS();
  }
  state.guarded = guarded;
  int status = vo_visit((vo_runtime *)(uintptr_t)(uint32_t)runtime, *(const vo_view *)(uintptr_t)(uint32_t)view, ext_visit_callback, &state);
  if (state.bailed) zend_bailout();
  RETURN_LONG(status);
}

static const zend_function_entry ext_entries[] = {
  ZEND_NAMED_FE(vo_views_call, ext_call, arginfo_call)
  ZEND_NAMED_FE(vo_views_alloc, ext_alloc, arginfo_alloc)
  ZEND_NAMED_FE(vo_views_free, ext_free, arginfo_free)
  ZEND_NAMED_FE(vo_views_read, ext_read, arginfo_read)
  ZEND_NAMED_FE(vo_views_write, ext_write, arginfo_write)
  ZEND_NAMED_FE(vo_views_release, ext_release, arginfo_release)
  ZEND_NAMED_FE(vo_views_blocks, ext_blocks, arginfo_count)
  ZEND_NAMED_FE(vo_views_layout, ext_layout, arginfo_text)
  ZEND_NAMED_FE(vo_views_functions, ext_table, arginfo_table)
  ZEND_NAMED_FE(vo_views_visit, ext_visit, arginfo_visit)
  ZEND_FE_END
};
#else
static const zend_function_entry ext_entries[] = {
  ZEND_NAMED_FE(vo_copies_call, ext_call, arginfo_call)
  ZEND_NAMED_FE(vo_copies_alloc, ext_alloc, arginfo_alloc)
  ZEND_NAMED_FE(vo_copies_free, ext_free, arginfo_free)
  ZEND_NAMED_FE(vo_copies_read, ext_read, arginfo_read)
  ZEND_NAMED_FE(vo_copies_write, ext_write, arginfo_write)
  ZEND_NAMED_FE(vo_copies_release, ext_release, arginfo_release)
  ZEND_NAMED_FE(vo_copies_blocks, ext_blocks, arginfo_count)
  ZEND_NAMED_FE(vo_copies_layout, ext_layout, arginfo_text)
  ZEND_NAMED_FE(vo_copies_functions, ext_table, arginfo_table)
  ZEND_FE_END
};
#endif

static zend_module_entry ext_module = {
  STANDARD_MODULE_HEADER, EXT_NAME, ext_entries, NULL, NULL, NULL, NULL, NULL, "0.1.0", STANDARD_MODULE_PROPERTIES
};

ZEND_DLEXPORT zend_module_entry *get_module(void) { return &ext_module; }
