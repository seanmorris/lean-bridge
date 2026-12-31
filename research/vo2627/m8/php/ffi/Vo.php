<?php

/**
 * A PHP caller for the installed M4 to M6 native packages, through FFI.
 *
 * Nothing here is generated and nothing is copied from the packages. The C
 * declarations are read from the installed headers when the client starts,
 * and every value is converted by walking the C types that FFI reports.
 *
 * The public functions take `mixed` and check their arguments themselves, so
 * a caller with `declare(strict_types=1)` and a caller without it see the
 * same acceptances and the same refusals.
 *
 * PHP forms of the values:
 *   natural number  a non-negative int, or a canonical decimal string
 *   text            a string of valid UTF-8, NUL allowed
 *   array           a list
 *   pair            a list of exactly two items
 *   option          ['tag' => 'none'] or ['tag' => 'some', 'value' => ...]
 *   variant         ['kind' => case name, field => ...]
 *   record          [field => ...] with exactly the declared fields
 * Field and case names are the ones in the installed C headers.
 */

declare(strict_types=1);

namespace Vo;

use FFI;
use FFI\CData;
use FFI\CType;

/** A value the native package refused. `status` is the package's own code. */
final class Refused extends \RuntimeException
{
    public function __construct(public readonly int $status, string $operation)
    {
        parent::__construct("$operation was refused with status $status", $status);
    }
}

/** Exact conversion between PHP numbers and 32-bit limbs, least significant first. */
final class Nat
{
    /** @return list<int> */
    public static function limbs(mixed $value, string $path): array
    {
        if (\is_int($value)) {
            if ($value < 0) {
                throw new \ValueError("$path must not be negative");
            }
            $limbs = [];
            for (; $value > 0; $value >>= 32) {
                $limbs[] = $value & 0xffffffff;
            }
            return $limbs;
        }
        if (!\is_string($value)) {
            throw new \TypeError("$path must be an int or a decimal string");
        }
        // Canonical only: no sign, no leading zero, no spaces, no exponent.
        if ($value !== '0' && !\preg_match('/^[1-9][0-9]*$/D', $value)) {
            throw new \ValueError("$path must be a canonical decimal string");
        }
        // Base 10^9 digits, most significant first, divided down by 2^32.
        $digits = \array_map('intval', \str_split(\str_pad($value, 9 * (int) \ceil(\strlen($value) / 9), '0', STR_PAD_LEFT), 9));
        $limbs = [];
        while ($digits !== [] && !($digits === [0])) {
            $remainder = 0;
            $next = [];
            foreach ($digits as $digit) {
                $current = $remainder * 1000000000 + $digit;
                $quotient = \intdiv($current, 4294967296);
                $remainder = $current % 4294967296;
                if ($next !== [] || $quotient !== 0) {
                    $next[] = $quotient;
                }
            }
            $limbs[] = $remainder;
            $digits = $next;
        }
        return $limbs;
    }

    /** @param list<int> $limbs */
    public static function value(array $limbs): int|string
    {
        if (\count($limbs) === 0) {
            return 0;
        }
        if (\count($limbs) === 1 || (\count($limbs) === 2 && $limbs[1] < 0x80000000)) {
            return $limbs[0] | (($limbs[1] ?? 0) << 32);
        }
        // Base 2^32 limbs, most significant first, divided down by 10^9.
        $words = \array_reverse($limbs);
        $parts = [];
        while ($words !== []) {
            $remainder = 0;
            $next = [];
            foreach ($words as $word) {
                $current = ($remainder << 32) | $word;
                $quotient = \intdiv($current, 1000000000);
                $remainder = $current % 1000000000;
                if ($next !== [] || $quotient !== 0) {
                    $next[] = $quotient;
                }
            }
            $parts[] = $remainder;
            $words = $next;
        }
        $text = (string) \array_pop($parts);
        while ($parts !== []) {
            $text .= \str_pad((string) \array_pop($parts), 9, '0', STR_PAD_LEFT);
        }
        return $text;
    }
}

/** The installed package: its headers, its libraries and one negotiated session. */
final class Package
{
    public readonly FFI $ffi;
    /** @var array<string, string> */
    public readonly array $constants;
    /** @var list<CData> Inputs stay alive here until the call that borrows them returns. */
    private array $held = [];
    private int $depth = 0;

