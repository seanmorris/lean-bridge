use strict;
use warnings;
use Math::BigInt;
use LeanBridge::DependentFin;

my $bound = Math::BigInt->new(2)->bpow(130);
my $next = $bound->copy->binc;
print LeanBridge::DependentFin::mirror($bound, $bound->copy->bdec)->bstr, "\n";
my $ok = eval { LeanBridge::DependentFin::label($next, $bound, $bound, 'edge'); 1 };
my $error = "$@";
my $diagnostic = 'arg2 is not below its dependent Fin bound arg1';
die "wrong dependent-bound rejection: $error" if $ok || index($error, $diagnostic) != 0;
print substr($error, 0, length($diagnostic)), "\n";
print LeanBridge::DependentFin::label($bound, $next, $bound, 'edge'), "\n";
