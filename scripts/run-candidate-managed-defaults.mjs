/** @file Build one canonical optional-parameter component per pass, distribute it to Maven and NuGet, and test each public language. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedSignatureRevision,managedSignatureColdBuild} from "./lib/managed-signature-cold-build.mjs";
import {managedDefaultInputs,managedDefaultHosts as hosts,managedDefaultPins as pins,checkDefaultSites,checkManagedDefaultOutputs,defaultTargets,rejectedDefaultSites} from "./lib/candidate-managed-defaults.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";
const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const candidate=managedSignatureRevision(rest),repair=rest.length===1;
const {load,sources,review,client,invalid,bounds}=await managedDefaultInputs(cwd,candidate),profiles=Object.keys(hosts),targets=Object.keys(defaultTargets).sort();
const {prepareOptionalParameterProject,assertOptionalParameterNativeComponent}=await load("tests/helpers/optional-parameter-packages.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{assertOptionalParameterIr,optionalParameterBinder}=await load("tests/helpers/optional-parameter-fixture.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{copyPackageSetHandoff,retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const hash=v=>sha256(canonicalJson(v)),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
/**
 * Validate the managed defaults configuration for this author route.
 *
 * @param p - Managed defaults author configuration.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
async function checkAuthor(p,route)
{
	assert.deepEqual(p.configuration.targets,defaultTargets);assert.deepEqual(p.review,route==="reviewed"?review:null);
	assert.equal((await inspectLeanProject(p.projectRoot)).sourceTreeSha256,pins.trees[route]);
}
const routes=["ordinary","reviewed"];
if(dest==="--preflight")
{for(const route of routes)
{const p=await prepareOptionalParameterProject(null,{route,profiles});try
{await checkAuthor(p,route);}finally
{await rm(p.directory,{recursive: true});}}console.log("Verified seven independent optional declarations, typed-invalid callers and both immutable author inputs");process.exit(0);}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const env=nativeFixtureEnvironment(profiles),tool=(p,args)=>execFileSync(p,args,{encoding: "utf8",timeout: 30000}).trim();
const tools={java: tool(env.LEAN_BRIDGE_JAVA,["--version"]),javac: tool(env.LEAN_BRIDGE_JAVAC,["--version"]),dotnet: tool(env.LEAN_BRIDGE_DOTNET,["--version"])};
assert.equal(tools.dotnet,"8.0.424");assert.equal(tools.javac,"javac 22.0.2");assert.match(tools.java,/22\.0\.2/u);
const output=resolve(dest),groups={};await mkdir(output);
for(const route of routes)
{
	const folder=join(output,route),trials=[];await mkdir(folder);
	for(const pass of ["first","second"])
	{
		console.log(route+"/"+pass+": clean managed defaults build and installed callers");const p=await prepareOptionalParameterProject(null,{route,profiles}),scratch=await mkdtemp(join(tmpdir(),"lb-default-install-"));
		try
		{
			const d=join(folder,pass),build=join(p.directory,"release"),handoff=join(scratch,"handoff");await mkdir(d);await checkAuthor(p,route);
			const options={projectRoot: p.projectRoot,outputRoot: build,targets,environment: env,cache: {policy: "off",directory: null}};
			const built=await buildCanonicalProject(options);
			const component=await assertOptionalParameterNativeComponent(build),modelBytes=await readFile(join(build,"native/component/model.json")),m=JSON.parse(modelBytes),binder=optionalParameterBinder(route);
			assert.equal(m.bindingIrSha256,built.bindingIrSha256);assert.equal(m.sourceIdentity.sourceTreeSha256,pins.trees[route]);assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),route==="reviewed");
			if(route==="reviewed")assert.deepEqual([m.sourceIdentity.reviewedBindingIr.sourceSha256,m.sourceIdentity.reviewedBindingIr.source],[pins.review,canonicalJson(review)]);
			assertOptionalParameterIr(m.bindingIr,[binder]);const sites=checkDefaultSites(m.bindingIr,binder);
			const capture=repair?await managedSignatureColdBuild(options,built,candidate,route,pass,modelBytes,pins.trees[route]):null;
			await copyPackageSetHandoff(build,handoff);await rm(p.directory,{recursive: true});await assert.rejects(lstat(p.projectRoot),{code: "ENOENT"});
			const name="package-set-receipt.json",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});
			assert.deepEqual(receipt.packages.map(v=>v.target).sort(),targets);assert.equal(receipt.source.treeSha256,pins.trees[route]);
			const release={tree: receipt.source.treeSha256,binding: m.bindingIrSha256,model: sha256(modelBytes),receipt: result.receiptSha256,sites,component,archives: Object.fromEntries(receipt.packages.map(pkg=>[pkg.target,pkg.artifacts]))};
			if(!repair||pass==="first")await retainPackageSetEvidence(handoff,join(folder,repair?"handoff":pass+"-handoff"));
			await copyFile(join(handoff,name),join(d,name));await copyFile(join(handoff,name+".sha256"),join(d,name+".sha256"));await writeFile(join(d,"model.json"),modelBytes,{flag: "wx"});
			await save(join(d,"lean-bridge.exports.json"),p.configuration);if(route==="reviewed")await save(join(d,"api.binding-ir.json"),review);
			const clients={},witness={};
			for(const [profile,{target}] of Object.entries(hosts))
			{
				const pkg=receipt.packages.find(v=>v.target===target);assert.equal(pkg.role,"component");
				const row=await runManagedSignatureClient({load,profile,pkg,handoff,environment: env,source: client[profile],bounds: bounds[profile],invalid: invalid[profile],negativeSites: rejectedDefaultSites,checkResults: checkManagedDefaultOutputs});
				const {negative}=row;assert.equal(negative.source,sha256(invalid[profile]));assert.ok(negative.count>=2);
				clients[profile]=row;witness[profile]={archive: row.archive,original: row.observations[0].source,boundary: row.observations[1].source,checks: row.checks,invalid: negative.source,outputs: row.observations.map(o=>[o.original,o.relocated])};
			}
			const trial={route,pass,release,clients,...capture?{capture}:{}};await save(join(d,"trial.json"),trial);const semantic=hash({release,witness});
			trials.push({semantic,original: hash(trial)});console.log(route+"/"+pass+" verified "+semantic);
		}finally
		{await rm(p.directory,{recursive: true,force: true});await rm(scratch,{recursive: true});}
	}
	assert.equal(trials[0].semantic,trials[1].semantic);assert.notEqual(trials[0].original,trials[1].original);
	const g={route,candidate,verifier,sources,tools,trials};groups[route]=hash(g);await save(join(folder,"group.json"),g);
}
console.log("Verified managed defaults routes: "+hash(groups));