    public function __construct(public readonly string $root, bool $viewsFirst = false)
    {
        if (PHP_INT_SIZE !== 8 || PHP_OS_FAMILY !== 'Linux' || !\extension_loaded('ffi')) {
            throw new \RuntimeException('This client needs 64-bit PHP on Linux with FFI loaded');
        }
        [$code, $this->constants] = self::declarations("$root/include");
        // Load each library for the whole process, then bind every function at once
        // so that the copy and View functions share one set of C types.
        $dl = FFI::cdef('void *dlopen(const char *file, int mode); char *dlerror(void);', 'libdl.so.2');
        $libraries = ['libvo_copies.so', 'libvo_views.so'];
        foreach ($viewsFirst ? \array_reverse($libraries) : $libraries as $name) {
            $path = \realpath("$root/lib/$name");
            if ($path === false || $dl->dlopen($path, 0x2 | 0x100) === null) {
                throw new \RuntimeException("Cannot load $name: " . ($path === false ? 'missing' : FFI::string($dl->dlerror())));
            }
        }
        $this->ffi = FFI::cdef($code);
    }

    /**
     * Turn the installed headers into declarations FFI accepts: no preprocessor
     * lines, no comments, no `extern "C"` wrapper and no inline function bodies.
     *
     * @return array{string, array<string, string>}
     */
    public static function declarations(string $include): array
    {
        $constants = [];
        $code = '';
        foreach (['probe-graph-types.h', 'probe-graph.h', 'probe.h', 'views.h'] as $name) {
            $text = \file_get_contents("$include/$name");
            if ($text === false) {
                throw new \RuntimeException("Missing header $name");
            }
            $text = \preg_replace('~/\*.*?\*/~s', '', $text);
            $lines = [];
            foreach (\explode("\n", $text) as $line) {
                $trimmed = \trim($line);
                if (\preg_match('/^#\s*define\s+(\w+)\s+(.+)$/', $trimmed, $match)) {
                    $constants[$match[1]] = \trim($match[2], '"');
                }
                if ($trimmed === '' || $trimmed[0] === '#' || $trimmed === 'extern "C" {') {
                    continue;
                }
                $lines[] = $line;
            }
            // Drop inline function bodies, and the brace that closed `extern "C"`.
            $kept = '';
            $level = 0;
            $skipping = false;
            foreach ($lines as $line) {
                if (!$skipping && $level === 0 && \str_starts_with($line, 'static inline')) {
                    $skipping = true;
                }
                $opens = \substr_count($line, '{');
                $closes = \substr_count($line, '}');
                if (!$skipping && $level === 0 && \trim($line) === '}') {
                    continue;
                }
                if (!$skipping) {
                    $kept .= $line . "\n";
                }
                $level += $opens - $closes;
                if ($skipping && $level === 0 && $closes > 0) {
                    $skipping = false;
                }
            }
            $code .= $kept;
        }
        return [$code, $constants];
    }

    public function type(string $name): CType
    {
        return $this->ffi->type($name);
    }

    /** Allocate zeroed C storage that lives until `release()`. */
    public function make(CType|string $type): CData
    {
        return $this->held[] = $this->ffi->new($type);
    }

    public function release(): void
    {
        $this->held = [];
        $this->depth = 0;
    }

    private static function fields(CType $type): array
    {
        return \array_values(\array_diff($type->getStructFieldNames(), ['_bridge_owner', '_bridge_release']));
    }

    private static function isStruct(CType $type): bool
    {
        return $type->getKind() === CType::TYPE_STRUCT;
    }

