/** @file Any YAML document, parsed by L4YAML, a third-party Lean library. */
import PackagePage from "../demos/PackagePage";
import "./yaml.css";

const commit = "122064d0c853be8d6c2f4cd255c6fcd67acc4ae8";
const spec = {
	id: "yaml"
	, module: "Yaml"
	, title: "YAML documents"
	, algorithm: "YAML parsing with L4YAML"
	, summary: "L4YAML is a YAML parser written in Lean by other authors, with proofs about its scanner, parser, and emitter. Type or paste a document to see the values it reads, the YAML it writes back, and its canonical form."
	, description: "Take any value that holds no alias and whose unquoted scalars are text an unquoted scalar may contain. L4YAML’s canonical emitter writes it on one line. The theorem says that parsing that line succeeds with exactly one document, and that the document has the same scalar text, the same order of items, and the same structure. The Canonical view shows that emitter’s text for your document. The package also reads it back with the same parseYaml before returning it."
	, library: {
		commands: "mkdir -p build\n"
			+ "work=$(mktemp -d \"$PWD/build/yaml.XXXXXXXX\")\n"
			+ "git init -q \"$work/upstream\"\n"
			+ "git -C \"$work/upstream\" fetch --no-tags --depth=1 https://github.com/nasa-jpl/L4YAML.git " + commit + "\n"
			+ "node demos/lean-yaml/stage.mjs \"$work/upstream\" \"$work/source\"\n"
			+ "lean-bridge build --project \"$work/source\" --target npm --output \"$work/release\""
		, buildNote: "Run from the repository root with Lean, Lake, and the Lean Bridge command-line tool on PATH. The staging script reads L4YAML at the pinned commit. It copies the upstream license and the 18 modules the wrapper imports, adapted for the browser as the limits above describe. The package on this page came from a local test build, not an isolated release build."
		, modules: 18
		, compiled: false
		, limits: [
			["Sizes", "The package reads at most 262,144 bytes, 4,096 tokens, and 32 levels of nesting, and builds at most 2,048 values once aliases are copied. Past any of these it returns an error. A list can hold 2,046 items and a mapping 1,023 keys. The limits are in the Lean wrapper and come from measuring this build. L4YAML’s alias, anchor, and writer functions make one nested call for each item of a collection, and a browser worker’s call stack is short: in a warmed-up Chromium worker a single list overflowed it above about 3,750 items. Lean Bridge copies a typed result at most 128 levels deep."]
			, ["A deadline and a fresh start on the page", "The page runs each call in a worker and ends the worker after 3 seconds. It also ends the worker after any call that fails and starts a new one for the next call. A stack overflow leaves the Wasm runtime unusable, so the page never calls it again. In our runs no document within the limits overflowed the stack or took that long."]
			, ["The older of two parsers", "L4YAML 0.6.0 has two parsers. Its newer one, which its safe API calls, rejects a block of text that is followed by another key. This package calls the older token parser, which reads those documents. The safe API’s resource limits do not apply to it, so the wrapper sets its own."]
			, ["A scanner loop proved equal to L4YAML’s", "L4YAML’s scanner loop keeps its previous state alive while it scans the next token, so each token it appends copies the whole token array. Its function for a mapping’s colon does the same for every key. This package runs the same scanning functions in a loop that hands the state along. The wrapper holds Lean proofs that nothing changed: run_eq says the two loops return the same tokens or the same error for every input, value_eq says the same for the colon, and parseText_eq carries it to the read-back. The package build checks them. In Node, a list of 1,020 items now parses in about 13 ms where it took 37 ms, and time grows in step with the input."]
			, ["Aliases are expanded", "YAML lets one value appear in several places through an anchor and its aliases. This package returns plain values, so each alias becomes an equal copy of its anchor’s value. A copy can be far larger than the text: nine nested lines can ask for 490 million values. L4YAML’s parser makes those copies while it parses, so the wrapper hides aliases from it, measures the result, and only then lets L4YAML expand them. A document whose alias points into its own anchor, such as &a [*a], is refused, because a value cannot contain itself."]
			, ["Written back can change types", "The 0.6.0 dumper chooses quotes from the text alone. true, false, null, and ~ come back in quotes, and a quoted number comes back without them, so another YAML reader would see different types. The read-back check compares text and structure, not types. The Values view shows the types this parser read."]
			, ["Adapted for the browser", "The shared Wasm runtime has no Lean compiler and no C math library. The staging script writes L4YAML’s lemma shorthand out as theorem, removes its yaml_spec annotations and the JSON codecs for dump settings, and replaces one call to Float.pow with multiplication. A power of ten from −22 to 22 is bit for bit what Float.pow gives. Beyond that, a number written with an exponent can differ in its last digit: L4YAML reads 6.02e23 as 6.02e+23, and this build reads it as 6.019999999999999e+23."]
			, ["Two carried fixes", "One upstream file carries a patch. A mapping key that is a sequence, a mapping, or a scalar with a line break is written in flow or quoted style, and an alias key is separated from its colon. Both fixes were sent upstream as pull requests 750 and 753."]
			, ["Compared on 24 documents", "In Node, the package was compared with the same wrapper built natively on unmodified L4YAML, on this page’s 11 samples, the adoption guide’s ten documents, and three documents of tags and scalar types. It returned the same text, errors, and values, except for the one float named above. No other documents were compared."]
			, ["One version, one local build", "The package pins L4YAML 0.6.0 and builds it with Lean 4.32.2. That L4YAML version targets Lean 4.32.0. The build used Lean Bridge’s local test engine and has no reproducibility record."]
		]
		, theorem: "universal_roundtrip"
		, sources: [
			{
				file: "L4YAML/Proofs/Output/EmitterScannability.lean"
				, lines: [1552, 1556]
				, text: "@[capstone]\n"
					+ "theorem universal_roundtrip (v : YamlValue) (hg : Grammable v false) :\n"
					+ "    ∃ docs, parseYaml (emit v) = .ok docs ∧\n"
					+ "            docs.size = 1 ∧\n"
					+ "            contentEq v docs[0]!.value = true := by"
			}
			, {
				file: "L4YAML/Output/Emitter.lean"
				, lines: [163, 172]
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
		, scope: "The theorem is about L4YAML’s parseYaml and emit. It does not cover the block-style text in the Written back view, the wrapper’s limits and alias handling, or the generated JavaScript."
	}
} as const;

/** Render the editor with the package walkthrough and the upstream theorem. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
