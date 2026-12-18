/** @file Bind application launches and their deployed binary closure to each original NuGet build. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {clrWorkerReview} from "./candidate-clr-worker-witness.mjs";
import {clrDonor,clrProject,deliverySourcePins,clrDeliveryOutput} from "./candidate-clr-worker-delivery.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedClrWorkerReceipt} from "./repaired-clr-worker-builds.mjs";
export const repairedClrDeliveryVerifier="07a999c6cb2e94f3b7fc0a108d966e1a9a136797";
export const clrDeliveryLane={
	run: 48285054632
	, job: 148237378570
	, verifier: "cc383a0d6f0aae486ae29beb926c20b511126be9"
	, title: "Installed C# worker delivery"
	, tag: "clr-worker-delivery"
	, only: "clr-worker-delivery"
	, workflow: "candidate-clr-worker-delivery.yml"
	, requireSuccess: true
	, maxMiB: 2
	, setup: ["Check out the verifier and donor receipt","Check out the frozen C# applications","Verify the SDK, frozen callers and donor identities"]
	, execution: "Restore original NuGet archives and run the relocated C# applications"
	, uploadStep: "Retain standalone CLR delivery observations"};
const hex=s=>assert.match(s,/^[a-f0-9]{64}$/u),hash=v=>sha256(canonicalJson(v)),routes=["ordinary","reviewed"],passes=["first","second"];
/**
 * Verify the restored worker files and public calls against the original NuGet deployment.
 *
 * @param v - Independent application delivery report.
 * @param donor - Original worker build records.
 * @param closure - Expected files present after deployment.
 * @param packageHashes - Required archive hashes by author route.
 */
export function checkClrDeliveryReport(v,donor,closure,packageHashes)
{
	const repair=packageHashes!==undefined;
	if(repair)
	{
		assert.equal(hash(donor),repairedClrWorkerReceipt);
		assert.deepEqual(Object.keys(packageHashes).sort(),["ordinary","peer","reviewed"]);
		for(const h of Object.values(packageHashes))assert.match(h,/^[A-Za-z0-9+/]{86}==$/u);
	}
	assert.deepEqual([v.schemaVersion,v.candidate,v.verifier,v.donor,v.inputs,v.project],[1,repair?workshopPackageProduct:corpusCandidate,repair?repairedClrDeliveryVerifier:clrDeliveryLane.verifier,repair?repairedClrWorkerReceipt:clrDonor,deliverySourcePins,sha256(clrProject)]);
	const pins={...donor.hosted.uploads};delete pins.control;assert.deepEqual(v.ids,pins);
	assert.deepEqual(Object.keys(v.site).sort(),routes);assert.deepEqual(v.site.ordinary,v.site.reviewed);assert.equal(v.site.ordinary.publicIr,clrWorkerReview);
	assert.equal(hash(v.site.ordinary),"00e8f11c4f45f77c6d6fa7cb0fd14eafed34c1d2b276d67a1519245610196e9e");
	assert.deepEqual(Object.keys(v.site.ordinary.sites).sort(),["Workers.echo","Workers.outcome","Workers.recover","Workers.reject","Workers.relay","Workers.scalar","Workshop.mapped","Workshop.read","Workshop.update"]);
	assert.equal(v.tools.version,"8.0.424");hex(v.tools.binary);assert.deepEqual(Object.keys(v.tools.versions).sort(),["host/fxr","shared/Microsoft.NETCore.App"]);Object.values(v.tools.versions).forEach(n=>assert.match(n,/^8\.0\.\d+$/u));
	const lines=[];assert.deepEqual(Object.keys(v.records).sort(),passes);assert.deepEqual(Object.keys(closure).sort(),["ordinary","peer","reviewed"]);
	for(const pass of passes)
	{
		assert.deepEqual(Object.keys(v.records[pass]).sort(),routes);
		for(const r of routes)
		{
			const t=v.records[pass][r],selected=[r,"peer"],expected={};
			assert.deepEqual(t.restored,Object.fromEntries(selected.map(k=>[k,donor.passes[pass].packs[k].archive.sha256])));
			if(repair)
			{
				const records={};for(const route of selected)
				{const n=route==="peer"?"Acme.Peer":"Acme.Workshop";
					records[n]={requested: "[1.0.0, 1.0.0]",resolved: n+"/1.0.0",sha512: packageHashes[route],feed: "prepared-only"};}
				assert.deepEqual(t.resolution,records);
			}
			for(const k of selected)for(const [file,digest] of Object.entries(closure[k]))
			{
				hex(digest);if(Object.hasOwn(expected,file))assert.equal(expected[file],digest,file);expected[file]=digest;
			}
			assert.deepEqual(t.expectedFiles,expected);for(const [k,h] of Object.entries(expected))assert.equal(t.files[k],h,k);
			assert.deepEqual(Object.keys(t.files).filter(p=>p.endsWith(".dll")||p.includes(".so")).sort(),["Client.dll",...Object.keys(expected)].sort());
			for(const n of ["Client.runtimeconfig.json","Client.deps.json","Client.dll"])hex(t.files[n]);Object.values(t.files).forEach(hex);
			assert.deepEqual(Object.keys(t.outputs).sort(),["installed","relocated"]);for(const o of Object.values(t.outputs))clrDeliveryOutput(o);
			lines.push(pass+"/"+r+": restore the exact original NuGet packages and compile the public callers",pass+"/"+r+" verified standalone CLR delivery "+hash(t));
		}
	}
	for(const r of routes)for(const k of ["restored","expectedFiles","files"])assert.deepEqual(v.records.first[r][k],v.records.second[r][k]);
	lines.push("Verified installed CLR delivery "+hash(v));return lines;
}
