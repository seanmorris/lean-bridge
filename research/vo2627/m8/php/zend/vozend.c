/*
 * A PHP extension over the installed M4 to M6 shared libraries.
 *
 * It exists to show what an extension can do at the PHP boundary that the
 * FFI client cannot, so it wraps one operation of each capability and not
 * the whole interface: copied values (checked, tree), dictionaries
 * (entry_trees, bad_entries) and live Views of trees and tree dictionaries.
 *
 * Three things differ from FFI and are the point of this file.
 *
 *  1. Leaving a callback. PHP leaves a visit callback in three ways besides
 *     returning: an exception, exit, and a fatal error. The first two come
 *     back to vozend_visit_callback as a pending exception, and the callback
 *     returns to the package normally. A fatal error is a longjmp. It is
 *     caught here, the package returns and unpins its view, and only then
 *     does the jump continue.
 *  2. Declared parameter types. PHP checks and converts scalar arguments
 *     before this code runs, by the caller's strict_types setting.
 *  3. Cleanup. PHP calls the free handler of every object when a request
 *     ends, however it ends. The handlers close views and destroy contexts.
 *
 * Build it with the compiler flags of php-config, the include directory of
 * the installed package, and -lvo_copies -lvo_views. See build.sh. Defining
 * VOZEND_UNGUARDED builds the control: the same module without the two
 * guards against a longjmp.
 */
#include "php.h"
#include "zend_exceptions.h"
#include "ext/spl/spl_exceptions.h"
#include "ext/standard/info.h"
#include "probe.h"
#include "views.h"

#ifdef ZTS
# error "This module keeps process-wide counters and needs a PHP that is not thread-safe."
#endif

#define VOZEND_DEPTH 1000
enum { VOZEND_TREE = 1, VOZEND_ENTRIES = 2 };

/* What the module did, for the checks and for the report at module shutdown. */
static struct {
	zend_ulong calls;            /* copy operations the package returned from */
	zend_ulong outputs_dropped;  /* results released because PHP stopped while reading them */
	zend_ulong jumps_carried;    /* fatal errors held back until the package had returned */
	zend_ulong contexts_opened;
	zend_ulong contexts_destroyed;       /* by a call to destroy() */
	zend_ulong contexts_freed;           /* by the free handler */
	zend_ulong contexts_left_busy;       /* the free handler could not destroy them */
	zend_ulong owners_reclaimed;         /* owners still held when the free handler ran */
	zend_ulong views_opened;
	zend_ulong views_closed;             /* by a call to close() */
	zend_ulong views_freed;              /* by the free handler */
} vozend_stats;

static zend_class_entry *vozend_refused_ce;
static zend_class_entry *vozend_context_ce;
static zend_class_entry *vozend_view_ce;
static zend_object_handlers vozend_context_handlers;
static zend_object_handlers vozend_view_handlers;

typedef struct {
	vo_runtime *runtime;
	zend_object std;
} vozend_context;

typedef struct {
	vozend_context *owner; /* holds a reference, so a view keeps its context alive */
	vo_view token;
	uint8_t shape;
	zend_object std;
} vozend_view;

static inline vozend_context *vozend_context_from(zend_object *object)
{
	return (vozend_context *) ((char *) object - XtOffsetOf(vozend_context, std));
}

static inline vozend_view *vozend_view_from(zend_object *object)
{
	return (vozend_view *) ((char *) object - XtOffsetOf(vozend_view, std));
}

static void vozend_refuse(int status, const char *operation)
{
	zend_throw_exception_ex(vozend_refused_ce, status, "%s was refused with status %d", operation, status);
}

/* Memory for one argument. It comes from PHP's allocator, so PHP frees it
 * at the end of the request if a fatal error skips vozend_blocks_free. */
typedef struct {
	void **items;
	size_t count;
	size_t capacity;
} vozend_blocks;

static void *vozend_block(vozend_blocks *blocks, size_t count, size_t size)
{
	if (blocks->count == blocks->capacity) {
		blocks->capacity = blocks->capacity ? blocks->capacity * 2 : 8;
		blocks->items = safe_erealloc(blocks->items, blocks->capacity, sizeof(void *), 0);
	}
	void *memory = ecalloc(count ? count : 1, size);
	blocks->items[blocks->count++] = memory;
	return memory;
}

static void vozend_blocks_free(vozend_blocks *blocks)
{
	for (size_t at = 0; at < blocks->count; at++) {
		efree(blocks->items[at]);
	}
	if (blocks->items) {
		efree(blocks->items);
	}
	memset(blocks, 0, sizeof(*blocks));
}

/* Natural numbers. PHP gives an int or a canonical decimal string. The
 * package takes 32-bit limbs, least significant first. */
static bool vozend_nat_from_long(zend_long value, probe_scalar_nat_t *nat, vozend_blocks *blocks)
{
	memset(nat, 0, sizeof(*nat));
	if (value < 0) {
		zend_value_error("A natural number must not be negative");
		return false;
	}
	uint32_t *limbs = vozend_block(blocks, 2, sizeof(uint32_t));
	size_t length = 0;
	for (zend_ulong rest = (zend_ulong) value; rest; rest >>= 32) {
		limbs[length++] = (uint32_t) rest;
	}
	nat->data = limbs;
	nat->length = length;
	return true;
}

