# Desktop pilot decisions

The approved offline design is the interaction reference. Keep it runnable against synthetic operations while connecting the same workflow screens to the desktop client. The design review shell stays out of the installed app.

See the [integration acceptance plan](integration.md) for milestones, failure cases and verification. Report wording and presentation corrections are deferred and tracked privately.

## Agreed integration order

Start with existing deterministic workflows on Windows. Keep operating-system integrations behind the Electron bridge so the same screens and contracts can be reused on other platforms. Prove PIREKO end to end before integrating live AI authoring. Expose PIREKO and WE-KR as separate server-defined workflows. Each card supplies the project identifier regardless of filenames.

Add Croatian UI localization after the first working workflow and before client delivery. Keep labels, dates, validation and error messages translatable from the start. Expand strict server type checking as each module is integrated and keep migrated modules in CI.

## Desktop preferences and availability

- Remember one local folder per workflow across restarts. Keep manual selection available for files from different locations. Never upload an entire folder.
- Restore window size and position on launch. Keep the window accessible when the monitor configuration changes.
- If the server is unreachable, open the application with an explanation and **Retry**. Reconnect without restarting the app or resubmitting work.
- Allow one active workflow at a time. Warn before closing during an active operation. Let the user stay in the app. A close request does not prove that the server stopped.
- Show upload and download percentages when the total byte count is known. Show activity without an invented percentage during processing or transfers with an unknown total.

## First acceptance milestone

The owner installs the Windows client personally and configures one dedicated server for one operator. Updates are manual. Use one client build with per-installation configuration. No simultaneous operators, tenant selector, job-level client identity, scheduling or run recovery in this pilot.

1. Connect to the authenticated server, load its catalog and refresh without restarting.
2. Select an Excel workbook and Word template independently or suggest the most recently modified matching files from the workflow’s saved local folder. Confirm the selections and editable report date with Run workflow. Send only the chosen files. Accept arbitrary basenames and any valid report date.
3. Run the existing generator once. Surface failures and cancellations without automatic resubmission. Use the template metadata to advance the report number. Produce one Word report. Preserve images for manual handling.
4. Save to a chosen destination. Verify the 20 November template and 27 November workbook against the approved 27 November report outside Git. Check updated values, dates, numbering and layout separately from manual image edits. Repeat with renamed inputs and an earlier report date. Require human inspection before use.
5. Exercise the installed app on Windows, including shortcuts, icon, uploads, downloads, disconnects, expired authentication and cancellation. The offline browser tests cannot establish desktop or server behavior.

## Authoring and storage

