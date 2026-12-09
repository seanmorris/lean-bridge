/** Verify the bytes supplied to CPAN consumers, generated public bindings and traced offline installs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {assertTrialNames} from "./candidate-trial-handoff.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {checkPerlTrialRecords} from "./candidate-perl-direct-fin-replay.mjs";
import {perlFinArchives} from "./candidate-perl-direct-fin.mjs";
import {perlSignatureSpec,perlSignaturePins,perlSignatureObserved} from "./candidate-perl-signatures.mjs";
import {replaySignatureRoute} from "./candidate-serial-signature-replay.mjs";
import {fetchSignatureOrigin} from "./candidate-serial-signature-origin.mjs";
const hash=x=>sha256(canonicalJson(x)),host="perl";
export const perlSignatureProducer={run:48303958429,job:148303338891,verifier:"c1e3208234ca3012ee8ae1c30397b99b3e576771",tag:"ci/vo1224-perl-signatures/"};
const spec={
	workflow:"candidate-perl-signatures.yml",jobName:"Install CPAN signature releases on four Perl ABIs",label:"CPAN",uploadPrefix:"perl-signature-",maxMiB:240,
	setup:["Check out the verifier","Check out the immutable candidate","Check immutable inputs and install pinned Lean","Restore the four CPAN interpreters at their original absolute prefix","Verify or build four version and threading combinations"],
	runStep:id=>"Install and run "+id+" CPAN callers",uploadStep:(id,r)=>"Retain "+id+" "+r+" CPAN packages and both installations"
};
export const fetchPerlSignatureOrigin=id=>fetchSignatureOrigin(id,perlSignatureProducer,spec);
/** Recreate the exact generated public module, XS and binding manifest, including installed version checks. */
export function checkGeneratedPerlSources(files,m,model,native,version,runtimeVersion,generatePerlBindingPackage){
	const generated=generatePerlBindingPackage(model,{...native,runtimeIdentity:m.runtimeIdentity});
	for(const [path,raw] of Object.entries(generated)){
		const value=path.endsWith(".pm")?raw.replace("our $VERSION = '0.001';","our $VERSION = '"+version+"';")
			.replace("use LeanBridge::Runtime;","use LeanBridge::Runtime;\ndie \"Incompatible shared Lean runtime package version\\n\" unless $LeanBridge::Runtime::VERSION eq '"+runtimeVersion+"';"):raw;
		assert.equal(files.get(path).toString(),value,path);
	}
}
export async function replayPerlSignatureRoute(root,id,route,verifier,origin,inputs){
	const s=perlSignatureSpec(id),{generatePerlBindingPackage}=await inputs.load("src/backends/perl/generate.mjs");
	const {checkOptionalParameterNativeComponentRecords,optionalParameterNativeRecordNames:names}=await inputs.load("tests/helpers/optional-parameter-packages.mjs");
	return replaySignatureRoute(root,id,route,verifier,origin,inputs,{host,pins:perlSignaturePins[id],settings:s.settings,archives:perlFinArchives,
		tools(tools){assert.deepEqual(Object.keys(tools.executables).sort(),perlProofConfigs);for(const v of Object.values(tools.executables))assert.match(v,/^[a-f0-9]{64}$/u);assert.equal(new Set(Object.values(tools.executables)).size,4);},
		async defaults({dir}){await assertTrialNames(join(dir,"compiler"),names);return checkOptionalParameterNativeComponentRecords(n=>readFile(join(dir,"compiler",n)),"");},
		async packages({handoff,receipt,model,bytes,release,group}){
			assert.deepEqual([model.profile,model.moduleName],["native-library-v1",s.module]);
			const opened={},packages={},runtime=receipt.packages.find(p=>p.role==="runtime");
			assert.equal(runtime.name,"LeanBridge-Runtime");assert.match(runtime.version,/^0\.002\d{78}1$/u);
			for(const pkg of receipt.packages){
				const component=pkg.role==="component",fact={};
				if(component)assert.deepEqual([pkg.name,pkg.version],[s.module.replaceAll("::","-"),"1.000"]);
				assert.equal(pkg.ecosystem,"cpan");assert.equal(pkg.target,"cpan");
				assert.deepEqual(pkg.requires,component?[{ecosystem:"cpan",name:runtime.name,version:runtime.version}]:[]);
				const o=await verifiedPerlDistribution(handoff,pkg,s.module,(files,m)=>{
					if(!component)return;
					assert.deepEqual(files.get("model.json"),bytes);assert.deepEqual(JSON.parse(files.get("binding-ir.json")),model.bindingIr);
					const native=JSON.parse(files.get("native-component.json"));assert.deepEqual([native.modelSha256,native.bindingIrSha256,native.sourceIdentity],[release.model,release.binding,model.sourceIdentity]);
					checkGeneratedPerlSources(files,m,model,native,pkg.version,runtime.version,generatePerlBindingPackage);
					const path="lib/"+s.module.replaceAll("::","/")+".pm";fact.module=m.files[path];fact.xs=m.files[m.xs];fact.binding=m.files["binding-ir.json"];fact.native=m.files["native-component.json"];
					if(id==="defaults")for(const [key,path] of Object.entries({artifactsSha256:"artifacts.json",bindingIrFileSha256:"binding-ir.json",componentReceiptSha256:"native-component.json",generatedLeanSha256:"generated.lean",metadataSha256:"metadata.json",modelSha256:"model.json"}))assert.equal(release.contract[key],m.files[path]);
				});
				opened[pkg.role]=o;const m=o.manifest;assert.equal(m.runtimeVersion,runtime.version);
				packages[pkg.role]={...fact,archive:o.archive,manifest:hash(m),fileSet:hash(m.files),runtime:pkg.runtimeIdentity,bindingRuntime:m.runtimeIdentity,name:pkg.name,version:pkg.version,requires:pkg.requires,prebuilt:m.prebuilt.map(v=>({abi:v.abi,payload:m.files[v.path]}))};
			}
			for(const k of ["runtime","bindingRuntime"])assert.equal(packages.component[k],packages.runtime[k]);packages.interpreters=group.tools.executables;
			return {packages,check:async trial=>{
				const c=trial.clients.perl;assert.deepEqual([c.component,c.runtime],[packages.component.archive,packages.runtime.archive]);const obs=perlSignatureObserved(id,inputs,host,c);
				for(const i of c.installs)assert.equal(i.interpreter.executableSha256,packages.interpreters[i.configuration]);
				await checkPerlTrialRecords(trial,join(root,trial.pass),opened,sha256(inputs.client.perl));return obs;
			}};
		}
	});
}
