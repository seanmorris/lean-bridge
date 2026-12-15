/** @file Resolve the component by name and exercise its constructor through each ecosystem's real installed API. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {checkSubtypePair,directOutput,parseSubtypeResult,subtypeHosts} from "./lib/candidate-direct-subtype.mjs";
import {originalDirectSubtype,subtypeHistoryPin} from "./lib/repaired-direct-subtype-inputs.mjs";
import {namedCheckedCargo} from "./lib/successor-portable-checked-cargo.mjs";
import {languageProofRustImage,runLanguageProofRust} from "./lib/language-proof-rust-runtime.mjs";
import {signatureImage} from "./lib/repaired-signature-applications.mjs";
import {runNamedNullNuget} from "./lib/successor-managed-null-nuget.mjs";
import {strictFinPhp} from "./lib/candidate-php-direct-fin.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";
import {composerSignatureImage} from "./lib/stock-composer-signature-callers.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [stage,profile,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length&&Object.hasOwn(subtypeHosts,profile));
const root=await realpath(stage),raw=await readFile(join(root,"stage.json")),s=JSON.parse(raw),old=await originalDirectSubtype();
assert.deepEqual([s.scope,s.source,raw.toString()],["direct-subtype-stock-handoffs",subtypeHistoryPin,canonicalJson(s)]);
assert.ok([corpusCandidate,workshopPackageProduct].includes(s.product));assert.equal(s.builds===null,s.product===corpusCandidate);
const rows=[],spec=subtypeHosts[profile],repo=fileURLToPath(new URL("../",import.meta.url)),env=process.env;
for(const route of ["ordinary-source","reviewed-ir"])
{
	const dir=join(root,route),handoff=join(dir,"handoff"),expected=old.records[route],from=s.routes[route];
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual([from.receipt,result.receiptSha256,from.tree,from.archives],[expected.release.receipt,expected.release.receipt,expected.release.sourceTree,expected.release.archives]);
	const ps=receipt.packages.filter(p=>p.target===spec.target);assert.equal(ps.length,1);const [p]=ps,[a]=p.artifacts,file=join(handoff,a.path);
	assert.deepEqual(p.artifacts,expected.release.archives[spec.target]);assert.equal(p.role,"component");assert.equal(p.runtimeDelivery,"embedded");
	const paths=[spec.caller,spec.boundary].map(n=>join(dir,profile,n)),[source,bounds]=await Promise.all(paths.map(f=>readFile(f)));
	const sources=[sha256(source),sha256(bounds)];assert.deepEqual(sources,from.programs[profile]);const facts=expected.packages[spec.target];let app;
	if(profile==="dotnet")
	{
		const applications=[];for(const [i,code] of [source,bounds].entries())
		{
			const caller=i?"boundary":"original",obs=expected.originals.first[profile].observations[i];
			const trace=await runNamedNullNuget({load: p=>import(new URL("../"+p,import.meta.url)),file,archive: a.sha256,caller: code,command: await realpath(env.LEAN_BRIDGE_DOTNET),runtimeImage: signatureImage,isolated: true},"direct-subtype-"+caller);
			assert.deepEqual([trace.first,trace.relocated,trace.caller,trace.api,trace.receipt],[obs.original,obs.relocated,obs.source,facts.api["lib/net8.0/LeanBridge.Structuralsubtypes.dll"],facts.manifest]);applications.push(trace);
		}app={image: signatureImage,applications};
	}else if(profile==="php-native")
	{
		assert.equal(env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE,composerSignatureImage);
		const f=facts.composer,picked=Object.entries(f.libs).filter(([n])=>/^native\/linux-x64\/libcomponent_[a-f0-9]{20}\.so$/u.test(n));assert.equal(picked.length,1);
		const applications=[];for(const [i,code] of [source,bounds].entries())
		{
			const strict=strictFinPhp(code),previous=expected.originals.first[profile].observations[i],tools=expected.group.tools.php;
			assert.deepEqual([sha256(code),sha256(strict)],[previous.source,previous.strict]);
			const t=await reinstallComposer({archive: a,facts: {inner: f.manifest,api: f.api,component: picked[0][1].sha256,sources: {weak: sha256(code),strict: sha256(strict)}}},file,
				{callers: {weak: code,strict}},{version: tools.version,packageReceipt: p},"direct-subtype-"+(i?"boundary":"original"));
			assert.deepEqual([t.phpSha256,t.composerSha256],[tools.php,tools.composer]);
			for(const [phase,ref] of [["installed","cold"],["relocated","relocated"]])for(const mode of ["strict","weak"])assert.equal(t.observations[phase][mode].stdout,previous[ref][mode]);applications.push(t);
		}app={image: composerSignatureImage,applications};
	}else if(profile==="rust")
	{
		const rust=await realpath(env.LEAN_BRIDGE_RUSTC),cargo=await realpath(env.LEAN_BRIDGE_CARGO),version=p=>execFileSync(p,["--version"],{encoding: "utf8"}).trim();
		assert.deepEqual([version(rust),version(cargo)],[old.freshTools.rustc,old.freshTools.cargo]);const record=expected.release.contract.vendor;
		const temp=await mkdtemp(join(tmpdir(),"lb-subtype-cargo-"));try
		{
			const v=await namedCheckedCargo({
				root: temp
				, handoff
				, pkg: p
				, source
				, bounds
				, env: {LEAN_BRIDGE_RUSTC: rust,LEAN_BRIDGE_CARGO: cargo}
				, deps: {record,path: join(dir,"vendor",record.archive)}
				, runInstalled: runLanguageProofRust
				, check: (one,two)=>{assert.deepEqual([one.stderr,two.stderr],["",""]);parseSubtypeResult(one.stdout);assert.equal(two.stdout,directOutput);return [one.stdout,two.stdout];}});
			assert.deepEqual(v.observations,expected.originals.first.rust.observations);assert.deepEqual([v.inner,v.registry],[facts.inner,facts.vendor.archive]);app={image: languageProofRustImage,rustc: version(rust),cargo: version(cargo),witness: v};
		}finally
		{await rm(temp,{recursive: true});}
	}else
	{
		const worker=join(repo,"scripts/reinstall-direct-subtype-ruby.mjs"),ruby=await realpath(env.LEAN_BRIDGE_RUBY),prefix=dirname(dirname(ruby));
		// This MRI's RubyGems reads YAML specifications via psych.so. Supply its stock libyaml;
		// no Lean, GMP or component library comes from the host.
		const yaml="/usr/lib/x86_64-linux-gnu/libyaml-0.so.2",yamlPin="8ec1a697056e210011fb1a78dcaad321e2c42ba83154343df56bba1be92371c7";
		assert.equal(await realpath(yaml),yaml+".0.9");assert.equal(sha256(await readFile(yaml)),yamlPin);
		const t=runOfflineLinuxConsumer(worker,[ruby,file,a.sha256,...paths],[...cpanConsumerModules(repo,[worker]),prefix,yaml,yaml+".0.9",file,...paths],signatureImage,512);
		assert.equal(t.rubyGemsLibyaml,yamlPin);
		assert.deepEqual([t.version,t.sources,t.archive,t.inner],[expected.group.tools.ruby,sources,a.sha256,facts.inner]);
		const obs=expected.originals.first.ruby.observations;assert.deepEqual(t.runs,obs.map(o=>o.outputs));checkSubtypePair([0,1].map(i=>t.runs.map(r=>r[i])));app={image: signatureImage,witness: t};
	}
	rows.push({route,receipt: result.receiptSha256,archive: a,sources,app});console.log("Restored and relocated",profile,route,s.product.slice(0,8));
}
const compact=canonicalJson({scope: "stock-direct-subtype-applications",product: s.product,stage: sha256(raw),profile,rows});
await writeFile(out,compact,{flag: "wx"});console.log("Verified both public applications:",sha256(compact));
