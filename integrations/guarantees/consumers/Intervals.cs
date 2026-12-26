using System;
using System.Runtime.CompilerServices;
using LeanBridge.Intervals;
using LeanBridge.Intervals.Checked;

static void Check(bool valid)
{
    if (!valid) throw new Exception("Checked interval contract failed");
}

static T Expect<T>(Action action) where T : Exception
{
    try { action(); }
    catch (T failure) { return failure; }
    throw new Exception("Expected " + typeof(T).Name);
}

var reversed = new Interval(10, 3);
var good = new Interval(3, 10);
var failure = Expect<ValidationException>(() => WidthInput.Create(reversed));
Check(failure.Issue is { Kind: IssueKind.Rejected, Argument: 0, Code: "interval.reversed", Path: ["hi"] });
Check(!WidthsInput.TryCreate([[good], [good, good, reversed]], out var rejected, out var issue)
    && rejected == null && issue is { Argument: 0, Code: "interval.reversed", Path: [1, 2, "hi"] });
Check(!WidthInput.TryCreate(new Interval(-1, 0), out _, out issue)
    && issue is { Kind: IssueKind.Conversion, Code: null });
Check(!WidthInput.TryCreate(null!, out _, out issue) && issue.Kind == IssueKind.Conversion);
Check(!WidthsInput.TryCreate(new Interval[1_048_577][], out _, out issue) && issue.Kind == IssueKind.Budget);
Expect<ArgumentException>(() => Api.Width(reversed));
Expect<InvalidOperationException>(() => ((WidthInput)RuntimeHelpers.GetUninitializedObject(typeof(WidthInput))).Call());
Interval[][] rows = [[], [good]];
var saved = WidthsInput.Create(rows);
rows[1][0] = reversed;
var result = saved.Call();
Check(result[0].Length == 0 && result[1][0] == 7);
result[1][0] = 23;
Check(saved.Call()[1][0] == 7);
Check(WidthInput.Create(new Interval(10, 10)).Call() == 0);
Check(WidthInput.Create(good).Call() == 7 && Api.Width(good) == 7);
