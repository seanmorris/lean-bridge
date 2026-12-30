/**
 * Boundary observations for an installed "@vo/probe" package on Node. It
 * finds, by search, the largest deep, wide and long values each recursive
 * operation still copies, and checks what happens one step further.
 *
 * Run without arguments, it prints the observations as one JSON document.
 * With the argument `pressure`, it prints timings and stack limits instead.
 * Those vary from run to run.
 *
 * A broken invariant throws: a copy with other content, a result that shares
 * an object with its argument, a failed valid call after a refusal. Where the
 * package draws its lines is printed as found, not asserted.
 *
 * The package starts one private runner process per call. This file counts
 * those starts by wrapping `spawnSync` before the package loads. No package
 * file is changed, and the harness checks the installed bytes again afterwards.
 *
 * @file
 */
import childProcess from "node:child_process";
import { readFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const spawn = childProcess.spawnSync;
const runner = { starts: 0, last: null, stackKiB: 0 };
childProcess.spawnSync = (file, args, options) => {
	const limited = runner.stackKiB > 0;
	const limits = ["--core=0", `--stack=${runner.stackKiB * 1024}`, file];
	const started = process.hrtime.bigint();
	const result = limited
		? spawn("/usr/bin/prlimit", [...limits, ...args], options)
		: spawn(file, args, options);
	runner.starts++;
	runner.last = {
		in: options.input.length
		, out: result.stdout ? result.stdout.length : 0
		, status: result.status
		, signal: result.signal
		, ms: Number(process.hrtime.bigint() - started) / 1e6
	};
	return result;
};
syncBuiltinESMExports();
const probe = await import("@vo/probe");

let checks = 0, rejected = 0;
const check = (passed, label) => {
	if(passed !== true) throw new Error(`check ${checks + 1} failed: ${label}`);
	checks++;
};

// Compare values by content only.
const same = (leftValue, rightValue) => {
	const pending = [[leftValue, rightValue]];
	while(pending.length)
	{
		const [one, other] = pending.pop();
		if(typeof one !== typeof other) return false;
		if(one === null || other === null || typeof one !== "object")
		{
			if(!Object.is(one, other)) return false;
			continue;
		}
		if(Array.isArray(one) !== Array.isArray(other)) return false;
		const keys = Object.keys(one);
		if(keys.length !== Object.keys(other).length) return false;
		for(const key of keys)
		{
			if(!Object.hasOwn(other, key)) return false;
			pending.push([one[key], other[key]]);
		}
	}
	return true;
};

// A result must share no object with its argument.
const detached = (result, input) => {
	const given = new Set(), pending = [input];
	while(pending.length)
	{
		const item = pending.pop();
		if(item === null || typeof item !== "object" || given.has(item)) continue;
		given.add(item);
		for(const key of Object.keys(item)) pending.push(item[key]);
	}
	pending.push(result);
	while(pending.length)
	{
		const item = pending.pop();
		if(item === null || typeof item !== "object") continue;
		if(given.has(item)) return false;
		for(const key of Object.keys(item)) pending.push(item[key]);
	}
	return true;
};

// Count a value the way the package's limits are stated: every record,
// variant, option, array, pair and scalar is one visit, the root is level 0
// and each one is a level below its holder. The `kind` and `tag` words that
// select a case are not values of their own.
const survey = value => {
	const pending = [[value, 0]];
	let visits = 0, deepest = 0;
	while(pending.length)
	{
		const [item, level] = pending.pop();
		visits++;
		if(level > deepest) deepest = level;
		if(item === null || typeof item !== "object") continue;
		for(const key of Object.keys(item))
		{
			const selector = !Array.isArray(item) && (key === "kind" || key === "tag");
			if(!selector) pending.push([item[key], level + 1]);
		}
	}
	return { visits, deepest };
};

const nat = 27n;
const none = () => ({ tag: "none" });
const some = value => ({ tag: "some", value });
const leaf = () => ({ kind: "leaf", n: nat });
const tip = () => ({ kind: "tip", n: nat });

// A deep value is one path of single branches. `make(index, child)` builds
// the node at that index, an end node when child is null. `child` and
// `attach` read and replace the child of a branch.
const linked = (link, fields) => ({
	make: (index, next) => ({ ...fields(index), [link]: next ? some(next) : none() })
	, child: node => node[link].value
	, attach: (node, next) => { node[link] = some(next); }
});
const families = {
	tree: {
		make: (index, next) => next ? { kind: "children", xs: [next] } : leaf()
		, child: node => node.xs[0]
		, attach: (node, next) => { node.xs[0] = next; }
	}
	, outline: {
		make: (index, next) => next ? { kind: "node", children: { items: [next] } } : tip()
		, child: node => node.children.items[0]
		, attach: (node, next) => { node.children.items[0] = next; }
	}
	, nested: {
		make: (index, next) => next ? { kind: "branch", children: { pairs: [["k", next]] } } : leaf()
		, child: node => node.children.pairs[0][1]
		, attach: (node, next) => { node.children.pairs[0][1] = next; }
	}
	, natChain: linked("tail", () => ({ item: nat }))
	, textChain: linked("tail", () => ({ item: "k" }))
	, inherited: linked("next", () => ({ toParent: { payload: nat } }))
	, both: linked("next", () => ({}))
	, left: linked("next", index => index % 2 ? {} : { value: nat })
	, right: linked("next", index => index % 2 ? { value: nat } : {})
};
const path = (family, steps, loop = false) => {
	let value = family.make(steps, loop ? {} : null);
	for(let index = steps - 1; index >= 0; index--) value = family.make(index, value);
	if(!loop) return value;
	let last = value;
	for(let index = 0; index < steps; index++) last = family.child(last);
	family.attach(last, value);
	return value;
};

const plain = value => value;
const deep = [
	{ operation: "tree", family: families.tree, wrap: plain, shape: "direct array" }
	, { operation: "box", family: families.tree, wrap: item => ({ item }), shape: "direct array in a record" }
	, {
		operation: "entries"
		, family: families.tree
		, wrap: item => ({ pairs: [["k", item]] })
		, shape: "direct array in a record, an array and a pair"
	}
	, { operation: "outline", family: families.outline, wrap: plain, shape: "wrapped array" }
	, { operation: "nested", family: families.nested, wrap: plain, shape: "wrapped pairs" }
	, { operation: "natChain", family: families.natChain, wrap: plain, shape: "option link" }
	, { operation: "directChain", family: families.natChain, wrap: plain, shape: "option link" }
	, { operation: "textChain", family: families.textChain, wrap: plain, shape: "option link" }
	, { operation: "inherited", family: families.inherited, wrap: plain, shape: "option link beside a parent record" }
	, { operation: "both", family: families.both, wrap: plain, shape: "option links between two types" }
	, { operation: "left", family: families.left, wrap: plain, shape: "option links between two types" }
	, { operation: "right", family: families.right, wrap: plain, shape: "option links between two types" }
];
const wide = [
	{ operation: "tree", build: count => ({ kind: "children", xs: Array.from({ length: count }, leaf) }) }
	, { operation: "entries", build: count => ({ pairs: Array.from({ length: count }, () => ["k", leaf()]) }) }
	, {
		operation: "outline"
		, build: count => ({ kind: "node", children: { items: Array.from({ length: count }, tip) } })
	}
	, {
		operation: "nested"
		, build: count => ({ kind: "branch", children: { pairs: Array.from({ length: count }, () => ["k", leaf()]) } })
	}
];

// One call. Returns whether the value was copied, after checking the copy.
const copies = (operation, value) => {
	let result;
	try
	{
		result = probe[operation](value);
	}
	catch
	{
		return false;
	}
	check(same(result, value), `${operation} returns the value it was given`);
	check(detached(result, value), `${operation} returns objects of its own`);
	return true;
};

// After a refusal the next ordinary call must still work.
const recover = () => {
	const item = BigInt(rejected) * 1000003n + 7n;
	check(same(probe.bare({ item }), { item }), "a valid call works after a refusal");
};

// A call that must be refused. Returns how often the runner was started.
const refusal = (operation, value, label) => {
	const before = runner.starts;
	check(!copies(operation, value), `${operation} refuses ${label}`);
	const starts = runner.starts - before;
	const last = starts ? { status: runner.last.status, signal: runner.last.signal } : null;
	rejected++;
	recover();
	return { runnerStarts: starts, runner: last };
};

// The largest accepted size, found without assuming where the line is.
const largest = (accepts, cap) => {
	let low = 0, high = 1;
	check(accepts(0), "the smallest value is accepted");
	while(high <= cap && accepts(high))
	{
		low = high;
		high *= 2;
	}
	check(high <= cap, "a refusal exists below the search cap");
	while(high - low > 1)
	{
		const middle = low + Math.floor((high - low) / 2);
		if(accepts(middle)) low = middle;
		else high = middle;
	}
	return low;
};

// The smallest size, above one the runner refuses, that is refused before
// the runner starts.
const firstWithoutRunner = (operation, build, from, cap) => {
	const early = size => {
		const before = runner.starts;
		check(!copies(operation, build(size)), `${operation} refuses size ${size}`);
		return runner.starts === before;
	};
	let low = from, high = cap;
	check(!early(low) && early(high), "the search brackets the earlier refusal");
	while(high - low > 1)
	{
		const middle = low + Math.floor((high - low) / 2);
		if(early(middle)) high = middle;
		else low = middle;
	}
	recover();
	return high;
};

const frame = () => ({ in: runner.last.in, out: runner.last.out });

const depth = () => deep.map(({ operation, family, wrap, shape }) => {
	const build = (steps, loop) => wrap(path(family, steps, loop));
	const most = largest(steps => copies(operation, build(steps)), 4096);
	const value = build(most);
	const before = runner.starts;
	check(copies(operation, value), `${operation} copies its deepest value`);
	check(runner.starts === before + 1, "one runner start per call is observed");
	const row = { operation, shape, largest: most, ...survey(value), frameBytes: frame() };
	row.excess = { ...survey(build(most + 1)), ...refusal(operation, build(most + 1), "one more step") };
	check(copies(operation, value), `${operation} copies its deepest value after a refusal`);
	row.far = { steps: 100000, ...refusal(operation, build(100000), "100,000 steps") };
	row.cycle = refusal(operation, build(3, true), "a value that contains itself");
	check(copies(operation, value), `${operation} copies its deepest value again`);
	return row;
});

const width = () => wide.map(({ operation, build }) => {
	const most = largest(count => copies(operation, build(count)), 1 << 22);
	const value = build(most);
	check(copies(operation, value), `${operation} copies its widest value`);
	const row = { operation, largest: most, ...survey(value), frameBytes: frame() };
	row.excess = { ...survey(build(most + 1)), ...refusal(operation, build(most + 1), "one more item") };
	check(copies(operation, value), `${operation} copies its widest value after a refusal`);
	const early = firstWithoutRunner(operation, build, most + 1, 1 << 22);
	row.refusedBeforeRunner = { from: early, ...survey(build(early)) };
	return row;
});

const bytes = () => {
	const rows = [];
	for(const [unit, letter] of [["one-byte letters", "x"], ["two-byte letters", "é"]])
	{
		const build = count => ({ item: letter.repeat(count) });
		const most = largest(count => copies("standard", build(count)), 1 << 26);
		check(copies("standard", build(most)), "standard copies its longest text");
		const row = {
			operation: "standard", unit, largest: most
			, utf8Bytes: Buffer.byteLength(letter) * most, frameBytes: frame()
		};
		row.excess = refusal("standard", build(most + 1), "one more letter");
		check(copies("standard", build(most)), "standard copies its longest text after a refusal");
		row.refusedBeforeRunner = { from: firstWithoutRunner("standard", build, most + 1, 1 << 26) };
		rows.push(row);
	}
	// Converting a natural number costs time that grows with the square of
	// its length, so there is no search: one moderate number that must be
	// copied, and one whose limbs alone are larger than the whole byte budget.
	const number = limbs => ({ item: (1n << BigInt(32 * limbs)) - 1n });
	check(copies("bare", number(4096)), "bare copies a number of 4,096 limbs");
	const row = { operation: "bare", unit: "32-bit limbs in one natural number", accepted: 4096, frameBytes: frame() };
	row.refused = 4194305;
	row.excess = refusal("bare", number(row.refused), "4,194,305 limbs");
	rows.push(row);
	return rows;
};

// `resultOnly` builds a record that holds its argument twice, so its result
// is larger than its argument. It is the one operation in the package that
// grows a value, and it grows a number, not a recursive value.
const growth = () => {
	const item = (1n << BigInt(32 * 4096)) - 1n;
	const result = probe.resultOnly(item);
	check(same(result, some({ item, count: item })), "resultOnly returns its argument twice");
	return [{ operation: "resultOnly", limbs: 4096, resultLimbs: 8192, frameBytes: frame() }];
};

// Timings and stack limits. These vary from run to run and machine to machine.
const pressure = () => {
	const naturals = [];
	for(const limbs of [1024, 4096, 16384, 32768, 65536, 131072])
	{
		const value = { item: (1n << BigInt(32 * limbs)) - 1n };
		const copied = copies("bare", value);
		naturals.push({ limbs, copied, ms: Math.round(runner.last.ms), signal: runner.last.signal });
		if(!copied) break;
	}
	recover();
	const stack = [];
	for(const { operation, family, wrap } of deep.filter(row => ["tree", "outline", "nested", "natChain"].includes(row.operation)))
	{
		const most = largest(steps => copies(operation, wrap(path(family, steps))), 4096);
		for(const steps of [0, most])
		{
			const row = { operation, steps, copiedAtKiB: [], failedAtKiB: [] };
			for(const limit of [8192, 1024, 256, 128, 64, 32, 16, 8])
			{
				runner.stackKiB = limit;
				const copied = copies(operation, wrap(path(family, steps)));
				runner.stackKiB = 0;
				(copied ? row.copiedAtKiB : row.failedAtKiB).push(limit);
				// A runner that died for lack of stack must not affect the next call.
				recover();
			}
			stack.push(row);
		}
	}
	return { host: "js", naturals, stack, checks };
};

if(process.argv[2] === "pressure") console.log(JSON.stringify(pressure(), null, 2));
else
{
	const metadata = new URL("./node_modules/@vo/probe/metadata/bundle.json", `file://${process.cwd()}/`);
	const { depth: levels, nodes, bytes: budget } = JSON.parse(readFileSync(metadata)).contract.scheme;
	const report = {
		host: "js"
		, declared: { depth: levels, nodes, bytes: budget }
		, depth: depth()
		, width: width()
		, bytes: bytes()
		, growth: growth()
	};
	console.log(JSON.stringify({ ...report, checks, rejected }, null, 2));
}
