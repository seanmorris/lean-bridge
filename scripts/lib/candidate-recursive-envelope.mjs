/** @file The recursive field lane uses the 18-export native stress author and its separately authored IR. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {recursiveFieldSites} from "./candidate-portable-recursive-field.mjs";

const fixture="tests/fixtures/onboarding/npm-recursive/",apps="tests/fixtures/structured-types/";
export const envelopeHosts={dotnet: {target: "nuget",app: "recursive-dotnet-installed.cs",bound: "Boundary.cs"}
	, "php-native": {target: "php-native",app: "recursive-php-installed.php",bound: "boundary.php"}};
export const envelopeTargets={nuget: {name: "Lean.Recursive",version: "1.0.0"},"php-native": {name: "lean-bridge/recursive",version: "1.0.0"}};
export const envelopePins={
	sources: "76b45e6024180231a61651c9bcab98251cfaee5c127cc7135ba918827f25667b"
	, review: "4a8ffb84aedf7343141afa6ad07ca7e2e7aa004611e49b205c88d1e35eb63511"
	, repairedSources: "aa92649ac3c02163a02c9f7a9ee1c64f2cb483836361ed805f56e93b297ba9c0"
	, trees: {"ordinary-source": "a0e926dcea6e973d7dccfb30f26e2f89aa5e79a9ac3bc26ace0d85a6edc7ff2a","reviewed-ir": "8e64ec41d35d05f8435b378d92c3da902eda531c39b89659d264cba348b8afe5"}};
export const envelopeSite=[{shape: "recursive",member: "tree",position: "field",record: "lean:Recursive.Envelope",declaration: "lean:Recursive.envelope"}];
export const envelopeBoundary="envelope/empty=0\nenvelope/nested=12\nenvelope/cycle=rejected\nenvelope/recovered=0\n";
const routes=["ordinary-source","reviewed-ir"];
/**
 * Check the recursive Envelope declaration and operations.
 *
 * @param ir - Public binding IR for this author route.
 */
export function checkEnvelope(ir)
{
	assert.equal(ir.declarations.length,18);const sites=recursiveFieldSites(ir);assert.deepEqual(sites,envelopeSite);
	assert.equal(ir.declarations.find(d=>d.id===sites[0].declaration).source.declaration,"Recursive.envelope");return sites;
}
/**
 * Match the emitted Envelope model to the selected author route.
 *
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function envelopeModel(model,route)
{
	const sites=checkEnvelope(model.bindingIr);
	assert.ok(routes.includes(route));assert.deepEqual([model.schemaVersion,model.profile,model.pointerBits],[route==="reviewed-ir"?5:4,"native-library-v1",64]);
	const matches=model.exports.filter(e=>e.bindingId===sites[0].declaration);assert.equal(matches.length,1);assert.equal(matches[0].name,"Recursive.envelope");
	const entries=model.copiedGraph.exports.filter(e=>e.bindingId===sites[0].declaration);assert.equal(entries.length,1);
	const record={kind: "named",id: sites[0].record};assert.deepEqual(entries[0].parameters,[record]);assert.deepEqual(entries[0].result,record);
	assert.equal(matches[0].symbol,entries[0].symbol+"_lean");return {sites,symbol: matches[0].symbol};
}
/**
 * Read the client program for a specific language and author route.
 *
 * @param profile - Selected host and toolchain profile.
 * @param bytes - Original archive or receipt bytes.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function envelopeCaller(profile,bytes,route)
{
	assert.ok(routes.includes(route));assert.ok(Object.hasOwn(envelopeHosts,profile));const source=bytes.toString();
	const [needle,replacement]=profile==="dotnet"?["WIDE_ARGUMENTS",Array.from({length: 255},(_,i)=>i).join(", ")]
		:["json_decode(file_get_contents(__DIR__ . '/request.json'), true, 512, JSON_THROW_ON_ERROR)","['path' => '"+route+"']"];
	assert.equal(source.split(needle).length,2);return Buffer.from(source.replace(needle,replacement));
}
/**
 * Collect the original Envelope project and application identities.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function envelopeInputs(cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},client={},bounds={};
	const frozen=async p=>{const bytes=git("show","HEAD:"+p);assert.deepEqual(bytes,await readFile(join(cwd,p)));sources[p]=sha256(bytes);return bytes;};
	for(const name of ["Recursive.lean","lakefile.toml","lean-toolchain"])await frozen(fixture+name);
	for(const name of [
		"recursive-fixture"
		, "native-recursive-transport"
		, "native-recursive-reviewed"
		, "dotnet-graph-packages"
		, "php-graph-packages"
		, "copied-fixture-install"

		, "fin-container-edge-dotnet-closure"
		, "fin-container-edge-php-closure"
		, "fin-container-edge-closure"
		, "closed-package-zip"
		, "brick-math"])await frozen("tests/helpers/"+name+".mjs");
	const {nativeRecursiveSource}=await load("tests/helpers/native-recursive-transport.mjs"),{nativeRecursiveReviewedIr}=await load("tests/helpers/native-recursive-reviewed.mjs");
	const lean=await nativeRecursiveSource();sources["author:Recursive.lean"]=sha256(lean);
	for(const [h,{app,bound}] of Object.entries(envelopeHosts))
	{
		client[h]=await frozen(apps+app);bounds[h]=await readFile(new URL("../../tests/fixtures/candidate-recursive-envelope/"+bound,import.meta.url));
		sources["verifier:"+bound]=sha256(bounds[h]);
		for(const route of routes)sources[route+":"+app]=sha256(envelopeCaller(h,client[h],route));
	}
	if(product===workshopPackageProduct)
	{
		const helper="tests/helpers/copied-fixture-install.mjs",flags="tests/helpers/pkg-config-arguments.mjs";
		assert.equal(sources[helper],"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707");
		const bytes=git("show",product+":"+flags);assert.deepEqual(bytes,await readFile(join(cwd,flags)));
		assert.equal(sha256(bytes),"ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0");
		// Only the shared install helper's C/C++/WIT pkg-config handling changed.
		assert.equal(sha256(canonicalJson({...sources,[helper]: "d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5"})),envelopePins.sources);
	}
	return {load,sources,client,bounds,review: nativeRecursiveReviewedIr()};
}
/**
 * Stage the Envelope project for the requested publication targets.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 * @param targets - Package targets selected for this project.
 */
