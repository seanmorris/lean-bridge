<?php

/**
 * A PHP caller for the wasm32 build of the M4 to M6 packages, inside PHP-Wasm.
 *
 * PHP-Wasm has no FFI. Two small Zend extensions, vo_copies and vo_views,
 * each link one half of the package and give PHP blocks of memory and calls
 * by name. Everything else happens here: the client reads the installed
 * headers, works out each struct layout by the C rules for wasm32, and
 * writes and reads every value as bytes.
 *
 * The classes and methods are those of the FFI client in ../../php/ffi/Vo.php,
 * so the same suites run against both. The public functions take `mixed` and
 * check their arguments themselves, so a caller with `declare(strict_types=1)`
 * and a caller without it see the same acceptances and the same refusals.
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
 *
 * An int has 32 bits here. A natural number above 2,147,483,647 comes back
 * as a decimal string, and an address is an int that may be negative.
 */

declare(strict_types=1);

namespace Vo;

/** A value the package refused. `status` is the package's own code. */
final class Refused extends \RuntimeException
{
    public function __construct(public readonly int $status, string $operation)
    {
        parent::__construct("$operation was refused with status $status", $status);
    }
}

/**
 * Exact conversion between PHP numbers and base-65,536 digits, least
 * significant first. Two digits make one of the package's 32-bit limbs.
 * No step leaves the range of a 32-bit int.
 */
final class Nat
{
    /** @return list<int> */
    public static function digits(mixed $value, string $path): array
    {
        if (\is_int($value)) {
            if ($value < 0) {
                throw new \ValueError("$path must not be negative");
            }
            $digits = [$value & 0xffff, ($value >> 16) & 0xffff];
        } else {
            if (!\is_string($value)) {
                throw new \TypeError("$path must be an int or a decimal string");
            }
            // Canonical only: no sign, no leading zero, no spaces, no exponent.
            if ($value !== '0' && !\preg_match('/^[1-9][0-9]*$/D', $value)) {
                throw new \ValueError("$path must be a canonical decimal string");
            }
            // Base 10^4 groups, most significant first, divided down by 65,536.
            $groups = \array_map('intval', \str_split(\str_pad($value, 4 * \intdiv(\strlen($value) + 3, 4), '0', STR_PAD_LEFT), 4));
            $digits = [];
            while ($groups !== [] && $groups !== [0]) {
                $remainder = 0;
                $next = [];
                foreach ($groups as $group) {
                    $current = $remainder * 10000 + $group;
                    $quotient = \intdiv($current, 65536);
                    $remainder = $current % 65536;
                    if ($next !== [] || $quotient !== 0) {
                        $next[] = $quotient;
                    }
                }
                $digits[] = $remainder;
                $groups = $next;
            }
        }
        while ($digits !== [] && $digits[\count($digits) - 1] === 0) {
            \array_pop($digits);
        }
        return $digits;
    }

    /** @param list<int> $digits */
    public static function value(array $digits): int|string
    {
        while ($digits !== [] && $digits[\count($digits) - 1] === 0) {
            \array_pop($digits);
        }
        $count = \count($digits);
        if ($count === 0) {
            return 0;
        }
        if ($count === 1 || ($count === 2 && $digits[1] < 0x8000)) {
            return $digits[0] | (($digits[1] ?? 0) << 16);
        }
        // Base 65,536 digits, most significant first, divided down by 10^4.
        $words = \array_reverse($digits);
        $parts = [];
        while ($words !== []) {
            $remainder = 0;
            $next = [];
            foreach ($words as $word) {
                $current = $remainder * 65536 + $word;
                $quotient = \intdiv($current, 10000);
                $remainder = $current % 10000;
                if ($next !== [] || $quotient !== 0) {
                    $next[] = $quotient;
                }
            }
            $parts[] = $remainder;
            $words = $next;
        }
        $text = (string) \array_pop($parts);
        while ($parts !== []) {
            $text .= \str_pad((string) \array_pop($parts), 4, '0', STR_PAD_LEFT);
        }
        return $text;
    }
}

/**
 * The carrier types of the installed types header, with the layout a C
 * compiler gives them on wasm32: pointers and size_t are four bytes.
 */
final class Schema
{
    private const SCALARS = ['uint8_t' => [1, 1], 'uint32_t' => [4, 4], 'size_t' => [4, 4]];
    private const BRIDGE = ['_bridge_owner', '_bridge_release'];

    /** @var array<string, string> Struct bodies by name, in header order. */
    private array $bodies = [];
    /** @var array<string, array<string, mixed>> */
    private array $types = [];

