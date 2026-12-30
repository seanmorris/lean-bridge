/*
 * Boundary observations for an installed M4 C package. Only the installed
 * declarations and system headers are used.
 *
 *   ./boundary                  print every observation as one JSON document
 *   ./boundary stack NAME STEPS convert one value in a fresh process and
 *                               print how much stack the call and the
 *                               release of its result used
 *   ./boundary nat LIMBS        convert one natural number of that many
 *                               32-bit limbs and print the processor time
 *
 * A broken invariant ends the run with status 1: a refusal that changes its
 * output or leaves an allocation, a copy with the wrong content, a failed
 * valid call after a refusal. The places where the package draws its lines
 * are printed as found, not asserted.
 */
#define _XOPEN_SOURCE 600
#include <probe.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <ucontext.h>

static unsigned checks, rejected;
#define CHECK(x) do { ++checks; if(!(x)) { fprintf(stderr, "failed at line %d: %s\n", __LINE__, #x); exit(1); } } while(0)

static const uint32_t limb[] = { 27 };
static const probe_scalar_nat_t nat = { .data = limb, .length = 1 };
static const char letter[] = "k";
static const probe_scalar_string_t text = { .data = letter, .length = 1 };

static int number(probe_scalar_nat_t x)
{
	return x.length == 1 && x.data && x.data != limb && x.data[0] == 27;
}
static int string(probe_scalar_string_t x)
{
	return x.length == 1 && x.data && x.data != letter && x.data[0] == 'k';
}

/* Inputs live in caller storage that the package only borrows. */
static void *held[8];
static size_t holding;
static void *keep(size_t count, size_t size)
{
	void *block = calloc(count ? count : 1, size);
	if(!block || holding == sizeof held / sizeof *held)
	{
		fprintf(stderr, "no caller memory for %zu items\n", count);
		exit(1);
	}
	held[holding++] = block;
	return block;
}
static void drop(void)
{
	while(holding) free(held[--holding]);
}

/*
 * Every deep value is one path of single branches. `steps` counts the
 * branches. With `loop`, the last node points back to the first instead of
 * ending, so the value has no end.
 */

/* Tree: a branch holds an array of trees. Two levels per step. */
static const probe_tree_t *tree_path(size_t steps, int loop)
{
	probe_tree_t *nodes = keep(steps + 1, sizeof *nodes);
	for(size_t i = 0; i <= steps; ++i)
	{
		if(i == steps && !loop)
		{
			nodes[i].kind = PROBE_TREE_T_KIND_LEAF;
			nodes[i].cases.leaf.n = nat;
			break;
		}
		nodes[i].kind = PROBE_TREE_T_KIND_CHILDREN;
		nodes[i].cases.children.xs.data = &nodes[i == steps ? 0 : i + 1];
		nodes[i].cases.children.xs.length = 1;
	}
	return nodes;
}
static size_t tree_count(const probe_tree_t *node)
{
	size_t steps = 0;
	while(node->kind == PROBE_TREE_T_KIND_CHILDREN)
	{
		if(node->cases.children.xs.length != 1 || !node->cases.children.xs.data) return SIZE_MAX;
		node = node->cases.children.xs.data;
		++steps;
	}
	return node->kind == PROBE_TREE_T_KIND_LEAF && number(node->cases.leaf.n) ? steps : SIZE_MAX;
}
static const void *tree_build(size_t steps, int loop)
{
	return tree_path(steps, loop);
}
static size_t tree_steps(const void *output)
{
	return tree_count(output);
}
static const void *tree_wide(size_t count)
{
	probe_tree_t *leaves = keep(count, sizeof *leaves), *root = keep(1, sizeof *root);
	for(size_t i = 0; i < count; ++i)
	{
		leaves[i].kind = PROBE_TREE_T_KIND_LEAF;
		leaves[i].cases.leaf.n = nat;
	}
	root->kind = PROBE_TREE_T_KIND_CHILDREN;
	root->cases.children.xs.data = leaves;
	root->cases.children.xs.length = count;
	return root;
}
static size_t tree_width(const void *output)
{
	const probe_tree_t *root = output;
	if(root->kind != PROBE_TREE_T_KIND_CHILDREN) return SIZE_MAX;
	for(size_t i = 0; i < root->cases.children.xs.length; ++i)
		if(tree_count(&root->cases.children.xs.data[i]) != 0) return SIZE_MAX;
	return root->cases.children.xs.length;
}

