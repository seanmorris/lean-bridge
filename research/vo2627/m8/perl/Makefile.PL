use strict;
use warnings;
use Config;
use ExtUtils::MakeMaker;
my $sdk=$ENV{PROBE_SDK} // die "Missing SDK";
my $order=$ENV{PROBE_FIRST} // 'copies';
die "Unsupported build" unless $Config{ivsize}==8 && $Config{ptrsize}==8 && $^O eq 'linux';
die "Invalid SDK path" unless $sdk =~ m{\A/[\w./-]+\z} && -f "$sdk/include/views.h";
die "Unknown order" unless $order eq 'copies' || $order eq 'views';
my $libs=$order eq 'copies' ? '-lvo_copies -lvo_views' : '-lvo_views -lvo_copies';
WriteMakefile(
    NAME=>'LeanBridge::Probe', VERSION=>'0.001',
    PREREQ_PM=>{'Math::BigInt'=>0, 'XSLoader'=>0},
    INC=>"-I$sdk/include", dynamic_lib=>{OTHERLDFLAGS=>"-L$sdk/lib $libs -lvo_graph"},
    CCFLAGS=>"$Config{ccflags} -Werror=implicit-function-declaration -Werror=int-conversion",
    OPTIMIZE=>'-O1', LDDLFLAGS=>"$Config{lddlflags} -Wl,-z,nodelete",
    MAN3PODS=>{},
);
