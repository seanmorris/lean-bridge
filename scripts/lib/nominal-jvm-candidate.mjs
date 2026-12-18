/** @file Replay installed Java/Kotlin records using tool measurements from the authenticated runner log. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname,join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { nativeArtifactPaths } from "../../src/build/native-artifacts.mjs";
import { verifyPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkNominalPrimitiveSubtypeJvmCiRecords } from "../../tests/helpers/nominal-primitive-subtype-jvm-ci-report.mjs";
import { inspectNominalPrimitiveSubtypeJvmCiHandoff } from "../../tests/helpers/nominal-primitive-subtype-jvm-ci-handoff.mjs";

/**
 * Require the same complete tool observations in the runner log and the archive.
 *
 * @param log - Authenticated Actions job log with timestamp prefixes.
 * @param raw - Original verification file from the upload.
 */
export function loggedJvmCandidateReport(log,raw)
{
	const hosted = JSON.parse(raw); assert.equal(raw,canonicalJson(hosted));
	const output = log.replaceAll("\r\n","\n").replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /gmu,"");
	const text = "\n"+output, needle = "\n"+raw, first = text.indexOf(needle);
	assert.ok(first!==-1 && first===text.lastIndexOf(needle),"Expected this exact verification once in the authenticated job log");
	return hosted;
}

/**
 * Bind the advertised JAR and POM, original TAP, and source-free caller records to one successful host report.
 *
 * @param selection - Original record directory, immutable producer and route.
 * @param inputs - Observed host runtime, original TAP and byte reader.
 * @param log - Authenticated GitHub job log (distinct from the uploaded ZIP).
 */
export async function replayNominalJvmCandidate(selection,inputs,log)
{
	const {read,runtime,tap} = inputs, floor = "2.38", {directory} = selection;
	const raw = await readFile(join(dirname(selection.tap),"verification.json"),"utf8");
	const hosted = loggedJvmCandidateReport(log,raw);
	await verifyPackageSetReceipt({receiptPath: join(directory,"handoff/package-set-receipt.json")});
	const original = await inspectNominalPrimitiveSubtypeJvmCiHandoff(read,{floor,mode: selection.mode});
	const {tools} = hosted, commands = Object.fromEntries(["java","javac","kotlinc"].map(key=>[key,tools[key].command]));
	const checked = await checkNominalPrimitiveSubtypeJvmCiRecords({...selection,...commands,glibc: floor},{
		tap,read: original.read,runtime,tools,archiveSha256: original.archiveSha256
	});
	assert.equal(canonicalJson(checked),raw);
	assert.deepEqual(await nativeArtifactPaths(directory),[...checked.records.filter(p=>!p.startsWith("package/")),original.archivePath].sort());
	const {route,mode,producerCommit,executions,checks,rejections,hostRejections,snapshotControls,reportSha256} = checked;
	const receipt = await read("handoff/package-set-receipt.json");
	return {
		route,mode,producerCommit,runtime,floor,executions,checks,rejections
		, hostRejections,snapshotControls,reportSha256,profiles: ["java","kotlin"]
		, artifacts: JSON.parse(receipt).packages[0].artifacts
		, toolsSha256: sha256(canonicalJson(tools)),javaVersion: tools.java.version
		, kotlinVersion: tools.kotlinc.version,receiptSha256: sha256(receipt)
		, tapSha256: sha256(await readFile(selection.tap))
		, verificationSha256: sha256(raw)
	};
}
