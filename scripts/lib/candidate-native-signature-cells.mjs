/** @file Count the three finite-signature positions only on the two verified native hosts. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {specializationShapes} from "./candidate-specialization.mjs";
import {nativeSignatureRoutes,nativeSignatureVerifier} from "./candidate-native-specialization-replay.mjs";

const name="native-specializations",hash=x=>assert.match(x,/^[a-f0-9]{64}$/u),hosts=["c","cpp"];
const originalSources="7ddf1848104ef8317d384abac94bfa733f172ebe56b0a566d4d8221a51a225cc";
/**
 * Accumulate new positions only after both archived builds, both host languages, both author routes
 * and all four compiler refusal controls have been independently authenticated.
 *
 * @param exact - Established evidence from other receipts.
 * @param ledger - Candidate, upload identities and compact receipt digest.
 * @param read - Compact receipt reader.
 */
export function addNativeSignatureCells(exact,ledger,read)
{
	const pin=ledger.nativeSpecializations;if(!pin) return 0;const raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([ledger.candidate,r.candidate,r.verifier,r.schemaVersion,r.scope],[corpusCandidate,corpusCandidate,nativeSignatureVerifier,1,"installed-"+name]);
	const h=r.hosted;assert.deepEqual([h.run,h.job,h.attempt,h.conclusion],[48121417082,147672714496,1,"success"]);
	assert.deepEqual(h.uploads,pin.uploads);assert.deepEqual(Object.keys(h.uploads).sort(),nativeSignatureRoutes);
	assert.notEqual(h.uploads["ordinary-source"].id,h.uploads["reviewed-ir"].id);
	for(const a of Object.values(h.uploads))
	{assert.ok(Number.isSafeInteger(a.id) && a.id>0 && Number.isSafeInteger(a.bytes) && a.bytes>0 && a.bytes<=180*1024**2);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}
	assert.equal(r.log,"0ec038599fb17e5db9eaee9675a8bb3fddaab1426aaa4d3a6885dc1b691d0c5f");
	assert.deepEqual(r.routes.map(x=>x.route),nativeSignatureRoutes);
	assert.deepEqual(r.routes.map(x=>x.comparison),["cd6497696124fcb45ffcabe891669c23720646024ee0d714c6b95cb782332de6","05049876d76eb21ac82e088884c4faf6bd5f12e3281da540d0ba27e26464a502"]);const keys=[],all=[];
	for(const route of r.routes)
	{
		const {sources}=route;assert.equal(sha256(canonicalJson(sources)),originalSources);
		for(const k of ["comparison","receipt","binding","model","sourceTree"]) hash(route[k]);
		assert.deepEqual(route.rows.map(x=>x.host),hosts);assert.equal(route.archives.length,2);
		for(const row of route.rows)
		{
			const h=row.host;assert.deepEqual([row.route,row.binding,row.checks,row.source],[route.route,route.binding,h==="c"?2016:2011,sources["tests/fixtures/specialization-consumers/"+h+"."+h]]);
			for(const k of ["archive","manifest","fileSet","runtime","header","trace","executable"]) hash(row[k]);
			assert.match(row.compiler.version,/^\d+(?:\.\d+)+$/u);hash(row.compiler.sha256);
			const a=route.archives.find(x=>x.path==="archives/specialized-1.0.0-"+h+".tar.gz");assert.ok(a && Number.isSafeInteger(a.bytes) && a.bytes>0);assert.equal(row.archive,a.sha256);all.push(row.archive);
			const probe=names=>sha256("#include <specialized."+(h==="cpp"?"hpp":"h")+">\nint main(void) { "+names.map(n=>"(void)&"+(h==="cpp"?"lean_bridge::specialized::":"specialized_")+n+";").join(" ")+" return 0; }\n");
			const refused=Object.fromEntries(["echo","choose","first","duplicate"].map(n=>[n,probe([n])]));
			assert.deepEqual(row.probes,{header: row.header,accepted: probe(["echo_word","choose_word","first_text_word","double_word"]),refused,recovery: true});
			for(const shape of specializationShapes) keys.push([h,shape,route.route,"signature"].join("/"));
		}
	}
	assert.equal(new Set(all).size,4);const [a,b]=r.routes;
	for(const k of ["receipt","sourceTree","model","comparison"]) assert.notEqual(a[k],b[k]);
	assert.equal(new Set(keys).size,12);assert.ok(keys.every(k=>!exact.has(k)));
	for(const k of keys) exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
