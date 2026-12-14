/** @file Bind each repaired packet install to its own cache-disabled build. */
import assert from "node:assert/strict";
import {mkdir,readFile,symlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {managedSignatureColdBuild} from "./managed-signature-cold-build.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Wrap only the original test's direct compiler import; the compiler and package installer run unchanged.
 *
 * @param candidate - Immutable product checkout.
 * @param scratch - Fresh test directory.
 * @param folder - Evidence directory for this build.
 * @param relative - Original packet test filename.
 * @param pass - First or second independent build.
 */
export async function stageColdPacketSources(candidate,scratch,folder,relative,pass)
{
	assert.ok(["dotnet-aliases.test.mjs","dotnet-variants.test.mjs"].includes(relative));
	assert.ok(["first","second"].includes(pass));
	const root=join(scratch,"src");await mkdir(join(root,"build"),{recursive: true});
	for(const dir of ["capsule","analyze","release","backends"])await symlink(join(candidate,"src",dir),join(root,dir),"dir");
	await symlink(join(candidate,"src/build/native-artifacts.mjs"),join(root,"build/native-artifacts.mjs"));
	const url=JSON.stringify(pathToFileURL(join(candidate,"src/build/canonical-build.mjs")).href);
	await writeFile(join(root,"build/canonical-build.mjs"),[
		"import {buildCanonicalProject as build} from "+url+";"
		, "import {observeColdPacket} from "+JSON.stringify(import.meta.url)+";"
		, "export const buildCanonicalProject=options=>observeColdPacket(build,options,"+JSON.stringify(folder)+","+JSON.stringify(pass)+");"
	].join("\n"),{flag: "wx"});
}

/**
 * Capture the emitted package set before the original test deletes the author tree.
 *
 * @param build - Product compiler.
 * @param options - Original test's build options.
 * @param folder - Retained output directory.
 * @param pass - First or second build.
 */
export async function observeColdPacket(build,options,folder,pass)
{
	const actual={...options,cache: {policy: "off",directory: null}},result=await build(actual);
	const bytes=await readFile(join(actual.outputRoot,"native/component/model.json")),m=JSON.parse(bytes);
	const route=m.sourceIdentity.reviewedBindingIr?"reviewed-ir":"ordinary-source";
	const capture=await managedSignatureColdBuild(actual,result,workshopPackageProduct,route,pass,bytes,m.sourceIdentity.sourceTreeSha256,["nuget"]);
	await writeFile(join(folder,route+"-build.json"),canonicalJson(capture),{flag: "wx"});
	return result;
}

/**
 * Compare the actual compiler captures to both installed package receipts.
 *
 * @param folder - Retained pass directory.
 * @param pass - Expected build pass.
 * @param rows - Verified install rows.
 * @param roots - Author and output identities seen across both passes.
 */
export async function checkColdPacketPass(folder,pass,rows,roots)
{
	assert.deepEqual(rows.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	for(const r of rows)
	{
		const c=JSON.parse(await readFile(join(folder,r.path+"-build.json")));
		const dir=join(folder,r.path),sum=async name=>sha256(await readFile(join(dir,name)));
		assert.deepEqual(c,{
			product: workshopPackageProduct
			, route: r.path
			, pass
			, author: c.author
			, output: c.output
			, cache: {policy: "off", directory: null}
			, targets: ["nuget"]
			, tree: r.sourceTree
			, receipt: r.receipt
			, binding: r.bindingIr
			, runtime: r.runtime
			, archives: {nuget: [r.archive]}
			, model: r.model
			, config: await sum("lean-bridge.exports.json")
			, review: r.path==="reviewed-ir"?await sum("reviewed.binding-ir.json"):null
		});
		for(const root of [c.author,c.output])
		{
			assert.match(root,/^[a-f0-9]{64}$/u);
			assert.ok(!roots.has(root),"reused CLR packet build directory");
			roots.add(root);
		}
	}
}
