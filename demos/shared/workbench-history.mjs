/** @file Keep input snapshots scoped to a single browser history entry. */

/** Read only on history traversal. A reload intentionally starts a new session. */
export function previousInputs()
{
	if(globalThis.performance?.getEntriesByType("navigation")[0]?.type !== "back_forward") return;
	const saved = globalThis.history?.state?.workbench;
	if(saved?.path === globalThis.location.pathname) return saved.inputs;
}

/**
 * Store cloneable inputs, never live handles. Save before navigation commits;
 * some browsers no longer allow replaceState during pagehide.
 *
 * @param read Current input snapshot.
 */
export function rememberInputs(read)
{
	const save = () => {
		try
		{
			const workbench = { path: globalThis.location.pathname, inputs: read() };
			globalThis.history.replaceState({ ...globalThis.history.state, workbench }, "");
		}
		catch
		{ /* History size and privacy limits must not block navigation. */ }
	};
	const click = event => {
		if(event.target.closest?.("a[href]") && !event.defaultPrevented) save();
	};
	globalThis.document.addEventListener("click", click);
	globalThis.addEventListener("pagehide", save);
	return () => {
		globalThis.document.removeEventListener("click", click);
		globalThis.removeEventListener("pagehide", save);
	};
}
