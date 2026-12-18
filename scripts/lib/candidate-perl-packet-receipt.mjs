/** @file Validate the entire independent CPAN replay before it can supply any field cells. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
import {packetOrigin,packetSpec,checkPacketTrial} from "./candidate-perl-packet-replay.mjs";
import {perlPacketPins,perlPacketSpec} from "./candidate-perl-packet-fields.mjs";
const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const suites=Object.keys(perlPacketPins),routes=["ordinary-source","reviewed-ir"];
// All six immutable upload IDs, sizes, digests, original build hashes in order, terminal log and attempt.
export const packetHostedHash="d058edb25087b94873c9c6a2f85022b2a5e53cab6997bdc94e0e56daea4743b9";
/**
 * Select the public Packet fields exercised by this suite.
 *
 * @param suite - Selected application or signature suite.
 * @param sites - Public call sites exercised by the client.
 */
export function packetFieldSites(suite,sites)
{
	const s=perlPacketSpec(suite),expected={compounds: [["result","nested","transform"],["tuple","products","transform"]]
		, aliases: [["alias","count","change_packet"]]
		, variants: [["variant","current","echo_nested"],["list","events","echo_nested"]]}[suite];
	assert.deepEqual(sites,expected.map(([shape,member,fn])=>({shape,member,position: "field",declaration: "lean:"+s.module+"."+fn,record: "lean:"+s.module+".Packet"})));
	return sites.map(x=>x.shape);
}
/**
 * Derive positions from the verified Perl Packet receipt.
 *
 * @param r - Installation evidence for the selected release.
 */
export function perlPacketReceiptKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.hosted],[1,"installed-cpan-packet-fields",corpusCandidate,packetSpec.verifier,{...packetOrigin,attempt: 1}]);
	assert.deepEqual(Object.keys(r.records).sort(),[...suites].sort());
	const builds={},uploads={},comparison={},keys=[],receipts=new Set();
	for(const suite of suites)
	{
		assert.deepEqual(Object.keys(r.records[suite]).sort(),routes);builds[suite]={};const groups={};
		const short={compounds: "compound",aliases: "alias",variants: "variant"}[suite];
		const read=p=>readFileSync(new URL("../../tests/fixtures/"+p,import.meta.url));
		const inputs={client: {perl: read(short+"-consumers/perl.pl")},bounds: {perl: read("candidate-perl-packet-fields/"+suite+".pl")}};
		for(const route of routes)
		{
			const {group,packages,release,upload,originals,fresh}=r.records[suite][route];
			assert.deepEqual([group.candidate,group.verifier,group.route,hash(group.sources),group.bounds],
				[corpusCandidate,packetSpec.verifier,route,perlPacketPins[suite].sources,{perl: sha256(inputs.bounds.perl)}]);
			assert.equal(group.sources["tests/fixtures/"+short+"-consumers/perl.pl"],sha256(inputs.client.perl));
			assert.equal(release.sourceTree,perlPacketPins[suite].trees[route]);for(const h of [release.receipt,release.model,release.binding])digest(h);
			assert.deepEqual(Object.keys(originals).sort(),["first","second"]);assert.equal(group.trials.length,2);
			const fieldNames=packetFieldSites(suite,release.contract);
			assert.deepEqual(group.tools.executables,packages.interpreters);
			for(const role of ["runtime","component"])
			{
				const pkg=packages[role],a=release.archives[role];assert.equal(a.sha256,pkg.archive);assert.ok(a.bytes>0);assert.equal(a.path,"archives/"+pkg.name+"-"+pkg.version+".tar.gz");
				for(const h of [pkg.manifest,pkg.files,pkg.runtime,pkg.bindingRuntime])digest(h);
			}
			assert.deepEqual([packages.runtime.name,packages.component.name,packages.component.version,packages.runtime.requires],
				["LeanBridge-Runtime","LeanBridge-"+perlPacketSpec(suite).module,"1.000",[]]);
			assert.deepEqual(packages.component.requires,[{ecosystem: "cpan",name: packages.runtime.name,version: packages.runtime.version}]);
			for(const k of ["runtime","bindingRuntime"])assert.equal(packages.component[k],packages.runtime[k]);
			const run=(pass,client,pkgs)=>checkPacketTrial(suite,{route,pass,release,clients: {perl: client}},route,pass,release,pkgs,inputs);
			const trials=["first","second"].map(pass=>run(pass,originals[pass],packages));
			assert.deepEqual(group.trials,trials);assert.notEqual(trials[0].original,trials[1].original);assert.equal(trials[0].semantic,trials[1].semantic);
			assert.equal(run("fresh",fresh,{...packages,interpreters: r.interpreters}).semantic,trials[0].semantic);
			builds[suite][route]=trials.map(t=>t.semantic);uploads[suite+"-"+route]=upload;groups[route]=hash(group);
			receipts.add(release.receipt);
			for(const shape of fieldNames)keys.push(["perl",shape,route,"field"].join("/"));
		}
		comparison[suite]=hash(groups);
	}
	assert.equal(receipts.size,6);assert.deepEqual(comparison,r.comparison);
	assert.equal(hash({builds,comparison,uploads,log: r.log,hosted: r.hosted}),packetHostedHash,"original CPAN run/ABI evidence mismatch");
	assert.equal(keys.length,10);assert.equal(new Set(keys).size,10);return keys;
}
export const packetReceiptHash="0f4cf8c4962d6d162bcf83b832bca5858d66d1b1fdb431e9933996f438acb324";
export const packetVerification={
	run: 48406125757,job: 148668753659,artifact: 16337730074,bytes: 81541
	, zip: "sha256:3bfd103dcde4efa536e4c173c4383a1fee24677e97254c31f5335ee1aa96a370"
	, log: "aa52379dcf66a562de46d38d228a22a5b6ec2c8bdfb8f01ae0ef9ecd3fb803cb"};
/**
 * Register the installed Packet fields by author route.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read a retained input by name.
 */
export function addPerlPacketCells(exact,ledger,read)
{
	if(ledger.perlPacketFields)assert.deepEqual(ledger.perlPacketFields.verification,packetVerification);
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {"perl-packet-fields": ["perlPacketFields",packetReceiptHash]},prefix: "",keys: perlPacketReceiptKeys});
}
