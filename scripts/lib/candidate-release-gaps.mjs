/** @file Join candidate-scoped installed receipts to the pinned type inventory without changing support claims. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { ownedCheckedRecordHostedRoutes as routes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import { ownedCheckedRecordPromotionProfiles as hosts } from "../../tests/helpers/owned-checked-record-promotion.mjs";
import { nominalPrimitiveSubtypeBrowserEngines,nominalPrimitiveSubtypeBrowserProfiles } from "../../tests/helpers/nominal-primitive-subtype-browser-fixture.mjs";
import { nominalPrimitiveSubtypePythonCounts,nominalPrimitiveSubtypePythonMinors } from "../../tests/helpers/nominal-primitive-subtype-python-fixture.mjs";
import { nominalPrimitiveSubtypeNativeCounts,nominalPrimitiveSubtypeNativeProfiles } from "../../tests/helpers/nominal-primitive-subtype-native-fixture.mjs";
import { nominalPrimitiveSubtypeJvmCounts,nominalPrimitiveSubtypeJvmProfiles } from "../../tests/helpers/nominal-primitive-subtype-jvm-fixture.mjs";

/**
 * Check each receipt against its VO digest, target and route identity before joining.
 *
 * @param ledger - Pinned candidate and reviewed receipt digests.
 * @param read - Reads one retained receipt by lane.
 */
export function checkedCandidateSlices(ledger, read)
{
	assert.match(ledger.candidate,/^[0-9a-f]{40}$/u);
	assert.deepEqual(ledger.receipts.map(r=>r.lane).sort(),Object.keys(hosts).sort());
	const slices = new Map();
	for(const {lane,voComment,sha256: pin} of ledger.receipts)
	{
		const bytes = read(lane);
		assert.equal(sha256(bytes),pin,"Wrong receipt for "+lane);
		const r = JSON.parse(bytes);
		assert.equal(r.candidate,ledger.candidate);
		const singleJob = ["javascript","php-wasm"].includes(lane);
		const scope = (lane === "javascript" ? "npm" : lane)+"-owned-checked-records";
		assert.equal(r.scope,scope+(singleJob ? "" : "-clean-builds"));
		if(singleJob)
		{
			assert.equal(r.producer.producerCommit,ledger.candidate);
			assert.equal(r.producer.lane,lane);
		}
		else
		{
			assert.equal(r.status,"identical");
			assert.equal(new Set(r.builds.map(b=>b.runId)).size,2);
			assert.ok(r.routes.every(row=>row.differences.length===0));
		}
		assert.deepEqual((singleJob ? r.producer.routes : r.routes).map(row=>row.route),routes);
		for(const profile of hosts[lane])
		{
			assert.ok(!slices.has(profile),"Duplicate host receipt");
			slices.set(profile,[{shape: "checked-record",evidence: "owned-checked-record-"+lane+"-hosted-installed",voComment}]);
		}
	}
	const raw = read("javascript-owned-subtype");
	assert.equal(sha256(raw),ledger.npmOwnedSubtype.sha256,"Wrong supplemental npm receipt");
	const supplemental = JSON.parse(raw);
	assert.equal(supplemental.scope,"owned-subtype-npm-browser");
	assert.equal(supplemental.candidate,ledger.candidate);
	assert.equal(supplemental.replay.producerCommit,ledger.candidate);
	assert.equal(supplemental.sourceReceiptSha256,ledger.receipts.find(r=>r.lane==="javascript").sha256);
	assert.deepEqual(supplemental.replay.profiles,hosts.javascript);
	assert.deepEqual(supplemental.replay.accepted.routes.map(r=>r.route),["ordinary","reviewed"]);
	for(const host of hosts.javascript)
		slices.get(host).push({shape: "subtype",position: "field",evidence: "owned-subtype-javascript-hosted-installed",voComment: ledger.npmOwnedSubtype.voComment});
	return slices;
}

/**
 * Join Node and browser receipts for identical npm handoffs. Other lanes have independent archives.
 *
 * @param ledger - Current candidate ledger.
 * @param read - Read the stored receipt bytes.
 */
