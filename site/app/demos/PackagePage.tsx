/** @file Shared host for demos running installed Lean Bridge packages. */
import { useEffect, useRef, useState, useMemo } from "react";
import { ProofViewer } from "../components/ProofViewer";
import { BenchmarkPanel } from "../components/BenchmarkPanel";
import { assetHref } from "../urls";
import "../components/workbench-page.css";
import "./package-page.css";

interface Spec {
	id: string;
	module: string;
	title: string;
	algorithm: string;
	heading: string;
	em: string;
	summary: string;
	names: string[];
	description: string;
	work: string;
}

/** Load one generated algorithm and its public API documentation. */
export default function PackagePage({ spec: s }: { spec: Spec })
{
	const base = assetHref("/lean-" + s.id + "/");
	const host = useRef<HTMLDivElement>(null);
	const [error, fail] = useState("");
	const [info, setInfo] = useState<{ types: string; example: string; receipt: string; core: string }>();
	const proof = useMemo(
		() => ({
			core: s.module + ".lean"
			, proof: "Proof.lean"
			, dependencies: []
			, namespace: s.module
			, comparator: s.names.at(-1)!
			, theorems: s.names.map((n) => s.module + "." + n)
			, title: "The guarantee."
			, emphasis: "Checked by Lean."
			, description: s.description
		}),
		[s],
	);
	const bench = useMemo(
		() => ({
			title: "How fast is it?"
			, description:
				"Lean/Wasm and JavaScript run " + s.work + ". Five excluded runs warm both implementations."
			, initialSummary: "Waiting for the workbench."
			, histogramLabel: s.algorithm + " call latency"
			, summarize: (_: unknown, n: number) => n + " matched runs including the generated API boundary."
		}),
		[s],
	);
	useEffect(() => {
		const root = host.current!;
		const controller = new AbortController();
		const signal = controller.signal;
		const load = async (file: string) => {
			const response = await fetch(base + file, { signal });
			if(!response.ok) throw Error("Missing " + file);
			return response.text();
		};
		const busy = (active: boolean) => {
			root.dataset.running = String(active);
			root.dispatchEvent(new Event("activity", { bubbles: true }));
		};
		let dispose: (() => void) | undefined;
		const start = async () => {
			const url = new URL(base + "workbench.mjs", location.href).href;
			const [module, metadata, example, core] = await Promise.all([
				import(/* @vite-ignore */ url)
				, load("runtime/package-info.json")
				, load("example.mjs")
				, load(s.module + ".lean")
			]);
			if(signal.aborted) return;
			dispose = await module.mount(root, busy, signal);
			if(signal.aborted)
{
				dispose?.();
				return;
}
			setInfo({ ...JSON.parse(metadata), example, core });
		};
		start().catch((e) => {
			if(!signal.aborted) fail(String(e));
		});
		return () => {
			controller.abort();
			dispose?.();
			root.replaceChildren();
		};
	}, [base, s]);
	return (
		<main id="main-content" className="demo-page workbench-page package-page">
			<header className="hero">
				<div>
					<p className="eyebrow">{s.algorithm} · Lean → WebAssembly</p>
					<h1>
						{s.heading}
						<br />
						<em>{s.em}</em>
					</h1>
				</div>
				<p className="lede">{s.summary}</p>
			</header>
			<section className="lab" aria-label={s.title}>
				<div id="runtime-status" role="status">
					{error ? (
						<>
							{error} <button onClick={() => location.reload()}>Reload</button>
						</>
					) : info ? (
						"Lean package ready"
					) : (
						"Loading Lean package…"
					)}
				</div>
				<div ref={host} className="lab-host" data-running="true" />
			</section>
			<BenchmarkPanel artifactBase={base} config={bench} />
			<ProofViewer artifactBase={base} config={proof} />
			<section className="consumer">
				<p className="label">Generated npm package</p>
				<h2>Use this algorithm</h2>
				<p>
					Build from the repository root with the{" "}
					<a href={assetHref("/docs/consume/javascript/")}>Lean Bridge SDK</a>. Install both local archives in
					a fresh application. Save the example as <code>example.mjs</code> and run{" "}
					<code>node example.mjs</code>.
				</p>
				<pre>
					{"lean-bridge build --project demos/lean-"
						+ s.id
						+ " --target npm --output release\nlean-bridge verify --receipt release/package-set-receipt.json\nnpm install ./release/packages/npm/*.tgz"}
				</pre>
				{info && (
					<>
						<pre>{info.example}</pre>
						<details>
							<summary>Generated TypeScript</summary>
							<pre>{info.types}</pre>
						</details>
						<details>
							<summary>Lean implementation</summary>
							<pre>{info.core}</pre>
						</details>
						<p>
							Verified package receipt · SHA-256 <code>{info.receipt}</code>
						</p>
					</>
				)}
			</section>
		</main>
	);
}
