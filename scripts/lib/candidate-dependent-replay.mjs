/** @file Check each original against the pinned source and re-execute the archive with clean downstream tools. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {dependentPaths,dependentBrowsers,checkDependentBrowserRun,directDependentContract} from "./candidate-dependent-contract.mjs";
import {runDependentConsumers} from "./candidate-dependent-install.mjs";
import {dependentVerifier} from "./candidate-dependent-origin.mjs";
import {fiveProducers} from "./candidate-five-origin.mjs";
import {checkSpecializedBrowserResult,specializationFixture,specializationSelection,specializedContract} from "./candidate-specialization.mjs";
import {npmContractArchive} from "./candidate-npm-contracts.mjs";
import {corpusCandidate,successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {npmSignatureProducer,repairedSignatureProducer} from "./successor-npm-signature-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {replayNamedSignatureConsumers} from "./successor-npm-signature-replay.mjs";
import {checkFinBrowserResult,finContract,finFixture,finPackage,finSelection} from "./candidate-npm-fin-callbacks.mjs";

const original=async(root,p)=>{const b=await readFile(join(root,p)),data=JSON.parse(b);assert.equal(b.toString(),canonicalJson(data));return data;};
/**
 * Verify the whole source tree behind the receipt, including the reviewed API file only on its route.
 *
 * @param source - Source section of the bundled component build plan.
 * @param inputs - File digests reconstructed from the pinned fixture and author configuration.
 * @param receiptTree - Source tree identity in the verified archive receipt.
 */
export function checkDependentSourcePlan(source,inputs,receiptTree)
{
	assert.equal(source.treeSha256,receiptTree);
	assert.deepEqual(source.inputs.map(i=>i.path).sort(),Object.keys(inputs).sort());
	for(const item of source.inputs) assert.equal(item.sha256,inputs[item.path],item.path);
	assert.equal(sha256(source.inputs.map(i=>i.sha256+"  "+i.path+"\n").join("")),receiptTree);
}
/**
 * Validate package/archive/build/source provenance without treating a producer summary as an oracle.
 *
 * @param root - Bounded extraction of the original authenticated upload.
 * @param cwd - Source checkout at the exact release candidate.
 * @param comparison - Hosted comparison parsed from canonical bytes.
 * @param specialized - Select the finite generic fixture, never a dependent Fin parameter.
 * @param fin - Select the bounded callback fixture only for its authenticated producer.
 * @param successor - Replay the separately pinned component-name-only qualification.
 * @param repair - Select the new immutable producer and repaired release, never the earlier evidence.
 */
