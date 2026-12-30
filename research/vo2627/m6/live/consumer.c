/*
 * Independent C11 caller for the installed View interface of VO #2680. It
 * uses only the installed headers: <views.h> and the M5 graph types.
 *
 * It was written from the header and the stated rules, not from the runtime.
 * A failed check ends the run with status 1 and names its line. On success it
 * prints one JSON line with the number of checks and of refusals.
 *
 * Where the interface names the status of a refusal, the exact status is
 * required: a stale token, a busy context, a rejected constructor, a missing
 * key, a failed allocation, an invalid value and a value over the limits.
 * Everywhere else any refusal is accepted, marked ANY below.
 *
 * A comment that starts with "Assumed" marks a reading the rules do not
 * state outright.
 */
#include <views.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef probe_graph_9e320bfe2751d12fe65a_t pair;
typedef probe_graph_dd733bc1d12cd8b38110_t nested_pair;

static unsigned checks, rejected;
static vo_runtime *rt;
#define CHECK(x) do { ++checks; if(!(x)) { fprintf(stderr, "failed at line %d: %s\n", __LINE__, #x); exit(1); } } while(0)
enum { ANY = -1 };

static const vo_view none;
static int same_token(vo_view a, vo_view b)
{
	return a.runtime == b.runtime && a.slot == b.slot && a.generation == b.generation && a.seal == b.seal;
}
static int blank(vo_view v)
{
	return same_token(v, none);
}

/* Fixtures. The package only borrows them. */
#define TEXT(s) { .data = (s), .length = sizeof(s) - 1 }
static const uint32_t limbs[] = { 3, 5, 7, 11, 13 };
static const uint32_t words[129] = { [0] = 91, [128] = 1 };
static const probe_scalar_string_t key_empty = TEXT(""), key_a = TEXT("a"), key_b = TEXT("b"), key_c = TEXT("c");
static const probe_scalar_string_t key_k = TEXT("k"), key_nul = TEXT("\0"), key_absent = TEXT("absent");
static const probe_scalar_string_t key_broken = TEXT("\xed\xa0\x80");

static probe_scalar_nat_t nat(const uint32_t *data, size_t length)
{
	probe_scalar_nat_t n;
	memset(&n, 0, sizeof n);
	n.data = data;
	n.length = length;
	return n;
}
static probe_tree_t leaf(const uint32_t *data, size_t length)
{
	probe_tree_t t;
	memset(&t, 0, sizeof t);
	t.kind = PROBE_TREE_T_KIND_LEAF;
	t.cases.leaf.n = nat(data, length);
	return t;
}
static probe_tree_t branch(const probe_tree_t *items, size_t length)
{
	probe_tree_t t;
	memset(&t, 0, sizeof t);
	t.kind = PROBE_TREE_T_KIND_CHILDREN;
	t.cases.children.xs.data = items;
	t.cases.children.xs.length = length;
	return t;
}
static pair entry(probe_scalar_string_t key, probe_tree_t value)
{
	pair p;
	memset(&p, 0, sizeof p);
	p.fst = key;
	p.snd = value;
	return p;
}
static probe_tree_entries_t entries(const pair *pairs, size_t length)
{
	probe_tree_entries_t e;
	memset(&e, 0, sizeof e);
	e.pairs.data = pairs;
	e.pairs.length = length;
	return e;
}
static probe_nested_tree_t nested_leaf(const uint32_t *data, size_t length)
{
	probe_nested_tree_t t;
	memset(&t, 0, sizeof t);
	t.kind = PROBE_NESTED_TREE_T_KIND_LEAF;
	t.cases.leaf.n = nat(data, length);
	return t;
}
static probe_nested_tree_t nested_branch(const nested_pair *pairs, size_t length)
{
	probe_nested_tree_t t;
	memset(&t, 0, sizeof t);
	t.kind = PROBE_NESTED_TREE_T_KIND_BRANCH;
	t.cases.branch.children.pairs.data = pairs;
	t.cases.branch.children.pairs.length = length;
	return t;
}
static nested_pair nested_entry(probe_scalar_string_t key, probe_nested_tree_t value)
{
	nested_pair p;
	memset(&p, 0, sizeof p);
	p.fst = key;
	p.snd = value;
	return p;
}
static probe_checked_nat_t checked(probe_scalar_nat_t item, probe_scalar_nat_t count)
{
	probe_checked_nat_t c;
	memset(&c, 0, sizeof c);
	c.item = item;
	c.count = count;
	return c;
}

static probe_checked_nat_t f_checked;
static probe_tree_t f_deep[1], f_items[3], f_tree, f_other;
static pair f_flat_pairs[3], f_sorted_pairs[3];
static probe_tree_entries_t f_flat, f_dict;
static nested_pair f_inner_pairs[1], f_outer_pairs[2];
static probe_nested_tree_t f_nested, f_nested_other;
static void fixtures(void)
{
	f_checked = checked(nat(words, 129), nat(&limbs[1], 1));
	f_deep[0] = leaf(words, 129);
	f_items[0] = leaf(&limbs[0], 1);
	f_items[1] = leaf(&limbs[1], 1);
	f_items[2] = branch(f_deep, 1);
	f_tree = branch(f_items, 3);
	f_other = leaf(&limbs[4], 1);
	/* Plain pairs keep their order and may repeat a key. */
	f_flat_pairs[0] = entry(key_b, f_items[0]);
	f_flat_pairs[1] = entry(key_a, f_tree);
	f_flat_pairs[2] = entry(key_b, f_items[1]);
	f_flat = entries(f_flat_pairs, 3);
	/* A dictionary in its canonical order, by Unicode scalar value. */
	f_sorted_pairs[0] = entry(key_empty, f_items[1]);
	f_sorted_pairs[1] = entry(key_a, f_tree);
	f_sorted_pairs[2] = entry(key_b, f_items[0]);
	f_dict = entries(f_sorted_pairs, 3);
	f_inner_pairs[0] = nested_entry(key_k, nested_leaf(words, 129));
	f_outer_pairs[0] = nested_entry(key_a, nested_branch(f_inner_pairs, 1));
	f_outer_pairs[1] = nested_entry(key_b, nested_leaf(&limbs[2], 1));
	f_nested = nested_branch(f_outer_pairs, 2);
	f_nested_other = nested_leaf(&limbs[3], 1);
}