- Use the client's existing ChatGPT or Codex subscription for interactive authoring on the dedicated server. Verify account eligibility and device login with the client. Keep credentials outside the renderer and repository. No automatic switch to paid API usage. Application access and Codex sign-in are separate. See [Codex authentication](https://developers.openai.com/codex/auth/) and [app server](https://developers.openai.com/codex/app-server/).
- Support clarification turns, attachments, stopping, file-free replies and downloadable examples. The assistant may define additional run fields including text, numbers, dates, choices and booleans. Validate field definitions and submitted values against the workflow contract.
- Prepare the script, outputs and checks only on Set up trial. Isolate generated code. Trial comparisons and published runs must be deterministic and independent of AI availability. Keep existing reference pairing, single-example publication and explicit critical mismatch override. One example cannot prove generalization.
- On a compatible server, configure up to ten [independent test cases](desktop.md#independent-test-cases) for the same draft. Each case can contain several input files. Publish all reviewed cases together. Repairs must replay the approved examples before testing the failed run.
- On publication retain the approved test inputs, paired expected outputs and checks with the workflow version for regression tests. Retain the approved examples separately from temporary run files. Keep them on the client's server and out of Git. Do not retain the whole conversation as a test fixture.
- Expire routine results after 24 hours and unpublished trials after 48 hours. Follow the [storage policy](desktop.md#storage-and-downloads). Closing the app discards unfinished chats and unsaved edits. Do not offer recovery at next launch. Explicit Save changes updates presentation metadata. Publish persists approved automation and examples. Verify server cleanup separately from clearing the UI.

## Server integration findings

Read-only review of the installed server source on 2026-12-12 found the following interfaces. These are candidates for reuse. End-to-end behavior and account access still need verification.

| Area                   | Existing source                                                                    | Verify before connecting                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Connection and catalog | Authenticated health, capabilities and workflow list/detail routes                 | Confirm desktop transport and provisioned access. Map responses to a validated renderer model. Check metadata beyond rename. |
| Transfers and jobs     | Staged uploads, jobs, events, artifacts and cancellation                           | Verify upload limits, stop semantics, cleanup and duplicate submission handling.                                             |
| Authoring              | Conversation continuation, reply, workflow preparation, diagnostics and activation | Exercise a synthetic multi-turn task with the intended account. Confirm output mapping and stored examples.                  |
| Execution              | Separate saved and AI workflow runtimes                                            | Use deterministic execution for published automations. Confirm no model calls during runs or comparison.                     |

Maintain server changes in the separate private server repository. The baseline was recovered directly from the installed application on 2026-12-12 and saved under the tag `deployed-v1-20261212`. Keep private code, configuration, client files and runtime state out of the desktop repository.

Check server capabilities before enabling TXT input, workflow metadata editing or batches of up to 64 outputs. The pilot server supports name, description, icon and color updates. Verify each integration from the installed desktop client. The server instructions specify Croatian replies. Confirm server response language separately from UI localization.

## Later versions

- Allow a separate saved folder for each input role within a workflow. Preserve the existing shared folder as the default when upgrading.
- Deliver [short-code onboarding](#short-code-onboarding) after the Store launch.
- Allow conversational modification of existing automation logic, including owner-created workflows, through a new trial and explicit publication. Keep the current version active during editing.
- Add duplication, version history, rollback, archiving and a deliberate deletion policy covering retained examples.

## Short-code onboarding

Future work. Keep the existing installation file flow for the pilot. The desired self-service rollout requires a live Microsoft Store listing for AI Inspect. After the administrator runs install and doctor on the dedicated VPS, a proposed invite command issues a short code. The client installs AI Inspect from the Store, enters that code and confirms the destination. No server address or file is required. ChatGPT sign-in remains separate and optional for running existing workflows.

Each invitation is single use and expires exactly seven days after issuance. Redemption must be atomic, including simultaneous attempts. Allow cancellation and replacement, reject expired or already used codes, and show how to request a new one. The week-long lifetime applies to the invitation only.

Plan a trusted Choondrise service to resolve a code to the right server and its verified identity. Keep documents and permanent credentials off this service. Before implementation, review code entropy and online guessing over the full week, attempts across many clients, throttling, secure storage of short-code verifiers and redaction from logs. Verify server identity before exchanging the invitation for a device credential. Store it with Electron’s encrypted settings. Preserve any working connection after failed setup. Proposed device management includes listing and revoking individual installations. Device limits remain open.

Before launch, test fresh Store installation, misdirected and expired codes, parallel redemption, offline recovery, replacement, revocation and reconnection after restart. Provide a disposable review environment for certification. Allow up to three business days for [Microsoft MSIX certification](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-certification-process) after submission and time for any resubmissions.

## Visual processing

The offline design review simulates a single processing session using fictional DOCX, XLS, XLSM and XLSX files. Example outputs are fixed. No files are read, uploaded or written. The Issue scenario requires resolving a source before processing.

In both the prototype and the deployed product, all document views are read-only, including results. Allow selecting content, linking sources across tabs and editing instructions. Apply changes to copies through processing only. Corrections invalidate approval. Require explicit verification before download.

Future **Turn into workflow** should let users deliberately convert a reviewed session into a draft using its original documents, selections, instructions and approved outputs. Follow the existing trial and publication process. Do not publish or retain a workflow from one-time processing.

Visual processing accepts repeated batches in the review. The file picker reads names only and displays synthetic content. Duplicate names receive numbered suffixes. Removing a document requires confirmation and clears instructions that reference it, including source links. Cancelling an addition preserves the previous session. The processing view uses the trial activity component with simulated document-specific steps. For live integration, bind selections to server document IDs and versions, drive the timeline from confirmed events, and replace the sample views with read-only previews.
