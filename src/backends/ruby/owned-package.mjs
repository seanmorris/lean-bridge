/**
 * Prepared Ruby sources for resource-bearing values and synchronous callbacks.
 *
 * @file
 */
import { canonicalJson, sha256 } from "../../capsule/node.mjs";
import { copiedRubyRuntime } from "./copied-assets.mjs";
import { verifiedRubyAssets } from "./verified-assets.mjs";
import { generateOwnedRubyConversions } from "./owned-conversions.mjs";
import { ownedRubyRuntime } from "./owned-runtime.mjs";
import { ownedRubyAbiHeader } from "./owned-abi.mjs";
import { ownedRubySignatures } from "./editor.mjs";

/**
 * Bind the public Ruby API to authenticated automatic native loading.
 * Gem admission still requires compiled artifacts and installed execution.
 *
 * @param ir - Compiler-authenticated explicit ownership contract.
 * @param evidence - Verified native library identities, or null for inspection.
 * @param options - Compiler-authenticated ownership capabilities.
 * @param options.transferredInputs - Enable explicitly consuming input leases.
 * @param options.anchoredResults - Preserve original whole-result owners.
 * @param options.receiverExports - Expose nominal methods and properties.
 * @param options.callbackResultAnchors - Preserve callback-local result owners.
 * @param options.hostCallbacks - The adapter provides callbacks and copies.
 */