/* TreeBox: a record around a tree. One level, then two per step. */
static const void *box_build(size_t steps, int loop)
{
	const probe_tree_t *root = tree_path(steps, loop);
	probe_tree_box_t *box = keep(1, sizeof *box);
	box->item = *root;
	return box;
}
static size_t box_steps(const void *output)
{
	return tree_count(&((const probe_tree_box_t *)output)->item);
}

/* TreeEntries: a record, an array and a pair around a tree. */
static const void *entries_build(size_t steps, int loop)
{
	const probe_tree_t *root = tree_path(steps, loop);
	probe_graph_9e320bfe2751d12fe65a_t *pair = keep(1, sizeof *pair);
	probe_tree_entries_t *entries = keep(1, sizeof *entries);
	pair->fst = text;
	pair->snd = *root;
	entries->pairs.data = pair;
	entries->pairs.length = 1;
	return entries;
}
static size_t entries_steps(const void *output)
{
	const probe_tree_entries_t *entries = output;
	if(entries->pairs.length != 1 || !entries->pairs.data || !string(entries->pairs.data[0].fst)) return SIZE_MAX;
	return tree_count(&entries->pairs.data[0].snd);
}
static const void *entries_wide(size_t count)
{
	probe_graph_9e320bfe2751d12fe65a_t *pairs = keep(count, sizeof *pairs);
	probe_tree_entries_t *entries = keep(1, sizeof *entries);
	for(size_t i = 0; i < count; ++i)
	{
		pairs[i].fst = text;
		pairs[i].snd.kind = PROBE_TREE_T_KIND_LEAF;
		pairs[i].snd.cases.leaf.n = nat;
	}
	entries->pairs.data = pairs;
	entries->pairs.length = count;
	return entries;
}
static size_t entries_width(const void *output)
{
	const probe_tree_entries_t *entries = output;
	for(size_t i = 0; i < entries->pairs.length; ++i)
		if(!string(entries->pairs.data[i].fst) || tree_count(&entries->pairs.data[i].snd) != 0) return SIZE_MAX;
	return entries->pairs.length;
}

/* Outline: a branch holds a Children record that holds the array. Three levels per step. */
static const void *outline_build(size_t steps, int loop)
{
	probe_outline_t *nodes = keep(steps + 1, sizeof *nodes);
	for(size_t i = 0; i <= steps; ++i)
	{
		if(i == steps && !loop)
		{
			nodes[i].kind = PROBE_OUTLINE_T_KIND_TIP;
			nodes[i].cases.tip.n = nat;
			break;
		}
		nodes[i].kind = PROBE_OUTLINE_T_KIND_NODE;
		nodes[i].cases.node.children.items.data = &nodes[i == steps ? 0 : i + 1];
		nodes[i].cases.node.children.items.length = 1;
	}
	return nodes;
}
static size_t outline_count(const probe_outline_t *node)
{
	size_t steps = 0;
	while(node->kind == PROBE_OUTLINE_T_KIND_NODE)
	{
		if(node->cases.node.children.items.length != 1 || !node->cases.node.children.items.data) return SIZE_MAX;
		node = node->cases.node.children.items.data;
		++steps;
	}
	return node->kind == PROBE_OUTLINE_T_KIND_TIP && number(node->cases.tip.n) ? steps : SIZE_MAX;
}
static size_t outline_steps(const void *output)
{
	return outline_count(output);
}
static const void *outline_wide(size_t count)
{
	probe_outline_t *tips = keep(count, sizeof *tips), *root = keep(1, sizeof *root);
	for(size_t i = 0; i < count; ++i)
	{
		tips[i].kind = PROBE_OUTLINE_T_KIND_TIP;
		tips[i].cases.tip.n = nat;
	}
	root->kind = PROBE_OUTLINE_T_KIND_NODE;
	root->cases.node.children.items.data = tips;
	root->cases.node.children.items.length = count;
	return root;
}
static size_t outline_width(const void *output)
{
	const probe_outline_t *root = output;
	if(root->kind != PROBE_OUTLINE_T_KIND_NODE) return SIZE_MAX;
	for(size_t i = 0; i < root->cases.node.children.items.length; ++i)
		if(outline_count(&root->cases.node.children.items.data[i]) != 0) return SIZE_MAX;
	return root->cases.node.children.items.length;
}

