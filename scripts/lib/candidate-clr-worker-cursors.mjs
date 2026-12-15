/** @file Evidence for the primary C# async enumerator. The peer's SeriesIo call is not attributed to it. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {clrWorkerClient,clrWorkerReview} from "./candidate-clr-worker-witness.mjs";
import {clrDonor} from "./candidate-clr-worker-delivery.mjs";
import {checkClrDeliveryReport} from "./candidate-clr-delivery-observations.mjs";
import {checkedWorkerCursorContract} from "./candidate-worker-cursor-contract.mjs";
const hash=v=>sha256(canonicalJson(v)),lean="4949009a437faa0a484cdc50272476b2bc56d05457b06ca22910ce657fd46efb";
export const clrDeliveryDigest="2ef66ba55a3078cc15fc45a6facec47780072a23462419edf5045af8f4cb1fb4";
const specs=[{open: "Workers.series",next: "Workers.next",close: "Workers.close"},{open: "Workers.seriesIO",next: "Workers.nextIO",close: "Workers.closeIO"}];
/**
 * Identify the CLR worker cursor sources.
 *
 * @param get - Read a pinned source file by path.
 */
export function clrCursorSources(get)
{
	const source=get("Installed.cs"),author=get("Workers.lean"),s=source.toString();
	for(const term of ["a.Series(x).GetAsyncEnumerator()","Check(await c.MoveNextAsync() && ReferenceEquals(c.Current, x));","await Fails<A.DeclaredError<Box>>(() => c.MoveNextAsync().AsTask())","terminal.Declaration == \"Workers.next\" && ReferenceEquals(terminal.Payload, x)","Check(!await c.MoveNextAsync());","await foreach(var v in a.Series(x)) { Check(ReferenceEquals(v,x)); break; }","await Fails<ObjectDisposedException>(() => stale.MoveNextAsync().AsTask());"])assert.ok(s.includes(term),term);
	for(const term of ["def series (box : Box)","Task (Except Box (Option Box))","if ← cursor.first.swap false then return .ok (some cursor.box)","return .error cursor.box"])assert.ok(author.toString().includes(term),term);
	assert.equal(sha256(source),clrWorkerClient);assert.equal(sha256(author),lean);return {"Installed.cs": clrWorkerClient,"Workers.lean": lean};
}
/**
 * Validate the cursor package against its emitted API.
 *
 * @param options - Generated CLR API and deployment evidence.
 * @param options.api - Read hosted metadata for the selected revision.
 * @param options.evidence - Recorded producer observations.
 * @param options.files - Files supplied to the downstream application.
 * @param options.manifest - Manifest of the installed package.
 */
export function clrCursorPackage({api,evidence,files,manifest})
{
	const [site]=checkedWorkerCursorContract(api,evidence,{specs,flagArgument: false,review: clrWorkerReview});
	const path="lean-bridge/dotnet/src/LeanBridge.Workshop/Api.cs",src=files.get(path),dll="lib/net8.0/LeanBridge.Workshop.dll";
	assert.ok(src.toString().includes("public global::System.Collections.Generic.IAsyncEnumerable<T0> Series(T0 @box) => this.scope.Invoke(() => global::LeanBridge.Workshop.Delivery<T0>.Sequence(this.scope.Defer("));
	assert.equal(manifest.files[path].sha256,sha256(src));assert.equal(manifest.files[dll].sha256,sha256(files.get(dll)));
	return {site,facade: sha256(src),assembly: manifest.files[dll].sha256};
}
/**
 * Derive the CLR worker cursor observations from the verified delivery.
 *
 * @param delivery - Callback delivery mode selected for the build.
 * @param donor - Original worker build records.
 * @param verified - Independently verified build records.
 * @param inputs - Pinned source files and tool inputs.
 */
export function deriveClrCursors(delivery,donor,verified,inputs)
{
	assert.equal(hash(delivery),clrDeliveryDigest);assert.equal(hash(donor),clrDonor);
	checkClrDeliveryReport(delivery.report,donor,delivery.closure);
	assert.deepEqual(inputs,{"Installed.cs": clrWorkerClient,"Workers.lean": lean});
	for(const [file,id] of Object.entries(inputs))assert.equal(donor.control.inputs["tests/fixtures/dotnet-host-workers/"+file],id);
	assert.equal(delivery.report.inputs["Installed.cs"],clrWorkerClient);
	const routes={};for(const route of ["ordinary","reviewed"])
	{
		const facts=verified[route];assert.equal(facts.site.protocol.open,"Workers.series");assert.equal(facts.site.mode,"async-iterator");assert.match(facts.facade,/^[a-f0-9]{64}$/u);
		const trials=["first","second"].map(pass=>{
			const p=donor.passes[pass].packs[route],r=delivery.report.records[pass][route];
			assert.equal(p.publicIr,clrWorkerReview);assert.equal(p.dll,facts.assembly);assert.equal(r.files["LeanBridge.Workshop.dll"],p.dll);
			return {pass,restored: r.restored[route],receipt: p.receipt,tree: p.tree,app: r.files["Client.dll"],installed: hash(r.outputs.installed),relocated: hash(r.outputs.relocated)};
		});
		assert.equal(trials[0].restored,donor.passes.first.packs[route].archive.sha256);
		routes[route]={...facts,trials};
	}
	assert.notEqual(routes.ordinary.trials[0].receipt,routes.reviewed.trials[0].receipt);
	return {schemaVersion: 1,scope: "installed-csharp-async-iterator",candidate: delivery.candidate,donor: clrDonor,delivery: clrDeliveryDigest,inputs,routes,hosted: delivery.hosted,comparison: delivery.comparison,log: delivery.log};
}
