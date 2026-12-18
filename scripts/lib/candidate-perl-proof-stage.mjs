/** @file Stage the original candidate producer with an explicit Perl toolchain selection. */
import assert from "node:assert/strict";
import { mkdir,symlink,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Keep the producer test byte-identical and delegate original helper exports except the ABI list.
 *
 * @param input - Original candidate tree, private scratch directory, test bytes and selected interpreters.
 * @param input.cwd - Clean candidate checkout.
 * @param input.scratch - Fresh temporary directory owned by the caller.
 * @param input.source - Original test bytes from Git.
 * @param input.commands - All four independently probed interpreter paths.
 */
export async function stagePerlProofProducer({cwd,scratch,source,commands})
{
	const test="direct-proof-erasure-language-installed.test.mjs", tests=join(scratch,"tests"), helpers=join(tests,"helpers");
	await mkdir(helpers,{recursive: true}); await symlink(join(cwd,"src"),join(scratch,"src"));
	await writeFile(join(tests,test),source,{flag: "wx"});
	const imports=[...source.toString().matchAll(/from "\.\/helpers\/([\w-]+\.mjs)"/gu)].map(m=>m[1]);
	const name="copied-fixture-install.mjs", target="tests/helpers/"+name; assert.equal(imports.filter(i=>i===name).length,1);
	for(const i of imports.filter(i=>i!==name)) await symlink(join(cwd,"tests/helpers",i),join(helpers,i));
	const original=JSON.stringify(pathToFileURL(join(cwd,target)).href), paths=JSON.stringify(Object.values(commands));
	// Change only the producer's toolchain list. The original test, packages, caller,
	// negative control and independent checker all come from the pinned Git tree.
	const wrapper=[
		"export * from "+original+";"
		, "import {nativeFixtureEnvironment as make} from "+original+";"
		, "export function nativeFixtureEnvironment(p){return {...make(p),LEAN_BRIDGE_PERLS:JSON.stringify("+paths+")};}"
	].join("\n");
	await writeFile(join(helpers,name),wrapper,{flag: "wx"}); return {test: join(tests,test),wrapper};
}
