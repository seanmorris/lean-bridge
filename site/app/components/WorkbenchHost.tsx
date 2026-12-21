/**
 * Mount scoped canvas, grid, and graph controllers into React-owned page markup.
 *
 * @file
 */

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { mountSession } from "./workbench-session";
import "./demo-page.css";
import "./workbench-page.css";

interface WorkbenchHostProps { artifactBase: string; children: ReactNode; }

/**
 * Load only on the client and release resources even when initialization is pending.
 */
export function WorkbenchHost({ artifactBase, children }: WorkbenchHostProps)
{
	const root = useRef<HTMLDivElement>(null);
	const [attempt, setAttempt] = useState(0);
	const [error, setError] = useState("");
	useEffect(() => {
		const element = root.current;
		if(!element) return;
		return mountSession(element, artifactBase, attempt, failure =>
			setError(failure instanceof Error ? failure.message : String(failure)));
	}, [artifactBase, attempt]);
	return <>
		{error && <div className="workbench-error" role="alert"><p>Could not load the Lean workbench: {error}</p><button type="button" onClick={() => { setError(""); setAttempt(value => value + 1); }}>Retry workbench</button></div>}
		<div ref={root} key={attempt} className="workbench-host" data-controller-base={artifactBase}>{children}</div>
	</>;
}
