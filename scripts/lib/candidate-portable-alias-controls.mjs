/** @file Separate valid nested alias callbacks from bare-payload substitutions against the exact install. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

/**
 * Expected public observations for both installed locations.
 *
 * @param host - The compiled Rust caller or one of the two dynamic callers.
 */
export const aliasControlOutput=host=>[0n,(1n<<130n)+7n].map(n=>[n,n,host==="rust"?"error-propagated":"2","other<none>","other<none>"].join(",")+"\n").join("");
/**
 * Use the same type and concrete installed methods in the accepted, rejected and recovery programs.
 *
 * @param site - Full public control, invalid closure argument or invalid callback return.
 */
export function rustAliasProbe(site)
{
	assert.ok(["control","argument","result"].includes(site));
	const arg=site==="argument"?"p.clone()":"Some(p.clone())",res=site==="result"?"owned.clone()":"Some(owned.clone())";
	return "use structured_api::{self as api,Payload};\nfn trial(p:&Payload){\nlet held=api::make_nested_alias(p).unwrap();\nlet _=held.call(&["+arg+"]);\nlet owned=p.clone();\nlet _=api::call_nested_alias(p,move |_| Ok(vec!["+res+"]));\n}\nfn main(){let _=trial;}\n";
}
/**
 * Do not mistake a missing dependency or a broken toolchain for a type-system refusal.
 *
 * @param root - Original consumer project with its verified installed crate and vendored registry.
 * @param tools - Exact Rust tools.
 * @param clean - Compiler-free environment before adding only the offline downstream compiler.
 * @param buildEnv - For a named install, reuse its restricted linker, vendor, build target and Cargo home.
 */
export async function checkRustAliasRefusals(root,tools,clean,buildEnv)
{
	const result={};for(const stage of ["control","argument","result","recovery"])
	{
		const positive=stage==="control" || stage==="recovery",src=rustAliasProbe(positive?"control":stage);
		await writeFile(join(root,"src/bin/alias_probe.rs"),src);
		const p=spawnSync(tools.LEAN_BRIDGE_CARGO,["check","--offline","--locked","--bin","alias_probe","--message-format=json"],{
			cwd: root,encoding: "utf8",timeout: 120000,maxBuffer: 4<<20
			, env: buildEnv??{...clean,PATH: "/usr/bin:/bin",RUSTC: tools.LEAN_BRIDGE_RUSTC,CARGO_HOME: join(root,"cargo-home"),CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1"}
		});
		if(p.error)throw p.error;assert.equal(p.signal,null);assert.equal(p.status,positive?0:101,p.stdout+"\n"+p.stderr);
		const errors=p.stdout.trimEnd().split("\n").map(l=>JSON.parse(l)).filter(m=>m.reason==="compiler-message" && m.message.level==="error").map(m=>m.message);
		assert.equal(errors.length,positive?0:1,p.stdout);if(!positive)
		{
			const [e]=errors;assert.equal(e.code.code,"E0308");assert.equal(e.message,"mismatched types");
			assert.ok(e.spans.some(s=>s.is_primary && s.file_name==="src/bin/alias_probe.rs" && s.line_start===(stage==="argument"?4:6)));
			assert.match(e.rendered,/expected[^\n]*Option<[^>]*Payload>[^\n]*found[^\n]*Payload/u);
		}
		result[stage]={code: p.status,source: sha256(src),diagnostic: positive?null:"E0308"};
	}
	return result;
}

/**
 * Validate both installed observations and the correctable, site-specific refusals of bare payloads.
 *
 * @param host - Client language.
 * @param t - Trace from the independent install, at both original and relocated paths.
 * @param original - Verified original package and client identities for the same route.
 * @param boundary - Digest of the publicly inspectable controls compiled or run here.
 */
export function checkAliasTrace(host,t,original,boundary)
{
	assert.deepEqual([t.archive,t.source,t.bounds,t.support??{}],[original.archive,original.source,boundary,original.support]);
	assert.deepEqual(t.observations.map(o=>o.relocated),[false,true]);assert.deepEqual(t.observations[0].outputs,t.observations[1].outputs);
	for(const o of t.observations)
	{
		assert.equal(o.outputs.length,2);assert.equal(o.outputs[1],aliasControlOutput(host));if(host==="rust")assert.equal(o.outputs[0],"recursive-rust-ok:2349\n");
		else assert.deepEqual(JSON.parse(o.outputs[0]),host==="python"?{checks: 925,calls: 720,rejected: 508}:{checks: 379});
	}
	if(host==="rust")
	{
		assert.equal(t.registry,original.vendor.archive);assert.equal(t.sourceRemoved,true);assert.match(t.lock,/^[a-f0-9]{64}$/u);
		assert.notEqual(t.executables.consumer,t.executables.bounds);for(const v of [t.executables.consumer,t.executables.bounds])assert.match(v,/^[a-f0-9]{64}$/u);
		const expected={};for(const site of ["control","argument","result","recovery"])
		{
			const good=site==="control" || site==="recovery";
			expected[site]={code: good?0:101,source: sha256(rustAliasProbe(good?"control":site)),diagnostic: good?null:"E0308"};
		}
		assert.deepEqual(t.probes,expected);
	}
	else assert.match(t.interpreter,/^[a-f0-9]{64}$/u);
}
export const aliasControlHashes={
	python: "f2e26e41c13947ee9f67a36ea2828b0e11447c50c547f6e435bb909f243ea02e"
	, ruby: "05fed4ccb4ea95776ec1001f9b20002ed4db6f05405fe536b93b5304785a41bf"
	, rust: "bccfcc6122eaabd9ce08fc63eee3fa06402fae274f8d0c7c457daeb4fa078fcb"
};