    public function __construct(string $header)
    {
        \preg_match_all('/^struct (\w+) \{\n(.*?)^\};/ms', $header, $matches, PREG_SET_ORDER);
        foreach ($matches as [, $name, $body]) {
            $this->bodies[$name] = $body;
        }
        foreach (\array_keys($this->bodies) as $name) {
            $this->type($name);
        }
    }

    /** @return list<string> */
    public function names(): array
    {
        return \array_keys($this->bodies);
    }

    /** @return array<string, mixed> */
    public function type(string $name): array
    {
        if (!isset($this->types[$name])) {
            if (!isset($this->bodies[$name])) {
                throw new \TypeError("Unknown type $name");
            }
            $this->types[$name] = $this->layout($name, $this->bodies[$name]);
        }
        return $this->types[$name];
    }

    /**
     * Lay out a list of member declarations from the given offset.
     *
     * @param list<string> $lines
     * @return array{array<string, array{type: string, pointer: bool, offset: int}>, int, int}
     */
    private function members(array $lines, int $offset): array
    {
        $fields = [];
        $alignment = 1;
        foreach ($lines as $line) {
            if (\preg_match('/^void \*(\w+);$/', $line, $match) || \preg_match('/^void \(\*(\w+)\)\(void \*owner\);$/', $line, $match)) {
                [$type, $pointer] = ['void', true];
            } elseif (\preg_match('/^(?:const )?(\w+) (\*?)(\w+);$/', $line, $match)) {
                [$type, $pointer] = [$match[1], $match[2] === '*'];
                $match[1] = $match[3];
            } else {
                throw new \RuntimeException("Unreadable member: $line");
            }
            [$size, $align] = $pointer ? [4, 4] : (self::SCALARS[$type] ?? [$this->type($type)['size'], $this->type($type)['align']]);
            $offset = \intdiv($offset + $align - 1, $align) * $align;
            $fields[$match[1]] = ['type' => $type, 'pointer' => $pointer, 'offset' => $offset];
            $offset += $size;
            $alignment = \max($alignment, $align);
        }
        return [$fields, $offset, $alignment];
    }

    /** @return array<string, mixed> */
    private function layout(string $name, string $body): array
    {
        $lines = \array_values(\array_filter(\array_map('trim', \explode("\n", $body)), static fn(string $line): bool => $line !== ''));
        $union = \array_search('union {', $lines, true);
        $cases = [];
        if ($union !== false) {
            // A variant: uint32_t kind, then a union of one struct per case.
            $end = \array_search('} cases;', $lines, true);
            $inner = \array_slice($lines, $union + 1, $end - $union - 1);
            $lines = \array_merge(\array_slice($lines, 0, $union), \array_slice($lines, $end + 1));
            $open = null;
            foreach ($inner as $index => $line) {
                if ($line === 'struct {') {
                    $open = $index;
                } elseif (\preg_match('/^\} (\w+);$/', $line, $match)) {
                    $cases[$match[1]] = \array_slice($inner, $open + 1, $index - $open - 1);
                }
            }
        }
        [$fields, $offset, $alignment] = $this->members($lines, 0);
        $type = ['name' => $name, 'fields' => \array_diff_key($fields, \array_flip(self::BRIDGE))];
        if ($cases !== []) {
            $size = 0;
            $laid = [];
            foreach ($cases as $case => $members) {
                [$caseFields, $end, $align] = $this->members($members, 0);
                $alignment = \max($alignment, $align);
                $size = \max($size, \intdiv($end + $align - 1, $align) * $align);
                $laid[$case] = $caseFields;
            }
            $offset = \intdiv($offset + $alignment - 1, $alignment) * $alignment;
            $type += ['kind' => 'variant', 'cases' => $laid, 'casesOffset' => $offset];
            $offset += $size;
        } else {
            $names = \array_keys($type['fields']);
            $type['kind'] = match (true) {
                $names === ['data', 'length'] => match ($fields['data']['type']) {
                    'uint32_t' => 'nat',
                    'char' => 'text',
                    default => 'array',
                },
                $names === ['has_value', 'value'] => 'option',
                $names === ['fst', 'snd'] => 'pair',
                default => 'record',
            };
        }
        return $type + ['size' => \intdiv($offset + $alignment - 1, $alignment) * $alignment, 'align' => $alignment];
    }

