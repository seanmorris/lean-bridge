/** @file Compile separate Java and Kotlin clients against an offline Maven installation. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { seedConsumerMaven } from "../../../scripts/lib/consumer-maven-feed.mjs";
import { jvmConsumerPom, mavenGoals, mavenSettings } from "../../../tests/helpers/type-corpus-jvm-tools.mjs";
import { rejectionInventory } from "./rejection-inventory.mjs";

const root = resolve(process.argv[2]), route = process.argv[3], language = process.argv[4];
assert.ok(["ordinary", "reviewed"].includes(route));
assert.ok(["java", "kotlin"].includes(language));
const kotlin = language === "kotlin";
const name = process.argv[5] ?? "intervals";
const audit = process.argv[6] === "--audit";
const examples = {
	intervals: ["Intervals", "width", "value", "interval"]
	, timers: ["Timers", "immediate", "n", "n"]
	, workshop: ["Workshop", "update", "box", "box"]
	, callbacksubtypes: ["Callbacks", "callHost", "callback", "handler"]
	, borrow: ["Borrow", "transferTicket", "value", "owner0"]
	, transfer: ["Transfer", "retainTicket", "ticket", "arg0"]
};
assert.ok(Object.hasOwn(examples, name));
const [client, operation, ordinary, reviewed] = examples[name];
const intervals = name === "intervals";
const timers = name === "timers";
const workshop = name === "workshop";
const taskPackage = timers || workshop;
const callbacks = name === "callbacksubtypes";
const receiptPath = join(root, "package-set-receipt.json");
const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath });
const pkg = receipt.packages.find(p => p.ecosystem === "maven");
const group = timers ? "com.acme" : "org.leanbridge";
assert.equal(pkg.name, group + ":" + name);
assert.equal(pkg.version, "1.0.0");
const base = name + "-1.0.0", coordinate = group.replaceAll(".", "/") + "/" + name + "/1.0.0";
const directory = await mkdtemp(join(tmpdir(), "jvm-client-"));
const path = file => join(directory, file);
const digest = async file => sha256(await readFile(file));
const text = file => readFile(path(file), "utf8");
const run = (command, args, failure, cwd = directory) => {
	const result = spawnSync(command, args, {
		cwd, encoding: "utf8", timeout: 120_000
		, env: { PATH: process.env.PATH, JAVA_HOME: process.env.JAVA_HOME, HOME: directory, LANG: "C.UTF-8" }
	});
	if(result.error) throw result.error;
	const log = result.stdout + result.stderr;
	if(failure === "diagnostics") return { log, status: result.status };
	if(failure)
	{
		assert.equal(result.status, 1, log);
		assert.match(log, failure);
	}
	else assert.equal(result.status, 0, log);
	return result.stdout.trim();
};
try
{
	if(taskPackage)
	{
		await cp(process.env.LEAN_BRIDGE_JVM_TASK_M2_SEED, path("repo"), { recursive: true });
		await assert.rejects(readdir(path("repo/" + group.replaceAll(".", "/"))), { code: "ENOENT" });
		assert.equal(await digest(path("repo/org/jetbrains/kotlinx/kotlinx-coroutines-core-jvm/1.8.0/kotlinx-coroutines-core-jvm-1.8.0.jar")),
			"9860906a1937490bf5f3b06d2f0e10ef451e65b95b269f22daf68a3d1f5065c5");
	}
	else assert.ok(await seedConsumerMaven(path("repo")), "Set LEAN_BRIDGE_CONSUMER_MAVEN_FEED to the pinned Maven plugin feed");
	await writeFile(path("pom.xml"), jvmConsumerPom(pkg));
	await writeFile(path("settings.xml"), mavenSettings);
	const source = join(root, "packages/maven/repository", coordinate, base + "-sources.jar");
	const archive = extension => join(root, "archives", base + extension);
	run("jar", ["xf", archive(".jar"), "META-INF/lean-bridge/sources.jar.sha256"]);
	const sourcesSha256 = (await text("META-INF/lean-bridge/sources.jar.sha256")).trim();
	assert.equal(await digest(source), sourcesSha256);
	run("mvn", ["-o", "-B", "-q", "-s", "settings.xml"
		, "-Dmaven.repo.local=" + path("repo")
		, mavenGoals.install, "-Dfile=" + archive(".jar")
		, "-DpomFile=" + archive(".pom"), "-Dsources=" + source
		, mavenGoals.resolve, "-Dmdep.outputFile=classpath.txt"]);
	const classpath = (await text("classpath.txt")).trim();
	const installed = path(join("repo", coordinate, base));
	assert.ok(classpath.split(delimiter).includes(installed + ".jar"));
	assert.ok(classpath.split(delimiter).every(item => item.startsWith(path("repo/")) && !item.endsWith("-sources.jar")));
	for(const file of pkg.artifacts) assert.equal(await digest(installed + file.path.slice(-4)), file.sha256);
	assert.equal(await digest(installed + "-sources.jar"), sourcesSha256);
	const metadata = "META-INF/lean-bridge/";
	const input = metadata + (taskPackage ? "generated/src" : "jvm/src");
	const binding = metadata + (taskPackage ? "" : "component/") + "binding-ir.json";
	run("jar", ["xf", installed + ".jar", input, binding]);
	await mkdir(path("sources"));
	run("jar", ["--extract", "--file", installed + "-sources.jar"], null, path("sources"));
	const embedded = input + "/main/";
	const files = (await readdir(path("sources"), { recursive: true })).filter(name => /\.(?:java|kt)$/u.test(name));
	const originals = (await readdir(path(embedded), { recursive: true })).filter(name => /\.(?:java|kt)$/u.test(name));
	assert.deepEqual(files.sort(), originals.map(name => name.replace(/^(?:java|kotlin)\//u, "")).sort());
	for(const file of originals)
		assert.equal(await digest(path(embedded + file)), await digest(path("sources/" + file.replace(/^(?:java|kotlin)\//u, ""))));
	const parameter = route === "reviewed" ? reviewed : ordinary;
	const names = "org/leanbridge/" + (intervals || callbacks || taskPackage ? name : "owned_aggregates") + "/";
	const api = "sources/" + names + (kotlin ? "kotlin/Api.kt" : "Api.java");
	const docs = await text(api);
	const hint = intervals ? "Calling width — Intervals.distance"
		: workshop ? "Workshop.update" : timers ? "Timers.immediate" : callbacks ? "CallbackSubtypes.callHost" : "Once Lean receives " + parameter;
	assert.ok(docs.includes(hint));
	if(intervals)
	{
		assert.ok(docs.includes("Building " + parameter + " with Intervals.make — Intervals.keeps"));
		assert.ok(docs.includes("Return the distance between the endpoints."));
	}
	if(name === "borrow")
	{
		assert.ok(docs.includes("The result borrows from " + (route === "ordinary" ? "ticket" : "owner0")));
		assert.ok(docs.includes("closing its last shared handle"));
	}
	const ir = JSON.parse(await text(binding));
	const fn = ir.declarations.find(item => item.name === operation);
	if(workshop)
	{
		assert.deepEqual(fn.parameters.map(p => p.name), ["box", "value"]);
		assert.ok(docs.includes("Closing the binding does not close it."));
		assert.ok(docs.includes("value must be between 0 and 4,294,967,295, inclusive."));
		assert.ok(docs.includes("The task keeps visit until it finishes or is canceled."));
	}
	else if(timers)
	{
		assert.equal(fn.parameters[0].name, parameter);
		assert.ok(docs.includes("n must be a nonnegative integer."));
		assert.ok(docs.includes("Timers.units"));
	}
	else assert.equal(fn.source.extensions["lean-lang.org/parameter-names"][0], parameter);
	if(!kotlin)
	{
		run("javadoc", ["-quiet", "-Xdoclint:all,-missing", "-d", "docs", "-classpath", classpath, api]);
		const page = workshop ? "Api.Bound.html" : "Api.html";
		assert.ok((await text("docs/" + names + page)).includes(intervals ? "Intervals.distance" : hint));
	}
	const extension = kotlin ? "kt" : "java", file = client + "." + extension;
	const program = await readFile(new URL("./" + file, import.meta.url), "utf8");
	const body = kotlin && ordinary !== parameter ? program.replaceAll(ordinary + " = ", parameter + " = ") : program;
	await writeFile(path(file), body);
	const compile = (name, failure) => kotlin
		? run("kotlinc", ["-jvm-target", "22", "-Werror", "-Xrender-internal-diagnostic-names", "-classpath", classpath, "-d", "classes", name], failure)
		: run("javac", ["-XDrawDiagnostics", "-proc:none", "-classpath", classpath, "-d", "classes", name], failure);
	await mkdir(path("classes"));
	compile(file);
	const negative = !intervals ? [] : kotlin ? [
		["Api.width(" + parameter + " = null)", "NULL_FOR_NONNULL_TYPE"]
		, ["Api.WidthInput.create(1)", "ARGUMENT_TYPE_MISMATCH"]
		, ["Api.WidthInput(arrayOf())", "INVISIBLE_REFERENCE"]
	] : [
		["Api.WidthInput.create(1)", "compiler.err.cant.apply.symbol"]
		, ["new Api.WidthInput(new Object[0])", "compiler.err.report.access"]
	];
	let rejection;
	if(audit)
	{
		assert.ok(!taskPackage);
		const bad = "Reject." + extension;
		const imported = names.replaceAll("/", ".") + (kotlin ? "kotlin.Api" : "Api");
		const lines = ["import " + imported + (kotlin ? "" : ";")
			, kotlin ? "fun invalid() {" : "class Reject { void invalid() {"];
		const controls = [];
		const add = (call, position, code) => {
			const source = call + (kotlin ? "" : ";");
			lines.push(source);
			controls.push({ source, position, code, line: lines.length });
		};
		const wrong = kotlin ? "ARGUMENT_TYPE_MISMATCH" : "compiler.err.cant.apply.symbol";
		add("Api." + operation + "(1)", operation + ".argument", wrong);
		if(kotlin)
		{
			add("Api." + operation + "(" + parameter + " = null)", operation + ".null", "NULL_FOR_NONNULL_TYPE");
			const stale = route === "reviewed" ? ordinary : reviewed;
			add("Api." + operation + "(" + parameter + " = TODO(), " + stale + " = 1)",
				operation + ".otherRoute", "NAMED_PARAMETER_NOT_FOUND");
		}
		if(intervals)
		{
			add("Api.WidthInput.create(1)", "width.constructor", wrong);
			const [call, reason] = negative.at(-1);
			add(call, "width.private", reason);
		}
		else if(callbacks) add("Api.CallHostInput.create(1)", "callHost.constructor", wrong);
		else add("Api.serial(1)", "serial.ticket", wrong);
		lines.push(kotlin ? "}" : "} }");
		await writeFile(path(bad), lines.join("\n") + "\n");
		const { log, status } = compile(bad, "diagnostics");
		const diagnostics = [], unexpected = [];
		for(const row of log.trim().split(/\r?\n/u))
		{
			const match = kotlin ? /^([^:]+):(\d+):(\d+): error: \[([A-Z_0-9]+)\]/u.exec(row)
				: /^([^:]+):(\d+):(\d+): (compiler\.err\.[\w.]+)/u.exec(row);
			if(match) diagnostics.push({ file: match[1], line: +match[2], column: +match[3], code: match[4] });
			else if((!kotlin && !/^\d+ errors?$/u.test(row)) || /error:|exception|fatal/iu.test(row)) unexpected.push(row);
		}
		rejection = rejectionInventory({ file: bad, controls, diagnostics, status });
		rejection.issues.push(...unexpected);
	}
	else for(const [call, reason] of negative)
	{
		const bad = "Reject." + extension;
		await writeFile(path(bad), kotlin ? "import org.leanbridge.intervals.kotlin.Api\nfun invalid() { " + call + " }\n"
			: "import org.leanbridge.intervals.Api;\nclass Reject { void invalid() { " + call + "; } }\n");
		compile(bad, new RegExp(reason.replaceAll(".", "\\."), "u"));
	}
	const output = run("java", ["-ea", "--enable-native-access=ALL-UNNAMED"
		, "-classpath", "classes" + delimiter + classpath
		, kotlin ? client + "Kt" : client, parameter]);
	assert.equal(output, workshop ? "level=34 same=true" : intervals ? "interval.reversed [hi]\n".repeat(2)
		+ "interval.reversed [1, 2, hi]\n".repeat(2) + "width=7 snapshot=7"
		: timers ? "task=42 stream=2 recovered=1"
			: callbacks ? "fallback=0 replies=1 path=[1, value] recovered=1 closed=true"
				: "rejected=1 expired=4 retained=42");
	const report = {
		language, route, parameter, receiptSha256: await digest(receiptPath)
		, ...["borrow", "transfer", "callbacksubtypes"].includes(name) && { name }
		, archives: pkg.artifacts
		, bindingIrSha256: receipt.profiles[0].bindingIrSha256
		, sourcesSha256, apiSha256: sha256(docs)
		, clientSha256: sha256(body), rejected: negative.map(row => row[1]), output
	};
	console.log(JSON.stringify(audit ? { ...rejection, report } : report, null, 2));
}
finally
{
	await rm(directory, { recursive: true, force: true });
}
