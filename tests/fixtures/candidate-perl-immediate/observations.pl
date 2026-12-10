use v5.36;
use Config;
use Cwd qw(abs_path);
use Digest::SHA;
use JSON::PP;
use LeanBridge::Dials;

sub failure ($call) {
    my $ok = eval { $call->(); 1 };
    my $e = $@;
    die "expected a typed failure" if $ok || !ref($e);
    return $e;
}

my @counts = (0 + LeanBridge::Dials::counts());
my $empty = LeanBridge::Dials::sequence(0);
push @counts, 0 + LeanBridge::Dials::counts();
my @empty = $empty->next;
push @counts, 0 + LeanBridge::Dials::counts();
$empty->close;
push @counts, 0 + LeanBridge::Dials::counts();

my $units = LeanBridge::Dials::units(4);
my @units = map { [$units->next] } 1..4;
my $factory = failure(sub { LeanBridge::Dials::checked(0) });
my $checked = LeanBridge::Dials::checked(1);
my @first = $checked->next;
my $step = failure(sub { my @bad = $checked->next });
my @after_step = $checked->next;
my $bad_units = LeanBridge::Dials::units(1);
my @before_io = $bad_units->next;
my $io = failure(sub { my @bad = $bad_units->next });

my $owner = LeanBridge::Dials::issue(83);
my $walk = LeanBridge::Dials::tickets($owner);
my ($item) = $walk->next;
my $same_item = $item->same_resource($owner) ? 1 : 0;
$owner->close;
my $ticket_err = failure(sub { my @bad = $walk->next });
my $payload = $ticket_err->payload;
my $same_payload = $payload->same_resource($item) ? 1 : 0;
$walk->close; $item->close;
my $serial = 0 + LeanBridge::Dials::read_ticket($payload);
$payload->close;
my $again = LeanBridge::Dials::sequence(2);
my @again; while (my ($n) = $again->next) { push @again, 0 + $n }
my $base = abs_path("$ENV{EXPECT_PERL_LIB}/$Config{archname}") // die 'no install';
open my $maps, '<', '/proc/self/maps' or die $!;
my (%mapped, %loaded);
while (<$maps>) { chomp; $mapped{$1} = 1 if /\s(\/.*)\z/ }
for my $role (qw(Runtime Dials)) {
    my $pm = "LeanBridge/$role.pm";
    die "wrong $pm" unless (abs_path($INC{$pm}) // '') eq "$base/$pm";
    my $xs = "auto/LeanBridge/$role/$role.$Config{dlext}";
    my @xs = grep { m{/\Q$xs\E\z} } keys %mapped;
    die "wrong $xs" unless @xs == 1 && $xs[0] eq "$base/$xs";
    for my $p ($pm, $xs) {
        open my $f, '<:raw', "$base/$p" or die $!;
        $loaded{$p} = Digest::SHA->new(256)->addfile($f)->hexdigest;
    }
}
open my $marker, '<', 'state' or die $!;
say JSON::PP->new->canonical->encode({
    loaded => \%loaded, counts => \@counts, empty => \@empty, units => \@units, first => \@first,
    factory => [ref($factory), $factory->declaration, $factory->payload],
    step => [ref($step), $step->declaration, $step->payload], after_step => \@after_step,
    before_io => \@before_io, io => [ref($io), $io->declaration, $io->message],
    ticket => [ref($ticket_err), $ticket_err->declaration, $same_item, $same_payload, $serial, 0 + LeanBridge::Dials::closed_tickets()],
    recovered => \@again, state => scalar(<$marker>),
    async_loaded => exists($INC{'Future.pm'}) || exists($INC{'IO/Async/Loop.pm'}) ? 1 : 0,
});
