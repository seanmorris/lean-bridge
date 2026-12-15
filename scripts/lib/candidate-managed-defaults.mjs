/** @file Prepared-package contract for default values. Omission, explicit none, explicit unit and invalid host null are different inputs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const managedDefaultHosts={java: {target: "maven",ext: "java"},kotlin: {target: "maven",ext: "kt"},dotnet: {target: "nuget",ext: "cs"}};
export const managedDefaultPins={sources: "00556a0ca8a61c287b40493e6c1fb5b2ca62b17a3942ea3d733e1d0f501e1cff",review: "354a10f1a218add83d620d1e747c79c9ddaa580d6ff988f58f87c1716d3bce48",trees: {ordinary: "33dbdbdbcb0084d30cae224119953f43091d5688841695e98b9f93e25a0beef4",reviewed: "aa995919a0466fdb29ac44cbc790558535e45b082d08372e21edd54681095da5"}};
export const defaultTargets={maven: {name: "org.leanbridge:optionalparameters",version: "1.0.0"},nuget: {name: "OptionalParameters.Api",version: "1.0.0"}};
export const defaultValues={word: {kind: "integer",value: "7"},natural: {kind: "integer",value: "184467440737095516160"},text: {kind: "string",value: "Lean\nBridge"},character: {kind: "char",value: "λ"},maybe: {kind: "option-none"},present: {kind: "option-some",value: {kind: "integer",value: "9"}},unitValue: {kind: "unit"}};
const output="184467440737095516160\n"+((1n<<160n)+1n)+"\n7\n",hash=v=>sha256(canonicalJson(v));
/**
 * Check the observed default-argument behavior for a managed host.
 *
 * @param host - Downstream language or runtime profile.
 * @param observations - Captured public client results.
 */
export function checkManagedDefaultOutputs(host,observations)
{
	assert.ok(Object.hasOwn(managedDefaultHosts,host));const ok="optional-parameter-"+host+":21\n";
	assert.deepEqual(observations,[[ok,ok],[output,output]]);return 21;
}
/**
 * Locate the rejected call sites in compiler diagnostics.
 *
 * @param profile - Selected host and toolchain profile.
 * @param source - Original source or archive input.
 * @param diagnostic - Compiler diagnostic emitted for a forbidden operation.
 * @param pattern - Required pattern in the reported diagnostic.
 */
export function rejectedDefaultSites(profile,source,diagnostic,pattern)
{
	const wanted=source.toString().split(/\r?\n/u).flatMap((s,i)=>/\bApi\.\w+\(null\)/u.test(s)?[i+1]:[]);assert.equal(wanted.length,2);
	const ext=managedDefaultHosts[profile].ext,re=new RegExp("\\."+ext+"(?:\\((\\d+),\\s*\\d+\\)|:(\\d+)(?::\\d+)?)","iu");
	const rows=new Set();for(const line of diagnostic.split(/\r?\n/u))
	{const found=line.match(re);if(found&&pattern.test(line))rows.add(Number(found[1]??found[2]));}
	assert.deepEqual([...rows].sort((a,b)=>a-b),wanted,"compiler must reject both distinct invalid source lines");return wanted;
}
/**
 * Verify the selected default argument and public binding.
 *
 * @param ir - Public binding IR for this author route.
 * @param binder - Parameter selected for default argument handling.
 */
export function checkDefaultSites(ir,binder)
{
	assert.ok(["arg0","value0"].includes(binder));
	const entries=ir.declarations.map(d=>{
		const k=d.source.declaration;assert.ok(k.startsWith("Defaults."));const key=k.slice("Defaults.".length);
		assert.equal(d.parameters.length,1);const p=d.parameters[0];assert.equal(p.name,binder);assert.equal(p.optional,true);
		assert.deepEqual(p.type,d.result.type);return [key,p.default];
	});
	assert.equal(entries.length,7);assert.deepEqual(Object.fromEntries(entries),defaultValues);return hash(Object.fromEntries(entries));
}
/**
 * Read the managed defaults inputs for the selected product.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function managedDefaultInputs(cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},client={},invalid={},bounds={},f="tests/fixtures/onboarding/optional-parameters",files=["Defaults.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"];
	const get=async p=>{const b=git("show",product+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	assert.deepEqual(git("ls-tree","-r","--name-only","HEAD","--",f).toString().trim().split("\n"),files.map(x=>f+"/"+x));
	for(const p of [...files.map(x=>f+"/"+x),"tests/optional-parameter-managed-installed.test.mjs",...["optional-parameter-fixture","optional-parameter-ir","optional-parameter-packages","optional-parameter-managed-report","optional-parameter-installed-contract","type-corpus-reviewed-ir","fin-container-edge-jvm-closure","fin-container-edge-dotnet-closure","jvm-maven-installed"].map(n=>"tests/helpers/"+n+".mjs"),"tests/fixtures/type-corpus/cases.mjs","tests/fixtures/jvm-sync-io/settings.xml","tests/fixtures/jvm-sync-io/prerequisites.xml"])await get(p);
	for(const [h,{ext}] of Object.entries(managedDefaultHosts))
	{
		const key="tests/fixtures/optional-parameter-consumers/"+h;client[h]=await get(key+"."+ext);invalid[h]=await get(key+"-invalid."+ext);
		bounds[h]=await readFile(new URL("../../tests/fixtures/candidate-managed-defaults/bounds."+ext,import.meta.url));sources["verifier:bounds."+ext]=sha256(bounds[h]);
	}
	const {optionalParameterReview}=await load("tests/helpers/optional-parameter-fixture.mjs"),review=optionalParameterReview();checkDefaultSites(review,"value0");
	assert.equal(hash(sources),managedDefaultPins.sources);assert.equal(hash(review),managedDefaultPins.review);
	return {load,sources,review,client,invalid,bounds};
}
