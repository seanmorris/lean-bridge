/**
 * Package the checked C ownership implementation inside each private Perl XS image.
 *
 * @file
 */
import { canonicalJson, sha256 } from "../../capsule/node.mjs";
import { generateOwnedCPackage } from "../c/owned-package.mjs";
import { generateOwnedPerlXs } from "./owned-xs.mjs";
import { perlStringLiteral } from "./naming.mjs";
import { editorOverview } from "../../binding-ir/editor-docs.mjs";

export const ownedPerlXsSeal = "__LEAN_BRIDGE_OWNED_XS_SHA256__";

/**
 * Generate source and immutable native identities from authenticated compiler input.
 *
 * @param options - Verified native model, receipt, metadata and private GMP hash.
 * @param options.model - Compiler-authenticated ownership model.
 * @param options.receipt - Native component and shared runtime identities.
 * @param options.metadata - Original checked compiler metadata.
 * @param options.moduleName - Validated public Perl namespace.
 * @param options.gmpSha256 - Verified private GMP library digest.
 */
export const generateOwnedPerlPackage = ({ model, receipt, metadata, moduleName, gmpSha256 }) => {
	if(!model.ownedGraph || !/^[0-9a-f]{64}$/u.test(gmpSha256))
		throw new TypeError("Owned Perl requires an authenticated ownership model and private GMP");
	const transferredInputs = Boolean(model.ownedGraph.inputTransfers);
	const anchoredResults = Boolean(model.ownedGraph.resultAnchors);
	const receiverExports = Boolean(model.ownedGraph.receiverExports);
	const hostCallbacks = Boolean(model.ownedGraph.hostCallbacks);
	const callbackResultAnchors = Boolean(model.ownedGraph.callbackResultAnchors);
	const wholeOwners = anchoredResults || receiverExports || callbackResultAnchors;
	const generated = generateOwnedPerlXs(model.bindingIr, moduleName, { transferredInputs, anchoredResults, receiverExports, callbackResultAnchors, hostCallbacks });
	const c = generateOwnedCPackage({ metadata
		, sourceIdentity: model.sourceIdentity, component: model.component
		, hostCallbacks, transferredInputs, anchoredResults, receiverExports
		, callbackResultAnchors, valueCopies: Boolean(generated.c.copies?.length) });
	if(canonicalJson(c.layout.model.bindingIr) !== canonicalJson(model.bindingIr))
		throw new TypeError("Perl ownership types differ from the compiled component");
	if(generated.c.prefix !== c.values.prefix) throw new TypeError("Perl and C ownership prefixes differ");
	const prefix = c.values.prefix, relative = moduleName.replaceAll("::", "/"), stem = moduleName.split("::").at(-1);
	const gmpLibrary = "libgmp-lean-bridge.so.10", q = perlStringLiteral;
	const declarations = new Map(model.bindingIr.declarations.map(declaration => [declaration.id, declaration.source.declaration]));
	const parameters = new Map(model.bindingIr.declarations.map(declaration => [declaration.id
		, [...declaration.receiver ? ["receiver"] : [], ...declaration.parameters.map(site => site.name)]]));
	const sources = model.sourceIdentity.modules.map(item => `${q(item.module)} => ${q(item.source.sha256)}`).join(", ");
	const identityArgs = `${q(receipt.runtimeIdentity)}, { ${sources} }, ${q(model.component.id)}, ${q(receipt.nativeLibrary.sha256)}`;
	const hasChecks = Boolean(generated.c.checks?.size);
	const help = fn => {
		if(!fn.slots) return "";
		const d = model.bindingIr.declarations.find(item => item.id === fn.id);
		const args = fn.slots.map(slot => "$" + slot).join(", ");
		const lines = [`    ${moduleName}::${fn.publicName}(${args})`];
		if(generated.c.checks.has(fn.cName))
			lines.push(`    ${moduleName}::InputChecks::${fn.publicName}(${args})`);
		for(const line of editorOverview(model.bindingIr, d, fn.slots))
			if(line) lines.push("", line.replace(/^=/u, "E<61>"));
		if(fn.anchor !== undefined) lines.push("", "Keep " + fn.slots[fn.anchor] + " open while using the borrowed result.");
		for(const index of fn.transfers ?? [])
			lines.push("", "The operation takes ownership of " + fn.slots[index] + " when Lean receives it.");
		return "\n" + lines.join("\n") + "\n";
	};
	const pm = `${generated.valuesSource}
package ${moduleName};
use LeanBridge::Runtime;
use LeanBridge::Runtime::OwnedAssets;
use DynaLoader ();
use Cwd ();
use Config ();
use JSON::PP ();
our $VERSION = '0.001';
my $root = Cwd::abs_path(__FILE__); $root =~ s/\\.pm\\z//;
my $xs_sha256 = '${ownedPerlXsSeal}';
die "Install this owned Perl package before loading its XS\\n" unless $xs_sha256 =~ /\\A[0-9a-f]{64}\\z/;
LeanBridge::Runtime::_check_component(${identityArgs});
LeanBridge::Runtime::Platform::installed_abi(JSON::PP->new->decode(LeanBridge::Runtime::_read("$root/install-receipt.json")));
my $base = Cwd::abs_path(__FILE__); $base =~ s{\\Q${relative}.pm\\E\\z}{};
my $xs_path;
for my $directory ($base, @INC) {
  next if ref($directory);
  my $candidate = "$directory/auto/${relative}/${stem}.$Config::Config{dlext}";
  if (-f $candidate) { $xs_path = Cwd::abs_path($candidate); last; }
}
die "Cannot find the installed owned XS image\\n" unless defined $xs_path;
my $paths = LeanBridge::Runtime::OwnedAssets::load([
  { path => "$root/native/${gmpLibrary}", soname => '${gmpLibrary}', sha256 => ${q(gmpSha256)} },
  { path => "$root/native/${receipt.library}", soname => ${q(receipt.library)}, sha256 => ${q(receipt.nativeLibrary.sha256)} },
  { path => $xs_path, sha256 => $xs_sha256 }
]);
LeanBridge::Runtime::_record_component(${identityArgs});
my $library = DynaLoader::dl_load_file($paths->[-1], 0) or die DynaLoader::dl_error();
my $symbol = DynaLoader::dl_find_symbol($library, 'boot_${moduleName.replaceAll("::", "__")}') or die DynaLoader::dl_error();
my $bootstrap = DynaLoader::dl_install_xsub('${moduleName}::Runtime::_bootstrap', $symbol, $paths->[-1]);
$bootstrap->(__PACKAGE__, $VERSION);
sub CLONE_SKIP { 1 }
1;

__END__${hasChecks ? "\n\n=encoding utf8\n" : ""}
=head1 NAME

${moduleName} - Generated owned Lean values${hostCallbacks ? " and synchronous callbacks" : ""}

=head1 API

${hasChecks ? "InputChecks accepts the same arguments as the operation. It returns nothing on success and throws on failure. It does not run the operation, invoke callbacks, move resources, or extend a borrow. The operation checks again when you call it.\n\n" : ""}${generated.functions.map(fn => `=head2 ${fn.publicName}\n\nCalls C<${declarations.get(fn.id)}> in the compiled Lean component.\n${help(fn)}${fn.transfers?.length ? `\nConsumes resource leases in ${fn.transfers.map(index => `C<${parameters.get(fn.id)[index]}>`).join(", ")} at the Lean call boundary.\n` : ""}`).join("\n")}
${generated.c.hostFieldCalls.length ? "The C<_with_host_fields> calls accept an input record containing code references or live Lean functions. Code references are borrowed for that call only. A returned record never extends their lifetime.\n\n" : ""}=head1 VALUES AND OWNERSHIP

Records and variants use generated named-field classes. Arrays, Lists and
products use array references. None and Unit use undef; Some->new(undef) keeps
optional Unit distinct from None. Ok and Err preserve their result branches.
Nat and Int use Math::BigInt. Text retains Unicode and NUL; ByteArray uses octets.

Resources${hostCallbacks || callbackResultAnchors ? " and Lean closures" : ""} provide close, closed and retain. Retained results
own independent native references. Close is idempotent; finalization releases
unclosed owners. Closing an input during a call does not invalidate its active
borrow.${hostCallbacks ? " Callback arguments expire on return unless explicitly retained." : ""}${generated.c.callbackArgumentViews ? "\nUse same_identity on two live views to compare the underlying identity. A retained view remains callable when the callback returns; calling or comparing an expired borrow fails." : ""}

${callbackResultAnchors ? `Anchored callback results borrow their selected original argument owner, using
callback-local parameter numbers. Empty containers and recursive descendants
keep that lifetime. Closing or transferring the original owner expires its
borrowed results; retain or copy_value creates independent ownership.

Native closures accept whole Value owners at anchored argument positions. On a
live closure, copy_arg0, copy_arg1 and other generated argument factories select
their callback-local schema; copy_result selects the callback result schema.
The private native closure slot is not counted. Factories exist for non-copied
sites only. Use get to access a closure held by a whole Value owner.
${hostCallbacks ? `
Host callbacks receive borrowed raw values and can return a raw value or a
matching whole Value owner. A Runtime::Callback recovery uses the same forms.
Reply values are copied before the callback frame expires. Recovery validation
happens before ownership transfer. Passing a native closure preserves its
identity rather than creating a host callback around it.
` : ""}
` : ""}${receiverExports ? `Declared methods and properties use snake_case members on nominal Value owners.
Properties are read-only, zero-argument methods. share, retain and copy_value
preserve the owner's nominal class. Member calls keep original receiver and
argument owner slots; consuming methods invalidate shared aliases at handoff.
Raw resources expose members only when they need no receiver anchor or transfer.

${!anchoredResults ? `Resource-bearing results use checked Value owners, including empty containers.
Call get to read the payload, share for shared ownership, retain for independent
ownership, and close when finished. copy_value accepts named result_of and
parameter_of selectors for containers. Consuming calls require whole owners.
This package declares no borrowed-result anchors.

` : ""}` : ""}${anchoredResults ? `Resource-bearing results use Value owners, including empty arrays and None.
Call get to read a checked payload, share to share its original owner, retain
for independent ownership, and close when finished. Resource leaves from get
expire when the last whole owner closes. A declared borrowed result expires
with its anchor, including through transitive borrows. Resource same_identity
compares native identity across views and rejects expired inputs.

Use copy_value to acquire a whole owner from a Perl value. Containers and empty
values select their schema with result_of => 'function', or parameter_of =>
['function', parameter_name_or_index]. Anchors and consuming parameters require
whole Value owners. Transfers consume the original native owner, not a snapshot;
shared owners and their borrowed results expire together. Independently retained
owners remain valid. Borrowed results cannot be transferred without retain.
Pre-handoff validation failures preserve ownership; callback and conversion
failures after handoff do not restore consumed owners.

` : transferredInputs && !receiverExports ? `Consuming arguments use ordinary Perl values. Validation and native snapshot
preparation happen before handoff. At the Lean call boundary, shared aliases and
sibling resources using the same result owner close together. Independent
retains survive. Retain callback borrows before transferring them. Two consuming
arguments cannot share a resource lease. Pre-handoff errors preserve ownership;
callback and result-conversion failures after handoff leave inputs consumed.

` : ""}${hostCallbacks ? `Pass CODE references for synchronous callbacks. Signatures that require a typed
recovery value accept Runtime::Callback->new(code => ..., recovery => ...).
Perl exceptions retain their identity after native cleanup. Host callbacks
cannot escape their initiating call. ` : ""}Owners cannot be serialized or used by a
different process or interpreter thread.

=head1 INSTALLATION

The runtime dependency is installed with this package. A compatible prebuilt XS
image needs no compiler. Otherwise installation compiles the supplied XS and C
adapter with local Perl headers. Lean, Lake and Node are not required.

=cut
`;
	const owned = { schemaVersion: callbackResultAnchors ? 5 : receiverExports ? 4 : anchoredResults ? 3 : transferredInputs ? 2 : 1
		, prefix, gmpLibrary
		, ...generated.c.callbackArgumentViews ? {callbackArgumentIdentity: "canonical-while-live"} : {}
		, ...generated.c.hostFieldCalls.length ? {hostInputRecords: generated.types.filter(n => n.hostInput).map(n => ({
			type: n.id, input: n.hostInput.publicType, lifetime: "call"
			, fields: n.fields.filter(f => n.hostInput.fields.includes(f.name)).map(f => f.publicName)
		}))} : {}
		, ...callbackResultAnchors ? { callbackResultAnchors: { ...model.ownedGraph.callbackResultAnchors
			, arguments: "whole-values", results: "checked-whole-values"
			, emptyValues: "owner-scoped", independentRetains: "preserved"
			, identityEquality: "native-identity", parameterNumbering: "callback-local"
			, independentOwnership: "retain-or-copy_value"
			, hostArguments: "borrowed-raw-values", hostReply: "value-or-whole-owner"
			, hostResultHandoff: "before-callback-frame-expires"
			, nativeClosures: "identity-preserved" } } : {}
		, ...transferredInputs ? { inputTransfers: { ...model.ownedGraph.inputTransfers
			, arguments: wholeOwners ? "whole-values" : "ordinary-values"
			, aliases: wholeOwners ? "shared-owner" : "shared-lease"
			, borrowedInputs: "reject"
			, independentRetains: "preserved" } } : {}
		, ...anchoredResults ? { resultAnchors: { ...model.ownedGraph.resultAnchors
			, arguments: "whole-values", results: "checked-whole-values"
			, emptyValues: "owner-scoped", independentRetains: "preserved"
			, identityEquality: "native-identity" } } : {}
		, ...receiverExports ? { receiverExports: { ...model.ownedGraph.receiverExports
			, values: "checked-whole-result", members: "snake-case"
			, properties: "read-only-zero-argument-methods"
			, owners: "nominal-whole-values"
			, consumingReceivers: "original-owner-handoff" } } : {}
		, componentLibrary: receipt.library
		, bindingIrSha256: model.bindingIrSha256
		, publicHeaderSha256: sha256(c.publicHeader)
		, publicSourceSha256: sha256(c.source) };
	const files = { ...Object.fromEntries(Object.entries(c.files).map(([path, source]) => [`owned/${path}`, source]))
		, "Component.xs": `#include "owned/src/${prefix}.c"\n#include "runtime.h"\n${generated.declarations}\n${generated.xs}`
		, [`lib/${relative}.pm`]: pm
		, "binding-manifest.json": canonicalJson({
			schemaVersion: owned.schemaVersion
			, backend: "perl"
			, profile: "native-library-v1", owned
			, runtimeIdentity: receipt.runtimeIdentity
			, publicModule: `lib/${relative}.pm` }) };
	return { generated, owned, files };
};
