# Electron development build

The desktop and offline review have independent entry points. Run `npm ci --ignore-scripts`, then `node node_modules/electron/install.js` to install the pinned runtime. Run `npm run desktop` to compile and launch. The desktop build goes into `dist/desktop`. The review build cleans `dist`, so rebuild the desktop after building the review. No installer is produced.

## Manual provisioning

The installer operator chooses **Configure connection** and selects a trusted installation JSON file supplied outside Git. Only accept files from the provisioning owner. The three required fields are the HTTPS origin in `endpoint` (including a nondefault port, no path or trailing slash), the exact PEM server leaf in `certificate`, and the provisioned application bearer credential in `token`. Use a host or IP listed in the certificate. The client checks hostname, chain, pin and authenticated capabilities before storing the connection. Reprovision on certificate or credential rotation. Never bypass verification.

Keep the installation file in a restricted location outside the project. It contains a plaintext credential. Remove temporary copies after use. The application stores an encrypted connection and folder preferences under the OS user profile. Windows uses the signed-in OS account's protection. Linux requires a protected keyring backend. A plaintext-only backend is refused. Changing the server configuration clears the saved folder mappings. Window geometry is stored separately.

## Working scope

Select either built-in project from the server. Choose a workbook and prior Word report separately, or select a shared folder and use **Find latest files** on subsequent visits. Check both visible filenames and the calendar date before running. Only handles cross from React to main. The main process rechecks the input sizes and modification times, uploads in bounded chunks and checks the returned manifest. A lost start response prompts a status lookup. If the status remains unknown, confirm it with the operator before starting again. No automatic job recovery on relaunch.

Use **Save** for a new filename on a filesystem supporting hard links, such as NTFS. The client verifies the temporary file size and digest before publishing the name without replacing an existing file. Open the document externally to inspect content and layout. The application cannot attest to report correctness.

The first desktop build covers the two inspection workflows. Authoring, general saved-workflow cards, metadata editing, localization, signing and an installer are still pending. See the [integration tracker](integration.md).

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
