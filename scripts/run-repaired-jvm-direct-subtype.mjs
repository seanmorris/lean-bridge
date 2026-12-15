/** @file Compile both real Maven selections and execute the full original and explicit scalar-boundary programs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {join,resolve} from "node:path";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,checkSubtypePair,configureSubtype,directSite,subtypePins} from "./lib/candidate-direct-subtype.mjs";
import {scalarHosts,scalarInputs,scalarObserved,scalarSettings,scalarSourceHash,scalarTrees} from "./lib/jvm-direct-subtype.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,dest,...flags]=process.argv.slice(2),product=managedSignatureRevision(flags);
assert.ok(checkout&&dest);
if(dest!=="--preflight")
{
	assert.equal(product,workshopPackageProduct);assert.equal(process.env.GITHUB_ACTIONS,"true");
	assert.equal(resolve(dest),join(process.env.GITHUB_WORKSPACE,"scalar"));assert.equal(resolve(checkout),join(process.env.GITHUB_WORKSPACE,"candidate"));
}
await runDirectFinHosts(checkout,dest,{
	name: "Maven scalar"
	, kind: "Subtype"
	, product
	, hosts: scalarHosts
	, settings: scalarSettings
	, captureTargets: ["maven"]
	, retainSecond: true
	, reviewSha: subtypePins.review
	, trees: scalarTrees
	, sources: scalarSourceHash(product)
	, inputs: cwd=>scalarInputs(cwd,product)
	, configure: configureSubtype
	, refinements: directSite
	, checkDeclarations: checkSubtypeDeclaration
	, checkModel: m=>{const xs=m.exports.filter(e=>e.name==="StructuralSubtypes.scalar");assert.equal(xs.length,1);assert.deepEqual(xs[0].refinements,directSite);return directSite;}
	, tools: env=>{const javac=execFileSync(env.LEAN_BRIDGE_JAVAC,["-version"],{encoding: "utf8"}).trim();assert.equal(javac,"javac 22.0.2");return {javac};}
	, run: options=>runManagedSignatureClient({...options,source: adaptSubtypeCaller(options.source,options.route),bounds: adaptSubtypeCaller(options.bounds,options.route),checkResults: (_p,outputs)=>checkSubtypePair(outputs)})
	, observed: scalarObserved
});
