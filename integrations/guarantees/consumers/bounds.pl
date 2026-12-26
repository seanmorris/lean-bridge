use strict;
use warnings;
use Math::BigInt;
use Test::More;
use LeanBridge::Bounds;

sub n { Math::BigInt->new($_[0]) }
my ($seats, $index, $day, $size, $position) = @ARGV;
my ($invalid, $error) = LeanBridge::Bounds::Checked::try_day(n(7));
ok(!defined $invalid, "day 7 has no token");
is($error->code, "validation.fin", "fixed limit");
is_deeply($error->path, [$day], "day argument");
is_deeply($error->parameters, {bound => "7"}, "exclusive bound");
is(LeanBridge::Bounds::Checked::call_day(LeanBridge::Bounds::Checked::check_day(n(6))), 7, "Sunday");
eval { LeanBridge::Bounds::Checked::check_ticket(n(100), n(3), n(3)) };
my $issue = $@;
isa_ok($issue, "LeanBridge::Bounds::Checked::Error");
is_deeply($issue->path, [$position], "offset argument");
is_deeply($issue->parameters, {boundParameter => $size}, "second argument sets the limit");
is(LeanBridge::Bounds::ticket(n(100), n(3), n(2)), 102, "ticket recovery");

for my $count (n(0), n(1), n(4), n(2)**70 + 1, n(2)**2048) {
    eval { LeanBridge::Bounds::seat($count, $count) };
    like($@, qr/dependent Fin bound/, "ordinary rejection");
    my ($none, $error) = LeanBridge::Bounds::Checked::try_seat($count, $count);
    ok(!defined $none, "no seat beyond the last");
    is_deeply($error->path, [$index], "index argument");
    is_deeply($error->parameters, {boundParameter => $seats}, "no private seat count");
    next if $count->is_zero;
    my $saved = LeanBridge::Bounds::Checked::check_seat($count, $count - 1);
    my $expected = $count->copy;
    $count->bzero;
    is(LeanBridge::Bounds::Checked::call_seat($saved), $expected, "saved bound survives mutation");
}
done_testing;
