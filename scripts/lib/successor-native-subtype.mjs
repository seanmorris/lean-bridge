/** @file Exercise the original subtype callers through the unmodified pkg-config and CMake packages. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {callbackSdkMove} from "./candidate-callback-sdk-move.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";

export const subtypeProduct="c601940973e36c37c08b118f29538180f435b2ae";
/**
 * The original public assertions require a real GMP-backed caller in C and a C++ owned closure.
 * Both link the exact component named in the archive; unrelated system libraries are not witnesses.
 *
 * @param h - C or C++ profile.
 * @param manifest - Closed package manifest.
 * @param component - Native library filename from the component receipt.
 */
export function subtypeProviders(h,manifest,component)
{
	assert.ok(["c","cpp"].includes(h));assert.match(component,/^libcomponent_[a-f0-9]+\.so$/u);
	const names=["libcallbacksubtypes.so",component,"liblean_bridge_native.so","libleanshared.so"];
	if(h==="c")names.push("libcallbacksubtypes_gmp.so","libgmp.so.10");
	return Object.fromEntries(names.sort().map(n=>{
		const id=manifest.files["lib/"+n];assert.match(id?.sha256,/^[0-9a-f]{64}$/u);return [n,id.sha256];
	}));
}
/**
 * Bind every observed binary, library and result to the closed package and require a genuinely moved client.
 *
 * @param trial - Actual pkg-config and CMake downstream executions.
 * @param row - Independent author, caller and package identities.
 * @param selected - Expected library hashes derived from the archive.
 */
export function checkStockSubtype(trial,row,selected)
{
	assert.equal(row.checks,row.profile==="c"?16:13);assert.equal(row.stdout,sha256("callback-subtype-native-ok:"+row.checks+"\n"));
	checkValueTrial(trial,{...row,libraries: Object.keys(selected)},"native callback Subtype",selected);
}
/**
 * Called only after the unmodified public acceptance has installed and executed the package.
 *
 * @param options - Original downstream installation options.
 * @param observed - Receipt of the source-free C or C++ invocation.
 */
export async function captureStockSubtype(options,observed)
{
	const {profile,consumer,handoff,packages}=options;assert.equal(packages.length,1);const [pkg]=packages,[artifact]=pkg.artifacts;
	const root=join(consumer,profile),sdk=join(root,pkg.name+"-"+pkg.version+"-"+profile);
	const caller=await readFile(join(root,"consumer."+profile)),raw=await readFile(join(sdk,"lean-bridge-package.json")),manifest=JSON.parse(raw);
	const component=JSON.parse(await readFile(join(sdk,"share/lean-bridge/component/native-component.json"))).library;
	const selected=subtypeProviders(profile,manifest,component);
	const row={
		profile,archive: artifact,caller: sha256(caller),manifest: sha256(raw)
		, receipt: sha256(await readFile(join(handoff,"package-set-receipt.json")))
		, binding: manifest.bindingIrSha256,runtime: pkg.runtimeIdentity
		, checks: observed.checks,libraries: Object.keys(selected)
		, stdout: sha256("callback-subtype-native-ok:"+observed.checks+"\n")
	};
	assert.equal(row.caller,observed.consumerSha256);
	const trial=await callbackSdkMove(row,await readFile(join(handoff,artifact.path)),caller,{});checkStockSubtype(trial,row,selected);return trial;
}
