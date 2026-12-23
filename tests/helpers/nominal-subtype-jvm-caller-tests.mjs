/**
 * Genuine public API compilation and independent synthetic JVM caller controls.
 * These checks never execute Lean or replace installed-package acceptance.
 *
 * @file
 */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import { generateCopiedJvmKotlinPackage } from "../../src/backends/jvm/copied-kotlin.mjs";
import { compileJvmSources } from "../../src/build/compile-jvm-sources.mjs";
import { nativeArtifactPaths } from "../../src/build/native-artifacts.mjs";
import { createDeterministicZip } from "../../src/release/deterministic-zip.mjs";
import { nominalSubtypeJvmCaller, nominalSubtypeJvmModel, nominalSubtypeJvmReview, parseNominalSubtypeJvmResult } from "./nominal-subtype-jvm-fixture.mjs";
import { runNominalSubtypeJvmProbe } from "./nominal-subtype-jvm-probe.mjs";
import { runNominalSubtypeKotlinNullProbe } from "./nominal-subtype-jvm-nullability.mjs";
import { nativeFixtureEnvironment, runCopied, copiedCleanEnvironment } from "./copied-fixture-install.mjs";
import { captureCorpusCompiler } from "./type-corpus-compiler.mjs";
import { waitNominalSubtypeDotnetResources } from "./nominal-subtype-dotnet-resources.mjs";
import { saveLakeFile } from "./lake-workspace.mjs";

const flag = process.env.LEAN_BRIDGE_NOMINAL_SUBTYPE_JVM_CALLER_TEST;
assert.ok(flag === undefined || flag === "0" || flag === "1");

const syntheticArchive = async root => {
	const payload = join(root, "synthetic-payload"), files = {};
	for(const path of await nativeArtifactPaths(join(root, "classes")))
	{
		const bytes = await readFile(join(root, "classes", path));
		await saveLakeFile(payload, path, bytes); files[path] = { bytes: bytes.length, sha256: sha256(bytes) };
	}
	const manifest = "Manifest-Version: 1.0\n\n";
	await saveLakeFile(payload, "META-INF/MANIFEST.MF", manifest);
	files["META-INF/MANIFEST.MF"] = { bytes: Buffer.byteLength(manifest), sha256: sha256(manifest) };
	await saveLakeFile(payload, "META-INF/lean-bridge/package-receipt.json", canonicalJson({
		schemaVersion: 1, kind: "lean-bridge-ordinary-maven-package"
		, ecosystem: "maven", syntheticOnly: true, files
	}));
	return createDeterministicZip({ directory: payload, sourceDateEpoch: 315532800 });
};

const compileCaller = async (root, profile, classpath, target, environment) => {
	await mkdir(join(root, target));
	if(profile === "java") return runCopied(environment.LEAN_BRIDGE_JAVAC
		, ["--release", "22", "-Werror", "-proc:none", "-cp", classpath, "-d", target, "consumer.java"], root);
	return runCopied(environment.LEAN_BRIDGE_KOTLINC
		, ["-Werror", "-jvm-target", "22", "-cp", classpath, "consumer.kt", "-include-runtime", "-d", target + "/consumer.jar"]
		, root, { ...copiedCleanEnvironment, PATH: "/usr/bin:/bin", JAVA_HOME: dirname(dirname(environment.LEAN_BRIDGE_JAVA)) });
};

