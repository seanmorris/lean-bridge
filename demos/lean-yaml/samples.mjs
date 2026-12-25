/** @file Documents the workbench offers as starting points. Any of them can be edited, and any other text can be typed. */
const bomb = "a0: &a0 [x, x, x, x, x, x, x, x, x]\n"
	+ Array.from({ length: 8 }, (_, level) => `a${level + 1}: &a${level + 1} [${Array(9).fill("*a" + level).join(", ")}]\n`).join("");

export const samples = [
	{
		title: "Documents"
		, items: [
			["Compose file"
				, "services:\n  web:\n    image: \"nginx:1.27\"\n    ports:\n      - \"8080:80\"\n    environment:\n      DEBUG: \"false\"\n      WORKERS: 4\n    depends_on: [db]\n  db:\n    image: postgres:17\nvolumes:\n  data: {}\n"
				, "Quoted and unquoted values sit side by side. WORKERS is a number, DEBUG and the port are text because they are quoted."]
			, ["CI workflow"
				, "name: CI\non:\n  push:\n    branches: [main]\njobs:\n  test:\n    runs-on: ubuntu-24.04\n    steps:\n      - uses: actions/checkout@v6\n      - name: Run\n        run: |\n          set -euo pipefail\n          npm test\n      - name: Note\n        run: >\n          folded text\n          continues here\n"
				, "The | block keeps its line breaks. The > block folds its two lines into one."]
			, ["ConfigMap"
				, "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: app\ndata:\n  app.conf: |\n    listen 80;\n    server_name example.test;\n  mode: production\n"
				, "A file stored as one block of text, followed by another key at the outer level."]
			, ["Types"
				, "count: 42\nratio: 3.14\nhex: 0x1F\nenabled: true\nnothing: null\nempty: ~\ncountry: NO\nport: \"8080\"\nversion: 1.10\nlimit: .inf\n"
				, "Only an unquoted value is read as a number, a boolean, or null. NO stays text: YAML 1.2 has no yes and no."]
			, ["Anchors"
				, "defaults: &defaults\n  retries: 3\n  timeout: 30\nstaging: *defaults\nproduction:\n  retries: 5\n  timeout: 30\n"
				, "The &defaults anchor names a mapping. The *defaults alias reads it again, and the result holds a copy."]
			, ["Two documents"
				, "---\nname: first\n---\nname: second\n"
				, "Each --- starts a new document in the same stream."]
			, ["JSON"
				, "{\"name\": \"bridge\", \"tags\": [\"lean\", \"yaml\"], \"stars\": 12, \"archived\": false, \"license\": null}\n"
				, "JSON is YAML written with brackets, braces, and quotes."]
		]
	}
	, {
		title: "Refused"
		, items: [
			["Missing bracket", "tasks: [lint, test\n", "The opening bracket needs a matching ]."]
			, ["Tab indentation", "tasks:\n\t- lint\n", "YAML does not allow a tab as indentation."]
			, ["Unknown alias", "base: &base [a, b]\ncopy: *missing\n", "The alias asks for missing, but the only anchor is named base."]
			, ["Nested aliases", bomb, "Nine short lines. Each list repeats the one above it nine times, which asks for 490 million values."]
		]
	}
];
