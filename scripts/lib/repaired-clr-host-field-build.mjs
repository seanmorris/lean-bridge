/** @file Check the CLI build result before the host-field test removes its author and handoff. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Link the CLI flags and independently read package to the exact source and output roots.
 *
 * @param opts - Actual command response, selected author, pass and verified release facts.
 */
export async function captureClrHostFieldBuild(opts)
{
	const {reply,author,out,route,pass,row,inputs}=opts,cli=JSON.parse(reply);
	const project=await realpath(author),output=await realpath(out),pkg=cli.result.packages[0];
	assert.ok(["first","second"].includes(pass)&&["ordinary","reviewed"].includes(route));
	assert.deepEqual([cli.status,cli.exitCode,cli.cache,cli.project,cli.selection.targets],
		["ok",0,{policy: "off",directory: null},project,["nuget"]]);
	const manifest=await readFile(join(output,"native-release.json")),m=JSON.parse(manifest);
	assert.deepEqual(cli.result,{...m,project,output,targets: ["nuget"]});
	const cfg=await readFile(join(project,"lean-bridge.exports.json"));
	assert.equal(m.configurationSha256,sha256(canonicalJson(JSON.parse(cfg))));
	const review=route==="ordinary"?null:inputs.reviewedInput;
	assert.deepEqual([m.profile,m.packages.length,m.nativeRuntimeIdentity,m.bindingIrSha256],
		["native-dotnet-io-v1",1,row.runtime,row.binding]);
	assert.equal(m.reviewedBindingIrSha256,review?row.binding:undefined);
	assert.deepEqual([pkg.name,pkg.target],["Workshop.Host","nuget"]);
	assert.deepEqual(pkg.artifacts,[{
		path: "archives/Workshop.Host.1.0.0.nupkg"
		, bytes: row.archiveBytes,sha256: row.archive
	}]);
	assert.equal(sha256(await readFile(join(output,"package-set-receipt.json"))),row.receipt);
	assert.equal(row.tree,inputs.history.default[route].tree);
	if(review)assert.equal(sha256(await readFile(join(project,"public.binding-ir.json"))),review);
	return {
		product: workshopPackageProduct,route,pass,tree: row.tree,review
		, author: sha256(project),output: sha256(output),cache: cli.cache
		, config: sha256(cfg),manifest: sha256(manifest),binding: row.binding
		, runtime: row.runtime,receipt: row.receipt,archive: row.archive
	};
}

/**
 * Check that both author routes really ran twice in separate directories.
 *
 * @param trials - Per-pass compiler captures and the package actually installed by each C# caller.
 */
export function checkClrHostFieldBuilds(trials)
{
	const roots=new Set();
	assert.deepEqual(trials.map(t=>t.pass),["first","second"]);
	for(const {pass,packs,captures} of trials)
	{
		assert.deepEqual(Object.keys(captures).sort(),["ordinary","reviewed"]);
		for(const route of ["ordinary","reviewed"])
		{
			const c=captures[route],p=packs[route];
			assert.deepEqual([c.product,c.route,c.pass,c.cache,c.tree,c.binding,c.runtime,c.receipt,c.archive],
				[workshopPackageProduct,route,pass,{policy: "off",directory: null},p.tree,p.binding,p.runtime,p.receipt,p.archive]);
			for(const h of [c.config,c.manifest,c.author,c.output])assert.match(h,/^[a-f0-9]{64}$/u);
			for(const h of [c.author,c.output])
			{
				assert.ok(!roots.has(h),"reused compiler directory");roots.add(h);
			}
			const a=trials[0].captures[route];assert.deepEqual([c.review,c.config,c.manifest],[a.review,a.config,a.manifest]);
		}
	}
}
