using System.IO.Compression;
using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Security.Cryptography;
using System.Text.Json;

// Read the ECMA-335 tables, not the bundled C# sources. Never load the candidate assembly.
const string ns = "LeanBridge.OwnedCheckedRecords";
const string member = "lib/net8.0/" + ns + ".dll";
var results = args.Select(file => {
    using var archive = ZipFile.OpenRead(file);
    var entry = archive.Entries.Single(e => e.FullName.EndsWith(".dll", StringComparison.OrdinalIgnoreCase));
    if (entry.FullName != member || entry.Length <= 0 || entry.Length > 8 * 1024 * 1024)
        throw new InvalidDataException("Unexpected managed assembly");
    using var stream = new MemoryStream();
    using (var input = entry.Open()) input.CopyTo(stream);
    var assembly = Convert.ToHexString(SHA256.HashData(stream.ToArray())).ToLowerInvariant();
    stream.Position = 0;
    using var image = new PEReader(stream);
    var md = image.GetMetadataReader();
    if (md.GetString(md.GetAssemblyDefinition().Name) != ns)
        throw new InvalidDataException("Unexpected assembly identity");
    string name(StringHandle h) => md.GetString(h);
    bool visible(MethodDefinitionHandle h) => !h.IsNil &&
        (md.GetMethodDefinition(h).Attributes & MethodAttributes.MemberAccessMask) == MethodAttributes.Public;
    var types = md.TypeDefinitions.Select(md.GetTypeDefinition)
        .Where(t => name(t.Namespace) == ns && (t.Attributes & TypeAttributes.VisibilityMask) == TypeAttributes.Public)
        .ToDictionary(t => name(t.Name));
    object record(TypeDefinition t) => new {
        properties = t.GetProperties().Select(md.GetPropertyDefinition)
            .Where(p => visible(p.GetAccessors().Getter) || visible(p.GetAccessors().Setter))
            .Select(p => name(p.Name)).Order(StringComparer.Ordinal).ToArray(),
        fields = t.GetFields().Select(md.GetFieldDefinition)
            .Where(f => (f.Attributes & FieldAttributes.FieldAccessMask) == FieldAttributes.Public)
            .Select(f => name(f.Name)).Order(StringComparer.Ordinal).ToArray(),
        constructors = t.GetMethods().Where(visible).Select(md.GetMethodDefinition)
            .Where(m => name(m.Name) == ".ctor")
            .Select(m => m.GetParameters().Select(md.GetParameter).Where(p => p.SequenceNumber > 0)
                .OrderBy(p => p.SequenceNumber).Select(p => name(p.Name)).ToArray()).ToArray()
    };
    var methods = types["Api"].GetMethods().Where(visible).Select(md.GetMethodDefinition)
        .Where(m => (m.Attributes & MethodAttributes.Static) != 0)
        .Select(m => name(m.Name)).Where(n => n is "EchoClaim" or "EchoGrant" or "WithClaimCallback"
            or "Serial" or "NewTicket" or "ClaimFor").Distinct().Order(StringComparer.Ordinal).ToArray();
    return new { member, assembly, claim = record(types["Claim"]),
        grant = types.TryGetValue("Grant", out var grant) ? record(grant) : null, methods };
}).ToArray();
Console.WriteLine(JsonSerializer.Serialize(results));
