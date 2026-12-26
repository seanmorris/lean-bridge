/**
 * Kotlin copied surfaces retain exact types and share private JVM ownership.
 *
 * @file
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { compileCopiedKotlinModel, renderCopiedKotlinPackage, generateCopiedJvmKotlinPackage } from "../src/backends/jvm/copied-kotlin.mjs";
import { compileCopiedJvmModel } from "../src/backends/jvm/copied-model.mjs";
import { generateCopiedJvmPackage } from "../src/backends/jvm/copied-values.mjs";
import { jvmValue } from "../src/backends/jvm/callables.mjs";
import { jvmHostSignature } from "../src/backends/jvm/editor.mjs";
import { jvmIOIdentifier } from "../src/backends/jvm/sync-io.mjs";
import { validateKotlinCompilation } from "../src/build/compile-jvm-sources.mjs";
import { collectionReviewedIr } from "./helpers/collection-fixture.mjs";
import { compoundReviewedIr } from "./helpers/compound-fixture.mjs";
import { nativeVariantReviewedIr } from "./helpers/native-variant-fixture.mjs";
import { nativeAliasReviewedIr } from "./helpers/native-alias-fixture.mjs";
import { listReviewedIr } from "./helpers/list-fixture.mjs";
import { callableReviewedIr } from "./helpers/callable-fixture.mjs";
import { cVariantReviewedIr } from "./helpers/c-variant-fixture.mjs";

test("checked JVM factories require a native validator and retain safe public names in both languages", async () => {
	const ir = JSON.parse(await readFile("integrations/guarantees/consumers/intervals.binding-ir.json", "utf8"));
	const java = "src/main/java/org/leanbridge/intervals/Api.java";
	const kotlin = "src/main/kotlin/org/leanbridge/intervals/kotlin/Api.kt";
	assert.doesNotMatch(generateCopiedJvmKotlinPackage(ir)[java], /class WidthInput/u);
	for(const fn of ir.declarations)
		fn.source.extensions["lean-lang.org/parameter-names"] = fn.parameters.map(site => site.name);
	ir.declarations[0].documentation.summary = "Measure it. /* nested */ @hidden";
	const files = generateCopiedJvmKotlinPackage(ir);
	for(const api of [java, kotlin])
	{
		assert.match(files[api], /class WidthInput/u);
		assert.match(files[api], /interval must be accepted by Intervals\.make/u);
		assert.doesNotMatch(files[api], /\/\* nested|@hidden/u);
	}
	assert.match(files[java], /width\(Interval interval\)/u);
	assert.match(files[kotlin], /fun create\(interval:/u);
	const plain = collectionReviewedIr();
	for(const fn of plain.declarations)
		fn.source.extensions["lean-lang.org/parameter-names"] = fn.parameters.map(() => "class");
	const api = generateCopiedJvmKotlinPackage(plain);
	assert.match(api["src/main/java/org/leanbridge/collections/Api.java"], /class_/u);
	assert.ok(Object.values(api).every(source => !source.includes("lb_checked_")));
});

