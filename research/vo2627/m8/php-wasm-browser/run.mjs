/**
 * Run every PHP caller of ../php-wasm against one installed wasm32 package,
 * inside PHP-Wasm in headless Chromium. The arguments are ROUTE,
 * PACKAGE_ROOT, RELEASE_JSON and WORK. PHP_WASM names the directory of the
 * php-wasm 0.1.0 npm package, and TOOLS_ROOT the directory whose
 * node_modules holds Playwright.
 *
 * The cases are those of ../php-wasm/run.mjs, which runs them on Node. Each
 * case gets a new browser context, a new page and a new PHP-Wasm instance
 * through PhpWeb. The page lives at an origin that exists only inside the
 * browser: every request to it is answered here from disk, so no server
 * runs and no port is opened. Two records are written. WORK/ROUTE.json has
 * the shape of the Node record. WORK/ROUTE-host.json names the browser and
 * holds the times.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { derive, differences, weaken } from "../php-wasm/suites.mjs";

const [route, packageRoot, releasePath, workRoot] = process.argv.slice(2);
assert.ok(["ordinary", "reviewed"].includes(route), "ROUTE is ordinary or reviewed");
const here = import.meta.dirname;
const node = join(here, "../php-wasm");
const pkg = resolve(packageRoot), work = resolve(workRoot);
const host = resolve(process.env.PHP_WASM ?? "node_modules/php-wasm");
const tools = createRequire(join(resolve(process.env.TOOLS_ROOT ?? "/app"), "package.json"));
const playwright = tools("playwright");
const hostPackage = JSON.parse(readFileSync(join(host, "package.json"), "utf8"));
assert.deepEqual([hostPackage.name, hostPackage.version], ["php-wasm", "0.1.0"]);
const release = JSON.parse(readFileSync(resolve(releasePath), "utf8"));
assert.equal(release.route, route);
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const local = path => readFileSync(join(node, path), "utf8");

const libraries = readdirSync(join(pkg, "lib")).sort();
const runtime = libraries.find(name => name.startsWith("liblean_bridge_php_wasm_copied_"));
const extension = role => `php8.4-vo_${role}.so`;
assert.deepEqual(libraries, [runtime, "libvo_graph.so", extension("copies"), extension("views")]);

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

// The page's origin. Nothing listens there: each request is answered below.
const origin = "https://vo-m8.test";
const html = "<!doctype html><meta charset=utf-8><title>PHP-Wasm</title><script type=module src=/harness/page.mjs></script>";
const types = { mjs: "text/javascript", js: "text/javascript", wasm: "application/wasm", so: "application/wasm", json: "application/json" };
const answer = url => {
	const path = decodeURIComponent(new URL(url).pathname);
	if(path === "/") return { contentType: "text/html", body: html };
	let body = null;
	if(path === "/harness/page.mjs") body = readFileSync(join(here, "page.mjs"));
	else if(path.startsWith("/files/") && mounted.has(path.slice(7))) body = mounted.get(path.slice(7));
	else if(path.startsWith("/lib/") && libraries.includes(path.slice(5))) body = readFileSync(join(pkg, "lib", path.slice(5)));
	else if(/^\/php-wasm\/[\w.-]+$/u.test(path) && existsSync(join(host, path.slice(10)))) body = readFileSync(join(host, path.slice(10)));
	if(body === null) return { status: 404, body: "" };
	return { contentType: types[path.slice(path.lastIndexOf(".") + 1)] ?? "text/plain", body };
};

const browser = await playwright.chromium.launch({ headless: true });
const within = (promise, seconds) => {
	const late = new Promise((accept, reject) => {
		setTimeout(() => reject(new Error(`no answer in ${seconds} seconds`)), seconds * 1000);
	});
	return Promise.race([promise, late]);
};
const parse = line => {
	try
	{ return JSON.parse(line); }
	catch
	{ return null; }
};
const facts = { instances: 0, agent: null, missed: new Set };

/**
 * Start one PHP-Wasm instance with the package, in a page of its own.
 *
 * @param loading - Which extensions php.ini names and which dl() may load.
 * @param loading.startup - Roles loaded at startup, in php.ini order.
 * @param loading.lazy - Roles registered for dl().
 */
