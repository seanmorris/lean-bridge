/** @file Stage the optional YAML resource package using the same pinned sources as the copy API. */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { stage } from "../../../integrations/l4yaml/stage-source.mjs";

const [checkout, destination] = process.argv.slice(2);
stage(checkout, destination, "--web", resolve(import.meta.dirname, ".."));
for(const file of ["YamlViews.lean", "lean-bridge.exports.json"])
	copyFileSync(join(import.meta.dirname, file), join(destination, file));
const lake = join(destination, "lakefile.toml");
const project = readFileSync(lake, "utf8").replace('name = "yaml"', 'name = "yamlviews"');
writeFileSync(lake, project + '\n[[lean_lib]]\nname = "YamlViews"\n');
