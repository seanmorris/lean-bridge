/** @file Preserve the original Journal author selection and capture real cache-disabled native IO builds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertRepairedDialsSources} from "./repaired-managed-dials-build.mjs";
import {rustJournalRoutes} from "./rust-journal-original.mjs";
import {checkJournalSites,journalCratePair,rustJournalReview} from "./rust-journal-contract.mjs";
const hash=v=>sha256(canonicalJson(v)),base="tests/fixtures/native-sync-io/",projectFiles=["Journal.lean","lakefile.toml","lean-toolchain","lean-bridge.exports.json"];
export const rustJournalSourceFiles=[...projectFiles.map(n=>base+n),"tests/fixtures/native-sync-io-clients/consumer.rs","tests/helpers/native-sync-handoffs.mjs","tests/helpers/native-effect-packages.mjs","tests/helpers/native-effect-consumers.mjs","tests/helpers/package-set.mjs","tests/helpers/rust-task-install.mjs","src/build/canonical-build.mjs","src/release/package-set-receipt.mjs","src/release/rust-task-package.mjs","src/backends/rust/sync-component.lock","package-lock.json"];
export const rustJournalPins={
	controlSources: "a4433195496d6da0e25218ed1c39b95c29daccfa679afa31291a5d49edb7db27"
	, sources: "a60e1482a3833bfe59da2bbe3584c6b26f099e32a9491e622e1572fb7e0e4a9d"
	, config: "80768ae1ed06e0d010635701b25da2d6b1a1abac3f4595386b2941c57845c7cf"
	, configurationSource: "ad203c239d3892c922442ca57c5f55a2ba61f1d5feb51b3cd1ae3b81ff66f588"
	, "ordinary-source": {tree: "5622e17de5d82ffc1f473141f213b202ae99839cc04b5d511abfe141be990c62",snapshot: "d4f3b27828e5c55faad0a7fbc08864fb9393b863d3f9a9f79a881340a44fd113",receipt: "7e5dc642f37055d3c38c5f8d79b0cf0c8fd48fbbc727a826ac249a1b4d455164",elaboration: "9583961931cf90cfbd654618d00c4434f1e662df469462b028b436e6164cb453",component: "f977cd4fc538f507b2dbdfb096bc73eb458ccbd455473ac86f70fb90b817e3a2"}
	, "reviewed-ir": {tree: "4b4814aa352c9e9247241512e918d41d6aa86d402d04218523217cce442021c0",snapshot: "78fd50b45935197fab78dbb827d7cc5157f93c4a953475b669cb5ded7139112b",receipt: "2c7638e901707dfdabebde1befefed03019a104ba8f9470eab9f9375d34a8373",elaboration: "8be29e4f957a4434d60638b4a0fb28d3404d765dea67826d1ec7269e4c3475ae",component: "116de24655d58574a28ceb6526b039edd78f460f0b48817f032f5ec410854cfa"}
};
/**
 * Prepare byte-for-byte original source roots; use the review from the authenticated old crate.
 *
 * @param cwd - Immutable source checkout.
 * @param revision - Original control or repaired compiler.
 */
export async function repairedRustJournalInputs(cwd,revision=product)
{
	assert.ok([product,corpusCandidate].includes(revision));assert.equal(await realpath(process.cwd()),await realpath(cwd));const git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),revision);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const sources={},files={};
	for(const p of rustJournalSourceFiles)
	{const b=await readFile(join(cwd,p));assert.deepEqual(b,git("show",revision+":"+p));sources[p]=sha256(b);if(p.startsWith(base))files[p.slice(base.length)]=b;}
	if(revision===product)
	{assertRepairedDialsSources(sources,rustJournalPins.controlSources);assert.equal(hash(sources),rustJournalPins.sources);}else assert.equal(hash(sources),rustJournalPins.controlSources);
	const raw=await readFile(new URL("../../tests/fixtures/candidate-rust-journal/Journal.binding-ir.json",import.meta.url)),review=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(review));assert.equal(sha256(raw),rustJournalReview);checkJournalSites(review);const boundary=await readFile(new URL("../../tests/fixtures/candidate-rust-journal/observations.rs",import.meta.url));sources["verifier:observations.rs"]=sha256(boundary);const client=await readFile(join(cwd,"tests/fixtures/native-sync-io-clients/consumer.rs")),load=p=>import(pathToFileURL(join(cwd,p)));
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs"),configuration=JSON.parse(files["lean-bridge.exports.json"]);assert.equal(hash(configuration),rustJournalPins.config);assert.equal(sha256(files["lean-bridge.exports.json"]),rustJournalPins.configurationSource);
	const prepare=async route=>{
		assert.ok(rustJournalRoutes.includes(route));const pin=rustJournalPins[route],directory=await mkdtemp(join(tmpdir(),"lb-rust-journal-source-")),projectRoot=join(directory,"source");try
		{
			await mkdir(projectRoot);for(const [n,b] of Object.entries(files))await writeFile(join(projectRoot,n),b,{flag: "wx"});if(route==="reviewed-ir")await writeFile(join(projectRoot,"journal.binding-ir.json"),raw,{flag: "wx"});assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);const lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(lakeSnapshot.sha256,pin.snapshot);return {directory,projectRoot,configuration,configurationSource: rustJournalPins.configurationSource,lakeSnapshot};
		}catch(e)
		{await rm(directory,{recursive: true});throw e;}
	};return {sources,review,client,boundary,prepare,load};
}
/**
 * Forward the actual captured Lake snapshot with compiler caches disabled.
 *
 * @param prepared - Actual source and snapshot capture.
 * @param route - Independently selected author route.
 * @param outputRoot - Fresh compiler output directory.
 */
