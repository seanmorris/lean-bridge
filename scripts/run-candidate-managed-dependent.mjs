/** @file Run the frozen value-dependent clients and 130-bit boundary cases through the prepared Maven/NuGet archives. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {dependentManagedHosts as hosts,dependentManagedSettings as settings,livePins,repairedManagedDependentSources,liveRefinements,checkLiveBindings,liveOutputs,configureLive,dependentManagedInputs} from "./lib/candidate-managed-dependent.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest);const product=managedSignatureRevision(extra),repair=extra.length===1;
const tools=env=>{
	const read=(p,args)=>execFileSync(p,args,{encoding: "utf8",timeout: 30000}).trim();
	const t={java: read(env.LEAN_BRIDGE_JAVA,["--version"]),javac: read(env.LEAN_BRIDGE_JAVAC,["--version"]),dotnet: read(env.LEAN_BRIDGE_DOTNET,["--version"])};
	assert.match(t.java,/22\.0\.2/u);assert.match(t.javac,/22\.0\.2/u);assert.equal(t.dotnet,"8.0.424");return t;
};
await runDirectFinHosts(checkout,dest,{
	name: "managed-dependent"
	, product
	, hosts
	, settings
	, tools
	, reviewSha: livePins.review
	, trees: livePins.trees
	, sources: repair?repairedManagedDependentSources:livePins.sources
	, checkDeclarations: checkLiveBindings
	, configure: configureLive
	, refinements: liveRefinements
	, inputs: cwd=>dependentManagedInputs(cwd,product)
	, retainSecond: !repair
	, run: opts=>runManagedSignatureClient({...opts,checkResults: liveOutputs})
	, observed: (profile,client)=>{
		assert.deepEqual(client.observations.map(x=>x.id),["original","boundary"]);const outputs=client.observations.map(o=>[o.original,o.relocated]);
		assert.equal(client.checks,liveOutputs(profile,outputs));return {archive: client.archive,checks: client.checks,outputs};
	}
});
