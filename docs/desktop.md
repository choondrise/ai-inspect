# Electron development build

The desktop and offline review have independent entry points. Run `npm ci --ignore-scripts`, then `node node_modules/electron/install.js` to install the pinned runtime. Run `npm run desktop` to compile and launch. The desktop build goes into `dist/desktop`. The review build cleans `dist`, so rebuild the desktop after building the review. No installer is produced.

## Language

Until you choose a language, the desktop uses Croatian for a Croatian system language and English otherwise. Select **Hrvatski** or **English** on the welcome screen or in **Settings** to switch immediately, including while editing a draft. The desktop saves this choice in the local app profile and restores it on restart, even before a server is configured. The 40-step walkthrough in both builds follows the language selected in Welcome or Settings. The outer design review controls remain in English. Switching keeps the same project keys, file selections, editable values and ISO report date. A Croatian date appears below the native date control, whose appearance follows the platform. Application-provided dialog titles and file filters follow the selected language. Operating system buttons can retain the system language.

Server-provided workflow names, descriptions, checks, filenames, draft content and chat replies stay as received. The authoring account and language of generated documents are independent of this preference.

The renderer chooses translated labels from a bundled catalog. The language IPC command accepts only `en` or `hr` from the trusted main frame under the existing strict command schema. This prevents a caller from supplying arbitrary dialog text or altering the file filters, credentials or operation state. It updates only this window's in-memory dialog language. Test a rejected locale, native dialog titles, live switching and full restarts in `npm run desktop:smoke`. Check the calendar date and selected templates before and after switching in `npm run desktop:practice`. On Windows also confirm native dialog text with the real pickers.

## First launch and Settings

Run `npm run desktop:welcome` from the project root to test first launch with a new temporary Electron profile. The launcher removes that profile on normal exit. Close the window and run the command again to start fresh. Use `npm run desktop` for the regular profile. Viewing the welcome screen requires no server. If you import an installation file, the session connects to its actual server. Closing the window does not undo remote actions or remove files saved outside the profile.

A new profile opens the welcome screen. Choose **Configure connection** to import the installation file. The first successful connection opens the guided tour. Use **Skip** or Escape to exit. **Settings → Replay walkthrough** returns to the guide without clearing an unfinished report or draft. The guide uses isolated examples. Entering it does not run workflows or upload documents. The hamburger button toggles the sidebar and History lists drafts directly. Settings contains the version and attribution. Once the catalog loads, ChatGPT setup is optional. Run existing workflows without signing in. Use **Settings** at the bottom of the sidebar above the status indicator for the server origin, last check time, account, language, application version and available server revision. Back returns to the previous screen without discarding in-progress input. The title bar and resizable sidebar follow the existing desktop layout.

The status dot and text show the last observed connection state. A check can report no configuration, connecting, online, busy, offline, maintenance or an incompatible service. **Check connection** and **Refresh workflows** request the catalog again. Navigation, opening Settings and language changes make no server request. Refresh after an administrator adds workflows or finishes maintenance. Server changes are also loaded at launch, after installation, editing, publication and restoration. Folder labels update locally. Runs still check readiness before uploading files.

Compatibility uses the authenticated API features. An unsupported core contract or unavailable inspection worker blocks the catalog and offers a retry. Missing optional features leave supported workflows available. Ask the administrator to update the server if a required feature is unavailable. The revision is informational. A missing or malformed revision is omitted.

Choose **Check account** in Settings to verify access or reconnect. The app starts with unknown account status until explicitly checked. A sign-in failure during authoring can also mark the account as signed out. A login challenge stays in the account dialog only. Settings never displays the token, certificate, local installation file path or ChatGPT identity. Importing another valid connection resets local customizations, folders and session drafts. Cancelling or failing to validate a replacement keeps the current installation.

**Verification.** Run desktop smoke with a clean profile and use the English and Croatian flag buttons by keyboard. Confirm selected state, dialog language and focus. In the isolated cross-repository journey check that switching between Authoring, Settings and Workflows sends zero requests. Check maintenance and retry, signed-in and signed-out feedback, and retained input on return. The practice journey checks limited capability support.

## Manual provisioning

