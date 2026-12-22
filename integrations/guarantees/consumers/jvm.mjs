/** @file Compile separate Java and Kotlin clients against an offline Maven installation. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { seedConsumerMaven } from "../../../scripts/lib/consumer-maven-feed.mjs";
import { jvmConsumerPom, mavenGoals, mavenSettings } from "../../../tests/helpers/type-corpus-jvm-tools.mjs";

const root = resolve(process.argv[2]), route = process.argv[3], language = process.argv[4];
assert.ok(["ordinary", "reviewed"].includes(route));
assert.ok(["java", "kotlin"].includes(language));
const kotlin = language === "kotlin";
const name = process.argv[5] ?? "intervals";
const examples = {
	intervals: ["Intervals", "width", "value", "interval"]
	, callbacksubtypes: ["Callbacks", "callHost", "callback", "handler"]
	, borrow: ["Borrow", "transferTicket", "value", "owner0"]
	, transfer: ["Transfer", "retainTicket", "ticket", "arg0"]
};
assert.ok(Object.hasOwn(examples, name));
const [client, operation, ordinary, reviewed] = examples[name];
const intervals = name === "intervals";
const callbacks = name === "callbacksubtypes";
const receiptPath = join(root, "package-set-receipt.json");
const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath });
const pkg = receipt.packages.find(p => p.ecosystem === "maven");
assert.equal(pkg.name, "org.leanbridge:" + name);
assert.equal(pkg.version, "1.0.0");
const base = name + "-1.0.0", coordinate = "org/leanbridge/" + name + "/1.0.0";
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
	assert.ok(await seedConsumerMaven(path("repo")), "Set LEAN_BRIDGE_CONSUMER_MAVEN_FEED to the pinned Maven plugin feed");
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
	run("jar", ["xf", installed + ".jar", metadata + "jvm/src", metadata + "component/binding-ir.json"]);
	await mkdir(path("sources"));
	run("jar", ["--extract", "--file", installed + "-sources.jar"], null, path("sources"));
	const embedded = metadata + "jvm/src/main/";
	const files = (await readdir(path("sources"), { recursive: true })).filter(name => /\.(?:java|kt)$/u.test(name));
	const originals = (await readdir(path(embedded), { recursive: true })).filter(name => /\.(?:java|kt)$/u.test(name));
	assert.deepEqual(files.sort(), originals.map(name => name.replace(/^(?:java|kotlin)\//u, "")).sort());
	for(const file of originals)
		assert.equal(await digest(path(embedded + file)), await digest(path("sources/" + file.replace(/^(?:java|kotlin)\//u, ""))));
	const parameter = route === "reviewed" ? reviewed : ordinary;
	const names = "org/leanbridge/" + (intervals || callbacks ? name : "owned_aggregates") + "/";
	const api = "sources/" + names + (kotlin ? "kotlin/Api.kt" : "Api.java");
	const docs = await text(api);
	const hint = intervals ? "Calling width — Intervals.distance"
		: callbacks ? "CallbackSubtypes.callHost" : "Once Lean receives " + parameter;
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
	const ir = JSON.parse(await text(metadata + "component/binding-ir.json"));
	const fn = ir.declarations.find(item => item.name === operation);
	assert.equal(fn.source.extensions["lean-lang.org/parameter-names"][0], parameter);
	if(!kotlin)
	{
		run("javadoc", ["-quiet", "-Xdoclint:all,-missing", "-d", "docs", "-classpath", classpath, api]);
		assert.ok((await text("docs/" + names + "Api.html")).includes(intervals ? "Intervals.distance" : hint));
	}
	const extension = kotlin ? "kt" : "java", file = client + "." + extension;
	const program = await readFile(new URL("./" + file, import.meta.url), "utf8");
	const body = kotlin ? program.replaceAll(ordinary + " = ", parameter + " = ") : program;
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
	for(const [call, reason] of negative)
	{
		const bad = "Reject." + extension;
		await writeFile(path(bad), kotlin ? "import org.leanbridge.intervals.kotlin.Api\nfun invalid() { " + call + " }\n"
			: "import org.leanbridge.intervals.Api;\nclass Reject { void invalid() { " + call + "; } }\n");
		compile(bad, new RegExp(reason.replaceAll(".", "\\."), "u"));
	}
	const output = run("java", ["-ea", "--enable-native-access=ALL-UNNAMED"
		, "-classpath", "classes" + delimiter + classpath
		, kotlin ? client + "Kt" : client, parameter]);
	assert.equal(output, intervals ? "interval.reversed [hi]\n".repeat(2)
		+ "interval.reversed [1, 2, hi]\n".repeat(2) + "width=7 snapshot=7"
		: callbacks ? "fallback=0 replies=1 path=[1, value] recovered=1 closed=true"
			: "rejected=1 expired=4 retained=42");
	console.log(JSON.stringify({
		language, route, parameter, receiptSha256: await digest(receiptPath)
		, archives: pkg.artifacts
		, bindingIrSha256: receipt.profiles[0].bindingIrSha256
		, sourcesSha256, apiSha256: sha256(docs)
		, clientSha256: sha256(body), rejected: negative.map(row => row[1]), output
	}, null, 2));
}
finally
{
	await rm(directory, { recursive: true, force: true });
}
