/** @file Compare the named Perl application results while allowing the release archives themselves to change. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {cpanMirrorEntries} from "./successor-cpan-resolver.mjs";
import {perlCorpusReceipts,perlCorpusObservations,cpanPublicPositions} from "./successor-perl-observations.mjs";
import {successorPerlCorpusLane} from "./successor-perl-corpus.mjs";
import {repairedCpanInputs} from "./repaired-cpan-inputs.mjs";
import {cpanModules} from "./repaired-perl-corpus-installs.mjs";
const hex=h=>assert.match(h,/^[a-f0-9]{64}$/u),roles=["runtime","component"];
const uploaded={
	"perl-callables": [16622927155,209992136,"0e4e649d15d07fafc180c22633c1b6f8bc27a1b705358b5a8215eb9107ec66d4"]
	, "perl-collections": [16623366013,210934447,"e02089b780fa6e0989b8eb250d6cd4d39903607a3b108779fae509200d841e1a"]
	, "perl-structured-callables": [16623011905,213470457,"9498cde0ce23cbd95488d26e1b29cae4e249f908c2f41f615b7e1d08817e34de"]
};
/**
 * Require the exact original first-attempt upload and its build log before crediting a fresh install.
 *
 * @param suite - Selected Perl module family.
 * @param h - Receipt's original hosted delivery.
 * @param log - Content hash of the original runner log.
 */
export function checkCpanUpload(suite,h,log)
{
	assert.ok(Object.hasOwn(uploaded,suite));const [id,bytes,digest]=uploaded[suite];
	assert.deepEqual([h.run,h.job,h.attempt,h.conclusion,h.upload,h.bytes,h.digest],[48982489131,150658351825,1,"success",id,bytes,"sha256:"+digest]);
	assert.equal(log,"bfb391e07a5ecd28a95261caf1b30a6569996f028cf782c98daed8208aed5014");
}
/**
 * Check a physically distinct interpreter against its ABI, its named resolution and original public outputs.
 *
 * @param suite - Actual public module under test.
 * @param caller - Digest of the unmodified Perl program.
 * @param row - Checked package pair and hosted results for the same author route.
 * @param i - Index of the configuration and install mode in the original matrix.
 * @param fresh - Source-free installation and relocation from the exact two archives.
 */
export function checkFreshCpanInstall(suite,caller,row,i,fresh)
{
	const h=row.installs[i],{configuration,mode}=h,module=cpanModules[suite],entries=cpanMirrorEntries(row.packages,module);
	assertCheckedRecordPerlIdentity(configuration,fresh.abi);
	assert.deepEqual([fresh.configuration,fresh.mode,fresh.caller,fresh.hostedInterpreter],[configuration,mode,caller,h.interpreter]);
	for(const d of [fresh.host,fresh.hostedInterpreter,fresh.resolution,fresh.files,fresh.semantic])hex(d);
	assert.deepEqual(fresh.requested,[module]);assert.deepEqual(fresh.installed,roles.map(k=>entries.find(e=>e.role===k).dist));
	assert.deepEqual(fresh.archives,Object.fromEntries(entries.map(e=>[e.role,e.sha256])));
	assert.deepEqual(fresh.operations,h.operations);assert.deepEqual(h.operations,roles.map(()=>mode==="build-xs"?"generated-xs-only":"prebuilt-xs"));
	assert.equal(fresh.semantic,suite==="perl-callables"?h.stdout:h.semantic);
}
/**
 * Authenticate the prior release and compare like-for-like calls for every delivery, not its package name alone.
 *
 * @param suite - Which original CPAN suite was run.
 * @param previous - Exact historical receipt bytes.
 * @param r - New original and locally reinstalled results.
 */
export function compareRepairedCpanDeliveries(suite,previous,r)
{
	assert.equal(sha256(previous),perlCorpusReceipts[suite][0]);const old=JSON.parse(previous),before=perlCorpusObservations(suite,old);
	const h=r.hosted,lane=successorPerlCorpusLane(suite,h.run,h.job,true);
	checkCpanUpload(suite,h,r.log);
	assert.deepEqual([r.schemaVersion,r.suite,r.scope,r.verifier,r.candidate,h.attempt],[1,suite,lane.scope,lane.verifier,lane.artifactProduct,1]);
	assert.ok(Number.isSafeInteger(h.bytes)&&h.bytes>0&&h.bytes<=lane.maxMiB*2**20);assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(h.upload)&&h.upload>0&&!Object.values(perlCorpusReceipts).some(p=>p[1]===h.upload));hex(r.log);
	assert.equal(r.inputs,repairedCpanInputs(suite,r.test,r.caller,r.rows.map(x=>x.sourceTree)));
	const positions=cpanPublicPositions(suite,r);assert.deepEqual(positions,before);
	assert.deepEqual(Object.keys(r.fresh).sort(),r.rows.map(row=>row.path));const deliveries=[],hosts=new Map();
	for(const [index,row] of r.rows.entries())
	{
		const prior=old.rows[index],fresh=r.fresh[row.path];assert.equal(fresh.length,8);assert.deepEqual(row.positions,prior.positions);
		for(const [i,h] of row.installs.entries())
		{
			const f=fresh[i],p=prior.installs[i];checkFreshCpanInstall(suite,r.caller,row,i,f);
			assert.deepEqual([h.configuration,h.mode,h.operations,h.stdout??h.semantic,h.abi],[p.configuration,p.mode,p.operations,p.stdout??p.semantic,p.abi]);
			if(hosts.has(h.configuration))assert.equal(f.host,hosts.get(h.configuration));else hosts.set(h.configuration,f.host);
		}
		const changed=["packages","model","receipt","binding","sourceTree"].filter(k=>canonicalJson(row[k])!==canonicalJson(prior[k])).sort();
		const archives=x=>Object.fromEntries(x.packages.map(p=>[p.role,p.artifacts[0].sha256]));
		deliveries.push({route: row.path,changed,previous: archives(prior),repaired: archives(row)});
	}
	assert.equal(new Set(hosts.values()).size,4);return {deliveries,positions};
}
