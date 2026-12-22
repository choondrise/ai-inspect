# Windows pilot integration acceptance

The HTML review uses simulations. The [pilot decisions](pilot.md) define scope. The server's private report follow-up tracks outstanding wording, placement, template, date-policy and presentation differences. Keep these out of the integration change. A successful transfer does not certify report accuracy.

## Implementation tracker

Mark each step complete with a tested revision and evidence. The first milestone covers steps 1 through 5 for both projects on Windows. The pilot decisions are settled. Expand strict server type checks throughout.

- [ ] 1. Electron foundation and security
- [ ] 2. Server connectivity and authentication
- [ ] 3. Separate PIREKO and WE-KR catalog entries
- [ ] 4. Native file handling and persistent folder preferences
- [ ] 5. Real execution, progress and verified downloads
- [ ] 6. Croatian localization
- [ ] 7. AI-assisted authoring
- [ ] 8. Trial verification and publication
- [ ] 9. Windows packaging and comprehensive testing

### Progress on 12 December 2026

Steps 1 through 5 have a [development build](desktop.md). Linux Electron ran both project workflows with synthetic inputs through the local HTTPS API and generator. Native dialog responses were automated. Encrypted settings and saved folder recovery passed on relaunch. Server release `fec06a3` passed CI and was activated on the pilot VPS. Authenticated catalog and isolated worker checks passed separately. Keep the boxes open pending installed Windows acceptance, including real dialogs, live network tests and interruption cases. The deferred generator findings remain tracked in private Git.

## First working workflow

