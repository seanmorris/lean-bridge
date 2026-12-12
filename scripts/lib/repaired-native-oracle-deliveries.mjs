/** @file Reconcile reproducible Shop and Telemetry SDKs with their C and C++ consumer results. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {callbackSdkFailures} from "./candidate-callback-sdk-verdict.mjs";
import {nativeOracleInputPins} from "./repaired-native-oracle-inputs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkScriptedOracleInstalls} from "./repaired-oracle-scripted-installs.mjs";

export const repairedNativeOracleProducer="cbdea843508f2b2e0b16fd864083b2319c91d4a7";
const parents={
	"shop/ordinary-source": ["374707a9382b2eb64ba9a72cf1ee3d3d327f5e127ae27c6840f23d48e7fed6e1","07d6395fc43861d7b702697f1ca0e37100c518b55e5bb06296a95619a6fad549"]
	, "shop/reviewed-ir": ["db2c120a4d30afcbbfc5acdc812550ec2c783f5cdd4dabf15fee19492245b222","3666a5e3f5121a18ff36edec506cdaf78cb49f7c2174ef38f2882918fe1f8726"]
	, "telemetry/ordinary-source": ["9050deb66b5cdbe1ad30c217840f0571a8ff5544bcbadd6eab3a0178295082a6","dc67639b0081c63839cb527db72463b3d66d784a0c4da5e7a315929f3299554b"]
	, "telemetry/reviewed-ir": ["2bd7e8de622fe0788b6c2a4e47c5f5a37fea754b578a14b55a4a11a7c22015d0","e8448d95b6139deb26ff958860f1fc65414cf33ef5ee65192568c0e354ab857c"]
};
/**
 * Reject a stock installation that used a foreign provider or changed its result after moving.
 *
 * @param suite - Source application and language profile.
 * @param row - Authenticated original comparison.
 * @param selected - Library names and digests from the installed SDK.
 * @param trial - Independent executions through both native link interfaces.
 */
export function requireOracleMoves(suite,row,selected,trial)
{
	assert.deepEqual(callbackSdkFailures(trial,row,suite),[]);
	assert.deepEqual(trial.buildTree.selected,selected);
	assert.deepEqual(Object.keys(trial.binaries).sort(),["config","pkg"]);
	for(const h of Object.values(trial.binaries))assert.match(h,/^[a-f0-9]{64}$/u);
	for(const stage of ["installed","relocated","reoccupied"])
	{
		const prefix=stage==="installed"?"installed sdk":"moved sdk";
		assert.deepEqual(Object.keys(trial[stage]).sort(),["config","pkg"]);
		for(const s of Object.values(trial[stage]))
		{
			assert.deepEqual([s.status,s.exit,s.checks,s.stdout,s.selected],["passed",0,row.checks,row.stdout,selected]);
			assert.deepEqual(s.providers,Object.fromEntries(row.libraries.map(n=>[n,prefix+"/lib/"+n])));
			assert.deepEqual(s.search.map(x=>x.paths),[["$ORIGIN/../lib"]]);
		}
	}
}

/**
 * Compare actual installed output, not the compiler version or generated executable bytes.
 *
 * @param previous - Earlier installed C/C++ receipt.
 * @param scriptBytes - Earlier wheel and gem observations from the same upload.
 * @param r - Both the original qualification and independent source-free runs.
 * @param historical - True only for original-package verifier controls.
 */
