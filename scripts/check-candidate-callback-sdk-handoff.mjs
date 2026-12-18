/** @file Replay one packaging repair using its own pinned receipt and the original Hosted caller. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {basename,join,resolve} from "node:path";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {callbackBytes,callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {callbackMovePins,callbackSdkFailures} from "./lib/candidate-callback-sdk-verdict.mjs";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";

const [suite,route,zip,input,pin,output,...extra]=process.argv.slice(2);
assert.ok(Object.hasOwn(callbackMovePins,suite)&&["ordinary-source","reviewed-ir"].includes(route)&&output&&!extra.length,
	"Expected suite, author route, original caller ZIP or --repo-caller, release handoff, trusted receipt SHA-256 and new output");
assert.match(pin,/^[a-f0-9]{64}$/u);
const root=await realpath(input),receiptPath=join(root,"package-set-receipt.json");
assert.equal(await deploymentFileHash(receiptPath),pin,"Supplied package-set receipt is not the trusted release");
const {receipt}=await readVerifiedPackageSetReceipt({receiptPath});
const source=await readFile(new URL("../docs/evidence/candidate-226b7fe8/c-family-"+suite+".json",import.meta.url));
assert.equal(callbackBytes(source),callbackMovePins[suite]);
const old=JSON.parse(source),r=old.rows.find(x=>x.path===route);
let caller;
if(zip==="--repo-caller")caller=await (await import("./lib/candidate-callback-sdk-caller.mjs")).checkoutCallbackCaller(suite);
else
{
	assert.equal("sha256:"+await deploymentFileHash(zip),old.hosted.digest);
	caller=execFileSync("/usr/bin/unzip",["-p",resolve(zip),"first/"+route+"/"+r.profile+"-caller."+r.profile]);
}
assert.equal(callbackBytes(caller),r.caller,"Caller must match the original archived program byte-for-byte");
assert.deepEqual([receipt.source.treeSha256,receipt.packages.length],[r.sourceTree,1],"A packaging-only comparison must retain this author's source tree");
const [pkg]=receipt.packages,[artifact]=pkg.artifacts;
assert.deepEqual([pkg.target,pkg.profile,pkg.artifacts.length,artifact.path],[r.profile,"native-library-v1",1,r.archive.path]);
assert.deepEqual(receipt.profiles,[{bindingIrSha256: r.binding,id: pkg.profile,runtimeIdentity: pkg.runtimeIdentity}]);
const archive=await readFile(join(root,artifact.path));
const members=readClosedPackageTarGz(archive,{root: basename(artifact.path,".tar.gz")});
const raw=members.get("lean-bridge-package.json"),m=JSON.parse(raw),header=suite.endsWith("structured-callables")?"structured":"callables";
assert.deepEqual([...members.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
assert.equal(callbackBytes(members.get("include/"+header+(r.profile==="cpp"?".hpp":".h"))),r.header,"Public callback header changed");
assert.deepEqual([m.name,m.runtimeIdentity,m.bindingIrSha256,m.glibcMinimumVersion],[pkg.name,pkg.runtimeIdentity,r.binding,"2.38"]);
const next={...r,archive: artifact,receipt: pin,manifest: callbackBytes(raw),runtime: pkg.runtimeIdentity};members.clear();
const trial=await callbackSdkMove(next,archive,caller),failed=callbackSdkFailures(trial,next,suite);
const report={scope: "local-callback-sdk-handoff",suite,route,caller: r.caller,packageSet: pin,trial,failed,status: failed.length?"blocked":"passed"};
await writeFile(resolve(output),JSON.stringify(report,null,2)+"\n",{flag: "wx"});
console.log(suite+" "+route+": "+report.status+" ("+failed.length+" failed stages)");
if(failed.length)process.exitCode=2;