export const generateOwnedRubyPackage = (ir, evidence = null, { transferredInputs = false, anchoredResults = false, receiverExports = false, callbackResultAnchors = false, hostCallbacks = true } = {}) => {
	const generated = generateOwnedRubyConversions(ir, { transferredInputs, anchoredResults, receiverExports, callbackResultAnchors, hostCallbacks }), prefix = generated.c.prefix;
	const transfers = generated.c.functions.some(fn => fn.transfers?.length);
	const anchors = generated.c.functions.some(fn => fn.anchor !== undefined);
	const callbackAnchors = generated.c.callbacks.filter(fn => fn.anchor !== undefined);
	const receivers = generated.functions.filter(fn => fn.receiver === 0), wholeOwners = anchors || callbackAnchors.length > 0 || receivers.length > 0;
	const { requirePath, componentName, namespace } = generated;
	const entry = `lib/${requirePath}.rb`, runtime = ownedRubyRuntime(prefix, { transferredInputs: transfers, anchoredResults: anchors || callbackAnchors.length > 0, receiverExports: receivers.length > 0 });
	const native = `${generated.source}
require "digest"
require "digest/sha2"
module LeanBridge
  module ${componentName}
    module Native
${verifiedRubyAssets(evidence)}
      bind(Owned::Runtime.new(LIBRARY, -> {
        reason = NativeCopiedRuntimeV1.context_error
        raise Owned::Error.new(6, reason) if reason
      }))
    end
  end
end
`;
	const abiHeader = ownedRubyAbiHeader(generated);
	const schemaVersion = callbackAnchors.length ? 5 : receivers.length ? 4 : anchors ? 3 : transfers ? 2 : 1;
	const contract = { schemaVersion
		, language: "ruby-3.3"
		, ownership: "checked-result-leases", callbackLifetime: "call"
		, explicitRetention: "retain", callbackFailure: "raise-after-native-return"
		, ...generated.c.hostFieldCalls.length ? { hostInputRecords: generated.types.filter(n => n.hostInput)
			.map(n => ({type: n.id, input: n.hostInput.publicType, fields: n.hostInput.fields.filter(f => f.host).map(f => f.publicName), lifetime: "call"})) } : {}
		, ...callbackAnchors.length ? { callbackResultAnchors: { schemaVersion: 1
			, values: "checked-whole-result", anchor: "original-argument-owner"
			, parameterNumbering: "callback-local"
			, expiration: "owner-release-or-transfer", descendants: "transitive"
			, emptyValues: "owner-preserved"
			, independentOwnership: "retain-or-copy_value"
			, hostReply: "value-or-whole-owner"
			, hostResultHandoff: "before-callback-frame-expires"
			, signatures: callbackAnchors.map(item => ({ id: item.id, parameter: item.anchor - 1 }))
		} } : {}
		, ...transfers ? { inputTransfers: { schemaVersion: 1
			, arguments: wholeOwners ? "whole-values" : "ordinary-values"
			, consumption: "before-lean-call"
			, validation: "before-consumption", failure: "consumed-after-handoff"
			, aliases: "shared-lease", borrowedInputs: "reject"
			, independentRetains: "preserved" } } : {}
		, ...anchors ? { resultAnchors: {
			schemaVersion: 1
			, values: "checked-whole-result", anchor: "original-result-owner"
			, expiration: "owner-release-or-transfer", descendants: "transitive"
			, emptyValues: "owner-preserved", aliases: "shared-owner"
			, independentOwnership: "retain-or-copy_value"
			, copyType: "nominal-or-result_of-or-parameter_of"
			, rawViews: "borrowed-from-whole-owner"
			, resourceEquality: "canonical-identity", invalidEquality: "raise"
			, transfers: "original-owner" } } : {}
		, ...receivers.length ? { receiverExports: { schemaVersion: 1
			, values: "checked-whole-result", members: "snake-case"
			, properties: "zero-argument-methods"
			, consumingReceivers: "original-owner-handoff"
			, exports: receivers.map(fn => ({ bindingId: fn.id
				, owner: ir.declarations.find(item => item.id === fn.id).owner
				, kind: fn.receiverKind, member: fn.publicName }))
		} } : {}
		, exactIntegers: "ruby-integer", loader: "authenticated-bundled-native"
		, loadingPolicy: "linux-x64-deepbind-v1"
		, gmp: "libgmp-lean-bridge.so.10"
		, publicSha256: sha256(generated.valuesSource)
		, conversionsSha256: sha256(generated.source)
		, boundarySha256: sha256(generated.cSource)
		, runtimeSha256: sha256(runtime), abiHeaderSha256: sha256(abiHeader)
		, limits: generated.c.native.model.limits };
	const signatures = ownedRubySignatures(generated);
	const files = {
		...signatures ? { [`sig/${requirePath}.rbs`]: signatures } : {}
		, [entry]: `require_relative "${prefix}/owned"\n${generated.valuesSource}\nrequire_relative "${prefix}/native"\n`
		, [`lib/${requirePath}/owned.rb`]: `module LeanBridge\n  module ${componentName}\n${runtime}\n  end\nend\n`
		, [`lib/${requirePath}/native.rb`]: native
		, "lib/lean_bridge/native_copied_runtime_v1.rb": copiedRubyRuntime
		, "README.md": `# ${namespace}

Install the prepared gem and require "${requirePath}". Native Lean libraries,
the shared runtime and the package's private GMP load automatically. Consumers
need no Lean compiler, C declarations, extension build or library paths.
This native profile requires MRI Ruby 3.3 on little-endian Linux x86-64 with
1:1 native threads. Ractors and post-fork calls reject. Start a fresh interpreter
after fork.
${generated.exports.includes("InputChecks") ? `
InputChecks offers the same positional arguments as each operation with
inputs. A successful check returns nil without moving a resource, calling
the operation, or invoking your callback. It does not keep an owner open.
The operation checks again. See sig/${requirePath}.rbs for the signatures.
` : ""}\

Records and variant constructors use frozen classes with required keyword
fields. Arrays and Lists use ordinary Ruby Arrays and return independent
storage. Options use nil or Some.new(value), preserving Some.new(nil). Results
use Ok.new(value) or Err.new(value); products remain nested two-element Arrays.
Unit is UNIT. Nat and Int remain exact Ruby Integers; fixed-width ranges check
before native entry. String preserves valid UTF-8 and embedded NUL; ByteArray
uses binary String. Char contains one Unicode scalar. Float32 rounds to binary32.
${generated.c.hostFieldCalls.length ? `
To supply an application function in a record, call the matching
\`*_with_host_fields\` method with an input record. Selected fields accept
a synchronous Ruby callable or an existing Lean function lease. Returning
the record does not extend an application function's lifetime.
${generated.types.filter(n => n.hostInput).map(n => "- " + n.hostInput.publicType + ": " + n.hostInput.fields.filter(f => f.host).map(f => f.publicName).join(", ")).join("\n")}
` : ""}\

${wholeOwners ? `Resource-containing results use Value, including empty containers and variants.
get checks the whole owner and returns its Ruby value. dup and clone share that
owner with independent close guards. close releases one guard; closing the last
guard expires raw resource views obtained through get. Those views do not keep
the owner alive. retain on a Value or a resource creates independent ownership.
Borrowed results do not keep their original anchor alive: releasing or consuming
the anchor expires its descendants. Copied Ruby fields remain ordinary data.

Use copy_value(record_or_resource) for nominal shapes. Ambiguous containers
require result_of: :function_name or parameter_of: [:function_name, :arg0].
These selectors choose a declared type without calling that function.${anchors || callbackAnchors.length ? ` Resource
equality uses native canonical identity and rejects expired values.` : ""} Lean owners
and resources cannot be serialized or used as Hash keys.
` : `Resource wrappers share checked result leases. dup and clone create independent
close guards; retain creates an independent native owner. Use with { |value| }
or close for deterministic release. Finalization queues fallback cleanup on the
creating thread. Resource calls reject after that thread exits, after fork or
from another thread. Serialization of resource identities is rejected.
`}${callbackAnchors.length ? `
Callback anchor parameters are local to the returned function. Pass Value for
the selected argument. Its original owner controls the result and descendants,
including empty constructors, even when Lean returns captured data. Releasing
or transferring that owner expires the result. retain and copy_value create
independent owners. Returned Lean closures accept call, retain and close;
pass either their Value wrapper or checked get result back into Lean.
${hostCallbacks ? `Host callbacks receive ordinary typed values. Replies and recovery values
can be raw payloads or Value owners. The bridge validates and snapshots either
form before the callback arguments expire. Expired whole-value replies reject,
including empty constructors.
` : ""}` : ""}${receivers.length ? `
Methods and zero-argument property readers are available on Value owners.
Members check their declared resource, record or variant type before calling
Lean. Record fields remain on get; a property on Value is a Lean call, not a
Ruby field read. Receiver-bound results keep the original owner as their anchor.
Other-argument anchors use that argument's owner. Consuming methods transfer
the original receiver, so its aliases and dependent views expire together.
Raw resource members are available only when no receiver anchor or transfer
requires the whole owner. Properties have no generated setters.
` : ""}${transfers ? wholeOwners ? `
Transferred parameters require original owning Value roots, including empty
values. The native handoff consumes those exact owners before callback reentry.
Borrowed roots, duplicate owners and conflicting anchors reject before handoff.
Preflight failures preserve inputs; errors after handoff leave them consumed.
Independently retained owners stay valid.
` : `
Transferred inputs use ordinary Ruby values. Generated function comments name
the consuming arguments. All validation and snapshot preparation precede the
Lean call boundary. At handoff, resource leases close together with their dup
and clone aliases and sibling resources sharing that result owner. Copied fields
remain ordinary values; independently retained resources stay open. Callback
borrows must be retained before transfer. Two transferred arguments cannot share
a resource lease. Errors before handoff preserve ownership; errors after handoff
leave inputs consumed, including callback exceptions and conversion failures.
` : ""}
${hostCallbacks || (!receivers.length && !callbackAnchors.length) ? `Pass synchronous Ruby callables to callback parameters. Resource leaves in
callback arguments borrow the callback frame and expire on return, including
duplicates. Call retain inside the callback to keep a resource. Replies are
snapshotted before borrowed storage expires. Returned Lean closures are callable
and support retain and close, but cannot extend a borrowed host callback's
lifetime. Signatures without an argument-derived recovery require
with_recovery(function, typed_value). Failures never publish recovery as success.

Original callback exceptions return after native cleanup. Nonlocal return,
break and throw become LocalJumpError. Fiber switching during native callbacks
raises FiberError before the switch. Asynchronous thread raise and kill wait
until the native call and cleanup finish. Callbacks must return synchronously.
` : ""}\

Inputs, callbacks and results share depth 128, 262144 visits, 16 MiB native
conversion data and a separate 16 MiB accounted conversion-storage budget.
These limits do not bound Lean algorithm memory or every Ruby allocator cost.
Malformed native values retire the runtime. Ordinary input and allocation
failures leave it usable. Partial output wrappers are revoked on failure.
` };
	files["binding-manifest.json"] = canonicalJson({ schemaVersion
		, backend: `owned-ruby-v${schemaVersion}`
		, target: "ruby", component: ir.component.id
		, bindingIrSha256: generated.c.native.model.bindingIrSha256
		, namespace, requirePath, publicFiles: [entry]
		, exports: generated.exports, aliases: generated.aliases, contract, evidence
		, files: [...Object.keys(files), "binding-manifest.json"].sort()
		, capabilityGaps: [{ feature: "additional-platforms"
			, reason: "MRI Ruby 3.3 on Linux x86-64 with 1:1 threads; no Ractor or post-fork use." }] });
	return { ...generated, files, contract, abiHeader };
};
