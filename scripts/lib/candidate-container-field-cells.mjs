/** @file Count only independently replayed, immediate members of a record used by a downstream caller. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {containerOrigin,phpContainerOrigin} from "./candidate-native-container-origin.mjs";
import {nativeContainerCaller} from "./candidate-native-container-fields.mjs";
import {phpContainerClient,phpContainerRequest} from "./candidate-php-container-fields.mjs";
const routes=["ordinary-source","reviewed-ir"],hex=h=>assert.match(h,/^[0-9a-f]{64}$/u),pos=n=>assert.ok(Number.isSafeInteger(n)&&n>0),hash=v=>sha256(canonicalJson(v));
const tests={
	"native-aliases": "0afc062610343417daa598435d702e4f91d8fc8df977f11ac2575032cda8ed03"
	, "native-lists": "04de2b24817f1fc7a95519ab0d51428cd02ebcf07c1740a761958d937ad9630e"
	, "php-aliases": "981013a87656192c479c18e16c9001608c27f67c061fbf2ac978f22255bcb7d4"
	, "php-variants": "fe3d2db381d39e51be49badad6c5b25769638913027335180f18f29ae03f548e"
};
const fact=(shape,ns,fn,member)=>({shape,position: "field",record: "lean:"+ns+".Packet",declaration: "lean:"+ns+"."+fn,member});
const expected={aliases: [fact("alias","Aliases","change_packet","count")],lists: [fact("list","Lists","transform","sequences")],variants: [fact("variant","Variants","echo_nested","current"),fact("list","Variants","echo_nested","events")]};
/**
 * Register verified positions for copied record members from the container suites.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addContainerFieldCells(exact,ledger,read)
{
	const pending=new Map(),uploads=new Set(),pins=ledger.containerFields??{};
	for(const [suite,p] of Object.entries(pins))
	{
		assert.ok(Object.hasOwn(tests,suite));const raw=read(suite+"-fields"),r=JSON.parse(raw),native=suite.startsWith("native-"),lane=native?containerOrigin:phpContainerOrigin,slug=suite.split("-")[1],hosts=native?["c","cpp"]:["php-native"];
		assert.equal(ledger.candidate,corpusCandidate);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.sha256);pos(p.voComment);
		assert.deepEqual([r.scope,r.schemaVersion,r.candidate,r.suite,r.test,r.verifier],["installed-"+(native?"native":"php")+"-container-field",1,corpusCandidate,suite,tests[suite],lane.verifier]);
		const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest,h.bytes],[lane.run,lane.job,1,p.upload,p.digest,p.bytes]);assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);
		assert.ok(["success","failure"].includes(h.conclusion));pos(h.bytes);assert.ok(h.bytes<=(native?280:170)*2**20);pos(h.upload);assert.ok(!uploads.has(h.upload));uploads.add(h.upload);
		assert.equal(r.log,p.log);hex(r.log);assert.equal(r.comparison,p.comparison);assert.equal(r.comparison,hash({candidate: corpusCandidate,suite,test: tests[suite],verifier: lane.verifier,rows: r.rows}));
		assert.deepEqual(r.rows.map(x=>[x.path,native?x.profile:"php-native"]),routes.flatMap(t=>hosts.map(h=>[t,h])));
		assert.deepEqual(Object.keys(r.originals),["first","second"]);assert.equal(hash(r.originals),p.originals);
		for(const o of Object.values(r.originals))
		{hex(o.tap);hex(o.report);if(native)
		{
			assert.deepEqual(Object.keys(o.relocations).sort(),hosts.flatMap(h=>routes.map(t=>h+"/"+t)).sort());Object.values(o.relocations).forEach(hex);}
		}
		if(native)
		{assert.deepEqual(Object.keys(r.sources).sort(),hosts);assert.deepEqual(Object.keys(r.scopes).sort(),hosts);assert.deepEqual(r.identity,{});}
		else assert.equal(r.source,slug==="aliases"?"412734322ba4980f9bbf0ab968702454c4ae9c8e43caca13cfa4e968a41ab24d":"b210a48280792bf5967e9c641c2922f5c9a2fa757e55b888fd1a833773ff8b17");
		const identities=new Map(),archives=new Set();
		for(const row of r.rows)
		{
			const {path,archive}=row,host=native?row.profile:"php-native";
			for(const k of ["receipt","model","sourceTree","runtime",native?"binding":"bindingIr"])hex(row[k]);
			assert.equal(archive.path,"archives/"+(native?slug+"-1.0.0-"+host+".tar.gz":"lean-bridge-"+slug+"-api-1.0.0-linux-x86_64.zip"));hex(archive.sha256);pos(archive.bytes);
			assert.ok(!archives.has(archive.sha256));archives.add(archive.sha256);
			const pair=[row.receipt,row.sourceTree,row.model];if(identities.has(path))assert.deepEqual(pair,identities.get(path));else identities.set(path,pair);
			if(native)
			{
				assert.deepEqual([r.scopes[host],row.member],[expected[slug][0],expected[slug][0]]);
				assert.equal(row.caller,nativeContainerCaller(slug,host));assert.equal(row.caller,r.sources[host]);for(const k of ["caller","stdout","header","manifest","files"])hex(row[k]);
				assert.ok(Number.isSafeInteger(row.checks)&&row.checks>=100);assert.equal(row.stdout,sha256((slug==="aliases"?"alias-ok":"list-ok")+":"+row.checks+"\n"));
				hex(row.compiler.sha256);assert.match(row.compiler.version,/^\d+\.\d+(?:\.\d+)?$/u);
				assert.ok(row.libraries.includes("libleanshared.so")&&row.libraries.includes("lib"+slug+".so"));assert.equal(new Set(row.libraries).size,row.libraries.length);
			}else
			{
				const f=row.facts;assert.deepEqual(f.members,expected[slug]);assert.match(f.php,/^8\.3\.\d+$/u);assert.match(f.composer,/^Composer version 2\./u);
				for(const k of ["inner","host","tool","faults"])hex(f[k]);assert.equal(f.request,sha256(phpContainerRequest(suite,path)));
				for(const mode of ["weak","strict"])
				{assert.equal(f.sources[mode],sha256(phpContainerClient(suite,mode,path)));assert.ok(Number.isSafeInteger(f.counts[mode])&&f.counts[mode]>(slug==="aliases"?5000:20000));}
			}
			for(const f of expected[slug])
			{const key=[host,f.shape,path,f.position].join("/");assert.ok(!exact.has(key)&&!pending.has(key),key);pending.set(key,{evidence: suite+"-fields",voComment: p.voComment});}
		}
		const [a,b]=routes.map(r=>identities.get(r));for(const k of [0,1,2])assert.notEqual(a[k],b[k]);
	}
	for(const [k,v] of pending)exact.set(k,v);return pending.size;
}
