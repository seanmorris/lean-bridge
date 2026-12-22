use strict;
use warnings;
use Test::More;
use LeanBridge::Parties;

my ($count, $rows, $visitors) = @ARGV;
my $saved = LeanBridge::Parties::Checked::check_total(3);
is(LeanBridge::Parties::total(3), 4, "ordinary total includes the guide");
is(LeanBridge::Parties::Checked::call_total($saved), 4, "guide counted once");
is(LeanBridge::Parties::Checked::call_total($saved), 4, "same original input");
eval { LeanBridge::Parties::Checked::call_guests($saved) };
like($@, qr/expected checked inputs/, "different constructor on the same Lean type");
is(LeanBridge::Parties::Checked::call_total($saved), 4, "mismatch didn't consume the input");
for my $n (0, 4294967295) {
    my ($none, $issue) = LeanBridge::Parties::Checked::try_total($n);
    ok(!defined $none, "no token for empty or overflowing booking");
    is($issue->code, "validation.rejected", "no invented predicate");
    is_deeply($issue->path, [$visitors], "input name");
    is_deeply($issue->parameters, {}, "no leaked values");
}
is(LeanBridge::Parties::total(4294967294), 4294967295, "largest valid booking");
my ($none, $issue) = LeanBridge::Parties::Checked::try_rows([[2], [4, 0]]);
ok(!defined $none, "no partial token");
is($issue->code, "validation.rejected", "generic rejection");
is_deeply($issue->path, [$rows, 1, 1], "nested empty group");
my $input = [[2], [4, 1]];
my $bookings = LeanBridge::Parties::Checked::check_rows($input);
$input->[0][0] = 0;
my $result = LeanBridge::Parties::Checked::call_rows($bookings);
is_deeply($result, [[1], [3, 0]], "independent of edited inputs");
$result->[0][0] = 50;
is_deeply(LeanBridge::Parties::Checked::call_rows($bookings), [[1], [3, 0]], "independent of edited results");
eval { LeanBridge::Parties::Checked::check_guests(0) };
my $error = $@;
is_deeply($error->path, [$count], "throwing check");
for my $bad ("3", 1.5, -2, 4294967296) {
    eval { my ($value, $issue) = LeanBridge::Parties::Checked::try_total($bad) };
    ok($@ && !ref($@), "malformed UInt32 is not a validation failure");
}
is(LeanBridge::Parties::Checked::call_guests(LeanBridge::Parties::Checked::check_guests(3)), 2, "recovery");
done_testing;
