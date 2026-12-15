/** @file Reopen each producer handoff and run it again without Lean, source, Emscripten, or a producer cache. */
import assert from "node:assert/strict";
import {lstat,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {replaySignatureRoute} from "./candidate-serial-signature-replay.mjs";
import {openZendPackages,checkInstalledZendDeployment,checkZendRecords} from "./candidate-zend-direct-fin-replay.mjs";
import {zendFinArchives} from "./candidate-zend-direct-fin.mjs";
import {checkZendCallbackDeclarations,zendCallbackInstallSources,zendCallbackPins} from "./candidate-zend-refined-callbacks.mjs";
import {checkZendCallbackRows,checkZendCallbackRun} from "./candidate-zend-callback-clients.mjs";

const host="php-wasm",hash=v=>sha256(canonicalJson(v));
/**
 * Select the pinned Zend callback evidence.
 *
 * @param suite - Selected application or signature suite.
 */
export const callbackReplayPins=suite=>({...zendCallbackPins[suite],sources: zendCallbackInstallSources[suite],reviewSha: zendCallbackPins[suite].review});
const phpFiles=["src/Api.php","src/Internal/GraphTypes.php","src/Internal/Native.php","src/Internal/Values.php","src/Internal/Wire.php"];
/**
 * The producer prints one contiguous sha256sum block immediately before each suite.
 *
 * @param events - Ordered events from the hosted job.
 * @param start - Opening marker of the recorded trial.
 * @param previousFinish - End of the previous recorded trial.
 */
export function callbackToolLog(events,start,previousFinish)
{
	const find=f=>events.flatMap((line,i)=>f(line)?[i]:[]);
	const indices=find(line=>line===start);assert.equal(indices.length,1,start);
	const lower=previousFinish?find(line=>line.startsWith(previousFinish)):[-1];assert.equal(lower.length,1);
	const window=events.slice(lower[0]+1,indices[0]);
	const ends=window.flatMap((x,i)=>/^[a-f0-9]{64} {2}build\/candidate-runtime\/php-wasm-runtime\/runtime\.json$/u.test(x)?[i]:[]);
	assert.equal(ends.length,1);const [end]=ends;assert.ok(end>=5);
	const fields=[
		["nodeSha",/\/bin\/node$/u]
		, ["chromium",/\/(?:chrome|chromium)$/u]
		, ["php",/^\/usr\/bin\/php$/u]
		, ["composer",/^\/usr\/bin\/composer$/u]

		, ["lock",/^build\/php-wasm-host\/package-lock\.json$/u]
		, ["runtime",/^build\/candidate-runtime\/php-wasm-runtime\/runtime\.json$/u]];
	return Object.fromEntries(fields.map(([k,p],i)=>{
		const match=/^([a-f0-9]{64}) {2}(.+)$/u.exec(window[end-5+i]);assert.ok(match&&p.test(match[2]),k);return [k,match[1]];
	}));
}
/**
 * Verify PHP callback declarations against the Zend release.
 *
 * @param zend - Zend package evidence.
 * @param set - Expected callback declarations.
 */
export function checkZendCallbackPhp(zend,set)
{
	assert.deepEqual(Object.keys(zend).filter(p=>p.startsWith("src/")&&p.endsWith(".php")).sort(),phpFiles);
	for(const prefix of ["composer/","component/package/compiled/"])
	{
		assert.deepEqual(Object.keys(set.files).filter(p=>p.startsWith(prefix+"src/")&&p.endsWith(".php")).map(p=>p.slice(prefix.length)).sort(),phpFiles);
		for(const path of phpFiles)assert.deepEqual(set.files[prefix+path],{sha256: sha256(zend[path]),bytes: Buffer.byteLength(zend[path])},prefix+path);
	}
}
const normalized=e=>e.executions.map(x=>({at: [x.realm,x.arrangement,x.loading,x.mode].join("/"),observation: x.observation})).sort((a,b)=>a.at.localeCompare(b.at));
/**
 * Summarize an installed callback client and its release archives.
 *
 * @param suite - Selected application or signature suite.
 * @param inputs - Pinned source files and tool inputs.
 * @param client - Downstream application under test.
 * @param archives - Release archives indexed by name.
 */
export function callbackClientSummary(suite,inputs,client,archives)
{
	assert.deepEqual(client.archives,archives);
	assert.deepEqual(client.rows.map(r=>[r.id,r.source]),[["original",sha256(inputs.client[host])],["boundary",sha256(inputs.bounds[host])]]);
	assert.notEqual(client.rows[0].record,client.rows[1].record);
	for(const row of client.rows)
	{assert.match(row.record,/^[a-f0-9]{64}$/u);checkZendCallbackRows(suite,row.id,row.executions);}
	return {archives,observations: client.rows.map(({id,source,executions})=>({id,source,executions}))};
}
/**
 * Reinstall the Zend callback package and run its original client.
 *
 * @param options - Callback handoff, public caller and replay destination.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.receipt - Authenticated package receipt.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.pkg - Package record from the release receipt.
 * @param options.ctx - Verification context for this author route.
 * @param options.row - Recorded observations for one author route.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.pass - First or second isolated build.
 * @param options.suite - Selected application or signature suite.
 * @param options.output - Destination directory for the replay records.
 * @param options.tools - Tools used to compile or run the client.
 */
async function reinstall({inputs,receipt,handoff,pkg,ctx,row,route,pass,suite,output,tools})
{
	const {installedPhpWasmCorpus}=await inputs.load("tests/helpers/type-corpus-php-wasm-install.mjs");
	const {copiedCleanEnvironment}=await inputs.load("tests/helpers/copied-fixture-install.mjs");
	const {copyPackageSetHandoff}=await inputs.load("tests/helpers/package-set.mjs");
	const scratch=await mkdtemp(join(tmpdir(),"lb-zend-callback-install-")),copy=join(scratch,"handoff");
	try
	{
		await copyPackageSetHandoff(handoff,copy);
		const {readVerifiedPackageSetReceipt}=await inputs.load("src/release/package-set-receipt.mjs");
		assert.deepEqual((await readVerifiedPackageSetReceipt({receiptPath: join(copy,"package-set-receipt.json")})).receipt,receipt);
		const clean={...copiedCleanEnvironment,LEAN_BRIDGE_PHP_SOURCE: "/unavailable/php",LEAN_BRIDGE_PHP_EMSDK: "/unavailable/compiler",LEAN_BRIDGE_PHP_COPIED_RUNTIME: "/unavailable/runtime"};
		const id=row.id,result=await installedPhpWasmCorpus({
			t: {diagnostic: console.log}
			, library: {id: "fresh-callback-"+suite+"-"+id}
			, receipt
			, consumer: join(scratch,"consumer"),handoff: copy,packageSet: ctx.set
			, environment: {...clean,CHROMIUM_PATH: process.env.CHROMIUM_PATH
				, LEAN_BRIDGE_PHP: "/usr/bin/php",LEAN_BRIDGE_COMPOSER: "/usr/bin/composer"}
			, clean,sourcePath: route==="ordinary-source"?route:"reviewed-source"
			, fixture: {settings: inputs.settings[host],source: m=>ctx.sources[id][m],request: inputs.request,removeHandoff: true}});
		await assert.rejects(lstat(copy),{code: "ENOENT"});
		checkInstalledZendDeployment(result.phpWasm,id,{...pkg,tools},ctx);checkZendCallbackRun(suite,id,result.phpWasm);
		assert.deepEqual([result.phpWasm.composer.hostSha256,result.phpWasm.composer.composerSha256],[tools.php,tools.composer]);
		if(id==="original")inputs.checkOriginal(result.phpWasm);
		assert.deepEqual(result.observation,result.phpWasm.executions[0].observation);
		assert.deepEqual(normalized(result.phpWasm),row.executions);
		const file=[suite,route,pass,id].join("-")+".json";
		await writeFile(join(output,file),canonicalJson(result),{flag: "wx"});
		return {file,sha256: hash(result),original: row.record,receipt: sha256(await readFile(join(handoff,"package-set-receipt.json")))};
	}finally
	{await rm(scratch,{recursive: true});}
}
/**
 * Replay one Zend callback author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param verifier - Revision of the independent verifier.
 * @param origin - Verified producer and upload identities.
 * @param inputs - Pinned source files and tool inputs.
 * @param output - Destination directory for the replay records.
 */
export async function replayZendCallbackRoute(root,suite,route,verifier,origin,inputs,output)
{
	const sources=Object.fromEntries([["original",inputs.client[host]],["boundary",inputs.bounds[host]]].map(([k,b])=>
		[k,Object.fromEntries(["weak","strict"].map(m=>[m,inputs.adapt(b,m)]))]));
	const {generateCallablePhpGraphZendAdapter}=await inputs.load("src/backends/php/callable-graph-zend.mjs");
	const bytes=async p=>sha256(await readFile(await realpath(p)));
	const tools={
		node: process.version
		, nodeSha: await bytes(process.execPath)
		, chromium: await bytes(process.env.CHROMIUM_PATH)
		, php: await bytes("/usr/bin/php")
		, composer: await bytes("/usr/bin/composer")};
	const fresh=[];
	const validated=await replaySignatureRoute(root,suite,route,verifier,origin,inputs,{
		host,pins: callbackReplayPins(suite),settings: inputs.settings
		, config: inputs.config
		, declarations: ir=>checkZendCallbackDeclarations(suite,ir)
		, contractFromModel: inputs.checkModel
		, archives: ps=>zendFinArchives(ps,inputs.settings[host])
		, /**
		 * Check the Node version and PHP-Wasm tool identities.
		 *
		 * @param t - Tool versions and digests from the trial.
		 */
		tools(t){assert.match(t.node,/^v22\./u);for(const k of ["lock","nodeSha","chromium","runtime"])assert.equal(t[k],origin.tools[suite][k],k);}
		, /**
		 * Check the installed Zend callback packages and declarations.
		 *
		 * @param options - Retained package handoff and author inputs.
		 * @param options.dir - Directory of the extracted trial.
		 * @param options.handoff - Directory containing the release archives.
		 * @param options.receipt - Verified package receipt.
		 * @param options.model - Binding model for the trial.
		 * @param options.bytes - Serialized model bytes.
		 * @param options.release - Original release identity.
		 * @param options.group - Hosted trial group.
		 * @param options.reviewed - Reviewed binding input for this route.
		 */
		async packages({dir,handoff,receipt,model,bytes,release,group,reviewed}){
			assert.equal(model.schemaVersion,reviewed?5:4);
			const zend=generateCallablePhpGraphZendAdapter(model.bindingIr,{finDirections: true});
			const {packages,replayContext: ctx}=await openZendPackages({dir,handoff,receipt,modelBytes: bytes,release,group},{
				settings: inputs.settings[host],sources
				, request: inputs.request
				, /**
				 * Compare the public PHP API with the original generated source.
				 *
				 * @param api - Declarations read from the installed package.
				 */
				declarations(api){assert.equal(api,zend["src/Api.php"]);return release.contract;}});
			// Check all generated public and internal PHP files against both the Composer and embedded npm payloads.
			checkZendCallbackPhp(zend,ctx.set);
			return {packages
				, check: async trial=>{
					const client=trial.clients[host],summary=callbackClientSummary(suite,inputs,client,packages.zend.archives);
					await checkZendRecords(trial,packages,dir,ctx);
					for(const row of client.rows)
					{
						const raw=JSON.parse(await readFile(join(dir,"records",row.id+".json"))).phpWasm;
						assert.deepEqual([raw.composer.hostSha256,raw.composer.composerSha256],[origin.tools[suite].php,origin.tools[suite].composer]);
						fresh.push(await reinstall({inputs,receipt,handoff,pkg: packages.zend,ctx,row,route,pass: trial.pass,suite,output,tools}));
					}
					return summary;
				}
			};
		}
	});
	assert.equal(fresh.length,4);return {...validated,fresh};
}
