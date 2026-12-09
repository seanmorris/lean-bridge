/** @file Compare two authenticated public-API replays without confusing locally built XS with shipped binaries. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {ownedCheckedRecordHostedLanes,ownedCheckedRecordHostedRoutes as routes} from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {compareOwnedBuilds} from "./owned-clean-build-comparison.mjs";
import {perlAbis,perlCandidateChecks} from "./native-perl-candidate.mjs";
import {ownedModuleSource} from "./candidate-owned-record-model.mjs";
import {nativePerlCallerHash} from "./candidate-owned-native-perl-sites.mjs";

const digest=v=>{assert.equal(typeof v,"string");assert.match(v,/^[a-f0-9]{64}$/u);};
const hash=v=>sha256(canonicalJson(v)),hosts=p=>p==="native"?["c","cpp"]:["perl"];
/**
 * Bind a projected public API to its own original acceptance receipt, not the other runner's.
 *
 * @param profile - Native (C and C++) or Perl.
 * @param candidate - Immutable producer commit, also permitting historical controls.
 * @param a - Original acceptance receipt whose bytes are pinned by the caller.
 * @param replay - Verified archive replay whose bytes are pinned by the caller.
 */
function checkTrial(profile,candidate,a,replay)
{
	const {build: b,sites: s}=replay,{hosted: h,producer: p}=a,lane=ownedCheckedRecordHostedLanes[profile];
	assert.deepEqual([a.schemaVersion,a.scope,a.candidate,p.producerCommit,p.lane],[1,profile+"-owned-checked-records",candidate,candidate,profile]);
	assert.deepEqual([h.repository,h.workflow,h.job.name,h.job.runnerGroup,h.event,h.runAttempt,h.conclusions.job],
		["seanmorris/lean-bridge",lane.workflow,lane.job,"GitHub Actions","workflow_dispatch",1,"success"]);
	assert.equal(h.artifact.name,lane.prefix+"-"+candidate);
	for(const id of [h.runId,h.job.id,h.artifact.id])assert.ok(Number.isSafeInteger(id)&&id>0);
	assert.ok(h.job.runnerName);digest(h.artifact.sha256);assert.equal(h.artifact.apiDigest,"sha256:"+h.artifact.sha256);
	assert.deepEqual(b.source,{runId: h.runId,jobId: h.job.id,artifactId: h.artifact.id,runner: h.job.runnerName,attempt: 1,zipSha256: h.artifact.sha256,acceptanceSha256: hash(a)});
	assert.deepEqual([b.candidate,b.profile,s.schemaVersion,s.candidate,s.profile,s.scope,s.report],
		[candidate,profile,1,candidate,profile,"installed-owned-native-perl-sites",p.reportSha256]);
	digest(p.reportSha256);
	for(const rows of [p.routes,b.routes,s.rows])assert.deepEqual(rows.map(v=>v.route),routes);
	for(const [i,route] of routes.entries())
	{
		const r=p.routes[i],br=b.routes[i],row=s.rows[i],full=route.endsWith("-full");
		assert.deepEqual([r.path,r.archives,r.receiptSha256,br.receiptSha256],["evidence/"+route+"/handoff",2,row.receipt,row.receipt]);
		assert.equal(br.archives.length,2);
		for(const v of br.archives)
		{
			assert.ok(Number.isSafeInteger(v.bytes)&&v.bytes>0);digest(v.sha256);
		}
		assert.equal(br.archives.reduce((s,a)=>s+a.bytes,0),r.archiveBytes);
		assert.deepEqual(br.checks,profile==="native"?r.checks:perlCandidateChecks(r));
		assert.deepEqual(Object.keys(row.clients).sort(),hosts(profile));assert.equal(row.source,ownedModuleSource);
		for(const k of ["model","binding","runtime","tree","receipt"])digest(row[k]);
		const direct={parameter: "serial/0",result: "newTicket/result"};
		assert.deepEqual(row.sites,full?{...direct,resourceField: "Claim.holder",subtypeField: "Grant.weight",checkedField: "Booking.window"}:direct);
		assert.deepEqual(row.contract,{
			record: "lean:OwnedCheckedRecords.Claim"
			, erased: "bounded"
			, fields: ["holder","quota"]
			, constructor: full?"OwnedCheckedRecords.mkClaim":null
			, callback: full?{export: "lean:OwnedCheckedRecords.withClaimCallback",callback: "bridge:Callbackb2d3d6fd4e031785f278",argument: "proved Claim",reply: "OwnedCheckedRecords.mkClaim"}:null
		});
		for(const host of hosts(profile))
		{
			const client=row.clients[host],slug="owned-checked-records"+(full?"":"-result-only");
			const pkg=host==="perl"?"LeanBridge-OwnedCheckedRecords-1.000":slug+"-1.0.0-"+host;
			const matched=br.archives.filter(v=>v.path==="archives/"+pkg+".tar.gz");
			assert.equal(matched.length,1);assert.equal(client.archive,matched[0].sha256);
			assert.equal(client.caller,nativePerlCallerHash(host,full));digest(client.api.header);
			assert.deepEqual(client.api.claim,["owned_checked_records_ticket_t holder;","mpz_srcptr quota;"]);
			assert.deepEqual(Object.keys(client.api.signatures).sort(),full?["callback","cb","claimFor","echo","input","result"]:["claimFor","input","result"]);
			if(host==="perl")
			{
				const counts={};
				for(const abi of perlAbis)for(const mode of ["build-xs","prebuilt-only"])
				{
					counts[abi+"/"+mode]=full?202:9;assert.equal(br.checks[abi+"/bin/perl/"+mode],full?202:9);
				}
				assert.deepEqual(client.matrix,counts);digest(client.perl.module);digest(client.xs.xs);
				assert.deepEqual([client.perl.claim,client.perl.grant,client.perl.booking],
					[["holder","quota"],full?["holder","weight","limit"]:null,full?["holder","window"]:null]);
			}
			else
			{
				const count=host==="cpp"?(full?197:3):(full?928:14);
				assert.deepEqual([client.checks,br.checks[host]],[count,count]);
				if(host==="cpp")for(const key of ["api","conversions","values"])digest(client.cpp[key]);
			}
		}
	}
}
/**
 * Keep both locally linked XS hashes; compare everything else, including each ABI's prebuilt ELF.
 *
 * @param profile - Native or Perl.
 * @param first - Verified route projection from the first trial.
 * @param second - Same route from the second trial.
 */
