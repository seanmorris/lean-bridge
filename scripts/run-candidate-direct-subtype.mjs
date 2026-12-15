/** @file Test four public package APIs against one frozen native Subtype declaration; do not award ledger credit here. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {constants} from "node:fs";
import {copyFile,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {basename,dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {composerTools,runComposerPair} from "./lib/candidate-composer-install.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,checkSubtypePair,configureSubtype,directOutput,directSite,parseSubtypeResult,subtypeHosts,subtypeInputs,subtypeObserved,subtypePins,subtypeTargets} from "./lib/candidate-direct-subtype.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,dest,...flags]=process.argv.slice(2);assert.ok(checkout&&dest);
const product=managedSignatureRevision(flags),repair=product===workshopPackageProduct;
if(dest!=="--preflight")
{
	assert.equal(process.env.GITHUB_ACTIONS,"true");const workspace=process.env.GITHUB_WORKSPACE;
	assert.equal(await realpath(checkout),await realpath(join(workspace,"candidate")));assert.equal(resolve(dest),join(workspace,"direct-subtype"));
}
let environment;const registries=new Map();
const tools=async env=>{
	environment=env;const version=p=>execFileSync(p,["--version"],{encoding: "utf8",timeout: 30000}).trim();
	const dotnet=version(env.LEAN_BRIDGE_DOTNET),ruby=version(env.LEAN_BRIDGE_RUBY),cargo=version(env.LEAN_BRIDGE_CARGO),rustc=version(env.LEAN_BRIDGE_RUSTC);
	assert.equal(dotnet,"8.0.424");assert.match(ruby,/^ruby 3\.3\.12 /u);assert.match(cargo,/^cargo 1\.90\.0 /u);assert.match(rustc,/^rustc 1\.90\.0 /u);
	return {dotnet,ruby,cargo,rustc,php: await composerTools(env)};
};
/**
 * Verify the direct Subtype binding model against the author inputs.
 *
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param load - Load a helper from the immutable product checkout.
 * @param dir - Working directory for the selected host.
 */
async function checkModel(model,route,root,load,dir)
{
	const matches=model.exports.filter(x=>x.name==="StructuralSubtypes.scalar");assert.equal(matches.length,1);assert.deepEqual(matches[0].refinements,directSite);
	const {prepareRustCorpusDependencies}=await load("tests/helpers/type-corpus-rust.mjs"),vendor=join(dirname(dirname(root)),"vendor");
	const record=await prepareRustCorpusDependencies({rustRoot: join(root,"native/rust"),directory: dirname(root),handoff: vendor,environment});
	const path=join(vendor,record.archive);assert.equal(sha256(await readFile(path)),record.sha256);
	registries.set(root,{record,path});const out=join(dirname(dir),"vendor");
	if(basename(dir)==="first")
	{
		await mkdir(out);await copyFile(path,join(out,record.archive),constants.COPYFILE_EXCL);await writeFile(join(out,"dependencies.json"),canonicalJson(record),{flag: "wx"});
	}else
	{
		assert.deepEqual(JSON.parse(await readFile(join(out,"dependencies.json"))),record);assert.equal(sha256(await readFile(join(out,record.archive))),record.sha256);
	}
	return {declaration: "StructuralSubtypes.scalar",site: directSite,vendor: record};
}
/**
 * Run a direct Subtype consumer and its boundary cases.
 *
 * @param options - Inputs and settings for the selected operation.
 */
async function run(options)
{
	const {profile,route}=options,source=adaptSubtypeCaller(options.source,route),bounds=adaptSubtypeCaller(options.bounds,route);
	let client;
	if(profile==="dotnet")client=await runManagedSignatureClient({...options,source,bounds,checkResults: (_,outputs)=>checkSubtypePair(outputs)});
	else if(profile==="php-native")client=await runComposerPair({...options,source,bounds});
	else client=await runLanguageFinClient({...options
		, source,bounds,env: options.environment,deps: options.extra
		, policy: {checks: 4119,parseResult: parseSubtypeResult,installParseResult: parseSubtypeResult,boundary: directOutput}});
	const observed=subtypeObserved(profile,client);assert.deepEqual(observed.callers,[sha256(source),sha256(bounds)]);
	assert.deepEqual(options.pkg.artifacts.map(a=>a.sha256),[observed.archive]);return client;
}
const {originalDirectSubtype,repairedDirectInputs,repairedSubtypeSources}=repair?await import("./lib/repaired-direct-subtype-inputs.mjs"):{};
const sources=repair?sha256(canonicalJson(repairedSubtypeSources((await originalDirectSubtype()).records["ordinary-source"].group.sources))):subtypePins.sources;
await runDirectFinHosts(checkout,dest,{
	name: "four native package APIs"
	, kind: "direct Subtype"
	, hosts: subtypeHosts
	, settings: subtypeTargets
	, product
	, captureTargets: Object.keys(subtypeTargets).sort()
	, reviewSha: subtypePins.review
	, trees: subtypePins.trees
	, sources
	, inputs: repair?repairedDirectInputs:subtypeInputs
	, configure: configureSubtype
	, checkDeclarations: checkSubtypeDeclaration
	, checkModel
	, tools
	, packageSet: root=>{const deps=registries.get(root);assert.ok(deps);registries.delete(root);return deps;}
	, collectClientFailures: true,run,observed: subtypeObserved});
