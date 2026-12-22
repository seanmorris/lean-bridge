/**
 * Prepared Perl modules over private, compiler-authenticated native graphs.
 *
 * @file
 */
import { canonicalJson, sha256 } from "../../capsule/node.mjs";
import { hashBindingIr } from "../../binding-ir/canonical.mjs";
import { nominalRefinementEntries } from "../../abi/refinements.mjs";
import { nativeGraphCarrierAbi } from "../../build/native-graph-model.mjs";
import { generateNativeCopiedGraphAdapters } from "../c/native-graph-adapters.mjs";
import { editorOverview } from "../../binding-ir/editor-docs.mjs";
import { generateCopiedPerlGraphValues, perlCheckedApi, perlSlots } from "./copied-graph-values.mjs";
import { generateCopiedPerlGraphXs } from "./copied-graph-xs.mjs";
import { perlStringLiteral } from "./naming.mjs";

/**
 * Check the explicit Perl namespace without inventing a public C projection.
 *
 * @param ir - Compiler-checked finite copied graph contract.
 * @param moduleName - Explicit CPAN module namespace.
 */
export const compileCopiedPerlGraphPackageModel = (ir, moduleName) => {
	const values = generateCopiedPerlGraphValues(ir, moduleName);
	if(ir.component.id.length >= 160) throw new TypeError("Perl graph component identity exceeds its name limit");
	return { ...values, ir, layoutSha256: sha256(canonicalJson(values.layout)) };
};

/**
 * Generate one XS translation unit and its public Perl classes. Only XS entry
 * points have dynamic visibility; native graph functions belong to this module.
 *
 * @param model - Reconstructed native graph model, including its Perl namespace.
 * @param receipt - Verified native library and shared Perl runtime identities.
 */
