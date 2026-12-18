/** @file Admit only independently replayed Python/Ruby/Rust packet fields, not entire type families. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {nativeAliasReviewedIr} from "../../tests/helpers/native-alias-fixture.mjs";
import {cVariantReviewedIr} from "../../tests/helpers/c-variant-fixture.mjs";
import {recursiveReviewedIr} from "../../tests/helpers/recursive-fixture.mjs";
import {portableReleaseKeys} from "./candidate-portable-dependent-cells.mjs";
import {portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";
import {packetMemberSites,packetRejections,portablePacketHosts,portablePacketPins,portablePacketRoutes as routes} from "./candidate-portable-packet-inputs.mjs";
const verifier="589f6671038dbcc7f02097a06bbb576dbb33075a",hash=x=>sha256(canonicalJson(x)),suites=["aliases","variants"];
const passes=["first","second"],readFixture=n=>readFileSync(new URL("../../tests/fixtures/candidate-portable-packets/"+n,import.meta.url));
/**
 * Hash the public record shape and method used by the Packet client.
 *
 * @param s - Packet suite.
 * @param h - Downstream language.
 */
function api(s,h)
{
	if(s==="recursive")return hash({suite: s,host: h,record: "Envelope",method: "envelope",fields: ["tree:Tree"]});
	const alias=s==="aliases",record=alias?"PacketView":"Nested",method=alias?"change_packet":"echo_nested";
	const fields=alias?[h==="ruby"?"count:reader":"count:Count"]:h==="ruby"?["current:reader","events:reader"]:["current:Signal",h==="rust"?"events:Vec<Signal>":"events:sequence(Signal)"];
	return hash({suite: s,host: h,record,method,fields});
}
const flat={suites,verifier,run: 48294163640,job: 148269058009,cells: 18};
const recursive={suites: ["recursive"],verifier: "97fb8a57f2dafc1d3077522bfc52853c74a470e9",run: 48338110099,job: 148424672115,cells: 6};
/**
 * Validate the installed evidence for portable Packet fields.
 *
 * @param r - Recorded package and application evidence for portable Packet fields.
 */
export const portablePacketKeys=r=>installedPacketKeys(r,flat);
/**
 * Select the recursive field contract for the portable package receipt.
 *
 * @param r - Recorded package and application evidence for portable Packet fields.
 */
export const portableRecursiveFieldKeys=r=>installedPacketKeys(r,recursive);
/**
 * Validate the installed evidence for portable Packet fields.
 *
 * @param r - Recorded package and application evidence for portable Packet fields.
 * @param lane - Host-specific package checks and expected source identities.
 */
function installedPacketKeys(r,lane)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.hosted.run,r.hosted.job,r.hosted.attempt],[1,"installed-portable-packet-members",corpusCandidate,lane.verifier,lane.run,lane.job,1]);
	assert.match(r.log,/^[0-9a-f]{64}$/u);assert.deepEqual(Object.keys(r.suites).sort(),lane.suites);
	const names=lane.suites.flatMap(s=>[s+"-control",...passes.flatMap(p=>routes.map(a=>[s,p,a].join("-")))]);
	assert.deepEqual(Object.keys(r.hosted.uploads).sort(),names.sort());
	assert.equal(new Set(Object.values(r.hosted.uploads).map(u=>u.upload)).size,names.length);
	for(const [k,u] of Object.entries(r.hosted.uploads))
	{assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(k.endsWith("-control")?24:220)*2**20);assert.match(u.digest,/^sha256:[0-9a-f]{64}$/u);}
	const cells=[];for(const s of lane.suites)
	{
		const p=portablePacketPins[s],sr=r.suites[s],fields=packetMemberSites(s,({aliases: nativeAliasReviewedIr,variants: cVariantReviewedIr,recursive: recursiveReviewedIr}[s])());
		assert.deepEqual(sr.fields,fields);const extra={},bounds={},hosts={},expectedApi={};
		const invalid=readFixture(s+"-invalid.rs");extra["verifier:"+s+"-invalid.rs"]=sha256(invalid);
		for(const [h,info] of Object.entries(portablePacketHosts))
		{
			const key=s+"."+info.ext,b=readFixture(key);extra["verifier:"+key]=sha256(b);
			const program=b.toString();assert.equal(program.split("__EDGE__").length,2);
			hosts[h]={...info,source: sha256(program.replace("__EDGE__",h==="python"?"False":"false"))};
			bounds[h]=sha256(program.replace("__EDGE__",h==="python"?"True":"true"));expectedApi[h]=api(s,h);
		}
		const keys=portableReleaseKeys(sr,{
			verifier: lane.verifier,hosts,trees: p.trees
			, source: src=>{const orig=Object.fromEntries(Object.entries(src).filter(([k])=>!k.startsWith("verifier:")));assert.equal(hash(orig),p.author);return hash({...orig,...extra});}
			, bounds: ()=>bounds
			, distribution: h=>s+(h==="python"?"_api":"-api")
			, keys: (h,route)=>fields.map(f=>[h,f.shape,route,f.position].join("/"))
			, trial: (t,route,pass,rel,packages)=>{const e=t.clients.rust[0].probes;assert.deepEqual([e.exit,e.source,e.sites],[101,sha256(invalid),packetRejections(s,invalid,e.errors)]);
				return portableDirectFinTrial(t,route,pass,rel,packages,{hosts,trees: p.trees,bounds,api: expectedApi,output: p.output,success: ()=>s+"-packet"});}
		});cells.push(...keys);
	}
	assert.equal(cells.length,lane.cells);assert.equal(new Set(cells).size,lane.cells);return cells;
}
/**
 * Register verified positions for portable Packet fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPortablePacketFields(exact,ledger,read)
{
	return addPacketEvidence(exact,ledger.portablePacketFields,read,"portable-packet-fields","3800e7b5b264d3eacb127147b8523dadf1ae37fa2026650ed499d2c83e3f7fee",flat);
}
/**
 * Register recursive fields separately from the flat Packet suite.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPortableRecursiveFields(exact,ledger,read)
{
	return addPacketEvidence(exact,ledger.portableRecursiveFields,read,"portable-recursive-field","16386c0b840f450bbe250645ebeb825f65687b5accb0c3f6ac267d2da6ce78a9",recursive);
}
/**
 * Check the pinned packet receipt before adding any of its installed fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param pin - Ledger entry for this suite.
 * @param read - Read the original receipt bytes by name.
 * @param evidence - Receipt name used in the matrix.
 * @param digest - Required SHA-256 of the receipt.
 * @param lane - Host-specific package checks and expected source identities.
 */
function addPacketEvidence(exact,pin,read,evidence,digest,lane)
{
	if(!pin)return 0;const b=read(evidence),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),digest);assert.equal(pin.sha256,digest);
	assert.deepEqual(pin.hosted,r.hosted);assert.equal(pin.log,r.log);assert.deepEqual(pin.comparison,Object.fromEntries(lane.suites.map(s=>[s,r.suites[s].comparison])));
	assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const keys=installedPacketKeys(r,lane);for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence,voComment: pin.voComment});return keys.length;
}
