/** @file Share controller lifetimes between static pages and React routes. */
import { createWorkbenchScope } from "../../../demos/shared/workbench-scope.mjs";
import { previousInputs, rememberInputs } from "../../../demos/shared/workbench-history.mjs";

// Keep only inputs between mounts, never DOM nodes or prepared Wasm handles.
const sessions = new Map<string, object>();

/** Start one controller and return its cleanup, even while the import is pending. */
export function mountSession(
	element: HTMLElement, artifactBase: string, attempt: number,
	fail: (failure: unknown) => void, onLoad?: () => void
) {
	const saved = sessions.get(artifactBase) ?? previousInputs() ?? {};
	const scope = createWorkbenchScope(element, {
		remember: (value: object) => { sessions.set(artifactBase, value); }
		, fail
	});
	const forget = rememberInputs(() => scope.snapshot() ?? saved);
	for(const leaf of element.querySelectorAll("[data-workbench-leaf]")) leaf.replaceChildren();
	const url = new URL(`${artifactBase}workbench.mjs`, globalThis.location.href);
	if(attempt) url.searchParams.set("retry", String(attempt));
	void import(/* @vite-ignore */ url.href).then(module => {
		if(!scope.active) return;
		onLoad?.();
		return module.mountWorkbench(element, scope, structuredClone(saved));
	}).catch(scope.fail);
	return () => { forget(); scope.dispose(); };
}
