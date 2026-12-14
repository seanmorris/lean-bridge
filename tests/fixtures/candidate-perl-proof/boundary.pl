use strict;
use warnings;
use LeanBridge::DirectProofErasure;

my $keep = \&LeanBridge::DirectProofErasure::keep;
my @values = (0, 2147483647, 4294967295);
for my $value (@values) {
    die "payload changed\n" unless $keep->($value) == $value;
}
eval { $keep->() };
die "missing zero-argument rejection\n" unless $@ =~ /expects 1 arguments|Usage:/i;
eval { $keep->(1, 0, 1) };
die "proof slots leaked into runtime\n" unless $@ =~ /expects 1 arguments|Usage:/i;
for my $value (-1, 4294967296) {
    eval { $keep->($value) };
    die "missing range rejection\n" unless $@;
}
die "recovery failed\n" unless $keep->(42) == 42;
print 'proof-boundary:' . join(',', @values) . ";arity:2;range:2;recovered:42\n";