    /**
     * Write a PHP value into C storage of the given struct type.
     */
    public function write(CData $target, mixed $value, string $path = 'value'): void
    {
        if (++$this->depth > 1000) {
            $this->depth = 0;
            throw new \ValueError("$path is nested more than 1,000 levels deep or contains itself");
        }
        $type = FFI::typeof($target);
        $fields = self::fields($type);
        $field = static fn(string $name): CType => $type->getStructFieldType($name);
        if ($fields === ['data', 'length']) {
            $element = $field('data')->getPointerType();
            if (!self::isStruct($element)) {
                $this->writeScalar($target, $element, $value, $path);
            } else {
                if (!\is_array($value) || !\array_is_list($value)) {
                    throw new \TypeError("$path must be a list");
                }
                $count = \count($value);
                if ($count > 0) {
                    $items = $this->make(FFI::arrayType($element, [$count]));
                    foreach ($value as $index => $item) {
                        $this->write($items[$index], $item, "{$path}[$index]");
                    }
                    $target->data = FFI::addr($items[0]);
                }
                $target->length = $count;
            }
        } elseif ($fields === ['has_value', 'value']) {
            $tag = \is_array($value) ? ($value['tag'] ?? null) : null;
            $expected = $tag === 'some' ? 2 : 1;
            if (!\in_array($tag, ['none', 'some'], true) || \count($value) !== $expected
                || ($tag === 'some' && !\array_key_exists('value', $value))) {
                throw new \TypeError("$path must be ['tag' => 'none'] or ['tag' => 'some', 'value' => ...]");
            }
            if ($tag === 'some') {
                $inner = $field('value');
                if ($inner->getKind() === CType::TYPE_POINTER) {
                    $pointee = $this->make($inner->getPointerType());
                    $this->write($pointee, $value['value'], "$path.value");
                    $target->value = FFI::addr($pointee);
                } else {
                    $this->write($target->value, $value['value'], "$path.value");
                }
                $target->has_value = 1;
            }
        } elseif ($fields === ['fst', 'snd']) {
            if (!\is_array($value) || !\array_is_list($value) || \count($value) !== 2) {
                throw new \TypeError("$path must be a list of two items");
            }
            $this->write($target->fst, $value[0], "{$path}[0]");
            $this->write($target->snd, $value[1], "{$path}[1]");
        } elseif ($fields === ['kind', 'cases']) {
            $cases = $field('cases');
            $names = $cases->getStructFieldNames();
            $kind = \is_array($value) ? ($value['kind'] ?? null) : null;
            $index = \is_string($kind) ? \array_search($kind, $names, true) : false;
            if ($index === false) {
                throw new \TypeError("$path must name one of: " . \implode(', ', $names));
            }
            $body = $value;
            unset($body['kind']);
            $target->kind = $index;
            $this->writeFields($target->cases->{$kind}, $cases->getStructFieldType($kind), $body, $path);
        } else {
            if (!\is_array($value)) {
                throw new \TypeError("$path must be an array of fields");
            }
            $this->writeFields($target, $type, $value, $path);
        }
        --$this->depth;
    }

    private function writeFields(CData $target, CType $type, array $value, string $path): void
    {
        $fields = self::fields($type);
        // The same fields in any order. An int key is never a field name.
        $given = \array_keys($value);
        if (\count($given) !== \count($fields) || \array_diff($fields, \array_filter($given, 'is_string')) !== []) {
            throw new \TypeError("$path must have exactly the fields: " . \implode(', ', $fields));
        }
        foreach ($fields as $name) {
            $inner = $type->getStructFieldType($name);
            if ($inner->getKind() === CType::TYPE_POINTER) {
                $pointee = $this->make($inner->getPointerType());
                $this->write($pointee, $value[$name], "$path.$name");
                $target->{$name} = FFI::addr($pointee);
            } else {
                $this->write($target->{$name}, $value[$name], "$path.$name");
            }
        }
    }

    private function writeScalar(CData $target, CType $element, mixed $value, string $path): void
    {
        if ($element->getSize() === 1) {
            if (!\is_string($value)) {
                throw new \TypeError("$path must be a string");
            }
            if (!\preg_match('//u', $value)) {
                throw new \ValueError("$path must be valid UTF-8");
            }
            $length = \strlen($value);
            if ($length > 0) {
                $bytes = $this->make("char[$length]");
                FFI::memcpy($bytes, $value, $length);
                $target->data = $this->ffi->cast('char *', FFI::addr($bytes));
            }
            $target->length = $length;
            return;
        }
        $limbs = Nat::limbs($value, $path);
        $count = \count($limbs);
        if ($count > 0) {
            $words = $this->make("uint32_t[$count]");
            foreach ($limbs as $index => $limb) {
                $words[$index] = $limb;
            }
            $target->data = $this->ffi->cast('uint32_t *', FFI::addr($words));
        }
        $target->length = $count;
    }

