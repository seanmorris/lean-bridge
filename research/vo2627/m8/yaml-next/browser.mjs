import {readFileSync} from "node:fs";
import {join,resolve} from "node:path";
/**
 * The shared Wasm runtime provides Init, not the Lean compiler. Expand
 * L4YAML.Init's lemma synonym, omit documentation attributes, and leave
 * out the JSON codecs for optional dump settings. Keep proof bodies.
 *
 * @param name - Module at the pinned revision.
 * @param bytes - Original source bytes.
 */
export function browserSource(name, bytes)
{
	let text = bytes.toString("utf8")
		.replace(/^(?:public )?(?:meta )?import L4YAML\.(?:Init|Spec\.YamlSpec)\n/gmu, "")
		.replace(/^(@\[c?simp\] )?lemma /gmu, "$1theorem ")
		.replace(/^attribute \[yaml_spec [^\]]+\] .+$/gmu, "")
		.replace(/^@\[(inline,\s*)?yaml_spec [^\]]+\]/gmu, (_, inline) => inline ? "@[inline]" : "");
	if(name === "L4YAML.Output.Dump")
	{
		text = text.replace("public import Lean.Data.Json\n", "").replace("open Lean L4YAML", "open L4YAML")
			.replaceAll(/, ToJson(?:, FromJson)?$/gmu, "")
			.replace(/\/-- Manual .+?instance for .+?DumpConfig[^]*?(?=\/-! ## Private Helpers)/u, "");
	}
	if(name === "L4YAML.Parser.AnchorIndex")
	{
		const marker = "/-! ## `resolveAliases` over an abstract lookup -/";
		const parts = text.split(marker);
		if(parts.length !== 2) throw new Error("Unexpected anchor index");
		const browser = readFileSync(join(process.env.YAML_BRIDGE_INPUTS || resolve(import.meta.dirname,"../../../.."), "integrations/l4yaml/BrowserIndexes.lean"), "utf8");
		text = text.slice(0, text.indexOf("public import Std.")) + "public import L4YAML.Spec.Types\n"
			+ "@[expose] public section Blanket\n" + browser + "\n" + marker + parts[1];
	}
	// Compile the closure as ordinary imports so initialization uses the
	// shared runtime's initialize_Init entry point.
	text = text.replace(/^module\n/gmu, "").replace(/^public (?:meta )?import /gmu, "import ")
		.replace(/^@\[expose\] public section Blanket$/gmu, "section Blanket");
	if(/^(?:public )?(?:meta )?import (?:Lean|Std)\b|^\s*(?:@\[.*)?yaml_spec /mu.test(text))
		throw new Error("Unrecognized compiler dependency in " + name);
	return Buffer.from(text);
}
