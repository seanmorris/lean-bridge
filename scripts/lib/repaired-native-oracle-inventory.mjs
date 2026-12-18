/** @file Require both installed Lean applications and distinguish newly verified fields from repeated observations. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {pairedOraclePositions} from "./successor-oracle-intersection.mjs";
import {compareNativeOracleDelivery,checkOracleScriptedDelivery} from "./repaired-native-oracle-deliveries.mjs";

export const repairedOracleUploads={
	"shop/ordinary-source": [150710219044,16626828501,207529032,"34f00282b9f01650cfd255b4986378d6ba8da7376d0b43ff9d6cf1bdf87483c0"]
	, "shop/reviewed-ir": [150710219120,16628200327,208660275,"990e7383edf7fa40281c536ddf02545013806f756bd576d4b625d311a1581c0b"]
	, "telemetry/ordinary-source": [150710218853,16627827219,207540146,"5d554a1bfaa67dad93961edd1149f018d2f73a1a5bd8992b8953c114529d9f3d"]
	, "telemetry/reviewed-ir": [150710218983,16628561499,208683853,"fce0d76136ad939cd8593716db78b589c4747b8177f31afa444c7257691a6843"]
};
/**
 * Verify four terminal first-attempt uploads, and return only the positions not already qualified.
 *
 * @param parents - The earlier original native and scripting receipts, keyed by application and route.
 * @param bundle - Independent reinstallations of the repaired release.
 * @param existing - Positions qualified before this run.
 */
export function repairedNativeOracleInventory(parents,bundle,existing)
{
	assert.equal(bundle.scope,"repaired-native-oracle-corpus");
	assert.deepEqual(Object.keys(bundle.suites).sort(),Object.keys(repairedOracleUploads).sort());
	const claims={},positions=[],expected=[];
	for(const [pair,[job,upload,bytes,digest]] of Object.entries(repairedOracleUploads))
	{
		const [library,route]=pair.split("/"),{r,deliveries}=bundle.suites[pair],[native,scripted]=parents[pair];
		assert.deepEqual([r.library,r.route],[library,route]);
		assert.deepEqual(r.hosted,{run: 48998778839,attempt: 1,job,upload,bytes,digest: "sha256:"+digest});
		assert.deepEqual(deliveries,compareNativeOracleDelivery(native,scripted,r,false));
		claims[pair]=new Set([...r.observedPositions,...checkOracleScriptedDelivery(scripted,r,false)]);
	}
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		positions.push(...pairedOraclePositions(claims["shop/"+route],claims["telemetry/"+route],route));
		for(const host of ["python","ruby"])for(const type of ["bool","int","nat","string"])expected.push([host,type,route,"field"].join("/"));
	}
	assert.equal(positions.length,328);assert.deepEqual(positions.sort(),bundle.positions);
	const overlap=positions.filter(id=>existing.has(id));assert.equal(overlap.length,312);
	assert.equal(sha256(canonicalJson(overlap)),"71c111b2d7ffbc467f5d67ec953442379647665cee192aefcc2937274b19f844");
	const fresh=positions.filter(id=>!existing.has(id));assert.deepEqual(fresh,expected.sort());return fresh;
}
