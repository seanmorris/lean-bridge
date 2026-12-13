/** Stock applications supplement the producer's applications; an original-only control never advances the repaired ledger. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {basename} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {envelopeReceiptHash,envelopeReceiptKeys} from "./candidate-envelope-receipts.mjs";
import {checkEnvelopeClients,compareEnvelopePasses} from "./candidate-envelope-replay.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {envelopeCaller,envelopeHosts,envelopePair} from "./candidate-recursive-envelope.mjs";

export const stockEnvelopeRoutes=["ordinary-source","reviewed-ir"];
const nativeImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
const phpImage="sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3";
const dotnetHost="c61ff7f8665688b95ad0f34e780daaa67b978d26115b82797c07ea6044c566ed";
// SHA-512 computed directly on second-handoff/archives/Lean.Recursive.1.0.0.nupkg from each authenticated ZIP.
const locks=["+vG6Y0l7eqTe7dGBvtRQme04Fl7uH9APhJ2rqyZYQ4KAzbTiHBRc8ZtWzVhh8Dx/hxftiiCpHS1lqh5+WjmB0w==",
	"o+bQ9XqYWeasAI4lTUNwKlzDh7HH5wq9RlAz6mB0oUQsRzZj5koxEiNukgeUpzVAw83wlUEYZkYWFsEn+ZtR8A=="];
const read=(folder,file)=>readFileSync(new URL("../../"+folder+"/"+file,import.meta.url));
const keys=(object,names)=>assert.deepEqual(Object.keys(object).sort(),[...names].sort());
function callerInputs(){
	const inputs={client:{},bounds:{}};
	for(const [host,{app,bound}] of Object.entries(envelopeHosts)){
		inputs.client[host]=read("tests/fixtures/structured-types",app);
		inputs.bounds[host]=read("tests/fixtures/candidate-recursive-envelope",bound);
	}
	return inputs;
}

/** Cross-check independently resolved hosts against the exact package bytes and producer outputs. */
export function checkEnvelopeStockClients(r,inputs,archiveSha512){
	const {route,stock,observed,packages}=r,nuget=packages.nuget,php=packages["php-native"].composer,lib="lib/net8.0/LeanBridge.Recursive.dll";
	const native=Object.fromEntries(Object.entries(php.libs).map(([p,v])=>["runtimes/linux-x64/native/"+basename(p),v]));
	const direct={"lean-bridge/recursive":"1.0.0"},tools=r.group.tools.php;
	assert.match(archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);assert.equal(r.phpImage,phpImage);keys(stock,["dotnet","php-native"]);
	for(const host of Object.keys(stock)){
		const calls=stock[host],outputs=[];keys(calls,["original","boundary"]);
		for(const [i,kind] of ["original","boundary"].entries()){
			const caller=i?inputs.bounds[host]:envelopeCaller(host,inputs.client[host],route);
			const c=calls[kind],stdout=observed[host].outputs[i][0];assert.equal(sha256(caller),observed[host].callers[i]);
			if(host==="dotnet"){
				assert.deepEqual(c,{caller:sha256(caller),archive:nuget.archive,api:nuget.api[lib],files:nuget.fileSet,receipt:nuget.manifest,
					image:nativeImage,native,runtime:nuget.runtime,host:dotnetHost,version:"8.0.30",sdk:{version:"8.0.424",allowPrerelease:false,rollForward:"disable"},
					resolved:{archiveSha512,compile:lib,runtime:lib,feed:"prepared-only",requested:{"Lean.Recursive":"[1.0.0, 1.0.0]"},resolved:"Lean.Recursive/1.0.0"},
					deployed:c.deployed,first:stdout,relocated:stdout});
				assert.match(c.deployed,/^[a-f0-9]{64}$/u);outputs.push([c.first,c.relocated]);
			}else{
				const observation={api:php.api,component:nuget.component,stdout},pair={strict:observation,weak:observation};
				assert.deepEqual(c,{direct,resolved:{"brick/math":"1.0.0",...direct},php:tools.version,phpSha256:tools.php,composerSha256:tools.composer,
					sources:{weak:sha256(caller),strict:sha256(strictFinPhp(caller))},observations:{installed:pair,relocated:pair}});
				outputs.push([c.observations.installed.weak.stdout,c.observations.relocated.weak.stdout]);
			}
		}
		assert.equal(envelopePair(host,outputs),observed[host].checks);
	}
	assert.notEqual(stock.dotnet.original.deployed,stock.dotnet.boundary.deployed);
}

export function checkStockEnvelopeControls(records){
	const bytes=read("docs/evidence/candidate-226b7fe8","recursive-envelope.json");assert.equal(sha256(bytes),envelopeReceiptHash);
	const old=JSON.parse(bytes),sites=envelopeReceiptKeys(old),inputs=callerInputs();
	assert.deepEqual(records.map(r=>r.route),stockEnvelopeRoutes);
	for(const [i,r] of records.entries()){
		const route=r.route,prior=old.records[route];
		const {scope,product,verifier,hosted,log,comparison,control,group,release,packages,upload,captures,observed}=r;
		assert.deepEqual([scope,product,verifier,hosted,log,comparison,control,group,release,packages,upload,captures],
			["stock-installed-recursive-envelope",corpusCandidate,old.producer,old.hosted,old.log,old.comparison,envelopeReceiptHash,prior.group,prior.release,prior.packages,prior.upload,[]]);
		const trials=["first","second"].map(pass=>{
			const clients=prior.originals[pass],observations=checkEnvelopeClients(route,clients,inputs,group.tools,packages);
			assert.deepEqual(observed,observations);return {trial:{route,pass,release,clients},observations};
		});
		compareEnvelopePasses(group,prior.group.trials.map(t=>t.semantic),trials);
		checkEnvelopeStockClients(r,inputs,locks[i]);
	}
	return sites;
}
