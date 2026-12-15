/** @file Independently reconstruct the frozen Fin authors and check the four installed callers against the three packages. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portableCheckedContract} from "./candidate-portable-checked.mjs";
import {independentSubtypeReview,reviewPath} from "./candidate-independent-subtype.mjs";
import {positiveExportResult} from "./candidate-portable-subtype-result.mjs";
import {languageFinContract} from "./candidate-language-fin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedManagedRefinementInputs} from "./repaired-managed-refinement-inputs.mjs";

export const finHosts=["dotnet","java","kotlin","php-native"],finRoutes=["ordinary","reviewed"];
export const finTest="tests/callback-fin-remaining-installed.test.mjs",finTitle="ordinary and reviewed remaining callback Fin packages install offline";
const hash=v=>sha256(canonicalJson(v));
export const managedRefinements={
	fin: {label: "Fin",fixture: "reviewed-callback-fin",module: "ReviewedCallbacks",artifact: "reviewedcallbacks",assembly: "LeanBridge.Reviewedcallbacks",test: finTest,title: finTitle,mapping: "remaining callback Fin mappings separate host profiles from build aliases",checks: 19}
	, subtype: {label: "Subtype",fixture: "callback-subtypes",module: "CallbackSubtypes",artifact: "callbacksubtypes",assembly: "LeanBridge.Callbacksubtypes",test: "tests/callback-subtype-remaining-installed.test.mjs",title: "ordinary and reviewed remaining managed callback Subtypes install offline",mapping: "remaining callback target mappings keep author keys separate from build aliases",checks: 14}
};
const coordinates=s=>({maven: "org.leanbridge:"+s.artifact,nuget: s.assembly,"php-native": "lean-bridge/"+s.artifact});
/**
 * Verify the public Subtype callback signature.
 *
 * @param ir - Public binding IR for this author route.
 */
export function managedCallbackSubtypeContract(ir){return {callback: portableCheckedContract("callback-subtype",ir),exportResult: positiveExportResult(ir)};}
/**
 * Verify the bounded Fin callback signature.
 *
 * @param ir - Public binding IR for this author route.
 */
export function managedCallbackFinContract(ir)
{
	const bind=(name,role)=>{const d=ir.declarations.find(x=>x.id==="lean:ReviewedCallbacks."+name);assert.ok(d,name);const t=ir.types.find(x=>x.id===(role==="result"?d.result:d.parameters[0]).type.id);
		assert.equal(t.kind,"callback");return t.source.extensions["lean-lang.org/refinements"];};
	const fin=n=>({kind: "fin",bound: String(n)}),scaler=bind("scaler","result"),counter=bind("counter","result"),visit=bind("visit","parameter");
	assert.deepEqual([scaler,counter,visit],[{parameters: [fin(10)],result: null},{parameters: [null],result: fin(10)},{parameters: [fin(5)],result: null}]);
	assert.ok(!ir.declarations.some(d=>d.id==="lean:ReviewedCallbacks.three"));return {scaler,counter,visit};
}
/**
 * Read the selected managed callback project and downstream callers.
 *
 * @param cwd - Working directory of the source checkout.
 * @param kind - Checked callback family under review.
 * @param delivery - Callback delivery mode selected for the build.
 * @param repair - Select the repaired product instead of the original control.
 */
