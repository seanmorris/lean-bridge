/** @file Derive opt-in WIT input resources from the same checked native entries as the C SDK. */
import { checkedIssueSource } from "../c/checked-gmp.mjs";
import { publicSlots } from "../c/editor.mjs";
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";

/**
 * Add checked constructors and borrow-only calls without renaming ordinary exports.
 *
 * @param ir - Checked compiler metadata.
 * @param surface - Direct copied exports.
 * @param next - First unused component type index.
 * @param used - Names already claimed in this interface.
 */
export function inputResources(ir, surface, next, used)
{
	const checks = [];
	const reserve = base => {
		let label = base;
		while(used.has(label)) label = "lean-" + label;
		used.add(label);
		return label;
	};
	const issue = {
		index: next, record: true
		, fields: ["argument", "code", "path-json", "parameters-json"].map((witName, index) => {
			const wit = index ? "string" : "u32";
			return { witName, type: { scalarName: index ? "string" : "uint32", wit, wat: wit } };
		})
	};
	for(const [ordinal, fn] of surface.functions.entries())
	{
		const d = fn.declaration;
		const symbol = checkedCallSymbol(fn, nativeFinRefinements(d, ir.types));
		if(!symbol) continue;
		issue.witName ??= reserve("validation-issue");
		issue.wit = issue.witName;
		issue.wat = "$t" + next;
		const index = next + checks.length + 1;
		const witName = reserve(fn.witName + "-input");
		const handle = borrowed => ({
			resource: true, resourceIndex: index, borrowed
			, wit: (borrowed ? "borrow" : "own") + "<" + witName + ">"
			, wat: (borrowed ? "$borrow" : "$own") + index
		});
		const own = handle(false);
		const factory = {
			witName: reserve("try-" + fn.witName), parameters: fn.parameters
			, resultCopy: {
				compound: "result", fields: [{ type: own }, { type: issue }]
				, wit: "result<" + own.wit + ", " + issue.wit + ">"
				, wat: "(result " + own.wat + " (error " + issue.wat + "))"
				, publicWat: "(result $publicOwn" + index + " (error $public" + next + "))"
			}
			, help: "Check and save the inputs without calling " + fn.witName + ". Drop the resource when finished."
		};
		const call = {
			witName: reserve("call-" + fn.witName)
			, parameters: [{ witName: "input", copy: handle(true) }]
			, resultCopy: fn.resultCopy
			, help: "Run " + fn.witName + " with the saved inputs. The call does not consume them."
		};
		checks.push({ ordinal, fn, symbol, index, witName, factory, call });
	}
	return checks.length ? { issue, checks } : null;
}

/**
 * Emit opaque, function-specific handles and an owned rejection value.
 *
 * @param model - Compiled WIT model.
 */
export function checkedHeader(model)
{
	const p = model.surface.prefix + "_wasmtime";
	return `
/** A rejected Lean input. The argument and each array position are zero-based.
 * Path and parameters are JSON. Copy this value to keep it across later calls. */
typedef struct {
  size_t argument;
  char code[81], path[8192], parameters[1024];
} ${p}_issue;
${model.checked.checks.map(({fn}) => {
		const name = p + "_" + fn.field;
		const slots = publicSlots(fn.declaration, model.surface.prefix, true, ["wasmtime_component_val_t"]);
		const args = fn.parameters.map((_, i) => "const wasmtime_component_val_t *" + (slots?.[i] ?? "arg" + i));
		return `typedef struct { uint64_t key; } ${name}_input;
/** Start with a zeroed input. Success saves a copy in this session on this thread.
 * On rejection the input stays empty and issue.code is set.
 * A non-null return is a runtime or conversion failure, not a rejection. */
wasmtime_error_t *${name}_try_new(${p} *session, ${args.join(", ")}, ${name}_input *out, ${p}_issue *issue);
/** Borrow the saved arguments. Delete a successful result with wasmtime_component_val_delete. */
wasmtime_error_t *${name}_call(${p} *session, ${name}_input input, wasmtime_component_val_t *out);
/** Release the input. This invalidates all aliases. */
wasmtime_error_t *${name}_drop(${p} *session, ${name}_input *input);`;
}).join("\n")}
`;
}

