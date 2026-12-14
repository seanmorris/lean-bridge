/** @file Actual historical stock traces constrain comparisons; these unit tests award no repaired-release coverage. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {comparePortableOwnerStock,checkPortableOwnerProducerOrigin,portableOwnerControlHash,portableOwnerFieldCases,installedPortableOwnerFields} from "../scripts/lib/portable-owner-installs.mjs";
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
const repaired=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/portable-owner-installs.json",import.meta.url));
test("actual repaired Claim packages qualify exactly six resource fields after all sixteen independent stock installs",()=>{
	const expected=["ordinary-source","reviewed-ir"].flatMap(route=>["python","ruby","rust"].map(host=>[host,"resource",route,"field"].join("/")));
	const grant=new Set(["ordinary-source","reviewed-ir"].flatMap(route=>["ruby","rust"].map(host=>[host,"subtype",route,"field"].join("/"))));
	assert.deepEqual(installedPortableOwnerFields(raw,repaired,grant),expected);
	assert.throws(()=>installedPortableOwnerFields(raw,repaired,new Set(expected)));assert.throws(()=>installedPortableOwnerFields(raw,raw,new Set()));
	const r=JSON.parse(repaired);assert.equal(Object.values(r.routes).flatMap(v=>Object.values(v.hosts)).reduce((n,h)=>n+h.trials.length,0),16);
});
for(const [name,edit] of Object.entries({
	"historical compiler credit": r=>{r.product=original.product;}
	, "a different immutable verifier": r=>{r.verifier="0".repeat(40);}
	, "changed review inventory": r=>{r.inputs.routes["reviewed-full"].review="0".repeat(64);}
	, "missing full API": r=>{delete r.routes["ordinary-full"];}
	, "missing result-only API": r=>{delete r.routes["reviewed-result-only"];}
	, "missing host": r=>{delete r.routes["reviewed-full"].hosts.rust;}
	, "missing Python floor": r=>{r.routes["ordinary-full"].hosts.python.trials.pop();}
	, "missing relocated stock call": r=>{r.routes["ordinary-full"].hosts.ruby.trials[0].observations.pop();}
	, "changed field or lifetime observation": r=>{r.routes["ordinary-full"].hosts.rust.trials[0].observations[1].outputs[0]="changed\n";}
	, "changed stock Cargo binary inventory": r=>{r.routes["reviewed-full"].hosts.rust.trials[0].executables.extra="0".repeat(64);}
	, "manually requested Python support": r=>{r.routes["ordinary-full"].hosts.python.trials[0].resolution.requested.push("typing-extensions==4.16.0");}
	, "wrong public Gem name": r=>{r.routes["reviewed-full"].hosts.ruby.trials[0].resolution.requested=["other=1.0.0"];}
	, "wrong Cargo dependency feed": r=>{r.routes["ordinary-result-only"].hosts.rust.trials[0].registry="0".repeat(64);}
	, "missing source removal": r=>{r.routes["reviewed-result-only"].hosts.rust.trials[0].sourceRemoved=false;}
	, "substituted opened archive": r=>{r.routes["ordinary-full"].opened.python.archive="0".repeat(64);}
	, "substituted field caller": r=>{r.routes["reviewed-full"].authority.callers.ruby.sha256="0".repeat(64);}
	, "a missing clean build": r=>{r.routes["ordinary-full"].builds.pop();}
	, "a reused source root": r=>{const b=r.routes["ordinary-full"].builds;b[1].capture.project=b[0].capture.project;}
	, "an enabled compiler cache": r=>{r.routes["reviewed-full"].builds[0].capture.cache.policy="read-write";}
	, "an invented dependency snapshot": r=>{r.routes["ordinary-full"].builds[0].data.model.sourceIdentity.lakeDependencies={snapshotSha256: "0".repeat(64)};}
	, "a changed compiled field type": r=>{r.routes["reviewed-full"].builds[0].data.model.bindingIr.types.pop();}
	, "a substituted native receipt": r=>{r.routes["ordinary-full"].builds[0].data.component.runtimeIdentity="0".repeat(64);}
	, "a relabelled compiler capture": r=>{r.routes["reviewed-result-only"].builds[0].capture.product=original.product;}
	, "missing hosted relocation": r=>{r.routes["reviewed-full"].rows.second.relocatedInstallation=false;}
	, "missing early rejection": r=>{r.routes["ordinary-full"].rows.first.earlyAndLateRejection=false;}
	, "missing callback recovery": r=>{r.routes["reviewed-full"].rows.second.hostCallbackRecovery=false;}
	, "a missing result-only drop check": r=>{r.routes["reviewed-result-only"].rows.first.observations.rust.relocatedChecks=0;}
	, "a changed hosted receipt": r=>{r.routes["ordinary-full"].rows.first.packageSetReceipt.packages.pop();}
	, "an unbound hosted upload": r=>{r.origin.hosted.uploads["ordinary-full"].upload+=1;}
}))test("complete repaired Claim qualification rejects "+name,()=>{const r=JSON.parse(repaired);edit(r);assert.throws(()=>portableOwnerFieldCases(original,r,new Set()));});
