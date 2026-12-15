/** @file Require two installed author routes, both ABI floors, and matching fixed-bound Fin semantics. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {directPortable,portableFinSources,portableFinTrees,portableFinBoundCallers} from "./candidate-direct-fin-portable.mjs";
import {portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";
import {portableDirectVerifier} from "./candidate-portable-direct-fin-replay.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const names={python: "native_fin-1.0.0-py3-none-manylinux_2_38_x86_64.whl",ruby: "native-fin-1.0.0-x86_64-linux.gem",rust: "native-fin-1.0.0.crate"};
/**
 * Validate the compact receipt and pin separately retained originals before touching the caller's inventory.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPortableDirectFinCells(exact,ledger,read)
{
	const p=ledger.portableDirectFin;if(!p)return 0;
	const name="portable-direct-fin",raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.receipt);
	assert.deepEqual([ledger.candidate,r.schemaVersion,r.scope,r.hosted.run,r.hosted.job,r.hosted.attempt],[corpusCandidate,1,"replayed-portable-direct-fin",p.run,p.job,1]);
	for(const n of [p.run,p.job,p.voComment])assert.ok(Number.isSafeInteger(n)&&n>0);
	digest(p.log);digest(p.comparison);assert.deepEqual([r.log,r.comparison],[p.log,p.comparison]);const groups={},keys=[],ids=new Set(),archives=new Set(),trials=new Set(),receipts=new Set();
	for(const bag of [r.routes,r.hosted.uploads,p.uploads,p.originals])assert.deepEqual(Object.keys(bag).sort(),directFinRoutes);
	for(const route of directFinRoutes)
	{
		const {group,release,packages,originals}=r.routes[route],u=r.hosted.uploads[route];assert.deepEqual(u,p.uploads[route]);
		for(const n of [u.bytes,u.id])assert.ok(Number.isSafeInteger(n)&&n>0);assert.ok(u.bytes<=256*2**20);assert.match(u.zip,/^sha256:[0-9a-f]{64}$/u);ids.add(u.id);
		groups[route]=hash(group);assert.deepEqual([group.route,group.candidate,group.verifier,hash(group.sources),group.bounds],[route,corpusCandidate,portableDirectVerifier,portableFinSources,portableFinBoundCallers]);
		assert.match(group.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(group.tools.cargo,/^cargo 1\.90\.0 /u);assert.match(group.tools.rustc,/^rustc 1\.90\.0 /u);
		assert.equal(release.sourceTree,portableFinTrees[route]);for(const k of ["binding","model","receipt"])digest(release[k]);receipts.add(release.receipt);
		assert.deepEqual(Object.keys(packages).sort(),Object.keys(directPortable));assert.deepEqual(Object.keys(release.archives).sort(),Object.values(directPortable).map(v=>v.target).sort());
		for(const [h,{target}] of Object.entries(directPortable))
		{
			const a=release.archives[target];assert.equal(a.path,"archives/"+names[h]);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=u.bytes);archives.add(a.sha256);
			for(const pos of ["parameter","result"])keys.push(h+"/fin/"+route+"/"+pos);
		}
		assert.equal(new Set(Object.values(packages).map(x=>x.adapter)).size,1);assert.equal(new Set(Object.values(packages).map(x=>x.runtime)).size,1);
		const py=packages.python;digest(py.interface);
		if(py.requires.length)
		{
			assert.deepEqual(py.requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);const d=py.dependency;
			assert.deepEqual([d.name,d.version,d.archive,d.sha256],["typing_extensions","4.16.0","typing_extensions-4.16.0-py3-none-any.whl",pythonTypingWheels["4.16.0"]]);assert.ok(d.bytes>0);
		} else assert.equal(py.dependency,null);
		const v=packages.rust.vendor;assert.equal(release.vendor.archive,"rust-dependencies.tar.gz");assert.equal(v.archive,release.vendor.sha256);assert.equal(v.lock,release.vendor.lockSha256);digest(v.archive);digest(v.lock);
		assert.equal(v.packages,release.vendor.packages.length);assert.ok(v.packages>0&&v.files>v.packages);
		assert.equal(originals.length,2);const actual=originals.map((t,i)=>portableDirectFinTrial(t,route,["first","second"][i],release,packages));
		assert.deepEqual(actual,group.trials);assert.equal(actual[0].semantic,actual[1].semantic);
		assert.deepEqual(actual.map(t=>t.original),p.originals[route]);actual.forEach(t=>trials.add(t.original));
	}
	assert.equal(hash(groups),r.comparison);assert.equal(ids.size,2);assert.equal(receipts.size,2);assert.equal(archives.size,6);assert.equal(trials.size,4);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
