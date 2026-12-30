using Caller;

// One mode per process: `Caller MODE PACKAGE_ROOT [more]`.
if (args.Length < 2)
{
    Console.Error.WriteLine("Use: Caller MODE PACKAGE_ROOT [more]");
    return 2;
}
switch (args[0])
{
    case "layout": LayoutSuite.Run(args[1]); break;
    case "copies": CopiesSuite.Run(args[1]); break;
    case "dictionaries": DictionariesSuite.Run(args[1]); break;
    case "views": ViewsSuite.Run(args[1]); break;
    case "disposal": DisposalSuite.Run(args[1]); break;
    case "isolation": IsolationSuite.Run(args[1], args[2]); break;
    case "dedicated": IsolationSuite.Dedicated(args[1]); break;
    case "faults": Faults.Run(args[1], args[2]); break;
    case "unload": return Faults.Unload(args[1], args[2]);
    default:
        Console.Error.WriteLine($"Unknown mode {args[0]}");
        return 2;
}
return 0;