    /** Copy a C value out into detached PHP data. */
    public function read(CData $source): mixed
    {
        $type = FFI::typeof($source);
        $fields = self::fields($type);
        $field = static fn(string $name): CType => $type->getStructFieldType($name);
        if ($fields === ['data', 'length']) {
            $element = $field('data')->getPointerType();
            $length = $source->length;
            if (!self::isStruct($element)) {
                if ($element->getSize() === 1) {
                    return $length === 0 ? '' : FFI::string($source->data, $length);
                }
                $limbs = [];
                for ($index = 0; $index < $length; ++$index) {
                    $limbs[] = $source->data[$index];
                }
                return Nat::value($limbs);
            }
            $items = [];
            for ($index = 0; $index < $length; ++$index) {
                $items[] = $this->read($source->data[$index]);
            }
            return $items;
        }
        if ($fields === ['has_value', 'value']) {
            if ($source->has_value === 0) {
                return ['tag' => 'none'];
            }
            $inner = $field('value')->getKind() === CType::TYPE_POINTER ? $source->value[0] : $source->value;
            return ['tag' => 'some', 'value' => $this->read($inner)];
        }
        if ($fields === ['fst', 'snd']) {
            return [$this->read($source->fst), $this->read($source->snd)];
        }
        if ($fields === ['kind', 'cases']) {
            $cases = $field('cases');
            $kind = $cases->getStructFieldNames()[$source->kind];
            return ['kind' => $kind] + $this->readFields($source->cases->{$kind}, $cases->getStructFieldType($kind));
        }
        return $this->readFields($source, $type);
    }

    private function readFields(CData $source, CType $type): array
    {
        $value = [];
        foreach (self::fields($type) as $name) {
            $inner = $type->getStructFieldType($name)->getKind() === CType::TYPE_POINTER ? $source->{$name}[0] : $source->{$name};
            $value[$name] = $this->read($inner);
        }
        return $value;
    }

    /** Release what a successful call put in an output, and zero the output. */
    public function clear(CData $output): void
    {
        $owner = $output->_bridge_owner;
        $release = $output->_bridge_release;
        FFI::memset($output, 0, FFI::sizeof($output));
        if ($owner !== null && $release !== null) {
            $release($owner);
        }
    }

    /** Whether every byte of an output is still zero. */
    public function untouched(CData $output): bool
    {
        return FFI::string(FFI::addr($output), FFI::sizeof($output)) === \str_repeat("\0", FFI::sizeof($output));
    }
}

/** The copy operations of the M4 package and the dictionary operations of M5. */
final class Copies
{
    /** @var array<string, array{list<CType>, CType}> */
    private array $signatures = [];
    public int $calls = 0;

    public function __construct(public readonly Package $package)
    {
        // Parameter and result types of every probe_*_graph function, from the header.
        $header = \file_get_contents($package->root . '/include/probe-graph.h');
        \preg_match_all('/^uint32_t probe_(\w+)_graph\((.*)\);$/m', $header, $matches, PREG_SET_ORDER);
        foreach ($matches as [, $name, $arguments]) {
            $types = \array_map(
                static fn(string $argument): string => \preg_replace('/^const\s+|\s*\*\w+$/', '', \trim($argument)),
                \explode(',', $arguments)
            );
            $result = $package->type(\array_pop($types));
            $this->signatures[$name] = [\array_map($package->type(...), $types), $result];
        }
        $status = $package->ffi->probe_open((int) \rtrim($package->constants['PROBE_ABI'], 'u'), $package->constants['PROBE_ID']);
        if ($status !== 0) {
            throw new Refused($status, 'probe_open');
        }
    }

    /** @return list<string> */
    public function operations(): array
    {
        return \array_keys($this->signatures);
    }

    public function live(): int
    {
        return $this->package->ffi->probe_live();
    }

    public function failAfter(int $count): void
    {
        $this->package->ffi->probe_fail_after($count);
    }

    /**
     * Call one operation by its C name, for example `nat_chain`.
     */
    public function call(mixed $operation, mixed ...$arguments): mixed
    {
        if (!\is_string($operation) || !isset($this->signatures[$operation])) {
            throw new \TypeError('Unknown operation');
        }
        [$parameters, $result] = $this->signatures[$operation];
        if (\count($arguments) !== \count($parameters) || !\array_is_list($arguments)) {
            throw new \ArgumentCountError("$operation takes " . \count($parameters) . ' arguments');
        }
        $package = $this->package;
        try {
            $inputs = [];
            foreach ($parameters as $index => $type) {
                $input = $package->make($type);
                $package->write($input, $arguments[$index], "$operation.argument$index");
                $inputs[] = FFI::addr($input);
            }
            $output = $package->ffi->new($result);
            ++$this->calls;
            $status = $package->ffi->{"probe_{$operation}_graph"}(...[...$inputs, FFI::addr($output)]);
            if ($status !== 0) {
                if (!$package->untouched($output)) {
                    throw new \LogicException("$operation changed its output while refusing");
                }
                throw new Refused($status, $operation);
            }
            try {
                return $package->read($output);
            } finally {
                $package->clear($output);
                $package->clear($output);
            }
        } finally {
            $package->release();
        }
    }
}

