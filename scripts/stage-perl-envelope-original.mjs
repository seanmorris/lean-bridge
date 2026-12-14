/** @file Authenticate both original recursive Envelope builds and all ABI traces; retain exact CPAN pairs and complete actual compiler metadata. */
import assert from "node:assert/strict";
import {copyFile,link,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as product} from "./lib/candidate-npm-corpus.mjs";
import {configurePerlEnvelope,perlEnvelopeInputs,perlEnvelopePins,perlEnvelopeTargets} from "./lib/candidate-perl-envelope.mjs";
import {openPerlEnvelopeOriginals,perlEnvelopeOrigin,perlEnvelopeSpec} from "./lib/candidate-perl-envelope-replay.mjs";
import {verifyPerlEnvelopeReceipt,envelopeOriginAuthority,perlEnvelopeProducerAuthority} from "./lib/candidate-perl-envelope-receipt.mjs";
import {envelopeReinstallReceipt} from "./lib/candidate-perl-envelope-origin.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {checkGeneratedPerlSources} from "./lib/candidate-perl-signature-replay.mjs";
import {generatePerlBindingPackage} from "../src/backends/perl/generate.mjs";
const [checkout,accepted,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const hash=v=>sha256(canonicalJson(v)),inputs=await perlEnvelopeInputs(cwd),raw=await readFile(accepted),old=JSON.parse(raw),out=resolve(destination),origin=fetchCandidateTrialOrigin(perlEnvelopeSpec,perlEnvelopeOrigin);assert.equal(sha256(raw),envelopeReinstallReceipt);assert.equal(raw.toString(),canonicalJson(old));assert.deepEqual(verifyPerlEnvelopeReceipt(old),["ordinary-source","reviewed-ir"].map(r=>"perl/recursive/"+r+"/field"));assert.equal(hash(inputs.sources),perlEnvelopePins.sources);assert.equal(hash(inputs.review),perlEnvelopePins.review);assert.equal(envelopeOriginAuthority(origin),perlEnvelopeProducerAuthority);assert.deepEqual([origin.hosted,origin.log,origin.comparison],[old.hosted,old.log,old.comparison]);await mkdir(out);await mkdir(join(out,"pool"));const pool=new Set(),records={},groups={},read=async p=>JSON.parse(await readFile(p)),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");
for(const route of perlEnvelopeSpec.groups)
{
	const temporary=await mkdtemp(join(tmpdir(),"lb-perl-envelope-reference-"));try
	{
		const project=join(temporary,"author"),configuration=await configurePerlEnvelope(cwd,project,route,inputs.review);assert.equal((await inspectLeanProject(project)).sourceTreeSha256,perlEnvelopePins.trees[route]);await rm(project,{recursive: true});const a=origin.uploads[route];assert.deepEqual({id: a.id,bytes: a.size_in_bytes,digest: a.digest},old.records[route].upload);records[route]=await withBoundedCandidateArchive(a,null,256,async root=>{
			const actual=await openPerlEnvelopeOriginals(route,root,origin,inputs,configuration),ref=old.records[route];for(const key of ["group","release","packages","originals"])assert.deepEqual(actual[key],ref[key]);const model=await read(join(root,"first/model.json"));assert.equal(hash(model),ref.release.model);assert.equal(model.sourceIdentity.lakeDependencies,undefined,"Preserve the actual original lock-absent invocation");let component;for(const p of actual.receipt.packages)await verifiedPerlDistribution(join(root,"handoff"),p,perlEnvelopeTargets.cpan.module,(files,m)=>{
				if(p.role!=="component")return;component=JSON.parse(files.get("native-component.json"));assert.deepEqual(JSON.parse(files.get("model.json")),model);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.equal(component.modelSha256,ref.release.model);assert.equal(component.bindingIrSha256,ref.release.binding);checkGeneratedPerlSources(files,m,model,component,p.version,actual.receipt.packages.find(p=>p.role==="runtime").version,generatePerlBindingPackage);
			});const data={model,component,configuration,receipt: actual.receipt,review: inputs.review},folder=join(out,route),handoff=join(folder,"handoff");await mkdir(join(handoff,"archives"),{recursive: true});for(const name of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(root,"handoff",name),join(handoff,name));for(const p of actual.receipt.packages)for(const a of p.artifacts)
			{
				const file=join(out,"pool",a.sha256+".tar.gz");if(!pool.has(a.sha256))
				{await link(join(root,"handoff",a.path),file);pool.add(a.sha256);}assert.equal(sha256(await readFile(file)),a.sha256);await link(file,join(handoff,a.path));
			}await writeFile(join(folder,"data.json"),canonicalJson(data),{flag: "wx"});groups[route]=hash(actual.group);return {original: ref,data};
		});console.log("Authenticated original recursive Envelope "+route+", both clean builds and all original ABI/mode traces");
	}finally
	{await rm(temporary,{recursive: true});}
}
assert.equal(hash(groups),origin.comparison);const result={schemaVersion: 1,product,acceptance: sha256(raw),provenance: {hosted: origin.hosted,log: origin.log,comparison: origin.comparison,uploads: Object.fromEntries(Object.entries(origin.uploads).map(([r,a])=>[r,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}]))},sources: inputs.sources,review: hash(inputs.review),records};await writeFile(join(out,"origin.json"),canonicalJson(result),{flag: "wx"});await writeFile(join(out,"api.binding-ir.json"),canonicalJson(inputs.review),{flag: "wx"});for(const route of perlEnvelopeSpec.groups)for(const [name,bytes]of [["consumer.pl",inputs.client.perl],["fixture.pl",inputs.setup],["boundary.pl",inputs.bounds.perl]])await writeFile(join(out,route,name),bytes,{flag: "wx"});console.log("Retained authenticated original Perl recursive Envelope releases "+hash(result));