/* NestedTree: a branch holds an Entries record, its array and a pair. Four levels per step. */
static const void *nested_build(size_t steps, int loop)
{
	probe_nested_tree_t *root = keep(1, sizeof *root), *node = root;
	probe_graph_dd733bc1d12cd8b38110_t *pairs = keep(steps + 1, sizeof *pairs);
	for(size_t i = 0; i < steps + (loop ? 1 : 0); ++i)
	{
		node->kind = PROBE_NESTED_TREE_T_KIND_BRANCH;
		node->cases.branch.children.pairs.data = &pairs[i == steps ? 0 : i];
		node->cases.branch.children.pairs.length = 1;
		if(i == steps) return root;
		pairs[i].fst = text;
		node = &pairs[i].snd;
	}
	node->kind = PROBE_NESTED_TREE_T_KIND_LEAF;
	node->cases.leaf.n = nat;
	return root;
}
static size_t nested_count(const probe_nested_tree_t *node)
{
	size_t steps = 0;
	while(node->kind == PROBE_NESTED_TREE_T_KIND_BRANCH)
	{
		const probe_graph_4f7888c2505210126f11_t *pairs = &node->cases.branch.children.pairs;
		if(pairs->length != 1 || !pairs->data || !string(pairs->data[0].fst)) return SIZE_MAX;
		node = &pairs->data[0].snd;
		++steps;
	}
	return node->kind == PROBE_NESTED_TREE_T_KIND_LEAF && number(node->cases.leaf.n) ? steps : SIZE_MAX;
}
static size_t nested_steps(const void *output)
{
	return nested_count(output);
}
static const void *nested_wide(size_t count)
{
	probe_graph_dd733bc1d12cd8b38110_t *pairs = keep(count, sizeof *pairs);
	probe_nested_tree_t *root = keep(1, sizeof *root);
	for(size_t i = 0; i < count; ++i)
	{
		pairs[i].fst = text;
		pairs[i].snd.kind = PROBE_NESTED_TREE_T_KIND_LEAF;
		pairs[i].snd.cases.leaf.n = nat;
	}
	root->kind = PROBE_NESTED_TREE_T_KIND_BRANCH;
	root->cases.branch.children.pairs.data = pairs;
	root->cases.branch.children.pairs.length = count;
	return root;
}
static size_t nested_width(const void *output)
{
	const probe_nested_tree_t *root = output;
	if(root->kind != PROBE_NESTED_TREE_T_KIND_BRANCH) return SIZE_MAX;
	const probe_graph_4f7888c2505210126f11_t *pairs = &root->cases.branch.children.pairs;
	for(size_t i = 0; i < pairs->length; ++i)
		if(!string(pairs->data[i].fst) || nested_count(&pairs->data[i].snd) != 0) return SIZE_MAX;
	return pairs->length;
}

/*
 * A record that reaches the next record of the same type through an option.
 * Two levels per step. FILL sets a node's own fields and GOOD checks them.
 */
