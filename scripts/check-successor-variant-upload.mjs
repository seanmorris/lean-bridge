/** @file Check both original builds, every prepared archive and every C/C++ variant deployment without executing uploaded code. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {sourceApiIdentity} from "../src/analyze/semantic-model.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {variantPacketFields} from "./lib/candidate-variant-packet-fields.mjs";
import {checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {variantAuthor,variantDeployment,variantHarness,variantOrigin,variantProduct,variantReferences,variantSites,variantTitles,verifiedVariantPositions} from "./lib/successor-variant-sdk.mjs";
import {originalVariantBuilds,checkVariantCapture} from "./lib/repaired-variant-builds.mjs";
import {stockVariantInstaller} from "./lib/stock-variant-installer.mjs";
import {checkStockVariantInstalls} from "./lib/stock-variant-evidence.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const args=process.argv.slice(2),install=args.at(-3)==="--install"?args.splice(-3):null,repair=args.at(-3)==="--repair"?args.splice(-3):null;
const [out,saved,...extra]=args;assert.ok(out&&!extra.length);
const baseline=await originalVariantBuilds(),product=repair?workshopPackageProduct:variantProduct,kit=repair?product:variantHarness;
const application=install?await stockVariantInstaller(install[1]):null;
const lane={
	...repair?{run: Number(repair[1]),job: Number(repair[2]),verifier: "27d1c3a9386a63c79c5f21fd81c65b3da9d631e6"}:variantOrigin
	, artifactProduct: product,only: "native-variants"
	, artifactPrefix: ""
	, tag: repair?"repaired-native-variants":"unified-native-variants"
	, workflow: "successor-native-variants.yml"
	, title: "Stock plain C, GMP C and C++ variant fields"
	, setup: ["Check out the verifier and frozen caller identities",...repair?[]:["Check out only the repaired test harness"],"Check out the immutable product","Preflight product, harness and both author routes"]
	, execution: "Build both variant sets and execute all three stock native consumers"
	, uploadStep: "Retain both builds, public calls, provider paths and the original variant packages"
	, requireSuccess: true,maxMiB: 360
};
const {a,events,log}=singleSuccessorUpload(lane),hash=v=>sha256(canonicalJson(v)),blob=(rev,p)=>execFileSync("git",["show",rev+":"+p]);
const overlay=["tests/c-variants.test.mjs","tests/cpp-variants.test.mjs",...["stock-native-callers","owned-native-relocation","variant-sdk-relocation","pkg-config-arguments","copied-fixture-install"].map(s=>"tests/helpers/"+s+".mjs")];
const observed=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const read=p=>readFile(join(root,p)),json=async p=>{const b=await read(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
	const c=await json("comparison.json"),inventory=["comparison.json"],order=[],deployments={},taps={},reports={};let seq=0;
	assert.deepEqual([c.product,c.harness,c.verifier],[product,kit,lane.verifier]);
	assert.deepEqual(c.hashes,Object.fromEntries(overlay.map(p=>[p,sha256(blob(kit,p))])));
	const seen=new Set(),captures=[];
	if(repair)
{assert.deepEqual(c.rows,baseline.rows);assert.ok(c.roots.every(r=>!baseline.roots.includes(r)));}
	assert.equal(c.roots.length,4);assert.equal(new Set(c.roots).size,4);
	for(const pass of ["first","second"])
	{
		const rows=[];deployments[pass]={};taps[pass]={};reports[pass]={};
		for(const host of ["c","cpp"])
		{
			const base=join(pass,host),report=await json(join(base,"report.json")),tap=await read(join(base,"run.tap")),ref=await variantReferences(host);
			const id=c.roots[seq++];assert.match(id,/^[a-f0-9]{64}$/u);order.push("Variant "+pass+" "+host+" started "+id);
			checkCorpusTap(tap.toString(),variantTitles[host]);assert.equal(report.schemaVersion,1);assert.equal(report.reports.length,ref.length);
			taps[pass][host]=sha256(tap);reports[pass][host]=hash(report);inventory.push(join(base,"run.tap"),join(base,"report.json"));
			for(const [i,r] of report.reports.entries())
			{
				const prior=ref[i],group=r.transport??"cpp",path=r.path,reviewed=path==="reviewed-ir",dir=join(base,group,path),hand=join(dir,"handoff"),first=join("first",host,group,path,"handoff");
				const {review,cfg}=variantAuthor(group,path);assert.deepEqual(await json(join(dir,"lean-bridge.exports.json")),cfg);
				const modelBytes=await read(join(dir,"model.json")),m=JSON.parse(modelBytes),{bindingIr: ir}=m;
				assert.equal(sha256(modelBytes),r.modelSha256);assert.equal(hashBindingIr(ir),r.bindingIrSha256);
				assert.equal(sourceApiIdentity(ir).sha256,prior.sourceApiSha256);assert.deepEqual(variantPacketFields(ir),variantSites);
				assert.deepEqual([m.sourceIdentity.sourceTreeSha256,m.sourceIdentity.reviewedBindingIr?.source??null],[prior.sourceTreeSha256,reviewed?canonicalJson(review):null]);
				for(const module of cfg.modules)
				{
					const src=module==="Variants"?"tests/fixtures/onboarding/native-variants/Variants.lean":"tests/fixtures/variant-consumers/Extra.lean";
					assert.deepEqual(m.sourceIdentity.modules.filter(v=>v.module===module).map(v=>v.source.sha256),[sha256(blob(product,src))]);
				}
				if(reviewed)assert.deepEqual(await json(join(dir,"reviewed.binding-ir.json")),review);
				inventory.push(...["model.json","lean-bridge.exports.json",...reviewed?["reviewed.binding-ir.json"]:[]].map(p=>join(dir,p)));
				const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,hand,"package-set-receipt.json"),artifactRoot: join(root,first)});
				for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])
				{
					inventory.push(join(hand,f));if(pass==="second")assert.deepEqual(await read(join(hand,f)),await read(join(first,f)));
				}
				assert.deepEqual(receipt.packages,r.packages);assert.deepEqual([receipt.packages.length,receipt.source.treeSha256,result.receiptSha256,result.archives],[1,r.sourceTreeSha256,r.receiptSha256,1]);
				const [pkg]=r.packages,[archive]=pkg.artifacts;
				assert.deepEqual([pkg.target,pkg.name,pkg.version,pkg.artifacts.length,pkg.role,pkg.runtimeDelivery,pkg.requires,archive.path],[host,"variants","1.0.0",1,"component","embedded",[],prior.packages[0].artifacts[0].path]);
				const counts=variantDeployment(r,prior,r.installedFiles),caller=group==="cpp"?"cpp.cpp":group==="gmp"?"c.c":"c-basic.c";
				assert.equal(r.consumerSha256,sha256(blob(product,"tests/fixtures/variant-consumers/"+caller)));
				if(pass==="first")
				{
					const p=join(hand,archive.path);inventory.push(p);const files=readClosedPackageTarGz(await read(p),{root: basename(p,".tar.gz")});
					const manifest=JSON.parse(files.get("lean-bridge-package.json"));assert.deepEqual(manifest.files,r.installedFiles);
					assert.deepEqual([manifest.kind,manifest.ecosystem,manifest.profile,manifest.glibcMinimumVersion,manifest.runtimeIdentity,manifest.bindingIrSha256],["lean-bridge-native-c-package",host,"native-library-v1","2.38",pkg.runtimeIdentity,r.bindingIrSha256]);
					assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(manifest.files)].sort());
					for(const [k,d] of Object.entries(manifest.files))
					{const b=files.get(k);assert.deepEqual({bytes: b.length,sha256: sha256(b)},d);}
					const share="share/lean-bridge/";assert.deepEqual(files.get(share+"component/model.json"),modelBytes);
					assert.deepEqual(JSON.parse(files.get(share+"component/binding-ir.json")),ir);assert.equal(sha256(files.get(share+"runtime.json")),pkg.runtimeIdentity);
					assert.ok(files.get("include/variants."+(host==="cpp"?"hpp":"h")).includes("echo_nested"));
					for(const [name,d] of [["component/native-component.json",manifest.componentReceiptSha256],["native-c-adapter.json",manifest.adapterReceiptSha256]])assert.equal(hash(JSON.parse(files.get(share+name))),d);
					const manifestBytes=files.get("lean-bridge-package.json");files.clear();
					if(application)await application.install(r,join(root,p),manifestBytes);
				}
				else
				{
					const previous=await json(join("first",host,"report.json"));
					assert.deepEqual(r.installedFiles,previous.reports[i].installedFiles);
				}
				deployments[pass][group+"/"+path]=hash(r.deployment);
				rows.push({host,group,path,caller: r.consumerSha256,sites: variantSites,counts,receipt: r.receiptSha256,archive,model: r.modelSha256,binding: r.bindingIrSha256,tree: r.sourceTreeSha256});
				if(repair)
{const p=join(base,group+"-"+path+"-build.json"),cap=await json(p);inventory.push(p);checkVariantCapture(pass,rows.at(-1),cap,seen);captures.push(cap);}
			}
			order.push("Variant "+pass+" "+host+" verified "+hash(report));
		}
		assert.deepEqual(rows,c.rows);
	}
	order.push("Variant SDK paired "+hash(c));assert.deepEqual(events.filter(e=>/^Variant (first |second |SDK paired )/u.test(e)),order);
	if(repair)
{assert.equal(seen.size,24);assert.deepEqual(c.captures,captures);}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	return {...c,comparison: hash(c),deployments,taps,reports};
});
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,digest: a.digest,bytes: a.size_in_bytes,log: sha256(log)};
const positions=["c","cpp"].flatMap(h=>["ordinary-source","reviewed-ir"].map(p=>h+"/variant/"+p+"/field")).sort();
const r={...observed,scope: repair?"repaired-installed-native-variant-fields":"successor-installed-native-variant-fields",hosted,positions};
if(repair)assert.deepEqual(positions,baseline.positions);else
{await verifiedVariantPositions(r);assert.deepEqual(r,baseline);}
if(application)
{
	const {records,image,compilers}=application;assert.equal(records.length,6);assert.deepEqual(records.map(v=>[v.host,v.group,v.route]),baseline.rows.map(v=>[v.host,v.group,v.path]));
	const logged={scope: "independently-installed-native-variants",product,producer: hash(r),hosted,image,compilers,records};
	checkStockVariantInstalls(baseline,r,logged);
	await writeFile(install[2],canonicalJson(logged),{flag: "wx"});
}
await writeFile(out,canonicalJson(r),{flag: "wx"});console.log("Verified variant field on both author routes with plain C, GMP C and C++ (four distinct installed positions)");
