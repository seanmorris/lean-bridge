use strict;
use warnings;
use Math::BigInt;
require LeanBridge::StructuralSubtypes;

my $scalar = LeanBridge::StructuralSubtypes->can('scalar') or die 'missing scalar';
my $wide = Math::BigInt->new(2)->bpow(130)->badd(7);
my $actual = $scalar->($wide);
die 'expected Math::BigInt' unless ref($actual) eq 'Math::BigInt';
print $actual->bstr, "\n";
my $accepted = eval { $scalar->(Math::BigInt->bzero); 1 };
my $err = $@;
my $cause = 'arg0 was rejected by StructuralSubtypes.checkedPositive';
my $file = __FILE__;
die 'expected exact checkedPositive error' if $accepted || $err !~ /\A\Q$cause\E at \Q$file\E line [1-9][0-9]*\.\n\z/;
print "checkedPositive rejected zero\n";
print $scalar->(Math::BigInt->bone)->bstr, "\n";