#define LINKED(NAME, NODE, LINK, FIELD, FILL, GOOD) \
static const void *NAME##_build(size_t steps, int loop) \
{ \
	NODE *nodes = keep(steps + 1, sizeof *nodes); \
	LINK *links = keep(steps + 1, sizeof *links); \
	for(size_t i = 0; i <= steps; ++i) \
	{ \
		FILL(nodes[i]); \
		nodes[i].FIELD = &links[i]; \
		if(i == steps && !loop) break; \
		links[i].has_value = 1; \
		links[i].value = &nodes[i == steps ? 0 : i + 1]; \
	} \
	return nodes; \
} \
static size_t NAME##_steps(const void *output) \
{ \
	const NODE *node = output; \
	for(size_t steps = 0;; ++steps) \
	{ \
		if(!GOOD(*node) || !node->FIELD || node->FIELD->has_value > 1) return SIZE_MAX; \
		if(!node->FIELD->has_value) return steps; \
		if(!(node = node->FIELD->value)) return SIZE_MAX; \
	} \
}
#define ITEM_NAT(node) (node).item = nat
#define ITEM_TEXT(node) (node).item = text
#define PAYLOAD(node) (node).to_parent.payload = nat
#define GOOD_NAT(node) number((node).item)
#define GOOD_TEXT(node) string((node).item)
#define GOOD_PAYLOAD(node) number((node).to_parent.payload)
LINKED(nat_chain, probe_nat_chain_t, probe_graph_743ff7eb74707479bda4_t, tail, ITEM_NAT, GOOD_NAT)
LINKED(direct_chain, probe_chain_nat_x4714c02ae5a1_t, probe_graph_1442a2157c0d5a471eb1_t, tail, ITEM_NAT, GOOD_NAT)
LINKED(text_chain, probe_text_chain_t, probe_graph_67fa3230988de12bcbd7_t, tail, ITEM_TEXT, GOOD_TEXT)
LINKED(inherited, probe_nat_child_t, probe_graph_a15b9e0be7eaf25dca2a_t, next, PAYLOAD, GOOD_PAYLOAD)

/*
 * Two record types that reach each other through options. Even steps are
 * type A and odd steps are type B, so a looping value needs an odd count.
 */
#define MUTUAL(NAME, A, LINK_A, B, LINK_B, FILL_A, GOOD_A, FILL_B, GOOD_B) \
static const void *NAME##_build(size_t steps, int loop) \
{ \
	A *a = keep(steps / 2 + 1, sizeof *a); \
	B *b = keep(steps / 2 + 1, sizeof *b); \
	LINK_A *from_a = keep(steps / 2 + 1, sizeof *from_a); \
	LINK_B *from_b = keep(steps / 2 + 1, sizeof *from_b); \
	for(size_t i = 0; i <= steps; ++i) \
	{ \
		const int last = i == steps; \
		if(i % 2 == 0) \
		{ \
			FILL_A(a[i / 2]); \
			a[i / 2].next = &from_a[i / 2]; \
			if(last) break; \
			from_a[i / 2].has_value = 1; \
			from_a[i / 2].value = &b[i / 2]; \
		} \
		else \
		{ \
			FILL_B(b[i / 2]); \
			b[i / 2].next = &from_b[i / 2]; \
			if(last && !loop) break; \
			from_b[i / 2].has_value = 1; \
			from_b[i / 2].value = &a[last ? 0 : i / 2 + 1]; \
		} \
	} \
	return a; \
} \
static size_t NAME##_steps(const void *output) \
{ \
	const A *a = output; \
	for(size_t steps = 0;; steps += 2) \
	{ \
		if(!GOOD_A(*a) || !a->next || a->next->has_value > 1) return SIZE_MAX; \
		if(!a->next->has_value) return steps; \
		const B *b = a->next->value; \
		if(!b || !GOOD_B(*b) || !b->next || b->next->has_value > 1) return SIZE_MAX; \
		if(!b->next->has_value) return steps + 1; \
		if(!(a = b->next->value)) return SIZE_MAX; \
	} \
}
#define NOTHING(node) (void)(node)
#define ANY(node) 1
#define VALUE(node) (node).value = nat
#define GOOD_VALUE(node) number((node).value)
MUTUAL(both, probe_even_t, probe_graph_6389df0f512823a70112_t, probe_odd_t, probe_graph_c3da546f39008afe1569_t
	, NOTHING, ANY, NOTHING, ANY)
MUTUAL(left, probe_left_nat_t, probe_graph_27b0c2ffff762a485d75_t, probe_right_nat_xacdd2451aa4a_t
	, probe_graph_48fa19bb77f2c3ecda55_t, VALUE, GOOD_VALUE, NOTHING, ANY)
MUTUAL(right, probe_right_nat_t, probe_graph_217912c7e3354aeb0301_t, probe_left_nat_x6e43cc965486_t
	, probe_graph_3e004953e0ab097134d5_t, NOTHING, ANY, VALUE, GOOD_VALUE)

