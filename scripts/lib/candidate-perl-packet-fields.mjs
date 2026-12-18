/** @file Frozen Perl callers, independent IR, and public result checks for the five missing packet fields. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join,dirname} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {containerMemberContract} from "./candidate-native-container-fields.mjs";
import {variantPacketFields} from "./candidate-variant-packet-fields.mjs";
import {inspectFieldPositions} from "./candidate-npm-field-positions.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {primitiveFields} from "../../tests/helpers/record-fixture.mjs";

export const perlPacketPins={
	compounds: {
		review: "5cfc48f125066df442d39c3a1d5b66886f704b2db9cf9a7544c0b63769827325"
		, sources: "728186d6ff1ac56d725215215ebfaa72d8116217131e0919b767a4b45a0fddca"
		, trees: {"ordinary-source": "41169a9f5b2d213f89f8a7ee7c990a23c798247675585eb37b94f6890a4d4e34","reviewed-ir": "4bbbdf20a1bd653b93a77913577090ee1df1eb113d9fcc211f3abbf6c59aec68"}}
	, aliases: {
		review: "46ba3e04e7c2bad9a455d2c7e7ade04cf05b9bfa3f2bfcde511ca523af297563"
		, sources: "fe79e0968f6b72bf916d7f57823781aa2400b86e705fe39b722212beb88a4738"
		, trees: {"ordinary-source": "874799daa0fc5c684684822d5804687543c8ef173514c4789d440140620f71a7","reviewed-ir": "c161b1d125bd7ed22be0e2b888c6a00b9a72d2387aaf69051b6da656f8175cb2"}}
	, variants: {
		review: "21cba6e0f721d83261c4b21eb7cde9f9e476789dd6c3dad4adf7bd29b72c1069"
		, sources: "b066933424ba6fc6fdd9c0fa9b1a51ebf27cafb9fa831138793ab140d334bc43"
		, trees: {"ordinary-source": "17a4c6aad6f07e9cfed54d1493a87d31988508273ecc9fdf2e16c4fa800bb8a6","reviewed-ir": "0b1575e0200c1547426a7ae5395478dcc03b2e91024e4ba3540a3eafe859f7ec"}}};

const suites={
	compounds: {
		module: "Compounds"
		, fixture: "npm-compounds"
		, helper: "compound-source-fixture"
		, prefix: "compound"
		, checks: 78980
		, output: "packet-result:Ok,Err;tuple:0->1,max->0;invalid-result/tuple:rejected;recovered:42\n"}
	, aliases: {
		module: "Aliases"
		, fixture: "native-aliases"
		, helper: "native-alias-fixture"
		, prefix: "nativeAlias"
		, checks: 11732
		, output: "packet-count:0->1,max->0;invalid:rejected;recovered:42\n"}
	, variants: {
		module: "Variants"
		, fixture: "native-variants"
		, helper: "c-variant-fixture"
		, prefix: "cVariant"
		, checks: 53680
		, output: "packet-events:0,1,3;current:4294967295;invalid-current/events:rejected;recovered:42\n"}
};
/**
 * Select the Packet family and expected CPAN inputs.
 *
 * @param suite - Selected application or signature suite.
 */
export function perlPacketSpec(suite){assert.ok(Object.hasOwn(suites,suite));return suites[suite];}
/**
 * Identify the public Packet fields and operations.
 *
 * @param suite - Selected application or signature suite.
 * @param ir - Public binding IR for this author route.
 */
export function perlPacketSites(suite,ir)
{
	perlPacketSpec(suite);
	if(suite==="aliases")return [containerMemberContract(ir,suite)];
	if(suite==="variants")return variantPacketFields(ir);
	const sites=inspectFieldPositions("compounds",ir).filter(s=>s.shape==="tuple"||s.shape==="result");
	assert.deepEqual(sites.map(s=>[s.shape,s.field]).sort(),[["result","nested"],["tuple","products"]]);
	return sites.map(s=>({shape: s.shape,position: "field",declaration: "lean:Compounds."+s.method,record: s.record,member: s.field}));
}
/**
 * Read the original Packet producer and client inputs.
 *
 * @param cwd - Working directory of the source checkout.
 * @param suite - Selected application or signature suite.
 * @param product - Immutable product revision under test.
 */