static int nat_same(probe_scalar_nat_t a, probe_scalar_nat_t b)
{
	return a.length == b.length && (!a.length || !memcmp(a.data, b.data, a.length * sizeof *a.data));
}
static int text_same(probe_scalar_string_t a, probe_scalar_string_t b)
{
	return a.length == b.length && (!a.length || !memcmp(a.data, b.data, a.length));
}
static int checked_same(const probe_checked_nat_t *a, const probe_checked_nat_t *b)
{
	return nat_same(a->item, b->item) && nat_same(a->count, b->count);
}
static int tree_same(const probe_tree_t *a, const probe_tree_t *b)
{
	if(a->kind != b->kind) return 0;
	if(a->kind == PROBE_TREE_T_KIND_LEAF) return nat_same(a->cases.leaf.n, b->cases.leaf.n);
	if(a->kind != PROBE_TREE_T_KIND_CHILDREN) return 0;
	if(a->cases.children.xs.length != b->cases.children.xs.length) return 0;
	for(size_t i = 0; i < a->cases.children.xs.length; ++i)
		if(!tree_same(&a->cases.children.xs.data[i], &b->cases.children.xs.data[i])) return 0;
	return 1;
}
static int entries_same(const probe_tree_entries_t *a, const probe_tree_entries_t *b)
{
	if(a->pairs.length != b->pairs.length) return 0;
	for(size_t i = 0; i < a->pairs.length; ++i)
	{
		if(!text_same(a->pairs.data[i].fst, b->pairs.data[i].fst)) return 0;
		if(!tree_same(&a->pairs.data[i].snd, &b->pairs.data[i].snd)) return 0;
	}
	return 1;
}
static int nested_same(const probe_nested_tree_t *a, const probe_nested_tree_t *b)
{
	if(a->kind != b->kind) return 0;
	if(a->kind == PROBE_NESTED_TREE_T_KIND_LEAF) return nat_same(a->cases.leaf.n, b->cases.leaf.n);
	if(a->kind != PROBE_NESTED_TREE_T_KIND_BRANCH) return 0;
	const size_t length = a->cases.branch.children.pairs.length;
	if(length != b->cases.branch.children.pairs.length) return 0;
	for(size_t i = 0; i < length; ++i)
	{
		const nested_pair *x = &a->cases.branch.children.pairs.data[i], *y = &b->cases.branch.children.pairs.data[i];
		if(!text_same(x->fst, y->fst) || !nested_same(&x->snd, &y->snd)) return 0;
	}
	return 1;
}

typedef struct { size_t owners, live, snapshots, passes; } tally;
static tally now(void)
{
	const tally t = { vo_owners(rt), vo_live(rt), vo_snapshots(rt), vo_passes(rt) };
	return t;
}
static int steady(tally before)
{
	return vo_owners(rt) == before.owners && vo_live(rt) == before.live;
}

/* After a refusal the next ordinary sequence must still work and leave nothing behind. */
static void recover(void)
{
	const tally before = now();
	vo_view v = none;
	probe_checked_nat_t copy;
	memset(&copy, 0, sizeof copy);
	CHECK(vo_checked(rt, &f_checked, &v) == VO_OK);
	CHECK(vo_snapshot_checked(rt, v, &copy) == VO_OK);
	CHECK(checked_same(&copy, &f_checked));
	probe_checked_nat_t_clear(&copy);
	CHECK(vo_close(rt, &v) == VO_OK);
	CHECK(steady(before));
}

static void verdict(int status, int code, vo_view out)
{
	CHECK(code == ANY ? status != VO_OK : status == code);
	CHECK(blank(out));
	++rejected;
	recover();
}
/* A call that must be refused and must leave the view `out` zeroed. */
#define REFUSED(call, code) do { vo_view out = none; const int status_ = (call); verdict(status_, (code), out); } while(0)
/* The same call with its next allocation made to fail. The injection stays on until it is reset. */
#define FAILS(call) do { \
	vo_view out = none; \
	vo_fail_after(rt, 0); \
	const int status_ = (call); \
	vo_fail_after(rt, SIZE_MAX); \
	verdict(status_, VO_ALLOC, out); \
} while(0)

/*
 * A snapshot that must match, and one that must be refused into a zeroed
 * output. Asking for VO_ALLOC makes the snapshot's own allocation fail.
 */
