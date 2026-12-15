/** @file Exercise the actual Maven and NuGet Fin distributions in Java, Kotlin and C#. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {managedFinHosts,managedFinSettings,managedFinTrees,managedFinSources,repairedManagedFinSources,managedFinInputs,managedFinObserved,checkManagedFinResults} from "./lib/candidate-managed-direct-fin.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";

const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest);const product=managedSignatureRevision(rest),repair=rest.length===1;
const tools=env=>{
	const read=(command,flag)=>{const r=spawnSync(command,[flag],{encoding: "utf8",timeout: 30000});if(r.error)throw r.error;assert.equal(r.status,0,r.stderr);return (r.stdout+"\n"+r.stderr).trim();};
	const t={java: read(env.LEAN_BRIDGE_JAVA,"--version"),javac: read(env.LEAN_BRIDGE_JAVAC,"--version"),kotlinc: read(env.LEAN_BRIDGE_KOTLINC,"-version"),dotnet: read(env.LEAN_BRIDGE_DOTNET,"--list-sdks").split("\n").map(x=>x.split(" ")[0])};
	assert.match(t.java,/22\.0\.2/u);assert.match(t.javac,/22\.0\.2/u);assert.match(t.kotlinc,/kotlinc-jvm 2\.2\.0 /u);assert.ok(t.dotnet.includes("8.0.424"));return t;
};
await runDirectFinHosts(checkout,dest,{
	name: "managed"
	, product
	, hosts: managedFinHosts
	, settings: managedFinSettings
	, trees: managedFinTrees
	, sources: repair?repairedManagedFinSources:managedFinSources
	, inputs: cwd=>managedFinInputs(cwd,repair)
	, tools
	, run: opts=>runManagedSignatureClient({...opts,checkResults: checkManagedFinResults})
	, observed: managedFinObserved});
