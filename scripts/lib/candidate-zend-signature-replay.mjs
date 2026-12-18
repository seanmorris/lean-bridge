/** @file Authenticate the two independent package sets and the installed PHP executions for one source route. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkZendSignatureCapture,repairedZendSignatureSources} from "./repaired-zend-signature-build.mjs";
import {assertTrialNames} from "./candidate-trial-handoff.mjs";
import {checkDefaultSites} from "./candidate-managed-defaults.mjs";
import {zendFinArchives} from "./candidate-zend-direct-fin.mjs";
import {openZendPackages,checkZendRecords} from "./candidate-zend-direct-fin-replay.mjs";
import {checkZendSignatureExecutions,verifyZendDefaultDocuments,wrapSignaturePhp,zendSignatureHost as host,zendSignaturePins,zendSignatureRequest,zendSignatureSettings} from "./candidate-zend-signatures.mjs";
import {replaySignatureRoute} from "./candidate-serial-signature-replay.mjs";
import {zendSubtypeSettings,zendSubtypePins,zendSubtypeDeclarations,checkZendSubtypeExecutions,checkShippedZendSubtypeModel} from "./candidate-zend-subtype.mjs";
/**
 * Check the Zend signature caller against the original programs.
 *
 * @param id - Signature suite identifier.
 * @param inputs - Pinned producer and caller inputs.
 * @param client - Installed application observations.
 * @param archives - Expected archive identities.
 */
export function checkZendSignatureClient(id,inputs,client,archives)
{
	return checkZendSignatureClientHashes(id,[sha256(inputs.client[host]),sha256(inputs.bounds[host])],client,archives);
}
/**
 * Verify the recorded caller hashes and installed archives.
 *
 * @param id - Signature suite identifier.
 * @param hashes - Digests of the original and boundary callers.
 * @param hashes."0" - Original application digest.
 * @param hashes."1" - Boundary application digest.
 * @param client - Installed application observations.
 * @param archives - Expected archive identities.
 */
export function checkZendSignatureClientHashes(id,[original,boundary],client,archives)
{
	assert.deepEqual(client.archives,archives);
	assert.deepEqual(client.rows.map(r=>[r.id,r.source]),[["original",original],["boundary",boundary]]);
	assert.notEqual(client.rows[0].record,client.rows[1].record);
	for(const row of client.rows)
	{
		assert.match(row.record,/^[a-f0-9]{64}$/u);
		if(id==="subtype")checkZendSubtypeExecutions(row.id,row.executions);else checkZendSignatureExecutions(id,row.id,row.executions);
	}
	return {archives,observations: client.rows.map(({id,source,executions})=>({id,source,executions}))};
}
/**
 * Replay a Zend signature route and compare the installed applications.
 *
 * @param root - Directory of the extracted upload.
 * @param id - Signature suite identifier.
 * @param route - Author route under test.
 * @param verifier - Revision of the independent verifier.
 * @param origin - Authenticated hosted build.
 * @param inputs - Pinned producer and caller inputs.
 * @param repairedRoots - Previously seen build roots for repaired releases.
 */
export async function replayZendSignatureRoute(root,id,route,verifier,origin,inputs,repairedRoots=null)
{
	const sub=id==="subtype";assert.ok(sub||Object.hasOwn(zendSignaturePins,id));
	const settings=sub?zendSubtypeSettings:zendSignatureSettings(id);
	const sources={};for(const [k,b] of [["original",inputs.client[host]],["boundary",inputs.bounds[host]]])
		sources[k]=Object.fromEntries(["weak","strict"].map(m=>[m,wrapSignaturePhp(b,m)]));
	const {generateCopiedPhpZendAdapter}=await inputs.load("src/backends/php/copied-zend.mjs");
	const declarations=(api,model)=>{
		const zend=generateCopiedPhpZendAdapter(model.bindingIr,{integerBits: 32});
		assert.equal(api,zend["src/Api.php"]);return model.bindingIr.declarations.map(d=>d.id);
	};
	const pins=sub?zendSubtypePins:zendSignaturePins[id],repair=repairedRoots!==null;
	if(repair)assert.ok(!sub&&repairedRoots instanceof Set);
	return replaySignatureRoute(root,id,route,verifier,origin,inputs,{
		host
		, pins: repair?{...pins,sources: repairedZendSignatureSources(inputs.sources,pins.sources)}:pins
		, settings
		, archives: ps=>zendFinArchives(ps,settings[host])
		,
		...repair?{retainSecond: true,checkColdBuild: ({config,pass,trial,release,model,receipt})=>checkZendSignatureCapture(trial.capture,{suite: id,route,pass,tree: release.sourceTree,config: sha256(canonicalJson(config)),review: route==="reviewed-ir"?pins.reviewSha:null,receipt,model,roots: repairedRoots})}:{},
		...sub?{config: inputs.config,declarations: ir=>zendSubtypeDeclarations(ir,inputs.refinements),checkModel: (m,s)=>checkShippedZendSubtypeModel(m,s,inputs,route)}:{}
		, /**
		 * Check the Node release and PHP-Wasm runtime tool digests.
		 *
		 * @param tools - Recorded executable and runtime identities.
		 */
		tools(tools){assert.match(tools.node,/^v22\./u);for(const k of ["lock","nodeSha","chromium","runtime"])assert.match(tools[k],/^[a-f0-9]{64}$/u);}
		, /**
		 * Check the optional parameter compiler output against the selected author inputs.
		 *
		 * @param options - Default parameter trial.
		 * @param options.dir - Trial directory.
		 * @param options.model - Compiled binding model.
		 * @param options.reviewed - Reviewed input for this route.
		 */
		async defaults({dir,model,reviewed}){
			const {optionalParameterPhpWasmRecordNames: names}=await inputs.load("tests/helpers/optional-parameter-packages.mjs");
			const docs={};await assertTrialNames(join(dir,"compiler"),names);
			for(const n of names)docs[n]=await readFile(join(dir,"compiler",n));
			return {fields: checkDefaultSites(model.bindingIr,reviewed?"value0":"arg0"),records: verifyZendDefaultDocuments(docs,model)};
		}
		, /**
		 * Validate the Zend signature handoff against its original binding model.
		 *
		 * @param options - Recorded build and package identities.
		 * @param options.dir - Isolated trial directory.
		 * @param options.handoff - Release directory.
		 * @param options.receipt - Verified package receipt.
		 * @param options.model - Compiled binding model.
		 * @param options.bytes - Original serialized model.
		 * @param options.release - Expected release identity.
		 * @param options.group - Hosted trial group.
		 * @param options.reviewed - Reviewed input for this route.
		 */
		async packages({dir,handoff,receipt,model,bytes,release,group,reviewed}){
			assert.equal(model.schemaVersion,reviewed?3:2);
			const {packages,replayContext: ctx}=await openZendPackages({dir,handoff,receipt,modelBytes: bytes,release,group},{settings: settings[host],declarations,sources,request: sub?inputs.request:k=>zendSignatureRequest(id,k)});
			if(id==="defaults")for(const [n,h] of Object.entries(release.contract.records))
			{
				const packed=ctx.set.files["component/package/compiled/"+n];
				assert.ok(packed,n);assert.equal(packed.sha256,h,n);
			}
			return {packages
				, check: async trial=>{
					const obs=checkZendSignatureClient(id,inputs,trial.clients[host],packages.zend.archives);
					await checkZendRecords(trial,packages,dir,ctx);return obs;
				}
			};
		}
	});
}
