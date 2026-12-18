/** @file Run the CPAN or Zend worker preflight from the exact verifier file set selected by its Actions workflow. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
const [kind,tree,product,...rest]=process.argv.slice(2);assert.ok(["perl","zend"].includes(kind)&&!rest.length&&product);assert.match(tree,/^[a-f0-9]{40}$/u);
const git=(...args)=>execFileSync("git",args,{maxBuffer: 128<<20});
const yaml=git("show",tree+":.github/workflows/candidate-"+kind+"-workers.yml").toString(),step=yaml.match(/- name: Check out (?:the )?verifier\n([\s\S]+?)(?=\n {6}- )/u);
assert.ok(step);assert.match(step[1],/sparse-checkout-cone-mode: false/u);
const patterns=step[1].match(/sparse-checkout: \|\n([\s\S]+)$/u)[1].trim().split(/\s+/u);
// These two verifier checkouts use only positive repository-rooted selections.
for(const path of patterns)assert.match(path,/^\/(?:package\*\.json|(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\/?)$/u);
const paths=patterns.map(p=>p.slice(1).replace(/\/$/u,"")),root=await mkdtemp(join(tmpdir(),kind+"-sparse-verifier-"));
try
{
	execFileSync("tar",["-xf","-","-C",root],{input: git("archive",tree,"--",...paths)});
	const tests=kind==="perl"?["candidate-perl-worker-checks","repaired-perl-worker-checks"]:["candidate-zend-npm-install-checks","repaired-zend-worker-checks"];
	const cwd=await realpath(product),options={cwd,stdio: "inherit",env: {...process.env,LEAN_BRIDGE_TEST_REPAIRED_CPAN: "1"}};
	execFileSync(process.execPath,["--test","--test-concurrency=1",...tests.map(n=>join(root,"tests/helpers/"+n+".mjs"))],options);
	execFileSync(process.execPath,[join(root,"scripts/run-candidate-"+kind+"-workers.mjs"),"--repair",cwd,"--preflight"],options);
}finally
{await rm(root,{recursive: true});}
