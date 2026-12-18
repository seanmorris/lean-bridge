/** @file Bind the component-only CPAN reinstall to the exact two reproducible Fin releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {downloadOwnedCandidateZip} from "./owned-candidate-replay.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {verifiedPerlDistribution,qualifyPerlTracePair} from "./candidate-perl-proof-install-check.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {inspectPerlFinBuilds,verifiedPerlFinPositions} from "./successor-perl-fin.mjs";

const parent=new URL("../../docs/evidence/successor-c601940/perl-fin-replies-hosted.json",import.meta.url);
export const parentFinReceipt="4230114330eef6e737fba880e62fd68767671848cecfb921d2bfe69754f6bcbd";
const hash=v=>sha256(canonicalJson(v));
/**
 * Reject substitute evidence before looking up or downloading a release.
 *
 * @param raw - Exact bytes of the independently verified original hosted receipt.
 */
export function authenticatedFinParent(raw)
{
	assert.equal(sha256(raw),parentFinReceipt);const r=JSON.parse(raw);verifiedPerlFinPositions(r);return r;
}
/**
 * Check the original artifact metadata before downloading it.
 *
 * @param p - Reviewed parent receipt; the API may not substitute another artifact.
 */
function originalUpload(p)
{
	const h=p.hosted,a=JSON.parse(corpusApi("artifacts/"+h.upload));
	assert.deepEqual([a.id,a.digest,a.size_in_bytes,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[h.upload,h.digest,h.bytes,h.run,p.verifier,false]);return a;
}
/**
 * Fetch only the bounded original archive, before running downstream installation.
 *
 * @param output - New file for the token-bearing download step, separate from installation.
 */
export async function fetchFinZip(output)
{
	const p=authenticatedFinParent(await readFile(parent));await downloadOwnedCandidateZip(originalUpload(p),output);
}
/**
 * Compare one installer to both original author builds; require the actual callback
 * observations, current ABI and the exact distribution digests, not just a green TAP.
 *
 * @param parent - Previously authenticated 32-install baseline.
 * @param route - Ordinary or reviewed input.
 * @param abi - Current interpreter configuration.
 * @param mode - Prebuilt-only or build-xs.
 * @param row - Original report of the new stock resolver installation.
 */
export function finInstallMatches(parent,route,abi,mode,row)
{
	assert.ok(["ordinary","reviewed"].includes(route)&&perlProofConfigs.includes(abi)&&perlProofModes.includes(mode));
	const old=parent.report.runs.filter(r=>r.route===route&&r.abi===abi&&r.mode===mode);
	assert.deepEqual(old.map(r=>r.pass),["first","second"]);
	assert.deepEqual([row.configuration,row.mode,row.interpreter.configuration],[abi,mode,abi]);assert.match(row.interpreter.executableSha256,/^[a-f0-9]{64}$/u);
	for(const r of old)
	{
		assert.deepEqual([row.caller,row.interpreter.identity,row.validChecks,row.locations],[r.caller,r.interpreter.identity,9,["initial","relocated"]]);
		assert.deepEqual(row.observations,parent.report.samples[r.observations]);
		for(const role of ["runtime","component"])assert.deepEqual([row.traces[role].operation,row.traces[role].archive],[r.traces[role].operation,r.archives[role]]);
	}
	assert.match(row.resolution,/^[a-f0-9]{64}$/u);
}
/**
 * The retained ZIP is data: authenticate its reviewed digest before executing any installer from it.
 *
 * @param saved - Optional existing original ZIP, never modified.
 * @param use - Called only after the original release and trace inventory checks.
 */
export async function withPerlFinParent(saved,use)
{
	const p=authenticatedFinParent(await readFile(parent)),h=p.hosted;
	const a=saved?{id: h.upload,digest: h.digest,size_in_bytes: h.bytes}:originalUpload(p);
	return withBoundedCandidateArchive(a,saved,180,async root=>{
		const releases=join(root,"releases"),r=await inspectPerlFinBuilds(releases,join(root,"report.json"),join(root,"report.json.installs"),p.product);
		assert.deepEqual(await nativeArtifactPaths(root),r.inventory);assert.equal(r.reportSha,p.reportSha);assert.deepEqual(r.report,p.report);
		const pairs={};
		for(const route of ["ordinary","reviewed"])
		{
			const handoff=join(releases,"first",route),{packages}=JSON.parse(await readFile(join(handoff,"package-set-receipt.json")));
			const verified={};for(const pkg of packages)verified[pkg.role]=await verifiedPerlDistribution(handoff,pkg,"LeanBridge::FinReplies");
			pairs[route]={handoff,packages,verified};
		}
		return use(p,pairs);
	});
}

/**
 * Independently read the two XS traces and the exact resolver archive fetches for this row.
 *
 * @param parent - Pinned original receipt.
 * @param pairs - Package sets reconstructed from its actual archive.
 * @param dir - New original install evidence directory.
 * @param route - Ordinary or reviewed input.
 * @param abi - One of four Perl configurations.
 * @param mode - Prebuilt or compile only the XS binding.
 * @param events - Actual installer and Perl executable checksums from this job.
 */
export async function inspectResolvedFin(parent,pairs,dir,route,abi,mode,events)
{
	const {verified,packages}=pairs[route],{row,abis}=await qualifyPerlTracePair({dir,configuration: abi,mode,caller: parent.report.caller["valid.pl"],packages: verified});
	assert.deepEqual(abis[0],abis[1]);finInstallMatches(parent,route,abi,mode,row);
	const raw=await readFile(join(dir,"component-only.json")),resolution=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(resolution));
	assert.equal(sha256(raw),row.resolution);checkCpanResolution(resolution,packages,"LeanBridge::FinReplies",events);
	assert.deepEqual(events.filter(e=>e.startsWith("perl-interpreter "+abi+" ")),["perl-interpreter "+abi+" "+row.interpreter.executableSha256]);
	assert.deepEqual(await nativeArtifactPaths(dir),["component-install.json","component-only.json","component-trace.json","installed-files.json","report.json","runtime-install.json","runtime-trace.json"]);
	return {route,abi,mode,observation: hash(row.observations),interpreter: row.interpreter.executableSha256,files: row.files,traces: row.traces,resolution: row.resolution,report: hash(row)};
}