static bool vozend_nat_from_string(zend_string *text, probe_scalar_nat_t *nat, vozend_blocks *blocks)
{
	const char *digits = ZSTR_VAL(text);
	size_t count = ZSTR_LEN(text);
	memset(nat, 0, sizeof(*nat));
	/* Canonical only: no sign, no leading zero, no space, no exponent. */
	bool canonical = count > 0 && (digits[0] != '0' || count == 1);
	for (size_t at = 0; canonical && at < count; at++) {
		canonical = digits[at] >= '0' && digits[at] <= '9';
	}
	if (!canonical) {
		zend_value_error("A natural number must be a canonical decimal string");
		return false;
	}
	/* Nine digits at a time: limbs = limbs * 10^9 + digits. */
	uint32_t *limbs = vozend_block(blocks, count / 9 + 2, sizeof(uint32_t));
	size_t length = 0;
	size_t at = 0;
	while (at < count) {
		size_t take = at == 0 && count % 9 ? count % 9 : 9;
		uint64_t carry = 0;
		uint64_t scale = 1;
		for (size_t digit = 0; digit < take; digit++) {
			carry = carry * 10 + (uint64_t) (digits[at + digit] - '0');
			scale *= 10;
		}
		for (size_t limb = 0; limb < length; limb++) {
			uint64_t wide = (uint64_t) limbs[limb] * scale + carry;
			limbs[limb] = (uint32_t) wide;
			carry = wide >> 32;
		}
		if (carry) {
			limbs[length++] = (uint32_t) carry;
		}
		at += take;
	}
	nat->data = limbs;
	nat->length = length;
	return true;
}

/* A number inside an array. PHP converts nothing there, in either mode. */
static bool vozend_nat_from_zval(zval *value, probe_scalar_nat_t *nat, vozend_blocks *blocks)
{
	ZVAL_DEREF(value);
	if (Z_TYPE_P(value) == IS_LONG) {
		return vozend_nat_from_long(Z_LVAL_P(value), nat, blocks);
	}
	if (Z_TYPE_P(value) == IS_STRING) {
		return vozend_nat_from_string(Z_STR_P(value), nat, blocks);
	}
	memset(nat, 0, sizeof(*nat));
	zend_type_error("A natural number must be of type int|string, %s given", zend_zval_value_name(value));
	return false;
}

/* An int up to PHP_INT_MAX, a decimal string above it. */
static void vozend_nat_to_zval(const probe_scalar_nat_t *nat, zval *target)
{
	size_t length = nat->length;
	while (length && nat->data[length - 1] == 0) {
		length--;
	}
	if (length == 0) {
		ZVAL_LONG(target, 0);
		return;
	}
	if (length == 1 || (length == 2 && nat->data[1] < 0x80000000u)) {
		uint64_t high = length == 2 ? (uint64_t) nat->data[1] << 32 : 0;
		ZVAL_LONG(target, (zend_long) (high | nat->data[0]));
		return;
	}
	/* Divide by 10^9 until nothing is left. Each pass gives nine digits. */
	uint32_t *words = safe_emalloc(length, sizeof(uint32_t), 0);
	char *digits = safe_emalloc(length, 10, 18);
	size_t used = 0;
	memcpy(words, nat->data, length * sizeof(uint32_t));
	while (length) {
		uint64_t remainder = 0;
		for (size_t limb = length; limb-- > 0;) {
			uint64_t wide = (remainder << 32) | words[limb];
			words[limb] = (uint32_t) (wide / 1000000000u);
			remainder = wide % 1000000000u;
		}
		while (length && words[length - 1] == 0) {
			length--;
		}
		for (int digit = 0; digit < 9; digit++) {
			digits[used++] = (char) ('0' + remainder % 10);
			remainder /= 10;
		}
	}
	while (used > 1 && digits[used - 1] == '0') {
		used--;
	}
	zend_string *text = zend_string_alloc(used, 0);
	for (size_t at = 0; at < used; at++) {
		ZSTR_VAL(text)[at] = digits[used - 1 - at];
	}
	ZSTR_VAL(text)[used] = '\0';
	efree(words);
	efree(digits);
	ZVAL_NEW_STR(target, text);
}

/* A tree is ['kind' => 'leaf', 'n' => number] or
 * ['kind' => 'children', 'xs' => list of trees]. */
static bool vozend_tree_from_zval(zval *value, probe_tree_t *tree, vozend_blocks *blocks, uint32_t depth)
{
	memset(tree, 0, sizeof(*tree));
	ZVAL_DEREF(value);
	if (depth > VOZEND_DEPTH) {
		zend_value_error("A tree must not be nested more than 1,000 levels deep");
		return false;
	}
	if (Z_TYPE_P(value) != IS_ARRAY) {
		zend_type_error("A tree must be of type array, %s given", zend_zval_value_name(value));
		return false;
	}
	HashTable *fields = Z_ARRVAL_P(value);
	zval *kind = zend_hash_str_find(fields, ZEND_STRL("kind"));
	if (kind) {
		ZVAL_DEREF(kind);
	}
	if (kind && Z_TYPE_P(kind) == IS_STRING && zend_hash_num_elements(fields) == 2) {
		zval *n = zend_hash_str_find(fields, ZEND_STRL("n"));
		zval *xs = zend_hash_str_find(fields, ZEND_STRL("xs"));
		if (n && zend_string_equals_literal(Z_STR_P(kind), "leaf")) {
			tree->kind = PROBE_TREE_T_KIND_LEAF;
			return vozend_nat_from_zval(n, &tree->cases.leaf.n, blocks);
		}
		if (xs) {
			ZVAL_DEREF(xs);
		}
		if (xs && zend_string_equals_literal(Z_STR_P(kind), "children") && Z_TYPE_P(xs) == IS_ARRAY && zend_array_is_list(Z_ARRVAL_P(xs))) {
			uint32_t count = zend_hash_num_elements(Z_ARRVAL_P(xs));
			probe_tree_t *items = vozend_block(blocks, count, sizeof(probe_tree_t));
			size_t at = 0;
			zval *item;
			tree->kind = PROBE_TREE_T_KIND_CHILDREN;
			tree->cases.children.xs.data = items;
			tree->cases.children.xs.length = count;
			ZEND_HASH_FOREACH_VAL(Z_ARRVAL_P(xs), item) {
				if (!vozend_tree_from_zval(item, &items[at++], blocks, depth + 1)) {
					return false;
				}
			} ZEND_HASH_FOREACH_END();
			return true;
		}
	}
	zend_value_error("A tree must be ['kind' => 'leaf', 'n' => number] or ['kind' => 'children', 'xs' => list]");
	return false;
}