export function nominalCandidateSlices(ledger, read)
{
	const slices = new Map(), handoffs = new Map();
	for(const [lane,pin,profiles] of [
		["npm",ledger.nominalSubtypeNpm,["node-javascript","node-typescript"]]
		, ["browser",ledger.nominalSubtypeBrowser,nominalPrimitiveSubtypeBrowserProfiles]
		, ["python",ledger.nominalSubtypePython,["python"]]
		, ["native",ledger.nominalSubtypeNative,nominalPrimitiveSubtypeNativeProfiles]
		, ["jvm",ledger.nominalSubtypeJvm,nominalPrimitiveSubtypeJvmProfiles]
	]) {
		const raw = read("nominal-subtype-"+lane);
		assert.equal(sha256(raw),pin.sha256,"Wrong nominal-Subtype "+lane+" receipt");
		const receipt = JSON.parse(raw);
		assert.equal(receipt.scope,"nominal-primitive-subtype-"+lane);
		assert.equal(receipt.candidate,ledger.candidate);
		assert.deepEqual(receipt.routes.map(x=>x.route+"-"+x.mode),routes);
		for(const host of profiles) slices.set(host,[]);
		for(const row of receipt.routes)
		{
			const full = row.mode==="full", key = row.route+"-"+row.mode;
			assert.equal(row.producerCommit,ledger.candidate);
			const libc = lane==="python" || lane==="native" || lane==="jvm";
			if(!libc)
			{
				assert.equal(row.checks,full ? 1213 : 578);
				assert.equal(row.rejections,full ? 283 : 0);
			}
			if(libc)
			{
				assert.equal(receipt.schemaVersion,1);
				assert.equal(row.executions,lane==="jvm" ? 6 : 4);
				assert.equal(row.floor,"2.38");
				assert.equal(row.runtime.platform,"linux"); assert.equal(row.runtime.arch,"x64");
				assert.match(row.runtime.glibc,/^2\.\d+$/u);
				assert.ok(Number(row.runtime.glibc.split(".")[1])>=38);
				if(lane!=="jvm") assert.equal(row.dispatchObserved,false);
				for(const digest of [row.receiptSha256,row.tapSha256]) assert.match(digest,/^[a-f0-9]{64}$/u);
				if(lane==="jvm")
				{
					assert.deepEqual(row.profiles,profiles);
					assert.match(row.javaVersion,/^openjdk 22\.0\.2 /u);
					assert.match(row.kotlinVersion,/^info: kotlinc-jvm 2\.2\.0 \(JRE 22\.0\.2[+)]/u);
					for(const key of ["checks","rejections","hostRejections","snapshotControls"])
						assert.equal(row[key],3*profiles.reduce((sum,p)=>sum+nominalPrimitiveSubtypeJvmCounts[p][row.mode][key],0));
					assert.deepEqual(row.artifacts.map(a=>a.path).sort(),["jar","pom"].map(ext=>"archives/nominalprimitivesubtypes-1.0.0."+ext));
					for(const artifact of row.artifacts)
					{
						assert.ok(Number.isSafeInteger(artifact.bytes) && artifact.bytes>0);
						assert.match(artifact.sha256,/^[a-f0-9]{64}$/u);
					}
					for(const digest of [row.toolsSha256,row.verificationSha256,row.reportSha256]) assert.match(digest,/^[a-f0-9]{64}$/u);
				}
				else if(lane==="python")
				{
					assert.deepEqual(row.minors,nominalPrimitiveSubtypePythonMinors);
					assert.deepEqual(row.counts,nominalPrimitiveSubtypePythonCounts[row.mode]);
					assert.equal(row.handoff.archivePath,"handoff/archives/nominalprimitivesubtypes-1.0.0-py3-none-manylinux_2_38_x86_64.whl");
					assert.match(row.handoff.archiveSha256,/^[a-f0-9]{64}$/u);
				}
				else
				{
					assert.deepEqual(row.profiles,profiles);
					assert.equal(row.initialExecutions,2);
					assert.deepEqual(row.counts,Object.fromEntries(profiles.map(p=>[p,nominalPrimitiveSubtypeNativeCounts[p][row.mode]])));
					assert.deepEqual(row.packages.map(pkg=>pkg.profile),profiles);
					for(const pkg of row.packages)
					{
						assert.equal(pkg.artifact.path,"archives/nominalprimitivesubtypes-1.0.0-"+pkg.profile+".tar.gz");
						assert.ok(Number.isSafeInteger(pkg.artifact.bytes) && pkg.artifact.bytes>0);
						for(const digest of [pkg.artifact.sha256,pkg.receiptSha256,pkg.packageFileSetSha256]) assert.match(digest,/^[a-f0-9]{64}$/u);
					}
				}
			}
			else if(lane==="browser")
			{
				assert.deepEqual(row.profiles,profiles);
				assert.deepEqual(row.engines,nominalPrimitiveSubtypeBrowserEngines);
				assert.equal(row.browserExecutions,12);
				assert.deepEqual({receipt: row.receiptSha256,...row.archiveSha256},handoffs.get(key));
			}
			else
			{
				assert.equal(row.executions,2);
				assert.deepEqual(Object.keys(row.artifacts).sort(),["@lean-bridge/runtime","nominalprimitivesubtypes"]);
				handoffs.set(key,{
					receipt: row.receiptSha256
					, component: row.artifacts.nominalprimitivesubtypes.sha256
					, runtime: row.artifacts["@lean-bridge/runtime"].sha256
				});
			}
			const path = row.route==="ordinary" ? "ordinary-source" : "reviewed-ir";
			const evidence = receipt.scope+"-"+key+"-installed";
			for(const host of profiles) for(const position of full ? ["parameter","result","field"] : ["result"])
				slices.get(host).push({shape: "subtype",path,position,evidence,voComment: pin.voComment});
		}
	}
	return slices;
}

