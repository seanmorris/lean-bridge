/** @file Shared host for demos running installed Lean Bridge packages. */
import { useEffect, useRef, useState, useMemo } from "react";
import { ProofViewer } from "../components/ProofViewer";
import { BenchmarkPanel } from "../components/BenchmarkPanel";
import { DemoIntro } from "../components/DemoIntro";
import { DemoNav } from "../components/DemoNav";
import { DemoPackage } from "../components/PackageUsage";
import { LibraryLimits, LibraryProof, type LibraryDetails } from "../components/LibraryNotes";
import { assetHref } from "../urls";
import "../components/workbench-page.css";
import "./package-page.css";

interface Spec {
	id: string;
	module: string;
	title: string;
	algorithm: string;
	summary: string;
	names?: string[];
	description: string;
	work?: string;
	/**
	 * Set for a third-party library. Its proof is upstream's and it has no JavaScript reference to time,
	 * so the page states the package's limits and quotes the theorem where other demos benchmark and audit.
	 */
	library?: LibraryDetails;
}

/** Load one generated algorithm and its public API documentation. */
export default function PackagePage({ spec: s }: { spec: Spec })
{
	const base = assetHref("/lean-" + s.id + "/");
	const host = useRef<HTMLDivElement>(null);
	const [error, fail] = useState("");
	const [ready, setReady] = useState(false);
	const proof = useMemo(
		() => ({
			core: s.module + ".lean"
			, proof: "Proof.lean"
			, dependencies: []
			, namespace: s.module
			, comparator: s.names?.at(-1) ?? ""
			, theorems: (s.names ?? []).map((n) => s.module + "." + n)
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
		const busy = (active: boolean) => {
			root.dataset.running = String(active);
			root.dispatchEvent(new Event("activity", { bubbles: true }));
		};
		let dispose: (() => void) | undefined;
		const start = async () => {
			const url = new URL(base + "workbench.mjs", location.href).href;
			const module = await import(/* @vite-ignore */ url);
			if(signal.aborted) return;
			dispose = await module.mount(root, busy, signal);
			if(signal.aborted)
			{
				dispose?.();
				return;
			}
			setReady(true);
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
					) : ready ? (
						"Lean package ready"
					) : (
						"Loading Lean package…"
					)}
				</div>
				<div ref={host} className="lab-host" data-running="true" />
			</section>
			{s.library
				? <><LibraryLimits slug={"lean-" + s.id} details={s.library} />
					<DemoPackage slug={"lean-" + s.id} build={s.library} />
					<LibraryProof slug={"lean-" + s.id} details={s.library} description={s.description} /></>
				: <><BenchmarkPanel artifactBase={base} config={bench} />
					<DemoPackage slug={"lean-" + s.id} />
					<ProofViewer artifactBase={base} config={proof} /></>}
			<DemoNav slug={"lean-" + s.id} />
		</main>
	);
}