static void vozend_tree_to_zval(const probe_tree_t *tree, zval *target)
{
	array_init_size(target, 2);
	if (tree->kind == PROBE_TREE_T_KIND_LEAF) {
		zval n;
		add_assoc_string(target, "kind", "leaf");
		vozend_nat_to_zval(&tree->cases.leaf.n, &n);
		add_assoc_zval(target, "n", &n);
		return;
	}
	zval xs;
	size_t count = tree->cases.children.xs.length;
	add_assoc_string(target, "kind", "children");
	array_init_size(&xs, (uint32_t) count);
	add_assoc_zval(target, "xs", &xs);
	for (size_t at = 0; at < count; at++) {
		zval item;
		vozend_tree_to_zval(&tree->cases.children.xs.data[at], &item);
		add_next_index_zval(&xs, &item);
	}
}

/* Pairs are a list of [key, tree]. The key must already be a string: a PHP
 * array would have turned the key "10" into the int 10. */
static bool vozend_entries_from_zval(zval *value, probe_tree_entries_t *entries, vozend_blocks *blocks)
{
	memset(entries, 0, sizeof(*entries));
	if (!zend_array_is_list(Z_ARRVAL_P(value))) {
		zend_value_error("Pairs must be a list of [key, tree]");
		return false;
	}
	uint32_t count = zend_hash_num_elements(Z_ARRVAL_P(value));
	probe_graph_9e320bfe2751d12fe65a_t *pairs = vozend_block(blocks, count, sizeof(*pairs));
	size_t at = 0;
	zval *pair;
	entries->pairs.data = pairs;
	entries->pairs.length = count;
	ZEND_HASH_FOREACH_VAL(Z_ARRVAL_P(value), pair) {
		ZVAL_DEREF(pair);
		if (Z_TYPE_P(pair) != IS_ARRAY || zend_hash_num_elements(Z_ARRVAL_P(pair)) != 2 || !zend_array_is_list(Z_ARRVAL_P(pair))) {
			zend_value_error("Pairs must be a list of [key, tree]");
			return false;
		}
		zval *key = zend_hash_index_find(Z_ARRVAL_P(pair), 0);
		zval *tree = zend_hash_index_find(Z_ARRVAL_P(pair), 1);
		ZVAL_DEREF(key);
		if (Z_TYPE_P(key) != IS_STRING) {
			zend_type_error("A key must be of type string, %s given", zend_zval_value_name(key));
			return false;
		}
		/* The package checks that the bytes are UTF-8. They are borrowed. */
		pairs[at].fst.data = Z_STRVAL_P(key);
		pairs[at].fst.length = Z_STRLEN_P(key);
		if (!vozend_tree_from_zval(tree, &pairs[at].snd, blocks, 1)) {
			return false;
		}
		at++;
	} ZEND_HASH_FOREACH_END();
	return true;
}

static void vozend_entries_to_zval(const probe_tree_entries_t *entries, zval *target)
{
	size_t count = entries->pairs.length;
	array_init_size(target, (uint32_t) count);
	for (size_t at = 0; at < count; at++) {
		const probe_graph_9e320bfe2751d12fe65a_t *from = &entries->pairs.data[at];
		zval pair;
		zval tree;
		array_init_size(&pair, 2);
		add_next_index_zval(target, &pair);
		add_next_index_stringl(&pair, from->fst.data, from->fst.length);
		vozend_tree_to_zval(&from->snd, &tree);
		add_next_index_zval(&pair, &tree);
	}
}

/* Reading a result allocates PHP memory, and PHP may stop the request right
 * there, for a memory limit, with a longjmp. The result still belongs to the
 * package, so the jump is caught, the result is released, and then the jump
 * goes on. */
#ifdef VOZEND_UNGUARDED
/* The control build: nothing is caught, to show what the guards are for. */
#define VOZEND_READ(read, clear) \
	do { \
		read; \
		clear; \
	} while (0)
#else
#define VOZEND_READ(read, clear) \
	do { \
		volatile bool vozend_jumped = false; \
		zend_try { \
			read; \
		} zend_catch { \
			vozend_jumped = true; \
		} zend_end_try(); \
		clear; \
		if (vozend_jumped) { \
			vozend_stats.outputs_dropped++; \
			zend_bailout(); \
		} \
	} while (0)
#endif

