# Perl Gauge field review

`Gauge.binding-ir.json` is the explicit reviewed input for the CPAN Gauge author. Supply this file before building either route. Do not derive a review from the ordinary build under test.

The November [reviewed package receipt](../../../docs/evidence/perl-host-record-20261126/reviewed.package-set.json) records the binding identity `c32138efa762cc326c11367303aaa92cf3673360c9b672edd140ed7607e52779` and the whole project tree `cdda13cd2990b4cc1cac01bf96bbec15a94d63a8a4357c0f4eb221a113722e6a`. To recover the missing file, we elaborated the historical ordinary Gauge project with the frozen compiler and applied the original author's documented edit to the first field. The recovered review matches **both** identities; its file SHA-256 is `a384463b4285fb0c93ce358e4776ec8b88f01796cde55048892483ddb3926e64`.

The project preflight reproduces the ordinary, reviewed and Inspector trees and rejects swapped meter fields. It does not demonstrate that a new CPAN archive can be installed.
