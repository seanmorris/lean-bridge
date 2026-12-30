/** Verify all three M3 public surfaces, then target a separate 32-bit Wasm component. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { encode } from "../../m3/contract.mjs";
import { checkPackage, planPackage } from "../../m3/gate.mjs";
import { runGenerator } from "../../m3/generators.mjs";
import { independentReview } from "../../m3/review.mjs";
import { transport } from "../../m4/transport.mjs";
import { companion } from "../../m5/lower.mjs";
import { authorize, project } from "../../m5/projection.mjs";
import { reviewed } from "../../m5/review.mjs";
import { describe } from "../../m6/contract.mjs";
import { generate } from "../../m6/live/generate.mjs";
import { generateNativeCopiedGraphAdapters } from "../../../../src/backends/c/native-graph-adapters.mjs";

const [route, factsFile, out] = process.argv.slice(2);
const local = file => readFileSync(join(import.meta.dirname, file), "utf8");
const json = file => JSON.parse(local(file));
const live = file => local("../../m6/live/" + file);
const save = (name, data) => writeFileSync(join(out, name), data);
const hash = obj => digest(canonical(obj));
const compiler = {bytes: local("../../m2/evidence/compiler.json"), inputs: json("../../m2/evidence/inputs.json")};
assert.ok(["ordinary","reviewed"].includes(route));
const base = json("../../m5/evidence/" + route + "/release.json");
const {contract} = base.bundle;
const ir = json("../../m3/evidence/api.binding-ir.v5.json");
const receipts = json("../../m3/evidence/receipts.json");
let surface, api;
const profiles = {};
for (const profile of ["browser-javascript","browser-react","browser-worker"]) {
    const request = {profile, route};
    if (route === "reviewed") request.review = encode(independentReview());
    const row = receipts.find(r => r.selection === "default" && r[route].plan.generator.id === profile);
    profiles[profile] = digest(await checkPackage(compiler, request, {}, canonical(row[route])));
    const plan = planPackage(compiler,request);
    const files = await runGenerator(profile,plan.surface,plan.symbols);
    if (surface) {
        assert.deepEqual(surface,plan.surface);
        assert.deepEqual(files,api);
    }
    surface = plan.surface;
    api = files;
}
const facts = JSON.parse(readFileSync(factsFile));
assert.equal(hash(facts),contract.dictionary.facts);
const dictionary = project(ir, facts);
if (route === "reviewed") authorize(dictionary,canonical(reviewed));
const model = companion(ir,surface,dictionary);
assert.equal(model.digest,contract.layout);
assert.equal(digest(model.files["Bindings.lean"]),contract.leanSource);
const request = describe(base,ir,dictionary);
const original = transport(model.layout.graph, base.bundle.identity);
assert.equal(hash(original.table),base.bundle.table);
const guarded = source => source.replace(/^uint32_t probe_\w+_graph\(.+\) \{$/gmu,"$&\n  if (admitted != 1) return 5;");
assert.equal(digest(guarded(model.files["native.c"])),contract.adapter);
for (const {binding,field} of dictionary.sites.filter(s => s.direction === "parameters[0]")) {
    const template = surface.declarations.find(d => d.id === (field ? "lean:Probe.Nested.nested":"lean:Probe.entries"));
    surface.declarations.push({...template, id:"lean:"+binding, name:binding.split(".")[1], overloadKey:binding,
        source:{...template.source,declaration:binding}});
}
const narrow = generateNativeCopiedGraphAdapters(surface, model.layout.abi, {wordBits:32});
assert.deepEqual(narrow.layout, {...model.layout.graph,wordBits:32});
const native = guarded(narrow.source+"\n");
assert.equal(native.split("if (admitted != 1)").length,32);
const sites = generate(request, model.layout, original.table, native);
const source = model.files["Bindings.lean"]+"\n"+live("Values.lean.in")+"\n"+sites.lean;
const previous = json("../../m6/live/evidence/"+route+"/release.json");
assert.equal(hash({version:1,request:hash(request),lean:digest(source),owner:digest(live("owners.c")),
    dispatch:digest(sites.c),header:digest(live("views.h.in")),methods:sites.methods}),previous.id);
const owners = live("owners.c").replace(/_Static_assert\([\s\S]*?"wrong carrier sizes"\);/u, local("sizes.inc"))
    .replace("#include <sys/random.h>","")
    .replace(/static int random_id\([\s\S]*?\n\}/u, local("random.inc"));
assert.notEqual(owners,live("owners.c"));
const metadata = {route, profiles, base:base.bundle.identity, views:previous.id, target:"wasm32-browser",
    adapter:digest(native),owner:digest(owners), bridge:digest(local("frame.c")), methods:sites.methods};
const id = hash(metadata);
const wire = transport(narrow.layout,id);
const types = Array.from(sites.adapters,([key,[type,,slot]]) => "CODEC("+key+","+type+","+slot+")");
const perform = live("runner.c").split("static void reply(")[0].split("#define CODEC")[1];
assert.ok(perform.includes("static int perform"));
save("probe.h",wire.header);
save("probe-graph.h",narrow.header);
save("probe-graph-types.h",narrow.typesHeader);
save("dispatch.inc",wire.dispatch.replaceAll("getchar() != EOF","bytes != 0"));
save("codec.inc",types.join("\n")+"\n");
save("perform.inc","#define CODEC"+perform);
save("views.h",live("views.h.in").replace("@COMPONENT@",id));
save("native.c",native);
save("sites.inc",sites.c);
save("bridge.c",local("../../m4/bridge.c").replaceAll("initialize_Bindings","initialize_Live")+"\n"+owners);
save("Live.lean",source);
save("model.json",canonical({metadata,id,table:wire.table}));
for (const name of ["index.mjs","index.d.ts","internal/validators.mjs"]) save(name.split("/").at(-1),api[name]);
