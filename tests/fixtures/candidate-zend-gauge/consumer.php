<?php
declare(strict_types=1);
use Brick\Math\BigInteger;
final class Box {
    public int $reads = 0;
    public function __construct(public BigInteger $level) {}
    public static function fromValue(BigInteger $level): self { return new self($level); }
    public function identity(): self { return $this; }
    public function read(): BigInteger { ++$this->reads; return $this->level; }
}
function expect(bool $condition, string $label): void {
    if (!$condition) throw new LogicException($label);
}
$work = LeanWorkshop\withHosts(['Box'=>Box::class]);
$side = LeanSidekick\withHosts(['Box'=>Box::class]);
$a = new Box(BigInteger::of(23));
$b = new Box(BigInteger::of(19));
$large = BigInteger::of('1361129467683753853853498429727072845829');
$bytes = LeanWorkshop\Bytes::fromString("\x00\xff");
$input = new LeanWorkshop\Pair($a, $bytes, $large, $b);
$alias = $work->create_pair($a);
expect($alias->lead === $a && $alias->spare === $a && $alias->sequence->isZero(), 'aliased fields');
$bad = new LeanWorkshop\Pair($a, $bytes, $large, new stdClass());
try {
    $work->sum_read($input, $bad);
    throw new LogicException('invalid spare accepted');
} catch (TypeError $e) {
    expect($a->reads === 0 && $b->reads === 0, 'invalid argument entered host code');
}
$bad->close();
expect($work->sum_read($input, $input)->isEqualTo(42), 'valid call after rejection');
$flipped = $work->flip($input);
$input->close(); $alias->close(); $work->close();
expect($flipped->lead === $b && $flipped->spare === $a, 'identity after source closed');
expect($flipped->sequence->isEqualTo($large->plus(1)) && $flipped->sample->toString() === "\x00\xff\x17", 'sibling value fields');
$side->set_level($flipped->spare, BigInteger::of(99));
expect($a->level->isEqualTo(99) && $b->level->isEqualTo(19), 'peer mutated a copy');
$flipped->close(); $side->close();
echo "Gauge: alias, invalid field, recovery, swapped identities, sibling values and peer mutation passed";
