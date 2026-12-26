use strict;
use warnings;
use Test::More;
use Math::BigInt;
use LeanBridge::Mutualcheckedrecords;

my ($one, $many) = @ARGV;
sub packet {
    my ($value, $mode, $inner) = @_;
    my $next = $inner ? LeanBridge::Mutualcheckedrecords::Some->new(
        LeanBridge::Mutualcheckedrecords::Step::More->new(packet => $inner)) : undef;
    LeanBridge::Mutualcheckedrecords::Envelope->new(
        value => Math::BigInt->new($value), mode => Math::BigInt->new($mode), next => $next);
}
my $edge = packet(90, 1);
my $saved = LeanBridge::Mutualcheckedrecords::Checked::check_first($edge);
my ($copy, $error) = LeanBridge::Mutualcheckedrecords::Checked::try_second($edge);
ok(!defined $copy, 'second has a tighter limit');
is($error->code, 'validation.rejected', 'constructor refused');
is_deeply($error->path, [$one, 'value'], 'field location');
eval { LeanBridge::Mutualcheckedrecords::Checked::call_second($saved) };
like($@, qr/expected checked inputs/, 'different constructors');
my $fake = bless \do { my $x }, ref($saved);
eval { LeanBridge::Mutualcheckedrecords::Checked::call_first($fake) };
like($@, qr/expected checked inputs/, 'forged token');
$edge->value->binc;
for (1..2) {
    is(LeanBridge::Mutualcheckedrecords::Checked::call_first($saved)->bstr, '91', 'no double normalization');
}
is(LeanBridge::Mutualcheckedrecords::first($edge)->bstr, '92', 'ordinary call uses changed payload');
my $bad = packet(1, 1, packet(40, 3));
eval { LeanBridge::Mutualcheckedrecords::Checked::check_first($bad) };
$error = $@;
isa_ok($error, 'LeanBridge::Mutualcheckedrecords::Checked::Error');
is($error->code, 'validation.fin', 'Fin bound');
is_deeply($error->parameters, {bound => '3'}, 'exclusive upper bound');
is_deeply($error->path, [$one, qw(next value more packet mode)], 'nested field');
my $group = [undef, LeanBridge::Mutualcheckedrecords::Some->new(packet(100, 1))];
($copy, $error) = LeanBridge::Mutualcheckedrecords::Checked::try_groups($group);
is_deeply($error->path, [$many, 1, 'value', 'value'], 'nested array index');
$group->[1] = LeanBridge::Mutualcheckedrecords::Some->new(packet(40, 1));
my $token = LeanBridge::Mutualcheckedrecords::Checked::check_echo_groups($group);
$group->[1] = undef;
my $answer = LeanBridge::Mutualcheckedrecords::Checked::call_echo_groups($token);
is($answer->[1]->value->value->bstr, '42', 'constructor for echo_groups');
$answer->[1]->value->value->bzero;
is(LeanBridge::Mutualcheckedrecords::Checked::call_echo_groups($token)->[1]->value->value->bstr, '42', 'result isolated');
my $wrong = packet(1, 1);
$wrong->{mode} = "2";
eval { LeanBridge::Mutualcheckedrecords::Checked::check_first($wrong) };
ok($@ && !ref($@), 'bad representation is not a predicate failure');
done_testing;
