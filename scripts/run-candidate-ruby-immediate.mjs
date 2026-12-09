/** Build the two Dials author selections twice; retain the exact installed gem from every build. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dialsInputs,dialsSites,dialsRoutes,dialsOrdinaryRubyTree} from "./lib/candidate-dials.mjs";
import {installDials} from "./lib/candidate-ruby-immediate-install.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const cwd=await realpath(checkout),inputs=await dialsInputs(cwd),sources=inputs.sources;
const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),hash=x=>sha256(canonicalJson(x)),save=(p,obj)=>writeFile(p,canonicalJson(obj),{flag:"wx"});
assert.equal(hash(sources),"7df7364557063066922db1fac28813f4d93c15082a4e438da5b51638f21dfa28");
const tmp=await mkdtemp(join(tmpdir(),"lb-dials-"));
try{
	if(dest==="--preflight"){
		const d=join(tmp,"ordinary");await inputs.configure(d,"ordinary-source");
		assert.equal((await inspectLeanProject(d)).sourceTreeSha256,dialsOrdinaryRubyTree);
		console.log("Verified Dials inputs "+hash(sources)+" and Ruby author tree "+dialsOrdinaryRubyTree);
	}else{
		assert.equal(process.env.LEAN_BRIDGE_CACHE,"off");const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
		const out=resolve(dest);assert.ok(relative(cwd,out).startsWith("../")&&relative(out,cwd).startsWith("../"));await mkdir(out);
		const {buildCanonicalProject}=await inputs.load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await inputs.load("tests/helpers/package-set.mjs");
		const ruby=await realpath(process.env.LEAN_BRIDGE_RUBY),results={};let acceptedReview;
		for(const route of dialsRoutes){
			const archiveRoot=join(out,route);await mkdir(archiveRoot);const trials=[];
			for(const pass of ["first","second"]){
				const work=await mkdtemp(join(tmp,"build-")),source=join(work,"source"),output=join(work,"output");
				const evidence=join(archiveRoot,pass);await mkdir(evidence);
				const reviewed=route==="reviewed-ir",cfg=await inputs.configure(source,route,reviewed?acceptedReview:undefined),tree=(await inspectLeanProject(source)).sourceTreeSha256;
				if(reviewed)assert.notEqual(tree,dialsOrdinaryRubyTree);else assert.equal(tree,dialsOrdinaryRubyTree);
				console.log("Starting independent Ruby Dials "+route+" "+pass);
				await buildCanonicalProject({projectRoot:source,targets:["rubygems"],outputRoot:output});
				const {receipt,receiptSha256}=await retainPackageSetEvidence(output,join(evidence,"handoff"));
				assert.equal(receipt.source.treeSha256,tree);assert.equal(receipt.packages.length,1);
				const [pkg]=receipt.packages;assert.deepEqual([pkg.name,pkg.target,pkg.profile,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],["dials","rubygems","native-ruby-io-v1","embedded",[],1]);
				for(const n of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(output,n),join(evidence,n));
				const irBytes=await readFile(join(evidence,"binding-ir.json")),evBytes=await readFile(join(evidence,"host-export-evidence.json")),ir=JSON.parse(irBytes),ev=JSON.parse(evBytes);
				const sites=dialsSites(ir);assert.equal(irBytes.toString(),canonicalJson(ir));assert.equal(evBytes.toString(),canonicalJson(ev));
				assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators],[true,[],[]]);
				assert.deepEqual([ev.sourceTreeSha256,ev.reviewedSourceSha256],[tree,reviewed?hash(acceptedReview):null]);
				if(acceptedReview)assert.deepEqual(ir,acceptedReview);else acceptedReview=ir;
				await save(join(evidence,"lean-bridge.exports.json"),cfg);
				if(reviewed)await copyFile(join(source,"dials.binding-ir.json"),join(evidence,"dials.binding-ir.json"));
				await rm(work,{recursive:true});const [a]=pkg.artifacts;
				const install=await installDials(ruby,a,join(evidence,"handoff",a.path),inputs,irBytes,evBytes);
				const semantic={tree,receipt:receiptSha256,ir:hash(ir),elaboration:hash(ev),package:pkg,sites,install};
				const trial={candidate:corpusCandidate,verifier,route,pass,sources,semantic};
				await save(join(evidence,"trial.json"),trial);trials.push({original:hash(trial),semantic:hash(semantic)});
				console.log("Installed independent Ruby Dials "+route+" "+pass+" "+hash(semantic));
			}
			assert.equal(trials[0].semantic,trials[1].semantic);assert.notEqual(trials[0].original,trials[1].original);
			const g={candidate:corpusCandidate,verifier,route,trials,sources};await save(join(archiveRoot,"group.json"),g);results[route]=hash(g);
		}
		assert.notEqual(results[dialsRoutes[0]],results[dialsRoutes[1]]);console.log("Verified installed Ruby Dials groups: "+hash(results));
	}
}finally{await rm(tmp,{recursive:true,force:true});}
