use strict;
use warnings;
use Math::BigInt;
use LeanBridge::OptionalParameters;

my $wide = Math::BigInt->new(2)->bpow(160)->binc;
my $value = LeanBridge::OptionalParameters::present();
die "omitted argument lost its Some value" unless ref($value) eq 'LeanBridge::OptionalParameters::Some' && $value->{value} == 9;
die "explicit None became a default" if defined LeanBridge::OptionalParameters::present(undef);
die "explicit zero became a default" unless LeanBridge::OptionalParameters::word(0) == 0;
print LeanBridge::OptionalParameters::natural()->bstr, "\n", LeanBridge::OptionalParameters::natural($wide)->bstr, "\n", LeanBridge::OptionalParameters::word(), "\n";
