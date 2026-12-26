/** @file Offline inspection of npm artifacts. No package code or paths from metadata are loaded. */
import { lstat, readdir, realpath } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { canonicalizeJsonValue, hashBindingIr } from "../binding-ir/canonical.mjs";
import { validateBindingIr, validateOwnedAggregateBindingIr } from "../binding-ir/contract.mjs";
import { constraints } from "../backends/javascript/editor-docs.mjs";
import { javascriptParameterNames } from "../backends/javascript/parameter-names.mjs";
import { parseNpmPackageCoordinate, validateComponentPackageReceipt, verifyComponentPackageReceipt } from "../release/component-package-receipt.mjs";
import { packageSetReceiptKind, packageSetReceiptName, readReceiptBytes, readVerifiedPackageSetReceipt } from "../release/package-set-receipt.mjs";
import { diagnostic } from "./contract.mjs";

const limit = 64 * 1024 * 1024;
const runtimeName = "@lean-bridge/runtime";
const reject = message => { throw new Error(message); };
const clean = text => String(text).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").trim();
const safe = path => typeof path === "string" && path.length <= 1024 && !/[\\:\p{Cc}\p{Cf}]/u.test(path)
	&& path.split("/").every(part => part && part !== "." && part !== "..");
const json = (files, key) => JSON.parse(files.get(key)?.toString("utf8") ?? reject("Missing " + key));
const exists = path => lstat(path).then(() => true, error => {
	if(error.code !== "ENOENT") throw error;
	return false;
});

// Do not unpack to disk. Only the producer's regular USTAR entries are supported.
const unpack = bytes => {
	const data = gunzipSync(bytes, { maxOutputLength: limit });
	const files = new Map();
	let offset = 0;
	while(offset + 1024 < data.length)
	{
		const header = data.subarray(offset, offset + 512);
		const field = (start, width) => header.toString("utf8", start, start + width).replace(/\0+$/u, "");
		const prefix = field(345, 155);
		const name = (prefix ? prefix + "/" : "") + field(0, 100);
		const size = field(124, 12);
		const checksum = header.reduce((sum, byte, i) => sum + (i >= 148 && i < 156 ? 32 : byte), 0);
		const path = name.slice(8);
		if(header[156] !== 48 || field(257, 6) !== "ustar" || !/^0*[0-7]+$/u.test(size)
			|| header.toString("ascii", 148, 156) !== checksum.toString(8).padStart(6, "0") + "\0 "
			|| !name.startsWith("package/") || !safe(path) || files.has(path) || files.size >= 4096)
			reject("Invalid or duplicate npm archive entry");
		offset += 512;
		const length = parseInt(size, 8);
		files.set(path, data.subarray(offset, offset + length));
		offset += Math.ceil(length / 512) * 512;
	}
	if(offset + 1024 !== data.length || data.subarray(offset).some(Boolean)) reject("Invalid npm archive ending");
	return files;
};

const installed = async (root, signal) => {
	const files = new Map();
	let remaining = limit, entries = 4096;
	const visit = async (directory, prefix) => {
		if(await realpath(directory) !== directory) reject("Package directories cannot contain symlinks");
		for(const name of (await readdir(directory)).sort())
		{
			const path = prefix + name, full = join(directory, name);
			if(!safe(path) || --entries < 0) reject("Invalid installation entry");
			const stat = await lstat(full);
			if(stat.isDirectory()) await visit(full, path + "/");
			else
			{
				const bytes = await readReceiptBytes(full, signal, remaining);
				remaining -= bytes.length;
				files.set(path, bytes);
			}
		}
	};
	await visit(root, "");
	return files;
};

