use strict;
use warnings;
use JSON::PP ();
use Math::BigInt;
use LeanBridge::FinReplies;

sub n { Math::BigInt->new($_[0]) }
sub some { LeanBridge::FinReplies::Some->new($_[0]) }
sub checked { LeanBridge::FinReplies::Runtime::Callback->new(code => $_[0], recovery => undef) }

my $wide = n('184467440737095516170');
my @results;
# A real exception from application code must escape as itself and suppress the
# continuation. This control is independent of whether Lean rejects a reply.
my ($thrown, $continued) = (0, 0);
my $escaped = eval {
    LeanBridge::FinReplies::twice(checked(sub { ++$thrown; die "fin-control-sentinel\n" }),
        sub { ++$continued; return n(1) });
    1;
};
die "callback exception control failed\n"
    if $escaped || "$@" ne "fin-control-sentinel\n" || $thrown != 1 || $continued;
sub observe {
    my ($label, $bound, $value, $operation) = @_;
    my (@calls, @after);
    my $call = sub {
        my ($valid) = @_;
        my $reply = checked(sub {
            push @calls, ''.$_[0]->bstr unless $valid;
            return undef if $valid && $bound eq '0';
            return some(n($bound)->bdec) if $valid;
            return some($operation eq 'maybe' && $_[0]->bstr ne '2' ? $_[0] : $value);
        });
        my $next = sub { push @after, ''.$_[0]->bstr unless $valid; return $_[0]->copy->binc };
        return LeanBridge::FinReplies::maybe($reply) if $operation eq 'maybe';
        return LeanBridge::FinReplies::none0($reply) if $operation eq 'none0';
        return LeanBridge::FinReplies::twice($reply, $next) if $operation eq 'twice';
        return LeanBridge::FinReplies::wide($reply) if $operation eq 'wide';
        die "unknown operation";
    };
    my $answer;
    my $returned = eval { $answer = $call->(0)->bstr; 1 };
    my $exception = "$@";
    # A Perl croak appends a file:line suffix; don't retain machine-local install paths.
    $exception =~ s/ at [^\n]* line [0-9]+\.?\n?\z//;
    push @results, {case => $label, bound => "$bound", input => ''.$value->bstr,
        observed => $returned ? {value => "$answer"} : {error => $exception},
        calls => \@calls, continued => \@after, nextValid => ''.$call->(1)->bstr};
}
observe('at-bound', '5', n(5), 'maybe');
observe('large-number', '5', n(2)->bpow(200), 'maybe');
observe('empty-bound', '0', n(0), 'none0');
observe('wide-bound', $wide->bstr, $wide, 'wide');
observe('wide-above', $wide->bstr, $wide->copy->binc, 'wide');
observe('continuation', '5', n(5), 'twice');
print JSON::PP->new->canonical->encode(\@results), "\n";