export async function managedCallbackFinInputs(cwd,kind="fin",delivery="managed",repair=false)
{
	assert.ok(["managed","wit","perl"].includes(delivery));assert.ok(Object.hasOwn(managedRefinements,kind));
	if(repair)assert.equal(delivery,"managed");const product=repair?workshopPackageProduct:corpusCandidate;
	const perl=delivery==="perl",spec={...managedRefinements[kind]},sub=kind==="subtype",wit=delivery==="wit",fixture="tests/fixtures/onboarding/"+spec.fixture;
	if(perl)
	{spec.test="tests/callback-"+kind+"-perl-installed.test.mjs";spec.title=sub?"ordinary and reviewed callback Subtypes run on every prepared Perl ABI":"ordinary and reviewed callback Fin packages run on every prepared Perl ABI";}
	const coords=wit?{"wit-wasi": sub?"callback-subtypes":"reviewed-callbacks"}:coordinates(spec);
	const callers=perl?{perl: "tests/fixtures/callback-"+kind+"-consumers/perl.pl"}:wit?{"wit-wasi": "tests/fixtures/callback-"+kind+"-consumers/wit-wasi.c"}:Object.fromEntries(finHosts.map((h,i)=>[h,"tests/fixtures/callback-"+kind+"-consumers/"+h+"."+["cs","java","kt","php"][i]]));
	const git=(...a)=>execFileSync("git",a,{cwd}),load=p=>import(pathToFileURL(join(cwd,p))),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
	const inputs={},paths=git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n");
	assert.deepEqual(paths.map(p=>p.slice(fixture.length+1)),["LICENSE",spec.module+".lean","lakefile.toml","lean-toolchain","package.json"].sort());
	const helpers=perl?["callback-"+kind+"-fixture",...sub?["callback-subtype-native-ci"]:["reviewed-callback-fin-fixture","callback-fin-perl-ci"],"callback-"+kind+"-retained-packages","copied-fixture-install","perl-graph-probes","checked-record-perl-install"]:["callback-"+kind+"-fixture",...sub?["callback-subtype-native-ci"]:["reviewed-callback-fin-fixture"],"callback-"+kind+"-remaining-ci","callback-"+kind+"-retained-packages","copied-fixture-install",...wit?["callback-subtype-wit-install"]:["callback-subtype-jvm-install","dotnet-copied-install","fin-container-edge-php-closure","type-corpus-jvm-tools"]];
	if(repair)helpers.push("pkg-config-arguments");
	for(const p of [...paths,...Object.values(callers),spec.test,...helpers.map(k=>"tests/helpers/"+k+".mjs"),...perl?["src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","scripts/build-perl-toolchains.mjs"]:[]])
	{
		const raw=git("show",product+":"+p);assert.deepEqual(raw,await readFile(join(cwd,p)));inputs[p]=sha256(raw);
	}
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),fixtureTools=await load("tests/helpers/callback-"+kind+"-fixture.mjs"),config=fixtureTools["callback"+spec.label+"Configuration"];
	let review;if(sub)
	{
		const raw=git("show",product+":"+reviewPath);inputs[reviewPath]=sha256(raw);review=independentSubtypeReview(raw);
	}else review=fixtureTools.callbackFinReviewedIr();
	const checkContract=sub?managedCallbackSubtypeContract:managedCallbackFinContract,contract=checkContract(review),authors={},temp=await mkdtemp(join(tmpdir(),"lb-checked-callback-author-"));
	try
	{for(const route of finRoutes)
	{
		const targets=perl?{cpan: {module: "LeanBridge::"+spec.module,version: "1.000"}}:Object.fromEntries(Object.entries(coords).map(([id,name])=>[id,{name,version: "1.0.0"}]));
		const dir=join(temp,route),cfg={...config(route),targets};
		await cp(join(cwd,fixture),dir,{recursive: true});await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		if(route==="reviewed")await writeFile(join(dir,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		authors[route]={tree: (await inspectLeanProject(dir)).sourceTreeSha256,configuration: hash(cfg),review: route==="reviewed"?hash(review):null,source: inputs[fixture+"/"+spec.module+".lean"]};
	}}finally
	{await rm(temp,{recursive: true});}
	assert.notEqual(authors.ordinary.tree,authors.reviewed.tree);
	const source={authors,contract,inputs,callers: Object.fromEntries(Object.entries(callers).map(([h,k])=>[h,inputs[k]])),clean,load,spec,review,checkContract};
	if(repair)repairedManagedRefinementInputs(kind,source);return source;
}

/**
 * Verify one managed callback release against its source project.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param report - Recorded installation results.
 * @param source - Original source or archive input.
 */
export async function checkManagedCallbackFinRoute(dir,route,report,source)
{
	const spec=source.spec,coords=coordinates(spec);
	const {receipt,result}=await (await source.load("src/release/package-set-receipt.mjs")).readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	const author=source.authors[route],obs=report.reports.filter(r=>r.route===route);assert.deepEqual(obs.map(r=>r.profile),finHosts);
	assert.equal(receipt.source.treeSha256,author.tree);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(coords).sort());
	assert.equal(result.archives,4);assert.equal(receipt.profiles.length,1);const [profile]=receipt.profiles;assert.equal(profile.id,"native-library-v1");
	for(const r of obs)assert.deepEqual([r.receiptSha256,r.bindingIrSha256,r.consumerSha256,r.checks],[result.receiptSha256,profile.bindingIrSha256,source.callers[r.profile],spec.checks]);
	const packs={};for(const pkg of receipt.packages)
	{
		const {target}=pkg,jvm=target==="maven",php=target==="php-native",prefix=jvm?"META-INF/lean-bridge/":"lean-bridge/";
		assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.runtimeIdentity,pkg.ecosystem],[coords[target],"1.0.0","component",profile.id,"embedded",profile.runtimeIdentity,php?"composer":target]);
		const ar=pkg.artifacts.find(a=>a.path.endsWith(jvm?".jar":php?".zip":".nupkg"));assert.ok(ar);
		const bytes=await readFile(join(dir,ar.path));assert.deepEqual([bytes.length,sha256(bytes)],[ar.bytes,ar.sha256]);const members=readClosedPackageZip(bytes);
		const get=k=>{const v=members.get(k);assert.ok(v,k);return v;},inner=get(prefix+"package-receipt.json"),m=JSON.parse(inner),modelRaw=get(prefix+"component/model.json"),model=JSON.parse(modelRaw);
		assert.deepEqual([...members.keys()].sort(),[...Object.keys(m.files),prefix+"package-receipt.json"].sort());
		for(const [f,v] of Object.entries(m.files))
		{const b=get(f);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)},f);}
		assert.deepEqual([m.name,m.version,m.runtimeIdentity,m.kind,m.bindingIrSha256,m.glibcMinimumVersion],[pkg.name,pkg.version,profile.runtimeIdentity,"lean-bridge-ordinary-"+(php?"php":target)+"-package",profile.bindingIrSha256,"2.38"]);
		assert.equal(sha256(get(prefix+"runtime.json")),profile.runtimeIdentity);assert.deepEqual(m.sourceIdentity,model.sourceIdentity);
		const id=model.sourceIdentity;assert.deepEqual([id.sourceTreeSha256,sha256(id.exportConfigurationSource),id.reviewedBindingIr?sha256(id.reviewedBindingIr.source):null],[author.tree,author.configuration,author.review]);
		assert.deepEqual(id.modules.filter(x=>x.module===spec.module).map(x=>x.source.sha256),[author.source]);
		assert.deepEqual(JSON.parse(get(prefix+"component/binding-ir.json")),model.bindingIr);assert.deepEqual(source.checkContract(model.bindingIr),source.contract);
		if(spec.label==="Fin")assert.deepEqual(languageFinContract(model.bindingIr),languageFinContract(source.review),"Installed nominal Fin field or callback ownership differs from review");
		const native=JSON.parse(get(prefix+"component/native-component.json")),libs=php?"native/linux-x64/":jvm?prefix+"native/linux-x64/":"runtimes/linux-x64/native/";
		const so=get(libs+native.library);assert.deepEqual(so.subarray(0,4),Buffer.from([127,69,76,70]));assert.equal(sha256(so),native.nativeLibrary.sha256);
		const p={artifacts: pkg.artifacts,model: sha256(modelRaw),component: sha256(so),manifest: sha256(inner),fileSet: hash([...members.keys()].sort())};
		if(jvm)
		{
			assert.deepEqual(get("META-INF/maven/org.leanbridge/"+spec.artifact+"/pom.xml"),await readFile(join(dir,pkg.artifacts.find(a=>a.path.endsWith(".pom")).path)));
			for(const r of obs.filter(r=>["java","kotlin"].includes(r.profile)))assert.equal(r.componentSha256,ar.sha256);
			assert.equal(obs[1].dependencyClosureSha256,obs[2].dependencyClosureSha256);
		}else if(php)
		{assert.equal(obs[3].packageFileSetSha256,p.fileSet);p.api=sha256(get("src/Api.php"));}
		else
		{p.api=sha256(get("lib/net8.0/"+spec.assembly+".dll"));assert.equal(obs[0].installedAssemblySha256,p.api);}
		packs[target]=p;
	}
	for(const k of ["component","model"])assert.equal(new Set(Object.values(packs).map(p=>p[k])).size,1);
	return {route,tree: author.tree,receipt: result.receiptSha256,binding: profile.bindingIrSha256,runtime: profile.runtimeIdentity,packs};
}
