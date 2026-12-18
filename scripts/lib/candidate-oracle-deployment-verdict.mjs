/** @file Keep native-oracle default deployment failures separate from the existing installed behavior proofs. */
import assert from "node:assert/strict";

/**
 * Check all eight original SDK identities before reporting which integration stages failed.
 *
 * @param source - Authenticated hosted native-oracle receipt.
 * @param replay - Pinned local stock-consumer observations.
 */
export function oracleDeploymentVerdict(source,replay)
{
	assert.deepEqual([replay.candidate,replay.upload],[source.candidate,source.hosted.artifact.sha256]);
	assert.equal(replay.trials.length,8);
	const failed=[],passed={buildTree: 0,pkgInstalled: 0,cmakeInstalled: 0,pkgMoved: 0,cmakeMoved: 0};
	for(const library of ["shop","telemetry"])for(const route of ["ordinary-source","reviewed-ir"])for(const profile of ["c","cpp"])
	{
		const [orig]=source.accepted.filter(r=>r.library===library&&r.route===route);
		const t=replay.trials.find(r=>r.library===library&&r.route===route&&r.profile===profile);
		assert.ok(t,library+"/"+route+"/"+profile);assert.equal(t.unchangedExecutables,true);
		assert.deepEqual([t.archive,t.runs,t.packageSet],[orig.archives.find(p=>p.target===profile).archive.sha256,orig.runs,orig.receipt]);
		assert.match(t.source,/^[0-9a-f]{64}$/u);const control=t.control;
		assert.equal(control.outcome,"matched");assert.match(control.observation,/^[0-9a-f]{64}$/u);
		assert.ok(control.results>0&&control.errors>0);passed.buildTree++;
		const stages={pkgInstalled: t.installed.pkgConfig,cmakeInstalled: t.installed.cmakeInstall,pkgMoved: t.relocated.pkgConfig,cmakeMoved: t.relocated.cmakeInstall};
		for(const [stage,observation] of Object.entries(stages))
		{
			assert.ok(Array.isArray(observation.search));
			if(observation.outcome==="matched")
			{
				assert.deepEqual([observation.results,observation.errors,observation.observation],[control.results,control.errors,control.observation]);
				passed[stage]++;
			}
			else
			{
				assert.equal(observation.outcome,"missing-packaged-library");assert.match(observation.library,/^lib[\w.-]+\.so(?:\.\d+)*$/u);
				failed.push({library,route,profile,stage,missing: observation.library});
			}
		}
	}
	return {receipt: "native-oracle-deployment",status: failed.length?"blocked":"passed",sdks: replay.trials.length,passed,failed,contributesInstalledRows: 0};
}