/**
 * Emit every baseline identity, retaining its historical state separately from candidate evidence.
 *
 * @param doc - Inventory read from the candidate commit, never the verifier working tree.
 * @param slices - Verified owned package receipts by consumer profile.
 * @param exact - Reviewed new receipts keyed by complete inventory cell, independent of historical evidence.
 */
export function* candidateGapRows(doc, slices, exact = new Map())
{
	const byCell = new Map(), seen = new Set();
	for(const o of doc.observations)
		for(const shape of o.shapes) for(const profile of o.profiles) for(const pos of o.positions)
		{
			const id = [profile,shape,o.path,pos].join("/");
			assert.ok(!byCell.has(id),"Overlapping observations: "+id);
			byCell.set(id,o);
		}
	const excluded = new Set(doc.baseline.exclusions.map(e=>e.profile+"/"+e.shape));
	for(const {id: shape,family} of doc.shapes)
		for(const {id: profile} of doc.profiles)
			for(const path of doc.paths) for(const position of doc.families[family].positions)
			{
				const id = [profile,shape,path,position].join("/");
				const o = byCell.get(id), installed = o?.stages.installedExecution;
				const prior = installed?.evidence ?? [];
				const requirement = excluded.has(profile+"/"+shape) ? "reviewed-exclusion" : family==="proof" ? "required-erasure" : "required";
				const matches = (slices.get(profile) ?? []).filter(s => requirement!=="reviewed-exclusion"
					&& s.shape===shape && (!s.position || s.position===position) && (!s.path || s.path===path)
					&& installed?.state==="passed" && o.stages.packaging?.state==="passed"
					&& prior.includes(s.evidence) && o.stages.packaging.evidence.includes(s.evidence));
				const confirmed = matches.map(({evidence,voComment})=>({evidence,voComment}));
				if(exact.has(id))
				{
					assert.notEqual(requirement,"reviewed-exclusion","Receipt names an excluded cell: "+id);
					confirmed.push(exact.get(id)); seen.add(id);
				}
				yield {
					id
					, family
					, profile
					, shape
					, path
					, position
					, requirement
					, observation: o?.id ?? null
					, installedState: installed?.state ?? "unreviewed"
					, historicalEvidence: prior
					, candidateSlices: confirmed
				};
			}
	assert.equal(seen.size,exact.size,"Receipt names a cell outside the pinned inventory");
}
