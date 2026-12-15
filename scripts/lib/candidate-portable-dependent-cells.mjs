/** @file Credit a live-bound signature only after both original deployments and actual package formats agree. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
import {portableLive,portableLiveBounds,portableLiveTrees} from "./candidate-portable-dependent.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {portableDependentTrial} from "./candidate-portable-dependent-replay.mjs";
const name="portable-dependent",verifier="6af591d1fcf3517c1855f315ac974efe12db6637",hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],suffix={python: "-1.0.0-py3-none-manylinux_2_38_x86_64.whl",ruby: "-1.0.0-x86_64-linux.gem",rust: "-1.0.0.crate"};
const live={scope: "installed-portable-dependent-signatures",verifier,run: 48273572278,job: 148197383189,contract: liveRefinements,hosts: portableLive,trees: portableLiveTrees,source: "896c310d6f560e86018cf026baf684491ecfe75c5527e6c309e9badaedd46a39",bounds: ()=>portableLiveBounds,trial: portableDependentTrial,distribution: "dependentfin",surface: "dependent"};
/**
 * Validate the installed evidence for portable dependent signatures.
 *
 * @param r - Recorded package and application evidence for portable dependent signatures.
 */
export const portableDependentKeys=r=>portablePackageKeys(r,live);
/**
 * Validate the installed evidence for portable dependent signatures.
 *
 * @param r - Recorded package and application evidence for portable dependent signatures.
 * @param lane - Host-specific package checks and expected source identities.
 */
export function portablePackageKeys(r,lane)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[1,lane.scope,corpusCandidate,lane.verifier,lane.run,lane.job,1]);hex(r.log);
	const uploads=r.hosted.uploads,ids=new Set();assert.deepEqual(Object.keys(uploads).sort(),["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"]);
	for(const [k,v] of Object.entries(uploads))
	{assert.ok(Number.isSafeInteger(v.upload)&&v.upload>0&&Number.isSafeInteger(v.bytes)&&v.bytes>0&&v.bytes<=(k==="control"?16:220)*2**20);assert.match(v.digest,/^sha256:[0-9a-f]{64}$/u);ids.add(v.upload);}assert.equal(ids.size,5);
	assert.deepEqual(r.contract,lane.contract);return portableReleaseKeys(r,lane);
}
/**
 * Recheck installed records after a caller has authenticated the complete run and upload set.
 *
 * @param r - Recorded package and application evidence for portable dependent signatures.
 * @param lane - Host-specific package checks and expected source identities.
 */
export function portableReleaseKeys(r,lane)
{
	for(const m of [r.groups,r.records])assert.deepEqual(Object.keys(m).sort(),routes);
	const values={},receipts=new Set(),archives=new Set(),originals=new Set(),keys=[];
	for(const route of routes)
	{
		const g=r.groups[route],records=r.records[route];assert.deepEqual([g.candidate,g.verifier,g.route,hash(g.sources),g.bounds],[corpusCandidate,lane.verifier,route,typeof lane.source==="function"?lane.source(g.sources):lane.source,lane.bounds(g.sources)]);
		assert.match(g.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(g.tools.cargo,/^cargo 1\.90\.0 /u);assert.match(g.tools.rustc,/^rustc 1\.90\.0 /u);
		assert.deepEqual(Object.keys(records).sort(),passes);assert.deepEqual(records.first.packages,records.second.packages);const rel=records.first.trial.release;assert.deepEqual(rel,records.second.trial.release);
		assert.deepEqual(Object.keys(rel.archives).sort(),["cargo","pypi","rubygems"]);assert.equal(rel.sourceTree,lane.trees[route]);[rel.binding,rel.model,rel.receipt,rel.vendor.sha256,rel.vendor.lockSha256].forEach(hex);receipts.add(rel.receipt);
		const proof=[];for(const pass of passes)
		{
			const {trial,packages}=records[pass];assert.deepEqual(Object.keys(packages).sort(),Object.keys(lane.hosts).sort());
			for(const [h,{target}] of Object.entries(lane.hosts))
			{
				const pkg=packages[h],a=rel.archives[target],distribution=typeof lane.distribution==="function"?lane.distribution(h):lane.distribution;assert.equal(a.path,"archives/"+distribution+suffix[h]);assert.ok(a.bytes>0&&Number.isSafeInteger(a.bytes));assert.equal(a.sha256,pkg.archive);archives.add(a.sha256);
				assert.deepEqual([pkg.adapter,pkg.runtime],[packages.rust.adapter,packages.rust.runtime]);
			}
			assert.deepEqual([packages.rust.vendor.archive,packages.rust.vendor.lock,packages.rust.vendor.packages],[rel.vendor.sha256,rel.vendor.lockSha256,rel.vendor.packages.length]);assert.ok(packages.rust.vendor.files>packages.rust.vendor.packages);
			const py=packages.python;hex(py.interface);assert.deepEqual(py.requires,py.dependency?['typing_extensions (<5,>=4.6); python_version < "3.12"']:[]);
			if(py.dependency)
			{assert.equal(py.dependency.version,"4.16.0");assert.equal(py.dependency.sha256,pythonTypingWheels["4.16.0"]);}
			const p=lane.trial(trial,route,pass,rel,packages,g.sources);proof.push(p);originals.add(p.original);
		}
		assert.deepEqual(proof,g.trials);assert.equal(proof[0].semantic,proof[1].semantic);values[route]=hash(g);
		for(const h of Object.keys(lane.hosts))keys.push(...(lane.keys?lane.keys(h,route):[[h,lane.surface,route,"signature"].join("/")]));
	}
	assert.equal(hash(values),r.comparison);assert.deepEqual([archives.size,receipts.size,originals.size],[6,2,4]);return keys;
}
/**
 * Register verified positions for portable dependent signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPortableDependentCells(exact,ledger,read)
{
	const p=ledger.portableDependent;if(!p)return 0;const b=read(name),r=JSON.parse(b);assert.equal(ledger.candidate,corpusCandidate);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),p.sha256);assert.deepEqual([p.log,p.comparison,p.hosted],[r.log,r.comparison,r.hosted]);
	assert.equal(p.sha256,"4f67fe8102812e8b410293cc5274e9fec96ce3ce9aa1a53ffafa6699aa1b3af0");
	assert.ok(Number.isSafeInteger(p.voComment)&&p.voComment>0);const keys=portableDependentKeys(r);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
