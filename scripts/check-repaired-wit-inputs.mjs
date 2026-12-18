/** @file Reconstruct the original author projects and application text without invoking a compiler. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {witReference,witRoutes} from "./lib/successor-wit-fixtures.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,one,...extra]=process.argv.slice(2),cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd});
assert.ok(!extra.length);assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const modules={"wit-callables": ["wit-callable-consumer","witCallableConsumer"],"wit-collections": ["wit-collection-fixture","witCollectionConsumer"],"wit-compounds": ["wit-compound-fixture","witCompoundConsumer"],"wit-structured-callables": ["wit-structured-callable-fixture","witStructuredConsumer"]};
const url=p=>pathToFileURL(join(cwd,p)).href,helper=n=>import(url("tests/helpers/"+n+".mjs"));
const scratch=await mkdtemp(join(tmpdir(),"lb-wit-author-"));try
{
	for(const suite of one?[one]:Object.keys(modules))
	{
		assert.ok(Object.hasOwn(modules,suite));
		const ref=await witReference(suite),file="tests/"+suite+".test.mjs",src=git("show","HEAD:"+file).toString(),test=sha256(src);
		assert.equal(test,suite==="wit-structured-callables"?"07979810765e91bc60fbf48545c4aaade051924957acd6865bf42815d7c0363e":ref.original.test);
		const marker="const built = await buildCanonicalProject(";assert.equal(src.split(marker).length,2);
		// Stage the exact setup prefix from the real acceptance test. Stop before the first compiler call;
		// this output is only an input check and can never serve as a successful installed acceptance.
		const prefix=src.slice(0,src.indexOf(marker)).replace(/from "(\.\.?\/[^"]+)"/gu,(_,p)=>"from "+JSON.stringify(pathToFileURL(resolve(cwd,"tests",p)).href));
		const script=join(scratch,suite+".mjs"),treeFile=route=>join(scratch,suite+"-"+route+".json");
		await writeFile(script,prefix+"const {inspectLeanProject}=await import("+JSON.stringify(url("src/analyze/lean-project.mjs"))+");\n"
			+"const {writeFile}=await import('node:fs/promises');await writeFile("+JSON.stringify(join(scratch,suite+"-"))+"+path+'.json',JSON.stringify((await inspectLeanProject(projectRoot)).sourceTreeSha256),{flag:'wx'});\n}\n});\n",{flag: "wx"});
		const key="LEAN_BRIDGE_WIT_"+ref.options[2]+"_TEST";
		execFileSync(process.execPath,["--test",script],{cwd,env: {...process.env,TMPDIR: scratch,[key]: "1"}});
		const trees=await Promise.all(witRoutes.map(async p=>JSON.parse(await readFile(treeFile(p)))));assert.deepEqual(trees,ref.rows.map(r=>r.sourceTree));
		const [name,method]=modules[suite];let caller;
		if(suite==="wit-structured-callables")
		{
			// Callback resource names depend on compiler-assigned identities. Authenticate the original
			// generators and C sources here; the installed check must regenerate the finished C from the built IR.
			const files=["src/backends/wit/copied-model.mjs",...["list","variant","structured-callable"].map(n=>"tests/helpers/wit-"+n+"-fixture.mjs"),...["callable-consumers/wit-component.c","list-consumers/wit-wasi.c","variant-consumers/wit-wasi.c","structured-callable-consumers/wit-wasi.c"].map(n=>"tests/fixtures/"+n)];
			caller=sha256(canonicalJson(Object.fromEntries(files.map(n=>[n,sha256(git("show","HEAD:"+n))]))));
			assert.equal(caller,"c3c433751385be1c327fc9a38ea3d80e016f4853dbab71a43c46f00e3ce0b326");
		}
		else
		{caller=sha256(await (await helper(name))[method]());assert.deepEqual(ref.rows.map(r=>r.facts.caller),[caller,caller]);}
		console.log(suite+" repaired inputs "+sha256(canonicalJson({suite,test,caller,trees})));
	}
}
finally
{await rm(scratch,{recursive: true});}