The installer operator chooses **Configure connection** and selects a trusted installation JSON file supplied outside Git. Only accept files from the provisioning owner. The three required fields are the HTTPS origin in `endpoint` (including a nondefault port, no path or trailing slash), the exact PEM server leaf in `certificate`, and the provisioned application bearer credential in `token`. Use a host or IP listed in the certificate. The client checks hostname, chain, pin and authenticated capabilities before storing the connection. Reprovision on certificate or credential rotation. Never bypass verification.

Keep the installation file in a restricted location outside the project. It contains a plaintext credential. Remove temporary copies after use. The application stores an encrypted connection and folder preferences under the OS user profile. Windows uses the signed-in OS account's protection. Linux requires a protected keyring backend. A plaintext-only backend is refused. Changing the server configuration clears the saved folder mappings. Window geometry is stored separately.

## Working scope

Select either built-in project from the server. Choose a workbook and prior Word report separately, or select a shared folder and use **Find latest files** on subsequent visits. Check both visible filenames and the calendar date before running. Only handles cross from React to main. The main process rechecks the input sizes and modification times, uploads in bounded chunks and checks the returned manifest. A lost start response prompts a status lookup. If the status remains unknown, confirm it with the operator before starting again. No automatic job recovery on relaunch.

Use **Save** for a new filename on a filesystem supporting hard links, such as NTFS. The client verifies the temporary file size and digest before publishing the name without replacing an existing file. Open the document externally to inspect content and layout. The application cannot attest to report correctness.

## Custom workflows and authoring

Refresh retrieves the dedicated server's deterministic workflows. Edit the display name, description, icon and color using the pencil on any card. Published workflows store these edits on the server. Built-in report labels and icons are stored in the encrypted installation settings on this device. Reconfiguring the connection clears local customizations. Edits never change the project ID or script. Custom runs require one confirmed document per server-defined role. For unique file types a shared folder can suggest the newest files. For repeated types choose files manually to prevent ambiguous assignments. Save all reports any files that could not be saved. Saving again never submits another run.

