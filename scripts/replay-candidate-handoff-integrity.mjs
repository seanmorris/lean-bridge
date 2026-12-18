/** @file Test stale, corrupted and incompatible handoffs with the pinned candidate's receipt verifiers. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import { copyFile,link,mkdir,mkdtemp,open,readFile,realpath,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname,join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { archiveDigest } from "./lib/candidate-oracle-handoff.mjs";

const [checkout,npmZip,nugetZip,out,...extra]=process.argv.slice(2); assert.ok(out && !extra.length);
const cwd=await realpath(checkout), git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),corpusCandidate); assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const evidence=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url), ledger=JSON.parse(await readFile(new URL("ledger.json",evidence)));
assert.equal(ledger.candidate,corpusCandidate);
const work=await mkdtemp(join(tmpdir(),"vo1224-integrity-")), results={};
const save=async(path,bytes)=>{await mkdir(dirname(path),{recursive: true}); await writeFile(path,bytes,{flag: "wx"});};
try
{
	for(const [name,zip,file,pin] of [
		["npm",npmZip,"npm-direct-corpus",ledger.npmDirectCorpus["npm-direct-corpus"]]
		, ["nuget",nugetZip,"nuget-corpus",ledger.nugetCorpus.sha256]
	]){
		const npm=name==="npm", base=await readFile(new URL(file+".json",evidence));
		assert.equal(sha256(base),pin); const receipt=JSON.parse(base); assert.equal(receipt.candidate,corpusCandidate);
		const upload=receipt.hosted.artifact; assert.equal(await archiveDigest(zip),upload.sha256);
		const api=npm ? "component-package-receipt" : "package-set-receipt", receiptName=api+".json";
		const module="src/release/"+api+".mjs";
		const checker=await import(pathToFileURL(join(cwd,module)));
		const verify=npm ? checker.verifyComponentPackageReceipt : checker.verifyPackageSetReceipt;
		const root=join(work,name), ordinary=join(root,"ordinary-source"), reviewed=join(root,"reviewed-ir"), mutations=[];
		let component,runtime,model,good;
		const positive={};
		for(const row of receipt.results.callables)
		{
			const dir=join(root,row.path), prefix=npm ? "callables/first/npm/"+row.path+"/" : "callables/first/"+row.path+"/handoff/";
			const member=k=>execFileSync("unzip",["-p",zip,prefix+k],{maxBuffer: 75<<20});
			const bytes=member(receiptName); assert.equal(sha256(bytes),row.receipt);
			const rp=join(dir,receiptName); await save(rp,bytes); const meta=JSON.parse(bytes);
			if(!npm) await save(rp+".sha256",member(receiptName+".sha256"));
			const archives=npm ? [meta.package.archive,meta.runtime.archive] : [row.archive.path];
			for(const a of archives) await save(join(dir,a),member(a));
			const ok=await verify({receiptPath: rp}); assert.equal(ok.verified,true); assert.equal(ok.receiptSha256,row.receipt);
			positive[row.path]=row.receipt;
			if(row.path==="ordinary-source")
			{
				model=meta; good=rp; component=archives[0]; runtime=npm ? archives[1] : null;
			}
		}
		assert.deepEqual(Object.keys(positive),["ordinary-source","reviewed-ir"]);
		const reject=async(id,receiptPath,artifactRoot,expected)=>{
			await assert.rejects(()=>verify({receiptPath,artifactRoot}),error=>{
				assert.equal(npm ? error.message : error.code,expected,id); return true;
			});
			mutations.push({id,rejected: expected});
		};
		const archiveError=npm ? "package archive differs from the receipt: "+component : "package-set-artifact-mismatch";
		await reject("other-authoring-route",good,reviewed,archiveError);
		const broken=join(root,"corrupted"), path=join(broken,component);
		await mkdir(dirname(path),{recursive: true}); await copyFile(join(ordinary,component),path,constants.COPYFILE_EXCL);
		if(runtime) await link(join(ordinary,runtime),join(broken,runtime));
		const fd=await open(path,"r+"); try
		{
			const b=Buffer.alloc(1); assert.equal((await fd.read(b,0,1,0)).bytesRead,1); b[0]^=1;
			assert.equal((await fd.write(b,0,1,0)).bytesWritten,1);
		}
		finally
		{ await fd.close(); }
		await reject("one-byte-archive-corruption",good,broken,archiveError);
		const altered=structuredClone(model), badMeta=join(root,"incompatible",receiptName);
		if(npm) altered.schemaVersion=999;
		else altered.packages[0].runtimeIdentity=altered.packages[0].runtimeIdentity.replace(/^./u,c=>c==="0" ? "1" : "0");
		const bytes=canonicalJson(altered); await save(badMeta,bytes);
		if(!npm) await save(badMeta+".sha256",sha256(bytes)+"  "+receiptName+"\n");
		await reject(npm ? "unsupported-receipt-schema" : "package-profile-runtime-disagreement",badMeta,ordinary,npm ? "component package receipt version or kind is unsupported" : "package-set-runtime-mismatch");
		if(!npm)
		{
			const badSidecar=join(root,"stale-sidecar",receiptName); await save(badSidecar,await readFile(good));
			await save(badSidecar+".sha256",await readFile(join(reviewed,receiptName+".sha256")));
			await reject("stale-detached-checksum",badSidecar,ordinary,"package-set-sidecar-mismatch");
		}
		// Recheck the original after every negative case; no original archive was changed.
		assert.equal((await verify({receiptPath: good})).receiptSha256,positive["ordinary-source"]);
		results[name]={run: receipt.hosted.runId,artifact: upload.id,zip: upload.sha256,base: pin,checker: git("rev-parse",corpusCandidate+":"+module),positive,mutations};
	}
	const bytes=canonicalJson({schemaVersion: 1,scope: "candidate-handoff-integrity-controls-no-type-positions",candidate: corpusCandidate,results});
	await writeFile(out,bytes,{flag: "wx"}); console.log("Authenticated receipt rejection controls: "+sha256(bytes));
}
finally
{ await rm(work,{recursive: true,force: true}); }
