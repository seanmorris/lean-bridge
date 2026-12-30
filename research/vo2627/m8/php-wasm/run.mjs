/**
 * Run every PHP caller against one installed wasm32 package, inside PHP-Wasm
 * on Node. The arguments are ROUTE, PACKAGE_ROOT, RELEASE_JSON and WORK.
 * PHP_WASM names the directory of the php-wasm 0.1.0 npm package.
 *
 * Each case gets a new PHP-Wasm instance. The package's two extensions are
 * either named in php.ini, which loads them at startup, or registered for
 * dl(), which loads them on first use. Two records are written.
 * WORK/ROUTE.json holds what the package and the client did, and is the
 * same on every run. WORK/ROUTE-host.json holds the Node version, the times
 * and one limit that belongs to the JavaScript engine.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { derive, differences, weaken } from "./suites.mjs";

const [route, packageRoot, releasePath, workRoot] = process.argv.slice(2);
assert.ok(["ordinary", "reviewed"].includes(route), "ROUTE is ordinary or reviewed");
const here = import.meta.dirname;
const pkg = resolve(packageRoot), work = resolve(workRoot);
const host = resolve(process.env.PHP_WASM ?? "node_modules/php-wasm");
const { PhpNode } = await import(pathToFileURL(join(host, "PhpNode.mjs")).href);
const hostPackage = JSON.parse(readFileSync(join(host, "package.json"), "utf8"));
assert.deepEqual([hostPackage.name, hostPackage.version], ["php-wasm", "0.1.0"]);
const release = JSON.parse(readFileSync(resolve(releasePath), "utf8"));
assert.equal(release.route, route);
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const local = path => readFileSync(join(here, path), "utf8");

const libraries = readdirSync(join(pkg, "lib")).sort();
const runtime = libraries.find(name => name.startsWith("liblean_bridge_php_wasm_copied_"));
const extension = role => `php8.4-vo_${role}.so`;
assert.deepEqual(libraries, [runtime, "libvo_graph.so", extension("copies"), extension("views")]);
const lib = (name, ini) => ({ name, url: pathToFileURL(join(pkg, "lib", name)).href, ini });

// What every instance finds under /vo: the installed headers, the client,
// and the callers. A caller with -weak in its name has no strict typing line.
const installed = ["copies", "dictionaries", "views"];
const own = ["integers", "layout", "loading", "alone", "faults", "after", "facts"];
const mounted = new Map([["php/Vo.php", local("client/Vo.php")], ["php/Check.php", derive("Check.php")]]);
for(const name of readdirSync(join(pkg, "include"))) mounted.set(`package/include/${name}`, readFileSync(join(pkg, "include", name)));
for(const name of installed)
{
	mounted.set(`php/${name}.php`, derive(`${name}.php`));
	mounted.set(`php/${name}-weak.php`, derive(`${name}.php`, false));
}
for(const name of own) mounted.set(`php/${name}.php`, local(`callers/${name}.php`));
mounted.set("php/integers-weak.php", weaken(local("callers/integers.php")));

const describe = error => error instanceof Error ? `${error.name}: ${error.message}` : `${error?.name ?? typeof error}: ${error?.message ?? ""}`;
const parse = line => {
	try
	{ return JSON.parse(line); }
	catch
	{ return null; }
};
let instances = 0;
// PHP-Wasm resumes a suspended dl() from a callback of its own. An error
// there reaches no promise of ours, only the process. While a run waits,
// this hands such an error to it.
let escape = null;
process.on("uncaughtException", error => {
	if(!escape) throw error;
	escape(error);
});

/**
 * Start one PHP-Wasm instance with the package.
 *
 * @param loading - Which extensions php.ini names and which dl() may load.
 * @param loading.startup - Roles loaded at startup, in php.ini order.
 * @param loading.lazy - Roles registered for dl().
 */
async function start({ startup = [], lazy = [] })
{
	const requested = [];
	const php = new PhpNode({
		version: "8.4"
		, ini: "memory_limit=512M"
		, sharedLibs: [lib(runtime, false), lib("libvo_graph.so", false), ...startup.map(role => lib(extension(role), true))]
		, dynamicLibs: lazy.map(role => lib(extension(role), false))
		, locateFile: name => {
			if(name.endsWith(".so") && name !== "libxml2.so") requested.push(name);
		}
	});
	let stdout = "";
	php.addEventListener("output", event => {
		for(const part of event.detail) stdout += part;
	});
	await php.binary;
	instances++;
	for(const directory of ["/vo", "/vo/package", "/vo/package/include", "/vo/php"]) await php.mkdir(directory);
	for(const [path, data] of mounted) await php.writeFile(`/vo/${path}`, data);
	const run = async (file, ...args) => {
		stdout = "";
		const argv = Buffer.from(JSON.stringify([file, "/vo/package", ...args])).toString("base64");
		let exit = null, crash = null, escaped = false;
		const code = `<?php $argv = json_decode(base64_decode('${argv}'), true); require '/vo/php/${file}';`;
		const outside = new Promise((accept, reject) => {
			escape = error => {
				escaped = true;
				reject(error);
			};
		});
		try
		{ exit = await Promise.race([php.run(code), outside]); }
		catch(error)
		{ crash = describe(error); }
		escape = null;
		// Such a run never returns. Nothing more can be asked of this instance.
		if(escaped) session.lost = true;
		const lines = stdout.split("\n").filter(line => line.startsWith("{")).map(parse).filter(Boolean);
		return { exit, crash, stdout, lines };
	};
	const session = { php, run, requested, lost: false };
	return session;
}