/** One live value. It closes itself when PHP destroys the object. */
final class View
{
    public function __construct(private readonly Views $views, public CData $token)
    {
    }

    public function isOpen(): bool
    {
        return $this->token->slot !== 0 || $this->token->seal !== 0 || $this->token->generation !== 0;
    }

    public function close(): void
    {
        $this->views->check($this->views->ffi->vo_close($this->views->runtime, FFI::addr($this->token)), 'vo_close');
    }

    /** A plain copy of the token, as a caller might keep by mistake. */
    public function copy(): self
    {
        $token = $this->views->ffi->new('vo_view');
        FFI::memcpy($token, $this->token, FFI::sizeof($token));
        return new self($this->views, $token);
    }

    /** Forget the token without closing it, so that destruction does nothing. */
    public function forget(): void
    {
        FFI::memset($this->token, 0, FFI::sizeof($this->token));
    }

    public function __destruct()
    {
        if ($this->views->isOpen() && $this->isOpen()) {
            $this->views->ffi->vo_close($this->views->runtime, FFI::addr($this->token));
        }
    }
}

/** The live View operations of the M6 package. */
final class Views
{
    public const OK = 0, INVALID = 1, LIMIT = 2, ALLOC = 3, REJECTED = 4, STALE = 5, MISSING = 6, BUSY = 7;
    public const CHECKED = 1, TREE = 2, ENTRIES = 3, NESTED = 4, ENTRY_TREES = 5, HASH_TREES = 6, NESTED_TREES = 7;
    private const ROOTS = [
        self::CHECKED => ['vo_checked', 'probe_checked_nat_t', false],
        self::TREE => ['vo_tree', 'probe_tree_t', false],
        self::ENTRIES => ['vo_entries', 'probe_tree_entries_t', true],
        self::ENTRY_TREES => ['vo_entries', 'probe_tree_entries_t', true],
        self::HASH_TREES => ['vo_entries', 'probe_tree_entries_t', true],
        self::NESTED => ['vo_nested', 'probe_nested_tree_t', true],
        self::NESTED_TREES => ['vo_nested', 'probe_nested_tree_t', true],
    ];
    private const SNAPSHOTS = [
        'checked' => 'probe_checked_nat_t', 'tree' => 'probe_tree_t',
        'entries' => 'probe_tree_entries_t', 'nested' => 'probe_nested_tree_t',
    ];

    public readonly FFI $ffi;
    public CData $runtime;
    private CData $holder;
    /** @var array<int, View> One independent owner for each active visit. */
    private array $visits = [];
    /** @var array<int, self> Only contexts with callbacks in progress. */
    private static array $active = [];
    private static bool $registered = false;

    public function __construct(public readonly Package $package)
    {
        $this->ffi = $package->ffi;
        $this->holder = $this->ffi->new('vo_runtime *');
        $status = $this->ffi->vo_open(
            (int) \rtrim($package->constants['VO_ABI'], 'u'),
            $package->constants['VO_COMPONENT'],
            FFI::addr($this->holder)
        );
        if ($status !== self::OK) {
            throw new Refused($status, 'vo_open');
        }
        $this->runtime = $this->holder;
        if (!self::$registered) {
            // PHP skips finally on exit and some fatal errors. Release the extra
            // owners before later shutdown handlers inspect the original roots.
            \register_shutdown_function(static function (): void {
                foreach (self::$active as $context) {
                    foreach ($context->visits as $held) {
                        $held->close();
                    }
                    $context->visits = [];
                }
                self::$active = [];
            });
            self::$registered = true;
        }
    }

    public function isOpen(): bool
    {
        return !FFI::isNull($this->holder);
    }

    public function check(int $status, string $operation): void
    {
        if ($status !== self::OK) {
            throw new Refused($status, $operation);
        }
    }

