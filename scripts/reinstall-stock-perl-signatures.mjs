/** Reinstall one authenticated historical signature route by module name on each Perl ABI. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkPerlInstallBindings} from "./lib/candidate-perl-install-bindings.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {perlSignatureKeys} from "./lib/candidate-perl-signature-cells.mjs";
import {fetchPerlSignatureOrigin,perlSignatureProducer,replayPerlSignatureRoute} from "./lib/candidate-perl-signature-replay.mjs";
import {perlSignatureInputs,perlSignatureObserved,perlSignatureSpec} from "./lib/candidate-perl-signatures.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
const [checkout,binsPath,suite,route,out,saved,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length&&["ordinary-source","reviewed-ir"].includes(route),"Expected ORIGINAL_CHECKOUT PERL_ROOT SUITE ROUTE NEW_FILE [ORIGINAL_ZIP]");
const kit=await realpath(checkout),bins=await realpath(binsPath),repo=fileURLToPath(new URL("../",import.meta.url)),s=perlSignatureSpec(suite);
const git=(...args)=>execFileSync("git",args,{cwd:kit,maxBuffer:16<<20});
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const old=JSON.parse(await readFile(join(repo,"docs/evidence/candidate-226b7fe8/cpan-"+suite+".json")));perlSignatureKeys(old,suite);
const origin=fetchPerlSignatureOrigin(suite),upload=origin.uploads[route],v=old.hosted.uploads[route],ref=old.routes[route];
assert.deepEqual([origin.hosted,origin.log,origin.comparison[suite],upload.id,upload.size_in_bytes,upload.digest],
	[{run:old.hosted.run,job:old.hosted.job,attempt:old.hosted.attempt},old.log,old.comparison,v.id,v.bytes,v.digest]);
const inputs=await perlSignatureInputs(kit,suite),caller=join(kit,"tests/fixtures",s.client),probe=join(repo,"tests/fixtures/candidate-perl-signatures",suite+".pl");
assert.deepEqual([await readFile(caller),await readFile(probe)],[inputs.client.perl,inputs.bounds.perl]);
const worker=join(repo,"scripts/stock-perl-packet-client.mjs"),helpers=cpanConsumerModules(kit,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]);
for(const p of helpers)assert.deepEqual(await readFile(p),git("show","HEAD:"+relative(kit,p)));
if(out==="--verify-inputs"){
	assert.equal(saved,undefined);
	for(const abi of perlProofConfigs)assert.ok((await readFile(join(bins,abi,"bin/perl"))).length>0);
	console.log("Authenticated",suite,route,"original upload",upload.id,"and both downstream programs");process.exit(0);
}
const result=await withBoundedCandidateArchive(upload,saved??null,240,async root=>{
	const {group,records}=await replayPerlSignatureRoute(root,suite,route,perlSignatureProducer.verifier,origin,inputs);
	assert.deepEqual({group,packages:records.first.packages,trials:{first:records.first.trial,second:records.second.trial}},ref);
	const handoff=join(root,"handoff"),file=join(handoff,"package-set-receipt.json"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:file});
	const rel=ref.trials.first.release;assert.equal(result.receiptSha256,rel.receipt);
	const common=[worker,...helpers,...cpanConsumerModules(repo,[worker]),caller,probe,file,file+".sha256","/usr/bin/cpanm","/usr/share/perl5",
		...receipt.packages.map(p=>join(handoff,p.artifacts[0].path))];
	const expected=ref.trials.first.clients.perl,client={component:expected.component,runtime:expected.runtime,installs:[]},stock=[],interpreters={};
	for(const abi of perlProofConfigs){
		const app=runOfflineCpanConsumer(worker,[kit,handoff,bins,suite,abi,rel.receipt,caller,probe,"--signature"],[...common,join(bins,abi)],perlOwnerAppImage);
		assert.deepEqual([app.abi,app.tools,app.expected,app.suite,app.client.component,app.client.runtime],[abi,cpanResolverToolPins,rel.receipt,suite,client.component,client.runtime]);
		const obs=perlSignatureObserved(suite,inputs,"perl",app.client,[abi]);assert.equal(obs.observations.length,2);assert.equal(app.resolutions.length,2);
		for(const [i,row] of app.client.installs.entries()){
			const resolved=app.resolutions[i];assert.equal(row.resolution,sha256(canonicalJson(resolved)));
			checkCpanResolution(resolved,receipt.packages,s.module,app.tools);client.installs.push(row);
		}
		interpreters[abi]=sha256(await readFile(join(bins,abi,"bin/perl")));stock.push({abi,tools:app.tools,resolutions:app.resolutions});
		console.log("Verified stock CPAN signatures and relocation",suite,route,abi);
	}
	checkPerlInstallBindings(client,{...ref.packages,interpreters},interpreters);
	assert.deepEqual(perlSignatureObserved(suite,inputs,"perl",client),perlSignatureObserved(suite,inputs,"perl",expected));
	return {scope:"stock-cpan-signature-control",suite,route,product:corpusCandidate,hosted:origin.hosted,log:origin.log,upload:v,release:rel,entries:receipt.packages,
		image:perlOwnerAppImage,interpreters,stock,client};
});
const bytes=canonicalJson(result);await writeFile(out,bytes,{flag:"wx"});console.log("Verified",result.client.installs.length,"independent CPAN installs",sha256(bytes));
