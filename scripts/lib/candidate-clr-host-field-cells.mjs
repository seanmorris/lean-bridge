/** @file Count only host-object fields exercised by the original CLR caller after relocation. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),routes=["ordinary","reviewed"];
const name="clr-host-fields",digest="b6e83c011f29d34066931a1b80457a0f85eb9a4d18a2b0c1ceeb4291419df9c6";
/**
 * Validate the installed evidence for CLR host-object fields.
 *
 * @param r - Recorded package and application evidence for CLR host-object fields.
 */
export function clrHostFieldKeys(r)
{
	const {schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;
	assert.deepEqual([schemaVersion,candidate,verifier,r.scope],[1,corpusCandidate,"24374ef12adbd49f61b98cf22e2fffa92218e7ba","installed-clr-host-object-fields"]);
	assert.equal(r.comparison,hash({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
	assert.equal(hash({inputs,controls}),"cda529e31272107f02889354ed84d57579c176c5affb0ccc27a0cdb673397217");
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[48265693332,148170407564,1]);hex(r.log);
	const uploads=r.hosted.uploads;assert.deepEqual(Object.keys(uploads).sort(),["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"]);
	assert.equal(new Set(Object.values(uploads).map(a=>a.upload)).size,5);
	for(const [k,a] of Object.entries(uploads))
	{assert.ok(Number.isSafeInteger(a.upload)&&a.upload>0);assert.ok(a.bytes>0&&a.bytes<=(k==="control"?16:165)*1024**2);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);}
	assert.equal(tools.sdk,"8.0.424");hex(tools.binary);assert.deepEqual(Object.keys(tools.versions).sort(),["host/fxr","shared/Microsoft.NETCore.App"]);Object.values(tools.versions).forEach(v=>assert.match(v,/^8\.0\.\d+$/u));
	assert.deepEqual(trials.map(t=>t.pass),["first","second"]);assert.deepEqual(trials[0].packs,trials[1].packs);
	assert.notEqual(trials[0].packs.ordinary.receipt,trials[0].packs.reviewed.receipt);assert.notEqual(trials[0].packs.ordinary.archive,trials[0].packs.reviewed.archive);
	for(const t of trials)
	{
		hex(t.tap);assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.observations).sort(),routes);
		for(const route of routes)
		{
			const p=t.packs[route],a=p.archiveContents,o=t.observations[route];
			assert.equal(p.tree,inputs.history.default[route].tree);assert.deepEqual([p.closedFeed,p.sdkFree,p.secondMove],[true,true,true]);
			[p.archive,p.receipt,p.binding,p.runtime,o.report,o.client,a.manifest,a.fileSet,a.bindings].forEach(hex);assert.equal(p.archive,p.restored);assert.ok(p.archiveBytes>0);
			assert.deepEqual(a.sites,{type: "lean:Gauge.Pair",fields: ["lead","spare"],operation: "Gauge.flip"});assert.equal(a.floor,"2.38");
			if(route==="reviewed")assert.equal(a.bindings,inputs.reviewedInput);
			assert.equal(p.observed,"CLR pair: original meters, isolated byte arrays, exact BigInteger, two-record prevalidation, partial native output, captured fields and last release");
			hex(p.assemblies["LeanBridge.Workshop.dll"]);for(const n of ["libleanshared.so","liblean_bridge_native.so","liblb_dotnet_host_"+p.runtime+".so"])hex(p.native["runtimes/linux-x64/native/"+n]);
		}
	}
	return ["dotnet/host-object/ordinary-source/field","dotnet/host-object/reviewed-ir/field"];
}
/**
 * Register verified positions for CLR host-object fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addClrHostFieldCells(exact,ledger,read)
{
	const pin=ledger.clrHostFields;if(!pin)return 0;
	const raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),digest);assert.equal(pin.sha256,digest);
	assert.equal(r.log,pin.log);assert.equal(r.comparison,pin.comparison);assert.deepEqual(r.hosted,pin.hosted);assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const keys=clrHostFieldKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
