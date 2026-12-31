/** @file Describe a failed qualification row without losing the failing command's own output. */

// A terminal sequence starts with a control character. Remove whole sequences
// first, then any other control character except line breaks and tabs.
const sequences=/\p{Cc}\[[0-9;?]*[ -/]*[@-~]/gu;
const controls=/[^\P{Cc}\n\t]/gu;

/**
 * Build the text filter for one qualification run. It hides the scratch paths,
 * strips terminal control codes and keeps only the end of long output. Its
 * `drops` method says whether it cuts the start of a value. It counts the
 * cleaned text, so control codes it removes are not reported as lost output.
 *
 * @param replacements - Pairs of a private path and the label printed instead.
 * @param limit - Most characters kept from the end of each value.
 */
export const createDiagnostic=(replacements,limit=3000)=>{
	const clean=value=>{
		let text=String(value??"");
		for(const [from,label] of replacements)if(from)text=text.replaceAll(from,label);
		return text.replace(sequences,"").replace(controls,"");
	};
	const diagnostic=value=>clean(value).slice(-limit);
	diagnostic.drops=value=>clean(value).length>limit;
	return diagnostic;
};

/**
 * Summarize a thrown error for the report. The build runner stores a failed
 * command's exit status and output in `details`, sometimes on a wrapped cause,
 * so read them there. Never copy the command's environment. A stream counts
 * as truncated when the runner cut it or when the filter cuts it here.
 *
 * @param error - Value thrown by a build, an installed client or an assertion.
 * @param diagnostic - Filter from createDiagnostic.
 */
export const describeFailure=(error,diagnostic)=>{
	const cut=(value,byRunner)=>byRunner===true||diagnostic.drops?.(value)===true;
	const failure={message: diagnostic(String(error?.message??error).slice(0,1500))
		, output: diagnostic(error?.stdout?.slice(0,2500))
		, stderr: diagnostic(error?.stderr)};
	for(let cause=error,depth=0;cause&&depth<4;cause=cause.cause,depth++)
	{
		const details=cause.details;
		if(typeof details?.command!=="string")continue;
		failure.process={command: diagnostic(details.command)
			, args: diagnostic((Array.isArray(details.args)?details.args:[]).join(" "))
			, exitCode: Number.isInteger(details.exitCode)?details.exitCode:null
			, signal: typeof details.signal==="string"?diagnostic(details.signal):null
			, stdout: diagnostic(details.stdout)
			, stderr: diagnostic(details.stderr)
			, stdoutTruncated: cut(details.stdout,details.stdoutTruncated)
			, stderrTruncated: cut(details.stderr,details.stderrTruncated)};
		break;
	}
	return failure;
};

/**
 * Format the failed command for the job log, where one JSON line hides line breaks.
 *
 * @param scenario - Qualification case that failed.
 * @param failure - Result of describeFailure.
 */
export const failedCommandLog=(scenario,failure)=>{
	const run=failure.process;
	if(!run)return null;
	const status=run.signal===null?"exit status "+run.exitCode:"signal "+run.signal;
	const dropped=truncated=>truncated?" (earlier output dropped)":"";
	return [
		`${scenario}: ${run.command} ${run.args} ended with ${status}`
		, "--- stderr"+dropped(run.stderrTruncated)
		, run.stderr||"(empty)"
		, "--- stdout"+dropped(run.stdoutTruncated)
		, run.stdout||"(empty)"
	].join("\n");
};
