using System.IO.Compression;
using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Security.Cryptography;
using System.Text.Json;

// Read CLI metadata, not runtime types: no code or assembly resolver from the release runs here.
const string member = "lib/net8.0/LeanBridge.NativeFin.dll";
using var zip = ZipFile.OpenRead(args.Single());
using var source = zip.Entries.Single(e => e.FullName == member).Open();
using var image = new MemoryStream();
source.CopyTo(image);
image.Position = 0;
using var pe = new PEReader(image);
var md = pe.GetMetadataReader();
var api = md.TypeDefinitions.Select(md.GetTypeDefinition).Single(t =>
    md.GetString(t.Namespace) == "LeanBridge.NativeFin" && md.GetString(t.Name) == "Api"
    && (t.Attributes & TypeAttributes.VisibilityMask) == TypeAttributes.Public);
var methods = new SortedDictionary<string, string[]>();
foreach (var method in api.GetMethods().Select(md.GetMethodDefinition)) {
    if ((method.Attributes & MethodAttributes.MemberAccessMask) != MethodAttributes.Public) continue;
    var sig = md.GetBlobReader(method.Signature);
    var header = sig.ReadSignatureHeader();
    if (header.IsGeneric || header.IsInstance || (method.Attributes & MethodAttributes.Static) == 0)
        throw new InvalidDataException("Expected a public static entry point");
    int count = sig.ReadCompressedInteger();
    var types = new string[count + 1]; // return type followed by parameters
    for (int i = 0; i < types.Length; i++) {
        var code = sig.ReadSignatureTypeCode();
        if (code == SignatureTypeCode.String) { types[i] = "System.String"; continue; }
        if (code != SignatureTypeCode.TypeHandle) throw new InvalidDataException(code.ToString());
        var t = md.GetTypeReference((TypeReferenceHandle)sig.ReadTypeHandle());
        types[i] = md.GetString(t.Namespace) + "." + md.GetString(t.Name);
        var dep = md.GetAssemblyReference((AssemblyReferenceHandle)t.ResolutionScope);
        if (md.GetString(dep.Name) != "System.Runtime.Numerics") throw new InvalidDataException("Unexpected type assembly");
    }
    if (sig.RemainingBytes != 0) throw new InvalidDataException("Trailing signature bytes");
    methods.Add(md.GetString(method.Name), types);
}
Console.WriteLine(JsonSerializer.Serialize(new {member, assembly = Convert.ToHexString(SHA256.HashData(image.ToArray())).ToLowerInvariant(), methods}));
