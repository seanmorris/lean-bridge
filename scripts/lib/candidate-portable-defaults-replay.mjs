/** @file Reconstruct all seven public default signatures from the files actually shipped to each language. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {portableDefaultHosts as hosts,portableDefaultOutput,portableDefaultTrees,rustDefaultErrors} from "./candidate-portable-defaults.mjs";
import {portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";
import {portableDependentArchive} from "./candidate-portable-dependent-replay.mjs";
import {checkOptionalParameterNativeComponentRecords} from "../../tests/helpers/optional-parameter-packages.mjs";
const hash=v=>sha256(canonicalJson(v)),names=["word","natural","text","character","maybe","present","unit_value"];
const types={python: ["int","int","str","str","Option[int]","Option[int]","None"],rust: ["u32","BigUint","String","char","Option<u32>","Option<u32>","()"]};
const literals={python: ["7","184467440737095516160",'"Lean\\nBridge"','"λ"',"None","Some(9)","None"]
	, ruby: ["7","184467440737095516160",'"Lean\\nBridge"','"λ"',"nil","Some.new(9)","UNIT"]
	, rust: ["7",'&$crate::BigUint::parse_bytes(b"184467440737095516160", 10).unwrap()','"Lean\\nBridge"',"'\\u{3bb}'","&None","&Some(9)","()"]};
/**
 * Select the optional argument forms for this host and route.
 *
 * @param h - Downstream host under test.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function defaultApiForms(h,route)
{
	assert.ok(Object.hasOwn(hosts,h));assert.ok(Object.hasOwn(portableDefaultTrees,route));
	const binder=route==="ordinary-source"?"arg0":"value0";
	return names.map((n,i)=>{
		const value=literals[h][i];
		if(h==="python")return "def "+n+"("+binder+": "+types.python[i]+" = "+value+") -> "+types.python[i]+":";
		if(h==="ruby")return "def "+n+"(arg0 = "+value+")";
		return "#[macro_export]\nmacro_rules! "+n+" {\n    () => { $crate::"+n+"("+value+") };\n}";
	});
}
/**
 * Check the generated interface for each supported call form.
 *
 * @param h - Downstream host under test.
 * @param text - Public interface text from the installed package.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkDefaultApi(h,text,route)
{
	const forms=defaultApiForms(h,route);for(const [i,form] of forms.entries())
	{
		assert.equal(text.split(form).length,2,h+" omitted-argument API: "+names[i]);
		if(h==="rust")
		{
			const n=names[i],signatures=text.split("\n").filter(l=>l.startsWith("pub fn "+n+"("));assert.equal(signatures.length,1,n);
			const input=["u32","&BigUint","&str","char","&Option<u32>","&Option<u32>","()"][i];
			const [signature]=signatures;assert.ok(["arg0","value0"].some(b=>signature==="pub fn "+n+"("+b+": "+input+") -> Result<"+types.rust[i]+", Error> {"),signature);
		}
	}return hash(forms);
}
/**
 * Verify default values and forbidden calls against the deployed SDK.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Producer record for the selected release.
 * @param facts - Expected package metadata and hashes.
 * @param sources - Source identities for the downstream application.
 * @param invalid - Caller source containing the expected invalid operations.
 */
export function portableDefaultsTrial(t,route,pass,release,facts,sources,invalid)
{
	const bounds={},pinned={},api={};for(const [h,v] of Object.entries(hosts))
	{bounds[h]=sources["verifier:bounds."+v.ext];pinned[h]={...v,source: sources["tests/fixtures/optional-parameter-consumers/"+h+"."+v.ext]};api[h]=hash(defaultApiForms(h,route));}
	const row=t.clients.rust[0].probes;assert.deepEqual([row.source,row.exit],[sha256(invalid),101]);assert.equal(row.source,sources["tests/fixtures/optional-parameter-consumers/rust-invalid.rs"]);assert.deepEqual(row.lines,rustDefaultErrors(invalid,row.errors));
	return portableDirectFinTrial(t,route,pass,release,facts,{hosts: pinned,trees: portableDefaultTrees,bounds,api,output: portableDefaultOutput,success: h=>"optional-parameter-"+h});
}
/**
 * Inspect the portable defaults archive and its downstream dependencies.
 *
 * @param dir - Working directory for the selected host.
 * @param receipt - Authenticated package receipt.
 * @param modelBytes - Original serialized binding model.
 * @param vendor - Vendored dependencies for the offline consumer.
 * @param registry - Local package registry for the independent installation.
 * @param dependency - Required downstream dependency for the application.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param component - Published component package.
 */
export function portableDefaultsArchive(dir,receipt,modelBytes,vendor,registry,dependency,route,component)
{
	return portableDependentArchive(dir,receipt,modelBytes,vendor,registry,dependency,{
		hosts
		, name: "optionalparameters"
		, module: "lean_defaults"
		, library: "libdefaults.so"
		, paths: {python: "lean_defaults/__init__.pyi",ruby: "lib/lean_bridge/defaults.rb",rust: "src/lib.rs"}
		, checkApi: (h,s)=>checkDefaultApi(h,s,route)
		, checkComponent: async(read,pre)=>assert.deepEqual(await checkOptionalParameterNativeComponentRecords(read,pre),component)});
}