    private function fresh(): CData
    {
        return $this->ffi->new('vo_view');
    }

    private static function site(mixed $site): int
    {
        if (!\is_int($site)) {
            throw new \TypeError('A site is one of the Views constants');
        }
        return $site;
    }

    private static function index(mixed $index): int
    {
        if (!\is_int($index) || $index < 0 || $index > 0xffffffff) {
            throw new \TypeError('An index is a non-negative int below 2^32');
        }
        return $index;
    }

    /** A key is a string in both typing modes. Nothing is coerced to one. */
    private function key(mixed $key): CData
    {
        if (!\is_string($key)) {
            throw new \TypeError('A key must be a string');
        }
        $text = $this->package->make('probe_scalar_string_t');
        $length = \strlen($key);
        if ($length > 0) {
            $bytes = $this->package->make("char[$length]");
            FFI::memcpy($bytes, $key, $length);
            $text->data = $this->ffi->cast('char *', FFI::addr($bytes));
        }
        $text->length = $length;
        return $text;
    }

    private function finish(int $status, string $operation, CData $token): View
    {
        $this->package->release();
        if ($status !== self::OK) {
            if (FFI::string(FFI::addr($token), FFI::sizeof($token)) !== \str_repeat("\0", FFI::sizeof($token))) {
                throw new \LogicException("$operation changed its output while refusing");
            }
            throw new Refused($status, $operation);
        }
        return new View($this, $token);
    }

    /** Root a PHP value at one of the seven sites. */
    public function root(mixed $site, mixed $value): View
    {
        $site = self::site($site);
        if (!isset(self::ROOTS[$site])) {
            throw new \ValueError('Unknown site');
        }
        [$function, $type, $sited] = self::ROOTS[$site];
        $token = $this->fresh();
        try {
            $input = $this->package->make($type);
            $this->package->write($input, $value);
            $arguments = $sited ? [$this->runtime, $site, FFI::addr($input)] : [$this->runtime, FFI::addr($input)];
            $status = $this->ffi->{$function}(...[...$arguments, FFI::addr($token)]);
        } finally {
            $this->package->release();
        }
        return $this->finish($status, $function, $token);
    }

    /** Call a root function with a site it does not serve. */
    public function rootAt(string $function, mixed $site, mixed $value): View
    {
        $type = $function === 'vo_entries' ? 'probe_tree_entries_t' : 'probe_nested_tree_t';
        $token = $this->fresh();
        try {
            $input = $this->package->make($type);
            $this->package->write($input, $value);
            $status = $this->ffi->{$function}($this->runtime, self::site($site), FFI::addr($input), FFI::addr($token));
        } finally {
            $this->package->release();
        }
        return $this->finish($status, $function, $token);
    }

    public function retain(View $view): View
    {
        $token = $this->fresh();
        return $this->finish($this->ffi->vo_retain($this->runtime, $view->token, FFI::addr($token)), 'vo_retain', $token);
    }

    public function pass(mixed $site, View $view): View
    {
        $token = $this->fresh();
        return $this->finish($this->ffi->vo_pass($this->runtime, self::site($site), $view->token, FFI::addr($token)), 'vo_pass', $token);
    }

    public function child(View $view, mixed $index): View
    {
        $token = $this->fresh();
        return $this->finish($this->ffi->vo_child($this->runtime, $view->token, self::index($index), FFI::addr($token)), 'vo_child', $token);
    }

    public function lookup(View $view, mixed $key): View
    {
        $token = $this->fresh();
        return $this->finish($this->ffi->vo_lookup($this->runtime, $view->token, FFI::addr($this->key($key)), FFI::addr($token)), 'vo_lookup', $token);
    }

    public function insert(View $view, mixed $key, View $next): View
    {
        $token = $this->fresh();
        $status = $this->ffi->vo_insert($this->runtime, $view->token, FFI::addr($this->key($key)), $next->token, FFI::addr($token));
        return $this->finish($status, 'vo_insert', $token);
    }

    public function remove(View $view, mixed $key): View
    {
        $token = $this->fresh();
        return $this->finish($this->ffi->vo_remove($this->runtime, $view->token, FFI::addr($this->key($key)), FFI::addr($token)), 'vo_remove', $token);
    }