    /** One row per type, in the form the extension reports the compiler's layout. */
    public function rows(): string
    {
        $rows = '';
        foreach ($this->names() as $name) {
            $type = $this->type($name);
            $row = "$name {$type['size']} {$type['align']} _bridge_owner=0 _bridge_release=4";
            foreach ($type['fields'] as $field => $member) {
                $row .= " $field={$member['offset']}";
            }
            foreach ($type['cases'] ?? [] as $case => $members) {
                foreach ($members as $field => $member) {
                    $row .= " cases.$case.$field=" . ($type['casesOffset'] + $member['offset']);
                }
            }
            $rows .= "$row\n";
        }
        return $rows;
    }
}

/** The installed package: its headers, its two extensions and the memory they share. */
final class Package
{
    public readonly Schema $schema;
    /** @var array<string, string> */
    public readonly array $constants;
    /** @var array<string, string> How each extension got here: startup or dl. */
    public array $loaded = [];
    /** @var list<int> Blocks that stay allocated until the call that borrows them returns. */
    private array $held = [];
    private int $depth = 0;
    private ?string $memory = null;

    public function __construct(public readonly string $root)
    {
        if (PHP_INT_SIZE !== 4) {
            throw new \RuntimeException('This client is for 32-bit PHP in PHP-Wasm');
        }
        $constants = [];
        foreach (['probe-graph-types.h', 'probe-graph.h', 'probe.h', 'views.h'] as $name) {
            $text = \file_get_contents("$root/include/$name");
            if ($text === false) {
                throw new \RuntimeException("Missing header $name");
            }
            \preg_match_all('/^#\s*define\s+(\w+)\s+(.+)$/m', $text, $matches, PREG_SET_ORDER);
            foreach ($matches as [, $constant, $value]) {
                $constants[$constant] = \trim($value, '"');
            }
            if ($name === 'probe-graph-types.h') {
                $this->schema = new Schema($text);
            }
        }
        $this->constants = $constants;
    }

    /**
     * Make one half of the package callable and return the prefix of its
     * functions. An extension named in php.ini is already there. Otherwise
     * dl() loads it now.
     */
    public function load(string $role): string
    {
        $prefix = "vo_{$role}_";
        if (!isset($this->loaded[$role])) {
            if (\function_exists($prefix . 'call')) {
                $this->loaded[$role] = 'startup';
            } else {
                $failure = null;
                \set_error_handler(static function (int $severity, string $message) use (&$failure): bool {
                    $failure = $message;
                    return true;
                });
                try {
                    $done = \function_exists('dl') && \dl("php8.4-vo_$role.so");
                } finally {
                    \restore_error_handler();
                }
                if (!$done || !\function_exists($prefix . 'call')) {
                    throw new \RuntimeException("Cannot load the $role extension" . ($failure === null ? '' : ": $failure"));
                }
                $this->loaded[$role] = 'dl';
            }
        }
        // All modules share one memory, so the first extension serves every block.
        $this->memory ??= $prefix;
        return $prefix;
    }

    private function memory(string $function): string
    {
        if ($this->memory === null) {
            throw new \LogicException('No extension is loaded yet');
        }
        return $this->memory . $function;
    }

    /** Blocks the serving extension has handed out and not taken back. */
    public function blocks(): int
    {
        return $this->memory('blocks')();
    }

    /** A zeroed block that the caller frees. */
    public function alloc(int $bytes): int
    {
        $address = $this->memory('alloc')($bytes);
        if ($address === 0) {
            throw new \RuntimeException("No memory for $bytes bytes");
        }
        return $address;
    }

    public function free(int $address): void
    {
        $this->memory('free')($address);
    }

    public function bytes(int $address, int $length): string
    {
        return $this->memory('read')($address, $length);
    }

    public function put(int $address, string $bytes): void
    {
        $this->memory('write')($address, $bytes);
    }

    /** A block with the given content that lives until `release()`. */
    private function block(string $bytes): int
    {
        $address = $this->alloc(\strlen($bytes));
        $this->held[] = $address;
        $this->put($address, $bytes);
        return $address;
    }

    /** Zeroed storage for one value of a type, or for a number of bytes, until `release()`. */
    public function make(string|int $type): int
    {
        return $this->held[] = $this->alloc(\is_int($type) ? $type : $this->schema->type($type)['size']);
    }

    /** A NUL-terminated copy of a string, until `release()`. */
    public function text(string $value): int
    {
        return $this->block($value . "\0");
    }

    public function release(): void
    {
        foreach ($this->held as $address) {
            $this->free($address);
        }
        $this->held = [];
        $this->depth = 0;
    }

    /** Write a PHP value into storage of the given type. */
    public function write(int $target, string $type, mixed $value, string $path = 'value'): void
    {
        $this->put($target, $this->encode($this->schema->type($type), $value, $path));
    }

