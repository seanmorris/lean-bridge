/** @file Count PHP signatures only after reconstructing both installed callers on both clean builds. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {composerHostIds,composerHostSpec,phpVerifier} from "./candidate-composer-signature-replay.mjs";
import {checkComposerInstallations} from "./candidate-composer-package-replay.mjs";
import {composerSignatures,phpSignaturePins,composerObservations,phpHash as hash} from "./candidate-composer-signatures.mjs";
import {decodeComposerTrial} from "./candidate-composer-trial-pool.mjs";
import {liveRefinements} from "./candidate-managed-dependent.mjs";
import {specializedApplications} from "./candidate-specialization.mjs";
import {reviewedNativeSpecializationIr} from "../../tests/helpers/reviewed-native-specialization-fixture.mjs";
const host="php-native",ids=Object.keys(composerSignatures),routes=composerHostSpec.groups,passes=["first","second"],hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),positive=v=>assert.ok(Number.isSafeInteger(v)&&v>0);
const shapes={defaults: ["optional-parameter"],dependent: ["dependent"],specializations: ["generic","implicit","instance"]};
/**
 * Validate the installed evidence for native PHP callable signatures.
 *
 * @param r - Recorded package and application evidence for native PHP callable signatures.
 */
export function composerSignatureKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier],[1,"installed-native-php-signatures",corpusCandidate,phpVerifier]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[composerHostIds.run,composerHostIds.job,1]);hex(r.log);
	const uploads=r.hosted.uploads,uploadIds=new Set();assert.deepEqual(Object.keys(uploads).sort(),Object.keys(composerHostSpec.uploads).sort());
	for(const a of Object.values(uploads))
	{positive(a.upload);positive(a.bytes);assert.ok(a.bytes<=220*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);uploadIds.add(a.upload);}assert.equal(uploadIds.size,6);
	for(const v of [r.suites,r.comparison])assert.deepEqual(Object.keys(v).sort(),[...ids].sort());
	const used=new Set(),archives=new Set(),originals=new Set(),receipts=new Set(),keys=[];
	for(const id of ids)
	{
		const s=composerSignatures[id],pins=phpSignaturePins[id],pair=r.suites[id],groups={};
		const fixture=f=>readFileSync(new URL("../../tests/fixtures/"+f,import.meta.url));
		const inputs={client: {[host]: fixture(s.client)},bounds: {[host]: fixture("candidate-php-signatures/"+id+".php")}};
		assert.deepEqual(Object.keys(pair).sort(),[...routes].sort());
		for(const route of routes)
		{
			const {group: g,pkg: p,trials}=pair[route];
			groups[route]=hash(g);assert.deepEqual([g.route,g.candidate,g.verifier,hash(g.sources),g.bounds],[route,corpusCandidate,phpVerifier,pins.sources,{[host]: sha256(inputs.bounds[host])}]);
			assert.equal(g.sources["tests/fixtures/"+s.client],sha256(inputs.client[host]));assert.equal(p.tree,pins.trees[route]);
			const a=p.artifact;positive(a.bytes);assert.equal(a.path,"archives/example-"+s.package+"-1.0.0-linux-x86_64.zip");
			for(const v of [p.receipt,p.model,p.binding,p.runtime,p.manifest,p.fileSet,p.api,p.dependency,p.feed,a.sha256])hex(v);
			assert.equal(p.compiler["model.json"],p.model);assert.ok(p.libs["native/linux-x64/libleanshared.so"]&&p.libs["native/linux-x64/liblean_bridge_native.so"]);
			archives.add(a.sha256);receipts.add(p.receipt);
			assert.deepEqual(Object.keys(trials).sort(),passes);const verified=[];
			for(const pass of passes)
			{
				const t=decodeComposerTrial(trials[pass],r.pool,used),rel=t.release;
				assert.deepEqual([t.pass,t.route,Object.keys(t.clients),rel.sourceTree,rel.binding,rel.model,rel.receipt,rel.archives],[pass,route,[host],p.tree,p.binding,p.model,p.receipt,{[host]: [a]}]);
				if(id==="dependent")assert.deepEqual(rel.contract,liveRefinements);
				if(id==="specializations")assert.deepEqual(rel.contract,specializedApplications(reviewedNativeSpecializationIr()));
				if(id==="defaults")
				{
					const c=rel.contract;assert.deepEqual([c.declarations,c.authenticatedDefaults,c.bindingIrSha256],[7,7,p.binding]);
					for(const [key,f] of Object.entries({artifactsSha256: "artifacts.json",bindingIrFileSha256: "binding-ir.json",generatedLeanSha256: "generated.lean",metadataSha256: "metadata.json",modelSha256: "model.json",componentReceiptSha256: "native-component.json"}))assert.equal(c[key],p.compiler[f]);
				}
				const cl=t.clients[host];checkComposerInstallations(cl,p,g.tools);const obs=composerObservations(id,inputs,host,cl);
				const original=hash(t);originals.add(original);verified.push({original,semantic: hash({release: rel,observations: {[host]: obs}})});
			}
			assert.deepEqual(g.trials,verified);assert.equal(verified[0].semantic,verified[1].semantic);
			for(const shape of shapes[id])keys.push([host,shape,route,"signature"].join("/"));
		}
		assert.equal(r.comparison[id],hash(groups));
	}
	assert.deepEqual([...used].sort(),Object.keys(r.pool).sort());assert.deepEqual([archives.size,receipts.size,originals.size],[6,6,12]);return keys;
}
/**
 * Register verified positions for native PHP callable signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addComposerSignatureCells(exact,ledger,read)
{
	const p=ledger.composerSignatures;if(!p)return 0;const name="composer-signatures",b=read(name),r=JSON.parse(b);
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),p.sha256);
	assert.equal(p.sha256,"32b2d447c0bfc247a3ac884e38d050cba31fce6a35008810b2a9065b509f9b4c");assert.deepEqual([p.log,p.comparison,p.hosted],[r.log,r.comparison,r.hosted]);positive(p.voComment);
	const keys=composerSignatureKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: p.voComment});return keys.length;
}
