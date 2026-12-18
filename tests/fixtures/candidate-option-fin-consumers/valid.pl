use strict;
use warnings;
use Math::BigInt;
use LeanBridge::FinReplies;

# Run as a downstream application. No producer paths, FFI, or hand-written
# conversions: Fin values and Option constructors are the installed public API.
sub n { Math::BigInt->new($_[0]) }
sub some { LeanBridge::FinReplies::Some->new($_[0]) }
sub checked { LeanBridge::FinReplies::Runtime::Callback->new(code => $_[0], recovery => undef) }
my $checks = 0;
sub expect {
    my ($name, $got, $want) = @_;
    die "$name: expected $want, got $got\n" unless $got eq $want;
    ++$checks;
}
my $wide = n('184467440737095516170');
my $entered = 0;
my $bare = eval { LeanBridge::FinReplies::wide(sub { ++$entered; return undef }); 1 };
my $diagnostic = $@;
die "untyped callback registration was not stopped before entry\n"
    if $bare || $entered || "$diagnostic" !~ /checked callback requires .*Runtime::Callback/;
expect('absent digit', LeanBridge::FinReplies::maybe(checked(sub { undef }))->bstr, '28');
expect('last digit', LeanBridge::FinReplies::maybe(checked(sub { some(n(4)) }))->bstr, '200');
my @seen;
my $sum = LeanBridge::FinReplies::maybe(checked(sub {
    push @seen, $_[0]->bstr;
    return some($_[0]);
}));
expect('round trip', $sum->bstr, '100');
expect('callback inputs', join(',', @seen), '0,1,2,3');
expect('empty bound', LeanBridge::FinReplies::none0(checked(sub { undef }))->bstr, '11');
expect('wide bound', LeanBridge::FinReplies::wide(checked(sub { some($wide->copy->bdec) }))->bstr, $wide->bstr);
expect('absent wide value', LeanBridge::FinReplies::wide(checked(sub { undef }))->bstr, '0');
my @continued;
my $result = LeanBridge::FinReplies::twice(checked(sub { some(n(4)) }), sub {
    push @continued, $_[0]->bstr;
    return $_[0]->copy->binc;
});
expect('second callback', $result->bstr, '101');
expect('continuation argument', join(',', @continued), '50');
print "option-fin-valid:$checks; bare callback rejected before entry\n";