export function compareNativePerlRoute(profile,first,second)
{
	assert.ok(["native","perl"].includes(profile));
	const pair=[first,second].map(r=>structuredClone(r)),fallback=[];
	if(profile==="perl")for(const row of pair)
	{
		const images=row.clients.perl.xs.images,observed={};
		assert.deepEqual(Object.keys(images).sort(),[...perlAbis].sort());
		for(const abi of perlAbis)
		{
			const v=images[abi];for(const key of ["abi","elf","fallback"])digest(v[key]);
			assert.equal(v.path,"prebuilt/"+v.abi+"/OwnedCheckedRecords.so");
			observed[abi]=v.fallback;delete v.fallback;
		}
		fallback.push(observed);
	}
	assert.deepEqual(pair[0],pair[1],"Different installed API, caller, or packaged binary: "+first.route);
	return {route: first.route,equivalentSites: hash(pair[0]),fallback};
}
/**
 * Fail closed unless both original builds, including their dependency archives, agree.
 *
 * @param profile - Selected lane.
 * @param candidate - Expected producer SHA.
 * @param trials - Two authenticated acceptance and site replay pairs.
 */
export function nativePerlBuildPair(profile,candidate,trials)
{
	assert.ok(["native","perl"].includes(profile));assert.match(candidate,/^[a-f0-9]{40}$/u);assert.equal(trials.length,2);
	for(const {acceptance,replay} of trials)checkTrial(profile,candidate,acceptance,replay);
	const [a,b]=trials.map(t=>t.replay),comparison=compareOwnedBuilds(a.build,b.build);
	assert.equal(comparison.status,"identical","Release archives, receipts or checks differ between independent builds");
	assert.notEqual(a.build.source.acceptanceSha256,b.build.source.acceptanceSha256);
	const rows=a.sites.rows.map((row,i)=>compareNativePerlRoute(profile,row,b.sites.rows[i]));
	const pins=trials.map(({acceptance,replay})=>({acceptance: hash(acceptance),replay: hash(replay),report: replay.sites.report}));
	return {schemaVersion: 1,scope: "independent-installed-owned-native-perl",candidate,profile,comparison,rows,trials: pins};
}
