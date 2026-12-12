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
