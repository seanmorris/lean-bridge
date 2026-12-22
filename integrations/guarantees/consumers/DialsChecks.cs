using System;
using LeanBridge.Dials;

foreach (var item in Api.Sequence(limit: 4))
{
    if (item == 1) break;
}
if (Api.Counts() != 10201) throw new Exception("Expected one open, two pulls, and one close");
try { using var cursor = Api.Checked(0); throw new Exception("Accepted zero"); }
catch (DeclaredError<string> e) when (e.Payload == "factory") { }
try { foreach (var n in Api.Checked(2)) { } throw new Exception("Missing step failure"); }
catch (DeclaredError<string> e) when (e.Payload == "step") { }
if (Api.Counts() != 20502) throw new Exception("Missing close after failed pull");
