<?php
declare(strict_types=1);

use LeanAlpha\Box;
use LeanAlpha\Bytes;
use LeanAlpha\Payload;
use function LeanAlpha\makeAdder;
use function LeanAlpha\withCallback;

return (static function (): array {
    $bytes = Bytes::fromString('');
    $adder = makeAdder(base: 2);
    $callback = static function (): never {
        throw new RuntimeException('Invalid argument reached the callback');
    };
    try {
        $invalid = [
            'box' => static fn() => new Box(value: '3'),
            'enabled' => static fn() => new Payload(1, 3, '', $bytes, []),
            'count' => static fn() => new Payload(true, '3', '', $bytes, []),
            'label' => static fn() => new Payload(true, 3, 4, $bytes, []),
            'element' => static fn() => new Payload(true, 3, '', $bytes, ['3']),
            'bytes' => static fn() => Bytes::fromString(3),
            'capture' => static fn() => makeAdder(base: '3'),
            'callback' => static fn() => withCallback(value: '3', transform: $callback),
            'adder' => static fn() => $adder(value: '3'),
        ];
        foreach ($invalid as $name => $call) {
            try {
                $call();
            } catch (TypeError) {
                continue;
            }
            throw new RuntimeException("Coerced an invalid argument: $name");
        }
        return ['rejected' => array_keys($invalid), 'reused' => $adder(value: 40)];
    } finally {
        $adder->close();
    }
})();