const operations = (model, entry) => {
	const {fn, symbol, ordinal, index} = entry;
	const p = model.surface.prefix;
	const args = fn.parameters.map((a,i) => (a.copy.aggregate ? "&" : "") + "a" + i);
	const check = ["NULL", ...args, ...fn.resultType === "void" ? [] : ["NULL"], "&error", "1", "&detail"];
	return `extern ${p}_status ${symbol}(${fn.signature}, int, const char **);
static wasmtime_error_t *lb_try_${index}(void *data, wasmtime_context_t *ctx,
    const wasmtime_component_func_type_t *type, wasmtime_component_val_t *args, size_t n,
    wasmtime_component_val_t *out, size_t count) {
  (void)type;
  if (!lb_current(data) || n != ${args.length} || count != 1)
    return wasmtime_error_new("Invalid checked WIT constructor");
  lb_scope scope = {.remaining = 16u * 1024u * 1024u};
${fn.parameters.map((a,i) => `  ${a.copy.name} a${i} = {0};`).join("\n")}
  if (${fn.parameters.map((a,i) => `!lb_in_${a.copy.index}(&args[${i}], &scope, &a${i})`).join(" || ")}) {
    lb_scope_close(&scope);
    return wasmtime_error_new("Invalid WIT input or conversion limit");
  }
  ${p}_error error = {0};
  const char *detail = NULL;
  ${p}_status status = ${symbol}(${check.join(", ")});
  lb_scope_close(&scope);
  if (status == ${p.toUpperCase()}_STATUS_OK) return lb_save(data, ctx, ${index}, args, n, out);
  if (!detail) return wasmtime_error_new(error.message ? error.message : "Native validation failed");
  ${p}_wasmtime_issue issue = {0};
  if (!lb_check_issue(detail, &issue) || issue.argument >= n)
    return wasmtime_error_new("Malformed Lean rejection");
  return lb_rejected(&issue, out);
}
static wasmtime_error_t *lb_use_${index}(void *data, wasmtime_context_t *ctx,
    const wasmtime_component_func_type_t *type, wasmtime_component_val_t *args, size_t n,
    wasmtime_component_val_t *out, size_t count) {
  if (!lb_current(data) || n != 1 || count != 1)
    return wasmtime_error_new("Invalid checked WIT call");
  lb_saved *item = NULL;
  wasmtime_error_t *err = lb_unwrap_input(data, ctx, args, ${index}, false, &item);
  if (err) return err;
  return lb_call_${ordinal}(NULL, ctx, type, item->args, item->count, out, count);
}`;
};

/**
 * Keep snapshots in the checked session, not its replaceable Wasmtime store.
 *
 * @param model - Compiled WIT model.
 */
