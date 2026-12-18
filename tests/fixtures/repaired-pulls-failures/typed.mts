import {checked, EIO_Pulls_checked, Step_Pulls_checked} from "@example/pulls";
import {exercise} from "./calls.mjs";
function payload(error: unknown, step: boolean): string {
	if(step && error instanceof Step_Pulls_checked) {
		const code: "error:Step.Pulls.checked" = error.code;
		if(!code)throw error;
		return error.payload;
	}
	if(!step && error instanceof EIO_Pulls_checked) {
		const code: "error:EIO.Pulls.checked" = error.code;
		if(!code)throw error;
		return error.payload;
	}
	throw error;
}
if(false) {
	// @ts-expect-error The public error payload is a Lean String, not a number.
	const wrong: number = new EIO_Pulls_checked("open").payload;
	// @ts-expect-error Invalid input must not become a guest EIO failure.
	checked("one");
	void wrong;
}
console.log(JSON.stringify(exercise(false,n=>checked(n),payload)));
