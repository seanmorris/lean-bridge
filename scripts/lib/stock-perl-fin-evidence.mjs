/** @file Count a Perl callback result only when cpanm independently resolved its runtime and both XS modes executed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkPerlFinRepair,originalPerlFinBuilds} from "./repaired-perl-fin-builds.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {finInstallMatches,resolvedFinPositions} from "./successor-perl-fin-install.mjs";
import {verifiedPerlFinPositions} from "./successor-perl-fin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
export const stockPerlFinControlPin="3472bf8c25eb4043e1eb81870004714225ce2272393fec181040c4819470419b";
/**
 * Compare installed Perl Fin calls with the producer and original evidence.
 *
 * @param old - Original package record for the same author routes.
 * @param producer - Verified producer receipt.
 * @param r - Installation evidence for the selected release.
 */
export function checkStockPerlFin(old,producer,r)
{
	const ids=verifiedPerlFinPositions(old);
	if(producer.product===workshopPackageProduct)
	{
		assert.deepEqual([producer.scope,producer.verifier,producer.report.revision,producer.hosted.run,producer.hosted.job,producer.hosted.attempt],["repaired-installed-perl-fin-replies"
			, "3eef1d662db09995c447a7e04da87724d962064f"
			, workshopPackageProduct
			, 49081983578
			, 150978851552
			, 1]);
		assert.equal(hash(producer.report),producer.reportSha);checkPerlFinRepair(old,producer.report);assert.deepEqual(producer.positions,ids);
	}else assert.deepEqual(producer,old);
	assert.deepEqual([r.scope,r.image,r.product,r.producer,r.hosted],["stock-installed-cpan-optional-fin-replies",perlOwnerAppImage,producer.product,hash(producer),producer.hosted]);
	assert.deepEqual(r.groups.map(g=>g.route),["ordinary","reviewed"]);const interpreters={};
	for(const {route,receipt,packages,runs} of r.groups)
	{
		const ref=producer.report.producer.passes.first[route];assert.equal(receipt,ref.receipt);
		assert.deepEqual(packages.map(p=>p.role),["component","runtime"]);const [component,runtime]=packages;
		assert.deepEqual([component.name,component.version,runtime.name,component.requires,runtime.requires],["LeanBridge-FinReplies","0.001","LeanBridge-Runtime",[{name: runtime.name,version: runtime.version,ecosystem: "cpan"}],[]]);
		for(const p of packages)
		{
			assert.deepEqual([p.ecosystem,p.target,p.profile,p.artifacts.length,p.artifacts[0].sha256],["cpan","cpan","native-library-v1",1,ref.archives[p.role]]);
			assert.equal(p.artifacts[0].path,"archives/"+p.name+"-"+p.version+".tar.gz");
		}assert.equal(component.runtimeIdentity,runtime.runtimeIdentity);
		assert.deepEqual(runs.map(p=>p.abi),perlProofConfigs);
		for(const {abi,tools,calls} of runs)
		{
			assert.deepEqual(tools,cpanResolverToolPins);assert.deepEqual(calls.map(c=>c.row.mode),perlProofModes);
			for(const {row,resolution} of calls)
			{
				finInstallMatches(producer,route,abi,row.mode,row);checkCpanResolution(resolution,packages,"LeanBridge::FinReplies",tools);
				assert.equal(hash(resolution),row.resolution);assert.deepEqual(Object.keys(row.traces).sort(),["component","runtime"]);hex(row.files);
				for(const t of Object.values(row.traces))
				{hex(t.receipt);hex(t.trace);}
				if(interpreters[abi])assert.deepEqual(interpreters[abi],row.interpreter);else interpreters[abi]=row.interpreter;
			}
		}
	}
	assert.equal(new Set(Object.values(interpreters).map(v=>v.executableSha256)).size,4);return ids;
}
/**
 * Qualify stock Perl Fin positions against the named and original controls.
 *
 * @param old - Original package record for the same author routes.
 * @param named - Named package evidence for the original routes.
 * @param control - Original installation results used as the comparison baseline.
 * @param producer - Verified producer receipt.
 * @param installed - Observed deployment of the published package.
 * @param existing - Positions already credited to other installations.
 */
export function qualifyStockPerlFin(old,named,control,producer,installed,existing)
{
	assert.equal(hash(control),stockPerlFinControlPin);
	assert.equal(producer.product,workshopPackageProduct);
	assert.deepEqual(producer.hosted,{
		run: 49081983578
		, job: 150978851552
		, attempt: 1
		, upload: 16663390460
		, bytes: 103695126
		, digest: "sha256:0a86cdd0cea9f9fd70bf59dc349c3af1b616bcd7f9071b1a8593611fd82ac4eb"
		, log: "3bb4260e37edcdc23648aba6c828fd8877abcfdb8b05118532847d64424961a9"});
	const ids=checkStockPerlFin(old,producer,installed);
	assert.deepEqual(ids,resolvedFinPositions(named,old));assert.deepEqual(ids,checkStockPerlFin(old,old,control));
	for(const [i,group] of installed.groups.entries())
	{
		const prior=control.groups[i];assert.deepEqual([group.route,group.receipt,group.packages],[prior.route,prior.receipt,prior.packages]);
		for(const [j,run] of group.runs.entries())for(const [k,call] of run.calls.entries())
		{
			const previous=prior.runs[j].calls[k];assert.deepEqual(call.resolution,previous.resolution);
			// CPAN keeps install-specific bookkeeping. qualifyPerlTracePair checks the actual
			// inventory against both payloads; the payload traces, including compiled XS, must match.
			const {files,...observed}=call.row,{files: oldFiles,...baseline}=previous.row;
			hex(files);hex(oldFiles);assert.deepEqual(observed,baseline);
		}
	}
	assert.equal(new Set(ids).size,2);for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
/**
 * Authenticate the Perl Fin controls and installation receipts.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedStockPerlFin(bytes,existing)
{
	const read=async(path,pin)=>{const raw=await bytes(path);assert.equal(sha256(raw),pin);return JSON.parse(raw);};
	return qualifyStockPerlFin(await originalPerlFinBuilds(),
		await read("../successor-c601940/perl-fin-by-name-hosted.json","056312e4799cbd762aab635cc42bdb3743942e83bb9a7e32a5f27bac3cf0e922"),
		await read("perl-fin-stock-install-control.json",stockPerlFinControlPin),
		await read("perl-fin-stock-producer.json","4bc0e73dc6dca050adade943cd84be7e3b77145978903bf850f5687a69fd12af"),
		await read("perl-fin-stock-installs.json","59480f371c009d862c2c8d1c31139a717e6000092a4a84e8a24db9edbdb089f9"),existing);
}
