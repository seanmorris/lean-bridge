/** @file Reinstall a single exact worker pair in a clean glibc-compatible Perl application. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
import {workerMirrorUpstream} from "./lib/repaired-cpan-worker-mirror.mjs";
import {workerPerlFiles} from "./lib/candidate-perl-worker-contract.mjs";
const args=process.argv.slice(2),capture=args.at(-1)==="--inventory";if(capture)args.pop();
const [stage,dependencies,interpreters,configuration,mode,route,output,...extra]=args;
assert.ok(output&&!extra.length&&perlProofConfigs.includes(configuration)&&perlProofModes.includes(mode)&&["ordinary","reviewed"].includes(route));
const repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/reinstall-cpan-worker-host.mjs");
const [handoff,deps,bins]=await Promise.all([stage,dependencies,interpreters].map(p=>realpath(p)));
const source=await readFile(join(handoff,"source.json")),plan=JSON.parse(source);
const files=[...cpanConsumerModules(repo,[worker]),join(handoff,"source.json"),...workerPerlFiles.map(n=>join(handoff,n)),join(bins,configuration),"/usr/bin/cpanm","/usr/share/perl5"];
for(const key of [route,"peer","runtime"])
{
	const file=key+".tar.gz",p=join(handoff,file);assert.equal(sha256(await readFile(p)),plan.files[file]);files.push(p);
}
for(const [dist,hash] of Object.entries(workerMirrorUpstream))
{
	const p=join(deps,dist+".tar.gz");assert.equal(sha256(await readFile(p)),hash,dist);files.push(p);
}
const image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
const row=runOfflineCpanConsumer(worker,[handoff,deps,join(bins,configuration,"bin/perl"),configuration,mode,route,sha256(source),...capture?["--inventory"]:[]],files,image);
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-workers.json",import.meta.url));assert.equal(sha256(raw),"9a3c7a673d9ad72b1eef3e1cf76a8be566f981d74d7b0124997f6c085ecffd6e");
for(const [k,h] of Object.entries(JSON.parse(raw).tools[configuration].modules))assert.equal(row.cold.modules[k],h);
await writeFile(resolve(output),canonicalJson({image,...row}),{flag: "wx"});console.log([configuration,mode,route,plan.product].join(" "));
