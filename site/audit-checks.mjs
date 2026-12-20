/** @file Run independent browser checks without suppressing failures. */

/**
 * Keep each failure in the existing browser artifact and fail the runner at the end.
 *
 * @param report Browser audit report.
 */
export function auditChecks(report)
{
	const failures = [];
	/**
	 * Capture a failed check without interrupting unrelated work.
	 *
	 * @param engine Browser name.
	 * @param name Check name or demo slug.
	 * @param run Isolated check.
	 */
	const check = async (engine, name, run) => {
		try
		{ await run(); }
		catch(error)
		{
			console.error(engine, name, error);
			report.checks.push({ engine, name, status: "failed", error: error.message });
			failures.push(engine + ": " + name);
		}
	};
	return {
		check
		, finish: () => {
			if(failures.length) throw new Error("Failed browser checks: " + failures.join(", "));
		}
	};
}
