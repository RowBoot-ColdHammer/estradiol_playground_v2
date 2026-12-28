# Simulator documentation

This directory contains the current self-contained mathematical report suite for
the simulator package. All reports record the same 2026-12-28 snapshot
(branch `work/estradiol-sim-layout-20261227`, `HEAD`
`3981f115ee1ba79bb8a2644f464ff2329e57f232`) and each passed an internal
implementation accuracy gate (a same-system check, not independent or external
validation). The temporary verification logs were deleted after acceptance, so
only the five reports remain in this suite.

## Reports

- **Injectables** — [Injectable estradiol mathematics](./researches/injection_mathematics.md): all six
  injectable ester models, single-dose and repeated-dose mathematics, steady
  state, bands, metrics and the EV 6 mg weekly example.
- **Transdermal** — [Transdermal estradiol mathematics](./researches/transdermal_mathematics.md): gel and
  the twice-weekly and once-weekly patch models, their distinct dose bases and
  state-transition/removal semantics.
- **Oral** — [Oral estradiol mathematics](./researches/oral_mathematics.md): the saturable
  oral model, Bateman shape, periodic state, metrics and worked examples.
- **Sublingual** — [Sublingual estradiol mathematics](./researches/sublingual_mathematics.md): the
  exploratory anchor model, its 52-point assumption envelope and its
  repeated-dose limitations.
- **Superimposition** — [Superimposition mathematics](./researches/superimposition_mathematics.md): the
  shared-axis overlay, finite custom event summation, grids, bands and the
  four-route example.

## Research-only limitation

These reports describe an **educational and research simulator only**. They are
not medical advice, not a dosing tool and not a clinically validated prediction
of an individual blood test. Models are low confidence; parameters inherited
from third-party sources have incomplete or unverified provenance, stored
parameter draws and anchor grids are not calibrated confidence intervals, and no
output has been externally validated. Reported model values are illustrative
simulation outputs, not target levels or recommended regimens.
