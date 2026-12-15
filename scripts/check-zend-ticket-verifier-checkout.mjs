/** @file Run the resource callback Ticket preflight from exactly the verifier files selected by its hosted sparse checkout. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,realpath,rm,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
const [tree,checkout,...extra]=process.argv.slice(2);assert.match(tree??"",/^[a-f0-9]{40}$/u);assert.ok(checkout&&!extra.length);
const git=(...args)=>execFileSync("git",args,{maxBuffer: 128<<20}),yaml=git("show",tree+":.github/workflows/repaired-zend-ticket.yml").toString();
const step=yaml.match(/- name: Check out the verifier\n([\s\S]+?)(?=\n {6}- )/u);assert.ok(step);assert.match(step[1],/sparse-checkout-cone-mode: false/u);
const patterns=step[1].match(/sparse-checkout: \|\n([\s\S]+)$/u)[1].trim().split(/\s+/u);for(const p of patterns)assert.match(p,/^\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\/?$/u);
const paths=patterns.map(p=>p.slice(1).replace(/\/$/u,"")),root=await mkdtemp(join(tmpdir(),"lb-zend-ticket-verifier-"));try
{
	execFileSync("tar",["-xf","-","-C",root],{input: git("archive",tree,"--",...paths)});const cwd=await realpath(checkout);await symlink(await realpath(join(cwd,"node_modules")),join(root,"node_modules"),"dir");execFileSync(process.execPath,[join(root,"scripts/run-repaired-zend-ticket-builds.mjs"),cwd,"--preflight"],{cwd,env: process.env,stdio: "inherit",timeout: 120000});
}finally
{await rm(root,{recursive: true});}