export function compareNativeOracleDelivery(previous,scriptBytes,r,historical)
{
	const pair=r.library+"/"+r.route;assert.deepEqual([sha256(previous),sha256(scriptBytes)],parents[pair]);
	const old=JSON.parse(previous),sc=JSON.parse(scriptBytes);
	const {scope,log,runs,scripted,reinstalls,namedScripts,...original}=r;
	assert.deepEqual([r.library,r.route,r.oracle,r.source,r.model,r.observedPositions],[old.library,old.route,old.oracle,old.source,old.model,old.observedPositions]);
	if(historical)
	{
		assert.equal(namedScripts,undefined);
		assert.equal(scope,"historical-native-oracle-install-control");assert.deepEqual(original,old);
		assert.deepEqual([scripted,log,runs],[sc.installs,sc.log,sc.runs]);
	}
	else
	{
		assert.deepEqual([scope,r.product,r.verifier,r.hosted.attempt,r.inputs],["repaired-native-oracle-install",workshopPackageProduct,repairedNativeOracleProducer,1,nativeOracleInputPins[pair]]);
		for(const k of ["run","job","upload","bytes"])assert.ok(Number.isSafeInteger(r.hosted[k])&&r.hosted[k]>0);
		assert.notEqual(r.hosted.upload,old.hosted.upload);assert.match(r.hosted.digest,/^sha256:[0-9a-f]{64}$/u);
		for(const h of [log,runs,r.receipt])assert.match(h,/^[0-9a-f]{64}$/u);
		checkOracleScriptedDelivery(scriptBytes,r,false);
	}
	assert.deepEqual(Object.keys(reinstalls).sort(),["c","cpp"]);const deliveries=[];
	for(const p of ["c","cpp"])
	{
		const {row,selected,trial}=reinstalls[p],n=r.native[p],a=old.native[p];
		for(const k of ["caller","observation","results","errors","refusals"])assert.deepEqual(n[k],a[k]);
		assert.deepEqual([row.caller,row.checks,row.archive.sha256,row.receipt,row.profile,row.path],[a.caller,a.results,n.archive,r.receipt,p,r.route]);
		assert.deepEqual(row.oracle,{header: "27088f9c3fa70ccec3503d81378210cd3b852f06ec9271a9081a9888ac3d0469",errors: a.errors});
		assert.deepEqual(row.libraries,Object.keys(selected).sort());assert.equal(row.libraries.length,p==="c"?6:4);
		for(const k of ["cmake","pkg-config"])
		{
			const stage=n.stock[k];assert.deepEqual([row.stdout,stage.stdout,stage.observation],[a.stock[k].stdout,a.stock[k].stdout,a.stock[k].observation]);
			assert.deepEqual(stage.relocated,stage.installed);assert.deepEqual(Object.fromEntries(Object.entries(stage.installed).map(([key,h])=>[basename(key),h])),selected);
		}
		requireOracleMoves(pair+"/"+p,row,selected,trial);
		deliveries.push({profile: p,earlier: a.archive,repaired: n.archive,changed: a.archive!==n.archive});
	}
	return deliveries;
}

/**
 * Match all three fresh installs to the exact earlier oracle cases, without inheriting earlier artifact identities.
 *
 * @param earlier - Original scripting receipt on the earlier product, same library and author route.
 * @param r - New release receipt or an explicitly historical independent control.
 * @param control - Keep an older installer rehearsal separate from qualification.
 */
export function checkOracleScriptedDelivery(earlier,r,control)
{
	const stem=r.library+"/"+r.route;assert.equal(sha256(earlier),parents[stem][1]);
	const ref=JSON.parse(earlier),scripted=control?r.installs:r.scripted;assert.deepEqual(Object.keys(r.namedScripts).sort(),["python","ruby"]);
	assert.equal(r.oracle,ref.oracle);
	if(control)
	{
		assert.equal(r.scope,"historical-native-oracle-scripting-controls");
		for(const k of ["product","verifier","hosted","receipt","runs","log"])assert.deepEqual(r[k],ref[k]);
		assert.deepEqual(scripted,ref.installs);
	}
	else
	{
		assert.deepEqual([r.product,r.verifier,r.scope],[workshopPackageProduct,repairedNativeOracleProducer,"repaired-native-oracle-install"]);
		assert.notEqual(r.hosted.upload,ref.hosted.upload);
	}
	const ids=[];
	for(const host of ["python","ruby"])
	{
		const original=scripted[host],{observation,trials}=r.namedScripts[host];
		for(const k of ["caller","observation","cases","errors","positives","module","version"])assert.deepEqual(original[k],ref.installs[host][k]);
		assert.equal(original.cases,observation.results.length);checkScriptedOracleInstalls(r.library,host,original,observation,trials);
		for(const trial of trials)assert.equal(trial.oracle,r.oracle);
		for(const [id,witnesses] of Object.entries(original.positives))
		{
			assert.deepEqual([id.split("/")[0],id.split("/")[2]],[host,r.route]);assert.ok(witnesses.length);
			for(const w of witnesses)assert.ok(observation.results.some(s=>s.id===w&&s.status==="matched")&&!original.errors.includes(w));
			ids.push(id);
		}
	}
	return ids.sort();
}