test("nominal JVM callers compile against genuine APIs and reject every independent faulty model", {
	skip: flag !== "1", timeout: 1_800_000
}, async t => {
	const environment = nativeFixtureEnvironment(["java", "kotlin"]);
	const stdlib = join(dirname(dirname(environment.LEAN_BRIDGE_KOTLINC)), "lib/kotlin-stdlib.jar");
	let callers = 0, controls = 0, probes = 0, nullProbes = 0;
	for(const mode of ["full", "result-only"])
	{
		await waitNominalSubtypeDotnetResources("build", { notify: message => t.diagnostic(message) });
		const root = await mkdtemp(join(tmpdir(), "lean-bridge-nominal-jvm-caller-controls-"));
		let complete = false;
		try
		{
			const files = generateCopiedJvmKotlinPackage(nominalSubtypeJvmReview(mode));
			for(const [path, source] of Object.entries(files)) await saveLakeFile(root, path, source);
			const compilation = await compileJvmSources({ root, files, environment });
			await saveLakeFile(root, "compilation.json", canonicalJson(compilation));
			const archive = await syntheticArchive(root);
			for(const invalid of [false, true])
			{
				await runNominalSubtypeKotlinNullProbe({ root: join(root, `nullability-${invalid}`)
					, archive, archiveSha256: sha256(archive), environment, mode, invalid
					, output: join(root, `nullability-${invalid}-records`) });
				nullProbes++;
			}
			for(const profile of ["java", "kotlin"])
			{
				await runNominalSubtypeJvmProbe({ root: join(root, `api-${profile}`)
					, archive, archiveSha256: sha256(archive), environment, profile, mode
					, output: join(root, `api-${profile}-records`) });
				probes++;
				const model = await nominalSubtypeJvmModel(profile, mode), modelPath = `model-${profile}/Api.java`, modelClasses = `model-${profile}-classes`;
				await saveLakeFile(root, modelPath, model); await mkdir(join(root, modelClasses));
				await runCopied(environment.LEAN_BRIDGE_JAVAC, ["--release", "22", "-Werror", "-proc:none", "-cp", `classes:${stdlib}`, "-d", modelClasses, modelPath], root);
				for(const route of ["ordinary", "reviewed"])
				{
					// The independent, unnamed model has no checked ABI. Compile
					// against its original refusal type only in this synthetic test.
					const caller = await nominalSubtypeJvmCaller(profile, route, mode);
					const source = caller.replace("org.leanbridge.nominalsubtypes.Api.ValidationException", "IllegalArgumentException");
					assert.equal(source !== caller, mode === "full");
					const extension = profile === "java" ? "java" : "kt";
					await saveLakeFile(root, `consumer.${extension}`, source);
					await compileCaller(root, profile, "classes", `genuine-${profile}-${route}`, environment);
					const classpath = `${modelClasses}:classes`, target = `model-${profile}-${route}`;
					await compileCaller(root, profile, classpath, target, environment);
					const args = ["-cp"
						, `${classpath}:${profile === "java" ? target : target + "/consumer.jar"}`
						, profile === "java" ? "Consumer" : "ConsumerKt"];
					const env = { ...copiedCleanEnvironment, NOMINAL_JVM_ROUTE: route };
					const accepted = await runCopied(environment.LEAN_BRIDGE_JAVA, args, root, env);
					assert.equal(accepted.stderr, ""); parseNominalSubtypeJvmResult(accepted.stdout, profile, mode);
					await saveLakeFile(root, `${profile}-${route}-accepted.json`, canonicalJson(accepted));
					callers++;
					const mutants = ["scalar", "short-array", "missing-pair-values"
						, "missing-event-choices", "missing-event-value"
						, "truncate-envelope", "wrong-choice-tag", "swap-pair"
						, "negative-nat"
						, ...mode === "full" ? ["first", "second", "combine", "nested"
							, "plain-fin", "wrong-error-path", "fin-after-subtype"
							, "mutate-accepted-input", "mutate-rejected-input"
							, "null-choice"] : []];
					for(const mutant of mutants)
					{
						const failed = await captureCorpusCompiler(environment.LEAN_BRIDGE_JAVA, args, root, { ...env, NOMINAL_JVM_MUTANT: mutant });
						await saveLakeFile(root, `${profile}-${route}-${mutant}.json`, canonicalJson(failed));
						assert.equal(failed.code, 1, `${profile}/${route}/${mode}/${mutant}`);
						assert.equal(failed.stdout, ""); assert.match(failed.stderr, /AssertionError: (?:failed:|accepted:)/u);
						controls++;
					}
					t.diagnostic(`${profile} ${route} ${mode}: genuine API compiled; ${mutants.length} synthetic caller controls passed`);
				}
			}
			complete = true;
		}
		finally
		{
			if(complete) await rm(root, { recursive: true });
			else t.diagnostic(`Retained failed source-only JVM controls: ${root}`);
		}
	}
	assert.equal(callers, 8); assert.equal(controls, 112); assert.equal(probes, 4); assert.equal(nullProbes, 4);
	t.diagnostic("Eight genuine caller compilations, 112 synthetic mutations, four API probes and four nullability/control compilations; no Lean or installed execution");
});
