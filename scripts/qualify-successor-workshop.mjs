/** @file Reproduce the Workshop and Peer releases twice, independently of any deployment trial. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {valuesProduct} from "./lib/successor-native-values.mjs";
import {workshopPins,workshopReview} from "./lib/successor-workshop-contract.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {workshopSdk} from "./lib/successor-workshop-sdk.mjs";
import {moveWorkshopPair} from "./lib/successor-workshop-move.mjs";
import {captureNativeHostReceipt} from "./lib/native-host-build-receipt.mjs";
import {hostWorkshopConfig,originalHostWorkshops,checkWorkshopBuild,checkWorkshopClient} from "./lib/repaired-workshop-hosts.mjs";

const [checkout,dest,...extra]=process.argv.slice(2),repair=extra[0]==="--repair";assert.ok(dest);assert.deepEqual(extra,repair?["--repair"]:[]);
const product=repair?workshopPackageProduct:valuesProduct,baseline=repair?await originalHostWorkshops():null,captures=[],pairs=[],seen=new Set();
const p=await realpath(checkout),preflight=dest==="--preflight",out=resolve(dest),repo=fileURLToPath(new URL("..",import.meta.url));
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=dir=>git(dir,"rev-parse","HEAD").toString().trim();
const verifier=head(repo),load=f=>import(pathToFileURL(join(p,f))),first=[],roots=[];
const frozen={c: "907aae1d392e6d5792912a7fe17c31244a6e3f5166ceb998224caf8abbebaf42",cpp: "8d78ccfff8aea05cb4dfe4a63a9ad5b8cffcc50a13f450cbf1d2ace7bc1c56ee"};
process.chdir(p);const clean=()=>{assert.equal(head(p),product);assert.equal(git(p,"status","--porcelain","--untracked-files=no").length,0);};clean();
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {prepareNativeHostFixture}=await load("tests/helpers/native-host-import-check.mjs"),{nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	let index=0;
	for(const host of ["c","cpp"])
	{
		const raw=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/workshop-"+host+".json"));assert.equal(sha256(raw),frozen[host]);
		const ref=JSON.parse(raw),caller=git(p,"show",product+":tests/fixtures/c-host-members/consumer."+host);
		assert.equal(sha256(caller),ref.source);assert.equal(ref.source,workshopPins[host].caller);
		for(const route of ["ordinary","peer","reviewed"])
		{
			const work=await mkdtemp(join(tmpdir(),"workshop-stock-")),author=join(work,"author"),release=join(work,"release"),folder=join(out,pass,host,route);
			const name=route==="peer"?"peer":"workshop",expected=ref.routes.find(r=>r.route===route);
			try
			{
				await prepareNativeHostFixture(author,host);await copyFile(join(p,"LICENSE"),join(author,"LICENSE"));
				const cfg=join(author,"lean-bridge.exports.json"),config=JSON.parse(await readFile(cfg));
				const imports=JSON.parse(await readFile(join(author,"lean-bridge.hosts.json"))),api=workshopReview(host,imports,name),binding=hashBindingIr(api);
				assert.equal(binding,expected.binding);
				if(route==="peer")
				{
					const lake=join(author,"lakefile.toml");await writeFile(lake,(await readFile(lake,"utf8")).replace('"workshop"','"peer"'));config.targets[host].name=name;
				}
				if(route==="reviewed")
				{await writeFile(join(author,"workshop.binding-ir.json"),canonicalJson(api),{flag: "wx"});delete config.exports;}
				await writeFile(cfg,canonicalJson(config));
				const tree=(await inspectLeanProject(author)).sourceTreeSha256;assert.equal(tree,expected.sourceTree);
				const configHash=sha256(await readFile(cfg)),review=route==="reviewed"?sha256(await readFile(join(author,"workshop.binding-ir.json"))):null;
				if(repair)
				{assert.equal(configHash,hostWorkshopConfig[host][route]);assert.equal(review,expected.review);}
				roots.push(sha256(work));if(preflight)continue;
				console.log("building",pass,host,route,tree);
				const options={projectRoot: author,outputRoot: release,targets: [host],environment: nativeFixtureEnvironment([host]),cache: {policy: "off",directory: null}};
				const built=await buildCanonicalProject(options).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
				await mkdir(folder,{recursive: true});const {receipt,receiptSha256}=await retainPackageSetEvidence(release,join(folder,"handoff"));
				const [pkg]=receipt.packages,[archive]=pkg.artifacts;
				assert.deepEqual([receipt.packages.length,pkg.artifacts.length,pkg.name,pkg.target,pkg.profile,pkg.runtimeDelivery,receipt.source.treeSha256,receipt.profiles[0].bindingIrSha256],[1,1,name,host,"native-"+host+"-host-v1","embedded",tree,binding]);
				const doc=await readFile(join(release,"binding-ir.json")),elab=await readFile(join(release,"host-export-evidence.json")),e=JSON.parse(elab);
				assert.equal(doc.toString(),canonicalJson(api));assert.deepEqual([e.reviewedSourceSha256,e.sourceTreeSha256],[expected.review,tree]);
				for(const file of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(release,file),join(folder,file));
				const record={host,route,tree,receipt: receiptSha256,archive,runtime: pkg.runtimeIdentity,binding,document: sha256(doc),elaboration: sha256(elab)};
				if(repair)
				{
					assert.deepEqual([built.project,built.output],[await realpath(author),await realpath(release)]);
					const cap={
						product
						, pass
						, host
						, route
						, root: sha256(work)
						, author: sha256(built.project)
						, output: sha256(built.output)
						, targets: built.targets
						, cache: options.cache
						, tree
						, config: configHash
						, review
						, binding: built.bindingIrSha256,...await captureNativeHostReceipt(built,host)};
					checkWorkshopBuild(baseline,pass,host,route,record,cap,seen);captures.push(cap);
				}
				if(pass==="first")first.push(record);
				else
				{assert.deepEqual(record,first[index],"Cold build changed");if(!repair)await rm(join(folder,"handoff",archive.path));}
				index++;console.log("verified",pass,host,route,archive.sha256);
			}
			finally
			{await rm(work,{recursive: true});}
			await assert.rejects(access(work),{code: "ENOENT"});
			clean();
		}
		if(repair&&!preflight)
		{
			const sdks={};
			for(const route of ["ordinary","peer","reviewed"])sdks[route]=await workshopSdk(out,host,route,pass,pass);
			for(const route of ["ordinary","reviewed"])for(const order of [["workshop","peer"],["peer","workshop"]])
			{
				const pair={pass,host,route,...await moveWorkshopPair(sdks[route],sdks.peer,caller,order)};checkWorkshopClient(baseline,pair);pairs.push(pair);
				console.log("Workshop deployed",pass,host,route,order.join(","),sha256(canonicalJson(pair)));
			}
			if(pass==="second")for(const sdk of Object.values(sdks))await rm(sdk.archivePath);
		}
	}
}
assert.equal(new Set(roots).size,preflight?6:12);
if(preflight)console.log("All six original author trees, independent host contracts and public callers match.");
else
{
	if(repair)
	{assert.equal(captures.length,12);assert.equal(seen.size,36);assert.equal(pairs.length,16);}
	const raw=canonicalJson({product,verifier,roots,rows: first,...repair?{captures,pairs}:{}});
	await writeFile(join(out,"comparison.json"),raw,{flag: "wx"});if(repair)console.log("Workshop repaired",sha256(raw));
}