#define SNAPSHOTS(NAME, TYPE, SAME) \
static void NAME##_is(vo_view v, const TYPE *expected) \
{ \
	TYPE copy; \
	memset(&copy, 0, sizeof copy); \
	CHECK(vo_snapshot_##NAME(rt, v, &copy) == VO_OK); \
	CHECK(SAME(&copy, expected)); \
	TYPE##_clear(&copy); \
	TYPE##_clear(&copy); \
} \
static void no_##NAME(vo_view v, int code) \
{ \
	TYPE copy, zero; \
	memset(&copy, 0, sizeof copy); \
	memset(&zero, 0, sizeof zero); \
	if(code == VO_ALLOC) vo_fail_after(rt, 0); \
	const int status = vo_snapshot_##NAME(rt, v, &copy); \
	if(code == VO_ALLOC) vo_fail_after(rt, SIZE_MAX); \
	CHECK(code == ANY ? status != VO_OK : status == code); \
	CHECK(!memcmp(&copy, &zero, sizeof copy)); \
	++rejected; \
	recover(); \
}
SNAPSHOTS(checked, probe_checked_nat_t, checked_same)
SNAPSHOTS(tree, probe_tree_t, tree_same)
SNAPSHOTS(entries, probe_tree_entries_t, entries_same)
SNAPSHOTS(nested, probe_nested_tree_t, nested_same)

static const unsigned sites[] = { VO_CHECKED, VO_TREE, VO_ENTRIES, VO_NESTED, VO_ENTRY_TREES, VO_HASH_TREES, VO_NESTED_TREES };
enum { SITES = sizeof sites / sizeof *sites };

/* A fresh root at one site, from the fixture of that site. */
static vo_view root_at(unsigned site)
{
	vo_view v = none;
	int status = VO_INVALID;
	if(site == VO_CHECKED) status = vo_checked(rt, &f_checked, &v);
	if(site == VO_TREE) status = vo_tree(rt, &f_tree, &v);
	if(site == VO_ENTRIES) status = vo_entries(rt, site, &f_flat, &v);
	if(site == VO_ENTRY_TREES || site == VO_HASH_TREES) status = vo_entries(rt, site, &f_dict, &v);
	if(site == VO_NESTED || site == VO_NESTED_TREES) status = vo_nested(rt, site, &f_nested, &v);
	CHECK(status == VO_OK);
	CHECK(!blank(v));
	return v;
}
static void matches(unsigned site, vo_view v)
{
	if(site == VO_CHECKED) checked_is(v, &f_checked);
	if(site == VO_TREE) tree_is(v, &f_tree);
	if(site == VO_ENTRIES) entries_is(v, &f_flat);
	if(site == VO_ENTRY_TREES || site == VO_HASH_TREES) entries_is(v, &f_dict);
	if(site == VO_NESTED || site == VO_NESTED_TREES) nested_is(v, &f_nested);
}

static void opening(void)
{
	vo_runtime *r = NULL;
	CHECK(vo_open(VO_ABI + 1, VO_COMPONENT, &r) != VO_OK && r == NULL);
	CHECK(vo_open(VO_ABI, "another component", &r) != VO_OK && r == NULL);
	rejected += 2;
	CHECK(vo_open(VO_ABI, VO_COMPONENT, &rt) == VO_OK && rt != NULL);
	CHECK(vo_owners(rt) == 0 && vo_live(rt) == 0);
	recover();
}

/* A closed token is zeroed and closes again. A copy kept from before fails. */
static void tokens(void)
{
	const tally start = now();
	vo_view root = none, again = none;
	probe_tree_t copy;
	memset(&copy, 0, sizeof copy);
	CHECK(vo_tree(rt, &f_tree, &root) == VO_OK && !blank(root));
	CHECK(vo_owners(rt) == start.owners + 1 && vo_live(rt) == start.live + 1);
	/* A snapshot is a detached copy the caller owns. */
	CHECK(vo_snapshot_tree(rt, root, &copy) == VO_OK);
	CHECK(tree_same(&copy, &f_tree));
	CHECK(copy.cases.children.xs.data != f_tree.cases.children.xs.data);
	CHECK(vo_snapshots(rt) > start.snapshots);
	CHECK(vo_owners(rt) == start.owners + 1 && vo_live(rt) == start.live + 1);
	vo_view stale = root;
	const vo_view kept = root;
	CHECK(vo_close(rt, &root) == VO_OK && blank(root));
	CHECK(vo_close(rt, &root) == VO_OK && blank(root));
	CHECK(steady(start));
	/* The snapshot outlives the view it was taken from. */
	CHECK(tree_same(&copy, &f_tree));
	probe_tree_t_clear(&copy);
	REFUSED(vo_close(rt, &stale), VO_STALE);
	CHECK(same_token(stale, kept));
	no_tree(stale, VO_STALE);
	REFUSED(vo_retain(rt, stale, &out), VO_STALE);
	REFUSED(vo_child(rt, stale, 0, &out), VO_STALE);
	REFUSED(vo_pass(rt, VO_TREE, stale, &out), VO_STALE);
	/* A new owner may take the freed slot. The old token must not reach it. */
	CHECK(vo_tree(rt, &f_other, &again) == VO_OK);
	CHECK(!same_token(again, stale));
	no_tree(stale, VO_STALE);
	REFUSED(vo_close(rt, &stale), VO_STALE);
	tree_is(again, &f_other);
	CHECK(vo_close(rt, &again) == VO_OK && blank(again));
	CHECK(steady(start));
}

/* Children borrow from their anchor and expire with it. A retained child owns itself. */
static void borrows(void)
{
	const tally start = now();
	vo_view root = none, first = none, third = none, inner = none, kept = none, under = none;
	CHECK(vo_tree(rt, &f_tree, &root) == VO_OK);
	CHECK(vo_child(rt, root, 0, &first) == VO_OK && !blank(first));
	CHECK(vo_child(rt, root, 2, &third) == VO_OK && !blank(third));
	CHECK(vo_child(rt, third, 0, &inner) == VO_OK && !blank(inner));
	CHECK(vo_owners(rt) == start.owners + 1 && vo_live(rt) == start.live + 4);
	tree_is(first, &f_items[0]);
	tree_is(third, &f_items[2]);
	tree_is(inner, &f_deep[0]);
	REFUSED(vo_child(rt, root, 3, &out), ANY);
	REFUSED(vo_child(rt, first, 0, &out), ANY);
	CHECK(vo_retain(rt, third, &kept) == VO_OK && !blank(kept) && !same_token(kept, third));
	CHECK(vo_owners(rt) == start.owners + 2 && vo_live(rt) == start.live + 5);
	CHECK(vo_close(rt, &root) == VO_OK && blank(root));
	no_tree(first, VO_STALE);
	no_tree(third, VO_STALE);
	no_tree(inner, VO_STALE);
	REFUSED(vo_child(rt, third, 0, &out), VO_STALE);
	REFUSED(vo_retain(rt, inner, &out), VO_STALE);
	CHECK(vo_owners(rt) == start.owners + 1 && vo_live(rt) == start.live + 1);
	tree_is(kept, &f_items[2]);
	/* Assumed: a borrow can be closed on its own, and its anchor stays. */
	CHECK(vo_child(rt, kept, 0, &under) == VO_OK);
	CHECK(vo_owners(rt) == start.owners + 1 && vo_live(rt) == start.live + 2);
	const vo_view old = under;
	CHECK(vo_close(rt, &under) == VO_OK && blank(under));
	CHECK(vo_owners(rt) == start.owners + 1 && vo_live(rt) == start.live + 1);
	no_tree(old, VO_STALE);
	tree_is(kept, &f_items[2]);
	CHECK(vo_close(rt, &kept) == VO_OK);
	CHECK(steady(start));
}

/* A visited view is pinned while its callback runs. */
struct visit
{
	vo_view *view;
	struct visit *inner;
	int close;
	int calls, busy, kept, nested, closed;
};
static void on_visit(void *user)
{
	struct visit *seen = user;
	vo_runtime *alias = rt;
	++seen->calls;
	seen->busy = vo_destroy(&alias);
	seen->kept = alias == rt;
	seen->nested = seen->inner ? vo_visit(rt, *seen->view, on_visit, seen->inner) : VO_OK;
	seen->closed = seen->close ? vo_close(rt, seen->view) : VO_OK;
}
static void visits(void)
{
	const tally start = now();
	vo_view root = none;
	CHECK(vo_tree(rt, &f_tree, &root) == VO_OK);
	const vo_view copy = root;
	struct visit inner = { .view = &root }, outer = { .view = &root, .inner = &inner, .close = 1 };
	struct visit never = { .view = &root };
	CHECK(vo_visit(rt, root, on_visit, &outer) == VO_OK);
	CHECK(outer.calls == 1 && inner.calls == 1);
	/* The context cannot be destroyed from inside a callback. */
	CHECK(outer.busy == VO_BUSY && outer.kept);
	CHECK(inner.busy == VO_BUSY && inner.kept);
	rejected += 2;
	CHECK(outer.nested == VO_OK);
	/* Closing the visited view inside its callback is allowed. */
	CHECK(outer.closed == VO_OK && blank(root));
	CHECK(steady(start));
	no_tree(copy, VO_STALE);
	REFUSED(vo_visit(rt, copy, on_visit, &never), VO_STALE);
	CHECK(never.calls == 0);
	recover();
}

/* Passing back needs the exact site and makes a new owner without a snapshot. */
static void passes(void)
{
	for(size_t i = 0; i < SITES; ++i)
	{
		const tally start = now();
		vo_view root = root_at(sites[i]), passed = none;
		matches(sites[i], root);
		for(size_t j = 0; j < SITES; ++j)
			if(j != i) REFUSED(vo_pass(rt, sites[j], root, &out), ANY);
		REFUSED(vo_pass(rt, 0, root, &out), ANY);
		REFUSED(vo_pass(rt, VO_NESTED_TREES + 1, root, &out), ANY);
		const tally before = now();
		CHECK(vo_pass(rt, sites[i], root, &passed) == VO_OK);
		CHECK(!blank(passed) && !same_token(passed, root));
		CHECK(vo_owners(rt) == before.owners + 1 && vo_live(rt) == before.live + 1);
		CHECK(vo_passes(rt) == before.passes + 1 && vo_snapshots(rt) == before.snapshots);
		matches(sites[i], passed);
		matches(sites[i], root);
		CHECK(vo_close(rt, &root) == VO_OK);
		matches(sites[i], passed);
		CHECK(vo_close(rt, &passed) == VO_OK);
		CHECK(steady(start));
	}
	/* A child of plain pairs is a tree. */
	const tally start = now();
	vo_view flat = root_at(VO_ENTRIES), child = none, passed = none;
	CHECK(vo_child(rt, flat, 1, &child) == VO_OK);
	tree_is(child, &f_tree);
	REFUSED(vo_pass(rt, VO_ENTRIES, child, &out), ANY);
	REFUSED(vo_pass(rt, VO_ENTRY_TREES, child, &out), ANY);
	const tally before = now();
	CHECK(vo_pass(rt, VO_TREE, child, &passed) == VO_OK);
	CHECK(vo_passes(rt) == before.passes + 1 && vo_snapshots(rt) == before.snapshots);
	CHECK(vo_owners(rt) == before.owners + 1);
	CHECK(vo_close(rt, &flat) == VO_OK);
	no_tree(child, VO_STALE);
	tree_is(passed, &f_tree);
	CHECK(vo_close(rt, &passed) == VO_OK);
	CHECK(steady(start));
}

/* A constructor is checked at the root and again on an edit. */
static void checked_edits(void)
{
	const tally start = now();
	const probe_checked_nat_t next = checked(nat(&limbs[2], 1), nat(&limbs[3], 1));
	const probe_checked_nat_t zero_count = checked(nat(&limbs[2], 1), nat(NULL, 0));
	vo_view root = root_at(VO_CHECKED), edited = none;
	REFUSED(vo_checked(rt, &zero_count, &out), VO_REJECTED);
	CHECK(vo_replace_fields(rt, root, &next, &edited) == VO_OK);
	CHECK(!blank(edited) && !same_token(edited, root));
	CHECK(vo_owners(rt) == start.owners + 2);
	checked_is(edited, &next);
	checked_is(root, &f_checked);
	REFUSED(vo_replace_fields(rt, root, &zero_count, &out), VO_REJECTED);
	checked_is(root, &f_checked);
	/* A checked record has no children, elements or keys. */
	REFUSED(vo_child(rt, root, 0, &out), ANY);
	REFUSED(vo_replace_element(rt, root, 0, edited, &out), ANY);
	REFUSED(vo_replace_variant(rt, root, edited, &out), ANY);
	REFUSED(vo_lookup(rt, root, &key_a, &out), ANY);
	no_tree(root, ANY);
	CHECK(vo_close(rt, &root) == VO_OK);
	checked_is(edited, &next);
	CHECK(vo_close(rt, &edited) == VO_OK);
	CHECK(steady(start));
}

/* An edit makes a new root. The view it started from and the view it took a part from stay as they were. */
static void tree_edits(void)
{
	const tally start = now();
	const probe_tree_t replaced_items[3] = { f_items[0], f_other, f_items[2] };
	const probe_tree_t replaced = branch(replaced_items, 3);
	vo_view root = root_at(VO_TREE), other = none, edited = none, swapped = none, wrong = root_at(VO_CHECKED);
	CHECK(vo_tree(rt, &f_other, &other) == VO_OK);
	CHECK(vo_replace_element(rt, root, 1, other, &edited) == VO_OK);
	CHECK(!blank(edited) && !same_token(edited, root) && !same_token(edited, other));
	tree_is(edited, &replaced);
	tree_is(root, &f_tree);
	tree_is(other, &f_other);
	/* Assumed: replacing the variant gives a root with the value of the view that was passed in. */
	CHECK(vo_replace_variant(rt, root, other, &swapped) == VO_OK);
	tree_is(swapped, &f_other);
	tree_is(root, &f_tree);
	CHECK(vo_owners(rt) == start.owners + 5);
	REFUSED(vo_replace_element(rt, root, 3, other, &out), ANY);
	REFUSED(vo_replace_element(rt, other, 0, root, &out), ANY);
	REFUSED(vo_replace_element(rt, root, 0, wrong, &out), ANY);
	REFUSED(vo_replace_variant(rt, root, wrong, &out), ANY);
	REFUSED(vo_replace_fields(rt, root, &f_checked, &out), ANY);
	REFUSED(vo_lookup(rt, root, &key_a, &out), ANY);
	REFUSED(vo_insert(rt, root, &key_a, other, &out), ANY);
	REFUSED(vo_remove(rt, root, &key_a, &out), ANY);
	no_checked(root, ANY);
	no_entries(root, ANY);
	tree_is(root, &f_tree);
	/* The edited root does not depend on either view it was made from. */
	CHECK(vo_close(rt, &root) == VO_OK);
	CHECK(vo_close(rt, &other) == VO_OK);
	tree_is(edited, &replaced);
	tree_is(swapped, &f_other);
	CHECK(vo_close(rt, &edited) == VO_OK);
	CHECK(vo_close(rt, &swapped) == VO_OK);
	CHECK(vo_close(rt, &wrong) == VO_OK);
	CHECK(steady(start));
}

/* Plain pairs: replace a value by index, keep order and repeated keys, no dictionary operations. */
static void pair_edits(void)
{
	const tally start = now();
	const pair replaced_pairs[3] = { f_flat_pairs[0], f_flat_pairs[1], entry(key_b, f_other) };
	const probe_tree_entries_t replaced = entries(replaced_pairs, 3);
	vo_view root = root_at(VO_ENTRIES), other = none, edited = none, child = none;
	CHECK(vo_tree(rt, &f_other, &other) == VO_OK);
	entries_is(root, &f_flat);
	CHECK(vo_child(rt, root, 2, &child) == VO_OK);
	tree_is(child, &f_items[1]);
	/* Assumed: replacing a pair by index replaces its value and keeps its key. */
	CHECK(vo_replace_element(rt, root, 2, other, &edited) == VO_OK);
	entries_is(edited, &replaced);
	entries_is(root, &f_flat);
	REFUSED(vo_replace_element(rt, root, 3, other, &out), ANY);
	REFUSED(vo_child(rt, root, 3, &out), ANY);
	REFUSED(vo_lookup(rt, root, &key_a, &out), ANY);
	REFUSED(vo_insert(rt, root, &key_c, other, &out), ANY);
	REFUSED(vo_remove(rt, root, &key_a, &out), ANY);
	REFUSED(vo_replace_variant(rt, root, other, &out), ANY);
	no_tree(root, ANY);
	no_nested(root, ANY);
	CHECK(vo_close(rt, &root) == VO_OK);
	no_tree(child, VO_STALE);
	entries_is(edited, &replaced);
	CHECK(vo_close(rt, &edited) == VO_OK);
	CHECK(vo_close(rt, &other) == VO_OK);
	CHECK(steady(start));
}

/* The nested tree as plain data: replace the variant or a pair by index. */
static void nested_edits(void)
{
	const tally start = now();
	const nested_pair replaced_pairs[2] = { nested_entry(key_a, f_nested_other), f_outer_pairs[1] };
	const probe_nested_tree_t replaced = nested_branch(replaced_pairs, 2);
	vo_view root = root_at(VO_NESTED), other = none, edited = none, swapped = none, child = none, tree = root_at(VO_TREE);
	CHECK(vo_nested(rt, VO_NESTED, &f_nested_other, &other) == VO_OK);
	CHECK(vo_child(rt, root, 0, &child) == VO_OK);
	nested_is(child, &f_outer_pairs[0].snd);
	CHECK(vo_replace_element(rt, root, 0, other, &edited) == VO_OK);
	nested_is(edited, &replaced);
	nested_is(root, &f_nested);
	CHECK(vo_replace_variant(rt, root, other, &swapped) == VO_OK);
	nested_is(swapped, &f_nested_other);
	nested_is(root, &f_nested);
	REFUSED(vo_replace_element(rt, root, 2, other, &out), ANY);
	REFUSED(vo_replace_element(rt, root, 0, tree, &out), ANY);
	REFUSED(vo_replace_variant(rt, root, tree, &out), ANY);
	REFUSED(vo_lookup(rt, root, &key_a, &out), ANY);
	REFUSED(vo_insert(rt, root, &key_c, other, &out), ANY);
	REFUSED(vo_remove(rt, root, &key_a, &out), ANY);
	no_entries(root, ANY);
	CHECK(vo_close(rt, &root) == VO_OK);
	no_nested(child, VO_STALE);
	nested_is(edited, &replaced);
	CHECK(vo_close(rt, &edited) == VO_OK);
	CHECK(vo_close(rt, &swapped) == VO_OK);
	CHECK(vo_close(rt, &other) == VO_OK);
	CHECK(vo_close(rt, &tree) == VO_OK);
	CHECK(steady(start));
}

/* A dictionary site: unique keys in canonical order, lookup, insert of an absent key, removal of a present one. */
static void dictionary_edits(unsigned site)
{
	const tally start = now();
	const pair unordered[3] = { f_sorted_pairs[2], f_sorted_pairs[0], f_sorted_pairs[1] };
	const pair repeated[3] = { f_sorted_pairs[2], f_sorted_pairs[1], f_sorted_pairs[2] };
	const pair grown_pairs[5] = {
		entry(key_nul, f_other), f_sorted_pairs[0], f_sorted_pairs[1], f_sorted_pairs[2], entry(key_c, f_other)
	};
	const pair shrunk_pairs[2] = { f_sorted_pairs[0], f_sorted_pairs[2] };
	const probe_tree_entries_t given = entries(unordered, 3), twice = entries(repeated, 3);
	const probe_tree_entries_t with_c = entries(&grown_pairs[1], 4), shrunk = entries(shrunk_pairs, 2);
	const probe_tree_entries_t empty = entries(NULL, 0);
	vo_view root = none, other = none, found = none, grown = none, less = none, bare = none, only = none;
	CHECK(vo_entries(rt, site, &given, &root) == VO_OK);
	entries_is(root, &f_dict);
	REFUSED(vo_entries(rt, site, &twice, &out), VO_REJECTED);
	CHECK(vo_tree(rt, &f_other, &other) == VO_OK);
	CHECK(vo_lookup(rt, root, &key_a, &found) == VO_OK && !blank(found));
	CHECK(vo_owners(rt) == start.owners + 2 && vo_live(rt) == start.live + 3);
	tree_is(found, &f_tree);
	REFUSED(vo_lookup(rt, root, &key_absent, &out), VO_MISSING);
	REFUSED(vo_lookup(rt, root, &key_broken, &out), ANY);
	CHECK(vo_insert(rt, root, &key_c, other, &grown) == VO_OK);
	entries_is(grown, &with_c);
	entries_is(root, &f_dict);
	REFUSED(vo_insert(rt, root, &key_a, other, &out), ANY);
	REFUSED(vo_insert(rt, root, &key_broken, other, &out), ANY);
	REFUSED(vo_insert(rt, root, &key_c, root, &out), ANY);
	CHECK(vo_remove(rt, root, &key_a, &less) == VO_OK);
	entries_is(less, &shrunk);
	entries_is(root, &f_dict);
	REFUSED(vo_remove(rt, root, &key_absent, &out), VO_MISSING);
	REFUSED(vo_remove(rt, less, &key_a, &out), VO_MISSING);
	REFUSED(vo_lookup(rt, less, &key_a, &out), VO_MISSING);
	/* An empty dictionary, and a key that holds a NUL. */
	CHECK(vo_entries(rt, site, &empty, &bare) == VO_OK);
	entries_is(bare, &empty);
	REFUSED(vo_lookup(rt, bare, &key_empty, &out), VO_MISSING);
	CHECK(vo_insert(rt, bare, &key_nul, other, &only) == VO_OK);
	entries_is(only, &(probe_tree_entries_t){ .pairs = { .data = grown_pairs, .length = 1 } });
	/* The site offers no edit by position or of the whole value. */
	REFUSED(vo_replace_element(rt, root, 0, other, &out), ANY);
	REFUSED(vo_replace_variant(rt, root, other, &out), ANY);
	no_tree(root, ANY);
	/* What was looked up is borrowed from the dictionary it came from. */
	tree_is(found, &f_tree);
	CHECK(vo_close(rt, &root) == VO_OK);
	no_tree(found, VO_STALE);
	entries_is(grown, &with_c);
	entries_is(less, &shrunk);
	CHECK(vo_close(rt, &grown) == VO_OK);
	CHECK(vo_close(rt, &less) == VO_OK);
	CHECK(vo_close(rt, &bare) == VO_OK);
	CHECK(vo_close(rt, &only) == VO_OK);
	CHECK(vo_close(rt, &other) == VO_OK);
	CHECK(steady(start));
}

/* The nested dictionary: each branch is a dictionary of nested trees. */
static void nested_dictionary_edits(void)
{
	const tally start = now();
	const nested_pair unordered[2] = { f_outer_pairs[1], f_outer_pairs[0] };
	const nested_pair repeated[2] = { f_outer_pairs[1], f_outer_pairs[1] };
	const nested_pair grown_pairs[3] = { f_outer_pairs[0], f_outer_pairs[1], nested_entry(key_c, f_nested_other) };
	const probe_nested_tree_t given = nested_branch(unordered, 2), twice = nested_branch(repeated, 2);
	const probe_nested_tree_t grown_value = nested_branch(grown_pairs, 3), shrunk = nested_branch(&f_outer_pairs[1], 1);
	vo_view root = none, other = none, found = none, deeper = none, grown = none, less = none, swapped = none;
	CHECK(vo_nested(rt, VO_NESTED_TREES, &given, &root) == VO_OK);
	nested_is(root, &f_nested);
	REFUSED(vo_nested(rt, VO_NESTED_TREES, &twice, &out), VO_REJECTED);
	CHECK(vo_nested(rt, VO_NESTED_TREES, &f_nested_other, &other) == VO_OK);
	CHECK(vo_lookup(rt, root, &key_a, &found) == VO_OK);
	nested_is(found, &f_outer_pairs[0].snd);
	CHECK(vo_lookup(rt, found, &key_k, &deeper) == VO_OK);
	nested_is(deeper, &f_inner_pairs[0].snd);
	REFUSED(vo_lookup(rt, root, &key_absent, &out), VO_MISSING);
	REFUSED(vo_lookup(rt, found, &key_a, &out), VO_MISSING);
	/* A leaf has no keys. */
	REFUSED(vo_lookup(rt, other, &key_a, &out), ANY);
	REFUSED(vo_insert(rt, other, &key_a, root, &out), ANY);
	REFUSED(vo_remove(rt, other, &key_a, &out), ANY);
	CHECK(vo_insert(rt, root, &key_c, other, &grown) == VO_OK);
	nested_is(grown, &grown_value);
	nested_is(root, &f_nested);
	REFUSED(vo_insert(rt, root, &key_a, other, &out), ANY);
	CHECK(vo_remove(rt, root, &key_a, &less) == VO_OK);
	nested_is(less, &shrunk);
	REFUSED(vo_remove(rt, root, &key_absent, &out), VO_MISSING);
	CHECK(vo_replace_variant(rt, root, other, &swapped) == VO_OK);
	nested_is(swapped, &f_nested_other);
	nested_is(root, &f_nested);
	no_entries(root, ANY);
	CHECK(vo_close(rt, &root) == VO_OK);
	no_nested(found, VO_STALE);
	no_nested(deeper, VO_STALE);
	nested_is(grown, &grown_value);
	nested_is(less, &shrunk);
	CHECK(vo_close(rt, &grown) == VO_OK);
	CHECK(vo_close(rt, &less) == VO_OK);
	CHECK(vo_close(rt, &swapped) == VO_OK);
	CHECK(vo_close(rt, &other) == VO_OK);
	CHECK(steady(start));
}

/* A constructor is told its site. Only its own sites are accepted. */
static void constructors(void)
{
	for(size_t i = 0; i < SITES; ++i)
	{
		const unsigned site = sites[i];
		if(site != VO_ENTRIES && site != VO_ENTRY_TREES && site != VO_HASH_TREES)
			REFUSED(vo_entries(rt, site, &f_dict, &out), ANY);
		if(site != VO_NESTED && site != VO_NESTED_TREES)
			REFUSED(vo_nested(rt, site, &f_nested, &out), ANY);
	}
	REFUSED(vo_entries(rt, 0, &f_dict, &out), ANY);
	REFUSED(vo_nested(rt, VO_NESTED_TREES + 1, &f_nested, &out), ANY);
}

/* A failed allocation changes nothing, and the next call works. */
static void faults(void)
{
	const tally start = now();
	vo_view root = root_at(VO_TREE), other = root_at(VO_TREE), dict = root_at(VO_ENTRY_TREES), child = none;
	vo_view first = none, second = none;
	CHECK(vo_child(rt, root, 0, &child) == VO_OK);
	const tally held = now();
	FAILS(vo_tree(rt, &f_tree, &out));
	FAILS(vo_retain(rt, child, &out));
	FAILS(vo_pass(rt, VO_TREE, root, &out));
	FAILS(vo_replace_element(rt, root, 0, other, &out));
	FAILS(vo_replace_variant(rt, root, other, &out));
	FAILS(vo_insert(rt, dict, &key_c, other, &out));
	FAILS(vo_remove(rt, dict, &key_a, &out));
	FAILS(vo_checked(rt, &f_checked, &out));
	no_tree(root, VO_ALLOC);
	no_entries(dict, VO_ALLOC);
	CHECK(steady(held));
	CHECK(vo_passes(rt) == held.passes);
	/* One allocation is let through, then the next one fails. */
	vo_fail_after(rt, 1);
	CHECK(vo_tree(rt, &f_other, &first) == VO_OK);
	const int status = vo_tree(rt, &f_other, &second);
	vo_fail_after(rt, SIZE_MAX);
	verdict(status, VO_ALLOC, second);
	tree_is(first, &f_other);
	CHECK(vo_close(rt, &first) == VO_OK);
	/* Everything held before the failures is as it was. */
	tree_is(root, &f_tree);
	tree_is(other, &f_tree);
	tree_is(child, &f_items[0]);
	entries_is(dict, &f_dict);
	CHECK(vo_close(rt, &root) == VO_OK);
	CHECK(vo_close(rt, &other) == VO_OK);
	CHECK(vo_close(rt, &dict) == VO_OK);
	CHECK(steady(start));
}

/* Values the copy rules refuse are refused at the root too. */
static void invalid_values(void)
{
	enum { DEEP = 200 };
	static probe_tree_t path[DEEP + 1], loop[2];
	probe_tree_t unknown = f_tree, missing = leaf(NULL, 1);
	const pair bad_key[1] = { entry(key_broken, f_other) };
	const probe_tree_entries_t broken = entries(bad_key, 1);
	unknown.kind = 123;
	for(size_t i = 0; i < DEEP; ++i) path[i] = branch(&path[i + 1], 1);
	path[DEEP] = leaf(&limbs[0], 1);
	loop[0] = branch(&loop[1], 1);
	loop[1] = branch(&loop[0], 1);
	REFUSED(vo_tree(rt, &unknown, &out), VO_INVALID);
	REFUSED(vo_tree(rt, &missing, &out), VO_INVALID);
	REFUSED(vo_tree(rt, loop, &out), VO_INVALID);
	REFUSED(vo_tree(rt, path, &out), VO_LIMIT);
	REFUSED(vo_entries(rt, VO_ENTRY_TREES, &broken, &out), VO_INVALID);
	REFUSED(vo_entries(rt, VO_ENTRIES, &broken, &out), VO_INVALID);
}

/* A token is checked field by field. A changed token reaches nothing and harms nothing. */
static void integrity(void)
{
	const tally start = now();
	vo_view root = root_at(VO_TREE);
	struct visit never = { .view = &root };
	for(int field = 0; field < 4; ++field)
		for(int bit = 0; bit < 64; bit += 21)
		{
			vo_view forged = root;
			uint64_t *words64[4] = { &forged.runtime, &forged.slot, &forged.generation, &forged.seal };
			*words64[field] ^= (uint64_t)1 << bit;
			const vo_view before = forged;
			no_tree(forged, ANY);
			REFUSED(vo_retain(rt, forged, &out), ANY);
			REFUSED(vo_child(rt, forged, 0, &out), ANY);
			REFUSED(vo_pass(rt, VO_TREE, forged, &out), ANY);
			REFUSED(vo_visit(rt, forged, on_visit, &never), ANY);
			REFUSED(vo_replace_variant(rt, root, forged, &out), ANY);
			REFUSED(vo_close(rt, &forged), ANY);
			CHECK(same_token(forged, before));
			CHECK(never.calls == 0);
			tree_is(root, &f_tree);
			CHECK(vo_owners(rt) == start.owners + 1 && vo_live(rt) == start.live + 1);
		}
	/* The zero token closes, and does nothing else. */
	vo_view zero = none;
	CHECK(vo_close(rt, &zero) == VO_OK && blank(zero));
	no_tree(none, ANY);
	REFUSED(vo_retain(rt, none, &out), ANY);
	REFUSED(vo_child(rt, none, 0, &out), ANY);
	REFUSED(vo_pass(rt, VO_TREE, none, &out), ANY);
	REFUSED(vo_visit(rt, none, on_visit, &never), ANY);
	CHECK(never.calls == 0);
	CHECK(vo_close(rt, &root) == VO_OK);
	CHECK(steady(start));
}

/*
 * A ticket carries an owner from one holder to the next. Only an owner can be
 * transferred. The source is zeroed, what was borrowed from it expires, and
 * the ticket can be taken once.
 */
static void transfers(void)
{
	const tally start = now();
	vo_view root = root_at(VO_TREE), twin = none, borrow = none, ticket = none, taken = none, again = none;
	CHECK(vo_retain(rt, root, &twin) == VO_OK);
	CHECK(vo_child(rt, root, 0, &borrow) == VO_OK);
	const vo_view lent = borrow;
	REFUSED(vo_transfer(rt, &borrow, &out), ANY);
	CHECK(same_token(borrow, lent));
	tree_is(borrow, &f_items[0]);
	const vo_view before = root;
	const tally held = now();
	CHECK(vo_transfer(rt, &root, &ticket) == VO_OK);
	CHECK(blank(root) && !blank(ticket) && !same_token(ticket, before));
	/* The value is still owned once, now by the ticket. The borrow went with the source. */
	CHECK(vo_owners(rt) == held.owners && vo_live(rt) == held.live - 1);
	no_tree(before, VO_STALE);
	no_tree(borrow, VO_STALE);
	tree_is(twin, &f_tree);
	/* A ticket is not a view. */
	no_tree(ticket, ANY);
	REFUSED(vo_retain(rt, ticket, &out), ANY);
	REFUSED(vo_child(rt, ticket, 0, &out), ANY);
	REFUSED(vo_pass(rt, VO_TREE, ticket, &out), ANY);
	const vo_view spent = ticket;
	CHECK(vo_take(rt, &ticket, &taken) == VO_OK);
	CHECK(blank(ticket) && !blank(taken) && !same_token(taken, spent) && !same_token(taken, before));
	CHECK(vo_owners(rt) == held.owners && vo_live(rt) == held.live - 1);
	tree_is(taken, &f_tree);
	/* A ticket is consumed once. Neither a copy of it nor the zeroed ticket takes again. */
	vo_view copy = spent;
	REFUSED(vo_take(rt, &copy, &out), VO_STALE);
	CHECK(same_token(copy, spent));
	REFUSED(vo_take(rt, &ticket, &out), ANY);
	no_tree(spent, ANY);
	no_tree(before, VO_STALE);
	/* An owner token is not a ticket, and trying it as one does not harm the owner. */
	vo_view owner = taken;
	REFUSED(vo_take(rt, &owner, &out), ANY);
	CHECK(same_token(owner, taken));
	tree_is(taken, &f_tree);
	/* The new owner can travel again. */
	CHECK(vo_transfer(rt, &taken, &ticket) == VO_OK && blank(taken));
	CHECK(vo_take(rt, &ticket, &again) == VO_OK && blank(ticket) && !blank(again));
	tree_is(again, &f_tree);
	/* Assumed: a ticket nobody takes can be closed, and its value goes with it. */
	CHECK(vo_transfer(rt, &again, &ticket) == VO_OK);
	vo_view unclaimed = ticket;
	CHECK(vo_owners(rt) == start.owners + 2);
	CHECK(vo_close(rt, &ticket) == VO_OK && blank(ticket));
	CHECK(vo_owners(rt) == start.owners + 1);
	REFUSED(vo_take(rt, &unclaimed, &out), VO_STALE);
	tree_is(twin, &f_tree);
	CHECK(vo_close(rt, &twin) == VO_OK);
	CHECK(steady(start));
}

/*
 * vo_info reports on a live view and changes nothing. The header gives it no
 * rule beyond its signature. Assumed: equal views report alike, and the size
 * of an array of trees or of pairs is its number of items.
 */
static void reports(void)
{
	const tally start = now();
	for(size_t i = 0; i < SITES; ++i)
	{
		vo_view root = root_at(sites[i]), twin = none;
		uint32_t kind = 0, size = 0, twin_kind = 0, twin_size = 0;
		const tally held = now();
		CHECK(vo_info(rt, root, &kind, &size) == VO_OK);
		CHECK(vo_retain(rt, root, &twin) == VO_OK);
		CHECK(vo_info(rt, twin, &twin_kind, &twin_size) == VO_OK);
		CHECK(kind == twin_kind && size == twin_size);
		CHECK(vo_close(rt, &twin) == VO_OK);
		CHECK(steady(held) && vo_snapshots(rt) == held.snapshots && vo_passes(rt) == held.passes);
		const vo_view old = root;
		CHECK(vo_close(rt, &root) == VO_OK);
		kind = size = 0;
		REFUSED(vo_info(rt, old, &kind, &size), VO_STALE);
		CHECK(kind == 0 && size == 0);
	}
	vo_view tree = root_at(VO_TREE), flat = root_at(VO_ENTRIES), nested = root_at(VO_NESTED), child = none;
	uint32_t kind = 0, size = 0, leaf_kind = 0, leaf_size = 0;
	CHECK(vo_info(rt, tree, &kind, &size) == VO_OK && size == 3);
	CHECK(vo_child(rt, tree, 0, &child) == VO_OK);
	CHECK(vo_info(rt, child, &leaf_kind, &leaf_size) == VO_OK && leaf_size == 0 && leaf_kind != kind);
	size = 0;
	CHECK(vo_info(rt, flat, &kind, &size) == VO_OK && size == 3);
	size = 0;
	CHECK(vo_info(rt, nested, &kind, &size) == VO_OK && size == 2);
	CHECK(vo_close(rt, &tree) == VO_OK);
	CHECK(vo_close(rt, &flat) == VO_OK);
	CHECK(vo_close(rt, &nested) == VO_OK);
	CHECK(steady(start));
}

/* A view belongs to the context that made it. */
static void contexts(void)
{
	const tally start = now();
	vo_runtime *second = NULL;
	vo_view mine = root_at(VO_TREE), theirs = none, moved = none;
	probe_tree_t copy, zero;
	memset(&copy, 0, sizeof copy);
	memset(&zero, 0, sizeof zero);
	CHECK(vo_open(VO_ABI, VO_COMPONENT, &second) == VO_OK && second != NULL && second != rt);
	CHECK(vo_owners(second) == 0 && vo_live(second) == 0);
	CHECK(vo_tree(second, &f_other, &theirs) == VO_OK && !blank(theirs));
	CHECK(vo_owners(second) == 1 && vo_owners(rt) == start.owners + 1);
	REFUSED(vo_retain(rt, theirs, &out), ANY);
	REFUSED(vo_pass(rt, VO_TREE, theirs, &out), ANY);
	REFUSED(vo_replace_variant(rt, mine, theirs, &out), ANY);
	no_tree(theirs, ANY);
	CHECK(vo_retain(second, mine, &moved) != VO_OK && blank(moved));
	CHECK(vo_snapshot_tree(second, mine, &copy) != VO_OK && !memcmp(&copy, &zero, sizeof copy));
	rejected += 2;
	vo_view foreign = mine;
	CHECK(vo_close(second, &foreign) != VO_OK && same_token(foreign, mine));
	++rejected;
	/* Assumed: a ticket is bound to its context as well. Refused elsewhere, it can still be taken at home. */
	vo_view ticket = none, landed = none;
	CHECK(vo_transfer(rt, &mine, &ticket) == VO_OK && blank(mine));
	const vo_view issued = ticket;
	CHECK(vo_take(second, &ticket, &landed) != VO_OK && blank(landed) && same_token(ticket, issued));
	++rejected;
	CHECK(vo_owners(second) == 1);
	CHECK(vo_take(rt, &ticket, &mine) == VO_OK && blank(ticket) && !blank(mine));
	/* Each context still serves its own view. */
	tree_is(mine, &f_tree);
	CHECK(vo_snapshot_tree(second, theirs, &copy) == VO_OK && tree_same(&copy, &f_other));
	probe_tree_t_clear(&copy);
	const vo_view late = theirs;
	CHECK(vo_close(second, &theirs) == VO_OK && blank(theirs));
	CHECK(vo_owners(second) == 0 && vo_live(second) == 0);
	CHECK(vo_destroy(&second) == VO_OK && second == NULL);
	/* A token of a destroyed context reaches nothing in a live one. */
	REFUSED(vo_retain(rt, late, &out), ANY);
	tree_is(mine, &f_tree);
	CHECK(vo_close(rt, &mine) == VO_OK);
	CHECK(steady(start));
}

/* A context belongs to the thread that opened it. */
struct worker
{
	vo_view view, made;
	int retain, snapshot, close, destroy, alias_kept, untouched;
	int open, refused_cleanly, root, foreign, own, closed, counted, destroyed;
};
static void *work(void *argument)
{
	struct worker *w = argument;
	vo_runtime *alias = rt, *own = NULL;
	vo_view out = none, copy = w->view, mine = none;
	probe_tree_t snapshot, zero;
	memset(&snapshot, 0, sizeof snapshot);
	memset(&zero, 0, sizeof zero);
	w->retain = vo_retain(rt, w->view, &out);
	w->snapshot = vo_snapshot_tree(rt, w->view, &snapshot);
	w->close = vo_close(rt, &copy);
	w->destroy = vo_destroy(&alias);
	w->alias_kept = alias == rt;
	w->untouched = blank(out) && same_token(copy, w->view) && !memcmp(&snapshot, &zero, sizeof snapshot);
	/*
	 * The interface does not say whether a second thread may open a context of
	 * its own while the first thread holds one. Either answer is accepted, and
	 * each has to be consistent: a refusal writes nothing, and a context that
	 * does open must work here and nowhere else.
	 */
	w->open = vo_open(VO_ABI, VO_COMPONENT, &own);
	w->refused_cleanly = w->open != VO_OK && own == NULL;
	if(w->open != VO_OK || !own) return NULL;
	w->root = vo_tree(own, &f_other, &mine);
	w->made = mine;
	w->foreign = vo_retain(own, w->view, &out);
	w->untouched = w->untouched && blank(out);
	w->own = vo_snapshot_tree(own, mine, &snapshot);
	if(w->own == VO_OK)
	{
		w->own = tree_same(&snapshot, &f_other) ? VO_OK : VO_INVALID;
		probe_tree_t_clear(&snapshot);
	}
	w->closed = vo_close(own, &mine);
	w->counted = vo_owners(own) == 0 && vo_live(own) == 0;
	w->destroyed = vo_destroy(&own);
	w->counted = w->counted && own == NULL;
	return NULL;
}
static void threads(void)
{
	const tally start = now();
	pthread_t thread;
	struct worker w;
	memset(&w, 0, sizeof w);
	w.view = root_at(VO_TREE);
	const tally held = now();
	CHECK(!pthread_create(&thread, NULL, work, &w));
	CHECK(!pthread_join(thread, NULL));
	CHECK(w.retain != VO_OK && w.snapshot != VO_OK && w.close != VO_OK && w.destroy != VO_OK);
	rejected += 4;
	CHECK(w.alias_kept && w.untouched);
	CHECK(steady(held));
	tree_is(w.view, &f_tree);
	if(w.open == VO_OK)
	{
		CHECK(w.root == VO_OK && !blank(w.made));
		CHECK(w.foreign != VO_OK);
		CHECK(w.own == VO_OK && w.closed == VO_OK && w.counted && w.destroyed == VO_OK);
		REFUSED(vo_retain(rt, w.made, &out), ANY);
	}
	else CHECK(w.refused_cleanly);
	++rejected;
	CHECK(vo_close(rt, &w.view) == VO_OK);
	CHECK(steady(start));
}

int main(void)
{
	fixtures();
	opening();
	tokens();
	borrows();
	visits();
	passes();
	constructors();
	checked_edits();
	tree_edits();
	pair_edits();
	nested_edits();
	dictionary_edits(VO_ENTRY_TREES);
	dictionary_edits(VO_HASH_TREES);
	nested_dictionary_edits();
	faults();
	invalid_values();
	integrity();
	transfers();
	reports();
	contexts();
	threads();
	/* Nothing is left, and the context goes away. */
	CHECK(vo_owners(rt) == 0 && vo_live(rt) == 0);
	CHECK(vo_destroy(&rt) == VO_OK && rt == NULL);
	printf("{\"host\":\"c\",\"checks\":%u,\"rejected\":%u}\n", checks, rejected);
	return 0;
}