    private static function word(string &$bytes, int $offset, int $value): void
    {
        $bytes = \substr_replace($bytes, \pack('V', $value), $offset, 4);
    }

    /**
     * The bytes of one struct holding the value. What it points to goes into
     * held blocks.
     *
     * @param array<string, mixed> $type
     */
    private function encode(array $type, mixed $value, string $path): string
    {
        if (++$this->depth > 1000) {
            $this->depth = 0;
            throw new \ValueError("$path is nested more than 1,000 levels deep or contains itself");
        }
        $bytes = \str_repeat("\0", $type['size']);
        $fields = $type['fields'];
        switch ($type['kind']) {
            case 'nat':
                $digits = Nat::digits($value, $path);
                if (\count($digits) % 2 === 1) {
                    $digits[] = 0;
                }
                if ($digits !== []) {
                    self::word($bytes, $fields['data']['offset'], $this->block(\pack('v*', ...$digits)));
                }
                self::word($bytes, $fields['length']['offset'], \intdiv(\count($digits), 2));
                break;
            case 'text':
                if (!\is_string($value)) {
                    throw new \TypeError("$path must be a string");
                }
                if (!\preg_match('//u', $value)) {
                    throw new \ValueError("$path must be valid UTF-8");
                }
                if ($value !== '') {
                    self::word($bytes, $fields['data']['offset'], $this->block($value));
                }
                self::word($bytes, $fields['length']['offset'], \strlen($value));
                break;
            case 'array':
                if (!\is_array($value) || !\array_is_list($value)) {
                    throw new \TypeError("$path must be a list");
                }
                if ($value !== []) {
                    $element = $this->schema->type($fields['data']['type']);
                    $items = '';
                    foreach ($value as $index => $item) {
                        $items .= $this->encode($element, $item, "{$path}[$index]");
                    }
                    self::word($bytes, $fields['data']['offset'], $this->block($items));
                }
                self::word($bytes, $fields['length']['offset'], \count($value));
                break;
            case 'option':
                $tag = \is_array($value) ? ($value['tag'] ?? null) : null;
                $expected = $tag === 'some' ? 2 : 1;
                if (!\in_array($tag, ['none', 'some'], true) || \count($value) !== $expected
                    || ($tag === 'some' && !\array_key_exists('value', $value))) {
                    throw new \TypeError("$path must be ['tag' => 'none'] or ['tag' => 'some', 'value' => ...]");
                }
                if ($tag === 'some') {
                    $this->member($bytes, 0, $fields['value'], $value['value'], "$path.value");
                    $bytes[$fields['has_value']['offset']] = "\x01";
                }
                break;
            case 'pair':
                if (!\is_array($value) || !\array_is_list($value) || \count($value) !== 2) {
                    throw new \TypeError("$path must be a list of two items");
                }
                $this->member($bytes, 0, $fields['fst'], $value[0], "{$path}[0]");
                $this->member($bytes, 0, $fields['snd'], $value[1], "{$path}[1]");
                break;
            case 'variant':
                $names = \array_keys($type['cases']);
                $kind = \is_array($value) ? ($value['kind'] ?? null) : null;
                $index = \is_string($kind) ? \array_search($kind, $names, true) : false;
                if ($index === false) {
                    throw new \TypeError("$path must name one of: " . \implode(', ', $names));
                }
                $body = $value;
                unset($body['kind']);
                self::word($bytes, $fields['kind']['offset'], $index);
                $this->members($bytes, $type['casesOffset'], $type['cases'][$kind], $body, $path);
                break;
            default:
                if (!\is_array($value)) {
                    throw new \TypeError("$path must be an array of fields");
                }
                $this->members($bytes, 0, $fields, $value, $path);
        }
        --$this->depth;
        return $bytes;
    }

    /**
     * @param array<string, array{type: string, pointer: bool, offset: int}> $fields
     * @param array<mixed> $value
     */
    private function members(string &$bytes, int $base, array $fields, array $value, string $path): void
    {
        $names = \array_keys($fields);
        // The same fields in any order. An int key is never a field name.
        $given = \array_keys($value);
        if (\count($given) !== \count($names) || \array_diff($names, \array_filter($given, 'is_string')) !== []) {
            throw new \TypeError("$path must have exactly the fields: " . \implode(', ', $names));
        }
        foreach ($fields as $name => $field) {
            $this->member($bytes, $base, $field, $value[$name], "$path.$name");
        }
    }

