/** @file Check both frozen systems HostNull harnesses and test a real exact Cargo registry dependency. */
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {namedCheckedCargo} from "./successor-portable-checked-cargo.mjs";
import {runNativeConsumerBinary} from "./native-consumer-binary.mjs";
const repairedInputs="dcadd06c9c87a29631ce27cbbf5243ebd2143147bccefd1b76b4af3e79f43f2b";
/**
 * The repaired relocation and pkg-config readers changed, but the fixture and public applications did not.
 *
 * @param inputs - Complete original product paths and SHA-256 identities.
 * @param [earlier] - Compare to the separately authenticated pre-repair controls.
 */
export function checkSystemsNullInputs(inputs,earlier=false)
{
	assert.equal(Object.keys(inputs).length,16);assert.equal(sha256(canonicalJson(inputs)),earlier?"b14be3ce65cb8188187845b314f058eef8b80ee954337d8f0403afee1b4794fc":repairedInputs);
}
const boundary=`use host_null_demo as api;
fn main() {
    for value in [None, Some(None), Some(Some(0)), Some(Some(u32::MAX))] {
        assert_eq!(api::nullable_option(&value).unwrap(), value);
        assert_eq!(api::optional_nullable(&value).unwrap(), value);
    }
    println!("distinct:absent,null,0,4294967295");
}
`;
/**
 * Join an independent named Cargo install to the original release and nested-null client.
 *
 * @param row - Result of both stock executions.
 * @param facts - Archive, embedded manifest, caller and Cargo closure from the authenticated upload.
 */
export function checkNamedSystemsNullRust(row,facts)
{
	assert.deepEqual([row.archive,row.inner,row.source,row.bounds,row.registry,row.sourceRemoved],
		[facts.archive,facts.inner,facts.caller,sha256(boundary),facts.registry,true]);
	assert.deepEqual(row.resolution.requested,["host-null-demo=1.0.0"]);assert.equal(row.resolution.source,"registry+https://github.com/rust-lang/crates.io-index");
	assert.equal(row.resolution.selected["host-null-demo-1.0.0"],facts.archive);
	assert.deepEqual(Object.keys(row.executables).sort(),["bounds","consumer"]);
	for(const d of [row.lock,row.manifest,...Object.values(row.resolution.selected),...Object.values(row.executables)])assert.match(d,/^[0-9a-f]{64}$/u);
	assert.deepEqual(row.observations,[false,true].map(relocated=>({relocated,outputs: ["host-null-rust:17\n","distinct:absent,null,0,4294967295\n"]})));
}
/**
 * Compile the unchanged Rust caller and a nested-null boundary caller without any path dependency.
 *
 * @param opts - Original reopened archives, Cargo closure and public source selected by the route verifier.
 */
export async function namedSystemsNullRust(opts)
{
	const {handoff,receipt,dep,vendor,data,source}=opts,pkg=receipt.packages.find(p=>p.target==="cargo");
	assert.equal(pkg.name,"host-null-demo");const root=await mkdtemp(join(tmpdir(),"lb-host-null-registry-")),caller=source("rust");
	const check=(a,b)=>{
		assert.deepEqual([a.stderr,b.stderr,a.stdout,b.stdout],["","","host-null-rust:17\n","distinct:absent,null,0,4294967295\n"]);return [a.stdout,b.stdout];
	};
	try
	{
		const trace=await namedCheckedCargo({root,handoff,pkg,source: caller,bounds: Buffer.from(boundary),env: process.env,deps: {record: vendor,path: join(dep,vendor.archive)},check,runInstalled: runNativeConsumerBinary});
		checkNamedSystemsNullRust(trace,{...data.rust,caller: sha256(caller),registry: vendor.sha256});return trace;
	}
	finally
	{await rm(root,{recursive: true});}
}
