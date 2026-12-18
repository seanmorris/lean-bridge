/** @file Map independently replayed installed JVM packet members to exact field positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr} from "../../tests/helpers/native-alias-fixture.mjs";
import {cVariantReviewedIr} from "../../tests/helpers/c-variant-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {jvmPacketMembers,packetPrograms} from "./candidate-jvm-container-fields.mjs";

const suites=["aliases","variants"],passes=["first","second"],routes=["ordinary-source","reviewed-ir"],hosts=["java","kotlin"];
const tests={aliases: "52445b60ded00504afa47ed5b87e880dfbba7cdc61fe36f4f95b3ce7dd22f011",variants: "cdeb84ffd07c54ee89f2028955e57ec4f707aeec884822da11abf3d00322fce9"};
const verifier="d75a52a449f34188d04a3417d187bb0bd9683d7c";
export const jvmPacketClosure={
	"dependencies/annotations-13.0.jar": {bytes: 17536,sha256: "ace2a10dc8e2d5fd34925ecac03e4988b2c0f851650c94b8cef49ba1bd111478"}
	, "dependencies/kotlin-stdlib-2.2.0.jar": {bytes: 1750373,sha256: "65d12d85a3b865c160db9147851712a64b10dadd68b22eea22a95bf8a8670dca"}
};
const hex=x=>assert.match(x,/^[a-f0-9]{64}$/u),keys=(x,n)=>assert.deepEqual(Object.keys(x).sort(),[...n].sort());

/**
 * Match the generated Packet member declarations and classes to the original caller.
 *
 * @param fixture - Packet suite selected by the producer.
 * @param host - Language of the installed client.
 * @param c - Reported client sources and compiled classes.
 */
export function checkJvmPacketCaller(fixture,host,c)
{
	assert.ok(suites.includes(fixture)&&hosts.includes(host));const alias=fixture==="aliases",p=packetPrograms(fixture,host);
	const fields=jvmPacketMembers(fixture,host,(alias?nativeAliasReviewedIr:cVariantReviewedIr)(),p);
	assert.deepEqual(c.fields,fields);
	assert.deepEqual([c.source,c.signatures,c.metadata],[sha256(p.source),sha256(p.signatures),host==="java"?null:sha256(p.metadata)]);
	keys(c.classes,alias?["Api","Packet"]:["Api","NestedPacket","Packet","SignalData","SignalIdle"]);
	Object.values(c.classes).forEach(hex);
	assert.deepEqual([c.closure,c.modules,c.launches,c.rejections],[jvmPacketClosure,["java.base@22.0.2"],2,alias?12:10]);
	assert.ok(Number.isSafeInteger(c.checks)&&c.checks>(alias?3000:100000));
	if(!alias)assert.ok(Number.isSafeInteger(c.calls)&&c.calls>4000);
	return fields;
}

/**
 * Validate the installed evidence for JVM Packet fields.
 *
 * @param r - Recorded package and application evidence for JVM Packet fields.
 */
export function jvmPacketKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.scope],[1,corpusCandidate,verifier,"installed-jvm-packet-members"]);hex(r.log);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[48290197146,148255348498,1]);
	const u=r.hosted.uploads;keys(u,suites.flatMap(s=>[...passes,"control"].map(p=>s+"-"+p)));
	assert.equal(new Set(Object.values(u).map(a=>a.id)).size,6);
	for(const [k,a] of Object.entries(u))
	{
		assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=(k.endsWith("-control")?8:180)*2**20);
		assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	}
	keys(r.suites,suites);return jvmPacketPositions(r.suites);
}

/**
 * Collect fields independently checked in the installed alias and variant callers from both builds.
 *
 * @param records - Installed client records grouped by suite.
 */
export function jvmPacketPositions(records)
{
	keys(records,suites);const cells=[];
	for(const s of suites)
	{
		const b=records[s];hex(b.comparison);hex(b.build);keys(b.routes,routes);keys(b.originals,passes);
		for(const a of Object.values(b.originals))
		{assert.equal(a.test,tests[s]);hex(a.report);hex(a.tap);}
		for(const k of ["receipt","model","source","archive"])assert.notEqual(b.routes[routes[0]][k],b.routes[routes[1]][k],k);
		for(const route of routes)
		{
			const p=b.routes[route];for(const k of ["archive","pom","receipt","manifest","model","binding","source","runtime"])hex(p[k]);
			keys(p.callers,hosts);
			for(const h of hosts)for(const f of checkJvmPacketCaller(s,h,p.callers[h]))cells.push([h,f.shape,route,f.position].join("/"));
		}
	}
	assert.equal(cells.length,12);assert.equal(new Set(cells).size,12);return cells;
}

/**
 * Register verified positions for JVM Packet fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addJvmPacketFields(exact,ledger,read)
{
	const pin=ledger.jvmPacketFields;if(!pin)return 0;
	const evidence="jvm-packet-fields",raw=read(evidence),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),"f7db8b9b3adf03d053d4cbc8a4bdd67f7965c702180e913bb236772e227800b2");
	assert.equal(pin.sha256,sha256(raw));assert.deepEqual(pin.hosted,r.hosted);assert.equal(pin.log,r.log);
	assert.deepEqual(pin.comparison,Object.fromEntries(Object.entries(r.suites).map(([s,b])=>[s,b.comparison])));
	assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);const cells=jvmPacketKeys(r);
	for(const k of cells)assert.ok(!exact.has(k),k);
	for(const k of cells)exact.set(k,{evidence,voComment: pin.voComment});return cells.length;
}