    /** @param array{type: string, pointer: bool, offset: int} $field */
    private function member(string &$bytes, int $base, array $field, mixed $value, string $path): void
    {
        $encoded = $this->encode($this->schema->type($field['type']), $value, $path);
        if ($field['pointer']) {
            self::word($bytes, $base + $field['offset'], $this->block($encoded));
        } else {
            $bytes = \substr_replace($bytes, $encoded, $base + $field['offset'], \strlen($encoded));
        }
    }

    /** Copy a value of the given type out of memory into detached PHP data. */
    public function read(int $source, string $type): mixed
    {
        $layout = $this->schema->type($type);
        return $this->decode($this->bytes($source, $layout['size']), 0, $layout);
    }

    private static function wordAt(string $bytes, int $offset): int
    {
        return \unpack('V', $bytes, $offset)[1];
    }

    /** @param array<string, mixed> $type */
    private function decode(string $bytes, int $at, array $type): mixed
    {
        $fields = $type['fields'];
        switch ($type['kind']) {
            case 'nat':
                $length = self::wordAt($bytes, $at + $fields['length']['offset']);
                return $length === 0 ? 0 : Nat::value(\array_values(\unpack('v*', $this->bytes(self::wordAt($bytes, $at + $fields['data']['offset']), 4 * $length))));
            case 'text':
                $length = self::wordAt($bytes, $at + $fields['length']['offset']);
                return $length === 0 ? '' : $this->bytes(self::wordAt($bytes, $at + $fields['data']['offset']), $length);
            case 'array':
                $length = self::wordAt($bytes, $at + $fields['length']['offset']);
                if ($length === 0) {
                    return [];
                }
                $element = $this->schema->type($fields['data']['type']);
                $block = $this->bytes(self::wordAt($bytes, $at + $fields['data']['offset']), $length * $element['size']);
                $items = [];
                for ($index = 0; $index < $length; ++$index) {
                    $items[] = $this->decode($block, $index * $element['size'], $element);
                }
                return $items;
            case 'option':
                if ($bytes[$at + $fields['has_value']['offset']] === "\0") {
                    return ['tag' => 'none'];
                }
                return ['tag' => 'some', 'value' => $this->inner($bytes, $at, $fields['value'])];
            case 'pair':
                return [$this->inner($bytes, $at, $fields['fst']), $this->inner($bytes, $at, $fields['snd'])];
            case 'variant':
                $kind = \array_keys($type['cases'])[self::wordAt($bytes, $at + $fields['kind']['offset'])];
                $value = ['kind' => $kind];
                foreach ($type['cases'][$kind] as $name => $field) {
                    $value[$name] = $this->inner($bytes, $at + $type['casesOffset'], $field);
                }
                return $value;
            default:
                $value = [];
                foreach ($fields as $name => $field) {
                    $value[$name] = $this->inner($bytes, $at, $field);
                }
                return $value;
        }
    }

    /** @param array{type: string, pointer: bool, offset: int} $field */
    private function inner(string $bytes, int $base, array $field): mixed
    {
        $type = $this->schema->type($field['type']);
        if ($field['pointer']) {
            return $this->decode($this->bytes(self::wordAt($bytes, $base + $field['offset']), $type['size']), 0, $type);
        }
        return $this->decode($bytes, $base + $field['offset'], $type);
    }

    /** Release what a successful call put in an output, and zero the output. */
    public function clear(int $output, string $type): void
    {
        $this->memory('release')($output, $this->schema->type($type)['size']);
    }

    /** Whether every byte of a range is still zero. */
    public function untouched(int $address, int $size): bool
    {
        return $this->bytes($address, $size) === \str_repeat("\0", $size);
    }
}

/** The copy operations of the M4 package and the dictionary operations of M5. */
final class Copies
{
    /** @var array<string, array{list<string>, string}> */
    private array $signatures = [];
    public int $calls = 0;
    private readonly string $call;

    public function __construct(public readonly Package $package)
    {
        $this->call = $package->load('copies') . 'call';
        // Parameter and result types of every probe_*_graph function, from the header.
        $header = \file_get_contents($package->root . '/include/probe-graph.h');
        \preg_match_all('/^uint32_t probe_(\w+)_graph\((.*)\);$/m', $header, $matches, PREG_SET_ORDER);
        foreach ($matches as [, $name, $arguments]) {
            $types = \array_map(
                static fn(string $argument): string => \preg_replace('/^const\s+|\s*\*\w+$/', '', \trim($argument)),
                \explode(',', $arguments)
            );
            $result = \array_pop($types);
            $this->signatures[$name] = [$types, $result];
        }
        $this->open();
    }