test("JVM host signatures explain ownership and keep private frame variables out of public calls", () => {
	const api = { types: [{ id: "host:meter.Box", kind: "resource" }], assurance: [] };
	const declaration = {
		source: { extensions: { "lean-bridge.dev/host-members": [] } }
		, documentation: { summary: "Set the level." }
		, parameters: [{ name: "box", type: { kind: "named", id: "host:meter.Box" } }
			, { name: "class", type: { kind: "primitive", name: "uint32" } }]
		, result: { type: { kind: "primitive", name: "unit" } }
	};
	const render = () => jvmHostSignature({
		api, declaration, types: ["T0", "long"], name: "update"
		, output: "void", entry: "_bound0", throws: true
		, identifier: jvmIOIdentifier
	});
	assert.match(render(), /box is your application’s object/u);
	assert.match(render(), /class_ must be between 0 and 4,294,967,295/u);
	assert.match(render(), /public void update\(T0 box, long class_\) throws Exception \{ _bound0\(box, class_\);/u);
	declaration.parameters[0].name = "class_";
	assert.match(render(), /update\(T0 class_, long class__2\)/u);
});

test("Maven packaging rejects missing or altered Kotlin compiler metadata", () => {
	const evidence = { namespace: "org.leanbridge.collections.kotlin"
		, standardLibraryVersion: "2.2.0"
		, version: "info: kotlinc-jvm 2.2.0 (JRE 22.0.2)"
		, module: "lean_bridge_org_leanbridge_collections"
		, options: ["-module-name", "lean_bridge_org_leanbridge_collections"
			, "-jvm-target", "22", "-no-reflect", "-no-stdlib", "-Werror"
			, "-Xrender-internal-diagnostic-names"]
		, compilerFiles: Object.fromEntries(["kotlin-compiler.jar", "kotlin-stdlib.jar", "annotations-13.0.jar"].map(name => [name, "a".repeat(64)])) };
	const validate = value => validateKotlinCompilation(value, "org.leanbridge.collections");
	assert.doesNotThrow(() => validate(evidence)); assert.throws(() => validate(null));
	for(const change of [
		value => { value.namespace = "org.other.kotlin"; }
		, value => { value.module = "../../other"; }
		, value => { value.options[3] = "21"; }
		, value => { value.options.pop(); }
		, value => { value.version = "info: kotlinc-jvm 2.1.0 (JRE 22.0.2)"; }
		, value => { value.standardLibraryVersion = "2.1.0"; }
		, value => { delete value.compilerFiles["kotlin-stdlib.jar"]; }
		, value => { value.compilerFiles["kotlin-compiler.jar"] = "not-a-hash"; }
		, value => { value.compilerFiles["../other.jar"] = "a".repeat(64); }
	]) {
		const invalid = structuredClone(evidence); change(invalid);
		assert.throws(() => validate(invalid), /compiler contract/);
	}
});

test("the Java pass retains Kotlin annotations on its closed classpath", async () => {
	const source = await readFile("src/build/compile-jvm-sources.mjs", "utf8");
	assert.match(source, /classpath = \["classes", join\(lib, "kotlin-stdlib\.jar"\)[\s\S]*join\(lib, "annotations-13\.0\.jar"\)\]\.join\(delimiter\);/u);
});

test("Kotlin collections retain every primitive and all 24 explicitly typed array levels", () => {
	const ir = collectionReviewedIr(), before = JSON.stringify(ir);
	const original = generateCopiedJvmPackage(ir), model = compileCopiedKotlinModel(ir), rendered = renderCopiedKotlinPackage(ir);
	assert.equal(JSON.stringify(ir), before); assert.deepEqual(generateCopiedJvmPackage(ir), original);
	assert.equal(model.surface.functions.length, 35);
	const deep = model.surface.functions.find(fn => fn.publicName === "deep");
	const expected = "kotlin.Array<".repeat(23) + "kotlin.LongArray" + ">".repeat(23);
	assert.equal(model.kotlinType(jvmValue(model, deep.declaration.parameters[0].type)), expected);
	assert.equal(model.kotlinType(jvmValue(model, deep.declaration.result.type)), expected);
	const fields = model.surface.copies.find(copy => copy.record?.name === "Primitives").fields;
	assert.deepEqual(fields.map(field => model.kotlinType(field.type)), [
		"`org`.`leanbridge`.`collections`.Unit", "kotlin.Boolean"
		, "kotlin.Int", "kotlin.Int", "kotlin.Long", "java.math.BigInteger"
		, "kotlin.Byte", "kotlin.Short", "kotlin.Int", "kotlin.Long"
		, "java.math.BigInteger", "java.math.BigInteger"
		, "kotlin.Float", "kotlin.Double", "kotlin.String", "kotlin.ByteArray"
		, "kotlin.Int", "java.math.BigInteger", "kotlin.Long"
	]);
	const api = rendered.files[rendered.publicFiles.find(path => path.endsWith("/Api.kt"))];
	assert.ok(api.includes(`fun \`deep\`(arg0: ${expected}): ${expected}`));
	assert.equal([...api.matchAll(/fun `/g)].length, 35);
	assert.doesNotMatch(api, /kotlin\.Any|Object\b|MemorySegment|java\.lang\.reflect/);
	const javaValues = original["src/main/java/org/leanbridge/collections/Primitives.java"];
	const kotlinValues = rendered.files[
		"src/main/kotlin/org/leanbridge/collections/kotlin/Primitives.kt"];
	const referenceFields = [
		"unit", "u64", "natural", "integer", "text", "bytes", "usize"
	];
	const primitiveFields = [
		"flag", "u8", "u16", "u32", "i8", "i16", "i32", "i64", "f32", "f64"
		, "char_", "isize"
	];
	for(const field of referenceFields)
	{
		assert.match(javaValues, new RegExp(
			`java\\.util\\.Objects\\.requireNonNull\\(${field}\\);`, "u"));
		assert.match(kotlinValues, new RegExp(
			"java\\.util\\.Objects\\.requireNonNull\\(`" + field + "`\\)", "u"));
	}
	for(const field of primitiveFields)
	{
		assert.doesNotMatch(javaValues, new RegExp(`requireNonNull\\(${field}\\)`, "u"));
		assert.doesNotMatch(kotlinValues, new RegExp(
			"requireNonNull\\(`" + field + "`\\)", "u"));
	}
	const bridge = rendered.files[rendered.internalFiles.find(path => path.endsWith("/KotlinBridge.java"))];
	assert.match(bridge, /final class KotlinBridge/); assert.doesNotMatch(bridge, /public class/);
	const calls = rendered.files[rendered.internalFiles.find(path => path.endsWith("/KotlinCalls.kt"))];
	assert.match(calls, /internal object KotlinCalls/); assert.match(calls, /@kotlin.jvm.JvmSynthetic/);
});

test("Kotlin annotations remain qualified when copied types use annotation or language names", () => {
	const ir = collectionReviewedIr();
	for(const [before, after] of [["Single", "JvmField"], ["Count", "Suppress"], ["Empty", "JvmStatic"]])
		ir.types.find(type => type.name === before).name = after;
	ir.types.find(type => type.name === "Pair").fields[0].name = "when";
	const output = renderCopiedKotlinPackage(ir);
	const sources = Object.values(output.files).join("\n");
	assert.doesNotMatch(sources, /@(JvmField|JvmStatic|JvmSynthetic|Suppress)\b/);
	assert.match(sources, /val `when`: kotlin.Long/);
	assert.ok(output.publicFiles.some(path => path.endsWith("/JvmField.kt")));
});

test("Kotlin generated helper names cannot replace existing Java records", () => {
	const ir = collectionReviewedIr();
	ir.types.find(type => type.name === "Primitives").name = "KotlinRuntime";
	ir.types.find(type => type.name === "Single").name = "KotlinCalls";
	ir.types.find(type => type.name === "Count").name = "KotlinBridge";
	const model = compileCopiedKotlinModel(ir);
	assert.deepEqual(model.helpers, { runtime: "KotlinRuntime1", calls: "KotlinCalls1", bridge: "KotlinBridge1" });
	const output = renderCopiedKotlinPackage(ir);
	assert.ok(output.internalFiles.some(path => path.endsWith("/KotlinRuntime1.java")));
	assert.ok(output.publicFiles.some(path => path.endsWith("/kotlin/KotlinRuntime.kt")));
});

for(const [name, fixture] of Object.entries({
	collections: collectionReviewedIr, compounds: compoundReviewedIr
	, variants: nativeVariantReviewedIr, aliases: nativeAliasReviewedIr
	, lists: listReviewedIr, callables: callableReviewedIr
}))
	test(`Kotlin ${name} preserve Java native layouts and the shared native owner`, () => {
		const ir = fixture(), java = compileCopiedJvmModel(ir), kotlin = compileCopiedKotlinModel(ir), output = renderCopiedKotlinPackage(ir);
		const combined = generateCopiedJvmKotlinPackage(ir), original = generateCopiedJvmPackage(ir);
		for(const [path, source] of Object.entries(original).filter(([path]) => path.endsWith(".java")))
			assert.equal(combined[path], source, path);
		assert.deepEqual(kotlin.surface.copies.map(copy => [copy.name, copy.size, copy.alignment, copy.layout]), java.surface.copies.map(copy => [copy.name, copy.size, copy.alignment, copy.layout]));
		assert.deepEqual(kotlin.surface.functions.map(fn => fn.name), java.surface.functions.map(fn => fn.name));
		const source = output.files[output.internalFiles.find(path => path.endsWith("/KotlinRuntime.java"))];
		assert.match(source, /NativeAssets\.lookup\(\)/);
		assert.doesNotMatch(source, /class ClosureLease|class ProcessGuard|createTempDirectory|System\.load\(/);
		for(const path of output.publicFiles) assert.doesNotMatch(output.files[path], /MemorySegment|SymbolLookup|Linker|Arena/);
		if(name === "callables")
		{
			assert.match(source, /Runtime\.borrow\d+\(/); assert.match(source, /Runtime\.own\d+\(/);
			assert.match(source, /Runtime\.DROP\d+\.invokeExact/); assert.match(source, /Runtime\.ProcessGuard/);
		}
		if(name === "compounds")
		{
			const root = "src/main/kotlin/org/leanbridge/compounds/kotlin/";
			assert.match(output.files[`${root}Option.kt`], /sealed interface Option<out T>/);
			assert.match(output.files[`${root}Result.kt`], /sealed interface Result<out T, out E>/);
			assert.match(output.files[`${root}Pair.kt`], /class Pair<out A, out B>/);
			for(const file of ["Option.kt", "Result.kt", "Pair.kt"])
			{
				assert.doesNotMatch(output.files[root + file], /\bvar\b/);
				assert.doesNotMatch(output.files[root + file]
					, /\b(?:out\s+)?[A-Z]\s*:\s*kotlin\.Any\b|requireNonNull/u);
			}
			assert.match(source, /org\.leanbridge\.compounds\.kotlin\.Option\.some\(/);
			assert.match(source, /org\.leanbridge\.compounds\.kotlin\.Result\.err\(/);
			assert.match(source, /new org\.leanbridge\.compounds\.kotlin\.Pair<>/);
		}
	});

/**
 * Require a consumer fixture to see a copied record constructor's own null
 * refusal, and to build every null-field record inside that refusal.
 *
 * @param source - Java or Kotlin consumer fixture.
 * @param kotlin - Whether the fixture is Kotlin.
 */
const assertSurfacedNullRefusals = (source, kotlin) => {
	assert.match(source, kotlin
		? /catch \(error: java\.lang\.reflect\.InvocationTargetException\) \{ throw error\.targetException \}/u
		: /catch \(java\.lang\.reflect\.InvocationTargetException error\) \{\n[^\n]*\n\s+if \(error\.getCause\(\) instanceof RuntimeException refused\) throw refused;/u);
	const nulls = source.split("\n").filter(line => /\bchange\([^;]*,\s*null\)/u.test(line));
	assert.ok(nulls.length > 0);
	for(const line of nulls)
	{
		const refusal = line.search(/\breject\(NullPointerException/u);
		assert.ok(refusal >= 0 && refusal < line.search(/\bchange\([^;]*,\s*null\)/u), line.trim());
	}
};

test("JVM consumer fixtures surface copied-record constructor null refusals", async () => {
	// Copied records refuse a null reference field in their own constructor, so a
	// reflective helper must not hide that refusal behind InvocationTargetException.
	const variants = generateCopiedJvmPackage(cVariantReviewedIr());
	assert.match(variants["src/main/java/org/leanbridge/variants/ScalarsAll.java"]
		, /java\.util\.Objects\.requireNonNull\(bytes\);/u);
	for(const [path, kotlin] of [
		["tests/fixtures/variant-consumers/java.java", false]
		, ["tests/fixtures/variant-consumers/kotlin.kt", true]
		, ["tests/fixtures/collection-consumers/java.java", false]
		, ["tests/fixtures/collection-consumers/kotlin.kt", true]
	]) assertSurfacedNullRefusals(await readFile(path, "utf8"), kotlin);
	// The pre-repair helper and an eagerly built null record are both refused.
	const java = await readFile("tests/fixtures/collection-consumers/java.java", "utf8");
	const hidden = java.replace(/ {8}\} catch \(java\.lang\.reflect\.InvocationTargetException error\) \{\n(?:[^\n]*\n){3}/u, "");
	assert.notEqual(hidden, java);
	assert.throws(() => assertSurfacedNullRefusals(hidden, false), assert.AssertionError);
	const eager = java.replace("final int field = i; reject(NullPointerException.class, () -> call(() -> Api.recordReverse(new Primitives[] {scalar, change(scalar, field, null)})));"
		, "var invalid = change(scalar, i, null); reject(NullPointerException.class, () -> call(() -> Api.recordReverse(new Primitives[] {scalar, invalid})));");
	assert.notEqual(eager, java);
	assert.throws(() => assertSurfacedNullRefusals(eager, false), assert.AssertionError);
	const kotlin = await readFile("tests/fixtures/variant-consumers/kotlin.kt", "utf8");
	const unwrapped = kotlin.replace(/ {4}catch \(error: java\.lang\.reflect\.InvocationTargetException\) \{ throw error\.targetException \}\n/u, "");
	assert.notEqual(unwrapped, kotlin);
	assert.throws(() => assertSurfacedNullRefusals(unwrapped, true), assert.AssertionError);
});
