# More fictional test cases

Use evaluation date 2026-12-19. The company name you enter is only a label. Nothing here comes from a real tender or company. Regenerate with `python demo/generate_cases.py`.

| Tender | Bidder | Files | Score | Coverage | Risk | Why |
|---|---|---|---:|---:|---|---|
| cctv | Demo Netra Vision | bid_netra | 100 | 100% | Low | Everything passes |
| cctv | Demo Drishti Cameras | bid_drishti | 71.43 | 100% | High | 42% local content against 50%, expired OEM letter |
| cctv | Demo Watchlist Traders | bid_watchlist | 85.71 | 100% | High | Matches a simulated debarment record |
| security | Demo Suraksha Services | bid_suraksha | 100 | 100% | Low | Everything passes |
| security | Demo Prahari Guards | bid_prahari | 71.43 | 85.71% | Medium | Inactive EPFO, ESIC registry unavailable |
| stationery | Demo Kagaz Stationers | bid_kagaz | 100 | 100% | Low | Everything passes |
| stationery | Demo Lekhani Supplies | bid_lekhani and bid_lekhani_annexure | 30.77 | 30.77% | High | Near-match GST name, no Udyam, two different local content figures |
| laptops | Demo Ganak Computers | bid_ganak and bid_ganak_gst | 100 | 100% | Low | Everything passes |
| smart_classrooms | Demo Vidya Infotech | bid | 100 | 100% | Low | The long case: all nine requirements |

`laptops/tender_scanned.pdf` and `laptops/bid_ganak_gst_scanned.pdf` are image-only copies that need OCR and should give the same result.

`smart_classrooms` is a 14-page tender and the 14-page bid that answers it clause by clause. `tender_scanned.pdf` and `bid_scanned.pdf` are image-only copies with stamps, signatures, tilt and grain. Regenerate with `python demo/generate_big_case.py`.
