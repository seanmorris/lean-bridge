/** @file Independently resolve the exact CPAN handoff by public module, and relocate the installed caller. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {runPerlCallableInstall} from "./candidate-perl-callables.mjs";
import {runPerlRecordInstall} from "./candidate-perl-record-fields.mjs";
import {runPerlStructuredInstall,structuredPerlCaller} from "./candidate-perl-structured.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {resolveCpanComponent} from "./successor-cpan-resolver.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
export const cpanModules={"perl-callables": "LeanBridge::Callables","perl-collections": "LeanBridge::Collections","perl-structured-callables": "LeanBridge::Structured"};
/**
 * Keep the identity of the independent interpreter distinct from the hosted executable.
 * Both must satisfy the same ABI; rebuilding XS must never rebuild the Lean payload.
 *
 * @param options - Verified build, selected ABI/mode and the immutable product's public caller.
 */
export async function reinstallPerlCorpus(options)
{
	const {cwd,root,suite,row,report,configuration,mode,bin}=options;assert.ok(Object.hasOwn(cpanModules,suite));
	assert.ok(perlProofConfigs.includes(configuration)&&perlProofModes.includes(mode));
	const structured=suite==="perl-structured-callables",records=suite==="perl-collections",load=p=>import(pathToFileURL(join(cwd,p)));
	const folder=join(cwd,"tests/fixtures/"+(structured?"structured-callable":records?"collection":"callable")+"-consumers");
	const caller=structured?structuredPerlCaller(n=>readFileSync(join(folder,n))).caller:await readFile(join(folder,"perl.pl"));
	const command=join(bin,configuration,"bin/perl"),host=sha256(await readFile(command)),handoff=join(root,"first",row.path,"handoff");
	const {receipt,result}=await (await load("src/release/package-set-receipt.mjs")).readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,row.receipt);assert.deepEqual(receipt.packages,row.packages);
	const refs=report.reports.filter(r=>r.path===row.path),reference=refs[records||structured?perlProofConfigs.indexOf(configuration):0];
	const before=row.installs.find(x=>x.configuration===configuration&&x.mode===mode);
	if(records||structured)assert.equal(reference.perlSha256,before.interpreter);
	else assert.equal(reference.consumerSha256,sha256(caller));
	const output=await mkdtemp(join(tmpdir(),"lb-named-perl-corpus-"));
	try
	{
		const input={load,configuration,mode,command,handoff,packages: row.packages,caller,output,resolveComponent: resolveCpanComponent,reference,independentHost: host};
		const r=await (structured?runPerlStructuredInstall:records?runPerlRecordInstall:runPerlCallableInstall)(input);
		assert.equal(r.interpreter.executableSha256,host);assert.equal(r.relocated,true);assert.equal(r.caller,sha256(caller));
		const resolution=JSON.parse(await readFile(join(output,"component-only.json"))),events=[];
		for(const file of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])events.push(sha256(await readFile(file))+"  "+file);
		checkCpanResolution(resolution,row.packages,cpanModules[suite],events);
		const archives={},operations=[];for(const role of ["runtime","component"])
		{
			const trace=JSON.parse(await readFile(join(output,role+"-trace.json")));assert.equal(trace.nativePayloadUnchanged,true);
			const archive=row.packages.find(p=>p.role===role).artifacts[0].sha256;assert.equal(r.traces[role].archive,archive);
			archives[role]=archive;operations.push(r.traces[role].operation);
		}
		assert.deepEqual(operations,before.operations);assert.deepEqual(operations,Array(2).fill(mode==="build-xs"?"generated-xs-only":"prebuilt-xs"));
		const semantic=records||structured?r.semantic:r.stdout;assert.equal(semantic,records||structured?before.semantic:before.stdout);
		if(!records&&!structured)assert.deepEqual([r.result.abiKey,r.relocatedStdout],[before.abi,semantic]);
		return {configuration,mode,host,abi: r.interpreter.identity,hostedInterpreter: before.interpreter,caller: r.caller,archives,operations,semantic,files: r.files,resolution: sha256(canonicalJson(resolution)),requested: resolution.requested,installed: resolution.installed};
	}
	finally
	{await rm(output,{recursive: true});}
}