export function rustJournalBuildOptions(prepared,route,outputRoot)
{
	assert.ok(rustJournalRoutes.includes(route));assert.equal(prepared.lakeSnapshot?.sha256,rustJournalPins[route].snapshot);return {projectRoot: prepared.projectRoot,outputRoot,targets: ["cargo"],lakeSnapshot: prepared.lakeSnapshot,cache: {policy: "off",directory: null}};
}
/**
 * Check exact original package bytes, every compiler file and independent source/output roots.
 *
 * @param c - Actual compiler invocation capture.
 * @param d - Files read from that invocation.
 * @param roots - Previously observed source/output identities.
 */
export function checkRustJournalCapture(c,d,roots)
{
	const {route,pass}=c;assert.ok(rustJournalRoutes.includes(route)&&["first","second"].includes(pass));const pin=rustJournalPins[route],{configuration,configurationSource,manifest,receipt,ir,elaboration: ev}=d,{component: p,provider}=journalCratePair(receipt.packages),binding=hashBindingIr(ir),review=route==="reviewed-ir"?rustJournalReview:null;checkJournalSites(ir);
	assert.deepEqual([hash(configuration),configurationSource,hash(receipt),hash(ir),hash(ev),p.artifacts[0].sha256,provider.artifacts[0].sha256],[rustJournalPins.config,rustJournalPins.configurationSource,pin.receipt,rustJournalReview,pin.elaboration,pin.component,"0ec97ce75946eb464b7ec5a3cebe0cc2f54904839a50de85cb4c124212696573"]);
	assert.deepEqual(manifest,{schemaVersion: 1,profile: p.profile,component: ir.component,packages: receipt.packages,configurationSha256: rustJournalPins.config,nativeRuntimeIdentity: p.runtimeIdentity,bindingIrSha256: binding,...review?{reviewedBindingIrSha256: binding}:{}});assert.deepEqual([receipt.source,receipt.component,receipt.profiles],[{treeSha256: pin.tree},ir.component,[{id: p.profile,bindingIrSha256: binding,runtimeIdentity: p.runtimeIdentity}]]);
	assert.deepEqual([ev.sourceTreeSha256,ev.configurationSha256,ev.reviewedSourceSha256,ev.lake.snapshotSha256,ev.lake.resolution.snapshotSha256],[pin.tree,rustJournalPins.config,review,pin.snapshot,pin.snapshot]);assert.equal(hash(ev.lake.resolution),ev.lake.resolutionSha256);assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],[true,[],[],[]]);
	const archives=Object.fromEntries(receipt.packages.map(p=>[p.role,p.artifacts[0]]));assert.deepEqual(c,{product,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["cargo"],tree: pin.tree,snapshot: pin.snapshot,review,config: rustJournalPins.config,configurationSource,manifest: hash(manifest),binding,receipt: pin.receipt,elaboration: pin.elaboration,archives});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused Rust Journal compiler root");roots.add(id);}
}
/**
 * Read the real compiler return and source/output files before deleting their private directories.
 *
 * @param options - Actual immutable compiler invocation.
 * @param built - Its actual return value.
 * @param data - Files read from that invocation.
 * @param route - Independently selected author route.
 * @param pass - First or second cold build.
 * @param roots - Previously observed source/output identities.
 */
export async function captureRustJournalBuild(options,built,data,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot),pin=rustJournalPins[route];assert.equal(options.lakeSnapshot?.sha256,pin.snapshot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["cargo"]);assert.deepEqual(built,{...data.manifest,project: author,output,targets: options.targets});assert.equal(sha256(await readFile(join(author,"lean-bridge.exports.json"))),rustJournalPins.configurationSource);
	for(const [name,value] of [["native-release.json",data.manifest],["package-set-receipt.json",data.receipt],["binding-ir.json",data.ir],["host-export-evidence.json",data.elaboration]])assert.deepEqual(await readFile(join(output,name)),Buffer.from(canonicalJson(value)));if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(author,"journal.binding-ir.json"))),rustJournalReview);
	const capture={product,route,pass,author: sha256(author),output: sha256(output),cache: options.cache,targets: options.targets,tree: pin.tree,snapshot: options.lakeSnapshot.sha256,review: route==="reviewed-ir"?rustJournalReview:null,config: hash(data.configuration),configurationSource: data.configurationSource,manifest: hash(data.manifest),binding: hashBindingIr(data.ir),receipt: hash(data.receipt),elaboration: hash(data.elaboration),archives: Object.fromEntries(data.receipt.packages.map(p=>[p.role,p.artifacts[0]]))};checkRustJournalCapture(capture,data,roots);return capture;
}
