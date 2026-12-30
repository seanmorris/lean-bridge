use strict;
use warnings;
use Config;
use JSON::PP;
use POSIX ();
use Scalar::Util qw(reftype weaken);
use LeanBridge::Probe;

# All native dependencies must come from the same installation.
open my $maps, "<", "/proc/self/maps" or die $!;
my %seen;
while (<$maps>) {
    $seen{$2}{$1}=1 if m{(/[^ ]*)/(lib(?:leanshared|vo_copies|vo_graph|vo_views)\.so)$};
}
close $maps;
my %dirs=map { $_=>1 } map { keys %$_ } values %seen;
die "Runtime identity" unless keys(%seen)==4 && keys(%dirs)==1;

my ($scope, $checks, $rejected, %suites);
sub check {
    die "$scope check ".($checks+1)." failed at line ".(caller)[2]."\n" unless $_[0];
    ++$checks;
}
sub equal {
    no warnings 'recursion';
    my ($a,$b)=@_;
    return !defined($a) && !defined($b) unless defined($a) && defined($b);
    return 0 if ref($a) ne ref($b);
    return $a eq $b unless ref $a;
    return $a->bcmp($b)==0 if ref($a) eq 'Math::BigInt';
    if (reftype($a) eq 'ARRAY') {
        return 0 if @$a!=@$b;
        for (0..$#$a) { return 0 unless equal($a->[$_],$b->[$_]) }
    } else {
        return 0 if keys(%$a)!=keys(%$b);
        for (keys %$a) { return 0 unless exists($b->{$_}) && equal($a->{$_},$b->{$_}) }
    }
    return 1;
}
sub n { Math::BigInt->new(shift) }
sub obj { my $type='LeanBridge::Probe::'.shift; $type->new(@_) }
sub leaf { obj('Tree::Leaf',n=>$_[0]) }
sub children { obj('Tree::Children',xs=>[@_]) }
sub pairs { obj('TreeEntries',pairs=>[@_]) }
sub branch { obj('NestedTree::Branch',children=>obj('EntriesTreeXa5cab6a4da16',pairs=>[@_])) }
sub some { obj('Some',shift) }
sub invoke {
    my $method=LeanBridge::Probe->can(shift) or die "Missing operation";
    return $method->(@_);
}
my $big=n(2)->bpow(4096)->badd(91);
my ($leaf,$other)=(leaf($big),leaf(n(71)));
my $tree=children($leaf,$other);
my $checked=obj('CheckedNat',item=>$big,count=>n(2));
my $bad=obj('CheckedNat',item=>n(1),count=>n(0));
my $key="n\0\x{1f4a0}";
my @keys=("", "\0","1","10","2","-0","01","1.0","1e3","9223372036854775808",
    "True","undef","__proto__","\xe9","e\x{301}","\x{e000}","\x{10000}",$key);
my $dup=pairs(["x",$leaf],["x",$other]);
my $pairs=pairs(["2",$other],["10",$leaf]);
my $sorted=pairs(reverse @{$pairs->pairs});
my $nl=obj('NestedTree::Leaf',n=>$big);
my $nested=branch([$key,$nl]);
sub refused {
    my ($why,$fn)=@_;
    my $ok=eval { $fn->(); 1 };
    die "Expected $why at line ".(caller)[2].", got [$@]" if $ok || $@ !~ $why;
    ++$rejected;
    check(LeanBridge::Probe::_live()==0);
    check(equal(invoke('tree',$other),$other));
}
sub suite {
    my ($name,$fn)=@_;
    ($scope,$checks,$rejected)=($name,0,0);
    my $report=$fn->();
    check(LeanBridge::Probe::_live()==0);
    $suites{$name}={checks=>$checks,rejected=>$rejected,%$report};
}

suite copies=>sub {
    my ($a,$b)=(obj('A',item=>n(33)),obj('B',item=>n(57)));
    my $box=obj('BoxNatX147a015d954d',item=>$big);
    my %values=(
        first=>$a, second=>$b, checked=>$checked, tree=>$tree, nested=>$nested,
        bare=>$box, box=>obj('TreeBox',item=>$tree), entries=>$dup,
        standard=>obj('EqBoxStringtoBEqX69293ace6600',item=>$key),
        nested_box=>obj('BoxBoxNatXa3d2fa259440',item=>$box),
        width3=>obj('Width3NatX10ea96993390',item=>$big),
        width4=>obj('Width4NatXbd3b5ba6c46a',item=>n(99)),
        phantom=>obj('TreeTag',count=>$big),
        both=>obj('Even',next=>some(obj('Odd',next=>some(obj('Even',next=>undef))))),
        direct_chain=>obj('ChainNatX4714c02ae5a1',item=>$big,tail=>undef),
        nat_chain=>obj('NatChain',item=>$big,tail=>some(obj('NatChain',item=>n(1),tail=>undef))),
        text_chain=>obj('TextChain',item=>$key,tail=>some(obj('TextChain',item=>'tail',tail=>undef))),
        inherited=>obj('NatChild',toParent=>obj('NatParent',payload=>$big),next=>undef),
        left=>obj('LeftNat',value=>$big,next=>some(obj('RightNatXacdd2451aa4a',next=>undef))),
        right=>obj('RightNat',next=>some(obj('LeftNatX6e43cc965486',value=>$big,next=>undef))),
        outline=>obj('Outline::Node',children=>obj('ChildrenOutlineXe1ad25684518',
            items=>[obj('Outline::Tip',n=>$big)]))
    );
    for my $name (sort keys %values) {
        my $value=$values{$name};
        my $got=invoke($name,$value);
        check($got!=$value && equal($got,$value));
        refused(qr/Expected|Invalid|requires|invalid/,sub { invoke($name,undef) });
    }
    check(equal(invoke('swap_aliases',[$a,$b],[$b,$a]),[$b,$a]));
    check(equal(invoke('ordered',[$big,$key],[$key,n(71)]),[[$big,$key],[$key,n(71)]]));
    check(equal(invoke('repeated',$a,$a),[$a,$a]));
    check(equal(invoke('twice',$checked,$checked),[$checked,$checked]));
    check(!defined invoke('result_only',n(0)));
    check(equal(invoke('result_only',n(9)),some(obj('CheckedNat',item=>n(9),count=>n(9)))));
    refused(qr/status=4/,sub { invoke('checked',$bad) });
    refused(qr/status=4/,sub { invoke('twice',$checked,$bad) });
    refused(qr/Expected/,sub { invoke('first',$b) });
    refused(qr/Expected/,sub { invoke('repeated',$a,$b) });
    for my $value (0,1,"9007199254740993","18446744073709551616",n(2)->bpow(16384)) {
        my $v=leaf(n($value));
        check(equal(invoke('tree',$v),$v));
    }
    for my $bad (0,1.5,'13',undef,[]) {
        refused(qr/Math::BigInt/,sub { invoke('tree',leaf($bad)) });
    }
    refused(qr/negative/,sub { invoke('tree',leaf(n(-1))) });
    refused(qr/finite/,sub { invoke('tree',leaf(Math::BigInt->bnan())) });
    my $alias=invoke('tree',children($leaf,$leaf));
    check($alias->xs->[0]!=$alias->xs->[1] && equal($alias,children($leaf,$leaf)));
    my $cycle=children();
    push @{$cycle->xs},$cycle;
    refused(qr/Cyclic/,sub { invoke('tree',$cycle) });
    pop @{$cycle->xs};
    for my $case (
        ['tree',$other,63,sub {children(shift)}],
        ['outline',obj('Outline::Tip',n=>n(1)),42,sub {
            obj('Outline::Node',children=>obj('ChildrenOutlineXe1ad25684518',items=>[$_[0]])) }],
        ['nested',$nl,31,sub {branch(['a',$_[0]])}]
    ) {
        my ($name,$obj,$max,$wrap)=@$case;
        $obj=$wrap->($obj) for 1..$max;
        check(equal(invoke($name,$obj),$obj));
        refused(qr/limit/,sub {invoke($name,$wrap->($obj))});
    }
    my $failures=0;
    for my $i (0..63) {
        LeanBridge::Probe::_fail_copy($i);
        my $got=eval { invoke('tree',$tree) };
        my $error=$@;
        LeanBridge::Probe::_fail_copy(-1);
        if (!$error) { check(equal($got,$tree)); last }
        check($error=~/status=3/ && LeanBridge::Probe::_live()==0);
        ++$failures;
    }
    check($failures>0 && $failures<64);
    return {operations=>5+keys(%values),allocationFailures=>$failures};
};

suite dictionaries=>sub {
    my @values=map {[$keys[$_],leaf(n($_))]} 0..$#keys;
    my $canonical=pairs(sort {$a->[0] cmp $b->[0]} @values);
    check(equal(invoke('entries',$dup),$dup));
    for my $name ('entry_trees','hash_trees') {
        check(equal(invoke($name,pairs(@values)),$canonical));
        check(equal(invoke($name,$pairs),$sorted));
        check(equal(invoke($name,pairs()),pairs()));
        for my $k (@keys) {
            refused(qr/status=4/,sub {invoke($name,pairs([$k,$leaf],[$k,$other]))});
        }
        for my $k (42,undef,[],1.5) {
            refused(qr/Expected/,sub {invoke($name,pairs([$k,$leaf]))});
        }
        refused(qr/invalid Unicode/,sub {invoke($name,pairs(["\x{dfff}",$leaf]))});
    }
    my $repeated=branch(["a",$nl],["a",$nl]);
    check(equal(invoke('nested_trees',$nested),$nested));
    check(equal(invoke('nested',$repeated),$repeated));
    for ($repeated,branch(['b',$repeated])) {
        refused(qr/status=4/,sub { invoke('nested_trees',$_) });
    }
    refused(qr/status=4/,sub {invoke('bad_nested',$nested)});
    refused(qr/status=4/,sub {invoke('bad_entries',$pairs)});
    return {operations=>5,distinctKeys=>scalar @keys};
};
sub empty_session {
    my ($owners,$slots)=$_[0]->counts;
    check(!$owners && !$slots && !LeanBridge::Probe::_live());
}
sub session { LeanBridge::Probe::Session->new }

suite views=>sub {
    my $s=session();
    {
        my $root=$s->tree($tree);
        my $child=$root->child(0);
        my $kept=$child->retain;
        check(equal($child->snapshot,$leaf) && equal($kept->snapshot,$leaf));
        check(($root->info)[1]==2);
        check(equal($root->pass_back->snapshot,$tree));
        check(equal($root->replace_element(0,$root->child(1))->snapshot,children($other,$other)));
        check(equal($root->replace_variant($child)->snapshot,$leaf));
        refused(qr/status=4/,sub {$root->replace_element(12,$kept)});
        refused(qr/status=6/,sub {$root->child(7)});
        for my $index (-1,2**32,"0",1.5) {
            refused(qr/exact integer/,sub {$root->child($index)});
        }
        refused(qr/status=1/,sub {$child->transfer});
        my $foreign=session();
        refused(qr/status=5/,sub {$root->replace_variant($foreign->tree($tree))});
        check(equal($root->snapshot,$tree));
        my $ticket=$root->transfer;
        refused(qr/status=5/,sub {$root->snapshot});
        refused(qr/status=5/,sub {$child->snapshot});
        my $taken=$ticket->take;
        check(equal($taken->snapshot,$tree));
        refused(qr/status=5/,sub {$ticket->take});
        $taken->close;
        check(equal($kept->snapshot,$leaf));
        $kept->close;
        $kept->close;
        refused(qr/status=5/,sub {$kept->snapshot});
    }
    empty_session($s);
    {
        my $v=$s->checked($checked);
        check(equal($v->pass_back->snapshot,$checked));
        my $edit=obj('CheckedNat',item=>n(5),count=>n(4));
        check(equal($v->replace_fields($edit)->snapshot,$edit));
        refused(qr/status=4/,sub {$v->replace_fields($bad)});
        check(equal($v->snapshot,$checked));
        refused(qr/status=4/,sub {$s->checked($bad)});
        my $raw=$s->entries($dup);
        check(equal($raw->pass_back->snapshot,$dup));
        refused(qr/status=1/,sub {$raw->lookup("x")});
        check(equal($s->nested($nested)->pass_back->snapshot,$nested));
        my $nested_view=$s->nested_trees($nested);
        check(equal($nested_view->lookup($key)->snapshot,$nl));
        check(equal($nested_view->insert("new",$nested_view->lookup($key))->remove("new")->snapshot,$nested));
        check(equal($nested_view->pass_back->snapshot,$nested));
    }
    for my $name ('entry_trees','hash_trees') {
        refused(qr/status=4/,sub {$s->$name($dup)});
        my $v=$s->$name($pairs);
        my $next=$s->tree($leaf);
        check(equal($v->pass_back->snapshot,$sorted));
        refused(qr/status=6/,sub {$v->lookup($key)});
        refused(qr/status=6/,sub {$v->remove("absent")});
        refused(qr/Expected/,sub {$v->lookup(10)});
        refused(qr/invalid Unicode/,sub {$v->lookup("\x{dfff}")});
        for my $k (@keys) {
            next if $k eq "2" || $k eq "10";
            my $changed=$v->insert($k,$next);
            check(equal($changed->lookup($k)->snapshot,$leaf));
            check(equal($changed->remove($k)->snapshot,$sorted));
            refused(qr/status=4/,sub {$changed->insert($k,$next)});
            check(equal($changed->lookup($k)->snapshot,$leaf));
        }
        check(equal($v->snapshot,$sorted));
    }
    empty_session($s);
    {
        my $v=$s->tree($tree);
        for my $fn (sub {$v->retain},sub {$v->snapshot},sub {$v->pass_back},sub {$v->child(1)}) {
            LeanBridge::Probe::_fail($$s,0);
            refused(qr/status=3/,$fn);
            LeanBridge::Probe::_fail($$s,-1);
            check(equal($v->snapshot,$tree) && ($s->counts)[1]==1);
        }
        my $exception=bless {},'VisitError';
        my $visits=0;
        eval {
            $v->visit(sub {
                ++$visits;
                check($_[0]==$v);
                refused(qr/status=7/,sub {$s->close});
                $v->visit(sub {++$visits; die $exception});
            });
        };
        check($@==$exception && $visits==2);
        my $copy;
        $v->visit(sub { $copy=$_[0]->snapshot });
        check(equal($copy,$tree));
        my $same=$v->retain;
        $same->visit(sub {$_[0]->close});
        refused(qr/status=5/,sub {$same->snapshot});
        for my $fn (sub {$v->snapshot},sub {invoke('tree',$tree)}) {
            my $error;
            {
                no warnings 'redefine';
                local *Math::BigInt::new=sub { die "injected output failure\n" };
                eval { $fn->() };
                $error=$@;
            }
            check($error=~/injected output/ && LeanBridge::Probe::_live()==0);
            check(equal($v->snapshot,$tree));
        }
    }
    empty_session($s);
    my $expired=$s->tree($tree)->retain;
    my $saved=$expired->snapshot;
    $s->close;
    refused(qr/status=5/,sub {$expired->snapshot});
    check(equal($saved,$tree));
    return {sites=>7};
};

suite isolation=>sub {
    my $s=session();
    my $root=$s->tree($tree);
    my $child=$root->child(1);
    my $kept=$child->retain;
    my $weak=$root;
    weaken($weak);
    undef $root;
    check(!defined $weak);
    refused(qr/status=5/,sub {$child->snapshot});
    check(equal($kept->snapshot,$other));
    $kept->close;
    for (1..100) { my $temp=$s->tree($other) }
    empty_session($s);
    my $v=$s->tree($leaf);
    my $pid=fork();
    die "fork failed" unless defined $pid;
    if (!$pid) {
        my $denied=0;
        for my $fn (sub {$v->snapshot},sub {session()},sub {invoke('tree',$leaf)},sub {$v->close},sub {$s->close}) {
            eval { $fn->() };
            ++$denied if $@=~/status=5/;
        }
        POSIX::_exit($denied==5 ? 0 : 1);
    }
    check(waitpid($pid,0)==$pid && $?==0);
    my $thread="unthreaded";
    if ($Config{useithreads}) {
        require threads;
        my $test=threads->create(sub {
            my $denied=0;
            for my $fn (sub {session()},sub {invoke('tree',$leaf)},sub {LeanBridge::Probe::_live()}) {
                eval { $fn->() };
                ++$denied if $@=~/status=5/;
            }
            return $denied==3 && !eval { $v->snapshot; 1 } ? "refused" : "failed";
        });
        $thread=$test->join;
        die "foreign thread accepted" unless $thread eq "refused";
    }
    check(equal($v->snapshot,$leaf) && equal(invoke('tree',$leaf),$leaf));
    $v->close;
    empty_session($s);
    $s->close;
    return {thread=>$thread,fork=>'refused',collected=>100};
};
print JSON::PP->new->canonical->encode(\%suites),"\n";