export async function perlPacketInputs(cwd,suite,product=corpusCandidate)
{
	const s=perlPacketSpec(suite),short={compounds: "compound",aliases: "alias",variants: "variant"}[suite];
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},files={},frozen=async p=>{const b=git("show","HEAD:"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	const folder="tests/fixtures/onboarding/"+s.fixture+"/",consumer="tests/fixtures/"+short+"-consumers/";
	const paths=git("ls-tree","-r","--name-only","HEAD","--",folder).toString().trim().split("\n");assert.equal(paths.length,5);
	for(const p of paths)
	{assert.ok(p.startsWith(folder));files[p.slice(folder.length)]=await frozen(p);}
	const modules=[s.module];if(suite==="variants")
	{files["Variants/Extra.lean"]=await frozen(consumer+"Extra.lean");modules.push("Variants.Extra");}
	for(const f of [s.helper,"perl-"+short+"-install","checked-record-perl-install","copied-fixture-install","perl-relocated-consumer","package-set"])await frozen("tests/helpers/"+f+".mjs");
	if(product===workshopPackageProduct)await frozen("tests/helpers/pkg-config-arguments.mjs");
	await frozen("tests/perl-"+suite+".test.mjs");
	const client={perl: await frozen(consumer+"perl.pl")},bounds={perl: await readFile(new URL("../../tests/fixtures/candidate-perl-packet-fields/"+suite+".pl",import.meta.url))};
	sources["verifier:"+suite+".pl"]=sha256(bounds.perl);
	const fixture=await load("tests/helpers/"+s.helper+".mjs"),review=fixture[s.prefix+"ReviewedIr"](),raw=fixture[s.prefix+"Signatures"];
	const names=(typeof raw==="function"?raw():raw).map(x=>x.name);assert.deepEqual([...names].sort(),review.declarations.map(x=>x.source.declaration).sort());
	const settings={cpan: {module: "LeanBridge::"+s.module,version: "1.000"}};
	/**
	 * Stage the public Packet project from source or from the reviewed binding.
	 *
	 * @param root - Destination for this clean build.
	 * @param route - Selected author route.
	 */
	async function configure(root,route)
	{
		assert.ok(["ordinary-source","reviewed-ir"].includes(route));const reviewed=route==="reviewed-ir";await mkdir(root);
		const cfg={schemaVersion: 1,modules,targets: settings,...reviewed?{}:{exports: names}};
		for(const [p,b] of Object.entries({...files,"lean-bridge.exports.json": canonicalJson(cfg),...reviewed?{"reviewed.binding-ir.json": canonicalJson(review)}:{}}))
		{
			await mkdir(dirname(join(root,p)),{recursive: true});await writeFile(join(root,p),b,{flag: "wx"});
		}
		return cfg;
	}
	return {sources,load,client,bounds,review,configure,settings,sites: perlPacketSites(suite,review)};
}
/**
 * Include ABI and loaded path identities; only two locally compiled XS digests may vary between independent builds.
 *
 * @param suite - Selected application or signature suite.
 * @param configuration - Interpreter and ABI configuration.
 * @param mode - Installation or execution mode under test.
 * @param result - Result from the installed client.
 * @param output - Captured output of the downstream process.
 */
export function perlPacketObservation(suite,configuration,mode,result,output)
{
	const s=perlPacketSpec(suite);assert.ok(perlProofConfigs.includes(configuration));assert.ok(["prebuilt-only","build-xs"].includes(mode));
	const [version,threads]=configuration.split("-");
	assert.deepEqual([result.checks,result.perl,result.threaded,result.word_bits,output],[s.checks,"v"+version,threads==="threaded",64,s.output]);
	const variant=suite==="variants",primitiveNames=result.primitives.map(p=>variant?p:p.name);
	assert.deepEqual(primitiveNames,Object.values(primitiveFields));
	if(variant)assert.deepEqual([result.calls,result.rejected],[4226,116]);
	else for(const p of result.primitives)assert.ok(Number.isInteger(p.checks)&&p.checks>0&&Number.isInteger(p.rejected_cases)&&p.rejected_cases>0);
	const api=result.api,arch=api.split("/")[0];assert.match(arch,/^[a-z0-9][\w.-]*$/u);assert.equal(api,arch+"/LeanBridge/"+s.module+".pm");
	const library=result.native_libraries,files=Object.keys(library),component=files.filter(k=>k.startsWith(arch+"/LeanBridge/"+s.module+"/native/libcomponent_"));
	assert.equal(component.length,1);assert.match(component[0].split("/").at(-1),/^libcomponent_[a-f0-9]{20}\.so$/u);
	const xs=[arch+"/auto/LeanBridge/"+s.module+"/"+s.module+".so",arch+"/auto/LeanBridge/Runtime/Runtime.so"];
	assert.deepEqual(files.sort(),[...xs,component[0],arch+"/LeanBridge/Runtime/native/liblean_bridge_native.so",arch+"/LeanBridge/Runtime/native/libleanshared.so"].sort());
	for(const h of Object.values(library))assert.match(h,/^[a-f0-9]{64}$/u);
	return {...result,native_libraries: Object.fromEntries(files.map(k=>[k,mode==="build-xs"&&xs.includes(k)?"built-xs":library[k]])),boundary: output};
}
