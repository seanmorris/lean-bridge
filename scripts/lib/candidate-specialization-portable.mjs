/** @file Exercise the public package and check that Lean's uninstantiated functions are not exported. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

export const portableSignatureCounts={python: 2020,ruby: 2020,rust: 2011};
export const portableSignatureTrees={"ordinary-source": "e24e18a87915c47b1aff86b6611656bdca836f0f616b2f5a990f61ccc30e62fd","reviewed-ir": "99b47b5d34b2e769663702010d5ded6a15c506144da8d3acc9953bdf7ab7193d"};
export const portableSignatureSourceSet="8f9c46c258763c4184d5d193d4bbe72702c1021542ee11380551b4cab54c8b0d";
export const portableSignatureOutput=[4294967295,37,"left",2n*((1n<<130n)+7n),2,23].join(",")+"\n";

/**
 * A missing crate or broken install must fail the concrete control, never pass as a rejected generic.
 *
 * @param app - Existing installed Cargo consumer with its locked, vendored dependencies.
 * @param tools - Pinned Cargo and rustc.
 * @param clean - Compiler-free runtime environment before adding just the Rust consumer compiler.
 * @param consumerEnv - When using stock Cargo, retain the same locked offline consumer environment as the preceding successful build.
 */
export async function checkInstalledRustSpecializations(app,tools,clean,consumerEnv)
{
	const path=join(app,"src/bin/exports.rs"),cases=["echo","choose","first","duplicate"];
	const compile=()=>spawnSync(tools.LEAN_BRIDGE_CARGO,["check","--offline","--locked","--bin","exports","--message-format=json"],{
		cwd: app,encoding: "utf8",timeout: 120000,maxBuffer: 4<<20
		, env: consumerEnv??{...clean,PATH: "/usr/bin:/bin",RUSTC: tools.LEAN_BRIDGE_RUSTC,CARGO_HOME: join(app,"cargo-home"),CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1"}
	});
	const source=names=>"use specialized as api;\nfn main() { "+names.map(n=>"let _ = api::"+n+";").join(" ")+" }\n";
	const good=source(["echo_word","choose_word","first_text_word","double_word"]);
	const control=async()=>{await writeFile(path,good);const p=compile();if(p.error)throw p.error;assert.equal(p.signal,null);assert.equal(p.status,0,p.stderr+"\n"+p.stdout);};
	await control();const refused={};
	for(const name of cases)
	{
		const code=source([name]);await writeFile(path,code);const p=compile();if(p.error)throw p.error;assert.equal(p.signal,null);assert.equal(p.status,101);
		const errors=p.stdout.trimEnd().split("\n").map(x=>JSON.parse(x)).filter(x=>x.reason==="compiler-message" && x.message.level==="error");
		assert.equal(errors.length,1,p.stdout);const [{message}]=errors;assert.equal(message.code.code,"E0425");
		assert.match(message.message,new RegExp("^cannot find (?:value|function) `"+name+"` in crate `api`$","u"));
		refused[name]=sha256(code);
	}
	await control();return {accepted: sha256(good),refused,recovery: true};
}