export async function configureEnvelope(cwd,root,route,review,targets)
{
	assert.ok(routes.includes(route));const reviewed=route==="reviewed-ir";await mkdir(root);
	const {nativeRecursiveSource}=await import(pathToFileURL(join(cwd,"tests/helpers/native-recursive-transport.mjs")));
	const cfg={schemaVersion: 1,modules: ["Recursive"],...reviewed?{}:{exports: review.declarations.map(x=>x.source.declaration)},targets};
	for(const [name,bytes] of [
		["Recursive.lean",await nativeRecursiveSource()]
		, ["lean-toolchain",await readFile(join(cwd,fixture,"lean-toolchain"))]
		, ["lakefile.toml",await readFile(join(cwd,fixture,"lakefile.toml"))]
		, ["lean-bridge.exports.json",canonicalJson(cfg)]
		, ...reviewed?[["api.binding-ir.json",canonicalJson(review)]]:[]])await writeFile(join(root,name),bytes,{flag: "wx"});
	return cfg;
}
/**
 * Compare the outputs of both isolated Envelope applications.
 *
 * @param profile - Selected host and toolchain profile.
 * @param outputs - Results produced by the installed applications.
 */
export function envelopePair(profile,outputs)
{
	assert.ok(Object.hasOwn(envelopeHosts,profile));assert.equal(outputs.length,2);
	for(const o of outputs)
	{assert.equal(o.length,2);assert.equal(o[0],o[1]);}
	assert.equal(outputs[1][0],envelopeBoundary);const original=outputs[0][0];
	if(profile==="dotnet")
	{assert.equal(original,"recursive-dotnet-installed:685:256\n");return 685;}
	const {checks,rejections,exports,actualPhpBits,hostVersion,compiledLean,installedPackage,nativeLibraries}=JSON.parse(original);
	assert.deepEqual([checks,rejections,exports,actualPhpBits,compiledLean,installedPackage],[1457,35,18,64,true,true]);assert.match(hostVersion,/^8\.3\.\d+$/u);
	const components=Object.keys(nativeLibraries).filter(p=>/^libcomponent_[a-f0-9]{20}\.so$/u.test(p));assert.equal(components.length,1);
	assert.deepEqual(Object.keys(nativeLibraries).sort(),[...components,"liblean_bridge_native.so","libleanshared.so","librecursive.so"].sort());
	for(const h of Object.values(nativeLibraries))assert.match(h,/^[a-f0-9]{64}$/u);return checks;
}
/**
 * Recover the observed public Envelope results for the selected host.
 *
 * @param profile - Selected host and toolchain profile.
 * @param c - Recorded application or producer evidence.
 */
export function envelopeObserved(profile,c)
{
	assert.deepEqual(c.observations.map(x=>x.id),["original","boundary"]);assert.match(c.archive,/^[a-f0-9]{64}$/u);
	const callers=c.observations.map(x=>x.source);for(const h of callers)assert.match(h,/^[a-f0-9]{64}$/u);assert.notEqual(...callers);
	const outputs=c.observations.map(x=>{
		if(profile==="dotnet")return [x.original,x.relocated];
		assert.equal(profile,"php-native");return [x.cold,x.relocated].map(y=>{assert.deepEqual(Object.keys(y).sort(),["strict","weak"]);assert.equal(y.strict,y.weak);return y.weak;});
	});
	return {archive: c.archive,callers,checks: envelopePair(profile,outputs),outputs};
}
