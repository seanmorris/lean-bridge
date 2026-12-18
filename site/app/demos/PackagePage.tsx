/** @file Shared host for demos running installed Lean Bridge packages. */
import { useEffect, useRef, useState, useMemo } from "react";
import { ProofViewer } from "../components/ProofViewer";
import { BenchmarkPanel } from "../components/BenchmarkPanel";
import { DemoIntro } from "../components/DemoIntro";
import { DemoNav } from "../components/DemoNav";
import { PackageUsage } from "../components/PackageUsage";
import type { PackageFacts } from "../components/PackageUsage";
import { assetHref } from "../urls";
import "../components/workbench-page.css";
import "./package-page.css";

interface Spec {
	id: string;
	module: string;
	title: string;
	algorithm: string;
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
	const [info, setInfo] = useState<PackageFacts>();
	const proof = useMemo(
		() => ({
			core: s.module + ".lean"
			, proof: "Proof.lean"
			, dependencies: []
			, namespace: s.module
			, comparator: s.names.at(-1)!
			, theorems: s.names.map((n) => s.module + "." + n)
			, description: s.description
		}),
		[s],
	);
	const bench = useMemo(
		() => ({
			description:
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
			<DemoIntro slug={"lean-" + s.id}>{s.summary}</DemoIntro>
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
			<PackageUsage id={s.id} module={s.module} facts={info} />
			<ProofViewer artifactBase={base} config={proof} />
			<DemoNav slug={"lean-" + s.id} />
		</main>
	);
}
