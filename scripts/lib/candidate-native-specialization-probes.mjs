/** @file Require the installed native header, not a caller convention, to expose only closed exports. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
const sha256=b=>createHash("sha256").update(b).digest("hex");

const cases=[["echo_word","echo"],["choose_word","choose"],["first_text_word","first"],["double_word","duplicate"]];
/**
 * Compile matched controls, using the same installed header and compiler on each side.
 *
 * @param host - Public native language, C or C++.
 * @param include - Verified installed include directory.
 * @param boost - Optional system Boost include directory for the independent C++ compiler.
 */
export async function nativeSpecializationProbes(host,include,boost=null)
{
	assert.ok(["c","cpp"].includes(host));const cpp=host==="cpp",compiler=cpp?"/usr/bin/c++":"/usr/bin/cc";
	const header=cpp?"specialized.hpp":"specialized.h",prefix=cpp?"lean_bridge::specialized::":"specialized_";
	const source=names=>"#include <"+header+">\nint main(void) { "+names.map(n=>"(void)&"+prefix+n+";").join(" ")+" return 0; }\n";
	const compile=input=>{
		const proc=spawnSync(compiler,["-x",cpp?"c++":"c","-std="+(cpp?"c++20":"c11"),"-fsyntax-only","-fdiagnostics-color=never","-Wall","-Wextra","-Werror","-I",include,...cpp && boost?["-isystem",boost]:[],"-"],{input,encoding: "utf8",timeout: 30000,env: {PATH: "/unavailable",LC_ALL: "C"}});
		if(proc.error) throw proc.error;assert.equal(proc.signal,null);assert.equal(proc.stdout,"");return proc;
	};
	const good=source(cases.map(([closed])=>closed));
	const accept=()=>{const c=compile(good);assert.equal(c.status,0,c.stderr);assert.equal(c.stderr,"");};accept();
	const refused={};
	for(const [,open] of cases)
	{
		const input=source([open]),bad=compile(input);assert.equal(bad.status,1);
		const errors=bad.stderr.split("\n").filter(s=>s.includes("error:"));assert.equal(errors.length,1,bad.stderr);
		assert.ok(errors[0].includes("'"+(cpp?open:prefix+open)+"'") && /not (?:a member|declared)|undeclared/u.test(errors[0]),bad.stderr);
		refused[open]=sha256(input);
	}
	accept();return {header: sha256(await readFile(join(include,header))),accepted: sha256(good),refused,recovery: true};
}
