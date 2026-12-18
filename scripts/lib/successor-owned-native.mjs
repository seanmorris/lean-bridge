/** @file Reconcile the two C/C++ ownership builds against the original authors, headers, and installed calls. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {inspectOwnedSites} from "./candidate-owned-native-perl-sites.mjs";
import {nativePerlNewPositions} from "./candidate-native-perl-pair-cells.mjs";
import {repairedOwnerInputs,checkOwnerBuildRoots} from "./repaired-owner-builds.mjs";
import {ownedCheckedRecordHostedRoutes as routes} from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";

export const ownerProduct="c601940973e36c37c08b118f29538180f435b2ae",ownerHarness="d7f160b6cda6eba676657681d5064084b48ba4e0";
export const ownerOrigin={run: 48887029649,job: 150343437017,verifier: "392529eba8c998c97c73739300a0d82df5152be0"};
export const repairedOwnerOrigin={run: 49013456387,job: 150757961239,verifier: "4d2d548db12bf25227ace65482b6d0d56f1cc07e"};
const repairProduct="f3376a057d6bef9e0a88ea157d7e21c4245dfcf9";
const hash=o=>sha256(canonicalJson(o));

/**
 * Require both public interfaces to find every bundled provider under their moved prefix.
 *
 * @param seen - Installed public ownership caller result.
 * @param row - Package, exact component name and whether the sanitizer is required.
 */
export function checkOwnerMove(seen,row)
{
	const {stages,binaries}=seen.deployment,names=["ownership-config","ownership-pkg",...(row.sanitize?["ownership-asan"]:[])].sort();
	assert.deepEqual(Object.keys(binaries).sort(),names);
	assert.deepEqual(Object.keys(stages).sort(),["installed","moved","reoccupied"]);assert.deepEqual(stages.moved,stages.reoccupied);
	for(const name of names)
	{
		assert.match(binaries[name],/^[a-f0-9]{64}$/u);
		for(const [stage,data] of Object.entries(stages))
		{
			assert.deepEqual(Object.keys(data).sort(),names);const providers=data[name],keys=Object.keys(providers).sort();
			assert.deepEqual(keys,Object.keys(stages.installed[name]).sort());
			for(const lib of ["libowned_checked_records.so",row.component,"liblean_bridge_native.so","libleanshared.so"])assert.ok(keys.includes(lib),lib);
			for(const lib of keys)
			{
				assert.match(lib,/^lib[\w.-]+\.so(?:\.[0-9.]+)?$/u);const id=seen.manifest.files["lib/"+lib]?.sha256;assert.match(id,/^[a-f0-9]{64}$/u);
				const sdk=stage==="installed"?row.prefix:"moved sdk";assert.deepEqual(providers[lib],{file: sdk+"/lib/"+lib,sha256: id});
			}
		}
	}
}

/**
 * Read the four original handoffs (or a second set of identical receipts with the first archive bytes).
 *
 * @param root - One build's original reports, TAP output, and package set receipts.
 * @param read - Immutable product source reader.
 * @param blobs - Root with the actual retained package archives.
 * @param [product] - Frozen source checkout used to build these releases.
 */