export async function replayDependentPackages(root,cwd,comparison,specialized=false,fin=false,successor=false,repair=false)
{
	assert.ok(!(fin && specialized));
	const load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd});
	const {dependentSignatureFixture,dependentSignatureSelection}=await load("tests/helpers/dependent-signature-fixture.mjs");
	const fixture=fin?finFixture:specialized?specializationFixture:dependentSignatureFixture,select=fin?finSelection:specialized?specializationSelection:dependentSignatureSelection;
	assert.ok(!repair||successor);
	const suite=fin?"fin-callbacks":specialized?"specializations":"direct-dependent",verifier=repair?repairedSignatureProducer:successor?npmSignatureProducer:fin||specialized?fiveProducers["npm-"+suite].verifier:dependentVerifier;
	const product=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
	assert.deepEqual([comparison.candidate,comparison.verifier],[product,verifier]);
	assert.deepEqual(Object.keys(comparison.routes).sort(),[...dependentPaths].sort());
	const paths=git("ls-tree","-r","--name-only",product,"--",fixture).toString().trim().split("\n");
	const sources=Object.fromEntries(paths.map(p=>[p.slice(fixture.length+1),sha256(git("show",product+":"+p))]));assert.deepEqual(sources,comparison.sources);
	const clientDir="tests/fixtures/candidate-npm-consumers/",callerFile=specialized?"tests/fixtures/specialization-consumers/javascript.mjs":clientDir+suite+".mjs";
	const verifierFile=p=>execFileSync("git",["show",verifier+":"+p]),caller=sha256(verifierFile(callerFile)),typedCaller=sha256(verifierFile(clientDir+(fin?finPackage:specialized?"specialized":"dependentsignatures")+".ts"));
	const nodeSource=specialized?sha256(verifierFile(clientDir+"specialized-node.mjs")):undefined;
	if(specialized) assert.equal(caller,sha256(git("show",product+":"+callerFile)));
	const rows=[];
	for(const route of dependentPaths)
	{
		const dir=join(root,route),r=comparison.routes[route],config=select(route),inputs={...sources},builds=[],contracts=[];
		for(const [name,data] of [["lean-bridge.exports.json",config.configuration],...config.reviewed ? [["api.binding-ir.json",config.expected]] : []])
		{const b=await readFile(join(dir,name));assert.equal(b.toString(),canonicalJson(data));inputs[name]=sha256(b);}
		for(const pass of ["first","second"])
		{
			const record=join(dir,pass),handoff=join(record,"handoff"),author=await original(record,"author-inputs.json");
			assert.deepEqual(author.map(x=>x.path),Object.keys(inputs).sort());
			for(const entry of author)
			{assert.equal(entry.sha256,inputs[entry.path]);assert.equal(entry.mode & 0o170000,0o100000);}
			const facts=await npmContractArchive(handoff,suite,null,route);builds.push(facts);
			const rc=await original(handoff,"component-package-receipt.json"),app=readClosedPackageTarGz(await readFile(join(handoff,rc.package.archive)),{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
			const ir=JSON.parse(app.get("metadata/binding-ir.json")),dts=app.get("index.d.ts").toString();
			contracts.push(fin?finContract(ir,dts):specialized?specializedContract(ir,dts):directDependentContract(ir,app.get("index.mjs").toString(),dts));
			const mb=app.get("metadata/component-release-bundle.json");assert.equal(sha256(mb),rc.componentBundleSha256);
			const manifest=JSON.parse(mb),items=new Map(manifest.files.map(x=>[x.path,x]));assert.equal(sha256(canonicalJson(manifest.files)),rc.componentIdentitySha256);
			for(const file of ["binding/binding-ir.json","locks/compiler-adapters.json","locks/component-build-plan.json","metadata/provenance.json"])
				assert.equal(sha256(await readFile(join(record,file))),items.get(file).sha256,file);
			for(const file of [fin?"ReviewedCallbacks.lean":specialized?"Specialized.lean":"DependentSignatures.lean","lean-bridge.exports.json",...config.reviewed ? ["api.binding-ir.json"] : []])
				assert.equal(items.get("source/"+file)?.sha256,inputs[file],file);
			const plan=await original(record,"locks/component-build-plan.json");checkDependentSourcePlan(plan.source,inputs,rc.source.treeSha256);
		}
		assert.deepEqual(builds[0],builds[1]);assert.deepEqual(builds,r.builds);assert.deepEqual(contracts[0],contracts[1]);
		const c=await original(dir,"consumers.json");assert.deepEqual(c,r.consumers);assert.equal(c.source,caller);
		if(specialized) assert.equal(c.nodeSource,nodeSource);
		assert.deepEqual(Object.keys(c.profiles).sort(),["node-javascript","node-typescript",...dependentBrowsers].sort());
		const scratch=await mkdtemp(join(tmpdir(),"lb-direct-dependent-replay-"));const facts=builds[0];
		try
		{
			const options={handoff: join(dir,"first/handoff"),scratch,load,route,facts,specialized,fin};
			if(successor)await replayNamedSignatureConsumers({...options,lock: JSON.parse(git("show",product+":package-lock.json"))},c);
			else
			{
				const local=await runDependentConsumers({...options,nodeOnly: true});assert.equal(local.source,caller);
				if(specialized) assert.equal(local.nodeSource,nodeSource);
				for(const [profile,x] of Object.entries(local.profiles))
				{
					const hosted=c.profiles[profile];assert.equal(x.node,process.version);assert.match(hosted.node,/^v22\.\d+\.\d+$/u);
					assert.deepEqual({...x,node: hosted.node},hosted);
				}
			}
		}
		finally
		{await rm(scratch,{recursive: true});}
		const typed=c.profiles["node-typescript"];assert.equal(typed.sourceSha256,typedCaller);
		const browsers={};
		for(const profile of dependentBrowsers)
		{
			const host=c.profiles[profile];checkDependentBrowserRun(profile,host,facts,fin?checkFinBrowserResult:specialized?(o,p)=>checkSpecializedBrowserResult(o,p,config.reviewed?"reviewed":"ordinary"):undefined);
			browsers[profile]={digest: sha256(canonicalJson(host)),phases: host.phases.length,engines: Object.fromEntries(host.browser.executions.map(e=>[e.engine,e.observation.hostVersion]))};
			if(successor)browsers[profile].resolved=host.resolved;
		}
		rows.push({route,...facts,contract: contracts[0],source: caller,...specialized?{nodeSource}:{},typed,node: c.profiles["node-javascript"],browsers});
	}
	const [a,b]=rows;assert.equal(a.runtime,b.runtime);assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.component,b.component);
	return {sources,rows};
}
