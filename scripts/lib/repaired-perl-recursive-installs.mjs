/** @file Qualify named CPAN restores, XS provenance, and the recursive application on every original ABI. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {perlProofConfigs as abis,perlProofModes as modes} from "./candidate-perl-proof.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {perlRecursiveHistoryPin} from "./repaired-perl-recursive-inputs.mjs";
import {checkRecursivePerlCaptures} from "./repaired-perl-recursive-builds.mjs";
const hash=x=>sha256(canonicalJson(x)),digest=x=>assert.match(x,/^[a-f0-9]{64}$/u);
export const recursivePerlInstallControlPin="b71cd91d2438741c8833f83956e948290494a475817484a1310e8b1bc41a6f38";
export const recursivePerlBuildPin="516a0203bef01e7ba777e43a81127137c6eb6557690be91d714f716f1ab2cbee";
/**
 * Authenticate the recursive Perl installations and return distinct positions.
 *
 * @param bytes - Read a retained receipt by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedRecursivePerl(bytes,existing)
{
	const history=await bytes("../candidate-226b7fe8/perl-recursive.json");assert.equal(sha256(history),perlRecursiveHistoryPin);const old=JSON.parse(history);
	const r=readRecursivePerlBuilds(await bytes("perl-recursive-builds.json"),old),before=await bytes("perl-recursive-install-control.json"),after=await bytes("perl-recursive-installs.json");
	assert.equal(sha256(before),recursivePerlInstallControlPin);assert.equal(sha256(after),"4b1f939e94298e3de6f177d334548669c37d4cefff8dfc0c2d07d55d3880ebec");
	return namedRecursivePerlPositions(old,JSON.parse(before),r,JSON.parse(after),existing);
}
/**
 * Both archived cold builds and the 16 mode/ABI producer calls are a prerequisite, not independent install credit.
 *
 * @param raw - Raw bytes of the installed release receipt.
 * @param history - Original producer records for the release.
 */
export function readRecursivePerlBuilds(raw,history)
{
	assert.equal(sha256(raw),recursivePerlBuildPin);assert.equal(hash(history),perlRecursiveHistoryPin);
	const r=JSON.parse(raw);assert.equal(r.candidate,workshopPackageProduct);assert.equal(r.scope,"repaired-four-abi-installed-recursive-cpan");
	assert.deepEqual(r.hosted,{
		attempt: 1
		, run: 49070967501
		, job: 150944181203
		, upload: 16659080886
		, bytes: 110001027
		, digest: "sha256:cdb4a09df34d0861c888cf2837817e2af4f55c07cd01ee9dc42e062b10e19620"});
	assert.equal(r.log,"7c6e965ec3808784a799865e57cf5408a01b8b137fd074a9dbc1e907b40675cf");
	checkRecursivePerlCaptures(r.captures,r.rows);
	for(const [i,row] of r.rows.entries())
	{
		const normalized=v=>({...v,installs: v.installs.map(mode=>withoutEvidenceFields(mode,"interpreter"))});
		assert.deepEqual(normalized(row),normalized(history.rows[i]));
	}
	return r;
}
/**
 * Verify named Perl installations against the recursive package receipts.
 *
 * @param producer - Verified producer receipt.
 * @param receipt - Authenticated package receipt.
 */
