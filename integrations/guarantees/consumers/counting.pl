use v5.36;
use Math::BigInt;
use Test::More;
use LeanBridge::Counting;

sub n ($value) { Math::BigInt->new($value) }
my $numbers = LeanBridge::Counting::numbers(n(9));
eval { scalar $numbers->next };
like($@, qr/list context/, 'scalar context is ambiguous');
my @items;
while (my @got = $numbers->next) {
    push @items, $got[0]->bstr;
}
is_deeply(\@items, [0, 1, 2], 'one zero is still an item');
$numbers->close;
$numbers->close;
is(LeanBridge::Counting::counts()->bstr, '10401', 'closed once on exhaustion');

my $units = LeanBridge::Counting::units(n(8));
my @one = $units->next;
is_deeply(\@one, [undef], 'one unit is not exhaustion');
$units->close;
is(LeanBridge::Counting::counts()->bstr, '20502', 'early close');

eval { LeanBridge::Counting::checked(n(0)) };
my $error = $@;
isa_ok($error, 'LeanBridge::Counting::Error::checked');
is($error->payload, 'factory', 'opening error');
my $checked = LeanBridge::Counting::checked(n(1));
my ($first) = $checked->next;
is($first->bstr, '0', 'valid first pull');
eval { my @next = $checked->next };
$error = $@;
isa_ok($error, 'LeanBridge::Counting::StepError::checked');
is($error->payload, 'step', 'step error distinct from opening error');

my $last = LeanBridge::Counting::numbers(n(9));
my ($ok) = $last->next;
is($ok->bstr, '0', 'a fresh cursor still works');
$last->close;
done_testing;
