/**
 * @file Join the six Perl signature applications to the old and repaired hosted archives.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {perlSignatureKeys} from "./candidate-perl-signature-cells.mjs";
import {perlSignatureProducer,repairedPerlSignatureProducer} from "./candidate-perl-signature-replay.mjs";
import {perlSignatureSpec} from "./candidate-perl-signatures.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const routes=["ordinary-source","reviewed-ir"],suites=["defaults","dependent","specializations"];
const pins={
	"defaults-ordinary-control": "bf80ab75db8d5a3887c8d2aa7fb9a1a11d2dffc1b7541f72e8e55df9b7b7dc5d"
	, "defaults-ordinary-repair": "d0128951308c6a6c6112e89450a8b5f6cea3b93093290c91411dc0cae4bd0844"
	, "defaults-reviewed-control": "6cc98b9321a9c79b5493b371b43b3c9f45a4b3bc9a9a6d305c259a83aa7a0346"
	, "defaults-reviewed-repair": "3dedd6504f8850b0bfd92fd0be3e98b8343828eb2c4f1e70c2e231c020f41d23"
	, "dependent-ordinary-control": "2850b2f7164b47ffb0faef67f95883e7e2f980374becac560d1cd1ae762264d0"
	, "dependent-ordinary-repair": "1b581f2cf32628923a350538312eda503bdf4ffe5a38094b42719ffc4ed88dc4"
	, "dependent-reviewed-control": "d89604723bffd3f6e8899a4253a539278317c240c664502d9ee4b14751027fe6"
	, "dependent-reviewed-repair": "543afba46f8d942d367029e30d5720a9135ebef806b6da6c7212f4fffe5a501d"
	, "specializations-ordinary-control": "b567af16fa2d226cfab060d7051ddbcd31d61e56c97e5ffc9b47582a5a1ebc28"
	, "specializations-ordinary-repair": "652a99a6f6d08a818f31f1aeec89df3080c11def977450fc045b01e9f60dbac2"
	, "specializations-reviewed-control": "0adc6ca85655a71fd0a26148cc53c4d2dc84ceb9b57a0d49e94284147f3d54e5"
	, "specializations-reviewed-repair": "a748334feaf2c7a7751298772ab23c07fc8ffc20ce25c02f668d76e74f92d421"
};
const digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const fixture=name=>readFileSync(new URL("../../tests/fixtures/"+name,import.meta.url));
const receiptName=(suite,route,kind)=>`perl-signatures-stock-${suite}-${route==="ordinary-source"?"ordinary":"reviewed"}-${kind}.json`;

/**
 * Check public output, CPAN resolution and relocation for every ABI and XS mode.
 *
 * @param client - Captured outputs and package identities for one suite.
 * @param receipt - Authenticated installed-package receipt.
 * @param suite - Candidate signature suite name.
 */
