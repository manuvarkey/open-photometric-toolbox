# Direct-ratio follow-up

The CU zone mapping and normalization have been repaired. Export can now generate four-zone direct-ratio estimates with a user-selected nominal spacing-to-height ratio. LiTG 3.5 validation remains open.

## Confirmed CU defect and repair

`computeCUTable` used eight coefficient pairs starting with the pair for the second downward zone. It therefore attenuated 0°–10° with the 10°–20° multiplier, shifted every following pair, and omitted 80°–90° altogether. The first zone instead has multiplier one; nine zones must contribute.

The nine-zone mapping is independently corroborated by Ferial Shayeganfar's TU Wien doctoral thesis, *Application of Semantic Web Material Libraries in AEC Context* (2009), Listing 4.5 on printed pp.87–88 / PDF pp.99–100. The author's CU implementation identifies its coefficient source as the IESNA Lighting Handbook, eighth edition, Fig.9-27. The [university-hosted PDF](https://repositum.tuwien.at/bitstream/20.500.12708/13645/2/Shayeganfar%20Ferial%20-%202009%20-%20Application%20of%20semantic%20web%20material%20libraries%20in...pdf#page=99) was downloaded and the coefficient page visually checked; the following page also confirms lamp-flux normalization. SHA-256: `06417a23283d26ffca71f53b8b927d5474bca413370ff5386602c28ea976dd96`.

The previously decompiled **core** method `LAICalcNET.Module1.gsbCalcZonalLumens2` independently has the same nine indexed entries. No additional UI code was inspected or decompiled. Neither that method nor the thesis establishes LiTG equivalence.

The repair inserts the missing first pair and iterates over all nine pairs. It also supplies rated lamp flux to the relative-photometry CU denominator; absolute photometry uses emitted flux. The transfer equations themselves are unchanged. The new regression check first failed on the old implementation: a source emitting solely into 0°–10° returned CU 0.96 rather than 1.00 at RCR 1 with black ceiling/walls. It now passes. A source emitting solely into 80°–90° gives 0.12 at RCR 1 instead of zero. The black-ceiling/black-wall column isolates the direct component because reflected floor light is absorbed above it.

A second regression first failed with CU 1.00 instead of 0.63 for a uniform 100 cd downward source with 1,000 rated lamp lumens. The corrected result includes the fixture efficiency. The same absolute-photometry web gives CU 1.00, while zero-output data gives zero CU throughout the table.

The test covers each individual zone at RCR 1, 5 and 10, a mixed distribution, upward flux normalization RCR zero, relative/absolute normalization and zero output. Reference multiplier values were evaluated separately with Python Decimal at 40-digit precision. This validates the IES mapping repair; it is not a claim of comprehensive CU certification.

## Export candidate comparison

The candidate calculation was:

`candidate(k) = Σ[flux(zone n) × exp(−A[n] × (5/k)^B[n])] / downward flux`

It uses all nine IES zones, unrounded physical zone flux and the ten EULUMDAT room indices. Two manufacturer-supplied LDTs from the existing [SPX/LEDiL interoperability check](feature_verification.md#manufacturer-interoperability-provenance) supply independent ratio records. The [comparison JSON](direct-ratio-comparison.json) retains every value, source identity and method.

| Fixture | Room index | Supplied LDT ratio | IES candidate |
| --- | ---: | ---: | ---: |
| ILYAD F TW 42° 2700K | 0.6 | 0.57 | 0.594841 |
| ILYAD F TW 42° 2700K | 5.0 | 0.81 | 0.913774 |
| ILYAD F TW 61° 2700K | 0.6 | 0.55 | 0.498928 |
| ILYAD F TW 61° 2700K | 5.0 | 0.81 | 0.899279 |

The maximum absolute differences are 0.103774 and 0.089279, far beyond rounding of the supplied two-decimal values. These files are independent comparison evidence, not certified LiTG reference cases: their ratio calculation provenance is not known. The mismatch cannot establish which method generated their values. It does show that this candidate does not reproduce them and is insufficient evidence for enabling automatic export. Intensities were not rescaled to improve agreement.

## Missing validation contract

The [official LiTG 3.5 summary](https://www.litg.de/media/19228.3.5_Kurzfassung_Wirkunsgradverfahren) distinguishes point-source zonal multipliers from a linear-source strip method and specifies luminaire layout assumptions. The public summary lacks the detailed tables and worked cases. The full publication remains listed by the [publisher](https://www.litg.de/Weiterbildung/LiTG-Publikationen.html), ISBN 978-3-927787-01-8.

LiTG validation requires the point and linear source definitions, room dimensions and arrangement rules, normalization convention, multiplier and strip equations, and independent worked cases for the ten room indices.

## QLumEdit and the SLL four-zone method

The direct-flux calculation and supported spacing choices were taken from [QLumEdit’s `eulumdatcalculate.cpp`](https://github.com/cagrin/QLumEdit/blob/99961d23c9d24badd7179d5c175f415346353b38/sources/eulumdatcalculate.cpp) and independently identified in [SLL Code for Lighting (2012)](https://www.cibse.org/knowledge-research/knowledge-portal/archived-sll-code-for-lighting-2012-pdf), §12.3.3, equation 12.6 and [Table 12.8](https://www.scribd.com/document/532612444/LbXgPJB15ev). The published table gives GML2 = +0.026 at nominal spacing-to-height ratio 1.50 and room index 4.00, where QLumEdit uses −0.026. The toolbox uses the published value.

For each room index, the method weights cumulative flux through 41.4°, 60°, 75.5° and 90°. The toolbox uses its existing flux integrator to evaluate every zone boundary and normalize by total emitted luminaire flux, following QLumEdit’s choice of denominator. QLumEdit stops each sum at the last sampled angle inside the zone and its coarse isotropic test expects a negative first ratio. Estimates in the toolbox are bounded by zero and the downward fraction of emitted flux. Zero-output data cannot produce estimates. The default spacing in the dialog is 1.00 and estimates require the user to confirm export.

The table shows the maximum absolute difference across all ten room indices between estimates at nominal spacing 1.00 and ratios stored in six reference files. The settings used to generate the stored ratios are unknown.

| Reference file | Maximum difference |
| --- | ---: |
| QLumEdit `floor_uplight.ldt` | 0.010728 |
| QLumEdit `fluorescent_luminaire.ldt` | 0.024446 |
| QLumEdit `projector.ldt` | 0.007536 |
| QLumEdit `road_luminaire.ldt` | 0.022251 |
| SPX/LEDiL ILYAD F TW 42° 2700K | 0.114617 |
| SPX/LEDiL ILYAD F TW 61° 2700K | 0.109429 |

All four [QLumEdit template files](https://github.com/cagrin/QLumEdit/tree/99961d23c9d24badd7179d5c175f415346353b38/sources/templates) imported. QLumEdit's editor labels Isym 3 rows starting at C90. The toolbox follows the documented EULUMDAT order beginning at C270 and wrapping through C0. The road template comparison uses the toolbox's interpretation. The manufacturer comparisons use the [same two SPX/LEDiL inputs as the IES zoning check](https://www.spx-lighting.com/telechargement/photometries_ldt_ilyad_f_tw/?tmstv=1667831848).

QLumEdit also validates LDT fields and calculates light output ratio and downward flux fraction. The toolbox already validates record counts, angular order and numeric ranges and uses integrated flux for derived output ratios. Its parser also supports documented absolute lamp counts and Ityp 0. The reviewed QLumEdit calculation source contains the four-zone estimates and flux metrics. It provides no equations or benchmarks for IES CU, BUG, UGR, or goniometer conversion.
