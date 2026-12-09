use strict;
use warnings;
use Math::BigInt;
use LeanBridge::Specialized;

for my $open (qw(echo choose first duplicate)) {
    die "uninstantiated generic exposed: $open" if LeanBridge::Specialized->can($open);
}
my $wide = Math::BigInt->new(2)->bpow(130)->badd(7);
print join(',', LeanBridge::Specialized::echo_word(4294967295),
    LeanBridge::Specialized::choose_word(LeanBridge::Specialized::false(), 99),
    LeanBridge::Specialized::first_text_word('left', 0), LeanBridge::Specialized::double_nat($wide)->bstr,
    LeanBridge::Specialized::double_word(2147483649), LeanBridge::Specialized::choose_word(LeanBridge::Specialized::true(), 23)), "\n";
