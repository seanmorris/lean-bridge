/** @file Actual historical stock traces constrain comparisons; these unit tests award no repaired-release coverage. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {comparePortableOwnerStock,checkPortableOwnerProducerOrigin,portableOwnerControlHash} from "../scripts/lib/portable-owner-installs.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/portable-owner-controls.json",import.meta.url));assert.equal(sha256(raw),portableOwnerControlHash);const original=JSON.parse(raw),stock=host=>structuredClone(original.routes["ordinary-full"].hosts[host]),hash=v=>sha256(canonicalJson(v));
test("identical historical public observations compare across all four modes and every host",()=>{for(const route of Object.values(original.routes))for(const [host,value] of Object.entries(route.hosts))comparePortableOwnerStock(host,value,structuredClone(value));});
test("only the two self-identified Rust caller binaries can vary across stock compilations",()=>{const r=stock("rust");r.trials[0].executables={consumer: "1".repeat(64),bounds: "2".repeat(64)};comparePortableOwnerStock("rust",stock("rust"),r);});
for(const [name,host,edit] of [
	["unknown executable","rust",r=>{r.trials[0].executables.foreign="3".repeat(64);}]
	, ["missing executable","rust",r=>{delete r.trials[0].executables.bounds;}]
	, ["invalid executable identity","rust",r=>{r.trials[0].executables.bounds="invalid";}]
	, ["one binary passed off as two callers","rust",r=>{r.trials[0].executables.bounds=r.trials[0].executables.consumer;}]
	, ["changed public output","rust",r=>{r.trials[0].observations[1].outputs[0]="changed\n";}]
	, ["changed packaged runtime identity","rust",r=>{r.trials[0].inner="3".repeat(64);}]
	, ["changed lockfile","rust",r=>{r.trials[0].lock="3".repeat(64);}]
	, ["changed caller bytes","rust",r=>{r.caller="3".repeat(64);}]
	, ["changed compiler","rust",r=>{r.identities[0].sha256="3".repeat(64);}]
	, ["new trace property","rust",r=>{r.trials[0].unexpected=true;}]
	, ["new receipt property","rust",r=>{r.unexpected=true;}]
	, ["different interpreter","python",r=>{r.trials[0].interpreter="3".repeat(64);}]
	, ["missing Python floor","python",r=>{r.trials.pop();}]
	, ["different Gem resolver","ruby",r=>{r.trials[0].resolution.requested=["other=1.0.0"];}]
])test("stock field comparison rejects "+name,()=>{const r=stock(host);edit(r);assert.throws(()=>comparePortableOwnerStock(host,stock(host),r));});
/** Actual authenticated hosted bytes still do not replace independent stock repaired executions. */
function actualOrigin()
{
	const bytes=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/portable-owner-hosted.json",import.meta.url)),r=JSON.parse(bytes);assert.equal(sha256(bytes),"ccb088a6f0090b6505d659423bffde0013c74b3a775beb3b50e18506ffb74e2a");assert.equal(bytes.toString(),canonicalJson(r));return r;
}
test("the authenticated hosted producer alone does not return cases or claim independent stock executions",()=>{const r=actualOrigin();assert.equal(checkPortableOwnerProducerOrigin(r),r.control);assert.equal(r.routes,undefined);});
for(const [name,edit] of Object.entries({
	"different job": r=>{r.hosted.job=1;}
	, "another attempt": r=>{r.hosted.attempt=2;}
	, "missing result-only upload": r=>{delete r.hosted.uploads["reviewed-result-only"];}
	, "reused archive upload": r=>{r.hosted.uploads["reviewed-full"].upload=r.hosted.uploads["ordinary-full"].upload;}
	, "oversized control": r=>{r.hosted.uploads.control.bytes=17*2**20;}
	, "unsigned upload digest": r=>{r.hosted.uploads.control.digest="3".repeat(64);}
	, "substituted signed upload": r=>{r.hosted.uploads.control.digest="sha256:"+"3".repeat(64);}
	, "another original upload": r=>{r.hosted.uploads.control.upload+=1;}
	, "unrecorded origin property": r=>{r.extra=true;}
	, "missing compiler capture": r=>{delete r.control.captures.first["ordinary-full"];r.comparison=hash(r.control);}
	, "different source inventory": r=>{r.control.inputs.source="0".repeat(64);r.comparison=hash(r.control);}
	, "wrong package identity": r=>{r.control.trials[0].cases["ordinary-full"].receipt="0".repeat(64);r.comparison=hash(r.control);}
	, "unbound comparison": r=>{r.comparison="0".repeat(64);}
	, "relabelled older compiler": r=>{r.control.candidate=original.product;r.comparison=hash(r.control);}
}))test("portable field producer origin rejects "+name,()=>{const r=actualOrigin();edit(r);assert.throws(()=>checkPortableOwnerProducerOrigin(r));});
