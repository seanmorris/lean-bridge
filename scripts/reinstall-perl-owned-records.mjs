/** @file Reinstall one route and ABI from the staged original releases, in both Perl installation modes. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {archiveDigest} from "./lib/candidate-oracle-handoff.mjs";
import {perlAbis} from "./lib/native-perl-candidate.mjs";
import {cpanConsumerModules,runOfflineCpanConsumer} from "./lib/repaired-perl-tariff-container.mjs";
const [staged,bins,route,configuration,destination,...rest]=process.argv.slice(2);assert.ok(destination&&perlAbis.includes(configuration));
const recursive=rest[0]==="--recursive";assert.deepEqual(rest,recursive?["--recursive"]:[]);
assert.match(route,recursive?/^(?:ordinary-source|reviewed-ir)$/u:/^(?:ordinary|reviewed)-(?:full|result-only)$/u);
const repo=fileURLToPath(new URL("../",import.meta.url)),worker=join(repo,"scripts/reinstall-perl-owned-record-host.mjs");
const dir=await realpath(staged),handoff=join(dir,route),host=join(await realpath(bins),configuration);
const plan=JSON.parse(await readFile(join(dir,"stage.json"))),raw=await readFile(join(handoff,"source.json")),source=JSON.parse(raw);
assert.equal(sha256(raw),plan.rows[route]);assert.deepEqual([source.product,source.pin,source.route],[plan.product,plan.pin,route]);
const files=[...cpanConsumerModules(repo,[worker]),host,"/usr/bin/cpanm","/usr/share/perl5",join(handoff,"source.json"),join(handoff,"consumer.pl")];
for(const p of source.packages)
{const [a]=p.artifacts;assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");const f=join(handoff,a.path);assert.equal(await archiveDigest(f),a.sha256);files.push(f);}
const image="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6",modes=["prebuilt-only","build-xs"];
const result=runOfflineCpanConsumer(worker,[handoff,join(host,"bin/perl"),configuration,plan.rows[route],...rest,...modes],files,image);
assert.deepEqual([result.route,result.configuration,result.sourcePin,result.rows.map(v=>v.mode)],[route,configuration,plan.rows[route],modes]);
await writeFile(resolve(destination),canonicalJson({image,...result}),{flag: "wx"});console.log("Restored and relocated",source.product.slice(0,8),route,configuration,"in both XS modes");