    public function replaceFields(View $view, mixed $value): View
    {
        $token = $this->fresh();
        try {
            $input = $this->package->make('probe_checked_nat_t');
            $this->package->write($input, $value);
            $status = $this->ffi->vo_replace_fields($this->runtime, $view->token, FFI::addr($input), FFI::addr($token));
        } finally {
            $this->package->release();
        }
        return $this->finish($status, 'vo_replace_fields', $token);
    }

    public function replaceElement(View $view, mixed $index, View $next): View
    {
        $token = $this->fresh();
        $status = $this->ffi->vo_replace_element($this->runtime, $view->token, self::index($index), $next->token, FFI::addr($token));
        return $this->finish($status, 'vo_replace_element', $token);
    }

    public function replaceVariant(View $view, View $next): View
    {
        $token = $this->fresh();
        return $this->finish($this->ffi->vo_replace_variant($this->runtime, $view->token, $next->token, FFI::addr($token)), 'vo_replace_variant', $token);
    }

    /** A detached copy of the value, as plain PHP data. `shape` names its C type. */
    public function snapshot(View $view, mixed $shape): mixed
    {
        if (!\is_string($shape) || !isset(self::SNAPSHOTS[$shape])) {
            throw new \TypeError('A shape is checked, tree, entries or nested');
        }
        $output = $this->ffi->new(self::SNAPSHOTS[$shape]);
        $status = $this->ffi->{"vo_snapshot_$shape"}($this->runtime, $view->token, FFI::addr($output));
        if ($status !== self::OK) {
            if (!$this->package->untouched($output)) {
                throw new \LogicException('A refused snapshot changed its output');
            }
            throw new Refused($status, "vo_snapshot_$shape");
        }
        try {
            return $this->package->read($output);
        } finally {
            $this->package->clear($output);
        }
    }

    /** @return array{kind: int, size: int} */
    public function info(View $view): array
    {
        $kind = $this->ffi->new('uint32_t');
        $size = $this->ffi->new('uint32_t');
        $this->check($this->ffi->vo_info($this->runtime, $view->token, FFI::addr($kind), FFI::addr($size)), 'vo_info');
        return ['kind' => $kind->cdata, 'size' => $size->cdata];
    }

    /**
     * Never call PHP through a live C callback frame. Retain on entry, return
     * from FFI, then invoke the user. A closing parent cannot free this owner.
     */
    public function visit(View $view, callable $callback): void
    {
        if (\count($this->visits) >= 128) {
            throw new Refused(self::LIMIT, 'visit');
        }
        $held = $this->retain($view);
        $key = \spl_object_id($held);
        $this->visits[$key] = $held;
        unset($held);
        self::$active[\spl_object_id($this)] = $this;
        try {
            $callback();
        } finally {
            if (isset($this->visits[$key])) {
                $this->visits[$key]->close();
                unset($this->visits[$key]);
            }
            if (!$this->visits) {
                unset(self::$active[\spl_object_id($this)]);
            }
        }
    }

    /** Move an owner into a ticket. The source view is zeroed. */
    public function transfer(View $view): View
    {
        $ticket = $this->fresh();
        return $this->finish($this->ffi->vo_transfer($this->runtime, FFI::addr($view->token), FFI::addr($ticket)), 'vo_transfer', $ticket);
    }

    /** Take the owner a ticket carries. The ticket is zeroed. */
    public function take(View $ticket): View
    {
        $token = $this->fresh();
        return $this->finish($this->ffi->vo_take($this->runtime, FFI::addr($ticket->token), FFI::addr($token)), 'vo_take', $token);
    }

    public function failAfter(int $count): void
    {
        $this->ffi->vo_fail_after($this->runtime, $count);
    }

    /** @return array{owners: int, live: int, snapshots: int, passes: int} */
    public function counts(): array
    {
        return [
            'owners' => $this->ffi->vo_owners($this->runtime), 'live' => $this->ffi->vo_live($this->runtime),
            'snapshots' => $this->ffi->vo_snapshots($this->runtime), 'passes' => $this->ffi->vo_passes($this->runtime),
        ];
    }

    /** Destroy the context. Returns the package's status and never throws. */
    public function destroy(): int
    {
        if ($this->visits) {
            return self::BUSY;
        }
        return $this->ffi->vo_destroy(FFI::addr($this->holder));
    }

    public function __destruct()
    {
        if (isset($this->holder) && $this->isOpen()) {
            $this->destroy();
        }
    }
}
