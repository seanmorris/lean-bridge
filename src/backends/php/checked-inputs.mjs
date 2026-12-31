/** @file Share checked-input factories and rejection metadata between native PHP projections. */

/**
 * Name the class after its ordinary operation.
 *
 * @param {{publicName: string, checkedName?: string}} fn - PHP function descriptor.
 */
export const inputName = fn => fn.checkedName ?? fn.publicName[0].toUpperCase() + fn.publicName.slice(1) + "Input";

/**
 * Add structured rejection details to a package's existing exception.
 *
 * @param {string} source - PHP value declarations.
 */
export const withIssue = source => source.replace("extends \\RuntimeException {}", String.raw`extends \RuntimeException
{
    /** A rejected Lean input, or null for other failures. The argument and list indexes start at zero.
     * @var array{status:int,kind:string,code:string,argument:int,path:list<int|string>,parameters:array}|null */
    public readonly ?array $issue;
    public function __construct(string $message = '', int $code = 0, ?\Throwable $previous = null, ?array $issue = null) {
        parent::__construct($message, $code, $previous);
        $this->issue = $issue;
    }
}`);

/**
 * Keep original values in a private snapshot. A normalizing constructor
 * must never receive its own output in place of the caller's input.
 *
 * @param {{fn: {publicName: string, checkedName?: string, parameterNames: string[]}, parent: string, params: string, args: string, docs: string, probe: string, result: {docType: string, publicType: string}, defaults?: string[]}} options - Names, signature, types, and native probe expression.
 */
export const checkedClass = options => {
	const { fn, parent, params, args, docs, probe, result, defaults = [] } = options;
	const prepare = fn.checkedName
		? `        if (\\func_num_args() !== ${fn.parameterNames.length}) throw new \\ArgumentCountError('Wrong checked input arity');\n`
		: defaults.length ? defaults.join("\n") + "\n" : "";
	return String.raw`/** Inputs accepted by the Lean checks for ${fn.publicName}. */
final class ${inputName(fn)}
{
    private static ?\WeakMap $inputs = null;
    private function __construct() {}
    private function __clone() {}
    public function __serialize(): array { throw new \LogicException('Checked inputs cannot be serialized'); }
    public function __unserialize(array $data): void { throw new \LogicException('Checked inputs cannot be restored'); }

    /** Check the inputs without running ${fn.publicName}. Throws LeanBridgeError if Lean rejects them.
${docs}
     */
    public static function create(${params}): self {
${prepare}        return self::save(${probe});
    }

    /** Return the rejection instead of throwing it. Type and runtime errors still throw.
${docs}
     */
    public static function tryCreate(${params}): self|${parent}LeanBridgeError {
${prepare}        try { return self::create(${args}); }
        catch (${parent}LeanBridgeError $error) {
            if ($error->issue === null) throw $error;
            return $error;
        }
    }

    private static function save(array $inputs): self {
        $key = new self();
        self::$inputs ??= new \WeakMap();
        self::$inputs[$key] = $inputs;
        return $key;
    }

    /** Run ${fn.publicName} with a private copy of the inputs.
     * @return ${result.docType}
     */
    public function run(): ${result.publicType} {
        if (!isset(self::$inputs[$this])) throw new \LogicException('Unrecognized checked input');
        return ${parent}${fn.publicName}(...self::$inputs[$this]);
    }
}`;
};