const handedOff = async (receiptPath, signal) => {
	const bytes = await readReceiptBytes(receiptPath, signal);
	const raw = JSON.parse(bytes.toString("utf8"));
	const root = dirname(receiptPath);
	const receiptSha256 = sha256(bytes);
	const set = raw.kind === packageSetReceiptKind;
	let packages;
	if(set)
	{
		const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath, signal });
		if(result.receiptSha256 !== receiptSha256) reject("Receipt changed while reading");
		// PHP-Wasm also ships npm archives, but under a separate target.
		packages = receipt.packages.filter(p => p.target === "npm");
	}
	else
	{
		validateComponentPackageReceipt(raw);
		packages = ["package", "runtime"].map(key => ({
			...parseNpmPackageCoordinate(raw[key].package)
			, role: key === "runtime" ? key : "component"
			, artifacts: [{ path: raw[key].archive, sha256: raw[key].sha256 }]
		}));
	}
	const archives = {};
	if(packages.length !== 2 || !packages.some(pkg => pkg.role === "runtime" && pkg.name === runtimeName)
		|| !packages.some(pkg => pkg.role === "component")) reject("Expected one npm package and its shared runtime");
	for(const pkg of packages)
	{
		const [entry] = pkg.artifacts;
		if(pkg.artifacts.length !== 1 || !safe(entry.path)) reject("Expected one archive per npm package");
		const path = join(root, entry.path);
		if(await realpath(path) !== path) reject("Archive paths cannot contain symlinks");
		const data = await readReceiptBytes(path, signal, limit);
		if(sha256(data) !== entry.sha256) reject("Archive differs from the receipt");
		const files = unpack(data);
		const info = json(files, "package.json");
		if(pkg.name !== info.name || pkg.version !== info.version) reject("Package identity differs from the receipt");
		archives[pkg.role] = { files, digest: entry.sha256 };
	}
	let bindingIrSha256 = raw.bindingIrSha256;
	if(set)
	{
		const component = packages.find(pkg => pkg.role === "component");
		const profile = raw.profiles.find(item => item.id === component.profile);
		const runtime = archives.runtime.files;
		const identity = runtime.get("runtime-identity.json");
		if(!identity || sha256(identity) !== profile.runtimeIdentity
			|| json(runtime, "package.json").leanBridge?.runtimeIdentity !== profile.runtimeIdentity)
			reject("Runtime identity differs from the package-set receipt");
		bindingIrSha256 = profile.bindingIrSha256;
	}
	else
	{
		const result = await verifyComponentPackageReceipt({ receiptPath });
		if(result.receiptSha256 !== receiptSha256) reject("Receipt changed while reading");
	}
	return { ...archives, receiptSha256, id: raw.component.id, bindingIrSha256 };
};

const compare = (files, expected) => {
	if(expected && (files.size !== expected.size || [...files].some(([path, data]) => !expected.get(path)?.equals(data))))
		reject("Installed files differ from the archive");
};

const snapshot = async ({ packagePath, receiptPath, evidencePath }, signal) => {
	const root = await realpath(packagePath);
	const isPackage = await exists(join(root, "package.json"));
	if(!isPackage)
	{
		if(receiptPath) reject("Use --receipt with an installed package directory");
		const set = join(root, packageSetReceiptName);
		receiptPath = await exists(set) ? set : join(root, "component-package-receipt.json");
	}
	const receipt = receiptPath ? await handedOff(receiptPath, signal) : null;
	const files = isPackage ? await installed(root, signal) : receipt.component.files;
	compare(files, receipt?.component.files);
	const info = json(files, "package.json");
	parseNpmPackageCoordinate(info.name + "@" + info.version);
	let runtime = receipt?.runtime.files;
	if(isPackage && (receipt || evidencePath))
	{
		const parent = dirname(root);
		const modules = basename(parent).startsWith("@") ? dirname(parent) : parent;
		if(basename(modules) !== "node_modules") reject("Compare a flat node_modules installation or inspect the release directory");
		runtime = await installed(join(modules, runtimeName), signal);
		compare(runtime, receipt?.runtime.files);
	}
	if(runtime)
	{
		const shared = json(runtime, "package.json");
		if(shared.name !== runtimeName || info.dependencies?.[runtimeName] !== shared.version)
			reject("Runtime version differs from the package dependency");
	}
	return { files, info, runtime, receipt };
};

// The editor pilot hashes entries in sorted depth-first directory order.
const tree = files => sha256(JSON.stringify([...files.keys()].sort((a, b) => {
	const left = a.split("/"), right = b.split("/");
	const i = left.findIndex((part, index) => part !== right[index]);
	return i < 0 ? 0 : left[i] < right[i] ? -1 : 1;
}).map(path => [path, sha256(files.get(path))])));