export const generateCopiedPerlGraphPackage = (model, receipt) => {
	const ir = model.bindingIr, moduleName = model.moduleName;
	const publicModel = compileCopiedPerlGraphPackageModel(ir, moduleName);
	const abi = nativeGraphCarrierAbi(model);
	const reviewedParameterNames = item => {
		if(!model.sourceIdentity?.reviewedBindingIr) return null;
		const declaration = model.bindingIr.declarations.find(
			declaration => declaration.id === `lean:${item.name}`
		);
		if(!declaration || declaration.parameters.length !== item.parameters.length)
			throw new TypeError(`Missing reviewed Perl parameter contract for ${item.name}`);
		return declaration.parameters.map(parameter => parameter.name);
	};
	const refinementExports = model.exports.map((item, index) => ({
		bindingId: item.bindingId
		, symbol: abi.exports.find(value => value.bindingId === item.bindingId).symbol
		, wrapper: `export${index}`, sourceDeclaration: item.name
		, parameters: item.parameters
		, ...model.sourceIdentity?.reviewedBindingIr ? {
			diagnosticParameterNames: reviewedParameterNames(item)
		} : {}
		, ...(item.refinements ? { refinements: item.refinements } : {})
	}));
	const native = generateNativeCopiedGraphAdapters(ir, abi, {
		initializer: receipt.initializer, refinementExports
		, nominalRefinements: nominalRefinementEntries(ir.types)
	});
	const prefix = native.layout.prefix, publicModule = `lib/${moduleName.replaceAll("::", "/")}.pm`;
	const validators = new Set(native.layout.roots.filter(root =>
		native.header.includes(`uint32_t ${root.name}_graph_validate(`)).map(root => root.name));
	const generated = generateCopiedPerlGraphXs(ir, moduleName, validators);
	if(canonicalJson(generated.layout) !== canonicalJson(native.layout)) throw new TypeError("Perl and native graph layouts differ");
	if(Boolean(generated.refinementDiagnostics) !== Boolean(native.refinementDiagnostics))
		throw new TypeError("Perl and native graph refinement diagnostics differ");
	// Annotate only defined graph roots, never the external Lean helper symbols.
	let header = native.header;
	for(const root of native.layout.roots)
	{
		const declaration = `uint32_t ${root.name}_graph(`;
		if(header.split(declaration).length !== 2) throw new TypeError("Native graph root declaration is missing or ambiguous");
		header = header.replace(declaration, `__attribute__((visibility("hidden"))) ${declaration}`);
	}
	if(validators.size) header = header.replace(/^(?:uint32_t \w+_graph_validate\(|const char \*\w+_graph_error(?:_location)?\()/gmu
		, '__attribute__((visibility("hidden"))) $&');
	const help = item => {
		const name = item.publicName, names = perlSlots(item);
		const title = `=head2 ${name}\n\nCalls C<${item.source.declaration}> in the compiled Lean component.\n`;
		if(!names) return title;
		const args = names.map(n => "$" + n).join(", ");
		const lines = [title, `    ${moduleName}::${name}(${args})`];
		if(generated.checked.some(entry => entry.item.id === item.id))
			lines.push(`    my ($inputs, $error) = ${moduleName}::Checked::try_${name}(${args});`
				, `    my $result = ${moduleName}::Checked::call_${name}($inputs) unless $error;`);
		for(const line of editorOverview(ir, item, names))
			if(line) lines.push("", line.replace(/^=/u, "E<61>"));
		return lines.join("\n") + "\n";
	};
	const lifecycle = `static void lpg_check_context(pTHX) { lbp_check_interpreter(aTHX); }
static uint32_t lpg_initialize(void) { return lean_bridge_native_component_initialize(${JSON.stringify(model.component.id)}, ng_initialize) ? 0 : 5; }
static int lpg_ready(void) { return ng_ready(); }
static void lpg_retire(void) { lean_bridge_native_runtime_retire(); }
`;
	const sources = model.sourceIdentity.modules.map(item => `${perlStringLiteral(item.module)} => ${perlStringLiteral(item.source.sha256)}`).join(", ");
	const pm = `${generated.valuesSource}${generated.checked.length
		? "\n" + perlCheckedApi(model, generated.checked).join("\n") + "\n" : ""}
package ${moduleName};
use LeanBridge::Runtime;
use XSLoader;
our $VERSION = '0.001';
LeanBridge::Runtime::_load_component(__FILE__, ${perlStringLiteral(receipt.library)}, ${perlStringLiteral(receipt.nativeLibrary.sha256)}, ${perlStringLiteral(receipt.runtimeIdentity)}, { ${sources} }, ${perlStringLiteral(model.component.id)});
XSLoader::load(__PACKAGE__, $VERSION);
sub CLONE_SKIP { 1 }
1;

__END__
=head1 NAME

${moduleName} - Generated recursive copied values from ${model.component.name}

=head1 API

${publicModel.functions.map(help).join("\n")}${generated.checked.length ? `
=head1 CHECKED INPUTS

Use try_ in list context for a private copy or a rejection with code, path,
and parameters. Use check_ to throw instead. Pass the copy to the matching
call_ function. Editing the original cannot change the saved inputs.
The copy preserves the supplied data, before Lean applies any normalization.
Type errors, cycles, and conversion limits still raise exceptions.
` : ""}
=head1 COPIED VALUES

Records use mutable named-field classes. Variants use named constructor classes.
Array and List use plain dense array references; Prod uses nested pairs. Unit and
None use undef. Some->new(undef) and nested Some wrappers preserve optional Unit
and nested options. Ok and Err retain distinct result branches. Concrete aliases
preserve their names in the binding manifest without introducing wrapper classes.
Calls check exact classes and field sets and reject tied or sparse containers.
Returned values own independent storage, including branches shared by an input.
Reference equality is not deep value equality.

Nat and Int use Math::BigInt. Fixed-width integers retain their exact ranges;
native words are 64-bit. String preserves Unicode and NUL, ByteArray uses octets,
and Char requires one Unicode scalar. Float32 rounds to binary32. Float values
preserve NaN classification, infinities and signed zero.

=head1 LIMITS AND LIFETIME

Input and output conversion share a maximum depth of 128, 262,144 nodes and a
16 MiB native-copy allowance, with a separate 16 MiB conversion-storage allowance.
These limits do not bound Lean working memory or every Perl allocator overhead.
Cycles and types with no finite inhabitants reject. Calls validate inputs before
initializing Lean. Exceptions, allocation failures and delivered Perl signals
release temporary storage and owned native results. Malformed native results
retire the shared runtime; recoverable input and limit errors leave it usable.

Components load the exact shared runtime automatically. Calls and fresh imports
require the initiating process and Perl interpreter thread. Start a new process
after fork. Libraries remain loaded until process exit. Structured callbacks,
closures, asynchronous values and resource-containing copied values are not part
of this recursive copied profile.

=cut
`;
	return {
		"Component.xs": `#include "runtime.h"\n#include "component.h"\n${native.source}\n${generated.source}\n${lifecycle}\n${generated.xs}\nBOOT:\n  lbp_check_interpreter(aTHX);\n`
		, [`${prefix}-graph-types.h`]: native.typesHeader
		, [`${prefix}-graph.h`]: header
		, [publicModule]: pm
		, "binding-manifest.json": `${JSON.stringify({ schemaVersion: 1
			, backend: "perl", profile: "native-library-v1"
			, bindingIrSha256: hashBindingIr(ir), publicModule
			, runtimeIdentity: receipt.runtimeIdentity, aliases: publicModel.aliases
			, copiedGraph: { schemaVersion: 1, layoutSha256: publicModel.layoutSha256 }
			, ...publicModel.refinementDiagnostics ? {
				supportedFeatures: ["checked-refinement-diagnostics"]
			} : {}
		}, null, 2)}\n`
	};
};