export async function inspectOwnerBuild(root,read,blobs=root,product=ownerProduct)
{
	const refRaw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/owned-native-pair-first-sites.json",import.meta.url));
	assert.equal(sha256(refRaw),"24e4d54006f69de50d56b89bcef40c8c02532e82d2fd3698ddcefb12e4dec471");
	const ref=JSON.parse(refRaw).sites.rows;
	const raw=await readFile(join(root,"report.json")),report=JSON.parse(raw),tap=await readFile(join(root,"run.tap"),"utf8");
	assert.deepEqual(report.reports.map(r=>r.route),routes);
	assert.match(tap,/^# tests 4\n# suites 0\n# pass 4\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0$/mu);
	const titles=[...tap.matchAll(/^ok \d+ - installed (\S+) owned checked records execute through C and C\+\+ archives$/gmu)].map(m=>m[1]);
	assert.deepEqual(titles.sort(),[...routes].sort());
	const counts=[],moves=[],sets={};
	for(const r of report.reports)
	{
		const {route}=r,full=route.endsWith("-full"),hand=join("evidence",route,"handoff");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,hand,"package-set-receipt.json"),artifactRoot: join(blobs,hand)});
		assert.deepEqual(receipt,r.packageSetReceipt);assert.equal(result.archives,2);assert.equal(result.receiptSha256,r.retainedPackageSet.receiptSha256);
		assert.deepEqual(receipt.packages.map(p=>p.target),["c","cpp"]);sets[route]={receipt: result.receiptSha256,archives: {}};
		const checks={};
		for(const pkg of receipt.packages)
		{
			const host=pkg.target,seen=r.relocated[host],san=host==="cpp"&&full,prefix=pkg.name+"-"+pkg.version+"-"+host;
			checks[host]=host==="c"?(full?928:14):(full?197:3);assert.equal(r.observed[host].checks,checks[host]);
			assert.deepEqual([r.outputAtomicity,r.lifecycle[host],!!seen.sanitizer],[full,host==="c"?"manual-owner-release":san?"raii-plus-sanitizers":"raii",san]);
			checkOwnerMove(seen,{prefix,component: r.componentReceipt.library,sanitize: san});sets[route].archives[host]=pkg.artifacts[0];
			moves.push({route,host,assertions: checks[host],deployment: hash(seen.deployment),sanitizer: san});
		}
		counts.push({route,receiptSha256: result.receiptSha256,checks});
	}
	const sites=await inspectOwnedSites("native",root,product,sha256(raw),counts,read,blobs);
	for(const [i,v] of sites.rows.entries())
	{
		const orig=ref[i];for(const k of ["route","tree","source","binding","contract","sites"])assert.deepEqual(v[k],orig[k],k);
		for(const h of ["c","cpp"])for(const k of ["caller","checks","api",...(h==="cpp"?["cpp"]:[])])assert.deepEqual(v.clients[h][k],orig.clients[h][k],h+" "+k);
	}
	return {sets,sites: sites.rows,moves,tap: sha256(tap),report: sha256(raw)};
}

/**
 * Accept the 28 assigned positions only after both builds verified both profiles on all four route variants.
 *
 * @param r - Independently replayed hosted receipt.
 * @param [repair] - Require the repaired product and eight actual uncached builds.
 */
export function verifiedOwnershipPositions(r,repair=false)
{
	const h=r.hosted;
	const o=repair?repairedOwnerOrigin:ownerOrigin;
	assert.deepEqual([r.scope,r.product,r.harness,r.verifier,h.run,h.job,h.attempt],[repair?"repaired-stock-native-ownership":"successor-stock-native-ownership",repair?repairProduct:ownerProduct,repair?repairProduct:ownerHarness,o.verifier,o.run,o.job,1]);
	if(repair)
	{
		assert.deepEqual(r.inputs,repairedOwnerInputs);checkOwnerBuildRoots(r.builds,r.results);
	}
	assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);assert.match(h.log,/^[a-f0-9]{64}$/u);assert.notEqual(r.roots.first,r.roots.second);
	assert.deepEqual(r.results.first.sets,r.results.second.sets);assert.deepEqual(r.results.first.sites,r.results.second.sites);
	for(const pass of ["first","second"])
	{
		const v=r.results[pass];assert.deepEqual(v.moves.map(m=>[m.route,m.host,m.assertions,m.sanitizer]),routes.flatMap(route=>{
			const full=route.endsWith("-full");return [[route,"c",full?928:14,false],[route,"cpp",full?197:3,full]];
		}));
		assert.deepEqual(v.sites.map(s=>s.route),routes);assert.equal(new Set(v.sites.map(s=>s.tree)).size,4);
		for(const m of v.moves)assert.match(m.deployment,/^[a-f0-9]{64}$/u);
	}
	const ids=nativePerlNewPositions("native").sort();assert.deepEqual(r.positions,ids);return ids;
}