/* {{{ Copied values */

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_none_array, 0, 0, IS_ARRAY, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_none_long, 0, 0, IS_LONG, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_none_bool, 0, 0, _IS_BOOL, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_none_void, 0, 0, IS_VOID, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_checked, 0, 2, IS_ARRAY, 0)
	ZEND_ARG_TYPE_MASK(0, item, MAY_BE_LONG | MAY_BE_STRING, NULL)
	ZEND_ARG_TYPE_MASK(0, count, MAY_BE_LONG | MAY_BE_STRING, NULL)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_checked_exact, 0, 2, IS_ARRAY, 0)
	ZEND_ARG_TYPE_INFO(0, item, IS_MIXED, 0)
	ZEND_ARG_TYPE_INFO(0, count, IS_MIXED, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_tree, 0, 1, IS_ARRAY, 0)
	ZEND_ARG_TYPE_INFO(0, tree, IS_ARRAY, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_pairs, 0, 1, IS_ARRAY, 0)
	ZEND_ARG_TYPE_INFO(0, pairs, IS_ARRAY, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_fail_after, 0, 1, IS_VOID, 0)
	ZEND_ARG_TYPE_INFO(0, count, IS_LONG, 0)
ZEND_END_ARG_INFO()

PHP_FUNCTION(vozend_identity)
{
	ZEND_PARSE_PARAMETERS_NONE();
	array_init(return_value);
	add_assoc_string(return_value, "PROBE_ID", PROBE_ID);
	add_assoc_string(return_value, "VO_COMPONENT", VO_COMPONENT);
}

PHP_FUNCTION(vozend_stats)
{
	ZEND_PARSE_PARAMETERS_NONE();
	array_init(return_value);
	add_assoc_long(return_value, "calls", (zend_long) vozend_stats.calls);
	add_assoc_long(return_value, "outputsDropped", (zend_long) vozend_stats.outputs_dropped);
	add_assoc_long(return_value, "jumpsCarried", (zend_long) vozend_stats.jumps_carried);
	add_assoc_long(return_value, "contextsOpened", (zend_long) vozend_stats.contexts_opened);
	add_assoc_long(return_value, "contextsDestroyed", (zend_long) vozend_stats.contexts_destroyed);
	add_assoc_long(return_value, "contextsFreed", (zend_long) vozend_stats.contexts_freed);
	add_assoc_long(return_value, "viewsOpened", (zend_long) vozend_stats.views_opened);
	add_assoc_long(return_value, "viewsClosed", (zend_long) vozend_stats.views_closed);
	add_assoc_long(return_value, "viewsFreed", (zend_long) vozend_stats.views_freed);
}

PHP_FUNCTION(vozend_live)
{
	ZEND_PARSE_PARAMETERS_NONE();
	RETURN_LONG((zend_long) probe_live());
}

PHP_FUNCTION(vozend_fail_after)
{
	zend_long count;
	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_LONG(count)
	ZEND_PARSE_PARAMETERS_END();
	probe_fail_after(count < 0 ? SIZE_MAX : (size_t) count);
}

static void vozend_checked_call(zval *return_value, probe_checked_nat_t *input, vozend_blocks *blocks)
{
	probe_checked_nat_t output;
	probe_checked_nat_t_init(&output);
	uint32_t status = probe_checked_graph(input, &output);
	vozend_stats.calls++;
	vozend_blocks_free(blocks);
	if (status != 0) {
		probe_checked_nat_t_clear(&output);
		vozend_refuse((int) status, "checked");
		return;
	}
	VOZEND_READ({
		zval number;
		array_init_size(return_value, 2);
		vozend_nat_to_zval(&output.item, &number);
		add_assoc_zval(return_value, "item", &number);
		vozend_nat_to_zval(&output.count, &number);
		add_assoc_zval(return_value, "count", &number);
	}, probe_checked_nat_t_clear(&output));
}

/* Declared as int|string. PHP converts a weak caller's float, bool or null
 * to an int before this code runs, so 7.5 arrives here as 7. */
PHP_FUNCTION(vozend_checked)
{
	zend_string *item_text = NULL;
	zend_string *count_text = NULL;
	zend_long item_long = 0;
	zend_long count_long = 0;
	vozend_blocks blocks = {0};
	probe_checked_nat_t input;

	ZEND_PARSE_PARAMETERS_START(2, 2)
		Z_PARAM_STR_OR_LONG(item_text, item_long)
		Z_PARAM_STR_OR_LONG(count_text, count_long)
	ZEND_PARSE_PARAMETERS_END();

	memset(&input, 0, sizeof(input));
	bool ready = item_text ? vozend_nat_from_string(item_text, &input.item, &blocks) : vozend_nat_from_long(item_long, &input.item, &blocks);
	ready = ready && (count_text ? vozend_nat_from_string(count_text, &input.count, &blocks) : vozend_nat_from_long(count_long, &input.count, &blocks));
	if (!ready) {
		vozend_blocks_free(&blocks);
		RETURN_THROWS();
	}
	vozend_checked_call(return_value, &input, &blocks);
}

/* Declared as mixed. PHP converts nothing, and the extension takes an int
 * or a string and refuses every other type in both typing modes. */
PHP_FUNCTION(vozend_checked_exact)
{
	zval *item;
	zval *count;
	vozend_blocks blocks = {0};
	probe_checked_nat_t input;

	ZEND_PARSE_PARAMETERS_START(2, 2)
		Z_PARAM_ZVAL(item)
		Z_PARAM_ZVAL(count)
	ZEND_PARSE_PARAMETERS_END();

	memset(&input, 0, sizeof(input));
	if (!vozend_nat_from_zval(item, &input.item, &blocks) || !vozend_nat_from_zval(count, &input.count, &blocks)) {
		vozend_blocks_free(&blocks);
		RETURN_THROWS();
	}
	vozend_checked_call(return_value, &input, &blocks);
}