1. Package the approved React screens in Electron. Keep the offline review as a separate entry point. Production must never substitute simulated workflows, files, progress, checks or scores on failure.
2. Run local UI in a sandboxed renderer. In main, register a secure app protocol, enforce CSP and block unapproved navigation. Use a typed preload bridge with named actions, sender checks and validated arguments and replies. Keep credentials, paths, raw scripts, filesystem and HTTPS access outside React. Test rejected requests and navigation. Follow [Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security) and [OS-backed storage guidance](https://www.electronjs.org/docs/latest/api/safe-storage).
3. Provision one installation with the intended endpoint, verified certificate identity and app credential. Test reachability from the client network, certificate renewal, expired access and incompatible versions. Never bypass TLS or fall back to another server. Check health and capabilities before enabling features.
4. Provide a server-defined catalog entry for each enabled inspection project, alongside saved workflows. The inspection upload requires a project, worksheet role, Word template role and calendar date. A capability flag alone cannot define the card. Check that PIREKO and WE-KR remain distinct after renaming both cards and both input files. Return only display metadata and validated field definitions to the UI. Verify refresh, edits and version changes during setup.
5. Pick files independently or suggest the latest matching files in the single folder saved for that workflow. Ignore temporary Office files, flag ties, recheck changed inputs and show both selections before Run workflow. Pass a calendar date without timezone conversion. Test locked, missing, unsynced and renamed files, Unicode names and identical basenames across directories.
6. Stream only confirmed files with hashes and server-provided limits. Track one request key per intent. Reconcile status after lost responses, including start and stop. Never rerun automatically. Distinguish cancellation requested, cancelled, failed and unknown. A server job can outlive a closed window. No draft or job restoration on relaunch.
7. Choose a destination before approving the exact result manifest for transfer. Separate download authorization from human acceptance of content. Reject unsafe paths, verify size and digest, write temporary files and finalize without silent overwrite. Test cancellation, locked targets, disk full and expiry. Open the saved Word report externally and check dates, numbering, text and photos against the same generator version.

## First milestone acceptance tests

- On Windows, start offline, restore the network and press Retry. Confirm that the real catalog loads once. Repeat with a busy server. A second run must not start.
- Save different folders for PIREKO and WE-KR, move and resize the window, then relaunch. Check folder isolation and visible window bounds, including after disconnecting a monitor. Remove a saved folder and verify that the user can reselect it or pick files manually from separate locations.
- Run PIREKO through to a verified local Word file. Repeat with WE-KR. Check transfer percentages against byte counts and indeterminate progress when totals are unknown. Double-click Run, disconnect after submission and verify a single execution.
- Attempt to close during upload, execution and download. Verify the warning and the option to stay. Confirm that closing and relaunching never starts another run.
- Include each newly integrated server module in strict type checks. Verify that CI rejects an incompatible field type.

## Full pilot

- After the first working report, verify Croatian labels, date display, validation, connection errors and file dialogs before client delivery. Check that locale changes leave calendar dates and workflow identifiers unchanged.

- Refresh and edit server workflows across restarts. Validate server-defined inputs and options. Handle a busy runner and rejected or stale definitions. Verify one and multiple inputs and outputs, a seven-input 48-output batch, Save all, collisions and partial failure. Report which files succeeded. A download retry must not run the workflow again.
- Exercise the client's [Codex login](https://developers.openai.com/codex/auth/) on the server. Test a clarification, text-only turn, incremental attachments, Stop, examples, more than three files as an archive and independent draft threads. Verify session-only draft rename, delete, switch, close and reset on publication. Expired login or quota must leave deterministic workflows usable. No paid fallback.
- Only Set up trial begins reusable preparation. Freeze a candidate version and checks, accept independent test inputs and expected files, pair each output, then run in isolation. Provide reproducible comparisons, explain mismatches and invalidate stale results after edits. Authoring may use AI. Trials, comparison and published execution must pass with AI disabled. Explicitly record allowed overrides. Never override unsafe execution or invalid files.
- Require the server to bind publication to the reviewed candidate, inputs, paired references, checks and decision. Retain the approved evidence, then refresh and run with changed inputs after restart. Test duplicate publication. Existing preparation and activation alone do not demonstrate this flow.
- Test temporary result expiry after 24 hours and retained examples separately. Check [storage and downloads](desktop.md#storage-and-downloads), including idle uploads, cancelled operations, repair references and older published versions. Hiding a thread does not delete server records. Log sanitized correlation IDs and failures. Rehearse manual updates and rollback.

## Evidence required

Run desktop and server gates, contract tests against an isolated service and installed journeys on a clean Windows machine without developer tools. Before distribution verify signing, hardened Electron fuses, icons, shortcuts and manual upgrade. Run the authenticated end-to-end report on the intended network. Include offline startup, connection loss, cancellation races, wrong certificate, changed inputs and failed downloads. Record the installer hash, server revision, configuration version, test results, known differences and human sign-off without client documents or credentials. Keep a working prior installer and compatible server release.

### Windows test handoff

The [personal test build](desktop.md#windows-11-x64-personal-test) supports a separate synthetic practice run without live provisioning. Record Windows version, ZIP SHA-256, native dialog results, folder isolation, close and cancellation behavior, saved report checks and any failures. Recheck on Windows with the live service once provisioning is authorized. The local fixture does not establish live network acceptance or signing.

### Live Linux verification, 2026-12-13

Desktop `d82acd2` connected to VPS revision `fec06a3` with OS-protected settings.
The default Linux profile loaded both projects after relaunch. A separate sandboxed
Electron profile used synthetic inputs and automated native dialog responses.
PIREKO used a saved folder and WE-KR used individual selections. Both runs for
27 November 2026 produced Word downloads identical byte for byte to the corresponding
synthetic practice references. Catalog refresh, missing folder recovery, saved folder
persistence and compact layout passed. The broker was idle before and after the runs.

These references test integration with the existing generator. Human review of
report accuracy, live Windows testing, interruption and cancellation checks remain open.

### Client account onboarding

The pilot VPS already had a signed-in ChatGPT account. A fresh client server cannot
assume this. The installation credential connects Electron to the broker and never
signs the client into ChatGPT. Before enabling authoring for a new client, arrange a
server-side Codex login with the client's own subscription. Confirm account readiness
without logging identities, codes or tokens. Verify a text turn and synthetic document
turn. Leave saved workflows and reports usable without that login or after expiry.
Never substitute a billed API key.

The development client supports [device authorization](desktop.md#connecting-chatgpt-on-a-dedicated-server), cancellation and expiry. Before acceptance, verify a fresh login on a clean server, denial, revoked access, quota exhaustion and reauthentication. Account switching and sign-out remain operator tasks. Keep account tokens on the dedicated server.

### Live workflows and trial evidence, 13 December 2026

Server release `340b894` passed the private gates and CI with matching package hashes. Both services passed activation checks. The prior installation remains available for rollback. The live subscription answered a text question, converted synthetic TXT to uppercase and prepared a reusable procedure. The isolated deterministic trial matched a separate changed input and reference exactly. No synthetic workflow was published on the live server.

The private desktop journey with `--authoring` uses real HTTPS, SQLite, transfers and publication with a fixture executor. It covers rejected credentials, signed-out authoring, Stop, clarifications, switching drafts, seven inputs, 48 outputs, ZIP integrity, validation, mismatch review, corrected references, publication, metadata edits, relaunch and Save all with partial and full collisions. The report journey uses the actual generator. Both use sandboxed Linux Electron with native picker selections supplied by the harness. Unit tests cover connection loss, cancellation races and verified download retries. No resubmission follows a disconnect.

Remaining acceptance includes the client's fresh Codex sign-in, a client-approved live publication, Windows exercises, long-running storage monitoring, typed non-file options for custom workflows and independent report review. No automatic pairing or semantic similarity percentage is claimed. The installation cannot infer correctness from a single matching example.

### PIREKO authoring regression

Run the private server's disposable Electron journey with `--pireko` and the built desktop. Keep real documents out of fixtures. Attach both November reports and DRA progress in Authoring. Choose Set up trial, uncheck the finished 27 November report, and prepare with the 20 November Word and workbook. The server copies only selected inputs. Repairs retain their existing contract.

Check missing fields, incremental uploads, cancelling input selection, saving the assistant example, reviewing a mismatch, cancelling override and returning to setup. Uploading another file preserves an existing selection. Explicitly choose the finished report in the reference dropdown, remove it and select it again. Exact names take priority when matching assistant files. A renamed file can be used when precisely one unmatched example and one output share its format. Ambiguous pairs need manual upload. Verify the review, saved bytes, publication without override and a rerun with just two inputs. The isolated fixture tests the application contract with a scripted model. Live publication for this case requires an exact custom reference match.

## One-time visual processing

Run the private desktop journey described above with `--visual` and `VISUAL_PREVIEW_PORT` pointing to the private loopback converter. It uses disposable authenticated HTTPS, a real Electron renderer, synthetic Office files and a deterministic executor. Check that the selected paragraph and source cell match the upload manifest, originals stay unchanged, review precedes saving, corrections revoke approval and saved bytes match the corrected artifact. The test substitutes the model and isolated execution step. Separately exercise a signed-in non-production account before rollout. The broker must expose the authenticated preview route and advertise `visualPreview: 1`. Without it the visual entry is hidden.

The offline dataset adds G11 through G15 for selection and removal, ambiguous source resolution, repeated upload, processing activity, correction, approval and mixed XLS/XLSM/XLSX batches. Run `npm run fast`, `npm run slow`, `npm run desktop:build` and the isolated desktop smoke before integration. Keep client documents, credentials and broker state outside the repository.

## Visual processing user acceptance

Use synthetic files only. Run `npm run fast`, `npm run slow`, `npm run desktop:build` and `npm run desktop:smoke`. The offline review offers **Visual > Issue > Preview two questions**. This changes simulated instructions only. The desktop receives real turns and resumes processing when answers are sent.

| Check                                                                | Expected outcome                                                                                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Select several documents, including a rejected file                  | Each valid document opens in its own tab. Rejections identify the affected file. Retry does not require reselecting successful files. |
| Select a target, link a source, drag it into a sentence and type     | Only the reference uses bold monospace and a rounded background. The next character follows the reference.                            |
| Open a Word or Excel location twice, including after switching files | The read-only viewer reveals the same saved location each time without changing the instruction.                                      |
| Answer a later question first, switch workspace tabs and go back     | One question is visible. Arrows retain drafts and selections. Submission requires all answers.                                        |
| Interrupt a reply and retry, then answer a plain follow-up           | Retry preserves the job, turn and answer. The next question has a fresh draft.                                                        |
| Review and approve results, stop a download and retry                | Approval requires opening every result. Stop stays next to Download.                                                                  |

The Electron smoke uses a disposable profile, local preview data and simulated IPC replies. Server checks exercise authenticated job state and synthetic document conversions separately. Verify native Windows selection, a provisioned server and a human-reviewed output before production acceptance.
