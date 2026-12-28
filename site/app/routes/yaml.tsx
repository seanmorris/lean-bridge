/** @file Any YAML document, parsed by L4YAML, a third-party Lean library. */
import PackagePage from "../demos/PackagePage";
import "./yaml.css";

const commit = "d5cf364dd623863b4c4ccae06bb6753e2c12df72";
const spec = {
	id: "yaml"
	, module: "Yaml"
	, title: "YAML documents"
	, algorithm: "YAML parsing with L4YAML"
	, summary: "Paste a configuration file or edit a sample. Compare the values L4YAML reads with the YAML it writes back. Try removing the quotes around a number or a boolean."
	, description: "L4YAML’s canonical writer puts each document on one line. For values without aliases whose plain scalars are valid unquoted YAML, the theorem says that reading that line gives one document with the same text, item order, and structure. It does not require the same scalar types."
	, library: {
		commands: "mkdir -p build\n"
			+ "work=$(mktemp -d \"$PWD/build/yaml.XXXXXXXX\")\n"
			+ "git init -q \"$work/upstream\"\n"
			+ "git -C \"$work/upstream\" fetch --no-tags --depth=1 https://github.com/nasa-jpl/L4YAML.git " + commit + "\n"
			+ "node demos/lean-yaml/stage.mjs \"$work/upstream\" \"$work/source\"\n"
			+ "lean-bridge build --project \"$work/source\" --target npm --output \"$work/release\""
		, buildNote: "Run from the repository root with Lean, Lake, and Lean Bridge on PATH. The script prepares L4YAML 0.7.0 for the browser and applies two fixes to its writer. This independent Lean Bridge demo uses a local build without a reproducibility record."
		, modules: 21
		, compiled: false
		, usage: <>To load settings, call <code>parse</code>. It returns one typed value per document or an error.
			In <code>port: "8080"</code>, the port is a string. In <code>port: 8080</code>, it’s an integer.</>
		, limits: [
			[
				"Writing YAML"
				, <>Use <code>normalize</code> for block style or
					{" "}<code>canonical</code> for one line per document.
					Both check text and structure, but quotes can change.
					Check the types before saving a configuration. Empty block scalars can gain or lose a newline, and writing a folded block may return an error.</>
			]
			, [
				"Aliases"
				, <>An alias such as <code>*defaults</code> copies the value
					marked with <code>&amp;defaults</code>. Each copy counts toward
					the size limits. An alias can’t refer to its own container.</>
			]
			, ["Input limits", "Each call accepts up to 262,144 bytes, 4,096 tokens, and 32 levels of nesting. After expansion, the limit is 2,048 values and 262,144 bytes of scalar text. NUL characters are rejected."]
		]
		, theorem: "universal_roundtrip"
		, sources: [
			{
				file: "L4YAML/Proofs/Output/EmitterScannability.lean"
				, lines: [1568, 1572]
				, text: "@[capstone]\n"
					+ "theorem universal_roundtrip (v : YamlValue) (hg : Grammable v false) :\n"
					+ "    ∃ docs, parseYaml (emit v) = .ok docs ∧\n"
					+ "            docs.size = 1 ∧\n"
					+ "            contentEq v docs[0]!.value = true := by"
			}
			, {
				file: "L4YAML/Output/Emitter.lean"
				, lines: [168, 177]
				, text: "def contentEq : YamlValue → YamlValue → Bool\n"
					+ "  | .scalar s₁, .scalar s₂ => s₁.content == s₂.content\n"
					+ "  | .sequence _ items₁ .., .sequence _ items₂ .. =>\n"
					+ "    items₁.size == items₂.size &&\n"
					+ "    contentEqList items₁.toList items₂.toList\n"
					+ "  | .mapping _ pairs₁ .., .mapping _ pairs₂ .. =>\n"
					+ "    pairs₁.size == pairs₂.size &&\n"
					+ "    contentEqPairList pairs₁.toList pairs₂.toList\n"
					+ "  | .alias n₁, .alias n₂ => n₁ == n₂\n"
					+ "  | _, _ => false"
			}
		]
		, scope: "Lean checks the wrapper’s proofs that its scanner loop produces the same tokens or errors as L4YAML’s. The upstream theorem covers the canonical writer, not the block writer or alias expansion."
	}
} as const;

/** Render the editor with the package walkthrough and the upstream theorem. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
