/** @file Reinstall an original or repaired signature route by module name on each Perl ABI. */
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
import {fetchPerlSignatureOrigin,perlSignatureProducer,repairedPerlSignatureProducer,replayPerlSignatureRoute} from "./lib/candidate-perl-signature-replay.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {perlSignatureInputs,perlSignatureObserved,perlSignatureSpec} from "./lib/candidate-perl-signatures.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./lib/repaired-perl-owned-installs.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";
const [checkout,binsPath,suite,route,out,saved,...extra]=repair?args.slice(1):args;
assert.ok(out&&!extra.length&&["ordinary-source","reviewed-ir"].includes(route),"Expected [--repair] PRODUCT_CHECKOUT PERL_ROOT SUITE ROUTE NEW_FILE [ORIGINAL_ZIP]");
const kit=await realpath(checkout),bins=await realpath(binsPath),repo=fileURLToPath(new URL("../",import.meta.url)),s=perlSignatureSpec(suite);
const git=(...args)=>execFileSync("git",args,{cwd: kit,maxBuffer: 16<<20});
const product=repair?workshopPackageProduct:corpusCandidate,producer=repair?repairedPerlSignatureProducer:perlSignatureProducer;
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const oldRaw=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/cpan-"+suite+".json")),old=JSON.parse(oldRaw);perlSignatureKeys(old,suite);
assert.equal(sha256(oldRaw),{defaults: "38a6b2ea3ea8b47cc1d334d4210fba41520f45063b48ea955b049a52d4550f48",dependent: "0af717ebd656c10c6bda8b4cbe28b3ab829232272a69d29a7f12f0a30f059202",specializations: "e5960a2011f81023391312af2a11c1f8b88691e9e0bfad097defe4332daf201d"}[suite]);
const origin=fetchPerlSignatureOrigin(suite,repair),upload=origin.uploads[route],v={id: upload.id,bytes: upload.size_in_bytes,digest: upload.digest},ref=old.routes[route];
assert.deepEqual(origin.hosted,{run: producer.run,job: producer.job,attempt: 1});
if(!repair)assert.deepEqual([origin.log,origin.comparison[suite],v],[old.log,old.comparison,old.hosted.uploads[route]]);
const inputs=await perlSignatureInputs(kit,suite,product),caller=join(kit,"tests/fixtures",s.client),probe=join(repo,"tests/fixtures/candidate-perl-signatures",suite+".pl");
assert.deepEqual([await readFile(caller),await readFile(probe)],[inputs.client.perl,inputs.bounds.perl]);
const worker=join(repo,"scripts/stock-perl-packet-client.mjs"),helpers=cpanConsumerModules(kit,["tests/helpers/checked-record-perl-install.mjs","tests/helpers/copied-fixture-install.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs","src/build/native-artifacts.mjs"]);
for(const p of helpers)assert.deepEqual(await readFile(p),git("show","HEAD:"+relative(kit,p)));
if(out==="--verify-inputs")
{
	assert.equal(saved,undefined);
	for(const abi of perlProofConfigs)assert.ok((await readFile(join(bins,abi,"bin/perl"))).length>0);
	console.log("Authenticated",suite,route,"original upload",upload.id,"and both downstream programs");process.exit(0);
}
const result=await withBoundedCandidateArchive(upload,saved??null,240,async root=>{
	const {group,records}=await replayPerlSignatureRoute(root,suite,route,producer.verifier,origin,inputs);
	if(!repair)assert.deepEqual({group,packages: records.first.packages,trials: {first: records.first.trial,second: records.second.trial}},ref);
	else
{
		assert.deepEqual(records.first.packages,{...ref.packages,interpreters: group.tools.executables});
		assert.deepEqual(group.bounds,ref.group.bounds);assert.deepEqual(group.trials.map(t=>t.semantic),ref.group.trials.map(t=>t.semantic));
		for(const pass of ["first","second"])
{
			const t=records[pass].trial;assert.deepEqual(t.release,ref.trials[pass].release);
			checkPerlInstallBindings(t.clients.perl,records[pass].packages,group.tools.executables);
}
}
	const producerData={
		verifier: producer.verifier
		, group: sha256(canonicalJson(group))
		, comparison: origin.comparison[suite]
		, observations: group.trials
		, captures: repair?["first","second"].map(pass=>records[pass].trial.capture):[]};
	const handoff=join(root,"handoff"),file=join(handoff,"package-set-receipt.json"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: file});
	const rel=ref.trials.first.release;assert.equal(result.receiptSha256,rel.receipt);
	const common=[
		worker
		, ...helpers
		, ...cpanConsumerModules(repo,[worker])
		, caller
		, probe
		, file
		, file+".sha256"
		, "/usr/bin/cpanm"
		, "/usr/share/perl5"
		, ...receipt.packages.map(p=>join(handoff,p.artifacts[0].path))];
	const expected=ref.trials.first.clients.perl,client={component: expected.component,runtime: expected.runtime,installs: []},stock=[],interpreters={};
	for(const abi of perlProofConfigs)
{
		const app=runOfflineCpanConsumer(worker,[kit,handoff,bins,suite,abi,rel.receipt,caller,probe,"--signature"],[...common,join(bins,abi)],perlOwnerAppImage);
		assert.deepEqual([app.abi,app.tools,app.expected,app.suite,app.client.component,app.client.runtime],[abi,cpanResolverToolPins,rel.receipt,suite,client.component,client.runtime]);
		const obs=perlSignatureObserved(suite,inputs,"perl",app.client,[abi]);assert.equal(obs.observations.length,2);assert.equal(app.resolutions.length,2);
		for(const [i,row] of app.client.installs.entries())
{
			const resolved=app.resolutions[i];assert.equal(row.resolution,sha256(canonicalJson(resolved)));
			checkCpanResolution(resolved,receipt.packages,s.module,app.tools);client.installs.push(row);
}
		interpreters[abi]=sha256(await readFile(join(bins,abi,"bin/perl")));stock.push({abi,tools: app.tools,resolutions: app.resolutions});
		console.log("Verified stock CPAN signatures and relocation",suite,route,abi);
}
	checkPerlInstallBindings(client,{...ref.packages,interpreters},interpreters);
	assert.deepEqual(perlSignatureObserved(suite,inputs,"perl",client),perlSignatureObserved(suite,inputs,"perl",expected));
	return {
		scope: repair?"stock-cpan-signature-repair":"stock-cpan-signature-control"
		, suite
		, route
		, product
		, hosted: origin.hosted
		, log: origin.log
		, upload: v
		, producer: producerData
		, release: rel
		, entries: receipt.packages
		, image: perlOwnerAppImage,interpreters,stock,client};
});
const bytes=canonicalJson(result);await writeFile(out,bytes,{flag: "wx"});console.log("Verified",result.client.installs.length,"independent CPAN installs",sha256(bytes));
