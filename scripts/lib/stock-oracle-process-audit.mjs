/** @file Reconstruct the full guarded replay receipts from pinned, unmodified originals and the new executable digests. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {oracleLibraries,oracleRoutes} from "./candidate-oracle-handoff.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {checkOracleScriptedDelivery,compareNativeOracleDelivery,requireOracleMoves} from "./repaired-native-oracle-deliveries.mjs";

export const oracleAuditSources={
	"scripts/lib/stock-clean-exec.mjs": "7397283f0a4451a9488ca2ef06da57b10bab361015ef6c20ac1856dd650cd52c"
	, "scripts/reinstall-scripted-oracle-host.mjs": "ecc30e107e3a91a81df69225e7cfaee68102ba8f4c47697bef7f8a18fc13dbfa"
	, "scripts/lib/repaired-oracle-scripted-installs.mjs": "ba110fcd2a2a937e58cdc060e723098b86f6af192fa9297cfe8b918655dcd758"
	, "scripts/check-successor-native-oracle-upload.mjs": "c0ea6795a7d661699e37de08db112c8972315e4178bc26af5203ca89fc9d2cb9"
	, "scripts/reinstall-callback-sdk.mjs": "81dc5f88c9d3d2db8b62de285662bc412b1aea9401be68dd351c8a842c3d4dec"
	, "scripts/lib/repaired-callback-sdk-install.mjs": "bc1ec5aebfab2417c80f16e9c54e94e4f53860245073e46e34172ae7f1a93541"
	, "scripts/lib/candidate-callback-sdk-move.mjs": "0c73e1b273dc122a57245353ef20b1514a215855ad5e4ef354b958079892ca21"
	, "scripts/replay-stock-oracle-native-clients.mjs": "cbea6c01c41061c0a7f2554bdf8fbb9c53e6b50c4e669d53e860a47e41348294"
};
const parents={
	"native-oracle-controls": "6d9ea8709ea8b85d6da0d6adb71433068c013ce4d4eece837f13d5553e844739"
	, "native-oracles": "4bb278ad37cc19a41f40fc592f70ae2c9047203d8e7dec74aa27fdda410533ec"
	, "scripted-oracle-install-controls": "2ddeeb934c10c22a764a58e251cf3bf558b2ff63e71c5ed9dbff232f5ad39ea9"
};
const read=path=>readFileSync(new URL("../../docs/evidence/"+path,import.meta.url));
const hash=value=>sha256(canonicalJson(value));
const profiles=["c","cpp"];
const binaries=trials=>Object.fromEntries(profiles.map(p=>[p,trials[p].binaries]));
const clients=r=>Object.fromEntries(profiles.map(p=>[p,r.reinstalls[p].trial]));
export const oracleAuditKeys=oracleLibraries.flatMap(l=>oracleRoutes.map(r=>l+"/"+r));

/**
 * Capture all three complete new records without copying unchanged historical observations.
 *
 * @param control - Reinstalled historical Python and Ruby packages.
 * @param repair - Reinstalled repaired packages including independent random-path C and C++ links.
 * @param fixed - Two independent fixed-path C and C++ deployments in separate private filesystems.
 */
export function oracleAuditRow(control,repair,fixed)
{
	assert.deepEqual(fixed.trials.control,fixed.trials.repair);
	return {
		control: hash(control),repair: hash(repair),fixed: hash(fixed)
		, randomBinaries: binaries(clients(repair))
		, fixedBinaries: binaries(fixed.trials.control)
	};
}

/**
 * Match all public results, deployments, tool versions, file identities and complete fresh receipts.
 *
 * @param rows - The four independently collected library and author combinations.
 */
export function oracleProcessAudit(rows)
{
	assert.deepEqual(Object.keys(rows).sort(),oracleAuditKeys.toSorted());
	const originals={};
	for(const [name,pin] of Object.entries(parents))
	{
		const raw=read("package-repair-f3376a0/"+name+".json");
		assert.equal(sha256(raw),pin);
		originals[name]=JSON.parse(raw).suites;
	}
	for(const key of oracleAuditKeys)
	{
		const entry=rows[key],name=key.replace("/","-")+"-hosted.json";
		const old=read("successor-c601940/"+name),scripts=read("successor-c601940/scripted-oracle/"+name);
		const before=originals["native-oracle-controls"][key],control=originals["scripted-oracle-install-controls"][key];
		const {r: repair,deliveries}=originals["native-oracles"][key];
		assert.deepEqual([sha256(old),sha256(scripts)],[before.parent,before.scriptedParent]);
		const fixed={
			scope: "stock-native-oracle-fixed-path"
			, library: repair.library,route: repair.route
			, compilers: stockNativeCompilers,image: nativeUnitImage
			, uploads: [before.upload,repair.hosted.upload]
			, trials: {control: {},repair: {}}
		};
		for(const p of profiles)
		{
			const {row,selected,trial}=repair.reinstalls[p],original=before.reinstalls[p];
			assert.deepEqual([row,selected],[original.row,original.selected]);
			if(p==="c")assert.equal(entry.randomBinaries.c.pkg,trial.binaries.pkg);
			trial.binaries=entry.randomBinaries[p];
			for(const [product,source] of [["control",original.trial],["repair",trial]])
			{
				const observed={...source,binaries: entry.fixedBinaries[p],clientBuildDirectory: "/tmp/callback-sdk-repro/app"};
				requireOracleMoves(key+"/"+p,row,selected,observed);
				fixed.trials[product][p]=observed;
			}
		}
		assert.deepEqual(compareNativeOracleDelivery(old,scripts,repair,false),deliveries);
		const ids=checkOracleScriptedDelivery(scripts,control,true);
		assert.equal(ids.length,82);
		assert.deepEqual(checkOracleScriptedDelivery(scripts,repair,false),ids);
		assert.deepEqual(entry,oracleAuditRow(control,repair,fixed));
	}
	return {
		schemaVersion: 1,scope: "strict-stock-oracle-runtime-replays"
		, sourceCommit: "5cf399da57430cac1664117e05b1a86516bf1676"
		, sources: oracleAuditSources,parents,rows
	};
}