PHP_FUNCTION(vozend_tree)
{
	zval *tree;
	vozend_blocks blocks = {0};
	probe_tree_t input;
	probe_tree_t output;

	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_ARRAY(tree)
	ZEND_PARSE_PARAMETERS_END();

	if (!vozend_tree_from_zval(tree, &input, &blocks, 1)) {
		vozend_blocks_free(&blocks);
		RETURN_THROWS();
	}
	probe_tree_t_init(&output);
	uint32_t status = probe_tree_graph(&input, &output);
	vozend_stats.calls++;
	vozend_blocks_free(&blocks);
	if (status != 0) {
		probe_tree_t_clear(&output);
		vozend_refuse((int) status, "tree");
		RETURN_THROWS();
	}
	VOZEND_READ(vozend_tree_to_zval(&output, return_value), probe_tree_t_clear(&output));
}

typedef uint32_t (*vozend_entries_operation)(const probe_tree_entries_t *, probe_tree_entries_t *);

static void vozend_entries_call(INTERNAL_FUNCTION_PARAMETERS, vozend_entries_operation operation, const char *name)
{
	zval *pairs;
	vozend_blocks blocks = {0};
	probe_tree_entries_t input;
	probe_tree_entries_t output;

	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_ARRAY(pairs)
	ZEND_PARSE_PARAMETERS_END();

	if (!vozend_entries_from_zval(pairs, &input, &blocks)) {
		vozend_blocks_free(&blocks);
		RETURN_THROWS();
	}
	probe_tree_entries_t_init(&output);
	uint32_t status = operation(&input, &output);
	vozend_stats.calls++;
	vozend_blocks_free(&blocks);
	if (status != 0) {
		probe_tree_entries_t_clear(&output);
		vozend_refuse((int) status, name);
		RETURN_THROWS();
	}
	VOZEND_READ(vozend_entries_to_zval(&output, return_value), probe_tree_entries_t_clear(&output));
}

PHP_FUNCTION(vozend_entry_trees)
{
	vozend_entries_call(INTERNAL_FUNCTION_PARAM_PASSTHRU, probe_entry_trees_graph, "entry_trees");
}

PHP_FUNCTION(vozend_bad_entries)
{
	vozend_entries_call(INTERNAL_FUNCTION_PARAM_PASSTHRU, probe_bad_entries_graph, "bad_entries");
}

/* }}} */

/* {{{ VoZend\Context */

static zend_object *vozend_context_create(zend_class_entry *ce)
{
	vozend_context *context = zend_object_alloc(sizeof(vozend_context), ce);
	zend_object_std_init(&context->std, ce);
	object_properties_init(&context->std, ce);
	context->std.handlers = &vozend_context_handlers;
	return &context->std;
}

/* PHP calls this when the last reference goes, and for every object still
 * alive when the request ends, after a fatal error too. */
static void vozend_context_free(zend_object *object)
{
	vozend_context *context = vozend_context_from(object);
	if (context->runtime) {
		vozend_stats.owners_reclaimed += vo_owners(context->runtime);
		if (vo_destroy(&context->runtime) == VO_OK) {
			vozend_stats.contexts_freed++;
		} else {
			vozend_stats.contexts_left_busy++;
		}
		context->runtime = NULL;
	}
	zend_object_std_dtor(object);
}

#define VOZEND_CONTEXT(context) \
	vozend_context *context = vozend_context_from(Z_OBJ_P(ZEND_THIS)); \
	if (!context->runtime) { \
		zend_throw_error(NULL, "The context is destroyed"); \
		RETURN_THROWS(); \
	}

/* Make the PHP object first. If PHP stops for lack of memory, it stops
 * before the package has handed out a token that nothing would hold. */
static vozend_view *vozend_view_make(zval *target, vozend_context *owner, uint8_t shape)
{
	object_init_ex(target, vozend_view_ce);
	vozend_view *view = vozend_view_from(Z_OBJ_P(target));
	view->owner = owner;
	view->shape = shape;
	GC_ADDREF(&owner->std);
	return view;
}

static bool vozend_view_done(zval *target, int status, const char *operation)
{
	if (status == VO_OK) {
		vozend_stats.views_opened++;
		return true;
	}
	zval_ptr_dtor(target);
	ZVAL_NULL(target);
	vozend_refuse(status, operation);
	return false;
}

