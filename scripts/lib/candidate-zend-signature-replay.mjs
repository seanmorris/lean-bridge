/** Authenticate the two independent package sets and the installed PHP executions for one source route. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {composerDeclarations,composerSignatures} from "./candidate-composer-signatures.mjs";
import {checkDefaultSites} from "./candidate-managed-defaults.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {zendFinArchives} from "./candidate-zend-direct-fin.mjs";
import {openZendPackages,checkZendRecords} from "./candidate-zend-direct-fin-replay.mjs";
import {checkZendSignatureExecutions,verifyZendDefaultDocuments,wrapSignaturePhp,zendSignatureHost as host,zendSignaturePins,zendSignatureRequest,zendSignatureSettings} from "./candidate-zend-signatures.mjs";

const hash=x=>sha256(canonicalJson(x)),passes=["first","second"],file="package-set-receipt.json",side=file+".sha256";
export function checkZendSignatureClient(id,inputs,client,archives){
	assert.deepEqual(client.archives,archives);
	assert.deepEqual(client.rows.map(r=>[r.id,r.source]),[["original",sha256(inputs.client[host])],["boundary",sha256(inputs.bounds[host])]]);
	assert.notEqual(client.rows[0].record,client.rows[1].record);
	for(const row of client.rows){assert.match(row.record,/^[a-f0-9]{64}$/u);checkZendSignatureExecutions(id,row.id,row.executions);}
	return {archives,observations:client.rows.map(({id,source,executions})=>({id,source,executions}))};
}
export async function replayZendSignatureRoute(root,id,route,verifier,origin,inputs){
	assert.ok(Object.hasOwn(zendSignaturePins,id)&&directFinRoutes.includes(route));
	const pins=zendSignaturePins[id],tree=pins.trees[route],reviewed=route==="reviewed-ir",review=inputs.review,settings=zendSignatureSettings(id);
	assert.equal(hash(inputs.sources),pins.sources);assert.equal(hash(review),pins.reviewSha);composerDeclarations(id,review);
	const group=await readTrialJson(join(root,"group.json"));
	assert.deepEqual([group.candidate,group.verifier,group.route,group.sources,group.bounds],[corpusCandidate,verifier,route,inputs.sources,{[host]:sha256(inputs.bounds[host])}]);
	assert.match(group.tools.node,/^v22\./u);for(const k of ["lock","nodeSha","chromium","runtime"])assert.match(group.tools[k],/^[a-f0-9]{64}$/u);
	const config={schemaVersion:1,modules:[composerSignatures[id].module],...reviewed?{}:inputs.ordinary,targets:settings};
	const sources={};for(const [k,b] of [["original",inputs.client[host]],["boundary",inputs.bounds[host]]])
		sources[k]=Object.fromEntries(["weak","strict"].map(m=>[m,wrapSignaturePhp(b,m)]));
	const {generateCopiedPhpZendAdapter}=await inputs.load("src/backends/php/copied-zend.mjs");
	const declarations=(api,model)=>{
		const zend=generateCopiedPhpZendAdapter(model.bindingIr,{integerBits:32});
		assert.equal(api,zend["src/Api.php"]);return model.bindingIr.declarations.map(d=>d.id);
	};
	await assertTrialNames(root,["group.json","handoff","second-handoff",...passes]);const records={};
	for(const [i,pass] of passes.entries()){
		const dir=join(root,pass),handoff=join(root,i?"second-handoff":"handoff"),defaults=id==="defaults";
		await assertTrialNames(dir,[file,side,"model.json","lean-bridge.exports.json","trial.json","records",...reviewed?["api.binding-ir.json"]:[],...defaults?["compiler"]:[]]);
		for(const n of [file,side])assert.deepEqual(await readFile(join(dir,n)),await readFile(join(handoff,n)));
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);
		if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),review);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:join(handoff,file)}),archives=zendFinArchives(receipt.packages,settings[host]);
		await checkFinHandoffTree(handoff,[file,side,...Object.values(archives).map(a=>a.path)]);assert.equal(receipt.source.treeSha256,tree);
		const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes),binding=hashBindingIr(model.bindingIr);
		assert.equal(bytes.toString(),canonicalJson(model));assert.equal(model.schemaVersion,reviewed?3:2);assert.equal(model.bindingIrSha256,binding);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
		assert.equal(model.sourceIdentity.sourceTreeSha256,tree);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),reviewed);
		if(reviewed){const v=model.sourceIdentity.reviewedBindingIr;assert.deepEqual([v.path,v.sourceSha256,v.source],["api.binding-ir.json",pins.reviewSha,canonicalJson(review)]);}
		let contract=composerDeclarations(id,model.bindingIr);
		if(defaults){
			const {optionalParameterPhpWasmRecordNames:names}=await inputs.load("tests/helpers/optional-parameter-packages.mjs");
			const docs={};await assertTrialNames(join(dir,"compiler"),names);
			for(const n of names)docs[n]=await readFile(join(dir,"compiler",n));
			contract={fields:checkDefaultSites(model.bindingIr,reviewed?"value0":"arg0"),records:verifyZendDefaultDocuments(docs,model)};
		}else if(id==="dependent"){
			contract=Object.fromEntries(model.exports.map(e=>[e.name,e.refinements]));assert.equal(model.exports.length,2);assert.deepEqual(contract,liveRefinements);
		}
		const release={sourceTree:tree,binding,model:sha256(bytes),receipt:result.receiptSha256,archives,contract};
		const {packages,replayContext:ctx}=await openZendPackages({dir,handoff,receipt,modelBytes:bytes,release,group},{settings:settings[host],declarations,sources,request:k=>zendSignatureRequest(id,k)});
		if(defaults)for(const [n,h] of Object.entries(contract.records)){
			const packed=ctx.set.files["component/package/compiled/"+n];
			assert.ok(packed,n);assert.equal(packed.sha256,h,n);
		}
		const trial=await readTrialJson(join(dir,"trial.json"));assert.deepEqual([trial.pass,trial.route,trial.release,Object.keys(trial.clients)],[pass,route,release,[host]]);
		const observations={[host]:checkZendSignatureClient(id,inputs,trial.clients[host],packages.zend.archives)};
		await checkZendRecords(trial,packages,dir,ctx);
		const semantic=hash({release,observations});assert.deepEqual(group.trials[i],{original:hash(trial),semantic});assert.equal(semantic,origin.builds[id][route][i]);
		records[pass]={packages,trial};
	}
	assert.equal(group.trials.length,2);assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	assert.deepEqual(records.first.packages,records.second.packages);return {group,records};
}