/**
 * Reconstruct the entire downstream verdict from the per-install evidence.
 *
 * @param parent - Original authenticated CPAN archive receipt.
 * @param pairs - Its two exact release handoffs.
 * @param root - Directory of the fresh installs.
 * @param events - Tool identities from this specific execution.
 */
export async function resolvedFinBatch(parent,pairs,root,events)
{
	const installs=[],files=[];
	for(const route of ["ordinary","reviewed"])for(const abi of perlProofConfigs)for(const mode of perlProofModes)
	{
		const sub=join(route,abi,mode),dir=join(root,sub);
		installs.push(await inspectResolvedFin(parent,pairs,dir,route,abi,mode,events));
		for(const f of await nativeArtifactPaths(dir))files.push(join(sub,f));
	}
	assert.deepEqual(await nativeArtifactPaths(root),files.sort());
	return {scope: "component-only-resolved-perl-fin",product: parent.product,parent: parentFinReceipt,upload: parent.hosted,installs};
}

/**
 * Join a stock cpanm resolution to both original builds, adding corroboration
 * to the existing callback-result positions rather than new ABI-shaped cells.
 *
 * @param r - Receipt from the separately authenticated resolver job.
 * @param p - Original callback replies and repeat-build evidence.
 */
export function resolvedFinPositions(r,p)
{
	const ids=verifiedPerlFinPositions(p),h=r.hosted,b=r.verified;
	assert.deepEqual([r.scope,r.product,r.verifier,h.run,h.job,h.upload,h.attempt],["authenticated-stock-cpan-fin-installs",p.product,"78dab4114cc135bcac6695374f5dc4049581305c",48939843112,150521856376,16602112592,1]);
	assert.deepEqual([h.bytes,h.digest],[126147,"sha256:05c721ba5be5e03b202d3b42eaea9f861f08ea04987a485217f7c70c45847f67"]);
	assert.equal(hash(p),parentFinReceipt);assert.deepEqual([b.scope,b.product,b.parent,b.upload],["component-only-resolved-perl-fin",p.product,parentFinReceipt,p.hosted]);
	const expected=["ordinary","reviewed"].flatMap(route=>perlProofConfigs.flatMap(abi=>perlProofModes.map(mode=>[route,abi,mode])));
	assert.deepEqual(b.installs.map(i=>[i.route,i.abi,i.mode]),expected);
	for(const i of b.installs)
	{
		for(const k of ["files","report","interpreter","resolution","observation"])assert.match(i[k],/^[a-f0-9]{64}$/u);
		const both=p.report.runs.filter(o=>o.route===i.route&&o.abi===i.abi&&o.mode===i.mode);
		assert.deepEqual(both.map(o=>o.pass),["first","second"]);
		for(const o of both)
		{
			assert.equal(i.observation,o.observations);
			for(const role of ["component","runtime"])assert.deepEqual([i.traces[role].archive,i.traces[role].operation],[o.archives[role],o.traces[role].operation]);
		}
	}
	return ids;
}
