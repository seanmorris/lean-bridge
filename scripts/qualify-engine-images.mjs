/** @file Validate all observations against this checkout, workflow run, and CLI. */
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {engineDefinitionSha256} from "../src/build/engine-images.mjs";
import {qualify} from "./lib/engine-acceptance.mjs";

const {GITHUB_SHA: revision,GITHUB_RUN_ID: run,CLI_SHA256: cli}=process.env;
const reports=[];
const root="build/observations";
for(const file of (await readdir(root,{recursive: true})).sort())
	if(file.endsWith(".json")) reports.push(JSON.parse(await readFile(join(root,file),"utf8")));
const qualification=qualify(reports,{revision,run,cli,definition: await engineDefinitionSha256(".")});
await writeFile("build/qualification.json",JSON.stringify(qualification,null,2)+"\n",{flag: "wx"});
console.log("Qualified",qualification.profiles.join(", "));