export function checkedCallbacks(model)
{
	const p = model.surface.prefix + "_wasmtime";
	return `
#include <errno.h>
#include <pthread.h>
#include <stdatomic.h>
#include <sys/random.h>
#include <unistd.h>
${checkedIssueSource(p)}
typedef wasmtime_component_val_t lb_val;
typedef struct lb_saved {
  uint32_t tag, rep, namespace_id;
  uint64_t key;
  size_t count;
  struct lb_saved *next;
  lb_val args[];
} lb_saved;
typedef struct {
  lb_saved *head;
  uint32_t last, size, namespace_id;
  pid_t pid;
  pthread_t thread;
  atomic_uint refs;
} lb_inputs;
/* Wasmtime host type IDs share a namespace across linkers. Component type
 * indices alone are local to a single component and often start at zero. */
static bool lb_namespace(lb_inputs *pool) {
  ssize_t n;
  do { n = getrandom(&pool->namespace_id, sizeof pool->namespace_id, 0); } while (n < 0 && errno == EINTR);
  pool->namespace_id |= UINT32_C(0x80000000);
  return n == sizeof pool->namespace_id;
}
static bool lb_current(const lb_inputs *pool) {
  return pool && pool->pid == getpid() && pthread_equal(pool->thread, pthread_self());
}
static void lb_free_input(lb_inputs *pool, lb_saved *item) {
  lb_saved **link = &pool->head;
  while (*link != item) link = &(*link)->next;
  *link = item->next;
  --pool->size;
  for (size_t i = 0; i < item->count; ++i) wasmtime_component_val_delete(&item->args[i]);
  free(item);
}
/* Custom linkers can outlive a store or be deleted before it. Wasmtime owns
 * one reference per registered import; the session form embeds its pool. */
static void *lb_share_pool(lb_inputs *pool) {
  if (atomic_load(&pool->refs)) atomic_fetch_add(&pool->refs, 1);
  return pool;
}
static void lb_release_pool(void *data) {
  lb_inputs *pool = data;
  if (!atomic_load(&pool->refs) || atomic_fetch_sub(&pool->refs, 1) != 1) return;
  while (pool->head) lb_free_input(pool, pool->head);
  free(pool);
}
static lb_saved *lb_lookup(lb_inputs *pool, uint32_t tag, uint64_t key) {
  if (!lb_current(pool) || !key) return NULL;
  for (lb_saved *it = pool->head; it; it = it->next)
    if (it->key == key && it->tag == tag) return it;
  return NULL;
}
static wasmtime_error_t *lb_drop_input(void *data, wasmtime_context_t *ctx, uint32_t rep) {
  (void)ctx;
  lb_inputs *pool = data;
  if (!lb_current(pool)) return wasmtime_error_new("Wrong WIT owner");
  for (lb_saved *it = pool->head; it; it = it->next)
    if (it->rep == rep) { lb_free_input(pool, it); return NULL; }
  return wasmtime_error_new("Unknown WIT input");
}
static wasmtime_error_t *lb_wrap_input(wasmtime_context_t *ctx, lb_saved *item, lb_val *out) {
  wasmtime_component_resource_host_t *host = wasmtime_component_resource_host_new(true, item->rep, item->tag ^ item->namespace_id);
  out->kind = WASMTIME_COMPONENT_RESOURCE;
  wasmtime_error_t *err = wasmtime_component_resource_host_to_any(ctx, host, &out->of.resource);
  wasmtime_component_resource_host_delete(host);
  if (err) *out = (lb_val){0};
  return err;
}
static wasmtime_error_t *lb_unwrap_input(lb_inputs *pool, wasmtime_context_t *ctx,
    const lb_val *val, uint32_t tag, bool owned, lb_saved **out) {
  if (!val || val->kind != WASMTIME_COMPONENT_RESOURCE || !val->of.resource ||
      wasmtime_component_resource_any_owned(val->of.resource) != owned)
    return wasmtime_error_new("Invalid WIT input ownership");
  wasmtime_component_resource_host_t *host = NULL;
  wasmtime_error_t *err = wasmtime_component_resource_any_to_host(ctx, val->of.resource, &host);
  if (err) return err;
  uint32_t rep = wasmtime_component_resource_host_rep(host);
  uint32_t actual = wasmtime_component_resource_host_type(host);
  wasmtime_component_resource_host_delete(host);
  for (lb_saved *it = pool->head; it; it = it->next)
    if (it->tag == tag && (tag ^ pool->namespace_id) == actual && it->rep == rep) { *out = it; return NULL; }
  return wasmtime_error_new("Mismatched WIT input");
}
static wasmtime_error_t *lb_save(lb_inputs *pool, wasmtime_context_t *ctx,
    uint32_t tag, lb_val *args, size_t count, lb_val *out) {
  if (pool->size == 4096 || pool->last == UINT32_MAX)
    return wasmtime_error_new("Checked WIT input capacity reached");
  lb_saved *item = calloc(1, sizeof(*item) + count * sizeof(lb_val));
  if (!item) return wasmtime_error_new("Cannot save WIT input");
  ssize_t n;
  do { n = getrandom(&item->key, sizeof item->key, 0); } while (n < 0 && errno == EINTR);
  if (n != sizeof item->key || !item->key || lb_lookup(pool, tag, item->key)) {
    free(item); return wasmtime_error_new("Cannot allocate WIT input identity");
  }
  item->tag = tag;
  item->namespace_id = pool->namespace_id;
  item->rep = ++pool->last;
  item->count = count;
  item->next = pool->head;
  pool->head = item;
  ++pool->size;
  for (size_t i = 0; i < count; ++i) wasmtime_component_val_clone(&args[i], &item->args[i]);
  lb_val resource = {0};
  wasmtime_error_t *err = lb_wrap_input(ctx, item, &resource);
  if (err) { lb_free_input(pool, item); return err; }
  out->kind = WASMTIME_COMPONENT_RESULT;
  out->of.result.is_ok = true;
  out->of.result.val = wasmtime_component_val_new(&resource);
  return NULL;
}
static wasmtime_error_t *lb_rejected(const ${p}_issue *issue, lb_val *out) {
  const char *names[] = {"argument", "code", "path-json", "parameters-json"};
  const char *texts[] = {NULL, issue->code, issue->path, issue->parameters};
  lb_val record = {.kind = WASMTIME_COMPONENT_RECORD};
  wasmtime_component_valrecord_new_uninit(&record.of.record, 4);
  for (size_t i = 0; i < 4; i++) {
    wasm_name_new(&record.of.record.data[i].name, strlen(names[i]), names[i]);
    lb_val *v = &record.of.record.data[i].val;
    if (!i) { v->kind = WASMTIME_COMPONENT_U32; v->of.u32 = (uint32_t)issue->argument; }
    else { v->kind = WASMTIME_COMPONENT_STRING; wasm_name_new(&v->of.string, strlen(texts[i]), texts[i]); }
  }
  out->kind = WASMTIME_COMPONENT_RESULT;
  out->of.result.is_ok = false;
  out->of.result.val = wasmtime_component_val_new(&record);
  return NULL;
}
${model.checked.checks.map(entry => operations(model, entry)).join("\n")}`;
}

