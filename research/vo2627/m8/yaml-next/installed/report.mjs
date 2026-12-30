/** Emit a portable view of the verified fixtures. No dependencies or network requests. */
import {readFileSync} from "node:fs";
import {corpus,expected} from "./samples.mjs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const lines=p=>read(p).trim().split("\n").map(l=>JSON.parse(l));
const pre=lines("../followup/upstream.jsonl"),post=lines("../followup/fixed/observed.jsonl");
const examples=corpus.map((input,i)=>[input,expected[i],pre[i][0].dump,pre[i][0].again,post[i][0].dump,post[i][0].again]);
const old=lines("./evidence/base-streams.jsonl"),fresh=lines("./evidence/streams.jsonl");
const streams=old.map((r,i)=>[r.input,r.before,r.dump,r.after,fresh[i].dump,fresh[i].after]);
const rows=JSON.parse(read("summary.json"));
const encoded=JSON.stringify({examples,streams,rows}).replaceAll("<","\\u003c");
process.stdout.write(read("template.html").replace("/*SAMPLES*/",()=>encoded));
