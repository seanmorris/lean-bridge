use strict;
use warnings;
use Math::BigInt;
use LeanBridge::NativeFin;

sub n { Math::BigInt->new("$_[0]") }
for my $i (0 .. 9) {
    die "unexpected mirror at $i" unless LeanBridge::NativeFin::mirror(n($i))->bstr eq (9 - $i);
}
my $last = n(2)->bpow(70)->bsub(1);
print join(' ', 'direct-fin:', LeanBridge::NativeFin::only(n(0))->bstr,
    LeanBridge::NativeFin::wrap(n(14))->bstr, LeanBridge::NativeFin::succ_huge($last)->bstr,
    LeanBridge::NativeFin::label(n(11), n(3), 'slot')), "\n";
