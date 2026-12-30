using VoGraph;

namespace Caller;

/// <summary>
/// A source check on what the client reads from the installed headers. The
/// client works out every struct layout itself. The package ships
/// metadata/sizes.txt: the size, alignment and field offsets its C compiler
/// measured. This compares the two for every type.
/// </summary>
internal static class LayoutSuite
{
    public static void Run(string root)
    {
        var package = Check.Package(root);
        var schema = package.Schema;
        var rows = File.ReadAllLines(Path.Combine(package.Root, "metadata/sizes.txt")).Where(row => row.Length > 0).ToArray();
        var fields = 0;
        foreach (var row in rows)
        {
            var parts = row.Split(' ');
            var type = schema.Types[parts[0]];
            Check.That(type.Size == int.Parse(parts[1]), $"{parts[0]} has the measured size");
            Check.That(type.Align == int.Parse(parts[2]), $"{parts[0]} has the measured alignment");
            foreach (var entry in parts.Skip(3))
            {
                var (path, offset) = (entry.Split('=')[0], int.Parse(entry.Split('=')[1]));
                // A path such as cases.leaf.n walks into the union and its case.
                int? found = path switch { "_bridge_owner" => 0, "_bridge_release" => 8, _ => null };
                var members = type.Fields;
                var steps = new Queue<string>(path.Split('.'));
                while (found is null && steps.Count > 0)
                {
                    var name = steps.Dequeue();
                    var field = members.First(member => member.Name == name);
                    if (field.Cases is null)
                    {
                        found = field.Offset;
                        continue;
                    }
                    var chosen = steps.Dequeue();
                    members = field.Cases.First(item => item.Name == chosen).Fields;
                }
                Check.That(found == offset, $"{parts[0]}.{path} is at the measured offset");
                fields++;
            }
        }
        Check.That(schema.Types.Count == rows.Length, "the client read exactly the measured types");
        // Every operation the header declares is exported by the loaded library.
        foreach (var operation in schema.Operations.Values)
        {
            Check.That(package.Export("copies", operation.Symbol) != 0, $"{operation.Symbol} is exported");
            Check.That(operation.Parameters.Append(operation.Result).All(schema.Types.ContainsKey), $"{operation.Symbol} uses known types");
        }
        var missing = false;
        try
        {
            package.Export("copies", "probe_no_such_function");
        }
        catch (EntryPointNotFoundException)
        {
            missing = true;
        }
        Check.That(missing, "a function the library lacks is refused");
        var (copies, views) = package.RuntimeIdentities();
        Check.That(copies == views && copies != 0, "both libraries use one Lean runtime");
        var kinds = schema.Types.Values.GroupBy(type => type.Kind.ToString().ToLowerInvariant()).OrderBy(group => group.Key, StringComparer.Ordinal).ToDictionary(group => group.Key, group => (object?)group.Count());
        Check.Report("layout", new() { ["types"] = rows.Length, ["fields"] = fields, ["operations"] = schema.Operations.Count, ["kinds"] = kinds });
    }
}
