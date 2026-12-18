/** @file Install the original Ruby corpus with RubyGems by name; exercise its positive and fault clients after moving it. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,rmdir,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installFinContainerEdgeRuby,runFinContainerEdgeRuby,verifyFinContainerEdgeRubyEnvironment} from "../../tests/helpers/fin-container-edge-ruby-closure.mjs";
import {rubyFixtures} from "./candidate-ruby-corpus.mjs";
import {installNamedReleaseGem} from "./successor-scripting-null-install.mjs";

const family={callables: "callable",compounds: "compound","structured-callables": "structured-callable"};
const mri="ruby 3.3.12 (2026-07-16 revision 0581089df9) [x86_64-linux]";
/**
 * Exercise only released declarations. A native library or Ruby method loaded from outside the selected gem fails.
 *
 * @param suite - Original hosted test group.
 * @param stdout - Unmodified output of the installed consumer.
 * @param row - Authenticated original public observations.
 * @param deployed - Installed gem directory at this deployment.
 * @param files - Manifest of shipped payloads from the verified gem.
 */
export function rubyPublicCorpusResult(suite,stdout,row,deployed,files)
{
	const {checks}=row.facts;
	if(suite==="callables")
	{assert.equal(stdout,"callable-ruby-ok:"+checks+"\n");return {checks};}
	const {ruby,api,...facts}=JSON.parse(stdout),compound=suite==="compounds";assert.ok(compound||suite==="structured-callables");
	assert.equal(ruby,mri);assert.equal(api,join(deployed,"lib/lean_bridge/"+(compound?"compounds":"structured")+".rb"));
	if(!compound)
	{assert.deepEqual(facts,row.facts.public);return facts;}
	const libs=Object.fromEntries(Object.entries(files).filter(([p])=>p.endsWith(".so")).map(([p,v])=>[p,v.sha256]));
	assert.ok(Object.keys(libs).length>=3);assert.deepEqual(facts,{checks,gem_root: deployed,native_libraries: libs});return {checks,libraries: libs};
}
/**
 * Reinstall one original gem by name before executing every applicable original public/fault/doc program.
 *
 * @param cwd - Clean checkout containing the exact clients and private test-layout calculator.
 * @param suite - Callables, compounds or structured-callables.
 * @param dir - Archived author route with the original handoff and model.
 * @param row - Independently verified original package and outcomes.
 */
