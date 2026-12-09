use v5.36;
use Config;
use Cwd qw(abs_path);
use Digest::SHA;
use JSON::PP;

# Run the unchanged application and measure where Perl actually loaded each package.
my ($client, @order) = @ARGV;
die 'unexpected app' unless $client eq 'installed.pl' || $client eq 'failures.pl';
die 'unexpected import order' unless "@order" eq 'Gauge Inspector' || "@order" eq 'Inspector Gauge';
my $base = abs_path("$ENV{EXPECT_PERL_LIB}/$Config{archname}") // die 'missing installed prefix';
for my $role (@order) { require "LeanBridge/$role.pm"; }
my $output = '';
{
    open my $capture, '>', \$output or die $!;
    local *STDOUT = $capture;
    my $ok = do "./$client";
    die $@ if $@;
    die "caller did not complete: $client" unless $ok;
}
open my $maps, '<', '/proc/self/maps' or die $!;
my %mapped;
while (<$maps>) {
    chomp;
    $mapped{$1} = 1 if /\s(\/.*)\z/;
}
my %loaded;
for my $role (qw(Runtime Gauge Inspector)) {
    my $rel = "LeanBridge/$role";
    my $pm = abs_path($INC{"$rel.pm"}) // die "missing $role module";
    my $xs = "auto/$rel/$role.$Config{dlext}";
    die "wrong $role module" unless $pm eq "$base/$rel.pm";
    my @origins = grep { m{/\Q$xs\E\z} } keys %mapped;
    die "wrong loaded $role XS" unless @origins == 1 && $origins[0] eq "$base/$xs";
    for my $path ("$rel.pm", $xs) {
        open my $f, '<:raw', "$base/$path" or die $!;
        $loaded{$path} = Digest::SHA->new(256)->addfile($f)->hexdigest;
    }
}
print JSON::PP->new->canonical->encode({client=>$client, order=>\@order, output=>$output, loaded=>\%loaded}), "\n";
