/** @file Exercise both release identities and the full weak/strict application observations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson} from "../src/capsule/node.mjs";
import {checkComposerProcessAudit,originalComposerControl,composerAuditSuites} from "../scripts/lib/stock-composer-process-audit.mjs";

const read=dir=>JSON.parse(readFileSync(new URL("../docs/evidence/"+dir+"/native-php-corpus-hosted.json",import.meta.url))).suites;
const earlier=read("successor-c601940"),repaired=read("package-repair-f3376a0");
const fixture={control: {},repair: {}};
for(const suite of composerAuditSuites)
{
	fixture.control[suite]=canonicalJson(originalComposerControl(earlier[suite],repaired[suite]));
	fixture.repair[suite]=canonicalJson(repaired[suite]);
}
test("guarded Composer comparison distinguishes both producer uploads and both sets of application calls",async()=>{
	const audit=await checkComposerProcessAudit(fixture);
	assert.equal(Object.keys(audit.reports.control).length,6);
	for(const suite of composerAuditSuites)assert.notEqual(audit.reports.control[suite],audit.reports.repair[suite]);
});
test("a changed native PHP deployment cannot hide behind an unchanged aggregate position count",async()=>{
	for(const change of [
		r=>{r.upload=repaired.aliases.hosted.upload;}
		, r=>{delete r.routes["ordinary-source"].observations.relocated.weak;}
		, r=>{r.routes["reviewed-ir"].observations.installed.strict={};}
		, r=>{r.routes["ordinary-source"].phpSha256="0".repeat(64);}
	]) {
		const r=JSON.parse(fixture.control.aliases);change(r);
		const control={...fixture.control,aliases: canonicalJson(r)};
		await assert.rejects(checkComposerProcessAudit({...fixture,control}),/control\/aliases/u);
	}
	const repair={...fixture.repair};delete repair.compounds;
	await assert.rejects(checkComposerProcessAudit({...fixture,repair}));
});