export function checkNamedRecursivePerl(producer,receipt)
{
	const pin=hash(producer),product=producer.candidate;
	if(product===corpusCandidate)assert.equal(pin,perlRecursiveHistoryPin);
	else
	{assert.equal(product,workshopPackageProduct);checkRecursivePerlCaptures(producer.captures,producer.rows);}
	assert.deepEqual([receipt.schemaVersion,receipt.product,receipt.pin,receipt.routes.map(x=>x.source.route),producer.rows.map(r=>r.path)],
		[1,product,pin,["ordinary-source","reviewed-ir"],["ordinary-source","reviewed-ir"]]);
	const hosts=new Map(),moduleHashes=new Map();
	for(const [i,{source: s,resolution,calls}] of receipt.routes.entries())
	{
		const r=producer.rows[i];
		assert.deepEqual([s.route,s.product,s.pin,s.caller,s.receipt],[r.path,product,pin,producer.programs.recursive,r.receipt]);
		assert.equal(s.caller,r.sites.source);assert.equal(s.caller,"3bb8d3c1ac8f4477194d3062a38b83305b750a50ddb3fdbca6dc10b3fb86c4f3");
		assert.deepEqual(s.packages.map(p=>p.role),["component","runtime"]);
		checkCpanResolution(resolution,s.packages,"LeanBridge::Recursive",cpanResolverToolPins);
		for(const p of s.packages)
		{const k=r.packages[p.role];assert.deepEqual([p.name,p.version,p.runtimeIdentity,p.profile,p.artifacts],
			[k.name,k.version,k.runtime,"native-library-v1",[k.archive]]);}
		assert.deepEqual(s.abis,Object.fromEntries(r.installs.map(x=>[x.configuration,x.abi])));
		assert.deepEqual(Object.keys(s.observations).sort(),abis.flatMap(a=>modes.map(m=>a+"/"+m)).sort());assert.deepEqual(calls.map(c=>c.configuration),abis);
		for(const c of calls)
		{
			const a=c.configuration;assert.deepEqual([c.route,c.sourcePin,c.caller,c.image,c.rows.map(v=>v.mode)],[r.path,hash(s),s.caller,perlOwnerAppImage,modes]);
			for(const v of c.rows)
			{
				const k=a+"/"+v.mode,refs=r.installs.filter(x=>x.configuration===a&&x.mode===v.mode);assert.equal(refs.length,1);const [ref]=refs;
				assert.equal(v.interpreter.configuration,a);assertCheckedRecordPerlIdentity(a,v.interpreter.identity);digest(v.interpreter.executableSha256);
				if(hosts.has(a))assert.deepEqual(v.interpreter,hosts.get(a));else hosts.set(a,v.interpreter);
				assert.deepEqual(Object.keys(v.traces).sort(),["component","runtime"]);assert.equal(v.resolution,hash(resolution));digest(v.files);
				for(const [role,t] of Object.entries(v.traces))
				{
					const pkg=r.packages[role];assert.deepEqual([t.archive,t.manifest,t.abi,t.operation],[pkg.archive.sha256,pkg.manifest,ref.abi,v.mode==="build-xs"?"generated-xs-only":"prebuilt-xs"]);
					for(const pass of ["first","second"])
					{
						const orig=producer.originals[pass].installRecords[[r.path,a,"prebuilt-only"].join("/")];
						assert.equal(t.prebuilt,orig.xs[role]);
					}
					digest(t.trace);digest(t.xs);if(v.mode==="prebuilt-only")assert.equal(t.xs,t.prebuilt);
				}
				assert.deepEqual(Object.keys(v.installed.modules).sort(),["LeanBridge/Recursive.pm","LeanBridge/Runtime.pm"]);
				for(const [n,h] of Object.entries(v.installed.modules))
				{digest(h);const key=r.packages[n.includes("Runtime")?"runtime":"component"].archive.sha256;
					if(moduleHashes.has(key))assert.equal(h,moduleHashes.get(key));else moduleHashes.set(key,h);}
				const threaded=a.endsWith("-threaded"),expected={checks: threaded?206:204,perl: "v"+a.split("-")[0],threaded,identities: 0};
				assert.equal(ref.outcome.checks,expected.checks);assert.deepEqual(s.observations[k],expected);assert.deepEqual(v.installed.result,expected);assert.deepEqual(v.relocated,v.installed);
			}
		}
	}
}

/**
 * No credit for a stock install or a successful hosted run in isolation.
 *
 * @param old - Original package record for the same author routes.
 * @param before - Named installations for the original packages.
 * @param current - Repaired package producer.
 * @param after - Named installations for the repaired packages.
 * @param existing - Positions already credited to other installations.
 */
export function namedRecursivePerlPositions(old,before,current,after,existing)
{
	assert.equal(hash(before),recursivePerlInstallControlPin);
	assert.equal(old.candidate,corpusCandidate);assert.equal(current.candidate,workshopPackageProduct);
	assert.deepEqual([current.scope,current.verifier,current.suite,current.schemaVersion,current.test,current.trees,current.probes,current.programs],
		["repaired-four-abi-installed-recursive-cpan","f9902d73c758048ca7466a88c93f0e21bc9aed3a",old.suite,1,old.test,old.trees,old.probes,old.programs]);
	assert.deepEqual(current.inputs,{...old.inputs,"docs/consume/perl.md": "bd6501fc3c30c6e8cb938f5dd5b06764b6c44f56ee71272c48bb760672fa9ebb"});
	const {candidate,verifier,suite,test,rows,captures}=current;
	assert.equal(hash({candidate,verifier,suite,test,rows,captures}),current.comparison);
	assert.equal(current.hosted.attempt,1);assert.notEqual(current.hosted.run,old.hosted.run);assert.notEqual(current.hosted.upload,old.hosted.upload);digest(current.log);
	checkNamedRecursivePerl(old,before);checkNamedRecursivePerl(current,after);
	const ids=[];
	for(const [i,r] of rows.entries())
	{
		const was=old.rows[i],project=o=>o.installs.map(v=>withoutEvidenceFields(v,"interpreter"));
		// Author models, exact archives, ABI/mode observations and public callback sites must agree.
		assert.deepEqual({...r,installs: project(r)},{...was,installs: project(was)});
		const a=before.routes[i],b=after.routes[i];assert.deepEqual(b.resolution,a.resolution);
		for(const [j,call] of b.calls.entries())for(const [k,v] of call.rows.entries())
		{
			const earlier=a.calls[j].rows[k];assert.deepEqual([v.installed,v.relocated,v.interpreter],[earlier.installed,earlier.relocated,earlier.interpreter]);
			for(const role of ["component","runtime"])
			{
				const x=v.traces[role],y=earlier.traces[role];
				for(const f of ["archive","manifest","abi","prebuilt","operation"])assert.equal(x[f],y[f]);
				if(v.mode==="prebuilt-only")assert.equal(x.xs,y.xs);
			}
		}
		for(const [shape,cases] of [["recursive",r.sites.contract.recursive],["alias",["callback-parameter","callback-result"]]])
			for(const position of cases)ids.push(["perl",shape,r.path,position].join("/"));
	}
	assert.equal(new Set(ids).size,12);for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