async function start({ startup = [], lazy = [] })
{
	const context = await browser.newContext();
	await context.route(`${origin}/**`, served => {
		const response = answer(served.request().url());
		if(response.status === 404) facts.missed.add(new URL(served.request().url()).pathname);
		return served.fulfill(response);
	});
	const page = await context.newPage();
	await page.goto(`${origin}/`);
	await page.waitForFunction(() => typeof globalThis.voStart === "function", null, { timeout: 60000 });
	facts.agent ??= await page.evaluate(() => ({
		userAgent: globalThis.navigator.userAgent
		, secureContext: globalThis.isSecureContext
		, crossOriginIsolated: globalThis.crossOriginIsolated
	}));
	await within(page.evaluate(spec => globalThis.voStart(spec), { runtime, startup, lazy, files: [...mounted.keys()] }), 120);
	facts.instances++;
	const session = { requested: [], lost: false };
	session.run = async (file, ...args) => {
		const argv = Buffer.from(JSON.stringify([file, "/vo/package", ...args])).toString("base64");
		const code = `<?php $argv = json_decode(base64_decode('${argv}'), true); require '/vo/php/${file}';`;
		let result;
		try
		{ result = await within(page.evaluate(source => globalThis.voRun(source), code), 300); }
		catch(error)
		{
			// The page gave no answer at all. Nothing more can be asked of it.
			session.lost = true;
			return { exit: null, crash: `${error.name}: ${error.message}`, stdout: "", lines: [] };
		}
		// A run whose own promise never settled holds PhpWeb's lock for good.
		if(!result.returned) session.lost = true;
		session.requested = result.requested;
		const lines = result.stdout.split("\n").filter(line => line.startsWith("{")).map(parse).filter(Boolean);
		return { exit: result.exit, crash: result.crash, stdout: result.stdout, lines };
	};
	// Run PHP source as it is, and say whether it printed "freed" at its end.
	session.raw = async code => {
		try
		{
			const result = await within(page.evaluate(source => globalThis.voRun(source), code), 120);
			return result.crash ?? (result.stdout.endsWith("freed") ? "freed" : `exit ${result.exit}`);
		}
		catch(error)
		{ return `${error.name}: ${error.message}`; }
	};
	// Start a run that succeeds, and send the window an error event before
	// the run can settle.
	session.early = () => within(page.evaluate(() => {
		const run = globalThis.voRun("<?php echo 'ran';");
		const error = new Error("early event");
		globalThis.dispatchEvent(new globalThis.ErrorEvent("error", { error, message: error.message }));
		return run.then(({ exit, crash, returned, stdout }) => ({ exit, crash, returned, stdout }));
	}), 60);
	session.refresh = () => within(page.evaluate(() => globalThis.voRefresh()), 120);
	session.close = () => context.close();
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
	const { requested } = session;
	await session.close();
	return { report, requested };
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
		// A refresh that throws is recorded as the run after it would be.
		const failed = session.lost ? null : await session.refresh();
		row.afterRefresh = failed ? { crash: failed } : await inspect(session, addresses);
	}
	catch(error)
	{ row.afterRefresh = { crash: `${error.name}: ${error.message}` }; }
	faults.push(row);
	if(process.env.VO_PROGRESS) console.error("fault", JSON.stringify(row));
	await session.close();
}

// What this PHP is, and what a refresh keeps.
const php = {};
{
	const session = await start({ startup: ["copies"], lazy: ["views"] });
	php.before = (await session.run("facts.php", "before")).lines.at(-1);
	assert.equal(await session.refresh(), null);
	php.afterRefresh = (await session.run("facts.php", "after")).lines.at(-1);
	await session.close();
}

// A limit of the JavaScript engine: PHP frees a nested array by recursion.
const deep = {};
for(const levels of [2000, 20000])
{
	const session = await start({});
	deep[levels] = await session.raw(`<?php $v = [7]; for ($i = 0; $i < ${levels / 2}; ++$i) { $v = ['xs' => [$v]]; } unset($v); echo 'freed';`);
	await session.close();
}

// An error event that reaches the window before a run's own promise has
// settled must not decide how that run ended.
const early = {};
{
	const session = await start({});
	Object.assign(early, await session.early());
	await session.close();
}

// PhpWeb takes a lock from navigator.locks, which a page has only in a
// secure context. The same page over plain http shows what happens without.
const insecure = { secureContext: null, outcome: null };
{
	const context = await browser.newContext();
	await context.route("http://vo-m8.test/**", served => served.fulfill(answer(served.request().url())));
	const page = await context.newPage();
	await page.goto("http://vo-m8.test/");
	await page.waitForFunction(() => typeof globalThis.voStart === "function", null, { timeout: 60000 });
	insecure.secureContext = await page.evaluate(() => globalThis.isSecureContext);
	try
	{
		await within(page.evaluate(spec => globalThis.voStart(spec), { runtime, startup: [], lazy: [], files: [] }), 60);
		const result = await within(page.evaluate(source => globalThis.voRun(source), "<?php echo 'ran';"), 60);
		insecure.outcome = result.crash ?? result.stdout;
	}
	catch(error)
	{ insecure.outcome = `${error.name}: ${error.message}`.split("\n")[0]; }
	await context.close();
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
	, php
	, suites
	, alone
	, loading
	, faults
};
writeFileSync(join(work, `${route}.json`), JSON.stringify(record, null, 2) + "\n");
// The PHP binary this ran in: the loader names its Wasm file by a digest.
const loader = readFileSync(join(host, "php8.4-web.mjs"), "utf8");
const binary = loader.match(/[0-9a-f]{40}\.wasm/u)[0];
const hostRecord = {
	route
	, browser: { name: "chromium", version: browser.version(), headless: true, ...facts.agent }
	, playwright: tools("playwright/package.json").version
	, node: process.version
	, phpWasm: `${hostPackage.name} ${hostPackage.version}`
	, phpBinary: { name: binary, sha256: sha256(readFileSync(join(host, binary))) }
	, page: sha256(readFileSync(join(here, "page.mjs")))
	, php: php.before.php
	, instances: facts.instances
	, unanswered: [...facts.missed].sort()
	, insecureOrigin: insecure
	, earlyErrorEvent: early
	, seconds: Math.round((Date.now() - started) / 1000)
	, suiteMilliseconds: times
	, freeingNestedArrays: deep
};
writeFileSync(join(work, `${route}-host.json`), JSON.stringify(hostRecord, null, 2) + "\n");
await browser.close();
const total = Object.values(suites).reduce((sum, suite) => sum + suite.checks, 0);
console.log(route, JSON.stringify({ checks: total, loading: loading.length, faults: faults.length, instances: facts.instances, seconds: hostRecord.seconds }));
process.exit(0);