/* Every operation here returns its argument, so input and output share a type. */
#define ECHO(NAME, OP, TYPE) \
static uint32_t NAME##_call(const void *input, void *output) \
{ \
	return probe_##OP##_graph((const TYPE *)input, (TYPE *)output); \
} \
static void NAME##_clear(void *output) \
{ \
	TYPE##_clear((TYPE *)output); \
}
ECHO(tree, tree, probe_tree_t)
ECHO(box, box, probe_tree_box_t)
ECHO(entries, entries, probe_tree_entries_t)
ECHO(outline, outline, probe_outline_t)
ECHO(nested, nested, probe_nested_tree_t)
ECHO(nat_chain, nat_chain, probe_nat_chain_t)
ECHO(direct_chain, direct_chain, probe_chain_nat_x4714c02ae5a1_t)
ECHO(text_chain, text_chain, probe_text_chain_t)
ECHO(inherited, inherited, probe_nat_child_t)
ECHO(both, both, probe_even_t)
ECHO(left, left, probe_left_nat_t)
ECHO(right, right, probe_right_nat_t)

typedef struct
{
	const char *name;
	size_t size;
	const void *(*build)(size_t steps, int loop);
	uint32_t (*call)(const void *input, void *output);
	void (*clear)(void *output);
	size_t (*steps)(const void *output);
	const void *(*wide)(size_t count);
	size_t (*width)(const void *output);
} shape;
#define SHAPE(NAME, PUBLIC, TYPE, WIDE, WIDTH) \
	{ PUBLIC, sizeof(TYPE), NAME##_build, NAME##_call, NAME##_clear, NAME##_steps, WIDE, WIDTH }
static const shape shapes[] = {
	SHAPE(tree, "tree", probe_tree_t, tree_wide, tree_width)
	, SHAPE(box, "box", probe_tree_box_t, NULL, NULL)
	, SHAPE(entries, "entries", probe_tree_entries_t, entries_wide, entries_width)
	, SHAPE(outline, "outline", probe_outline_t, outline_wide, outline_width)
	, SHAPE(nested, "nested", probe_nested_tree_t, nested_wide, nested_width)
	, SHAPE(nat_chain, "natChain", probe_nat_chain_t, NULL, NULL)
	, SHAPE(direct_chain, "directChain", probe_chain_nat_x4714c02ae5a1_t, NULL, NULL)
	, SHAPE(text_chain, "textChain", probe_text_chain_t, NULL, NULL)
	, SHAPE(inherited, "inherited", probe_nat_child_t, NULL, NULL)
	, SHAPE(both, "both", probe_even_t, NULL, NULL)
	, SHAPE(left, "left", probe_left_nat_t, NULL, NULL)
	, SHAPE(right, "right", probe_right_nat_t, NULL, NULL)
};
static const size_t shape_count = sizeof shapes / sizeof *shapes;

/* After a refusal the next ordinary call must still work. */
static void recover(void)
{
	probe_checked_nat_t input = { .item = nat, .count = nat }, output = { 0 };
	CHECK(!probe_checked_graph(&input, &output));
	CHECK(number(output.item) && number(output.count));
	probe_checked_nat_t_clear(&output);
	CHECK(probe_live() == 0);
}

/*
 * Call once with a zeroed output. A copy must have the expected size and its
 * allocations must be gone after clearing twice. A refusal must leave the
 * output zeroed and no allocation behind.
 */
static uint32_t attempt(const shape *s, const void *input, size_t (*measure)(const void *), size_t expected, size_t *live)
{
	unsigned char *output = calloc(2, s->size);
	CHECK(output != NULL);
	const uint32_t status = s->call(input, output);
	if(status)
	{
		CHECK(!memcmp(output, output + s->size, s->size));
		CHECK(probe_live() == 0);
	}
	else
	{
		CHECK(measure(output) == expected);
		if(live) *live = probe_live();
		s->clear(output);
		s->clear(output);
		CHECK(probe_live() == 0);
	}
	free(output);
	return status;
}

/* A call that must be refused, into an output filled with a pattern it must not touch. */
static uint32_t refuse(const shape *s, const void *input)
{
	const size_t owner = 2 * sizeof(void *);
	unsigned char *output = calloc(2, s->size);
	CHECK(output != NULL);
	memset(output + owner, 0xa5, s->size - owner);
	memcpy(output + s->size, output, s->size);
	const uint32_t status = s->call(input, output);
	CHECK(status != 0);
	CHECK(!memcmp(output, output + s->size, s->size));
	CHECK(probe_live() == 0);
	free(output);
	++rejected;
	recover();
	return status;
}

static uint32_t deep(const shape *s, size_t steps, size_t *live)
{
	const uint32_t status = attempt(s, s->build(steps, 0), s->steps, steps, live);
	drop();
	return status;
}
static uint32_t broad(const shape *s, size_t count, size_t *live)
{
	const uint32_t status = attempt(s, s->wide(count), s->width, count, live);
	drop();
	return status;
}

/* The largest accepted size, found without assuming where the line is. */
static size_t largest(const shape *s, uint32_t (*try)(const shape *, size_t, size_t *), size_t cap)
{
	size_t low = 0, high = 1;
	CHECK(try(s, 0, NULL) == 0);
	while(high <= cap && try(s, high, NULL) == 0)
	{
		low = high;
		high *= 2;
	}
	CHECK(high <= cap);
	while(high - low > 1)
	{
		const size_t middle = low + (high - low) / 2;
		if(try(s, middle, NULL) == 0) low = middle;
		else high = middle;
	}
	return low;
}

/*
 * Fail each allocation of one conversion in turn. Every failure must leave
 * the output zeroed and nothing allocated. Returns how many allocations the
 * whole conversion asks for.
 */
static size_t sweep(const shape *s, size_t steps, uint32_t *failure)
{
	const void *input = s->build(steps, 0);
	size_t requests = 0;
	for(;; ++requests)
	{
		CHECK(requests < 100000);
		probe_fail_after(requests);
		const uint32_t status = attempt(s, input, s->steps, steps, NULL);
		probe_fail_after(SIZE_MAX);
		if(!status) break;
		CHECK(requests == 0 || status == *failure);
		*failure = status;
		++rejected;
		recover();
	}
	drop();
	return requests;
}

static void depth(const shape *s, int last)
{
	const size_t most = largest(s, deep, 1 << 16);
	size_t live = 0;
	uint32_t failure = 0;
	CHECK(deep(s, most, &live) == 0);
	const uint32_t excess = refuse(s, s->build(most + 1, 0));
	drop();
	CHECK(deep(s, most, NULL) == 0);
	const uint32_t far = refuse(s, s->build(100000, 0));
	drop();
	const uint32_t cycle = refuse(s, s->build(3, 1));
	drop();
	CHECK(deep(s, most, NULL) == 0);
	const size_t requests = sweep(s, most, &failure);
	printf("    {\"operation\":\"%s\",\"largest\":%zu,\"live\":%zu,\"requests\":%zu,\"failedRequestStatus\":%u"
		",\"excessStatus\":%u,\"farStatus\":%u,\"cycleStatus\":%u}%s\n"
		, s->name, most, live, requests, (unsigned)failure, (unsigned)excess, (unsigned)far, (unsigned)cycle
		, last ? "" : ",");
}

static void width(const shape *s, int last)
{
	const size_t most = largest(s, broad, 1 << 22);
	size_t live = 0;
	CHECK(broad(s, most, &live) == 0);
	const uint32_t excess = refuse(s, s->wide(most + 1));
	drop();
	CHECK(broad(s, most, NULL) == 0);
	printf("    {\"operation\":\"%s\",\"largest\":%zu,\"live\":%zu,\"excessStatus\":%u}%s\n"
		, s->name, most, live, (unsigned)excess, last ? "" : ",");
}

/* One text of `length` bytes through `standard`. */
static uint32_t text_bytes(const shape *s, size_t length, size_t *live)
{
	char *data = keep(length, 1);
	probe_eq_box_stringto_beq_x69293ace6600_t input = { 0 }, output = { 0 }, zero = { 0 };
	(void)s;
	memset(data, 'x', length);
	input.item.data = data;
	input.item.length = length;
	const uint32_t status = probe_standard_graph(&input, &output);
	if(status)
	{
		CHECK(!memcmp(&output, &zero, sizeof output));
		CHECK(probe_live() == 0);
	}
	else
	{
		CHECK(output.item.length == length && output.item.data != data);
		CHECK(!length || !memcmp(output.item.data, data, length));
		if(live) *live = probe_live();
		probe_eq_box_stringto_beq_x69293ace6600_t_clear(&output);
		CHECK(probe_live() == 0);
	}
	drop();
	return status;
}

/* One natural number of `length` 32-bit limbs through `bare`. */
static uint32_t nat_limbs(const shape *s, size_t length, size_t *live)
{
	uint32_t *data = keep(length, sizeof *data);
	probe_box_nat_x147a015d954d_t input = { 0 }, output = { 0 }, zero = { 0 };
	(void)s;
	for(size_t i = 0; i < length; ++i) data[i] = (uint32_t)(i + 1);
	input.item.data = data;
	input.item.length = length;
	const uint32_t status = probe_bare_graph(&input, &output);
	if(status)
	{
		CHECK(!memcmp(&output, &zero, sizeof output));
		CHECK(probe_live() == 0);
	}
	else
	{
		CHECK(output.item.length == length && (!length || output.item.data != data));
		CHECK(!length || !memcmp(output.item.data, data, length * sizeof *data));
		if(live) *live = probe_live();
		probe_box_nat_x147a015d954d_t_clear(&output);
		CHECK(probe_live() == 0);
	}
	drop();
	return status;
}

/* The longest text is found exactly. Copying a text costs time in proportion to its length. */
static void longest_text(void)
{
	const size_t most = largest(NULL, text_bytes, (size_t)1 << 28);
	size_t live = 0;
	CHECK(text_bytes(NULL, most, &live) == 0);
	const uint32_t excess = text_bytes(NULL, most + 1, NULL);
	CHECK(excess != 0);
	++rejected;
	recover();
	CHECK(text_bytes(NULL, most, NULL) == 0);
	printf("    {\"operation\":\"standard\",\"unit\":\"UTF-8 bytes in one text\",\"largest\":%zu,\"live\":%zu"
		",\"excessStatus\":%u},\n", most, live, (unsigned)excess);
}

/*
 * Converting a natural number costs time that grows with the square of its
 * length, so there is no search here: one moderate number that must be
 * copied, and one whose limbs alone are larger than the whole byte budget.
 */
static void large_nat(void)
{
	const size_t sample = 4096, beyond = ((size_t)1 << 22) + 1;
	size_t live = 0;
	CHECK(nat_limbs(NULL, sample, &live) == 0);
	const uint32_t excess = nat_limbs(NULL, beyond, NULL);
	CHECK(excess != 0);
	++rejected;
	recover();
	CHECK(nat_limbs(NULL, sample, NULL) == 0);
	printf("    {\"operation\":\"bare\",\"unit\":\"32-bit limbs in one natural number\",\"accepted\":%zu,\"live\":%zu"
		",\"refused\":%zu,\"refusedStatus\":%u}\n", sample, live, beyond, (unsigned)excess);
}

/*
 * `resultOnly` builds a record that holds its argument twice, so its result
 * is larger than its argument. It is the one operation in the package that
 * grows a value, and it grows a number, not a recursive value.
 */
static void growth(void)
{
	const size_t length = 4096;
	uint32_t *data = keep(length, sizeof *data);
	probe_scalar_nat_t input = { .data = data, .length = length };
	probe_graph_6a1b31801492cd56e588_t output = { 0 };
	for(size_t i = 0; i < length; ++i) data[i] = (uint32_t)(i + 1);
	CHECK(!probe_result_only_graph(&input, &output));
	CHECK(output.has_value == 1);
	CHECK(output.value.item.length == length && output.value.count.length == length);
	CHECK(output.value.item.data != data && output.value.count.data != data);
	CHECK(output.value.item.data != output.value.count.data);
	CHECK(!memcmp(output.value.item.data, data, length * sizeof *data));
	CHECK(!memcmp(output.value.count.data, data, length * sizeof *data));
	const size_t live = probe_live();
	probe_graph_6a1b31801492cd56e588_t_clear(&output);
	CHECK(probe_live() == 0);
	drop();
	printf("    {\"operation\":\"resultOnly\",\"limbs\":%zu,\"resultLimbs\":%zu,\"live\":%zu}\n"
		, length, 2 * length, live);
}

static int nat_time(const char *count)
{
	char *end = NULL;
	const size_t length = (size_t)strtoull(count, &end, 10);
	if(!*count || *end)
	{
		fprintf(stderr, "Use: boundary nat LIMBS\n");
		return 2;
	}
	const clock_t started = clock();
	const uint32_t status = nat_limbs(NULL, length, NULL);
	const double milliseconds = 1000.0 * (double)(clock() - started) / CLOCKS_PER_SEC;
	recover();
	printf("{\"operation\":\"bare\",\"limbs\":%zu,\"status\":%u,\"processorMs\":%.1f}\n"
		, length, (unsigned)status, milliseconds);
	return 0;
}

/*
 * Stack use is measured on a block this file owns. The block is filled with
 * a pattern, one call runs on it in the same thread, and the bytes that lost
 * the pattern are counted from the far end.
 */
static ucontext_t home, away;
static struct
{
	const shape *s;
	const void *input;
	void *output;
	uint32_t status;
	int clear;
} job;
static void on_block(void)
{
	if(job.clear) job.s->clear(job.output);
	else job.status = job.s->call(job.input, job.output);
}
static size_t touched(const unsigned char *block, size_t size)
{
	size_t untouched = 0;
	while(untouched < size && block[untouched] == 0xa5) ++untouched;
	CHECK(untouched > 4096);
	return size - untouched;
}
static size_t stack_used(int clear)
{
	static unsigned char block[1 << 20];
	memset(block, 0xa5, sizeof block);
	CHECK(!getcontext(&away));
	away.uc_stack.ss_sp = block;
	away.uc_stack.ss_size = sizeof block;
	away.uc_link = &home;
	job.clear = clear;
	makecontext(&away, on_block, 0);
	CHECK(!swapcontext(&home, &away));
	return touched(block, sizeof block);
}

static int stack(const char *name, const char *count)
{
	const shape *s = NULL;
	for(size_t i = 0; i < shape_count; ++i)
		if(!strcmp(shapes[i].name, name)) s = &shapes[i];
	char *end = NULL;
	const size_t steps = (size_t)strtoull(count, &end, 10);
	if(!s || !*count || *end)
	{
		fprintf(stderr, "Use: boundary stack NAME STEPS\n");
		return 2;
	}
	/* The first call of a process also starts the runtime. Keep that out of the figure. */
	CHECK(deep(s, 0, NULL) == 0);
	job.s = s;
	job.input = s->build(steps, 0);
	job.output = calloc(1, s->size);
	CHECK(job.output != NULL);
	const size_t call = stack_used(0);
	if(!job.status) CHECK(s->steps(job.output) == steps);
	const size_t live = probe_live();
	const size_t clear = stack_used(1);
	CHECK(probe_live() == 0);
	recover();
	printf("{\"operation\":\"%s\",\"steps\":%zu,\"status\":%u,\"live\":%zu"
		",\"stackBytes\":{\"call\":%zu,\"clear\":%zu}}\n"
		, s->name, steps, (unsigned)job.status, live, call, clear);
	free(job.output);
	drop();
	return 0;
}

int main(int argc, char **argv)
{
	CHECK(!probe_open(PROBE_ABI, PROBE_ID));
	if(argc == 4 && !strcmp(argv[1], "stack")) return stack(argv[2], argv[3]);
	if(argc == 3 && !strcmp(argv[1], "nat")) return nat_time(argv[2]);
	if(argc != 1)
	{
		fprintf(stderr, "Use: boundary, boundary stack NAME STEPS, or boundary nat LIMBS\n");
		return 2;
	}
	printf("{\n  \"host\": \"c\",\n  \"depth\": [\n");
	for(size_t i = 0; i < shape_count; ++i) depth(&shapes[i], i + 1 == shape_count);
	printf("  ],\n  \"width\": [\n");
	size_t arrays = 0, printed = 0;
	for(size_t i = 0; i < shape_count; ++i) arrays += shapes[i].wide != NULL;
	for(size_t i = 0; i < shape_count; ++i)
		if(shapes[i].wide) width(&shapes[i], ++printed == arrays);
	printf("  ],\n  \"bytes\": [\n");
	longest_text();
	large_nat();
	printf("  ],\n  \"growth\": [\n");
	growth();
	CHECK(probe_live() == 0);
	printf("  ],\n  \"checks\": %u,\n  \"rejected\": %u,\n  \"live\": %zu\n}\n", checks, rejected, probe_live());
	return 0;
}
