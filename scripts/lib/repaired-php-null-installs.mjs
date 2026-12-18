/** @file Check actual downstream restores against the authenticated PHP CLI or embedded wasm32 release. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {readFileSync} from "node:fs";
import {sha256} from "../../src/capsule/node.mjs";

const controls={"php-native": "a3be3d2aa0283f862572106736a984d0f082a03031b8b0bab35f5105c0e8b664","php-wasm": "088742682c579519a1e7929d3f886eddc5b8d37ac302e08a570ba84a1baa48f1"};
/**
 * Read the PHP HostNull installation control.
 *
 * @param profile - Selected host and toolchain profile.
 */
export async function phpNullInstallControl(profile)
{
	assert.ok(Object.hasOwn(controls,profile));const raw=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+profile+"-null-control.json",import.meta.url));
	assert.equal(sha256(raw),controls[profile]);const r=JSON.parse(raw);
	assert.equal(r.scope,"historical-installer-control-php-host-null-"+(profile==="php-wasm"?"wasm":"native"));return r;
}
/**
 * Compare installed PHP HostNull results with the control.
 *
 * @param profile - Selected host and toolchain profile.
 * @param r - Installation evidence for the selected release.
 * @param control - Original installation results used as the comparison baseline.
 */
export function checkPhpNullInstalls(profile,r,control)
{
	const wasm=profile==="php-wasm",routes=["ordinary-source","reviewed-ir"];
	let delta;if(wasm&&r.scope==="repaired-installed-php-host-null-wasm")
	{
		const b=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/php-wasm-null-package-delta.json",import.meta.url));
		assert.equal(sha256(b),"b281ff4af9a5c469bf17455fc78c31d7360afa0817af9311b7928eec5e627576");delta=JSON.parse(b);
		assert.equal(delta.scope,"php-null-package-byte-comparison");assert.deepEqual(delta.uploads.map(p=>[p.id,p.digest,p.comparison]),
			[control,r].map(v=>[v.hosted.upload,v.hosted.digest,v.comparison]));
	}
	assert.deepEqual([r.profile,r.image,r.engine],[control.profile,control.image,control.engine]);assert.equal(r.profile,profile);
	assert.deepEqual(r.installs.map(x=>x.route),routes);assert.deepEqual(r.rows.map(x=>x.route),routes);
	for(const [i,{run}] of r.installs.entries())
	{
		const row=r.rows[i],prior=control.rows[i],baseline=control.installs[i].run;
		for(const key of ["tree","binding","model","sources","checks","libraries"])assert.deepEqual(row[key],prior[key]);
		if(wasm)
		{
			for(const k of ["requests","programs","loader"])assert.deepEqual(row[k],prior[k]);
			if(delta)
			{
				const d=delta.rows[row.route],pair=[prior.component,row.component],m=d.component.changed["compiled/php-wasm-component.json"];
				assert.deepEqual([d.runtime.changed,d.runtime.unchanged,d.api.unchanged,d.component.unchanged],[{},22,14,52]);
				assert.deepEqual(Object.keys(m.diffs),["/phpHeadersSha256"]);assert.deepEqual(m.pair,pair);
				assert.deepEqual(d.api.changed["composer.json"].diffs,{"/extra/lean-bridge/componentIdentity": pair});
				assert.deepEqual(d.api.changed["lean-bridge/compiled-package.json"].diffs,{"/identity": pair});
				assert.deepEqual(d.component.changed["compiled/artifacts.json"].diffs,{"/files/php-wasm-component.json/sha256": pair});
				assert.deepEqual(d.component.changed["package.json"].diffs,{"/leanBridge/componentIdentity": pair});
				assert.deepEqual(row.packages.find(p=>p.role==="runtime"),prior.packages.find(p=>p.role==="runtime"));
			}else assert.equal(row.component,prior.component);
			// The hosted fixture repacks its installed host with sourceDateEpoch=1;
			// the downstream consumer resolves the original npm tarball. Compare each
			// archive to its own control; runCorpusPhpInstall compares every member.
			assert.equal(row.checks,214);assert.equal(row.host,prior.host);
			assert.deepEqual([run.callers,run.runs,run.graph.direct],[baseline.callers,baseline.runs,{"host-null-demo-wasm": "1.0.0"}]);
			const pkgs=run.graph.packages;assert.deepEqual(Object.keys(pkgs).sort(),["@lean-bridge/php-wasm-copied-runtime","host-null-demo-wasm","php-wasm"]);
			assert.deepEqual(pkgs["php-wasm"],baseline.graph.packages["php-wasm"]);assert.equal(pkgs["php-wasm"].archive,r.engine);
			for(const p of row.packages.filter(p=>p.ecosystem==="npm"))
			{
				const installed=pkgs[p.name];assert.equal(p.artifacts.length,1);
				assert.deepEqual([installed.archive,installed.version],[p.artifacts[0].sha256,p.version]);
				assert.deepEqual(installed.dependencies,p.role==="component"?{"@lean-bridge/php-wasm-copied-runtime": pkgs["@lean-bridge/php-wasm-copied-runtime"].version}:{});
				assert.match(installed.files,/^[0-9a-f]{64}$/u);assert.match(installed.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);
			}
		}else
		{
			assert.deepEqual([row.checks,row.rejections,row.request],[215,30,prior.request]);assert.deepEqual(run,baseline);
			assert.deepEqual(run.direct,{"host-null-demo/api": "1.0.0"});assert.deepEqual(run.resolved,{...run.direct,"brick/math": "1.0.0"});
			assert.deepEqual(run.observations.relocated,run.observations.installed);
			for(const mode of ["weak","strict"])
			{const observed=run.observations.relocated[mode];assert.deepEqual([observed.checks,observed.libraries],[row.checks,row.libraries]);}
		}
	}
}
