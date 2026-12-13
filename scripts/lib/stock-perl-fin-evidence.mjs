/** Count a Perl callback result only when cpanm independently resolved its runtime and both XS modes executed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {checkPerlFinRepair} from "./repaired-perl-fin-builds.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {finInstallMatches} from "./successor-perl-fin-install.mjs";
import {verifiedPerlFinPositions} from "./successor-perl-fin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
export const stockPerlFinControlPin="3472bf8c25eb4043e1eb81870004714225ce2272393fec181040c4819470419b";
export function checkStockPerlFin(old,producer,r){
	const ids=verifiedPerlFinPositions(old);
	if(producer.product===workshopPackageProduct){
		assert.deepEqual([producer.scope,producer.verifier,producer.report.revision,producer.hosted.run,producer.hosted.job,producer.hosted.attempt],["repaired-installed-perl-fin-replies",
			"3eef1d662db09995c447a7e04da87724d962064f",workshopPackageProduct,49081983578,150978851552,1]);
		assert.equal(hash(producer.report),producer.reportSha);checkPerlFinRepair(old,producer.report);assert.deepEqual(producer.positions,ids);
	}else assert.deepEqual(producer,old);
	assert.deepEqual([r.scope,r.image,r.product,r.producer,r.hosted],["stock-installed-cpan-optional-fin-replies",perlOwnerAppImage,producer.product,hash(producer),producer.hosted]);
	assert.deepEqual(r.groups.map(g=>g.route),["ordinary","reviewed"]);const interpreters={};
	for(const {route,receipt,packages,runs} of r.groups){
		const ref=producer.report.producer.passes.first[route];assert.equal(receipt,ref.receipt);
		assert.deepEqual(packages.map(p=>p.role),["component","runtime"]);const [component,runtime]=packages;
		assert.deepEqual([component.name,component.version,runtime.name,component.requires,runtime.requires],["LeanBridge-FinReplies","0.001","LeanBridge-Runtime",[{name:runtime.name,version:runtime.version,ecosystem:"cpan"}],[]]);
		for(const p of packages){
			assert.deepEqual([p.ecosystem,p.target,p.profile,p.artifacts.length,p.artifacts[0].sha256],["cpan","cpan","native-library-v1",1,ref.archives[p.role]]);
			assert.equal(p.artifacts[0].path,"archives/"+p.name+"-"+p.version+".tar.gz");
		}assert.equal(component.runtimeIdentity,runtime.runtimeIdentity);
		assert.deepEqual(runs.map(p=>p.abi),perlProofConfigs);
		for(const {abi,tools,calls} of runs){
			assert.deepEqual(tools,cpanResolverToolPins);assert.deepEqual(calls.map(c=>c.row.mode),perlProofModes);
			for(const {row,resolution} of calls){
				finInstallMatches(producer,route,abi,row.mode,row);checkCpanResolution(resolution,packages,"LeanBridge::FinReplies",tools);
				assert.equal(hash(resolution),row.resolution);assert.deepEqual(Object.keys(row.traces).sort(),["component","runtime"]);hex(row.files);
				for(const t of Object.values(row.traces)){hex(t.receipt);hex(t.trace);}
				if(interpreters[abi])assert.deepEqual(interpreters[abi],row.interpreter);else interpreters[abi]=row.interpreter;
			}
		}
	}
	assert.equal(new Set(Object.values(interpreters).map(v=>v.executableSha256)).size,4);return ids;
}
