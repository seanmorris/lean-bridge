/** @file Reconstruct source, authenticate both installed distributions and replay all 64 original XS traces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {qualifyPerlTracePair,verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {perlTariffClients,perlTariffModule,perlTariffSites,checkTariffRuntime,tariffOptions,tariffHash} from "./lib/candidate-perl-tariff.mjs";
const [checkout,destination,...rest]=process.argv.slice(2);assert.ok(checkout&&destination&&!rest.length);
const out=resolve(destination),cwd=await realpath(checkout);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",corpusCandidate+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const load=f=>import(pathToFileURL(join(cwd,f)).href),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {prepareStagedQuoteProject,checkStagedQuoteIdentities}=await load("tests/helpers/staged-quote-project.mjs");
const clients=perlTariffClients(get),caller=sha256(clients["tariff-fields.pl"]),passes=["first","second"],routes=["ordinary","reviewed"];
const lane={tag:"perl-tariff",run:48329192092,job:148392605689,verifier:"04d252d24fd45aea33ef1247523b407c6b0b4e8d",workflow:"candidate-perl-tariff.yml",
	title:"Run installed Tariff functions and Ticket exchanges on four Perl ABIs",
	setup:["Check out the verifier","Check out the immutable candidate","Check immutable inputs and install pinned Lean","Verify or build four version and threading combinations"],
	execution:"Build twice and run the four original Perl applications before and after relocation"};
const keys=["control",...passes.flatMap(p=>routes.map(r=>p+"-"+r))],{uploads,pins,events,log}=namedCandidateUploads(lane,keys,k=>
	k==="control"?"Retain CPAN Tariff install traces and comparison":"Retain "+k.replace("-"," ")+" CPAN Tariff release");
const json=async path=>{const b=await readFile(path),x=JSON.parse(b);assert.equal(b.toString(),canonicalJson(x));return x;};
const result=await withBoundedCandidateArchive(uploads.control,null,16,async control=>{
	const c=await json(join(control,"comparison.json")),paths=["comparison.json"],facts={},observations=[],checks=[];
	assert.deepEqual([c.candidate,c.verifier,c.clients],[corpusCandidate,lane.verifier,Object.fromEntries(Object.entries(clients).map(([k,b])=>[k,sha256(b)]))]);
	assert.deepEqual(c.facts.first,c.facts.second);
	for(const pass of passes)for(const route of routes){
		const f=c.facts[pass][route],all=[];
		await withBoundedCandidateArchive(uploads[pass+"-"+route],null,200,async pack=>{
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:join(pack,"package-set-receipt.json")});
			assert.equal(result.receiptSha256,f.receipt);assert.equal(receipt.source.treeSha256,f.identity.tree);assert.equal(receipt.packages.length,2);
			assert.deepEqual(await nativeArtifactPaths(pack),["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort());
			const scratch=await mkdtemp(join(tmpdir(),"cpan-tariff-replay-"));let src;
			try{
				const dir=join(scratch,"project");await prepareStagedQuoteProject(dir,route,"cpan",tariffOptions);
				const config=await readFile(join(dir,"lean-bridge.exports.json"));src=await readFile(join(dir,"Owned.lean"));
				const review=route==="reviewed"?sha256(await readFile(join(dir,"api.binding-ir.json"))):null;
				assert.deepEqual(f.identity,{tree:(await inspectLeanProject(dir)).sourceTreeSha256,lean:sha256(src),config:sha256(config),review});
			}finally{await rm(scratch,{recursive:true});}
			const packages={};for(const p of receipt.packages){
				let loader;
				const inspected=await verifiedPerlDistribution(pack,p,perlTariffModule,(files,m)=>{
					if(p.role==="runtime")return;
					const parse=k=>JSON.parse(files.get(k+".json")),ir=parse("binding-ir"),model=parse("model"),native=parse("native-component");
					checkStagedQuoteIdentities(model,ir,receipt.profiles[0],route,tariffOptions);
					assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[f.identity.tree,f.identity.config,f.identity.review]);
					assert.deepEqual(parse("binding-manifest").owned,m.ownedValues);
					assert.deepEqual([m.ownedValues.bindingIrSha256,native.bindingIrSha256,native.runtimeIdentity],[model.bindingIrSha256,model.bindingIrSha256,p.runtimeIdentity]);
					assert.equal(m.ownedValues.componentLibrary,native.library);
					const so=files.get("lib/LeanBridge/TariffQuotes/native/"+native.library);assert.deepEqual(so.subarray(0,4),Buffer.from([127,69,76,70]));
					assert.deepEqual(native.nativeLibrary,{bytes:so.length,sha256:sha256(so)});
					loader=files.get("lib/LeanBridge/TariffQuotes.pm");
					assert.deepEqual(f.detail,{sites:perlTariffSites(ir),ir:sha256(files.get("binding-ir.json")),model:sha256(files.get("model.json")),loader:sha256(loader)});
				});
				assert.deepEqual(f.packages[p.role],{archive:inspected.archive,manifest:tariffHash(inspected.manifest)});
				packages[p.role]={...inspected,tariffLoader:loader};
			}
			const {runtime,component}=packages;assert.equal(component.manifest.runtimeIdentity,runtime.manifest.runtimeIdentity);
			assert.deepEqual(receipt.packages.find(p=>p.role==="component").requires,[{ecosystem:"cpan",name:runtime.manifest.distribution,version:runtime.manifest.version}]);
			for(const configuration of perlProofConfigs)for(const mode of perlProofModes){
				const d=[pass,route,configuration,mode].join("/"),dir=join(control,d);
				for(const n of ["runtime-install","runtime-trace","component-install","component-trace","installed-files","report"])paths.push(d+"/"+n+".json");
				const {row,abis}=await qualifyPerlTracePair({dir,configuration,mode,caller,packages});assert.deepEqual(abis[0],abis[1]);
				checkTariffRuntime(row.cold,row.interpreter.identity);assert.deepEqual(row.relocated,row.cold);
				const receipt=await json(join(dir,"component-install.json"));
				assert.equal(row.cold.fields.installReceiptSha256,sha256(JSON.stringify(JSON.parse(canonicalJson(receipt)))+"\n"));
				all.push(tariffHash(row));observations.push({pass,route,configuration,mode,interpreter:row.interpreter.executableSha256,files:row.files,traces:row.traces,execution:tariffHash(row.cold),report:tariffHash(row)});
				checks.push(pass+"/"+route+" "+configuration+" "+mode);
			}
		});assert.deepEqual(all,c.installs[pass][route]);facts[route]=f;
		console.log("Verified "+pass+" "+route+" Tariff: eight actual CPAN installs and sixteen package traces");
	}
	const comparison=tariffHash(c);checks.push("Verified two CPAN Tariff releases and all 32 installed applications: "+comparison);
	assert.deepEqual(events.filter(s=>/^(first|second)\/(ordinary|reviewed) 5\.|^Verified two CPAN Tariff releases/u.test(s)),checks);
	assert.deepEqual(await nativeArtifactPaths(control),paths.sort());return {comparison,facts,observations,clients:c.clients};
});
const compact=canonicalJson({schemaVersion:1,scope:"installed-cpan-tariff",candidate:corpusCandidate,verifier:lane.verifier,...result,
	hosted:{run:lane.run,job:lane.job,attempt:1,uploads:pins},log:sha256(log)});await writeFile(out,compact,{flag:"wx"});console.log("Verified original CPAN Tariff evidence: "+sha256(compact));
