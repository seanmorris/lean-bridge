/**
 * Read language-neutral export selection without modifying the Lean project.
 *
 * @file
 */
import { lstat, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { componentNpmIdentity } from "../release/component-package-receipt.mjs";
import { validateOrdinaryPhpSettings } from "../backends/php/copied-model.mjs";
import { validateGeneratorConfiguration } from "./generator-configuration.mjs";
import { validatePackageMetadata } from "./package-metadata.mjs";
import { nativeEffects } from "./native-host-effects.mjs";
import { validateOwnedAggregatePolicy } from "./owned-aggregate-policy.mjs";
import { projectionCheckedSelection, validateCheckedRefinementSelection } from "./checked-refinement-selection.mjs";

export const exportConfigurationFile = "lean-bridge.exports.json";
export const hostImportsFile = "lean-bridge.hosts.json";
const legacyFile = "lean-bridge.native.json";
const leanName = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/;
const specializationName = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$(?![\s\S])/;
const effects = ["allocates", "reads-resource", "writes-resource", "fails", "host-call", "async", "nondeterministic"];
export const exportTargets = Object.freeze([
	"npm", "pypi", "cargo", "c", "cpp", "nuget", "maven", "rubygems"
	, "cpan", "php-native", "php-wasm", "wit-wasi"
]);

/** Reports invalid or unsupported author choices before compilation. */
export class ExportConfigurationError extends Error
{
	/**
	 * Preserve the configuration diagnostic for CLI and build callers.
	 *
	 * @param code - Stable diagnostic identifier.
	 * @param message - Author-facing explanation.
	 */
	constructor(code, message)
	{
		super(message);
		this.name = "ExportConfigurationError";
		this.code = code;
	}
}

const fail = (code, message) => { throw new ExportConfigurationError(code, message); };
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const closed = (value, keys, label) => {
	if(!object(value) || Object.keys(value).some(key => !keys.includes(key)))
		fail("invalid-export-configuration", `${label} has invalid fields`);
};
const frozen = value => {
	if(object(value) || Array.isArray(value))
	{
		Object.values(value).forEach(frozen);
		Object.freeze(value);
	}
	return value;
};

/**
 * Validate the closed shared configuration. Backend capability checks are separate.
 *
 * @param configuration - Parsed author configuration.
 */
export const validateExportConfiguration = configuration => {
	closed(configuration, ["schemaVersion", "package", "modules", "exports", "resources", "ownedAggregates", "arities", "specializations", "hostProjections", "hostImports", "taskExports", "taskIOErrors", "taskCallbackPolicies", "iterators", "asyncIterators", "nativeEffects", "contracts", "generators", "targets"], exportConfigurationFile);
	if(configuration.schemaVersion !== 1) fail("invalid-export-configuration", `${exportConfigurationFile} requires schemaVersion 1`);
	if(configuration.hostImports !== undefined && (configuration.hostImports !== hostImportsFile || !Array.isArray(configuration.modules) || !configuration.modules.length))
		fail("invalid-export-configuration", `hostImports requires ${hostImportsFile} and selected application modules`);
	if(configuration.taskExports !== undefined)
	{
		const ts = configuration.taskExports;
		if(!Array.isArray(configuration.modules) || !configuration.modules.length || !Array.isArray(ts)
			|| !ts.length || ts.length > 128 || new Set(ts).size !== ts.length
			|| ts.some(n => typeof n !== "string" || !specializationName.test(n) || (configuration.exports !== undefined && (!Array.isArray(configuration.exports) || !configuration.exports.includes(n)))))
			fail("invalid-export-configuration", "taskExports requires distinct selected Lean names and application modules");
	}
	if(configuration.taskIOErrors !== undefined)
	{
		const names = configuration.taskIOErrors;
		if(!Array.isArray(names) || !names.length || new Set(names).size !== names.length || names.some(n => !configuration.taskExports?.includes(n)))
			fail("invalid-export-configuration", "taskIOErrors must select distinct names from taskExports");
	}
	if(configuration.taskCallbackPolicies !== undefined)
	{
		const rows = configuration.taskCallbackPolicies, seen = new Set();
		if(!Array.isArray(rows) || !rows.length || rows.length > 128)
			fail("invalid-export-configuration", "taskCallbackPolicies requires 1–128 named callback parameters");
		for(const row of rows)
		{
			closed(row, ["declaration", "parameter", "invocation"], "taskCallbackPolicies");
			const {declaration, parameter, invocation} = row;
			if(!configuration.taskExports?.includes(declaration) || typeof parameter !== "string"
				|| !parameter.length || parameter.length > 256 || !["once", "many"].includes(invocation)
				|| seen.has(declaration + ":" + parameter))
				fail("invalid-export-configuration", "Select each task callback parameter once with invocation once or many");
			seen.add(declaration + ":" + parameter);
		}
	}
	if(configuration.nativeEffects !== undefined)
	{
		const allowed = configuration.nativeEffects;
		if(!Array.isArray(configuration.modules) || !configuration.modules.length
			|| !Array.isArray(allowed) || new Set(allowed).size !== allowed.length || allowed.some(c => !nativeEffects.includes(c)))
			fail("invalid-export-configuration", "nativeEffects requires selected modules and distinct supported capabilities: " + nativeEffects.join(", "));
	}
	const opens = new Set();
	for(const field of ["iterators", "asyncIterators"])
	{
		const rows = configuration[field];
		if(rows === undefined) continue;
		if(!Array.isArray(rows) || !rows.length || rows.length > 128 || !Array.isArray(configuration.modules) || !configuration.modules.length)
			fail("invalid-export-configuration", field + " requires selected modules and one or more pull protocols");
		for(const row of rows)
		{
			closed(row, ["open", "next", "close"], field);
			if([row.open, row.next, row.close].some(n => typeof n !== "string" || !specializationName.test(n))
				|| new Set([row.open, row.next, row.close]).size !== 3 || opens.has(row.open)
				|| configuration.taskExports?.includes(row.open)
				|| (configuration.exports !== undefined && (!Array.isArray(configuration.exports) || !configuration.exports.includes(row.open))))
				fail("invalid-export-configuration", field + " requires distinct open, next and close names and an unambiguous selected factory");
			opens.add(row.open);
		}
	}
	if(configuration.ownedAggregates !== undefined)
	{
		try
		{ validateOwnedAggregatePolicy(configuration.ownedAggregates); }
		catch(error)
		{ fail("invalid-export-configuration", error.message); }
	}
	if(configuration.package !== undefined)
	{
		try
		{ validatePackageMetadata(configuration.package); } catch(error)
		{ fail("invalid-export-configuration", error.message); }
	}
	if(configuration.generators !== undefined) validateGeneratorConfiguration(configuration.generators);
	if(configuration.contracts !== undefined)
	{
		if(!object(configuration.contracts) || Object.keys(configuration.contracts).length > 128)
			fail("invalid-export-configuration", "contracts must map at most 128 exact export names to author decisions");
		for(const [name, contract] of Object.entries(configuration.contracts))
		{
			if(!specializationName.test(name)) fail("invalid-export-configuration", "contracts require exact Lean export names");
			if(configuration.exports !== undefined && (!Array.isArray(configuration.exports) || !configuration.exports.includes(name)))
				fail("invalid-export-configuration", `Contract ${name} must refer to a selected export`);
			closed(contract, ["parameters", "parameterNames", "result", "effects", "receiver", "claims"], `contracts.${name}`);
			if(contract.claims !== undefined)
			{
				if(!Array.isArray(contract.claims) || !contract.claims.length || contract.claims.length > 32)
					fail("invalid-export-configuration", `Contract ${name} requires one to 32 theorem selections`);
				const seen = new Set();
				for(const claim of contract.claims)
				{
					closed(claim, ["theorem", "specification", "parameter", "evidenceSha256"], `contracts.${name}.claims`);
					if([claim.theorem, claim.specification].some(value => typeof value !== "string" || !specializationName.test(value))
						|| (claim.parameter !== undefined && (!Number.isSafeInteger(claim.parameter) || claim.parameter < 0 || claim.parameter >= 1024))
						|| (claim.evidenceSha256 !== undefined && (typeof claim.evidenceSha256 !== "string" || !/^[a-f0-9]{64}$/u.test(claim.evidenceSha256)))
						|| seen.has(claim.theorem))
						fail("invalid-export-configuration", `Contract ${name} requires distinct named theorems and specifications`);
					seen.add(claim.theorem);
				}
			}
			if(contract.parameterNames !== undefined)
			{
				const names = contract.parameterNames;
				if(!Array.isArray(names) || names.length > 1024 || !names.some(value => value !== null)
					|| names.some(value => value !== null && (typeof value !== "string" || !/^[A-Za-z_][A-Za-z0-9_]{0,127}(?![\s\S])/u.test(value))))
					fail("invalid-export-configuration", `Contract ${name} requires parameter names or null to inherit a binder`);
				const explicit = names.filter(value => value !== null);
				if(new Set(explicit).size !== explicit.length)
					fail("invalid-export-configuration", `Contract ${name} repeats a parameter name`);
			}
			if(!Object.keys(contract).length) fail("invalid-export-configuration", `Contract ${name} must declare a decision`);
			if(contract.receiver !== undefined && !["method", "property"].includes(contract.receiver))
				fail("invalid-export-configuration", `Contract ${name} receiver must select method or property`);
			if(contract.effects !== undefined && (!Array.isArray(contract.effects)
				|| contract.effects.some(effect => !effects.includes(effect))
				|| new Set(contract.effects).size !== contract.effects.length))
				fail("invalid-export-configuration", `Contract ${name} has invalid or duplicate effects`);
			if(contract.parameters !== undefined && (!Array.isArray(contract.parameters) || contract.parameters.length > 1024))
				fail("invalid-export-configuration", `Contract ${name} requires an ordered array of at most 1024 parameter sites`);
			const sites = (contract.parameters ?? []).map(site => ({ site, parameters: contract.parameters, depth: 0 }));
			if(contract.result !== undefined) sites.push({ site: contract.result, parameters: contract.parameters, depth: 0 });
			for(let cursor = 0; cursor < sites.length; ++cursor)
			{
				const { site, parameters, depth } = sites[cursor];
				closed(site, ["ownership", "lifetime", "refinement", "callable"], `Contract ${name} site`);
				if(!["copy", "borrow", "lease", "transfer"].includes(site.ownership) || site.lifetime === undefined)
					fail("invalid-export-configuration", `Contract ${name} sites require ownership and lifetime`);
				if(site.ownership === "copy")
				{
					if(site.lifetime !== null) fail("invalid-export-configuration", "Copied values cannot declare an identity lifetime");
				}
				else
				{
					closed(site.lifetime, ["scope", "anchor"], `Contract ${name} lifetime`);
					const { scope, anchor } = site.lifetime;
					if(!["call", "receiver", "parameter", "explicit", "runtime"].includes(scope)
						|| (scope === "parameter" ? typeof anchor !== "string" || !/^arg(?:0|[1-9][0-9]*)$(?![\s\S])/.test(anchor)
							: anchor !== (scope === "receiver" ? "receiver" : null)))
						fail("invalid-export-configuration", `Contract ${name} has an invalid lifetime or parameter anchor`);
					if(scope === "parameter" && parameters && Number(anchor.slice(3)) >= parameters.length)
						fail("invalid-export-configuration", `Contract ${name} lifetime anchor is outside its parameters`);
				}
				if(site.refinement !== undefined && site.refinement !== "reject")
				{
					try
					{ validateCheckedRefinementSelection(site.refinement); }
					catch(error)
					{ fail("invalid-export-configuration", `Contract ${name}: ${error.message}`); }
				}
				if(site.callable !== undefined)
				{
					closed(site.callable, ["parameters", "result"], `Contract ${name} callable`);
					if(!Object.keys(site.callable).length || depth >= 32)
						fail("invalid-export-configuration", `Contract ${name} requires a callable decision within 32 nested signatures`);
					const { parameters, result } = site.callable;
					if(parameters !== undefined && (!Array.isArray(parameters) || parameters.length > 16))
						fail("invalid-export-configuration", `Contract ${name} callable requires at most 16 ordered parameter sites`);
					if(result?.callable && !parameters?.length)
						fail("invalid-export-configuration", `Contract ${name}: a staged callback result requires its nonempty outer parameter list`);
					for(const site of parameters ?? []) sites.push({ site, parameters, depth: depth + 1 });
					if(result !== undefined) sites.push({ site: result, parameters, depth: depth + 1 });
				}
			}
		}
	}
	if(configuration.specializations !== undefined)
	{
		const values = configuration.specializations;
		if(!Array.isArray(values) || values.length > 128)
			fail("invalid-export-configuration", "specializations must be an array of at most 128 concrete exports");
		const names = new Set();
		for(const value of values)
		{
			closed(value, ["name", "declaration", "types"], "specialization");
			if([value.name, value.declaration].some(name => typeof name !== "string" || !specializationName.test(name))
				|| value.name === value.declaration || names.has(value.name)
				|| !Array.isArray(value.types) || !value.types.length || value.types.length > 8
				|| value.types.some(name => typeof name !== "string" || !specializationName.test(name)))
				fail("invalid-export-configuration", "Each specialization needs a unique new Lean name, a source declaration and one to eight closed type names");
			if(configuration.exports !== undefined && (!Array.isArray(configuration.exports) || !configuration.exports.includes(value.name)))
				fail("invalid-export-configuration", `Specialization ${value.name} must appear in exports when exports is configured`);
			names.add(value.name);
		}
		if(values.some(value => names.has(value.declaration)))
			fail("invalid-export-configuration", "Specializations must refer to source declarations, not other specializations");
	}
	if(configuration.hostProjections !== undefined)
	{
		const values = configuration.hostProjections;
		if(!Array.isArray(values) || values.length > 32)
			fail("invalid-export-configuration", "hostProjections must be an array of at most 32 explicit Lean wrapper mappings");
		const names = new Set();
		for(const value of values)
		{
			closed(value, ["name", "nullConstructor", "valueConstructor"], "host projection");
			if(!specializationName.test(value.name) || names.has(value.name)
				|| !specializationName.test(value.nullConstructor)
				|| !specializationName.test(value.valueConstructor)
				|| value.nullConstructor === value.valueConstructor
				|| !value.nullConstructor.startsWith(`${value.name}.`)
				|| !value.valueConstructor.startsWith(`${value.name}.`))
				fail("invalid-export-configuration", "Each host projection needs a unique Lean type and two distinct constructors owned by that type");
			names.add(value.name);
		}
	}
	for(const key of ["modules", "exports", "resources"])
	{
		if(configuration[key] === undefined) continue;
		const values = configuration[key];
		if(!Array.isArray(values) || (key !== "resources" && values.length === 0)
			|| values.some(value => typeof value !== "string" || !leanName.test(value))
			|| new Set(values).size !== values.length)
			fail("invalid-export-configuration", `${key} must contain unique Lean names${key === "resources" ? "" : " and must not be empty"}`);
	}
	if(configuration.arities !== undefined)
	{
		if(!object(configuration.arities) || Object.entries(configuration.arities).some(([name, arity]) =>
			!leanName.test(name) || !Number.isSafeInteger(arity) || arity < 0 || arity > 32))
			fail("invalid-export-configuration", "arities must map Lean names to argument counts from 0 to 32");
		if(configuration.exports && Object.keys(configuration.arities).some(name => !configuration.exports.includes(name)))
			fail("invalid-export-configuration", "Every configured arity must refer to a selected export");
	}
	if(configuration.targets !== undefined)
	{
		closed(configuration.targets, exportTargets, "targets (use cpan, not the perl CLI alias)");
		for(const [target, settings] of Object.entries(configuration.targets))
		{
			if(target === "php-wasm")
			{
				closed(settings, ["npm", "composer", "hostCallbacks"], "targets.php-wasm");
				for(const [ecosystem, values] of Object.entries(settings))
				{
					if(ecosystem === "hostCallbacks")
					{
						if(typeof values !== "boolean") fail("invalid-export-configuration", "targets.php-wasm.hostCallbacks must be Boolean");
						continue;
					}
					closed(values, ["name", "version"], `targets.php-wasm.${ecosystem}`);
					try
					{
						if(Object.values(values).some(value => typeof value !== "string" || value.trim() !== value)) throw new TypeError("Package settings must be unpadded strings");
						if(ecosystem === "composer") validateOrdinaryPhpSettings(values);
						else
						{
							const identity = componentNpmIdentity({ name: "php-wasm-package", version: "0.0.0" }, values);
							if(identity.name === "@lean-bridge/php-wasm-copied-runtime") throw new TypeError("The component cannot replace its PHP-Wasm runtime package");
						}
					} catch(error)
					{ fail("invalid-export-configuration", `targets.php-wasm.${ecosystem}: ${error.message}`); }
				}
				continue;
			}
			closed(settings, target === "cpan" ? ["module", "version"]
				: target === "wit-wasi" ? ["name", "version", "hostCallbacks", "asyncAbi"]
					: ["name", "version"], `targets.${target}`);
			if(target === "npm")
			{
				try
				{
					for(const value of Object.values(settings))
						if(typeof value !== "string") throw new TypeError("npm settings must be strings");
					componentNpmIdentity({ name: "lean-bridge-package", version: "0.0.0" }, settings);
				} catch(error)
				{
					fail("invalid-export-configuration", `targets.npm: ${error.message}`);
				}
				continue;
			}
			for(const [field, value] of Object.entries(settings))
			{
				if(target === "wit-wasi" && field === "asyncAbi")
				{
					if(value !== "canonical") fail("invalid-export-configuration", "targets.wit-wasi.asyncAbi must be canonical");
					continue;
				}
				if(target === "wit-wasi" && field === "hostCallbacks")
				{
					if(typeof value !== "boolean")
						fail("invalid-export-configuration", "targets.wit-wasi.hostCallbacks must be Boolean");
					continue;
				}
				if(typeof value !== "string" || !/^[A-Za-z0-9@][A-Za-z0-9_@./:+-]*$/.test(value))
					fail("invalid-export-configuration", `targets.${target}.${field} must be a package identifier`);
			}
			if(target === "cpan")
			{
				if(settings.module !== undefined && !/^LeanBridge::[A-Za-z][A-Za-z0-9_]*(?:::[A-Za-z][A-Za-z0-9_]*)*$/.test(settings.module))
					fail("invalid-export-configuration", "targets.cpan.module must be a LeanBridge:: package name");
				if(settings.version !== undefined && !/^\d+\.\d{3}(?:_\d{2})?$/.test(settings.version))
					fail("invalid-export-configuration", "targets.cpan.version must use CPAN decimal version syntax, such as 0.001");
			}
		}
	}
	return configuration;
};

/**
 * Carry finite author choices into a deterministic compiler request.
 *
 * @param configuration - Validated source configuration.
 */
export const compilerExportSelection = configuration => {
	const selection = {};
	if(configuration.ownedAggregates !== undefined) selection.ownedAggregates = { ...configuration.ownedAggregates };
	if(configuration.specializations?.length)
		selection.specializations = configuration.specializations.toSorted((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
	if(configuration.hostProjections?.length)
		selection.hostProjections = configuration.hostProjections.toSorted((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)
			.map(value => ({ ...value }));
	if(Object.keys(configuration.contracts ?? {}).length)
	{
		const entries = [];
		for(const name of Object.keys(configuration.contracts).sort())
		{
			const contract = configuration.contracts[name];
			entries.push([name, { ...contract, ...(contract.effects ? { effects: contract.effects.toSorted() } : {}) }]);
		}
		selection.contracts = Object.fromEntries(entries);
	}
	return selection;
};

/**
 * Look up an authored contract without treating object prototype names as exports.
 *
 * @param contracts - Optional map from exact Lean names to decisions.
 * @param name - Compiler-owned declaration or specialization name.
 */
export const exportContractFor = (contracts, name) => contracts && Object.hasOwn(contracts, name) ? contracts[name] : undefined;

/**
 * Describe the ownership implemented by the current scalar and native profiles.
 *
 * @param type - Compiler-owned structural runtime type.
 * @param result - Whether this is a returned value instead of a call argument.
 * @param retained - Whether an inline signature edge reaches an owned graph through its nominal table.
 */
export const exportContractOwnership = (type, result = false, retained = false) => retained || ["resource", "callback", "owned-graph"].includes(type.kind)
	? { ownership: result ? "lease" : "borrow", lifetime: { scope: result ? "explicit" : "call", anchor: null } }
	: { ownership: "copy", lifetime: null };

/**
 * Describe the boundary effects implemented for a compiled runtime signature.
 *
 * @param projection - Compiler-owned parameters and result, without source-text parsing.
 * @param ownedAggregates - Include ownership-aware boundary acquisition and handle reads.
 */
export const exportContractEffects = (projection, ownedAggregates = false) => {
	const effects = projection.parameters.some(({ type }) => type.kind === "callback"
		|| (type.kind === "owned-graph" && type.types.some(def => def.kind === "record" && def.fields.some(field => field.type.kind === "callback"))))
		? ["fails", "host-call"] : [];
	if(ownedAggregates)
	{
		if(projection.parameters.some(parameter => exportContractOwnership(parameter.type).ownership !== "copy")) effects.push("reads-resource");
		if(exportContractOwnership(projection.result, true).ownership !== "copy") effects.push("allocates");
	}
	return effects.sort();
};

/**
 * Reject author decisions the current runtime signature cannot honor.
 *
 * @param contract - Structurally validated decisions for one selected export.
 * @param projection - Supported compiler-owned runtime projection.
 * @param ownedAggregates - Whether the explicit aggregate contract is selected.
 * @param depth - Zero for the export itself, one for a callable decision below it.
 */
export const exportContractProblem = (contract, projection, ownedAggregates = false, depth = 0) => {
	if(!contract || projection.status !== "supported") return null;
	if(contract.parameterNames && contract.parameterNames.length !== projection.parameters.length)
		return "parameterNames must cover the exact runtime argument count";
	if(contract.receiver !== undefined)
	{
		if(!ownedAggregates) return "receiver exports require the explicit ownership-aware profile";
		const receiver = projection.parameters[0]?.type;
		const definition = receiver?.kind === "owned-graph" && receiver.root.kind === "reference"
			? receiver.types.find(type => type.name === receiver.root.name) : null;
		if(receiver?.kind !== "resource" && !["record", "variant"].includes(definition?.kind))
			return "receiver must be the first argument and name a resource or owned record or variant";
		if(contract.receiver === "property" && projection.parameters.length !== 1)
			return "a property must have only its receiver argument";
	}
	if(contract.effects && canonicalJson(contract.effects.toSorted()) !== canonicalJson(exportContractEffects(projection, ownedAggregates)))
		return "effects differ from the implemented boundary effects";
	if(contract.parameters && contract.parameters.length !== projection.parameters.length)
		return "parameter decisions must cover the exact runtime argument count";
	const sites = (contract.parameters ?? []).map((site, index) => ({ site, type: projection.parameters[index].type, result: false, label: `arg${index}` }));
	if(contract.result) sites.push({ site: contract.result, type: projection.result, result: true, label: "result" });
	for(const { site, type, result, label } of sites)
	{
		const refined = type => type.kind === "refinement" || (["graph", "owned-graph"].includes(type.kind) ? refined(type.root) || type.types.some(refined)
			: type.kind === "callback" ? type.parameters.some(refined) || refined(type.result)
				: type.kind === "alias" ? refined(type.target)
					: type.kind === "record" ? type.fields.some(field => refined(field.type))
						: type.kind === "variant" ? type.cases.some(branch => branch.fields.some(field => refined(field.type)))
							: ["array", "host-null", "list", "option"].includes(type.kind) ? refined(type.element)
								: ["tuple", "result"].includes(type.kind) && type.arguments.some(refined));
		if(site.refinement === "reject" && refined(type)) return `${label}: the contract rejects compiler-checked refined values`;
		if(site.refinement !== undefined && site.refinement !== "reject"
			&& canonicalJson(projectionCheckedSelection(type, depth)) !== canonicalJson(site.refinement))
			return `${label}: checked refinement constructor does not match the compiler-checked Subtype`;
		if(site.callable !== undefined)
		{
			if(type.kind !== "callback") return `${label}: callable decisions require a compiler-checked callback type`;
			if(site.callable.parameters?.some(value => value.ownership === "transfer"))
				return `${label}: callback inputs require call-scoped borrows or copied values`;
			const problem = exportContractProblem(site.callable, {
				status: "supported", parameters: type.parameters.map(type => ({ type }))
				, result: type.result
			}, ownedAggregates, depth + 1);
			if(problem) return `${label}.callable: ${problem}`;
		}
		if(ownedAggregates && !result && site.ownership === "transfer"
			&& exportContractOwnership(type).ownership !== "copy"
			&& ["call", "explicit"].includes(site.lifetime?.scope) && site.lifetime.anchor === null) continue;
		const anchored = ownedAggregates && result && site.ownership === "borrow"
			&& exportContractOwnership(type).ownership !== "copy"
			&& ["parameter", "receiver"].includes(site.lifetime?.scope);
		if(anchored)
		{
			const receiver = site.lifetime.scope === "receiver";
			const index = receiver ? contract.receiver ? 0 : -1
				: projection.parameters.findIndex((_, index) => site.lifetime.anchor === `arg${index}`);
			if(!receiver && contract.receiver && index === 0)
				return "result: use receiver scope to borrow from the receiver";
			if(index < 0 || exportContractOwnership(projection.parameters[index].type).ownership === "copy")
				return "result: borrowed results require a retained identity or aggregate anchor";
			if(contract.parameters?.[index].ownership === "transfer")
				return "result: borrowed results cannot use a transferred input as their anchor";
			continue;
		}
		if(canonicalJson({ ownership: site.ownership, lifetime: site.lifetime }) !== canonicalJson(exportContractOwnership(type, result)))
			return `${label}: ownership or lifetime differs from the implemented adapter`;
	}
	return null;
};

/**
 * Read optional author intent and reject the removed Perl-only configuration.
 *
 * @param projectRoot - Read-only source project.
 * @param options - Cancellation controls.
 * @param options.signal - Optional abort signal.
 */
export const readExportConfiguration = async (projectRoot, { signal = undefined } = {}) => {
	const root = resolve(projectRoot);
	signal?.throwIfAborted();
	try
	{
		await lstat(join(root, legacyFile));
		fail("legacy-export-configuration", `Replace ${legacyFile} with ${exportConfigurationFile}: keep modules, exports, resources and arities; move module to targets.cpan.module and cpanVersion to targets.cpan.version. Remove the old file. See docs/lean/existing-package/#configure-exports.`);
	} catch(error)
	{
		if(error.code !== "ENOENT") throw error;
	}
	let configuration = { schemaVersion: 1 }, path = null, sourceSha256 = null, stat = null;
	const absolute = join(root, exportConfigurationFile);
	try
	{
		stat = await lstat(absolute);
	} catch(error)
	{
		if(error.code !== "ENOENT") throw error;
	}
	if(stat !== null)
	{
		if(!stat.isFile() || stat.isSymbolicLink() || stat.size > 1024 * 1024)
			fail("invalid-export-configuration", `${exportConfigurationFile} must be a regular file of at most 1 MiB`);
		const bytes = await readFile(absolute, { signal });
		if(bytes.length > 1024 * 1024) fail("invalid-export-configuration", `${exportConfigurationFile} exceeds 1 MiB`);
		try
		{
			configuration = JSON.parse(bytes.toString("utf8"));
		} catch
		{
			fail("invalid-export-configuration", `${exportConfigurationFile} must contain valid JSON`);
		}
		validateExportConfiguration(configuration);
		path = exportConfigurationFile;
		sourceSha256 = sha256(bytes);
	}
	signal?.throwIfAborted();
	return frozen({ configuration, path, sourceSha256, sha256: sha256(canonicalJson(configuration)) });
};

/**
 * Bind validated author choices to the exact configuration in a source snapshot.
 *
 * @param record - Configuration record captured before analysis or planning.
 * @param inputs - Hashed project inputs, including the optional configuration file.
 */
export const assertExportConfigurationSnapshot = (record, inputs) => {
	const actual = inputs.find(input => input.path === exportConfigurationFile)?.sha256 ?? null;
	if(actual !== record.sourceSha256)
		fail("export-configuration-drift", `${exportConfigurationFile} changed after validation; retry with unchanged source`);
};

/**
 * Reject choices a selected compiler or package projection cannot yet implement.
 *
 * @param configuration - Validated shared author intent.
 * @param options - Explicit backend capabilities.
 * @param options.target - Canonical package target.
 * @param options.fields - Implemented shared configuration fields.
 * @param options.targetFields - Implemented package metadata fields.
 */
export const assertExportConfigurationCapabilities = (configuration, {
	target, fields = ["modules", "exports"], targetFields = []
}) => {
	validateExportConfiguration(configuration);
	for(const field of Object.keys(configuration))
	{
		if(["schemaVersion", "targets", ...fields].includes(field)) continue;
		if(Object.keys(configuration[field]).length === 0) continue;
		fail("unsupported-export-configuration", `${target} does not yet implement ${field} from ${exportConfigurationFile}`);
	}
	for(const field of Object.keys(configuration.targets?.[target] ?? {}))
	{
		if(targetFields.includes(field)) continue;
		fail("unsupported-export-configuration", `${target} does not yet implement targets.${target}.${field} from ${exportConfigurationFile}`);
	}
};

/**
 * Locate provisional root sources without evaluating Lake on the planning host.
 * Explicit module names may have a custom source-directory prefix when the
 * compiler will confirm each name/path pair using Lake ownership.
 *
 * @param configuration - Validated shared selection.
 * @param inputs - Captured root input inventory.
 * @param options - Selection used by a compiler-owned source-intent request.
 * @param options.lakeOwnership - Require subsequent Lake ownership validation.
 */
export const selectSourceModules = (configuration, inputs, { lakeOwnership = false } = {}) => {
	const sources = inputs.filter(input => input.path.endsWith(".lean") && input.path !== "lakefile.lean");
	if(!configuration.modules) return sources.map(input => ({ ...input, module: input.path.replace(/\.lean$/, "").replaceAll("/", ".") }));
	const resolvedByLake = lakeOwnership || inputs.some(input => input.path === "lake-manifest.json");
	const selected = configuration.modules.map(module => {
		const suffix = `${module.replaceAll(".", "/")}.lean`;
		const candidates = sources.filter(input => input.path === suffix || (resolvedByLake && input.path.endsWith(`/${suffix}`)));
		if(candidates.length === 0) fail("unknown-export-module", `Selected module ${module} was not found in the source project`);
		if(candidates.length !== 1) fail("ambiguous-export-module", `Selected module ${module} matches multiple source files: ${candidates.map(input => input.path).join(", ")}`);
		return { ...candidates[0], module };
	});
	if(new Set(selected.map(input => input.path)).size !== selected.length)
		fail("ambiguous-export-module", "Selected module names refer to the same source file");
	return selected;
};

/**
 * Select declarations while rejecting misspelled names and conflicting module limits.
 *
 * @param configuration - Validated shared selection.
 * @param declarations - Source discoveries with fullName and path fields.
 * @param modules - Provisional root module names and source paths.
 */
export const selectExportDeclarations = (configuration, declarations, modules) => {
	for(const name of configuration.modules ?? [])
		if(!modules.some(module => module.module === name)) fail("unknown-export-module", `Selected module ${name} was not found in the source project`);
	const paths = new Set(modules.map(module => module.path));
	const selected = declarations.filter(item => !configuration.modules
		|| paths.has(item.path));
	for(const name of configuration.exports ?? [])
		if(!selected.some(item => item.fullName === name))
			fail("unknown-export-declaration", `Selected export ${name} was not found in the selected modules`);
	return selected.filter(item => !configuration.exports || configuration.exports.includes(item.fullName));
};
