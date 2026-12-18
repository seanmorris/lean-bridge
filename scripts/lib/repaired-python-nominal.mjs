/** @file Prepare the original lock-absent Python nominal authors and capture real repaired cold compiler invocations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {checkPythonNominalModel,pythonNominalPins,pythonNominalReview,pythonNominalReviewHash,pythonNominalRuntime} from "./python-nominal-contract.mjs";
const hash=v=>sha256(canonicalJson(v)),fixture="tests/fixtures/onboarding/nominal-primitive-subtypes";
export const pythonNominalSourceTree="57981109999718d220200334642febf45455ed6fc0359524ffb2f07124d7ce31";
/**
 * Assert the actual immutable checkout and prepare each original source tree without compiling Lean or manufacturing a lock.
 *
 * @param cwd - Immutable repaired compiler checkout.
 */
export async function repairedPythonNominalInputs(cwd)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const inventory=git("ls-tree","-r",product,"--","src","schemas","config",fixture,"tests/fixtures/nominal-primitive-subtype-consumers/python.py");assert.equal(sha256(inventory),pythonNominalSourceTree);const load=p=>import(pathToFileURL(join(cwd,p))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nominalPrimitiveSubtypePythonConfiguration: configurationFor}=await load("tests/helpers/nominal-primitive-subtype-python-fixture.mjs"),review=pythonNominalReview();
	/**
	 * Prepare the same five source files, configuration and independent reviewed input used by the original build.
	 *
	 * @param route - Ordinary or independently reviewed full API.
	 */
	async function prepare(route)
	{
		const pin=pythonNominalPins[route];assert.ok(pin);const temporary=await mkdtemp(join(tmpdir(),"lb-python-nominal-author-"));try
		{
			const projectRoot=join(temporary,"project");await cp(join(cwd,fixture),projectRoot,{recursive: true});for(const name of ["NominalPrimitiveSubtypes.lean","lakefile.toml","lean-toolchain","LICENSE","package.json"])assert.deepEqual(await readFile(join(projectRoot,name)),git("show",product+":"+fixture+"/"+name));const configuration=configurationFor(route,"full");assert.equal(hash(configuration),pin.config);await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson(configuration));if(route==="reviewed")await writeFile(join(projectRoot,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});await assert.rejects(lstat(join(projectRoot,"lake-manifest.json")),{code: "ENOENT"});assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,pin.tree);return {temporary,projectRoot,configuration,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(e)
		{await rm(temporary,{recursive: true});throw e;}
	}
	const caller=sha256(await readFile(join(cwd,"tests/fixtures/nominal-primitive-subtype-consumers/python.py")));assert.equal(caller,"70549c817badd62a4945676c0cc042112d63c5c2eb4f0c719e749e0515ff204b");return {sources: {product,tree: pythonNominalSourceTree,review: pythonNominalReviewHash,caller},prepare,load};
}
/**
 * Require the original compiler manifest and exact original archive descriptors for a genuine cold invocation.
 *
 * @param c - Actual invocation details captured before source/output removal.
 * @param d - Actual compiled model, component, manifest, configuration and receipt.
 * @param roots - Already observed source/output identities.
 */
export function checkPythonNominalCapture(c,d,roots)
{
	const pin=pythonNominalPins[c.route];assert.ok(pin&&["first","second"].includes(c.pass));const {model,configuration,component,manifest,receipt}=d;checkPythonNominalModel(model,c.route);assert.deepEqual([hash(configuration),hash(component),hash(receipt)],[pin.config,pin.component,pin.receipt]);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);const a=pin.archive,manifestExpected={schemaVersion: 1,profile: "native-library-v1",ecosystem: "pypi",backend: "ordinary-python-v1",runtimeIdentity: pythonNominalRuntime,glibcMinimumVersion: "2.38",moduleName: "lean_nominalprimitivesubtypes",packages: [{archive: a.path.slice(9),name: "nominalprimitivesubtypes",version: "1.0.0",tag: "py3-none-manylinux_2_38_x86_64",bytes: a.bytes,sha256: a.sha256,compilerAccess: false}],component: model.component,nativeRuntimeIdentity: pythonNominalRuntime,bindingIrSha256: pin.binding,...c.route==="reviewed"?{reviewedBindingIrSha256: hashBindingIr(pythonNominalReview())}:{},configurationSha256: pin.config};assert.deepEqual(manifest,manifestExpected);assert.deepEqual(c,{product,route: c.route,pass: c.pass,author: c.author,output: c.output,targets: ["pypi"],cache: {policy: "off",directory: null},lakeMode: "original-lock-absent",tree: pin.tree,config: pin.config,review: c.route==="reviewed"?pythonNominalReviewHash:null,model: pin.model,component: pin.component,manifest: hash(manifest),receipt: pin.receipt,archive: pin.archive});for(const root of [c.author,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused nominal compiler source/output");roots.add(root);}
}
/**
 * Bind actual returned compiler metadata to the files it just wrote, not a reconstructed success object.
 *
 * @param options - Actual disabled-cache compiler invocation.
 * @param built - Actual return from the immutable compiler.
 * @param data - Actual files read from this invocation.
 * @param route - Original author route.
 * @param pass - First or second cold build.
 * @param roots - Already observed source/output identities.
 */
export async function capturePythonNominalBuild(options,built,data,route,pass,roots)
{
	const author=await realpath(options.projectRoot),output=await realpath(options.outputRoot);assert.equal(options.lakeSnapshot,undefined);assert.deepEqual(built,{schemaVersion: 1,project: author,output,targets: options.targets,...data.manifest});await assert.rejects(lstat(join(author,"lake-manifest.json")),{code: "ENOENT"});for(const [name,value] of [["native-release.json",data.manifest],["package-set-receipt.json",data.receipt],["native/component/model.json",data.model],["native/component/native-component.json",data.component]])assert.deepEqual(await readFile(join(output,name)),Buffer.from(canonicalJson(value)));assert.deepEqual(await readFile(join(author,"lean-bridge.exports.json")),Buffer.from(canonicalJson(data.configuration)));if(route==="reviewed")assert.equal(sha256(await readFile(join(author,"api.binding-ir.json"))),pythonNominalReviewHash);const pin=pythonNominalPins[route],c={product,route,pass,author: sha256(author),output: sha256(output),targets: options.targets,cache: options.cache,lakeMode: "original-lock-absent",tree: data.model.sourceIdentity.sourceTreeSha256,config: hash(data.configuration),review: route==="reviewed"?pythonNominalReviewHash:null,model: hash(data.model),component: hash(data.component),manifest: hash(data.manifest),receipt: hash(data.receipt),archive: data.receipt.packages[0].artifacts[0]};assert.equal(c.tree,pin.tree);checkPythonNominalCapture(c,data,roots);return c;
}