/**
 * Run a caller that reports through Check and return its report.
 *
 * @param loading - Passed to start.
 * @param file - Caller under /vo/php.
 * @param args - Arguments after the package root.
 */
async function checked(loading, file, ...args)
{
	const session = await start(loading);
	const { stdout, crash, lines } = await session.run(file, ...args);
	const report = lines.findLast(line => line.host === "php-wasm");
	if(crash || !report || /check \d+ failed/u.test(stdout)) assert.fail(`${file} ${JSON.stringify(loading)}: ${crash ?? stdout.slice(-400)}`);
	// The PHP version belongs to the host record.
	delete report.php;
	return { report, requested: session.requested };
}

const started = Date.now();
const times = {};
const suites = {};
// Each suite runs with only the half it needs registered, at startup and
// through dl(), as written and with the caller's strict typing line removed.
const needs = { copies: "copies", dictionaries: "copies", integers: "copies", views: "views" };
for(const [name, role] of Object.entries(needs))
{
	const began = Date.now(), reports = {};
	for(const mode of ["startup", "lazy"])
	{
		for(const typing of ["strict", "weak"])
		{
			const file = typing === "strict" ? `${name}.php` : `${name}-weak.php`;
			const { report, requested } = await checked({ [mode]: [role] }, file);
			assert.deepEqual(requested.slice(0, 3), [extension(role), "libvo_graph.so", runtime]);
			reports[`${mode} ${typing}`] = report;
		}
	}
	// The caller's own typed function is the one thing that may differ.
	const { typedCallerWithInt: strict, ...common } = reports["startup strict"];
	const typed = { strict, weak: reports["startup weak"].typedCallerWithInt };
	for(const [run, report] of Object.entries(reports))
	{
		const { typedCallerWithInt, ...rest } = report;
		assert.deepEqual(rest, common, `${name}: ${run} differs`);
		assert.equal(typedCallerWithInt, typed[run.split(" ")[1]], `${name}: ${run}`);
	}
	suites[name] = { ...common, ...(strict === undefined ? {} : { typedCallerWithInt: typed }), runs: Object.keys(reports) };
	times[name] = Date.now() - began;
}
{
	const reports = [];
	for(const mode of ["startup", "lazy"]) reports.push((await checked({ [mode]: ["copies", "views"] }, "layout.php")).report);
	assert.deepEqual(reports[0], reports[1]);
	suites.layout = { ...reports[0], runs: ["startup", "lazy"] };
}

// One half with the other not registered at all.
const alone = [];
for(const role of ["copies", "views"])
{
	for(const mode of ["startup", "lazy"])
	{
		const { report } = await checked({ [mode]: [role] }, "alone.php", role);
		alone.push({ mode, ...report });
	}
}

// Both halves in one instance: each order of first use, and each way of
// arriving. In php.ini the order of the lines is the order of loading.
const arrangements = [
	{ startup: ["copies", "views"], lazy: [], order: "copies,views" }
	, { startup: ["views", "copies"], lazy: [], order: "views,copies" }
	, { startup: [], lazy: ["copies", "views"], order: "copies,views" }
	, { startup: [], lazy: ["copies", "views"], order: "views,copies" }
	, { startup: ["copies"], lazy: ["views"], order: "copies,views" }
	, { startup: ["copies"], lazy: ["views"], order: "views,copies" }
	, { startup: ["views"], lazy: ["copies"], order: "copies,views" }
	, { startup: ["views"], lazy: ["copies"], order: "views,copies" }
];
const identities = [release.identities.PROBE_ID.from, release.identities.VO_COMPONENT.from];
const loading = [];
for(const { startup, lazy, order } of arrangements)
{
	const expected = Object.fromEntries([...startup.map(role => [role, "startup"]), ...lazy.map(role => [role, "dl"])]);
	const { report, requested } = await checked({ startup, lazy }, "loading.php", order, JSON.stringify(expected), ...identities);
	assert.deepEqual(report.loaded, Object.fromEntries(order.split(",").map(role => [role, expected[role]])));
	const { order: used, ...counts } = report;
	delete counts.loaded;
	loading.push({ startup, lazy, order: used, requested: requested.filter(name => name.startsWith("php8.4-")), ...counts });
}
for(const row of loading)
{
	const { checks, rejected, refusedBy, live } = row;
	assert.deepEqual({ checks, rejected, refusedBy, live }, { checks: loading[0].checks, rejected: loading[0].rejected, refusedBy: loading[0].refusedBy, live: 0 });
}