/**
 * Wire the checker imports into the component's native interface.
 *
 * @param model - Compiled WIT model.
 */
export const checkedLink = model => model.checked.checks.map(({index, witName, factory, call}) => `
    if (!error) {
      wasmtime_component_resource_type_t *type = wasmtime_component_resource_type_new_host(pool->namespace_id ^ ${index});
      error = wasmtime_component_linker_instance_add_resource(host, "${witName}", ${witName.length}, type, lb_drop_input, lb_share_pool(pool), lb_release_pool);
      wasmtime_component_resource_type_delete(type);
    }
    if (!error) error = wasmtime_component_linker_instance_add_func(host, "${factory.witName}", ${factory.witName.length}, lb_try_${index}, lb_share_pool(pool), lb_release_pool);
    if (!error) error = wasmtime_component_linker_instance_add_func(host, "${call.witName}", ${call.witName.length}, lb_use_${index}, lb_share_pool(pool), lb_release_pool);`).join("");

/**
 * Project canonical result variants into the C embedding API.
 *
 * @param model - Compiled WIT model.
 */
export function checkedClient(model)
{
	const p = model.surface.prefix + "_wasmtime";
	return `
static bool lb_read_rejection(const lb_val *v, ${p}_issue *issue) {
  if (!v || v->kind != WASMTIME_COMPONENT_RECORD || v->of.record.size != 4 ||
      v->of.record.data[0].val.kind != WASMTIME_COMPONENT_U32) return false;
  issue->argument = v->of.record.data[0].val.of.u32;
  char *fields[] = {issue->code, issue->path, issue->parameters};
  const size_t bounds[] = {sizeof issue->code, sizeof issue->path, sizeof issue->parameters};
  for (size_t i = 0; i < 3; ++i) {
    const lb_val *s = &v->of.record.data[i+1].val;
    if (s->kind != WASMTIME_COMPONENT_STRING || !s->of.string.size ||
        s->of.string.size >= bounds[i]) return false;
    memcpy(fields[i], s->of.string.data, s->of.string.size);
  }
  return true;
}
${model.checked.checks.map(({fn, factory, call, index}) => {
		const name = p + "_" + fn.field;
		const args = fn.parameters.map((_, i) => "const lb_val *arg" + i);
		return `wasmtime_error_t *${name}_try_new(${p} *s, ${args.join(", ")}, ${name}_input *out, ${p}_issue *issue) {
  if (issue) *issue = (${p}_issue){0};
  if (!s || !s->store || !lb_current(&s->inputs) || !out || out->key || !issue)
    return wasmtime_error_new("Invalid WIT input destination");
  lb_scope scope = {.remaining = 16u * 1024u * 1024u};
  if (${fn.parameters.map((a,i) => `!arg${i} || !lb_in_${a.copy.index}(arg${i}, &scope, NULL)`).join(" || ")})
    return wasmtime_error_new("Invalid WIT input or conversion limit");
  lb_val args[] = {${fn.parameters.map((_,i) => "*arg" + i).join(", ")}}, result = {0};
  lb_saved *previous = s->inputs.head;
  wasmtime_error_t *err = lb_invoke(s, "${factory.witName}", args, ${args.length}, &result);
  if (!err) {
    if (result.kind != WASMTIME_COMPONENT_RESULT) err = wasmtime_error_new("Invalid checked WIT result");
    else if (result.of.result.is_ok) {
      lb_saved *saved = NULL;
      err = lb_unwrap_input(&s->inputs, wasmtime_store_context(s->store), result.of.result.val, ${index}, true, &saved);
      if (!err && (saved == previous || saved != s->inputs.head)) err = wasmtime_error_new("Invalid WIT snapshot");
      if (!err) out->key = saved->key;
    } else if (!lb_read_rejection(result.of.result.val, issue)) {
      *issue = (${p}_issue){0};
      err = wasmtime_error_new("Malformed WIT rejection");
    }
  }
  if (!out->key && s->inputs.head != previous) lb_free_input(&s->inputs, s->inputs.head);
  wasmtime_component_val_delete(&result);
  return err;
}
wasmtime_error_t *${name}_call(${p} *s, ${name}_input input, lb_val *out) {
  lb_saved *saved = s && s->store ? lb_lookup(&s->inputs, ${index}, input.key) : NULL;
  if (!out || !saved) return wasmtime_error_new("Expired or incompatible WIT input");
  lb_val proxy = {0};
  wasmtime_context_t *ctx = wasmtime_store_context(s->store);
  wasmtime_error_t *err = lb_wrap_input(ctx, saved, &proxy);
  if (err) return err;
  lb_val result = {0};
  err = lb_invoke(s, "${call.witName}", &proxy, 1, &result);
  if (!err) {
    lb_saved *unwrapped = NULL;
    err = lb_unwrap_input(&s->inputs, ctx, &proxy, ${index}, true, &unwrapped);
    if (!err && unwrapped != saved) err = wasmtime_error_new("Invalid WIT input borrow");
  }
  wasmtime_component_val_delete(&proxy);
  if (err) wasmtime_component_val_delete(&result);
  else *out = result;
  return err;
}
wasmtime_error_t *${name}_drop(${p} *s, ${name}_input *input) {
  if (!s || !input || !lb_current(&s->inputs)) return wasmtime_error_new("Invalid WIT input owner");
  if (!input->key) return NULL;
  lb_saved *saved = lb_lookup(&s->inputs, ${index}, input->key);
  if (!saved) return wasmtime_error_new("Expired or incompatible WIT input");
  lb_free_input(&s->inputs, saved);
  input->key = 0;
  return NULL;
}`;
}).join("\n")}
`;
}
