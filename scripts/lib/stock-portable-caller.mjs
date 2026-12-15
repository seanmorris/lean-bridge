/** @file Select only the public caller, edge cases and negative source needed by one installed consumer. */
import assert from "node:assert/strict";
import {portablePacketHosts,portablePacketPins,rejectRustPacket} from "./candidate-portable-packet-inputs.mjs";
import {portableDefaultHosts,portableDefaultOutput,checkRustDefaults} from "./candidate-portable-defaults.mjs";
import {portableLive} from "./candidate-portable-dependent.mjs";
import {boundaryOutput} from "./candidate-managed-dependent.mjs";
import {finBoundaryOutput,finLanguages,optionReplyClient} from "./candidate-language-fin.mjs";
/**
 * Select the stock portable caller for a signature suite and host.
 *
 * @param suite - Selected application or signature suite.
 * @param profile - Selected host and toolchain profile.
 */
export function stockPortableCaller(suite,profile)
{
	assert.ok(Object.hasOwn(portablePacketHosts,profile));const {ext,target}=portablePacketHosts[profile],rust=profile==="rust";
	if(suite==="language-fin"||suite==="option-fin")
	{
		const reply=suite==="option-fin",folder="tests/fixtures/";
		return {
			packet: false
			, target
			, negative: null
			, name: reply?"finreplies":"reviewedcallbacks"
			, main: folder+(reply?"candidate-option-fin-consumers/valid":"callback-fin-consumers/"+profile)+"."+ext
			, edge: folder+(reply?"candidate-option-fin-consumers/":"candidate-fin-consumers/")+"bounds."+ext,
			...reply?optionReplyClient:{module: "lean_reviewedcallbacks",success: "callback-fin-language-ok",checks: finLanguages[profile].checks,boundary: finBoundaryOutput}};
	}
	assert.ok(["aliases","variants","recursive","defaults","dependent"].includes(suite));
	const packet=Object.hasOwn(portablePacketPins,suite),defaults=suite==="defaults";
	const base="tests/fixtures/",prefix=base+(packet?"candidate-portable-packets/"+suite:defaults?"optional-parameter-consumers/":"dependent-fin-consumers/");
	const main=prefix+(packet?"."+ext:profile+"."+ext),edge=packet?main:base+"candidate-portable-"+suite+"/bounds."+ext;
	const negative=rust&&(packet||defaults)?prefix+(packet?"-invalid.rs":"rust-invalid.rs"):null;
	return {
		packet
		, target
		, main
		, edge
		, negative
		, name: packet?suite+"-api":defaults?"optionalparameters":"dependentfin"
		, module: packet?"lean_"+suite:defaults?"lean_defaults":"lean_dependentfin"
		, success: packet?suite+"-packet":defaults?"optional-parameter-"+profile:"dependent-fin-ok"
		, checks: (packet?portablePacketHosts:defaults?portableDefaultHosts:portableLive)[profile].checks
		, boundary: packet?portablePacketPins[suite].output:defaults?portableDefaultOutput:boundaryOutput};
}
/**
 * Load the original portable program and its boundary cases.
 *
 * @param suite - Selected application or signature suite.
 * @param profile - Selected host and toolchain profile.
 * @param read - Read a retained input by name.
 */
export async function stockPortableProgram(suite,profile,read)
{
	const c=stockPortableCaller(suite,profile);let source=await read(c.main),bounds;
	if(c.packet)
	{
		const text=source.toString();assert.equal(text.split("__EDGE__").length,2);
		source=Buffer.from(text.replace("__EDGE__",profile==="python"?"False":"false"));bounds=Buffer.from(text.replace("__EDGE__",profile==="python"?"True":"true"));
	}else bounds=await read(c.edge);
	const invalid=c.negative?await read(c.negative):null;
	const checkInstalledRust=!invalid?undefined:(root,env,clean,resolver)=>c.packet?rejectRustPacket(root,env,clean,suite,invalid,resolver):checkRustDefaults(root,env,clean,invalid,resolver);
	return {source,bounds,policy: {module: c.module,success: c.success,checks: c.checks,boundary: c.boundary,resolvePython: true,...checkInstalledRust?{checkInstalledRust}:{}}};
}