Authoring requires server support and a separately signed-in ChatGPT account. See [account onboarding](integration.md#client-account-onboarding). Text-only conversations can receive message-only answers. Once a conversation contains documents, the server expects an output or a clarification. Use New chat for a separate text discussion. Enter sends and Shift+Enter inserts a line. Spellcheck is off. A thin blue line below the composer tracks confirmed upload bytes. The red square stops the active operation. Click download to save assistant examples, with a ZIP for more than three outputs. Text follow-ups on a document result continue with the latest result. Attaching additional files rebuilds the request with earlier selected originals and conversation context. Keep the originals in place. New chat and history preserve drafts in memory for this session. Removing a draft clears the local entry only. While an operation runs, wait for it or use Stop before switching views.

Set up trial prepares a reusable candidate after a document turn. Choose separate test inputs and one expected file for each output. Add files in batches, in the listed input order. Unique matching filenames pair automatically. You can also select a compatible reference manually or use the corresponding assistant example directly. Electron verifies example bytes against the original manifest before including them in the trial. Generate and compare outputs uses the isolated deterministic worker. Review each pair, download and inspect the results. Choose the comparison rules below before generating outputs. A successful workflow check and a reference mismatch can coexist. Override and publish requires a separate Publish anyway confirmation. The server records that decision without a written explanation. Matching files proceed directly to naming. Execution or validation failures block publication. Publish saves reviewed evidence, refreshes the catalog and clears that draft. Keep sensitive data out of workflow names, role filenames and descriptions.

The desktop supports file roles and the built-in report date. Arbitrary custom form fields, retained draft history across restarts, signing and an installer are outside the current build. See the [integration tracker](integration.md).

## Verification

Run `npm run fast`, `npm run slow`, `npm run desktop:build`, `npm run desktop:smoke` and `npm run security:static`. The smoke test uses a throwaway Playwright Electron profile and checks startup, bridge isolation, invalid IPC, new windows and retry. Playwright's automation flags differ from installed Electron. Production sandbox, signing, installer, OS dialogs and Windows display behavior require separate acceptance.

The private server repository provides `scripts/desktop-journey.mjs` for the Linux cross-repository test. It automates native picker responses, generates synthetic inputs, exercises both project keys over temporary authenticated HTTPS and checks restored settings after restart. Never pass a real credential or client document into this test.

## Windows 11 x64 personal test

Run `npm run windows:test-build` from the pinned Node environment after dependency installation. The entire `dist/windows/AI Inspect-win32-x64` directory is required. Extract it locally on NTFS before opening **AI Inspect.exe**. The build stages only the compiled desktop files, embeds the logo and ASAR integrity information, sets Electron fuses and reads them back. Windows CI exercises packaged startup, single-instance behavior, normal close and relaunch. The build is unsigned and restricted to personal testing. Client distribution still requires a signed release and installer.

For the separate offline practice kit, start its loopback server and keep it open. Choose its temporary connection JSON in **Configure connection**. Select the matching synthetic workbook and Word template and use 27 November 2026 for each project. The practice server replays precomputed synthetic reports for that date. It cannot generate new reports. Keep the same server process running while checking encrypted settings and folder persistence across application restarts. A new server process requires a fresh configuration. Never use client documents in practice. No VPS access is needed or proven by this test.

Run `npm run desktop:practice -- "<extracted kit directory>"` after building the desktop and starting the practice server. Use a disposable profile with OS encryption available. The test substitutes dialog selections and verifies both files byte for byte, search, folder recovery, navigation, compact layout and relaunch. The Windows save prompt starts in Documents. Returning to **Run setup** keeps the files and report date. Cancelling a folder picker retains the current selection. A failed scan clears both inputs and preserves the last successfully saved folder.

## Microsoft Store distribution assessment

For a private Windows pilot, evaluate a Store-distributed MSIX package with a [private audience](https://learn.microsoft.com/windows/apps/publish/publish-your-app/msix/visibility-options). Invite the Microsoft accounts used by the testers and confirm that their devices allow the Store. [Microsoft signs MSIX packages after certification](https://learn.microsoft.com/windows/apps/publish/faq/get-started-with-the-microsoft-store). The signature applies to Store delivery. Direct EXE and MSI installers still require publisher signing. The [new company enrollment flow](https://learn.microsoft.com/en-us/windows/apps/publish/whats-new-company-developer) waives registration fees and requires verification.

Before choosing this route, reserve the app identity, package the desktop as MSIX, review permissions and privacy disclosures, and supply [certification testers](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/manage-submission-options) with an isolated test service, temporary access and synthetic inputs. Keep client credentials out of the submission. Verify installation, update behavior, file dialogs, encrypted settings and rollback through the Store. Reconcile Store-managed updates and signing with the manual pilot plan and release gates before distribution. The portable ZIP remains a personal test artifact.

## Authoring and preparation

Set up trial starts server preparation only after a successful example. When the assistant needs a decision during preparation, answer in the same conversation. A text reply resumes preparation. Attaching new files starts a new document turn and requires a fresh example. Stopping, leaving the session or encountering a service error never approves a workflow. A prepared candidate still needs a separate trial with user-provided inputs and expected files, followed by human review and publication.

The server checks for the exact GPT-6.3-Astra selector and medium effort on the signed-in ChatGPT account. Account availability can vary. A missing model, changed catalog, permissions issue or worker resource failure must be resolved separately from changing business rules. Keep client authentication and all model tools on the server.

## Connecting ChatGPT on a dedicated server

Choose **Configure connection** using the installation file from the operator. On servers offering account setup, open **Settings** and choose **Check account** under **ChatGPT account**. If an authoring request requires login, choose **Sign in to ChatGPT** in the chat. The draft stays in place after cancellation or sign-in. Send it again when ready. The readiness check reads the server account and checks access to the configured model. If signed out, choose **Sign in to ChatGPT**, open the displayed OpenAI address in a trusted browser and enter the temporary code there. Only approve a login you started on your own dedicated server. Never send anyone the code. Wait for the ready message before closing the dialog. Cancel abandons the pending attempt. An abandoned server session expires within ten minutes.

The desktop never asks for an OpenAI password or stores ChatGPT tokens. Everyone authorized to use this server shares its authoring account and allowance. An already connected account cannot be replaced from the app. Ask the installer to handle changes. Reports and deterministic runs need no ChatGPT sign-in. Older brokers omit the account control.

## Repair and restore

After a saved workflow fails its deterministic checks, choose **Fix with AI**. Describe the correction and send it. The server reuses the failed inputs, instructions and filtered diagnostics. Keep the files on disk for testing. Continue the conversation to refine the result. Attachments are fixed to this run. Built-in inspection reports and infrastructure errors do not offer repair.

During repair preparation every approved case from the published version must reproduce the published output bytes. Then compare the repaired results on the failed files with expected results or reviewed assistant examples. Even timestamps can change bytes. A mismatch blocks repair publication. A changed workflow or missing original evidence requires a fresh run or a new workflow. Inspect each document externally before approval. Publishing creates a new version of the same workflow. Open its run screen and confirm **Restore previous version** to restore the immediately preceding rules while keeping the current presentation. Restoring again reverses that decision.

## Storage and downloads

Save finished files locally within 24 hours. Local copies remain under your control. The server normally clears incomplete uploads after an hour without progress, unfinished authoring after 24 hours and failed runs or unpublished trials after 48 hours. A live trial or repair can extend the lifetime of the examples it needs. Publication keeps the source and regression evidence for each retained workflow version. Closing a chat only clears the desktop session.

The desktop checks the server's hard input limit before sending files. New servers calculate separate limits for inspection reports and other jobs. A low estimate lets the server try cleanup while reserving space for the upload. The app sends file information for that check and waits for acceptance before sending document bytes. Legacy servers still use the original advertised limit. Contact the operator if working space remains insufficient.

### Independent test cases

Use **Add test case** to try another set of inputs and expected results. Each case has its own files and output pairings. Several files for one report belong in one case. For a report covering another week, add a second case using that week's source documents and an independently reviewed report. The comparison choices apply to all cases. Switch between numbered buttons to review the selections or choose **Remove case** to drop the selected case.

Choose **Run all cases** for two to ten cases. The desktop runs them in sequence. A content mismatch leaves the other cases running. Cancellation or an execution error stops the sequence and requires another full run before publication. Review opens the first mismatching case when available. Choose each case to download and review its own outputs. Publishing covers the entire group, including any mismatches explicitly overridden. Existing single-case trials and older servers keep the original controls. The offline preview simulates results without reading file contents.

The main process validates file handles through the restricted IPC channel and checks input hashes during upload. Renaming a file or swapping only its reference cannot make a new case. The server independently validates the ordered set of cases, checks and review hashes. The main process constructs the publication request from completed reviews, so an incomplete run cannot submit a passing subset. All published cases retain evidence under the existing storage policy.

### Comparing trial outputs

In **Trial validation**, choose **Show details** to inspect the workflow rules. Every run applies these rules. New summaries group input requirements, business rules and output requirements. Expand **Full workflow conditions** for the underlying text. Older workflows display their original conditions as a list. Choose **Refine rules in chat** and prepare a fresh trial to change those rules. The same disclosure is available during review and when running a published workflow.

Under **Compare with expected output**, the assistant’s suggested DOCX and XLSX checks start selected. Hover over each option or focus the help button to learn what the checks cover. **Restore assistant suggestions** restores the original selection. Back to trial setup keeps your choices so you can change the checks and run a new comparison.

- Word body checks text outside tables. Select Word tables and cells to compare table structure and cell contents in position, including moved values. Word headers and footers checks those separate regions.
- Excel sheets and cells checks sheet identity and order, cell addresses, types, values, formulas and merged ranges.
- Embedded images includes embedded media bytes. Content checks ignore visual formatting, empty Word paragraphs, cached page numbers and package timestamps. Review layout manually.
- **Compare exact file bytes** clears the content checks. This includes timestamps and formatting. Exact comparison also applies to unsupported file formats, files with no applicable text or cell checks, repairs, and older servers.

The server applies deterministic rules and returns the checks used per output, with up to ten difference locations. A content match can still have different file bytes. The comparison never replaces the workflow’s own execution checks.

### Correcting a mismatch

For supported Word paragraphs and Excel cells, compare **Expected** with **Generated** in the failed row. Highlighting marks the changed span. Use **Show details** for additional locations. A missing value is distinct from empty text. Structural checks, image checks, expired excerpts and byte-only comparisons may have no text to show. The excerpts can be shortened. Use the original reference and saved trial output for a full review.

**Fix with AI** opens an editable message with selected findings from failing cases. Read or redact the excerpts before pressing **Send**. Sending includes that message in the server conversation. Review alone never submits a correction. The assistant works from the source turn's inputs on a compatible server. Reference files selected only in trial setup stay separate. Explain the desired rule when the cause is ambiguous. Run a fresh trial and review every case before publishing. Any regenerated assistant examples require fresh approval.

## Progress and trial review

The desktop and offline review share the activity panel, motion and completion states. Chat uses Lift and retains two previous updates. Trial preparation and comparison use full panels with Trace and a pulsing current dot. Collapse shows the latest update. Reduced motion disables movement. A completed operation opens its destination after 1.2 seconds or immediately on request. Comparison completion means results are available even if a check failed.

Electron validates the server’s stage identifiers, sequence and timing before forwarding progress. The renderer translates these events locally. Planned steps are separate from confirmed history. Older servers without progress show a generic waiting state. No raw model output, command text, prompts or file paths enter the progress feed.

Verify both languages and reduced motion in the offline journey. In Electron, check cancellation, delayed updates and comparison with swapped cells and with a matching reference. Workflow rules appear as a single result row with Show details directly below the title. Opening details leaves the comparison verdict unchanged.

## Delete a workflow

Open the pencil beside Run and choose Delete workflow. Check the displayed name before confirming. This affects everyone using the connected server, regardless of who created the workflow. Cancel keeps the workflow. Deletion has no undo in the app and does not remove files saved on your computer. The offline review affects only its simulated catalog.

The pilot trusts a single server operator. A compromised renderer could try to change the target or submit a stale request. The main process accepts only a known inspection project or a saved UUID with a positive version through the existing restricted IPC channel. It constructs the route and uses the pinned authenticated connection. The server checks availability and the saved version. Only a confirmed server response triggers a catalog refresh. Older servers without deletion support keep the existing editor.

Run `node scripts/smoke-deletion.mjs` after `npm run desktop:build` with a desktop keyring available to exercise deletion against a disposable server.

## Visual processing

Open **Visual processing** on a server advertising authoring and the visualPreview v1 capability. AI processing uses the same server account as Authoring. Choose **Add documents** and use Ctrl-click or Shift-click to select several DOCX, XLS, XLSM and XLSX files together. You can add further batches. Adding a file immediately uploads its snapshot to your own server for preview. Opening a document does not start an AI job. Removing a file clears instructions that reference it. Switching to Workflows, Authoring or Settings keeps the current session in memory. Choose **New visual processing** and confirm to clear the session. Closing the app or replacing the server connection also clears it. Downloaded files are unaffected.

Hold **Ctrl** (or **Command**) and scroll over the document to zoom. Use the minus and plus controls or click the percentage to reset to 100%. Each document remembers its own zoom while the session is open. Drag with the middle mouse button to pan. Ordinary scrolling moves through the document.

1. Drag over Word text. In Excel, select a cell, drag a rectangle, Shift-click the opposite corner or choose a row or column header.
2. Your first selection is the target to change. To reference other data, choose **Select source** and select data in any tab. Skip this step for a direct instruction like “Set the selected cells to 0”. Repeat for more sources. Click, press Enter on or drag a source into the instruction to identify it in the sentence. After a drop, typing continues after the highlighted reference. Removing a source also removes its inserted references. Describe the change and choose **Add instruction**. Select an existing instruction to revise it. Save or discard the draft before starting.
3. **Start processing** sends all input snapshots and instructions through the existing authenticated document job API. Answer clarification questions if requested. Stopping does not automatically resubmit. The desktop checks the result manifest, file sizes and hashes before displaying results.
4. Switch between **Original** and **Processed** and review each output. Open every result before approving. The formatted views have no automatic difference highlighting. **Request corrections** clears approval and returns to the original inputs and instructions. Run again after editing.
5. Use the pencil beside a result to rename the local copy. Press Enter to save or Escape to cancel. The extension stays fixed. Names must be unique across the batch. The original, server artifact and approval identity stay unchanged.
6. **Approve results** enables the download arrow on each row and **Download all** in the footer. Choose a filename for one result or a folder for several. The app verifies each file before saving and never replaces an existing file. **Stop** keeps completed files and removes the incomplete copy. **Restart** or **Retry** prompts for a destination again and starts with the first unfinished file. An interrupted file starts from byte zero.

The transfer panel shows the file queue and byte-weighted progress. Collapse it to leave more room for instructions. Time remaining is an estimate based on measured throughput. Upload counts bytes written to the HTTPS request. Preparing the preview can take additional time after 100%. The initial upload appears in the document area. Adding more files keeps existing previews visible. Stopping an upload discards that pending batch. Select the files again to restart. When only some previews fail, the successful tabs remain available. The offline design review simulates transfers and writes no files.

The desktop polls the existing status channel. The main process validates local names, result identity, output indexes, approval and extensions before opening a native destination chooser. Only the original artifact name is sent to the server. No service update is needed.

The authenticated server converts original snapshots and verified output bytes into Syncfusion Word SFDT or Spreadsheet JSON. The read-only renderer displays these views and records the selected quote and hierarchical Word positions or the sheet and Excel range. No native Office parsing runs in the renderer. The original snapshots are sent again with the instructions when you start processing. The preview service does not store a reusable upload. No Syncfusion demonstration endpoint is used.

Formatting depends on the viewer and installed fonts. Check pagination, drawings and calculated values in Office where necessary. Excel uses saved values without client calculation. Charts, Excel images and embedded objects may be omitted. Password-protected and unsupported files can be rejected. XLS means binary Excel 97-2003. Renamed HTML exports do not qualify. Processing requests the original format and unchanged VBA. Do not enable macros when opening untrusted files.

The session accepts up to 128 inputs totaling 24 MiB. Outputs must be DOCX/XLS/XLSM/XLSX totaling at most 24 MiB. Each preview response is limited to 32 MiB. Decoded preview data can total 256 MiB for inputs and separately 256 MiB for results. The converter limits workbooks to 128 sheets. Server quotas may be lower. The request including coordinates and quoted selections must fit 12,000 characters. No workflow or trial is created.

### Guided answers

If processing pauses, click a location under **Show in document** to inspect the issue. For example, 37 ambiguous records in one workbook produce one link to its first reported problem. If the same question involves three files, each affected file gets its own link. A link can open any file uploaded for this job, even if it was never selected as a source. Excel links open the worksheet and cell. Word links find an exact, case-sensitive passage and can distinguish repeated occurrences. The viewer stays read-only. Choose a short response or **Write my own instructions**. **Choose source** lets you add another selection to an answer. Navigate with the previous and next arrows. Drafts, including sources, stay in the current session. **Send and continue** sends all answers together and resumes the job. **Back to instructions** discards the question drafts and returns to the original instructions. After an interrupted reply, **Retry answers** resends the same answers for that turn. A cancelled job requires an explicit restart.

Older servers can still ask a single free-text question. Structured replies require the updated server. The desktop validates up to eight questions per turn and four short options per question. Issue links require the updated broker and desktop. Each slide resolves the broker's internal file names against the ordered inputs submitted for that job. No paths or external URLs are opened. Following a link does not add a source to the answer or change the edit target. General questions and older structured responses without issue locations still show the instruction target and selected sources. When an explicit issue list has no usable location, the app says so. If a sheet or quoted passage cannot be located in the preview, check the question and choose a source manually. The server receives numbered source references with input aliases and the original selection coordinates. The combined serialized reply must fit 12,000 characters.

### Session cache and failed additions

When one input fails, the other valid tabs stay available. **Choose files again** opens the native picker. Select only the failed documents. Cancelling an upload discards that addition. Results remain a single verified set and approval still requires displaying every result. An idle preview never counts as review.

The desktop converts files once per addition through the existing authenticated service. Its main process holds up to 32 MiB of converted data in memory across the session. Overflow and new previews under memory pressure use temporary AES-GCM encrypted files in a private profile directory with per-file keys held only in memory. Removal, session reset, connection replacement and window teardown release the associated data. Startup removes stale cache files following a crash. This cache does not restore documents after restarting.

The renderer requests previews individually. It keeps up to three viewers mounted, using a 24 MiB combined serialized-data budget plus an exception for a single larger current view. An idle callback can warm the next small input when space permits. With less than 1 GiB or 15% system RAM free at fetch time, only the current viewer stays mounted. These thresholds do not cap actual process memory. Switching tabs preserves zoom, worksheet, range, scroll and Word selection state. Viewers are read-only.

For investigation, inspect `visual-failures.jsonl` in the app profile. It contains UTC time, phase, reason code, byte count and elapsed milliseconds. It rotates at 64 KiB with one previous file. No filenames, document content, prompts or credentials are recorded. See the [synthetic benchmark and journey](preview-performance.md).

### Syncfusion setup

Use the matching 36.1 JavaScript registration key in the desktop build environment as `SYNCFUSION_JS_LICENSE_KEY`. It is compiled into the distributed client. Supply only the vendor's client registration value here. Keep the .NET key exclusively on the preview server. Never commit either key. Unregistered development builds can show evaluation notices. Verify license coverage and a registered build before distributing. The offline design review remains independent of the licensed desktop components.
