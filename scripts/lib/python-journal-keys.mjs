/** @file Admit only complete independent Python IO evidence on both required interpreter ABIs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPythonJournalRepair} from "./python-journal-repair.mjs";
export const pythonJournalHosted={
	kind: "authenticated-repaired-producer"
	, hosted: {run: 49255274121,job: 151535207561,attempt: 1}
	, log: "309c0067abd1d4736043abfaf35265c9a3d15cbaebec1cbba74db9ead994c600"
	, comparison: "715b86d4ec2549d361711045dc346cab9f983174c0a5aa9eeea8ef9d366a063e"
	, uploads: {
		"311-ordinary": {id: 16735439016,bytes: 51420605,digest: "sha256:3e588b97f401a0a5db10d917e944d635b9a5c33fe0786269ded56b86a207f752"}
		, "311-reviewed": {id: 16735362860,bytes: 51421154,digest: "sha256:9e8c9c958bdb1aac287be9614f795b57a0511ad9dc7cd74c026bf1c561507599"}
		, "312-ordinary": {id: 16735392765,bytes: 51420972,digest: "sha256:abfd53dcae3bea3a5b95e643ff335bda6b733c54da07ca757158b55ca725108e"}
		, "312-reviewed": {id: 16735449088,bytes: 51421523,digest: "sha256:3674479ea0e4731173f18bcc4e4b623c4675e521d5ad314881b22925cc7aa3ad"}
	}
};
/**
 * ABIs, repeated calls, author builds and physical placements are required evidence, not extra matrix cases.
 *
 * @param control - Complete independently executed historical stock acceptance.
 * @param receipt - Complete repaired compiler and installed acceptance.
 * @param occupied - Already credited matrix positions.
 */
export function pythonJournalCases(control,receipt,occupied)
{
	checkPythonJournalRepair(control,receipt,pythonJournalHosted);const cases=["python/io/ordinary-source/signature","python/io/reviewed-ir/signature"];for(const key of cases)assert.ok(!occupied.has(key),"already counted: "+key);return cases;
}
/**
 * Bind ledger credit to the completed canonical raw controls and independent repaired installs.
 *
 * @param control - Original stock control receipt bytes.
 * @param raw - Repaired stock acceptance receipt bytes.
 * @param occupied - Already credited matrix positions.
 */
export function installedPythonJournalCases(control,raw,occupied)
{
	assert.equal(sha256(control),"04026e5c017009469b60f53be72ea248f94f01ede5e28934f1db0e579865e4a3");assert.equal(sha256(raw),"a36afb5a1a19007366a3ae8cc15b8d1415d54f5dba687cda9a1b13e273661680");const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return pythonJournalCases(c,r,occupied);
}