export async function reinstallRubyCorpus(cwd,suite,dir,row)
{
	const [,name]=rubyFixtures[suite],s=suite==="structured-callables",compound=suite==="compounds";
	const handoff=join(dir,"handoff"),r=JSON.parse(await readFile(join(handoff,"package-set-receipt.json"))),[pkg]=r.packages;
	assert.equal(r.packages.length,1);assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.requires,pkg.artifacts],[name,"1.0.0","rubygems",[],[row.archive]]);
	const command=process.env.LEAN_BRIDGE_RUBY,gemCommand=process.env.LEAN_BRIDGE_GEM;assert.equal(execFileSync(command,["--version"],{encoding: "utf8"}).trim(),mri);
	const scratch=await mkdtemp(join(tmpdir(),"lb-corpus-rubygems-")),app=join(scratch,"app"),moved=join(scratch,"moved"),feed=join(scratch,"feed"),archive=join(feed,basename(row.archive.path));
	try
	{
		await mkdir(app);await mkdir(feed);await copyFile(join(handoff,row.archive.path),archive);
		const {context,resolution}=await installFinContainerEdgeRuby({root: app,command,gemCommand,archive,archiveSha256: row.archive.sha256,installByName: installNamedReleaseGem.bind(null,name)});
		assert.equal(sha256(context.receiptBytes),row.inner);const {files}=JSON.parse(context.receiptBytes);
		await unlink(archive);await rmdir(feed);const sources={};
		for(const n of ["ruby",...s?["ruby-values"]:[],...s||compound?["ruby-faults"]:[]])
		{
			const path=n+".rb",b=await readFile(join(cwd,"tests/fixtures/"+family[suite]+"-consumers",path));
			sources[path]=sha256(b);assert.equal(sources[path],s?row.facts.sourceHashes[path]:n==="ruby"?row.facts.caller:row.facts.probe);
			await writeFile(join(app,path),b,{flag: "wx"});
		}
		let args;
		if(s||compound)
		{
			const model=await readFile(join(dir,"model.json"));assert.equal(sha256(model),row.model);
			const {compileCopiedRubyModel}=await import(pathToFileURL(join(cwd,"src/backends/ruby/copied-model.mjs")));
			const {surface}=compileCopiedRubyModel(JSON.parse(model).bindingIr);
			args=compound?["option_string","result_string"].map(n=>surface.copy(surface.functions.find(fn=>fn.field===n).declaration.result.type).index):{
				bool: surface.copies.find(c=>c.scalarName==="bool").index
				, sizes: Object.fromEntries(surface.copies.filter(c=>c.aggregate).map(c=>[c.index,c.size]))
				, invalid: surface.copies.filter(c=>c.variant||c.element||["option","result"].includes(c.compound)).map(c=>({index: c.index,size: c.size,kind: c.variant?"variant":c.element?"sequence":c.compound}))
			};
		}
		if(s)
		{
			const guide=await readFile(join(cwd,"docs/consume/ruby.md"),"utf8"),sections=guide.split("### Structured callback values\n");assert.equal(sections.length,2);
			const examples=[...sections[1].split("\n### ")[0].matchAll(/^```ruby\n([^]*?)\n```$/gmu)];assert.equal(examples.length,1);
			const code=examples[0][1];sources["documented.rb"]=sha256(code);assert.equal(sources["documented.rb"],row.facts.documentation.sourceSha256);
			await writeFile(join(app,"documented.rb"),code+"\n",{flag: "wx"});
		}
		const observations=[];
		for(const relocated of [false,true])
		{
			if(relocated)await rename(app,moved);const cwd=relocated?moved:app,gems=join(cwd,"gems"),c={...context,gems};
			const run=async(...args)=>{const r=await runFinContainerEdgeRuby(c,args,cwd);assert.equal(r.stderr,"");return r.stdout;};
			const pub=rubyPublicCorpusResult(suite,await run("ruby.rb"),row,join(gems,"gems",context.fullName),files);
			const faults=args?JSON.parse(await run("ruby-faults.rb",JSON.stringify(args))):null;
			if(args)assert.deepEqual(faults,row.facts.faults);if(s)assert.equal(await run("documented.rb"),"");
			observations.push({relocated,public: pub,...args?{faults}: {},...s?{documented: true}:{}});
		}
		const closure=await verifyFinContainerEdgeRubyEnvironment({...context,gems: join(moved,"gems")});
		return {archive: row.archive.sha256,inner: row.inner,sources,resolution,closure,observations};
	}
	finally
	{await rm(scratch,{recursive: true});}
}
/**
 * Run the same verifier under the selected Ruby-compatible userspace, or natively on the hosted runner.
 *
 * @param cwd - Immutable source checkout.
 * @param suite - Corpus fixture.
 * @param dir - First build archive.
 * @param row - Expected outcomes from both original builds.
 */
export function replayRubyInstall(cwd,suite,dir,row)
{
	const wrapper=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");
	assert.ok(Array.isArray(wrapper)&&wrapper.every(v=>typeof v==="string"));if(wrapper.length)assert.ok(wrapper[0].startsWith("/"));
	const [exe,...args]=[...wrapper,process.execPath,fileURLToPath(new URL("../reinstall-repaired-ruby.mjs",import.meta.url)),cwd,suite,dir];
	return JSON.parse(runCleanStockApplication(exe,args,{input: canonicalJson(row),timeout: 600000,maxBuffer: 4<<20}));
}