function checkInstall(client,receipt,suite)
{
	const spec=perlSignatureSpec(suite),caller=sha256(fixture(spec.client)),probe=sha256(fixture("candidate-perl-signatures/"+suite+".pl"));
	assert.deepEqual(Object.keys(client).sort(),["component","installs","runtime"]);
	assert.deepEqual([client.component,client.runtime],[receipt.release.archives.component.sha256,receipt.release.archives.runtime.sha256]);
	assert.equal(client.installs.length,perlProofConfigs.length*perlProofModes.length);
	assert.deepEqual(client.installs.map(x=>[x.configuration,x.mode]),perlProofConfigs.flatMap(abi=>perlProofModes.map(mode=>[abi,mode])));
	for(const row of client.installs)
	{
		assert.deepEqual([row.caller,row.probe,row.checks],[caller,probe,spec.checks]);assert.deepEqual(row.cold,row.relocated);
		assert.equal(row.interpreter.configuration,row.configuration);assert.equal(row.interpreter.executableSha256,receipt.interpreters[row.configuration]);
		digest(row.files);digest(row.resolution);assert.deepEqual(Object.keys(row.traces).sort(),["component","runtime"]);
		for(const role of ["component","runtime"])
		{
			const t=row.traces[role];assert.equal(t.archive,client[role]);digest(t.receipt);digest(t.trace);
			assert.equal(t.operation,row.mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
		}
	}
	assert.equal(receipt.stock.length,perlProofConfigs.length);
	assert.deepEqual(receipt.stock.map(x=>x.abi),perlProofConfigs);
	for(const row of receipt.stock)
	{
		assert.deepEqual(row.tools,cpanResolverToolPins);assert.equal(row.resolutions.length,perlProofModes.length);
		for(const resolution of row.resolutions)checkCpanResolution(resolution,receipt.entries,spec.module,row.tools);
	}
}

/**
 * Check one immutable install receipt against its originating producer and historical suite.
 *
 * @param r - Captured installation evidence.
 * @param old - Pinned historical producer evidence.
 * @param suite - Candidate signature suite name.
 * @param route - Authoring route.
 * @param kind - Whether this is the historical control or repaired installation.
 */
function checkReceipt(r,old,suite,route,kind)
{
	const repair=kind==="repair",producer=repair?repairedPerlSignatureProducer:perlSignatureProducer,ref=old.routes[route];
	assert.deepEqual([r.scope,r.suite,r.route,r.product,r.image],
		[repair?"stock-cpan-signature-repair":"stock-cpan-signature-control",suite,route,repair?workshopPackageProduct:corpusCandidate,perlOwnerAppImage]);
	assert.deepEqual(r.hosted,{run: producer.run,job: producer.job,attempt: 1});
	assert.deepEqual([r.producer.verifier,r.producer.captures.length],
		[producer.verifier,repair?2:0]);digest(r.log);digest(r.upload.digest.slice("sha256:".length));
	assert.ok(Number.isSafeInteger(r.upload.id)&&r.upload.id>0&&Number.isSafeInteger(r.upload.bytes)&&r.upload.bytes>0);
	assert.equal(r.release.receipt,ref.trials.first.release.receipt);assert.deepEqual(r.release,ref.trials.first.release);
	assert.equal(r.entries.length,2);assert.deepEqual(r.entries.map(p=>p.role).sort(),["component","runtime"]);
	assert.deepEqual(Object.keys(r.interpreters).sort(),perlProofConfigs.slice().sort());
	for(const v of Object.values(r.interpreters))digest(v);
	assert.deepEqual(r.producer.observations.map(x=>x.semantic),ref.group.trials.map(x=>x.semantic));
	for(const x of r.producer.observations)
	{digest(x.original);digest(x.semantic);}
	assert.equal(r.client.component,ref.packages.component.archive);assert.equal(r.client.runtime,ref.packages.runtime.archive);
	checkInstall(r.client,r,suite);
}

/**
 * Validate immutable historical and repaired application receipts, then qualify the signature positions.
 *
 * @param bytes - Read an evidence filename relative to the package-repair evidence folder.
 * @param existing - Positions already contributed by other repaired evidence.
 */
export async function installedStockPerlSignatureInstalls(bytes,existing)
{
	const checked=new Set();
	for(const suite of suites)
	{
		const oldRaw=await bytes("../candidate-226b7fe8/cpan-"+suite+".json");
		const old=JSON.parse(oldRaw);const positions=perlSignatureKeys(old,suite);assert.equal(oldRaw.toString(),canonicalJson(old));
		for(const route of routes)
		{
			const pair=[];
			for(const kind of ["control","repair"])
			{
				const key=suite+"-"+(route==="ordinary-source"?"ordinary":"reviewed")+"-"+kind,name=receiptName(suite,route,kind),raw=await bytes(name);
				assert.equal(sha256(raw),pins[key],name);const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));
				checkReceipt(r,old,suite,route,kind);pair.push(r);
			}
			const [control,repaired]=pair;
			for(const key of ["release","entries","image","interpreters","stock"])assert.deepEqual(repaired[key],control[key],suite+"/"+route+" "+key);
			const publicClient=r=>{
				const client=structuredClone(r.client);
				for(const row of client.installs)delete row.files;
				return client;
			};
			assert.deepEqual(publicClient(repaired),publicClient(control),suite+"/"+route+" public output");
		}
		for(const position of positions)
		{
			assert.ok(!existing.has(position),"already credited by another repaired receipt: "+position);
			assert.ok(!checked.has(position),"duplicate Perl signature position: "+position);checked.add(position);
		}
	}
	assert.equal(checked.size,10);
	return [...checked].sort();
}