ZEND_BEGIN_ARG_INFO_EX(arginfo_vozend_construct, 0, 0, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_OBJ_INFO_EX(arginfo_vozend_context_tree, 0, 1, VoZend\\View, 0)
	ZEND_ARG_TYPE_INFO(0, tree, IS_ARRAY, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_OBJ_INFO_EX(arginfo_vozend_context_entries, 0, 1, VoZend\\View, 0)
	ZEND_ARG_TYPE_INFO(0, pairs, IS_ARRAY, 0)
ZEND_END_ARG_INFO()

PHP_METHOD(VoZend_Context, __construct)
{
	vozend_context *context = vozend_context_from(Z_OBJ_P(ZEND_THIS));
	ZEND_PARSE_PARAMETERS_NONE();
	if (context->runtime) {
		zend_throw_error(NULL, "The context is already open");
		RETURN_THROWS();
	}
	int status = vo_open(VO_ABI, VO_COMPONENT, &context->runtime);
	if (status != VO_OK) {
		context->runtime = NULL;
		vozend_refuse(status, "vo_open");
		RETURN_THROWS();
	}
	vozend_stats.contexts_opened++;
}

PHP_METHOD(VoZend_Context, tree)
{
	zval *tree;
	vozend_blocks blocks = {0};
	probe_tree_t input;

	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_ARRAY(tree)
	ZEND_PARSE_PARAMETERS_END();
	VOZEND_CONTEXT(context);

	if (!vozend_tree_from_zval(tree, &input, &blocks, 1)) {
		vozend_blocks_free(&blocks);
		RETURN_THROWS();
	}
	vozend_view *view = vozend_view_make(return_value, context, VOZEND_TREE);
	int status = vo_tree(context->runtime, &input, &view->token);
	vozend_blocks_free(&blocks);
	if (!vozend_view_done(return_value, status, "vo_tree")) {
		RETURN_THROWS();
	}
}

PHP_METHOD(VoZend_Context, entryTrees)
{
	zval *pairs;
	vozend_blocks blocks = {0};
	probe_tree_entries_t input;

	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_ARRAY(pairs)
	ZEND_PARSE_PARAMETERS_END();
	VOZEND_CONTEXT(context);

	if (!vozend_entries_from_zval(pairs, &input, &blocks)) {
		vozend_blocks_free(&blocks);
		RETURN_THROWS();
	}
	vozend_view *view = vozend_view_make(return_value, context, VOZEND_ENTRIES);
	int status = vo_entries(context->runtime, VO_ENTRY_TREES, &input, &view->token);
	vozend_blocks_free(&blocks);
	if (!vozend_view_done(return_value, status, "vo_entries")) {
		RETURN_THROWS();
	}
}

PHP_METHOD(VoZend_Context, counts)
{
	ZEND_PARSE_PARAMETERS_NONE();
	VOZEND_CONTEXT(context);
	array_init_size(return_value, 4);
	add_assoc_long(return_value, "owners", (zend_long) vo_owners(context->runtime));
	add_assoc_long(return_value, "live", (zend_long) vo_live(context->runtime));
	add_assoc_long(return_value, "snapshots", (zend_long) vo_snapshots(context->runtime));
	add_assoc_long(return_value, "passes", (zend_long) vo_passes(context->runtime));
}

PHP_METHOD(VoZend_Context, failAfter)
{
	zend_long count;
	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_LONG(count)
	ZEND_PARSE_PARAMETERS_END();
	VOZEND_CONTEXT(context);
	vo_fail_after(context->runtime, count < 0 ? SIZE_MAX : (size_t) count);
}

/* Returns the package's status and never throws for it. 7 means a view is
 * pinned by a visit in progress. */
PHP_METHOD(VoZend_Context, destroy)
{
	ZEND_PARSE_PARAMETERS_NONE();
	VOZEND_CONTEXT(context);
	int status = vo_destroy(&context->runtime);
	if (status == VO_OK) {
		context->runtime = NULL;
		vozend_stats.contexts_destroyed++;
	}
	RETURN_LONG(status);
}

PHP_METHOD(VoZend_Context, isOpen)
{
	ZEND_PARSE_PARAMETERS_NONE();
	RETURN_BOOL(vozend_context_from(Z_OBJ_P(ZEND_THIS))->runtime != NULL);
}

static const zend_function_entry vozend_context_methods[] = {
	PHP_ME(VoZend_Context, __construct, arginfo_vozend_construct, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_Context, tree, arginfo_vozend_context_tree, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_Context, entryTrees, arginfo_vozend_context_entries, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_Context, counts, arginfo_vozend_none_array, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_Context, failAfter, arginfo_vozend_fail_after, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_Context, destroy, arginfo_vozend_none_long, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_Context, isOpen, arginfo_vozend_none_bool, ZEND_ACC_PUBLIC)
	PHP_FE_END
};

/* }}} */

/* {{{ VoZend\View */

static zend_object *vozend_view_create(zend_class_entry *ce)
{
	vozend_view *view = zend_object_alloc(sizeof(vozend_view), ce);
	zend_object_std_init(&view->std, ce);
	object_properties_init(&view->std, ce);
	view->std.handlers = &vozend_view_handlers;
	return &view->std;
}

static bool vozend_token_set(const vo_view *token)
{
	return (token->runtime | token->slot | token->generation | token->seal) != 0;
}

static void vozend_view_free(zend_object *object)
{
	vozend_view *view = vozend_view_from(object);
	if (view->owner) {
		/* The context may already be gone at the end of a request. Its
		 * destruction released every token it had handed out. */
		if (view->owner->runtime && vozend_token_set(&view->token) && vo_close(view->owner->runtime, &view->token) == VO_OK) {
			vozend_stats.views_freed++;
		}
		OBJ_RELEASE(&view->owner->std);
		view->owner = NULL;
	}
	zend_object_std_dtor(object);
}

#define VOZEND_VIEW(view, runtime) \
	vozend_view *view = vozend_view_from(Z_OBJ_P(ZEND_THIS)); \
	vo_runtime *runtime = view->owner ? view->owner->runtime : NULL; \
	if (!runtime) { \
		zend_throw_error(NULL, "The context is destroyed"); \
		RETURN_THROWS(); \
	}

ZEND_BEGIN_ARG_WITH_RETURN_OBJ_INFO_EX(arginfo_vozend_view_child, 0, 1, VoZend\\View, 0)
	ZEND_ARG_TYPE_INFO(0, index, IS_LONG, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_OBJ_INFO_EX(arginfo_vozend_view_lookup, 0, 1, VoZend\\View, 0)
	ZEND_ARG_TYPE_INFO(0, key, IS_STRING, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_OBJ_INFO_EX(arginfo_vozend_view_retain, 0, 0, VoZend\\View, 0)
ZEND_END_ARG_INFO()

ZEND_BEGIN_ARG_WITH_RETURN_TYPE_INFO_EX(arginfo_vozend_view_visit, 0, 1, IS_VOID, 0)
	ZEND_ARG_TYPE_INFO(0, callback, IS_CALLABLE, 0)
ZEND_END_ARG_INFO()

PHP_METHOD(VoZend_View, __construct)
{
	ZEND_PARSE_PARAMETERS_NONE();
	zend_throw_error(NULL, "A view comes from a context or from another view");
}

PHP_METHOD(VoZend_View, child)
{
	zend_long index;
	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_LONG(index)
	ZEND_PARSE_PARAMETERS_END();
	VOZEND_VIEW(view, runtime);
	if (index < 0 || index > (zend_long) UINT32_MAX) {
		zend_argument_value_error(1, "must be between 0 and 4294967295");
		RETURN_THROWS();
	}
	vozend_view *child = vozend_view_make(return_value, view->owner, VOZEND_TREE);
	if (!vozend_view_done(return_value, vo_child(runtime, view->token, (uint32_t) index, &child->token), "vo_child")) {
		RETURN_THROWS();
	}
}

PHP_METHOD(VoZend_View, lookup)
{
	zend_string *key;
	probe_scalar_string_t text;
	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_STR(key)
	ZEND_PARSE_PARAMETERS_END();
	VOZEND_VIEW(view, runtime);
	probe_scalar_string_t_init(&text);
	text.data = ZSTR_VAL(key);
	text.length = ZSTR_LEN(key);
	vozend_view *found = vozend_view_make(return_value, view->owner, VOZEND_TREE);
	if (!vozend_view_done(return_value, vo_lookup(runtime, view->token, &text, &found->token), "vo_lookup")) {
		RETURN_THROWS();
	}
}

PHP_METHOD(VoZend_View, retain)
{
	ZEND_PARSE_PARAMETERS_NONE();
	VOZEND_VIEW(view, runtime);
	vozend_view *retained = vozend_view_make(return_value, view->owner, view->shape);
	if (!vozend_view_done(return_value, vo_retain(runtime, view->token, &retained->token), "vo_retain")) {
		RETURN_THROWS();
	}
}

PHP_METHOD(VoZend_View, snapshot)
{
	ZEND_PARSE_PARAMETERS_NONE();
	VOZEND_VIEW(view, runtime);
	if (view->shape == VOZEND_TREE) {
		probe_tree_t output;
		probe_tree_t_init(&output);
		int status = vo_snapshot_tree(runtime, view->token, &output);
		if (status != VO_OK) {
			probe_tree_t_clear(&output);
			vozend_refuse(status, "vo_snapshot_tree");
			RETURN_THROWS();
		}
		VOZEND_READ(vozend_tree_to_zval(&output, return_value), probe_tree_t_clear(&output));
		return;
	}
	probe_tree_entries_t output;
	probe_tree_entries_t_init(&output);
	int status = vo_snapshot_entries(runtime, view->token, &output);
	if (status != VO_OK) {
		probe_tree_entries_t_clear(&output);
		vozend_refuse(status, "vo_snapshot_entries");
		RETURN_THROWS();
	}
	VOZEND_READ(vozend_entries_to_zval(&output, return_value), probe_tree_entries_t_clear(&output));
}

typedef struct {
	zend_fcall_info fci;
	zend_fcall_info_cache fcc;
	bool jumped;
} vozend_visit;

/* The package calls this while it pins the view. Whatever PHP does in the
 * callback, this function returns to the package. */
static void vozend_visit_callback(void *user)
{
	vozend_visit *visit = user;
	zval result;
	ZVAL_UNDEF(&result);
	visit->fci.retval = &result;
#ifdef VOZEND_UNGUARDED
	zend_call_function(&visit->fci, &visit->fcc);
	zval_ptr_dtor(&result);
	return;
#endif
	zend_try {
		/* An exception or exit comes back from here as a pending exception. */
		zend_call_function(&visit->fci, &visit->fcc);
	} zend_catch {
		/* A fatal error is a longjmp. It waits until the package has returned. */
		visit->jumped = true;
	} zend_end_try();
	if (!visit->jumped) {
		zval_ptr_dtor(&result);
	}
}

PHP_METHOD(VoZend_View, visit)
{
	vozend_visit visit;
	memset(&visit, 0, sizeof(visit));
	ZEND_PARSE_PARAMETERS_START(1, 1)
		Z_PARAM_FUNC(visit.fci, visit.fcc)
	ZEND_PARSE_PARAMETERS_END();
	VOZEND_VIEW(view, runtime);
	int status = vo_visit(runtime, view->token, vozend_visit_callback, &visit);
	if (visit.jumped) {
		vozend_stats.jumps_carried++;
		zend_bailout();
	}
	if (EG(exception)) {
		RETURN_THROWS();
	}
	if (status != VO_OK) {
		vozend_refuse(status, "vo_visit");
		RETURN_THROWS();
	}
}

PHP_METHOD(VoZend_View, close)
{
	ZEND_PARSE_PARAMETERS_NONE();
	VOZEND_VIEW(view, runtime);
	bool open = vozend_token_set(&view->token);
	int status = vo_close(runtime, &view->token);
	if (status != VO_OK) {
		vozend_refuse(status, "vo_close");
		RETURN_THROWS();
	}
	if (open) {
		vozend_stats.views_closed++;
	}
}

PHP_METHOD(VoZend_View, isOpen)
{
	ZEND_PARSE_PARAMETERS_NONE();
	RETURN_BOOL(vozend_token_set(&vozend_view_from(Z_OBJ_P(ZEND_THIS))->token));
}

static const zend_function_entry vozend_view_methods[] = {
	PHP_ME(VoZend_View, __construct, arginfo_vozend_construct, ZEND_ACC_PRIVATE)
	PHP_ME(VoZend_View, child, arginfo_vozend_view_child, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_View, lookup, arginfo_vozend_view_lookup, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_View, retain, arginfo_vozend_view_retain, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_View, snapshot, arginfo_vozend_none_array, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_View, visit, arginfo_vozend_view_visit, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_View, close, arginfo_vozend_none_void, ZEND_ACC_PUBLIC)
	PHP_ME(VoZend_View, isOpen, arginfo_vozend_none_bool, ZEND_ACC_PUBLIC)
	PHP_FE_END
};

/* }}} */

static const zend_function_entry vozend_functions[] = {
	PHP_FE(vozend_identity, arginfo_vozend_none_array)
	PHP_FE(vozend_stats, arginfo_vozend_none_array)
	PHP_FE(vozend_live, arginfo_vozend_none_long)
	PHP_FE(vozend_fail_after, arginfo_vozend_fail_after)
	PHP_FE(vozend_checked, arginfo_vozend_checked)
	PHP_FE(vozend_checked_exact, arginfo_vozend_checked_exact)
	PHP_FE(vozend_tree, arginfo_vozend_tree)
	PHP_FE(vozend_entry_trees, arginfo_vozend_pairs)
	PHP_FE(vozend_bad_entries, arginfo_vozend_pairs)
	PHP_FE_END
};

PHP_MINIT_FUNCTION(vozend)
{
	zend_class_entry ce;

	if (probe_open(PROBE_ABI, PROBE_ID) != 0) {
		php_error_docref(NULL, E_CORE_WARNING, "The installed package does not have the identity this module was built for");
		return FAILURE;
	}

	INIT_NS_CLASS_ENTRY(ce, "VoZend", "Refused", NULL);
	vozend_refused_ce = zend_register_internal_class_ex(&ce, spl_ce_RuntimeException);
	vozend_refused_ce->ce_flags |= ZEND_ACC_FINAL;

	INIT_NS_CLASS_ENTRY(ce, "VoZend", "Context", vozend_context_methods);
	vozend_context_ce = zend_register_internal_class(&ce);
	vozend_context_ce->ce_flags |= ZEND_ACC_FINAL | ZEND_ACC_NO_DYNAMIC_PROPERTIES | ZEND_ACC_NOT_SERIALIZABLE;
	vozend_context_ce->create_object = vozend_context_create;
	memcpy(&vozend_context_handlers, &std_object_handlers, sizeof(zend_object_handlers));
	vozend_context_handlers.offset = XtOffsetOf(vozend_context, std);
	vozend_context_handlers.free_obj = vozend_context_free;
	vozend_context_handlers.clone_obj = NULL;

	INIT_NS_CLASS_ENTRY(ce, "VoZend", "View", vozend_view_methods);
	vozend_view_ce = zend_register_internal_class(&ce);
	vozend_view_ce->ce_flags |= ZEND_ACC_FINAL | ZEND_ACC_NO_DYNAMIC_PROPERTIES | ZEND_ACC_NOT_SERIALIZABLE;
	vozend_view_ce->create_object = vozend_view_create;
	memcpy(&vozend_view_handlers, &std_object_handlers, sizeof(zend_object_handlers));
	vozend_view_handlers.offset = XtOffsetOf(vozend_view, std);
	vozend_view_handlers.free_obj = vozend_view_free;
	vozend_view_handlers.clone_obj = NULL;

	return SUCCESS;
}

/* The CLI runs one request per process, so module shutdown comes after
 * every object of that request was freed. VOZEND_REPORT names a file to
 * write what the free handlers did, which no PHP code can observe. */
PHP_MSHUTDOWN_FUNCTION(vozend)
{
	const char *path = getenv("VOZEND_REPORT");
	FILE *report = path && path[0] ? fopen(path, "w") : NULL;
	if (report) {
		fprintf(report,
			"{\"contextsOpened\":%lu,\"contextsDestroyed\":%lu,\"contextsFreed\":%lu,\"contextsLeftBusy\":%lu,"
			"\"ownersReclaimed\":%lu,\"viewsOpened\":%lu,\"viewsClosed\":%lu,\"viewsFreed\":%lu,"
			"\"jumpsCarried\":%lu,\"outputsDropped\":%lu,\"calls\":%lu,\"copiesLive\":%lu}\n",
			(unsigned long) vozend_stats.contexts_opened, (unsigned long) vozend_stats.contexts_destroyed,
			(unsigned long) vozend_stats.contexts_freed, (unsigned long) vozend_stats.contexts_left_busy,
			(unsigned long) vozend_stats.owners_reclaimed, (unsigned long) vozend_stats.views_opened,
			(unsigned long) vozend_stats.views_closed, (unsigned long) vozend_stats.views_freed,
			(unsigned long) vozend_stats.jumps_carried, (unsigned long) vozend_stats.outputs_dropped,
			(unsigned long) vozend_stats.calls, (unsigned long) probe_live());
		fclose(report);
	}
	return SUCCESS;
}

PHP_MINFO_FUNCTION(vozend)
{
	php_info_print_table_start();
	php_info_print_table_row(2, "PROBE_ID", PROBE_ID);
	php_info_print_table_row(2, "VO_COMPONENT", VO_COMPONENT);
	php_info_print_table_end();
}

zend_module_entry vozend_module_entry = {
	STANDARD_MODULE_HEADER,
	"vozend",
	vozend_functions,
	PHP_MINIT(vozend),
	PHP_MSHUTDOWN(vozend),
	NULL,
	NULL,
	PHP_MINFO(vozend),
	"0.1.0",
	STANDARD_MODULE_PROPERTIES
};

ZEND_GET_MODULE(vozend)