const editorEvidence = async (inputs, snapshot, fn, signal) => {
	if(!inputs.evidencePath) return null;
	const bytes = await readReceiptBytes(inputs.evidencePath, signal);
	if(sha256(bytes) !== inputs.evidenceSha256) reject("Editor evidence digest does not match");
	const map = JSON.parse(bytes.toString("utf8"));
	const { info, files, runtime, receipt } = snapshot;
	if(map.schemaVersion !== 1 || map.component !== info.name || !Array.isArray(map.symbols)
		|| (receipt && map.receiptSha256 !== receipt.receiptSha256)) reject("Editor evidence differs from the package");
	for(const [name, entries, archive] of [[info.name, files, receipt?.component], [runtimeName, runtime, receipt?.runtime]])
	{
		const recorded = map.artifacts[name];
		if(!recorded || recorded.tree !== tree(entries) || recorded.version !== json(entries, "package.json").version
			|| (archive && recorded.archive !== archive.digest)) reject("Editor evidence differs from " + name);
	}
	const matches = map.symbols.filter(s => s.symbol === fn.name);
	if(matches.length !== 1 || matches[0].lean !== fn.source.declaration || !matches[0].statement)
		reject("Editor evidence does not cover this symbol");
	return { ...matches[0], evidenceSha256: inputs.evidenceSha256 };
};

const location = origin => {
	const line = origin?.line ?? origin?.startLine;
	if(!safe(origin?.path) || !Number.isSafeInteger(line) || line < 1) reject("Invalid source location");
	return origin.path + ":" + line;
};

const recordedClaims = (fn, rules) => {
	const ext = fn.source.extensions;
	const specialization = ext["lean-lang.org/specialization"] ?? null;
	const claims = ext["lean-lang.org/checked-claims"] ?? [];
	if(!Array.isArray(claims) || claims.length > 32) reject("Invalid theorem list");
	for(const record of claims)
	{
		const { evidenceSha256, ...claim } = record;
		const index = claim.parameter;
		const subject = index === null ? specialization?.declaration ?? fn.source.declaration : rules.parameters?.[index]?.constructor;
		if(claim.schemaVersion !== 1 || claim.export !== (specialization?.name ?? fn.source.declaration)
			|| canonicalJson(claim.specialization) !== canonicalJson(specialization)
			|| (index !== null && (!Number.isSafeInteger(index) || index < 0))
			|| typeof subject !== "string" || claim.subject !== subject
			|| ![claim.theorem, claim.statement, claim.specification, claim.toolchain].every(value => typeof value === "string" && value)
			|| !Array.isArray(claim.axioms) || claim.axioms.some(a => !["propext", "Quot.sound", "Classical.choice"].includes(a))
			|| sha256(canonicalJson(claim)) !== evidenceSha256) reject("Invalid or stale theorem evidence");
		for(const origin of [claim.subjectSource, claim.theoremSource, claim.specificationSource])
		{
			location(origin);
			if(!/^[a-f0-9]{64}$/u.test(origin.sha256)) reject("Invalid theorem source identity");
		}
	}
	return claims;
};

const metadata = ({ files, receipt }) => {
	const manifest = json(files, "binding-manifest.json");
	const owned = files.has("metadata/compiler/binding-ir.json");
	if(manifest.schemaVersion !== 1 || !Array.isArray(manifest.exports) || (owned && files.has("metadata/binding-ir.json")))
		reject("Unsupported or ambiguous binding manifest");
	const ir = json(files, owned ? "metadata/compiler/binding-ir.json" : "metadata/binding-ir.json");
	if(owned) validateOwnedAggregateBindingIr(ir);
	else validateBindingIr(ir);
	const digest = owned ? sha256(canonicalizeJsonValue(ir)) : hashBindingIr(ir);
	if(manifest.bindingIrSha256 !== digest || ir.component.id !== manifest.component
		|| (receipt && receipt.id !== ir.component.id)
		|| (receipt?.bindingIrSha256 && receipt.bindingIrSha256 !== digest))
		reject("Binding metadata differs from the manifest or receipt");
	return { manifest, ir, digest };
};

