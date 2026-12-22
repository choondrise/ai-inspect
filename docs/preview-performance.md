# Visual Processing benchmark

Measured on Linux x64 under Xvfb with Electron 45.7.0. Eight synthetic spreadsheets per run contained 11,000 rows total per workbook, 16 columns and approximately 3.1 MB of converted data each. The 12- and 20-sheet runs spread those rows across sheets. The benchmark supplies the converter output via a disposable IPC fixture. It measures the app from click to the expected visible cell plus two animation frames. It excludes network and server conversion time.

| Sheets | Alternating two documents, prior / cached | Cycling eight, prior / cached | Renderer working set after alternating, prior / cached |
| -----: | ----------------------------------------: | ----------------------------: | -----------------------------------------------------: |
|      1 |                               558 / 77 ms |                  575 / 420 ms |                                          684 / 692 MiB |
|     12 |                               559 / 84 ms |                  593 / 438 ms |                                          669 / 714 MiB |
|     20 |                               579 / 72 ms |                  571 / 464 ms |                                          667 / 768 MiB |

Times are medians of eight transitions. Working sets are point samples, not peaks. The measurements compare the original single viewer against the cache during development. CPU load, garbage collection, workbook complexity and the target OS all affect these figures. Sheet switching within one workbook measured 119 ms for 12 sheets and 96 ms for 20. Both restored the selected worksheet after switching documents. The client laptop was not measured.

## Repeat the check

Run `npm run desktop:build` and then `BENCHMARK_SHEETS=20 xvfb-run -a node scripts/preview-benchmark.mjs` on Linux. Use 1, 12 or 20 sheets. The default generated workbook approximates the converter fixture. To use actual synthetic converter JSON, pass its file path as the first argument and optionally a desktop build directory as the second. Use only synthetic documents. Run `npm run desktop:smoke` for reset, retry, navigation, selection and eviction checks.

The separate [integration journey](integration.md) exercises the real converter over local HTTPS. An additional batch check used eight formatted 968,663-byte XLSX files, each producing 6,624,645 decoded preview bytes, and an invalid file in fourth position. All eight valid tabs opened. Three previews totaling 19,873,935 bytes spilled to encrypted storage. Reset removed them. The 256 MiB boundary is tested with a synthetic cache double in the unit suite, not a 256 MiB interactive load test.
