/** @file Compare complete paired pip, RubyGems and NuGet collection installations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {repairedDotnetCollectionPositions,repairedScriptedCollectionPositions} from "./repaired-collection-inventory.mjs";
import {compareNugetDeployments} from "./stock-nuget-path-audit.mjs";
import {managedCorpusAudit} from "./stock-managed-corpus-audit.mjs";
import {nativeCorpusAudit} from "./stock-native-corpus-audit.mjs";

const read=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url));
const hash=value=>sha256(canonicalJson(value));
const pins={
	python: "fc42e8cdaf72b16fb6a41c65f90dbb6fe8b68b028d2e734a62b1ee12e104f8f1"
	, ruby: "58f473df2cdf6eb4d5ac7856a87eb331d5288feb91ddeb1186f66f5b724b606a"
	, dotnet: "960a0b9c70a5b9d2ac59bda690a6a1cee42b1f93f73d6869a1449e618a9535e3"
};

// Original reports contain just the deployment digest. Require the complete
// manifest now, including each original package file, before pairing builds.
const bindDeployment=(expected,deployment)=>{
	const generated=["Consumer.dll","Consumer.pdb","Consumer.deps.json","Consumer.runtimeconfig.json"];
	const api="LeanBridge.Collections.dll";
	assert.deepEqual(Object.keys(deployment).sort(),[...generated,api,...Object.keys(expected.native)].sort());
	for(const [file,identity] of Object.entries(expected.native))assert.deepEqual(deployment[file],identity);
	assert.equal(deployment[api].sha256,expected.api);
	for(const file of [...generated,api])
	{
		const {bytes,sha256: digest}=deployment[file];
		assert.ok(Number.isSafeInteger(bytes)&&bytes>0);
		assert.match(digest,/^[a-f0-9]{64}$/u);
		assert.deepEqual(deployment[file],{bytes,sha256: digest});
	}
	return {...expected,deployment,deployed: hash(deployment)};
};

/**
 * Reconstruct each install from its authenticated parent and compare the entire
 * fresh report. Never attribute a position already counted in the base corpus.
 *
 * @param source - Reader of the six fresh reports, or the compact retained audit.
 */
export async function collectionProcessAudit(source)
{
	const collecting=typeof source==="function",reports={},positions=[],deployments={};
	const managed=await managedCorpusAudit(JSON.parse(await read("managed-corpus-process-audit")));
	const native=await nativeCorpusAudit(JSON.parse(await read("native-corpus-process-audit")));
	const covered=new Set([...managed.positions,...native.positions,...JSON.parse(await read("native-oracles")).positions]);
	for(const [host,pin] of Object.entries(pins))
	{
		const stem=host+"-collections",previous=await read("../successor-c601940/"+stem+"-hosted");
		const control=await read(stem+"-control"),repair=await read(stem);
		assert.equal(sha256(repair),pin);
		const dotnet=host==="dotnet";
		const ids=dotnet?repairedDotnetCollectionPositions(previous,control,JSON.parse(repair),covered)
			:repairedScriptedCollectionPositions(host,previous,control,JSON.parse(repair),covered);
		positions.push(...ids);
		for(const [mode,raw] of Object.entries({historical: control,repaired: repair}))
		{
			const name=dotnet?stem+"-"+mode:stem+(mode==="historical"?"-control":"");
			const expected=JSON.parse(raw),fresh=collecting?await source(name):null;
			if(dotnet)
			{
				deployments[mode]=collecting?fresh.named.map(row=>row.deployment):source.deployments[mode];
				assert.equal(deployments[mode].length,2);
				expected.named=expected.named.map((row,i)=>bindDeployment(row,deployments[mode][i]));
			}
			if(collecting)assert.deepEqual(fresh,expected,name);
			reports[name]={parent: sha256(raw),report: hash(expected)};
		}
	}
	for(const [i,deployment] of deployments.historical.entries())
	{
		const other=deployments.repaired[i];
		compareNugetDeployments({deployment,deployed: hash(deployment)},{deployment: other,deployed: hash(other)});
	}
	assert.equal(new Set(positions).size,104);
	const audit={family: "collections",positions: positions.sort(),reports,deployments};
	if(!collecting)assert.deepEqual(source,audit);
	return audit;
}
