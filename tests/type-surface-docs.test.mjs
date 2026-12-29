/**
 * Prevent conversion documentation from exceeding its position-specific evidence.
 *
 * @file
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { docPages } from "../site/registry.mjs";
import { readTypeSurface, typeSurfaceCells } from "../src/adoption/type-surface.mjs";
import {
	cellTypeCoverage, dependentCheckedRecordMatrixEvidenceIds
	, dependentCheckedRecordMatrixProfiles, markdownRawHtml, renderTypeDocuments
	, renderTypeEvidenceBlock, renderTypeNote, renderTypeTable, replaceTypeSection
	, scopedTypeNotes, typeEvidenceForms, typeEvidenceFragment, typeEvidenceHeading
	, typeEvidenceNote, typeEvidencePath, typeGuideProfiles, typeNoteSentences
	, zeroPayloadMatrixEvidenceIds, zeroPayloadMatrixProfiles
} from "../scripts/generate-type-docs.mjs";
import {
	auditTypeSurfaceArchivePins, reconcileTypeSurfaceArchivePins
} from "./helpers/type-surface-archive-pins.mjs";
import {
	authenticatedTypeSurfaceEvidence
} from "./helpers/type-surface-historical-evidence.mjs";
import { alpha } from "../poc/lean-link-spike/descriptors.mjs";
import { generatePhpBindingPackage } from "../src/backends/php/generate.mjs";
import { generateRustBindingPackage } from "../src/backends/rust/generate.mjs";
import { generateCBindingPackage } from "../src/backends/c/generate.mjs";
import { generateCppBindingPackage } from "../src/backends/cpp/generate.mjs";
import { callableReviewedIr } from "./helpers/callable-fixture.mjs";

const root = path.resolve(import.meta.dirname, "..");
const inventory = await readTypeSurface();
const { document, ...contracts } = inventory;
const cells = typeSurfaceCells(document, contracts);
const section = source => source.split("### Type conversions\n")[1]?.split(/^#{1,3} /mu)[0];
const row = (source, lean) => section(source).split("\n").find(line => line.startsWith(`| \`${lean}\` |`));
const installedOnBothRoutes = /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed \|/u;
const checkInstalledResource = (source, profile) => {
	const resource = row(source, "Identity-bearing value");
	assert.match(resource, installedOnBothRoutes);
	assert.match(resource, profile === "perl" ? /`Ticket object`/u : /`Ticket`/u);
	for(const route of ["ordinary-source", "reviewed-ir"])
	{
		const field = cells.find(cell => cell.id === `${profile}/resource/${route}/field`);
		assert.deepEqual(field.stages.installedExecution.evidence, [`installed-repair-${profile}`]);
	}
};
const nestedCheckedRecordLanes = Object.freeze({
	browser: ["node-javascript", "node-typescript", "browser-javascript"
		, "browser-react", "browser-worker"]
	, native: ["c", "cpp"]
	, dotnet: ["dotnet"]
	, jvm: ["java", "kotlin"]
	, perl: ["perl"]
	, php: ["php-native"]
	, "php-wasm": ["php-wasm"]
	, python: ["python"]
	, ruby: ["ruby"]
	, rust: ["rust"]
	, wit: ["wit-wasi"]
});
const nestedCheckedRecordGuides = Object.freeze({
	browser: ["docs/javascript-typescript.md"]
	, native: ["docs/consume/c.md", "docs/consume/cpp.md"]
	, dotnet: ["docs/consume/dotnet.md"]
	, jvm: ["docs/consume/java.md", "docs/consume/kotlin.md"]
	, perl: ["docs/consume/perl.md"]
	, php: ["docs/php.md"]
	, "php-wasm": ["docs/php.md"]
	, python: ["docs/consume/python.md"]
	, ruby: ["docs/consume/ruby.md"]
	, rust: ["docs/consume/rust.md"]
	, wit: ["docs/consume/wit-wasi.md"]
});
const callbackCheckedRecordLanes = Object.freeze({
	browser: ["node-javascript", "node-typescript", "browser-javascript"
		, "browser-react", "browser-worker"]
	, native: ["c", "cpp"]
	, languages: ["python", "ruby", "rust"]
	, perl: ["perl"]
	, dotnet: ["dotnet"]
	, jvm: ["java", "kotlin"]
	, "php-native": ["php-native"]
	, "wit-wasi": ["wit-wasi"]
});

test("immutable archive pins agree with their retained indices", async () => {
	const authenticatedFiles = await authenticatedTypeSurfaceEvidence();
	assert.deepEqual(await auditTypeSurfaceArchivePins(document, {
		authenticatedFiles
	}), []);
	const candidate = structuredClone(document);
	const archivePath
		= "docs/evidence/zero-payload-checked-record-native-20261021/sources/archiver/src/analyze/owned-metadata-graph.mjs";
	const evidence = candidate.evidence.find(item => item.files.some(file =>
		file.path === archivePath));
	const file = evidence.files.find(item => item.path === archivePath);
	file.sha256 = "0".repeat(64);
	const mismatches = await auditTypeSurfaceArchivePins(candidate, {
		paths: [archivePath], authenticatedFiles
	});
	assert.equal(mismatches.length, 1);
	assert.equal(mismatches[0].path, file.path);
	assert.equal(mismatches[0].authenticatedByIndex, true);
	const repaired = reconcileTypeSurfaceArchivePins(candidate, mismatches);
	assert.deepEqual(repaired.inventory, document);
});

test("every consumer table is generated and includes every inventory source form exactly once", async () => {
	const rendered = await renderTypeDocuments({ root, inventory });
	const reference = await readFile(path.join(root, "docs/reference/types.md"), "utf8");
	assert.match(reference, /^# Types and values\n/u);
	assert.equal(reference.split("## Full type surface\n\n")[1]?.split("\n\n## Generated host types\n")[0], rendered.reference);
	assert.match(rendered.reference, /ordinary-source and compiler-checked reviewed packages.*all seventeen consumer profiles/u);
	assert.match(rendered.reference, /reviewed-native-20260918\.md.*reviewed-wasm-20260918\.md/u);
	assert.doesNotMatch(rendered.reference, /currently use fixed Alpha projections|Rust rejects arbitrary-precision integers/u);
	assert.doesNotMatch(rendered.reference, /Rust's standalone generator rejects arbitrary-precision integers/u);
	assert.match(rendered.reference, /Rust's older Alpha resource projection rejects arbitrary-precision integers.*copied-value generator.*BigUint and BigInt/u);
	assert.deepEqual(new Set(Object.values(typeGuideProfiles).flat()), new Set(document.profiles.map(profile => profile.id)));
	for(const [filename, profiles] of Object.entries(typeGuideProfiles))
	{
		assert.ok(docPages.some(page => page.source === filename), filename);
		const source = await readFile(path.join(root, filename), "utf8");
		assert.equal(source, rendered.documents[filename], filename);
		const table = section(source);
		assert.equal(table.split("\n").filter(line => line.startsWith("| ")).length, document.shapes.length + 2);
		for(const shape of document.shapes) assert.ok(row(source, shape.lean), `${filename}: ${shape.id}`);
		assert.ok(source.indexOf("### Type conversions") < source.indexOf("## Start from a raw Lean package"));
		assert.match(source, /### (?:Alpha example API|Scalar package example|Workshop example API)/u);
		assert.equal(replaceTypeSection(source, renderTypeTable(inventory, profiles, path.posix.relative(path.posix.dirname(filename), "docs/reference/types.md"))), source);
	}
});

test("the evidence page states every moved note once, under its positions, and each guide links to it", async () => {
	const rendered = await renderTypeDocuments({ root, inventory });
	assert.ok(docPages.some(page => page.source === typeEvidencePath), typeEvidencePath);
	assert.equal(await readFile(path.join(root, typeEvidencePath), "utf8"), rendered.evidence);
	const forms = Object.keys(typeEvidenceForms);
	assert.deepEqual(forms, ["checked-record", "subtype", "dependent", "host-null", "proof"]);
	const headings = rendered.evidence.split("\n").filter(line => line.startsWith("### "));
	assert.equal(headings.length, Object.keys(typeGuideProfiles).length * forms.length);
	assert.equal(new Set(headings).size, headings.length);
	for(const [filename, profiles] of Object.entries(typeGuideProfiles))
	{
		const source = rendered.documents[filename];
		const reference = path.posix.relative(path.posix.dirname(filename), typeEvidencePath);
		assert.match(section(source), /\n\nTested scope for [^\n]+: \[checked records\]\([^\n]+\. Each linked block states the hosted acceptance and what remains outside it\.\n\n\| Lean type or source form /u, filename);
		assert.doesNotMatch(section(source), /acceptance\]\([^)]*\) covers /u, filename);
		for(const shape of document.shapes)
		{
			const line = row(source, shape.lean);
			const moved = forms.includes(shape.id);
			// The same five forms link out in every guide, and no other row does.
			assert.equal(line.includes("[Tested scope]("), moved, `${filename}: ${shape.id}`);
			if(!moved) continue;
			const target = `${reference}#${typeEvidenceFragment(shape.id, filename)}`;
			assert.ok(line.endsWith(` [Tested scope](${target}) |`), `${filename}: ${shape.id}`);
			assert.equal(line.split("|").at(-2).trim().indexOf("Required: "), 0, `${filename}: ${shape.id}`);
			assert.ok(section(source).includes(`](${target})`), `${filename}: ${shape.id}`);
			const block = renderTypeEvidenceBlock(inventory, filename, shape.id, cells);
			assert.equal(rendered.evidence.split(block).length, 2, `${filename}: ${shape.id}`);
			assert.ok(block.startsWith(`### ${typeEvidenceHeading(shape.id, filename)}\n\n[`), `${filename}: ${shape.id}`);
			const selected = cells.filter(cell => cell.shape === shape.id && profiles.includes(cell.profile));
			const groups = scopedTypeNotes(selected, profiles);
			for(const cell of selected.filter(item => item.conversionNote))
			{
				// Rendering adds code formatting only.
				assert.equal(typeEvidenceNote(cell).replaceAll("`", "")
					, cell.conversionNote.replaceAll("`", "").replace(/\s+/gu, " ").trim(), cell.id);
				// No claim lost: each sentence is stated once, under a scope that includes this cell.
				for(const sentence of typeNoteSentences(typeEvidenceNote(cell)))
				{
					const stating = groups.filter(group => group.sentences.includes(sentence));
					assert.equal(stating.length, 1, `${cell.id}: ${sentence}`);
					assert.ok(stating[0].cells.some(member => member.id === cell.id), `${cell.id}: ${sentence}`);
				}
			}
			// None added: the block's list items are exactly the grouped note sentences.
			const items = block.split("\n").filter(item => item.startsWith("- ")).map(item => item.slice(2));
			assert.deepEqual(items, groups.flatMap(group => group.sentences), `${filename}: ${shape.id}`);
			assert.equal(new Set(items).size, items.length, `${filename}: ${shape.id}`);
			const labels = block.split("\n").filter(item => /^\*\*.+\*\*$/u.test(item));
			assert.deepEqual(labels, groups.map(group => `**${group.label}**`), `${filename}: ${shape.id}`);
		}
	}
});

test("conversion notes render markup-like host types as code and no table line carries raw HTML", () => {
	const note = "Only the declared HostNull null constructor uses the nullable branch.";
	const markup = "boxed @Nullable T; Option<T> remains explicit None/Some", plain = "undef or T; Option remains generated None/Some";
	assert.equal(renderTypeNote({ hostType: markup, conversionNote: `${markup}. ${note}` }), `\`${markup}\`. ${note}`);
	assert.equal(renderTypeNote({ hostType: plain, conversionNote: `${plain}. ${note}` }), `${plain}. ${note}`);
	assert.equal(renderTypeNote({ hostType: markup, conversionNote: note }), note);
	assert.equal(renderTypeNote({ hostType: null, conversionNote: note }), note);
	assert.equal(renderTypeNote({ hostType: markup, conversionNote: null }), null);
	// Only a CommonMark tag is raw HTML to the site compiler; other angle brackets stay prose.
	for(const text of ["Option<T> remains", "WIT option<T>; source", "</T>", "<!-- note -->"]) assert.match(text, markdownRawHtml);
	for(const text of ["std::vector<uint8_t>. Unit", "Readonly<Record<PropertyKey, never>>", "payload < the live bound"]) assert.doesNotMatch(text, markdownRawHtml);
	// So no generated table line may carry such a tag outside a code span.
	for(const [filename, profiles] of Object.entries(typeGuideProfiles))
		for(const line of renderTypeTable(inventory, profiles, path.posix.relative(path.posix.dirname(filename), "docs/reference/types.md")).split("\n"))
			if(line.startsWith("| ")) assert.doesNotMatch(line.split(/`[^`]*`/u).join(" "), markdownRawHtml, `${filename}: ${line.slice(0, 80)}`);
});

test("zero-payload matrix closure binds every lane, route and documented boundary", async () => {
	const receipt = JSON.parse(await readFile(
		"docs/evidence/zero-payload-checked-record-matrix-closure-20261022.json"
		, "utf8"));
	assert.equal(receipt.schemaVersion, 1);
	assert.equal(receipt.kind, "zero-payload-checked-record-matrix-closure");
	assert.equal(receipt.verifiedRevision
		, "62f29794ea5f7fbaeeea21ac8e4f9876efdf5330");
	assert.deepEqual(receipt.evidenceIdentities, zeroPayloadMatrixEvidenceIds);
	assert.deepEqual(receipt.matrix.profiles, zeroPayloadMatrixProfiles);
	assert.deepEqual(receipt.matrix, {
		laneCount: 11, profileCount: 17, routeCountPerLane: 4
		, evidenceIdentityCount: 44, promotedCellCount: 68
		, shape: "checked-record", positions: ["parameter", "result"]
		, routes: ["ordinary-source", "reviewed-ir"
			, "result-only-ordinary-source", "result-only-reviewed-ir"]
		, profiles: [...zeroPayloadMatrixProfiles]
	});
	assert.equal(new Set(receipt.evidenceIdentities).size, 44);
	assert.ok(receipt.evidenceIdentities.every(id =>
		document.evidence.some(item => item.id === id)));
	const evidence = new Set(receipt.evidenceIdentities);
	const promoted = cells.filter(cell => Object.values(cell.stages)
		.some(stage => stage.evidence.some(id => evidence.has(id))));
	assert.equal(promoted.length, 68);
	assert.deepEqual(new Set(promoted.map(cell => cell.shape))
		, new Set(["checked-record"]));
	assert.deepEqual(new Set(promoted.map(cell => cell.position))
		, new Set(["parameter", "result"]));
	assert.deepEqual(new Set(promoted.map(cell => cell.profile))
		, new Set(zeroPayloadMatrixProfiles));
	assert.equal(receipt.archives.length, 11);
	assert.equal(new Set(receipt.archives.flatMap(item => item.profiles)).size
		, 17);
	for(const archive of receipt.archives)
	{
		const bytes = execFileSync("git", ["show"
			, `HEAD:${archive.root}/index.json`], { maxBuffer: 16 * 1024 * 1024 });
		assert.equal(createHash("sha256").update(bytes).digest("hex")
			, archive.indexSha256, archive.lane);
		assert.ok(Number.isSafeInteger(archive.producerRunId));
		assert.ok(Number.isSafeInteger(archive.artifactId));
	}
	assert.equal(receipt.recurringRuns.length, 11);
	assert.deepEqual(new Set(receipt.recurringRuns.map(item => item.lane))
		, new Set(receipt.archives.map(item => item.lane)));
	assert.ok(receipt.recurringRuns.every(item =>
		Number.isSafeInteger(item.runId) && item.workflow.length > 0));
	assert.deepEqual(receipt.boundaries.excludedPositions
		, ["field", "callback-parameter", "callback-result", "owned"]);

	const rendered = await renderTypeDocuments({ root, inventory });
	const link = /zero-payload-checked-record-matrix-closure-20261022\.md/u;
	for(const path of Object.keys(rendered.documents))
	{
		const block = renderTypeEvidenceBlock(inventory, path, "checked-record", cells);
		assert.equal(rendered.evidence.split(block).length, 2, path);
		assert.match(block, link, path);
		assert.match(block
			, /Fields, callback positions, owned positions and other zero-payload shapes remain outside/u
			, path);
	}
	assert.match(rendered.reference, link);
	assert.match(rendered.reference, /44 route evidence identities/u);
	assert.match(rendered.reference, /68 profile\/path\/position cells/u);
	const incomplete = { document: structuredClone(document), ...contracts };
	const omitted = zeroPayloadMatrixEvidenceIds[0];
	const replacement = `${omitted}-omitted`;
	// Keep the negative control on the current schema. A historical inventory is
	// intentionally incompatible once a later IR constructor (for example
	// HostNull) has entered the exhaustive classifier.
	incomplete.document = JSON.parse(JSON.stringify(incomplete.document)
		.replaceAll(`"${omitted}"`, `"${replacement}"`));
	const refused = await renderTypeDocuments({ root, inventory: incomplete });
	assert.doesNotMatch(refused.reference, link);
	assert.doesNotMatch(refused.evidence, link);
	for(const source of Object.values(refused.documents))
		assert.doesNotMatch(source, link);
	const authorGuides = ["docs/lean/existing-package.md"
		, "docs/lean/export-decisions.md"];
	for(const path of authorGuides)
	{
		const source = await readFile(path, "utf8");
		assert.match(source, link, path);
		assert.match(source
			, /does not (?:cover|promote) fields, callbacks, owned positions or other zero-payload shapes/u
			, path);
	}
});

test("dependent checked-record matrix binds every route and documented boundary"
	, async () => {
	assert.equal(dependentCheckedRecordMatrixEvidenceIds.length, 44);
	assert.equal(new Set(dependentCheckedRecordMatrixEvidenceIds).size, 44);
	assert.equal(dependentCheckedRecordMatrixProfiles.length, 17);
	assert.deepEqual(new Set(dependentCheckedRecordMatrixProfiles)
		, new Set(document.profiles.map(profile => profile.id)));
	assert.ok(dependentCheckedRecordMatrixEvidenceIds.every(id =>
		document.evidence.some(item => item.id === id)));
	const evidence = new Set(dependentCheckedRecordMatrixEvidenceIds);
	const promoted = cells.filter(cell => Object.values(cell.stages)
		.some(stage => stage.evidence.some(id => evidence.has(id))));
	assert.equal(promoted.length, 68);
	assert.deepEqual(new Set(promoted.map(cell => cell.shape))
		, new Set(["checked-record"]));
	assert.deepEqual(new Set(promoted.map(cell => cell.position))
		, new Set(["parameter", "result"]));
	assert.deepEqual(new Set(promoted.map(cell => cell.profile))
		, new Set(dependentCheckedRecordMatrixProfiles));
	const rendered = await renderTypeDocuments({ root, inventory });
	const link = /dependent-checked-record-promotion\.md/u;
	for(const path of Object.keys(rendered.documents))
	{
		const block = renderTypeEvidenceBlock(inventory, path, "checked-record", cells);
		assert.equal(rendered.evidence.split(block).length, 2, path);
		assert.match(block, link, path);
		assert.match(block
			, /Fields, callbacks, owned positions, other dependent field kinds/u
			, path);
	}
	assert.match(rendered.reference, link);
	assert.match(rendered.reference, /all seventeen consumer profiles/u);
	assert.doesNotMatch(rendered.reference
		, /value-carrying dependent payloads.*remain separate work/u);
	const incomplete = {
		document: structuredClone(document), ...contracts
	};
	const omitted = dependentCheckedRecordMatrixEvidenceIds[0];
	const replacement = `${omitted}-omitted`;
	incomplete.document = JSON.parse(JSON.stringify(incomplete.document)
		.replaceAll(`"${omitted}"`, `"${replacement}"`));
	const refused = await renderTypeDocuments({ root, inventory: incomplete });
	assert.doesNotMatch(refused.reference, link);
	assert.doesNotMatch(refused.evidence, link);
	for(const source of Object.values(refused.documents))
		assert.doesNotMatch(source, link);
	}
);

test("checked records close copied positions and hosted callbacks", async () => {
	const laneEntries = Object.entries(nestedCheckedRecordLanes);
	const profiles = laneEntries.flatMap(([, values]) => values);
	assert.equal(new Set(profiles).size, 17);
	assert.deepEqual([...profiles].sort()
		, document.profiles.map(profile => profile.id).sort());
	const expectedEvidence = laneEntries.flatMap(([lane]) =>
		["ordinary", "reviewed"].flatMap(route => ["full", "result-only"]
			.map(mode => `nested-checked-record-${lane}-${route}-${mode}-installed`)));
	const evidence = document.evidence.filter(item =>
		item.id.startsWith("nested-checked-record-"));
	assert.deepEqual(evidence.map(item => item.id).sort(), expectedEvidence.sort());
	for(const item of evidence)
	{
		assert.equal(item.kind, "installed");
		assert.match(item.revision, /^[a-f0-9]{40}$/u);
		assert.ok(item.command.length > 0 && item.scope.length > 0);
		assert.ok(item.files.length > 0 && item.artifacts.length > 0);
	}
	const laneByProfile = new Map(laneEntries.flatMap(([lane, values]) =>
		values.map(profile => [profile, lane])));
	const copied = cells.filter(cell => cell.shape === "checked-record"
		&& ["parameter", "result", "field"].includes(cell.position));
	assert.equal(copied.length, 17 * 2 * 3);
	for(const cell of copied)
	{
		const lane = laneByProfile.get(cell.profile);
		assert.ok(lane, cell.id);
		const route = cell.path === "ordinary-source" ? "ordinary" : "reviewed";
		const modes = cell.position === "result"
			? ["full", "result-only"] : ["full"];
		const expected = modes.map(mode =>
			`nested-checked-record-${lane}-${route}-${mode}-installed`).sort();
		for(const stage of Object.values(cell.stages))
		{
			assert.equal(stage.state, "passed", `${cell.id} ${stage.note}`);
			assert.deepEqual(stage.evidence.filter(id =>
				id.startsWith("nested-checked-record-")).sort(), expected, cell.id);
		}
	}
	const callbacks = cells.filter(cell => cell.shape === "checked-record"
		&& ["callback-parameter", "callback-result"].includes(cell.position));
	assert.equal(callbacks.length, 17 * 2 * 2);
	const callbackLaneByProfile = new Map(Object.entries(callbackCheckedRecordLanes)
		.flatMap(([lane, values]) => values.map(profile => [profile, lane])));
	assert.equal(callbackLaneByProfile.size, 16);
	for(const cell of callbacks) for(const stage of Object.values(cell.stages))
	{
		if(cell.profile === "php-wasm")
		{
			assert.equal(stage.state, "passed", `${cell.id} ${stage.note}`);
			assert.ok(stage.evidence.includes(
				"callback-refinements-php-wasm-hosted-installed"), cell.id);
			continue;
		}
		const lane = callbackLaneByProfile.get(cell.profile);
		assert.ok(lane, cell.id);
		assert.equal(stage.state, "passed", `${cell.id} ${stage.note}`);
		assert.ok(stage.evidence.includes(
			`callback-checked-record-${lane}-hosted-installed`), cell.id);
	}
	const callbackEvidence = document.evidence.filter(item =>
		/^callback-checked-record-.+-hosted-installed$/u.test(item.id));
	assert.deepEqual(callbackEvidence.map(item => item.id).sort()
		, Object.keys(callbackCheckedRecordLanes).map(lane =>
			`callback-checked-record-${lane}-hosted-installed`).sort());
	for(const item of callbackEvidence)
	{
		assert.equal(item.kind, "installed");
		assert.match(item.revision, /^[a-f0-9]{40}$/u);
		assert.ok(item.command.length > 0 && item.scope.length > 0);
		assert.ok(item.files.length > 0 && item.artifacts.length > 0);
	}
	for(const [lane, guides] of Object.entries(nestedCheckedRecordGuides))
	{
		const workflowPath = `.github/workflows/nested-checked-record-${lane}.yml`;
		const workflow = await readFile(workflowPath, "utf8");
		assert.ok(workflow.includes("on:\n  workflow_dispatch:\n")
			, workflowPath);
		assert.ok(workflow.includes("runs-on: ubuntu-24.04"), workflowPath);
		assert.ok(workflow.includes("fetch-depth: 0"), workflowPath);
		assert.ok(workflow.includes("persist-credentials: false"), workflowPath);
		assert.ok(workflow.includes("if-no-files-found: error"), workflowPath);
		assert.ok(workflow.includes(
			"if: always() && steps.acceptance.outcome != 'success'"), workflowPath);
		assert.doesNotMatch(workflow, /continue-on-error:/u, workflowPath);
		for(const guidePath of guides)
		{
			const guide = await readFile(guidePath, "utf8");
			assert.ok(guide.includes(
				`nested-checked-record-${lane}-20261016/index.json`), guidePath);
			assert.ok(guide.includes(
					`actions/workflows/nested-checked-record-${lane}.yml`), guidePath);
			const mapping = row(guide, "Checked records and closed Nat indices");
			assert.match(mapping, /Installed checks passed/u, guidePath);
			assert.doesNotMatch(mapping
				, /Not audited \(callback input, callback result\)/u, guidePath);
		}
	}
	const reference = await readFile("docs/reference/types.md", "utf8");
	assert.match(reference
		, /callback checked-record acceptance.*all sixteen non-PHP-Wasm profiles/su);
	assert.match(reference
		, /Hosted copied PHP-Wasm acceptance.*establishes Interval and Weighted callbacks/su);
	assert.doesNotMatch(reference
		, /PHP-Wasm callback positions.*remain separate work/su);
});

test("the PHP overview records exact UInt32 values in native and Wasm profiles", async () => {
	const source = await readFile("docs/php.md", "utf8");
	assert.match(row(source, "UInt32"), /Native PHP.*PHP-Wasm|PHP-Wasm.*Native PHP/u);
	assert.match(row(source, "UInt32"), /0\.\.4294967295/u);
	assert.match(row(source, "UInt32"), /PHP-Wasm: `Brick\\Math\\BigInteger`/u);
	assert.match(row(source, "UInt32"), /Ordinary source: Installed checks passed\./u);
	assert.match(row(source, "UInt32"), /Reviewed IR: Installed checks passed/u);
	assert.match(source.split("### Alpha example API")[1], /Full `0\.\.4294967295` range in both profiles/u);
	assert.match(row(source, "Nat"), /BigInteger.*Installed checks passed/u);
	assert.match(row(source, "Except ε α"), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed \|/u);
	const wasm = source;
	assert.match(row(wasm, "Int64"), /full -9223372036854775808\.\.9223372036854775807 range on the 32-bit host/u);
	assert.match(row(wasm, "Int64"), /compiled copied API uses Brick\\Math\\BigInteger for the full/u);
	assert.match(row(wasm, "Float32"), /subnormals and signed zero/u);
});

test("PHP keeps checked collection fields and primitive callables separate from async", async () => {
	const source = await readFile("docs/php.md", "utf8");
	assert.match(row(source, "Nat"), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed \|/u);
	assert.deepEqual(cells.find(cell => cell.id === "php-native/nat/reviewed-ir/field").stages.installedExecution.evidence, ["php-native-collections-installed"]);
	assert.deepEqual(cells.find(cell => cell.id === "php-wasm/nat/reviewed-ir/field").stages.installedExecution.evidence, ["php-wasm-collections-installed"]);
	const callback = row(source, "Host function passed to Lean");
	assert.match(callback, /`callable` \(input\)/u);
	assert.match(callback, installedOnBothRoutes);
	assert.match(callback, /Native PHP: .*`PHP callable`.*PHP-Wasm: .*`PHP callable using BigInteger`/u);
	assert.match(row(source, "Lean function returned to the host"), /`LeanClosure` \(result\)/u);
	for(const profile of ["php-native", "php-wasm"]) for(const path of ["ordinary-source", "reviewed-ir"])
	{
		const closure = cells.find(cell => cell.id === `${profile}/closure/${path}/result`);
		assert.equal(closure.hostType, "LeanClosure");
		assert.deepEqual(closure.stages.installedExecution.evidence, [`${profile}-callables-installed`]);
	}
	const task = row(source, "Task α / asynchronous result");
	assert.match(task, installedOnBothRoutes);
	assert.match(task, /Native PHP: `Amp\\Future`.*PHP-Wasm: `Task object with await\(\) and awaitCleanup\(\)`/u);
});

test("Perl recursive documentation binds copied and callback positions to their separate receipts", async () => {
	const source = await readFile("docs/consume/perl.md", "utf8");
	const recursive = row(source, "Recursive copied structures");
	assert.match(recursive, /Named Perl record\/constructor classes/u);
	assert.match(recursive, /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed/u);
	assert.match(recursive, /callback input, callback result/u);
	for(const cell of cells.filter(cell => cell.profile === "perl" && cell.shape === "recursive"))
	{
		if(cell.position.startsWith("callback-")) assert.deepEqual(cell.stages.installedExecution.evidence, ["perl-recursive-callables-installed"]);
		else assert.deepEqual(cell.stages.installedExecution.evidence, ["perl-recursive-installed"]);
	}
	assert.match(source, /\[installed recursive checks\]\(\.\.\/evidence\/perl-recursive-packages-20260923\.md\)/u);
	const reference = await readFile("docs/reference/types.md", "utf8");
	assert.match(reference, /\[Perl CPAN archives\]\(\.\.\/evidence\/perl-recursive-packages-20260923\.md\)/u);
	assert.doesNotMatch(reference, /recursive values in the other seven profiles/iu);
});

test("C# recursive tables distinguish installed callback and copied-value receipts", async () => {
	const source = await readFile("docs/consume/dotnet.md", "utf8");
	const recursive = row(source, "Recursive copied structures");
	assert.match(recursive, /callback input, callback result/u);
	assert.doesNotMatch(recursive, /Not audited/u);
	for(const cell of cells.filter(cell => cell.profile === "dotnet" && cell.shape === "recursive"))
		assert.deepEqual(cell.stages.installedExecution.evidence, [cell.position.startsWith("callback-") ? "dotnet-recursive-callables-installed" : "managed-recursive-installed"]);
	checkInstalledResource(source, "dotnet");
	assert.match(source, /dotnet-recursive-callables-20260926\.md/u);
});

test("JVM recursive tables preserve distinct Java and Kotlin APIs and installed resource evidence", async () => {
	for(const profile of ["java", "kotlin"])
	{
		const source = await readFile(`docs/consume/${profile}.md`, "utf8");
		const recursive = row(source, "Recursive copied structures");
		assert.match(recursive, /callback input, callback result/u);
		assert.doesNotMatch(recursive, /Not audited/u);
		for(const cell of cells.filter(cell => cell.profile === profile && cell.shape === "recursive"))
			assert.deepEqual(cell.stages.installedExecution.evidence, [cell.position.startsWith("callback-") ? "jvm-recursive-callables-installed" : "managed-recursive-installed"]);
		checkInstalledResource(source, profile);
		assert.match(source, /jvm-recursive-callables-20260926\.md/u);
	}
});

test("PHP recursive tables retain distinct native and Wasm callback receipts", async () => {
	const source = await readFile("docs/php.md", "utf8");
	const recursive = row(source, "Recursive copied structures");
	assert.match(recursive, /callback input, callback result/u);
	assert.match(source, /php-recursive-callables-20260926\.md/u);
	assert.match(source, /php-wasm-recursive-callables-20260926\.md/u);
	for(const cell of cells.filter(cell => cell.shape === "recursive" && ["php-native", "php-wasm"].includes(cell.profile)))
	{
		if(!cell.position.startsWith("callback-")) assert.deepEqual(cell.stages.installedExecution.evidence, ["managed-recursive-installed"]);
		else if(cell.profile === "php-native") assert.deepEqual(cell.stages.installedExecution.evidence, ["php-native-recursive-callables-installed"]);
		else assert.deepEqual(cell.stages.installedExecution.evidence, ["php-wasm-recursive-callables-installed"]);
	}
});

test("WIT recursive tables include installed callback payloads and owned closures", async () => {
	const source = await readFile("docs/consume/wit-wasi.md", "utf8");
	const recursive = row(source, "Recursive copied structures");
	assert.match(recursive, /Named C records and tagged unions/u);
	assert.match(recursive, /Ordinary source: Installed checks passed\./u);
	assert.match(recursive, /Reviewed IR: Installed checks passed/u);
	assert.doesNotMatch(recursive, /Not audited/u);
	assert.match(recursive, /callback input, callback result/u);
	assert.match(source, /wit-recursive-acceptance-20260924\.md/u);
	assert.match(source, /### Recursive callback values/u);
	const reference = await readFile("docs/reference/types.md", "utf8");
	assert.match(reference, /Recursive copied values have installed checks across all seventeen profiles/u);
	assert.doesNotMatch(reference, /Recursive values in the remaining profiles/u);
});

test("npm copied callback rows include all nine shapes and retain resource exclusions", async () => {
	const source = await readFile("docs/javascript-typescript.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum", "Recursive copied structures"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited|rejected/u);
	}
	assert.match(source, /npm-structured-callables-20260925\.md/u);
	assert.match(source, /resource identities cannot be fields or elements/u);
});

test("Perl guides distinguish recursive callbacks from installed resources", async () => {
	const source = await readFile("docs/consume/perl.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum", "Recursive copied structures"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited/u);
	}
	checkInstalledResource(source, "perl");
	assert.match(source, /perl-structured-callables-20260925\.md/u);
	assert.match(source, /perl-recursive-callables-20260925\.md/u);
	assert.match(source, /Some\(undef\)/u);
});

test("C copied callback rows include recursive payloads and preserve resource exclusions", async () => {
	const source = await readFile("docs/consume/c.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited/u);
	}
	assert.doesNotMatch(row(source, "Recursive copied structures"), /Not audited/u);
	assert.match(row(source, "Recursive copied structures"), /callback input, callback result/u);
	assert.match(source, /TYPE_copy/u);
	assert.match(source, /c-structured-callables-20260924\.md/u);
});

test("C++ copied callback rows include recursive payloads and preserve resource exclusions", async () => {
	const source = await readFile("docs/consume/cpp.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited/u);
	}
	assert.doesNotMatch(row(source, "Recursive copied structures"), /Not audited/u);
	assert.match(row(source, "Recursive copied structures"), /callback input, callback result/u);
	assert.match(source, /cpp-structured-callables-20260924\.md/u);
});

test("Rust guides distinguish recursive callbacks from installed resources", async () => {
	const source = await readFile("docs/consume/rust.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum", "Recursive copied structures"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited/u);
	}
	checkInstalledResource(source, "rust");
	assert.match(source, /rust-structured-callables-20260924\.md/u);
	assert.match(source, /rust-recursive-callables-20260925\.md/u);
});

test("Python guides distinguish recursive callbacks from installed resources", async () => {
	const source = await readFile("docs/consume/python.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum", "Recursive copied structures"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited/u);
	}
	checkInstalledResource(source, "python");
	assert.match(source, /python-structured-callables-20260924\.md/u);
	assert.match(source, /python-recursive-callables-20260925\.md/u);
});

test("Ruby guides distinguish recursive callbacks from installed resources", async () => {
	const source = await readFile("docs/consume/ruby.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum", "Recursive copied structures"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited/u);
	}
	checkInstalledResource(source, "ruby");
	assert.match(source, /ruby-structured-callables-20260924\.md/u);
	assert.match(source, /ruby-recursive-callables-20260925\.md/u);
});

test("C# guides distinguish recursive callbacks from installed resources", async () => {
	const source = await readFile("docs/consume/dotnet.md", "utf8");
	for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum", "Recursive copied structures"])
	{
		const mapping = row(source, shape);
		assert.match(mapping, /callback input, callback result/u);
		assert.doesNotMatch(mapping, /Not audited/u);
	}
	checkInstalledResource(source, "dotnet");
	assert.match(source, /dotnet-structured-callables-20260924\.md/u);
	assert.match(source, /dotnet-recursive-callables-20260926\.md/u);
});

test("Java and Kotlin distinguish callable, collection-field and asynchronous evidence", async () => {
	const java = await readFile("docs/consume/java.md", "utf8");
	const kotlin = await readFile("docs/consume/kotlin.md", "utf8");
	assert.match(row(java, "UInt32"), /`long`/u);
	assert.match(row(kotlin, "UInt32"), /`Long`/u);
	assert.match(row(java, "Nat"), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed \|/u);
	assert.deepEqual(cells.find(cell => cell.id === "java/nat/reviewed-ir/field").stages.installedExecution.evidence, ["java-collections-installed"]);
	assert.match(row(kotlin, "Nat"), /`BigInteger` \(input, result, field, callback input, callback result\).*Reviewed IR: Installed checks passed/u);
	assert.deepEqual(cells.find(cell => cell.id === "kotlin/nat/reviewed-ir/field").stages.installedExecution.evidence, ["kotlin-collections-installed"]);
	for(const source of [java, kotlin])
	{
		for(const shape of ["Array α", "List α", "Option α", "Except ε α", "Prod α β / tuples", "Copied structure", "Type alias", "Inductive sum", "Recursive copied structures"])
		{
			const mapping = row(source, shape);
			assert.match(mapping, /callback input, callback result/u);
			assert.doesNotMatch(mapping, /Not audited/u);
		}
		assert.match(source, /jvm-structured-callables-20260925\.md/u);
		assert.match(source, /jvm-recursive-callables-20260926\.md/u);
		assert.match(row(source, "Except ε α"), /Result\.err\(error\)/u);
		assert.doesNotMatch(row(source, "Except ε α"), /Result(?:<T, E>)?\.error\(/u);
		assert.match(row(source, "Nat"), /`BigInteger` \(input, result, field, callback input, callback result\).*Ordinary source: Installed checks passed\./u);
		assert.match(row(source, "Host function passed to Lean"), /Typed Fn\.\.\.To\.\.\. functional interface/u);
		assert.match(row(source, "Lean function returned to the host"), /Signature-specific LeanClosure \(AutoCloseable\)/u);
		checkInstalledResource(source, source === java ? "java" : "kotlin");
		const task = row(source, "Task α / asynchronous result");
		assert.match(task, installedOnBothRoutes);
		assert.match(task, source === java ? /`CompletableFuture<Box>`/u : /`Suspending function returning Installed\.Box`/u);
		assert.doesNotMatch(source, /Alpha.*exposes no `Nat`/u);
	}
});

test("C++ distinguishes typed primitive closures from Alpha's named wrapper", async () => {
	const cpp = await readFile("docs/consume/cpp.md", "utf8");
	for(const path of ["ordinary-source", "reviewed-ir"])
		assert.equal(cells.find(cell => cell.id === `cpp/closure/${path}/result`).hostType, "LeanClosure<Result(Args...)>");
	const header = generateCppBindingPackage(callableReviewedIr())["include/callables.hpp"];
	assert.match(header, /class LeanClosure<Result\(Args\.\.\.\)> final/u);
	assert.match(header, /inline LeanClosure<Nat\(bool, Nat\)> make_nat/u);
	assert.match(row(cpp, "Lean function returned to the host"), /`LeanClosure<Result\(Args\.\.\.\)>`/u);
	assert.doesNotMatch(row(cpp, "Lean function returned to the host"), /Transform/u);
	const alphaHeader = generateCppBindingPackage(alpha.bindingIr)["include/lean_alpha.hpp"];
	assert.match(alphaHeader, /class Transform final/u);
	assert.match(cpp.split("### Alpha example API")[1], /Returned Lean closure.*`Transform`/u);
});

test("installed primitive coverage stays separate from field audits and other producer paths", () => {
	const node = cells.find(cell => cell.id === "node-javascript/nat/ordinary-source/parameter");
	const reviewed = cells.find(cell => cell.id === "node-javascript/nat/reviewed-ir/parameter");
	const field = cells.find(cell => cell.id === "node-javascript/nat/ordinary-source/field");
	assert.equal(cellTypeCoverage(node), "Installed checks passed");
	assert.equal(cellTypeCoverage(reviewed), "Installed checks passed");
	assert.equal(cellTypeCoverage(field), "Installed checks passed");
	assert.deepEqual(field.stages.installedExecution.evidence, ["npm-records-installed"]);
	assert.equal(cellTypeCoverage(cells.find(cell => cell.id === "node-javascript/nat/reviewed-ir/field")), "Installed checks passed");
	const profiles = typeGuideProfiles["docs/javascript-typescript.md"];
	const combined = row(renderTypeTable(inventory, profiles, "reference/types.md"), "Nat");
	assert.match(combined, /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed/u);
	assert.equal(combined.split("Reviewed IR:").length, 2, "Shared reviewed evidence appears once");
	const candidate = structuredClone(inventory);
	const observed = candidate.document.observations.find(observation => observation.id === node.observation);
	observed.stages.installedExecution = { state: "unreviewed", evidence: [], note: "Archive execution evidence removed." };
	const source = renderTypeTable(candidate, ["node-javascript"], "reference/types.md");
	assert.match(row(source, "Nat"), /Ordinary source: Packaged; execution unaudited \(input, result\)/u);
	assert.match(row(source, "Nat"), /Installed checks passed \(field, callback input, callback result\)/u);
	assert.match(row(source, "Nat"), /Reviewed IR: Installed checks passed/u);
});

test("profile-specific conversion sentences do not acquire a semicolon after their period", () => {
	const source = renderTypeTable(inventory, typeGuideProfiles["docs/javascript-typescript.md"], "reference/types.md");
	const generic = row(source, "Polymorphic exports");
	assert.match(generic, /Node JavaScript \/ TypeScript:/u);
	assert.match(generic, /\. Browser \/ React \/ Worker:/u);
	assert.doesNotMatch(generic, /\.;/u);
	const php = renderTypeTable(inventory, typeGuideProfiles["docs/php.md"], "reference/types.md");
	assert.doesNotMatch(php, /\.; (?:Native PHP|PHP-Wasm):/u);
	for(const profile of ["c", "cpp"])
	{
		const implicit = row(renderTypeTable(inventory, [profile], "reference/types.md"), "Implicit arguments {α}");
		assert.equal(implicit.split("Lean elaboration supplies configured type arguments before native compilation; the host passes no placeholder value.").length, 2);
		assert.match(implicit, /Reviewed record specializations fix the implicit type/u);
	}
});

test("table generation rejects missing, overlapping and foreign conversion-note claims", () => {
	assert.throws(() => renderTypeTable(inventory, ["unknown"], "types.md"), /Unknown type profile/u);
	assert.throws(() => replaceTypeSection("No generated heading", "replacement"), /exactly one/u);
	assert.throws(() => replaceTypeSection("### Type conversions\n### Type conversions\n", "replacement"), /exactly one/u);
	const candidate = structuredClone(inventory);
	const observation = candidate.document.observations[0];
	const foreign = candidate.document.shapes.find(shape => !observation.shapes.includes(shape.id));
	observation.conversionNotes = { [foreign.id]: "Wrong shape's mapping." };
	assert.throws(() => renderTypeTable(candidate, ["node-javascript"], "types.md"), /conversion note outside observed shapes/u);
	observation.conversionNotes = undefined;
	candidate.document.shapes.pop();
	assert.throws(() => renderTypeTable(candidate, ["node-javascript"], "types.md"));
});

test("regeneration cannot rewrite installation commands or swallow the next section", () => {
	const source = "# Guide\n\n## Use a prepared release\n\nnpm install example\n\n### Type conversions\n\nold table\n\n### Alpha example API\n\nkept example\n\n## Start from a raw Lean package\n\nkept source workflow\n";
	const result = replaceTypeSection(source, "### Type conversions\n\nnew table\n");
	assert.equal(result.split("### Type conversions")[0], source.split("### Type conversions")[0]);
	assert.equal(result.split("### Alpha example API")[1], source.split("### Alpha example API")[1]);
	assert.doesNotMatch(result, /old table/u);
});

test("npm compound mappings preserve independently evidenced value and callback coverage", async () => {
	const source = await readFile("docs/javascript-typescript.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
	{
		assert.match(row(source, lean), /\(input, result, field, callback input, callback result\)/u);
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed/u);
	}
	for(const profile of ["node-javascript", "node-typescript", "browser-javascript", "browser-react", "browser-worker"])
		for(const path of ["ordinary-source", "reviewed-ir"])
			for(const shape of ["option", "result", "tuple"])
				for(const position of ["parameter", "result", "field", "callback-parameter", "callback-result"])
				{
					const cell = cells.find(cell => cell.id === `${profile}/${shape}/${path}/${position}`);
					assert.equal(cell.stages.installedExecution.state, "passed");
					assert.deepEqual(cell.stages.installedExecution.evidence,
						[position.startsWith("callback") ? "npm-structured-callables-installed" : "npm-compounds-installed"]);
				}
});

test("WIT compound docs preserve presence, success/error order and binary products", async () => {
	const source = await readFile("docs/consume/wit-wasi.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
	{
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed/u);
		assert.match(row(source, lean), /callback input, callback result/u);
	}
	assert.match(source, /result<Success, Error>/u);
	assert.match(source, /wasmtime_component_val_new\(&absent\)/u);
	assert.match(source, /singleton enum `unit`/u);
	for(const cell of cells.filter(cell => cell.profile === "wit-wasi" && ["option", "result", "tuple"].includes(cell.shape)))
	{
		if(cell.position.startsWith("callback"))
		{
			for(const stage of Object.values(cell.stages))
			{
				assert.equal(stage.state, "passed");
				assert.deepEqual(stage.evidence, ["wit-wasi-structured-callables-installed"]);
			}
		}
		else assert.deepEqual(cell.stages.installedExecution.evidence, ["wit-wasi-compounds-installed"]);
	}
});

test("PHP compound docs include native and PHP-Wasm copied callback coverage", async () => {
	const source = await readFile("docs/php.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
		for(const path of ["Ordinary source", "Reviewed IR"])
			assert.match(row(source, lean), new RegExp(`${path}: Installed checks passed`, "u"));
	assert.match(row(source, "Option α"), /null.*Some/u);
	assert.match(row(source, "Except ε α"), /Ok.*Err/u);
	assert.match(source, /new Some\(new Some\(null\)\)/u);
	assert.match(source, /PHP `===` compares object identity/u);
	for(const profile of ["php-native", "php-wasm"]) for(const path of ["ordinary-source", "reviewed-ir"]) for(const shape of ["option", "result", "tuple"])
		for(const position of ["parameter", "result", "field", "callback-parameter", "callback-result"])
		{
			const cell = cells.find(cell => cell.id === `${profile}/${shape}/${path}/${position}`);
			assert.equal(cell.stages.installedExecution.state, "passed");
			assert.deepEqual(cell.stages.installedExecution.evidence, [position.startsWith("callback") ? `${profile}-structured-callables-installed` : `${profile}-compounds-installed`]);
		}
});

test("Perl compound docs preserve presence, branch identity and nested products", async () => {
	const source = await readFile("docs/consume/perl.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed/u);
	assert.match(row(source, "Option α"), /undef.*Some/u);
	assert.match(row(source, "Except ε α"), /Ok.*Err/u);
	assert.match(row(source, "Prod α β / tuples"), /two-element array reference/u);
	assert.match(source, /Some->new\(undef\)/u);
	assert.match(source, /\$some->new\(\$some->new\(undef\)\)/u);
	assert.match(source, /reference equality is not deep value equality/u);
	for(const path of ["ordinary-source", "reviewed-ir"]) for(const shape of ["option", "result", "tuple"])
		for(const position of ["callback-parameter", "callback-result"])
		{
			const cell = cells.find(cell => cell.id === `perl/${shape}/${path}/${position}`);
			for(const stage of Object.values(cell.stages))
			{
				assert.equal(stage.state, "passed");
				assert.deepEqual(stage.evidence, ["perl-structured-callables-installed"]);
			}
		}
});

test("Ruby compound docs distinguish absent options, Unit and result branches", async () => {
	const source = await readFile("docs/consume/ruby.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
		assert.match(row(source, lean), /Installed checks passed\./u);
	assert.match(row(source, "Option α"), /Some/u);
	assert.match(row(source, "Except ε α"), /Ok.*Err/u);
	assert.match(row(source, "Prod α β / tuples"), /two.*Array|Array.*two/u);
	assert.match(source, /Some\.new\(nil\)/u);
	assert.match(source, /Some\.new\(Some\.new\(API::UNIT\)\)/u);
	assert.match(source, /in Err\(value\)/u);
	assert.match(source, /Generated records and variant constructors implement field-by-field/u);
	assert.match(source, /`eql\?`, `hash` and `deconstruct_keys`/u);
	assert.match(source, /Do not mutate a nested payload while using its containing record as a Hash key/u);
	assert.match(row(source, "Prod α β / tuples"), /compare fields by value within the same record class/u);
	assert.doesNotMatch(source, /record classes retain object-identity equality/u);
});

test("Python collection docs show named records and independently copied arrays", async () => {
	const consumer = await readFile("docs/consume/python.md", "utf8"), publisher = await readFile("docs/publish/pypi.md", "utf8");
	assert.match(consumer, /from lean_parcels import Parcel, reverse/u);
	assert.match(consumer, /assert result == Parcel\(label="Seeds", counts=\(7, 2\)\)/u);
	assert.match(consumer, /assert parcel\.counts == \[2, 7\]/u);
	assert.match(publisher, /structure Parcel where\n {2}label : String\n {2}counts : Array Nat/u);
	assert.match(publisher, /counts := value\.counts\.reverse/u);
	assert.match(consumer, /\.\.\/publish\/pypi\.md#export-arrays-and-records/u);
	assert.match(publisher, /\.\.\/consume\/python\.md#arrays-and-records/u);
});

test("Python compound docs retain presence and branch identity in installed mappings", async () => {
	const source = await readFile("docs/consume/python.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed \|/u);
	assert.match(row(source, "Option α"), /Some\[T\]/u);
	assert.doesNotMatch(row(source, "Option α"), /collapses nested Option/u);
	assert.match(source, /Some\(Some\(None\)\)/u);
});

test("Rust collection docs retain typed Markdown and position-specific installed evidence", async () => {
	const source = await readFile("docs/consume/rust.md", "utf8");
	for(const lean of ["Array α", "Copied structure"])
	{
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed \|/u);
		assert.match(row(source, lean), /callback input, callback result/u);
	}
	assert.match(row(source, "Array α"), /Borrowed `&\[T\]` inputs and owned `Vec<T>` outputs/u);
	assert.match(row(source, "Nat"), /Reviewed IR: Installed checks passed \|/u);
	assert.match(source, /assert_eq!\(input\[0\], vec!\[1, 2, 3\]\)/u);
	assert.match(source, /rust-collections-20260922\.md/u);
});

test("Rust compound docs distinguish domain results from bridge errors", async () => {
	const source = await readFile("docs/consume/rust.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed \|/u);
	assert.match(row(source, "Option α"), /`&Option<T>`/u);
	assert.match(row(source, "Except ε α"), /`Result<T, E>`/u);
	assert.match(source, /Result<Result<T, E>, Error>/u);
	assert.match(source, /Some\(Some\(\(\)\)\)/u);
});

test("C# compound docs preserve nested options and separate domain errors from bridge failures", async () => {
	const source = await readFile("docs/consume/dotnet.md", "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed/u);
	assert.match(row(source, "Option α"), /`Option<T>`/u);
	assert.match(row(source, "Except ε α"), /`Result<T, E>`/u);
	assert.match(source, /IsSome/);
	assert.match(source, /default\(Result<T, E>\)/);
	assert.match(source, /Option<Option<Unit>>\.Some\(Option<Unit>\.None\)/);
});

for(const profile of ["java", "kotlin"]) test(`${profile} compound docs show installed boxed payloads and generated products`, async () => {
	const source = await readFile(`docs/consume/${profile}.md`, "utf8");
	for(const lean of ["Option α", "Except ε α", "Prod α β / tuples"])
		assert.match(row(source, lean), /Ordinary source: Installed checks passed\. Reviewed IR: Installed checks passed/u);
	assert.match(row(source, "Option α"), /`Option<T>`/u);
	assert.match(row(source, "Except ε α"), /`Result<T, E>`/u);
	assert.match(row(source, "Prod α β / tuples"), /Pair<A, B>/u);
	assert.match(source, /box(?:ed|ing)/u);
	assert.match(source, /IllegalStateException/u);
	assert.match(source, /Option\.some\(Option\.(?:<Unit>)?none/);
	if(profile === "kotlin") assert.match(source, /Import `Pair` explicitly to distinguish it from `kotlin\.Pair`/u);
});

test("recorded result and arbitrary-integer rejections exercise real generator guards", () => {
	const apply = constructor => ({ kind: "apply", constructor, arguments: [{ kind: "primitive", name: "uint32" }, { kind: "primitive", name: "string" }] });
	for(const [generate, type, code] of [
		[generatePhpBindingPackage, apply("result"), "unsupported-result-type"]
		, [generateRustBindingPackage, { kind: "primitive", name: "nat" }, "unsupported-arbitrary-integer"]
	]){
		const ir = structuredClone(alpha.bindingIr);
		ir.types.find(type => type.name === "Payload").fields[1].type = type;
		assert.throws(() => generate(ir), error => error.code === code, code);
	}
	const ir = structuredClone(alpha.bindingIr);
	ir.types.find(type => type.name === "Payload").fields[1].type = apply("result");
	assert.match(generateCBindingPackage(ir)["include/lean_alpha.h"], /uint8_t is_ok;/);
});