    /** Agree on the package's identity. A refused open closes the copies for everyone. */
    public function open(): void
    {
        try {
            $status = ($this->call)('probe_open', (int) \rtrim($this->package->constants['PROBE_ABI'], 'u'), $this->package->text($this->package->constants['PROBE_ID']));
        } finally {
            $this->package->release();
        }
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
        return ($this->call)('probe_live');
    }

    /** Fail after this many successful allocations. -1 is SIZE_MAX and disables it. */
    public function failAfter(int $count): void
    {
        ($this->call)('probe_fail_after', $count);
    }

    /** Call one operation by its C name, for example `nat_chain`. */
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
                $package->write($input, $type, $arguments[$index], "$operation.argument$index");
                $inputs[] = $input;
            }
            $output = $package->make($result);
            $size = $package->schema->type($result)['size'];
            ++$this->calls;
            $status = ($this->call)("probe_{$operation}_graph", ...[...$inputs, $output]);
            if ($status !== 0) {
                if (!$package->untouched($output, $size)) {
                    throw new \LogicException("$operation changed its output while refusing");
                }
                throw new Refused($status, $operation);
            }
            try {
                return $package->read($output, $result);
            } finally {
                $package->clear($output, $result);
                $package->clear($output, $result);
            }
        } finally {
            $package->release();
        }
    }
}

/** One live value. It closes itself when PHP destroys the object. */
final class View
{
    private const FIELDS = ['runtime' => 0, 'slot' => 8, 'generation' => 16, 'seal' => 24];

    /** `token` is the address of the 32 bytes the package filled in. */
    public function __construct(private readonly Views $views, public readonly int $token)
    {
    }

    public function isOpen(): bool
    {
        return !$this->views->package->untouched($this->token + 8, 24);
    }

    public function close(): void
    {
        $this->views->check($this->views->native('vo_close', $this->views->runtime(), $this->token), 'vo_close');
    }

    /** A plain copy of the token, as a caller might keep by mistake. */
    public function copy(): self
    {
        $package = $this->views->package;
        $token = $package->alloc(32);
        $package->put($token, $package->bytes($this->token, 32));
        return new self($this->views, $token);
    }

    /** Forget the token without closing it, so that destruction does nothing. */
    public function forget(): void
    {
        $this->views->package->put($this->token, \str_repeat("\0", 32));
    }

    /** Change one bit of one 64-bit field of the token. */
    public function flip(string $field, int $bit): void
    {
        $package = $this->views->package;
        $address = $this->token + self::FIELDS[$field] + \intdiv($bit, 8);
        $package->put($address, \chr(\ord($package->bytes($address, 1)) ^ (1 << ($bit % 8))));
    }

