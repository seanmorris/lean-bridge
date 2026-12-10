/** @file Compare independently linked callback programs to the original hosted assertions and library identities. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
export const callbackMovePins={
	"c-callables": "d2db7880b746529672f3624604f3845bbd678d33e9df5eba7bf99f9b1bf22e2f"
	, "cpp-callables": "9b0138ec97074df710fc4ffb1f06c6b0cb7ee61e1024a1ff6b32873b6e628997"
	, "c-structured-callables": "f471aea7ec1657b5235948951df360967c1245a033a05f58bf6c2a2c420cedbf"
	, "cpp-structured-callables": "5ac93a5b795d6b6bcf61b1177f873273749e41c08e568e8a014148741e013f86"
};
const keys=(o,a)=>assert.deepEqual(Object.keys(o).sort(),a.toSorted());
/**
 * Validate one pinned package's build, installation and unchanged relocation.
 *
 * @param t - Actual native SDK trial.
 * @param r - Original behavior with the authenticated release coordinates for this trial.
 * @param suite - Named consumer suite.
 */
export function callbackSdkFailures(t,r,suite)
{
	const failed=[];
	assert.deepEqual([t.receipt,t.caller,t.binding,t.archive,t.manifest,t.unchangedExecutables],[r.receipt,r.caller,r.binding,r.archive.sha256,r.manifest,true]);
	const good=o=>{
		assert.deepEqual([o.status,o.exit,o.checks,o.stdout],["passed",0,r.checks,r.stdout]);keys(o.selected,r.libraries);
		for(const h of Object.values(o.selected))assert.match(h,/^[0-9a-f]{64}$/u);
	};
	good(t.buildTree);
	for(const stage of ["installed","relocated"])
	{
		keys(t[stage],["pkg","config"]);
		for(const via of ["pkg","config"])
		{
			const o=t[stage][via];assert.ok(Array.isArray(o.search));assert.deepEqual(o.search,t.installed[via].search);
			for(const item of o.search)
			{
				assert.ok(["RUNPATH","RPATH"].includes(item.tag));
				assert.ok(Array.isArray(item.paths)&&item.paths.length>0&&item.paths.every(p=>typeof p==="string"));
			}
			if(o.status==="passed")
			{
				good(o);assert.deepEqual(o.selected,t.buildTree.selected);
				if(stage==="relocated"&&o.search.some(item=>item.paths.some(p=>!p.startsWith("$ORIGIN/")&&p!=="$ORIGIN")))
					failed.push({suite,route: r.path,stage,via,reason: "nonportable-search"});
			}
			else
			{
				assert.deepEqual([o.status,o.exit],["missing-library",127]);assert.ok(r.libraries.includes(o.library));
				failed.push({suite,route: r.path,stage,via,library: o.library});
			}
		}
	}
	return failed;
}
/**
 * Keep SDK observations separate from the number of existing installed positions they exercise.
 *
 * @param report - Default pkg-config and CMake results on both author routes.
 * @param originals - Previously authenticated, successfully replayed archive receipts for the same SDKs.
 */
export function callbackMoveVerdict(report,originals)
{
	const suites=Object.keys(callbackMovePins),routes=["ordinary-source","reviewed-ir"],failed=[];let packages=0;
	assert.deepEqual([report.schemaVersion,report.scope,report.sources],[1,"native-callback-sdk-default-moves",callbackMovePins]);
	keys(originals,suites);keys(report.trials,suites);
	for(const suite of suites)
	{
		const src=originals[suite],both=report.trials[suite];assert.equal(src.candidate,report.candidate);assert.equal(src.suite,suite);
		keys(both,routes);assert.deepEqual(src.rows.map(r=>r.path).sort(),routes);
		for(const r of src.rows)
		{
			const t=both[r.path];packages++;
			failed.push(...callbackSdkFailures(t,r,suite));
		}
	}
	return {receipt: "native-callback-sdk-moves",status: failed.length?"blocked":"passed",packages,failed,contributesInstalledRows: 0};
}

/**
 * Count the already-open positions tied to these exact original consumer receipts, without granting new credit.
 *
 * @param read - Frozen evidence reader.
 * @param ledger - Verified release ledger.
 * @param rows - Already validated candidate matrix.
 * @param qualified - Positions with an independent default deployment witness.
 */
export function frozenCallbackMoves(read,ledger,rows,qualified)
{
	const digest=b=>createHash("sha256").update(b).digest("hex"),sources={},groups={},seen=new Set();
	for(const [suite,pin] of Object.entries(callbackMovePins))
	{
		const name="c-family-"+suite,raw=read(name);assert.equal(digest(raw),pin);sources[suite]=JSON.parse(raw);
		const [profile]=suite.split("-");
		const ids=rows.filter(r=>r.profile===profile&&!Object.hasOwn(qualified,r.id)&&r.candidateSlices.some(s=>s.evidence===name)).map(r=>r.id);
		groups[suite]=ids.length;ids.forEach(id=>seen.add(id));
	}
	const raw=read("native-callback-sdk-moves"),sha256=digest(raw);assert.equal(sha256,ledger.nativeCallbackSdkMovesSha256);
	const report=JSON.parse(raw);assert.equal(report.candidate,ledger.candidate);
	return {...callbackMoveVerdict(report,sources),sha256,groups,distinctPositions: seen.size};
}