// Abrupt ends. The next run in the same instance asks the package what it
// holds, and so does a run after a refresh.
const scenarios = [
	{ name: "return" }
	, { name: "return", refreshFirst: true }
	, { name: "closed" }
	, { name: "throw-in-block" }
	, { name: "uncaught-in-block" }
	, { name: "exit-in-block" }
	, { name: "exit-in-block-unguarded" }
	, { name: "exit-in-block", lazy: true }
	, { name: "fatal-in-block" }
	, { name: "fatal-in-block-unguarded" }
	, { name: "load-in-block" }
	, { name: "recursion-in-block" }
];
// How PHP itself announced the end, without paths or line numbers.
const announced = stdout => {
	const fatal = stdout.match(/Fatal error: (Uncaught [\w\\]+|[\w ]+?)[:(]/u);
	return fatal ? fatal[1].trim() : null;
};
const inspect = async (session, addresses) => {
	if(session.lost) return { lost: true };
	const { lines, crash } = await session.run("after.php", ...addresses);
	return crash ? { crash } : lines.at(-1) ?? null;
};
const faults = [];
for(const { name, refreshFirst = false, lazy = false } of scenarios)
{
	const session = await start(lazy ? { lazy: ["views", "copies"] } : { startup: ["views"], lazy: ["copies"] });
	const first = await session.run("faults.php", name);
	const { holder, witness, ...opened } = first.lines.find(line => "holder" in line) ?? {};
	assert.equal(typeof holder, "number", `${name}: ${first.crash ?? first.stdout.slice(-300)}`);
	const addresses = [holder, witness];
	const row = {
		scenario: name
		, views: lazy ? "dl" : "startup"
		, opened
		, said: first.lines.filter(line => !("holder" in line))
		, exit: first.exit
		, crash: first.crash
		, announced: announced(first.stdout)
	};
	// Null means the run printed nothing: PHP no longer executes in this instance.
	if(!refreshFirst) row.nextRun = await inspect(session, addresses);
	try
	{
		if(!session.lost) await session.php.refresh();
		row.afterRefresh = await inspect(session, addresses);
	}
	catch(error)
	{ row.afterRefresh = { crash: describe(error) }; }
	faults.push(row);
	if(process.env.VO_PROGRESS) console.error("fault", JSON.stringify(row));
}

// What this PHP is, and what a refresh keeps.
const facts = {};
{
	const session = await start({ startup: ["copies"], lazy: ["views"] });
	facts.before = (await session.run("facts.php", "before")).lines.at(-1);
	await session.php.refresh();
	facts.afterRefresh = (await session.run("facts.php", "after")).lines.at(-1);
}

// A limit of the JavaScript engine: PHP frees a nested array by recursion.
const deep = {};
for(const levels of [2000, 20000])
{
	const session = await start({});
	const steps = levels / 2;
	let outcome;
	try
	{
		await session.php.run(`<?php $v = [7]; for ($i = 0; $i < ${steps}; ++$i) { $v = ['xs' => [$v]]; } unset($v); echo 'freed';`);
		outcome = "freed";
	}
	catch(error)
	{ outcome = describe(error); }
	deep[levels] = outcome;
}

const sources = ["client/Vo.php", ...own.map(name => `callers/${name}.php`), "suites.mjs", "vowasm.c", "generate.mjs", "lower32.mjs", "build.sh"];
const record = {
	route
	, wordBits: 32
	, identities: { PROBE_ID: release.identities.PROBE_ID.to, VO_COMPONENT: release.identities.VO_COMPONENT.to }
	, widerIdentities: { PROBE_ID: identities[0], VO_COMPONENT: identities[1] }
	, package: Object.fromEntries(["include", "lib"].flatMap(directory => readdirSync(join(pkg, directory)).sort().map(name => [`${directory}/${name}`, sha256(readFileSync(join(pkg, directory, name)))])))
	, sources: Object.fromEntries(sources.map(path => [path, sha256(local(path))]))
	, derived: Object.fromEntries(Object.entries(differences).map(([name, rows]) => [name, { differences: rows.length, sha256: sha256(derive(name)) }]))
	, php: facts
	, suites
	, alone
	, loading
	, faults
};
writeFileSync(join(work, `${route}.json`), JSON.stringify(record, null, 2) + "\n");
// The PHP binary this ran in: the loader names its Wasm file by a digest.
const loader = readFileSync(join(host, "php8.4-node.mjs"), "utf8");
const binary = loader.match(/[0-9a-f]{40}\.wasm/u)[0];
const hostRecord = {
	route
	, node: process.version
	, phpWasm: `${hostPackage.name} ${hostPackage.version}`
	, phpBinary: { name: binary, sha256: sha256(readFileSync(join(host, binary))) }
	, php: facts.before.php
	, instances
	, seconds: Math.round((Date.now() - started) / 1000)
	, suiteMilliseconds: times
	, freeingNestedArrays: deep
};
writeFileSync(join(work, `${route}-host.json`), JSON.stringify(hostRecord, null, 2) + "\n");
const total = Object.values(suites).reduce((sum, suite) => sum + suite.checks, 0);
console.log(route, JSON.stringify({ checks: total, loading: loading.length, faults: faults.length, instances, seconds: hostRecord.seconds }));
// An instance that PHP-Wasm terminated has set a failing exit status for the whole process.
process.exit(0);
