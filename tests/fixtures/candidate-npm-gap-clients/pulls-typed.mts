import {checked, EIO_Pulls_checked, sequence, Step_Pulls_checked} from "@example/pulls";
import {exercise} from "./calls.mjs";
const cursor: IterableIterator<number> & {return(): IteratorResult<number>} = sequence(3);
const seen: number[] = [];
for (const item of cursor) { seen.push(item); if (item === 1) break; }
if (seen.join() !== "0,1" || !cursor.return().done) throw Error("Typed early close");
const phases: string[] = [];
try { checked(0); } catch (error) { if (!(error instanceof EIO_Pulls_checked)) throw error; phases.push(error.payload); }
const failing = checked(1);
failing.next();
try { failing.next(); } catch (error) { if (!(error instanceof Step_Pulls_checked)) throw error; phases.push(error.payload); }
if (phases.join() !== "open,pull λ") throw Error("Typed failure phase");
function invalid() {
    // @ts-expect-error Pulls is an immediate iterator, not an asynchronous one.
    return cursor[Symbol.asyncIterator]();
}
void invalid;
console.log(JSON.stringify({seen,phases,observed: exercise(false)}));