    public function __destruct()
    {
        if ($this->views->isOpen() && $this->isOpen()) {
            $this->views->native('vo_close', $this->views->runtime(), $this->token);
        }
        $this->views->package->free($this->token);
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

    private readonly string $prefix;
    /** The address of the package's `vo_runtime *`. The package zeroes it on destroy. */
    private readonly int $holder;
    /** Set once PHP has destroyed this object. Views that outlive it must not read the holder. */
    private bool $gone = false;
    /**
     * An address of 12 bytes that the caller owns, or null. When PHP destroys
     * this object it writes three words there: 1, the owners the package
     * still held, and the status of destroying the context.
     */
    public ?int $witness = null;

    public function __construct(public readonly Package $package)
    {
        $this->prefix = $package->load('views');
        $this->holder = $package->alloc(4);
        try {
            $status = $this->native('vo_open', (int) \rtrim($package->constants['VO_ABI'], 'u'), $package->text($package->constants['VO_COMPONENT']), $this->holder);
        } finally {
            $package->release();
        }
        if ($status !== self::OK) {
            throw new Refused($status, 'vo_open');
        }
    }

    /**
     * A PHP-Wasm instance outlives its PHP requests, and so does the
     * package's memory. A context that PHP forgets would stay there, so this
     * destroys it. The package refuses with status 7 while a view is pinned.
     * Then the context and its holder stay.
     */
    public function __destruct()
    {
        $owners = 0;
        $status = self::OK;
        if ($this->isOpen()) {
            $owners = $this->native('vo_owners', $this->runtime());
            $status = $this->destroy();
        }
        if ($this->witness !== null) {
            $this->package->put($this->witness, \pack('V3', 1, $owners, $status));
        }
        $this->gone = true;
        if ($status === self::OK) {
            $this->package->free($this->holder);
        }
    }

    /** Call one C function of the Views library with addresses and numbers. */
    public function native(string $function, int ...$arguments): ?int
    {
        return ($this->prefix . 'call')($function, ...$arguments);
    }

    /** The address that holds the context pointer. It outlives a PHP request. */
    public function holder(): int
    {
        return $this->holder;
    }

    public function runtime(): int
    {
        return $this->gone ? 0 : \unpack('V', $this->package->bytes($this->holder, 4))[1];
    }

    public function isOpen(): bool
    {
        return $this->runtime() !== 0;
    }

    public function check(int $status, string $operation): void
    {
        if ($status !== self::OK) {
            throw new Refused($status, $operation);
        }
    }

    private function fresh(): int
    {
        return $this->package->alloc(32);
    }

    private static function site(mixed $site): int
    {
        if (!\is_int($site)) {
            throw new \TypeError('A site is one of the Views constants');
        }
        return $site;
    }

    /** An index is below 2^32 in C. A PHP int here ends at 2^31 - 1. */
    private static function index(mixed $index): int
    {
        if (!\is_int($index) || $index < 0) {
            throw new \TypeError('An index is a non-negative int');
        }
        return $index;
    }

    /** A key is a string in both typing modes. Nothing is coerced to one. */
    private function key(mixed $key): int
    {
        if (!\is_string($key)) {
            throw new \TypeError('A key must be a string');
        }
        $text = $this->package->make('probe_scalar_string_t');
        $type = $this->package->schema->type('probe_scalar_string_t');
        $bytes = \str_repeat("\0", $type['size']);
        if ($key !== '') {
            $data = $this->package->make(\strlen($key));
            $this->package->put($data, $key);
            $bytes = \substr_replace($bytes, \pack('V', $data), $type['fields']['data']['offset'], 4);
        }
        $bytes = \substr_replace($bytes, \pack('V', \strlen($key)), $type['fields']['length']['offset'], 4);
        $this->package->put($text, $bytes);
        return $text;
    }

    private function finish(int $status, string $operation, int $token): View
    {
        $this->package->release();
        if ($status !== self::OK) {
            $untouched = $this->package->untouched($token, 32);
            $this->package->free($token);
            if (!$untouched) {
                throw new \LogicException("$operation changed its output while refusing");
            }
            throw new Refused($status, $operation);
        }
        return new View($this, $token);
    }

    /** Run a call that takes a typed input, and free the token if the input is refused in PHP. */
    private function rooted(string $function, string $type, mixed $value, callable $arguments): View
    {
        $token = $this->fresh();
        try {
            $input = $this->package->make($type);
            $this->package->write($input, $type, $value);
            $status = $this->native($function, ...$arguments($input, $token));
        } catch (\Throwable $error) {
            $this->package->release();
            $this->package->free($token);
            throw $error;
        }
        return $this->finish($status, $function, $token);
    }

    /** Run a call whose arguments PHP checks first, and free the token if one is refused. */
    private function made(string $function, callable $arguments): View
    {
        $token = $this->fresh();
        try {
            $status = $this->native($function, ...$arguments($token));
        } catch (\Throwable $error) {
            $this->package->release();
            $this->package->free($token);
            throw $error;
        }
        return $this->finish($status, $function, $token);
    }

    /** Root a PHP value at one of the seven sites. */
    public function root(mixed $site, mixed $value): View
    {
        $site = self::site($site);
        if (!isset(self::ROOTS[$site])) {
            throw new \ValueError('Unknown site');
        }
        [$function, $type, $sited] = self::ROOTS[$site];
        $runtime = $this->runtime();
        return $this->rooted($function, $type, $value, static fn(int $input, int $token): array => $sited ? [$runtime, $site, $input, $token] : [$runtime, $input, $token]);
    }

    /** Call a root function with a site it does not serve. */
    public function rootAt(string $function, mixed $site, mixed $value): View
    {
        $type = $function === 'vo_entries' ? 'probe_tree_entries_t' : 'probe_nested_tree_t';
        $site = self::site($site);
        $runtime = $this->runtime();
        return $this->rooted($function, $type, $value, static fn(int $input, int $token): array => [$runtime, $site, $input, $token]);
    }

    public function retain(View $view): View
    {
        return $this->made('vo_retain', fn(int $token): array => [$this->runtime(), $view->token, $token]);
    }

    public function pass(mixed $site, View $view): View
    {
        return $this->made('vo_pass', fn(int $token): array => [$this->runtime(), self::site($site), $view->token, $token]);
    }

    public function child(View $view, mixed $index): View
    {
        return $this->made('vo_child', fn(int $token): array => [$this->runtime(), $view->token, self::index($index), $token]);
    }

    public function lookup(View $view, mixed $key): View
    {
        return $this->made('vo_lookup', fn(int $token): array => [$this->runtime(), $view->token, $this->key($key), $token]);
    }

    public function insert(View $view, mixed $key, View $next): View
    {
        return $this->made('vo_insert', fn(int $token): array => [$this->runtime(), $view->token, $this->key($key), $next->token, $token]);
    }

    public function remove(View $view, mixed $key): View
    {
        return $this->made('vo_remove', fn(int $token): array => [$this->runtime(), $view->token, $this->key($key), $token]);
    }

    public function replaceFields(View $view, mixed $value): View
    {
        $runtime = $this->runtime();
        return $this->rooted('vo_replace_fields', 'probe_checked_nat_t', $value, static fn(int $input, int $token): array => [$runtime, $view->token, $input, $token]);
    }

    public function replaceElement(View $view, mixed $index, View $next): View
    {
        return $this->made('vo_replace_element', fn(int $token): array => [$this->runtime(), $view->token, self::index($index), $next->token, $token]);
    }

    public function replaceVariant(View $view, View $next): View
    {
        return $this->made('vo_replace_variant', fn(int $token): array => [$this->runtime(), $view->token, $next->token, $token]);
    }

    /** A detached copy of the value, as plain PHP data. `shape` names its C type. */
    public function snapshot(View $view, mixed $shape): mixed
    {
        if (!\is_string($shape) || !isset(self::SNAPSHOTS[$shape])) {
            throw new \TypeError('A shape is checked, tree, entries or nested');
        }
        $type = self::SNAPSHOTS[$shape];
        $package = $this->package;
        $size = $package->schema->type($type)['size'];
        $output = $package->alloc($size);
        try {
            $status = $this->native("vo_snapshot_$shape", $this->runtime(), $view->token, $output);
            if ($status !== self::OK) {
                if (!$package->untouched($output, $size)) {
                    throw new \LogicException('A refused snapshot changed its output');
                }
                throw new Refused($status, "vo_snapshot_$shape");
            }
            try {
                return $package->read($output, $type);
            } finally {
                $package->clear($output, $type);
            }
        } finally {
            $package->free($output);
        }
    }

    /** @return array{kind: int, size: int} */
    public function info(View $view): array
    {
        $out = $this->package->alloc(8);
        try {
            $this->check($this->native('vo_info', $this->runtime(), $view->token, $out, $out + 4), 'vo_info');
            [, $kind, $size] = \unpack('V2', $this->package->bytes($out, 8));
            return ['kind' => $kind, 'size' => $size];
        } finally {
            $this->package->free($out);
        }
    }

    /**
     * Pin a view while a PHP callback runs.
     *
     * An exception does not jump: the callback returns to the package with
     * the exception pending, the package unpins the view, and PHP throws
     * once this call returns. `exit` and a fatal error do jump. The extension
     * stops that jump at the callback's edge, lets the package return, and
     * then lets the jump go on.
     */
    public function visit(View $view, callable $callback): void
    {
        $this->check(($this->prefix . 'visit')($this->runtime(), $view->token, $callback), 'vo_visit');
    }

    /** The same call with nothing stopped at the callback's edge, to show what happens then. */
    public function visitUnguarded(View $view, callable $callback): void
    {
        $this->check(($this->prefix . 'visit')($this->runtime(), $view->token, $callback, false), 'vo_visit');
    }

    /** Move an owner into a ticket. The source view is zeroed. */
    public function transfer(View $view): View
    {
        return $this->made('vo_transfer', fn(int $ticket): array => [$this->runtime(), $view->token, $ticket]);
    }

    /** Take the owner a ticket carries. The ticket is zeroed. */
    public function take(View $ticket): View
    {
        return $this->made('vo_take', fn(int $token): array => [$this->runtime(), $ticket->token, $token]);
    }

    /** Fail after this many successful allocations. -1 is SIZE_MAX and disables it. */
    public function failAfter(int $count): void
    {
        $this->native('vo_fail_after', $this->runtime(), $count);
    }

    /** @return array{owners: int, live: int, snapshots: int, passes: int} */
    public function counts(): array
    {
        $runtime = $this->runtime();
        return [
            'owners' => $this->native('vo_owners', $runtime), 'live' => $this->native('vo_live', $runtime),
            'snapshots' => $this->native('vo_snapshots', $runtime), 'passes' => $this->native('vo_passes', $runtime),
        ];
    }

    /** Destroy the context. Returns the package's status and never throws. */
    public function destroy(): int
    {
        return $this->native('vo_destroy', $this->holder);
    }
}
