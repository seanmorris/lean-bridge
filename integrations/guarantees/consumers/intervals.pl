use strict;
use warnings;
use LeanBridge::Intervals;
use Test::More;
use Math::BigInt;

sub interval {
    return LeanBridge::Intervals::Interval->new(
        lo => Math::BigInt->new($_[0]), hi => Math::BigInt->new($_[1]));
}

my $item = interval(3, 10);
my $rows = [[$item]];
my ($inputs, $error) = LeanBridge::Intervals::Checked::try_widths($rows);
ok($inputs && !defined $error, "valid rows");
$item->hi->badd(10);
is(LeanBridge::Intervals::widths($rows)->[0][0], 17, "ordinary call sees the change");
$rows->[0] = [];
is(LeanBridge::Intervals::Checked::call_widths($inputs)->[0][0], 7, "private copy");
is(LeanBridge::Intervals::Checked::call_widths($inputs)->[0][0], 7, "reusable");

my $bad = interval(10, 3);
my ($none, $issue) = LeanBridge::Intervals::Checked::try_widths([[], [$bad]]);
ok(!defined $none, "no invalid token");
isa_ok($issue, "LeanBridge::Intervals::Checked::Error");
is($issue->code, "interval.reversed", "author reason");
is_deeply($issue->path, ["rows", 1, 0, "hi"], "ordered path");
is_deeply($issue->parameters, {}, "no private values");
eval { LeanBridge::Intervals::Checked::check_width($bad) };
my $thrown = $@;
isa_ok($thrown, "LeanBridge::Intervals::Checked::Error");
is_deeply($thrown->path, [$ARGV[0], "hi"], "named argument");
eval { LeanBridge::Intervals::width($bad) };
like($@, qr/rejected by Intervals\.make/, "ordinary API still rejects");

my $copy = $$inputs;
for my $fake ($inputs, bless(\$copy, ref $inputs), bless({}, ref $inputs), 1, undef) {
    eval { LeanBridge::Intervals::Checked::call_width($fake) };
    like($@, qr/expected checked inputs/, "wrong function or invalid token");
}
eval { LeanBridge::Intervals::Checked::call_widths(bless(\$copy, ref $inputs)) };
like($@, qr/expected checked inputs/, "cannot clone a token");
for my $bad_input ({lo => 3, hi => 4}, LeanBridge::Intervals::Interval->new(lo => "3", hi => "4")) {
    eval { my ($token, $issue) = LeanBridge::Intervals::Checked::try_width($bad_input) };
    ok($@ && !ref($@), "wrong representation is not a business rejection");
}
my $zero = LeanBridge::Intervals::Checked::check_width(interval(8, 8));
is(LeanBridge::Intervals::Checked::call_width($zero), 0, "equal endpoints after rejection");
done_testing;