const readSymbol = async (inputs, signal) => {
	const pkg = await snapshot(inputs, signal);
	const { manifest, ir, digest } = metadata(pkg);
	const symbol = inputs.symbol;
	const matches = ir.declarations.filter(fn => fn.name === symbol);
	if(matches.length !== 1 || !manifest.exports.includes(symbol))
		reject("Unknown package function: " + symbol + ". Available: " + ir.declarations.map(item => item.name).join(", "));
	const fn = matches[0], ext = fn.source.extensions;
	const types = pkg.files.get("index.d.ts")?.toString("utf8") ?? reject("Missing TypeScript declarations");
	const signature = types.split("\n").find(line => ["export function ", "export declare function "]
		.some(prefix => line.startsWith(prefix + fn.name + "(")));
	if(!signature) reject("No matching TypeScript declaration");
	const rules = ext["lean-lang.org/refinements"] ?? {};
	const names = javascriptParameterNames(fn) ?? [fn.receiver, ...fn.parameters].filter(Boolean).map(p => p.name ?? "receiver");
	const visible = names.slice(Number(Boolean(fn.receiver)));
	const checks = (rules.parameters ?? []).flatMap((rule, i) => constraints(rule, visible, names[i]));
	checks.push(...constraints(rules.result ?? null, visible, "result"));
	const claims = recordedClaims(fn, rules);
	const related = (ext["lean-lang.org/theorem-references"] ?? []).filter(name => !claims.some(c => c.theorem === name));
	const position = ext["lean-lang.org/source-position"];
	return {
		schemaVersion: 1, package: pkg.info.name, version: pkg.info.version
		, symbol, signature, summary: fn.documentation.summary
		, declaration: fn.source.declaration
		, source: position ? location(position) : null
		, constraints: checks, refinements: rules, claims, related
		, assurances: ir.assurance.filter(a => a.subject === fn.id && fn.assurance.includes(a.id))
		, editorEvidence: await editorEvidence(inputs, pkg, fn, signal)
		, integrity: { bindingIrSha256: digest, receiptSha256: pkg.receipt?.receiptSha256 ?? null, authenticated: false }
	};
};

const describe = result => {
	const lines = [result.package + "@" + result.version, result.signature];
	if(result.summary) lines.push(result.summary);
	lines.push("Lean function: " + result.declaration + (result.source ? " at " + result.source : ""));
	for(const rule of result.constraints) lines.push("Rule: " + rule);
	for(const claim of result.claims)
	{
		const heading = claim.parameter === null ? "Function" : "Input constructor";
		lines.push("", heading + " " + claim.subject + ": " + claim.theorem + " at " + location(claim.theoremSource)
			, "Statement (including conditions): " + (claim.notation ?? claim.statement)
			, "Axioms: " + (claim.axioms.join(", ") || "none"));
	}
	if(!result.claims.length) lines.push("No theorem selected in the package for this function.");
	for(const item of result.assurances)
		lines.push("Declared assurance (" + item.state + "): " + item.claim, ...item.assumptions.map(a => "Assumes: " + a));
	if(result.related.length) lines.push("Related theorems (references only): " + result.related.join(", "));
	const editor = result.editorEvidence;
	if(editor) lines.push("", "Editor evidence: " + editor.summary, "Assumes: " + editor.assumes
		, editor.statement, "Axioms: " + (editor.axioms.join(", ") || "none"), editor.proof);
	lines.push("", result.integrity.receiptSha256 ? "Files match the unsigned receipt: " + result.integrity.receiptSha256
		: "Package metadata only. No receipt checked.", "The publisher has not been authenticated. Lean was not run.");
	return lines.map(clean);
};

/**
 * Inspect one export without evaluating any part of the supplied package.
 *
 * @param request - Parsed consumer request.
 * @param context - Cancellation context.
 */
export const inspectHandler = async (request, context = {}) => {
	try
	{
		const result = await readSymbol(request.inspection, context.signal);
		return { status: "ok", result: { ...result, description: describe(result) } };
	}
	catch(error)
	{
		context.signal?.throwIfAborted();
		const issue = diagnostic({
			code: "package-inspection-failed", message: clean(error.message)
			, hint: "Use the package directory and its original files. For a release, keep both archives with the receipt."
		});
		return { status: "failed", result: null, diagnostics: [issue] };
	}
};
