# Publishing AI Inspect to the Microsoft Store

Use this checklist for the first Windows 11 x64 pilot. The proposed release is an **MSIX app with a public, discoverable listing**. Code Inspect will offer the download for free. The client needs a dedicated AI Inspect server even after installing through the Store. [Short connection codes](pilot.md) are future work. Plan for the current connection file during certification.

**Current status.** Publisher verification is underway. Identity, installation acceptance, reviewer access, approved disclosures and submission remain outstanding.

## 1. Prepare the Croatian business and email

1. Choose **Company** for a Croatian _paušalni obrt_ distributing software as part of the business. Microsoft includes independent professionals publishing for their trade. The [developer agreement](https://learn.microsoft.com/en-us/legal/windows/agreements/app-developer-agreement#page=4) requires Company for professional distribution. Individual accounts cannot be converted to Company later. Withdrawing a listing does not guarantee transfer of its identity or automatic updates to a new publisher. See [Microsoft’s account selection guide](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account).
2. If you have no work domain yet, register one under the business details you can document. Check [CARNET eligibility and naming rules](https://domene.hr/o-domenama/besplatna-hr-domena/) for a free .hr domain. Keep the registrar’s invoice or ownership record showing the purchase and renewal or expiration dates. Set up a real mailbox on that domain, follow the mail provider’s DNS instructions and test receiving and replying from another account. Prepare a monitored support address you are comfortable publishing.
3. Download a current, electronically signed **službeni izvadak iz Obrtnog registra** through the [Croatian crafts register](https://pretrazivac-obrta.gov.hr/). The [Croatian registry explains the free download](https://portor.gov.hr/index.php/pitanja-i-odgovori/). Use the registered business name, owner and address exactly as recorded.
4. A nine-digit **D‑U‑N‑S number is optional** in Microsoft’s Company flow. If you have one, check the matched details before accepting. Otherwise select document upload and try the official register extract. Microsoft accepts government registry evidence as a category and decides whether the particular document suffices. A Croatian OIB belongs only in a field that requests it. See [business verification requirements](https://learn.microsoft.com/en-us/windows/apps/publish/store-business-verification-reqs).

## 2. Open and verify the publisher account

1. Start at [Microsoft Store developer registration](https://storedeveloper.microsoft.com/), select **Company** and choose Croatia as the business country. Microsoft waives the registration fee in the [new Company flow](https://learn.microsoft.com/en-us/windows/apps/publish/whats-new-company-developer). Domain registration and mailbox hosting may cost extra. If an older page requests payment, return to that entry point and verify the flow before paying.
2. Sign in with an owner-controlled personal Microsoft account or a Microsoft Entra work account. Enable multifactor authentication and secure recovery access. For **Email for verification**, enter the business-domain mailbox. Microsoft excludes personal Gmail and Yahoo addresses from that field even when a personal Microsoft account handles sign-in.
3. Submit the business evidence, verify the mailbox, check the public support details and accept the developer agreement. Complete the trader and business disclosures requested by Partner Center. Keep supporting records outside this repository.
4. Check **Verification summary** for due diligence, business and employment checks. Respond to requests for additional evidence. Allow up to five business days for a manual review and more if corrections are required. After approval, finish setup and open **Apps & games** in [Partner Center](https://partner.microsoft.com/dashboard). Access can take about 30 minutes to appear.

## 3. Reserve the app and record its identity

When packaging is within three months, open **Apps & games → New product → MSIX or PWA app**. Check availability of **AI Inspect** and reserve the approved name. Confirm a different name with the owner if taken. [Unused reservations expire after three months](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/reserve-your-apps-name).

Open the app’s **Product management → Product identity** page. Give engineering the exact package name, publisher including its `CN=` prefix, publisher display name and Store ID. Keep the listing URL for distribution. The publisher string must match exactly, even when it looks unrelated to the business name. See [product identity](https://learn.microsoft.com/en-us/windows/apps/publish/product-management-and-services) and the [Store readiness checklist](https://learn.microsoft.com/en-us/windows/apps/publish/store-readiness-checklist).

## 4. Build the MSIX release candidate

Use the [Windows SDK MakeAppx tool](https://learn.microsoft.com/en-us/windows/msix/package/create-app-package-with-makeappx-tool), SDK 10.0.26100.0, Node 22.22.1 and Windows 11 x64. Start from a clean checkout.

```sh
npm ci --ignore-scripts
npm run windows:test-build
npm run msix:test
```

The test MSIX has a separate identity. Packaging unpacks the result and hashes every staged file. Only expected runtime files, the application archive, generated logos and manifest are included. For installation tests use a test certificate trusted only on a disposable test PC. Never distribute it. CI captures fictional listing images in English and Croatian on Windows.

### Store candidate controls

1. Configure the GitHub environment `microsoft-store` with human reviewers, restrict release tags and protect main. Set public variables `AI_INSPECT_PACKAGE_NAME`, `AI_INSPECT_PUBLISHER` including the CN prefix, `AI_INSPECT_PUBLISHER_DISPLAY_NAME`, `AI_INSPECT_SUPPORT_EMAIL` and `AI_INSPECT_PRIVACY_URL`. Verify contact delivery. Use a canonical public HTTPS privacy URL without credentials, query, port or fragment.
2. After human approval and integration, push the authorized release tag matching package.json, for example `v0.2.0`. The Store job requires the tagged revision on main and passing checks. It builds with the configured contact details, verifies the Windows window and runs `npm run msix:store`. For a local rehearsal at the clean tagged revision use the same environment variables before both the Windows build and Store packaging steps.
3. Download the seven-day `store-ingestion-<commit>` artifact. Verify the SHA-256 of `AI-Inspect-store-x64.msix` against its adjacent JSON record and CI log. App 0.2.0 maps to 1.2.0.0. The Store major is one higher than the app major and the fourth component is reserved. The package targets Windows 11 x64 and declares only [runFullTrust](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/app-capability-declarations) for the Electron desktop process, native file dialogs, OS-protected settings and pinned HTTPS access. [Microsoft signs MSIX packages for Store delivery](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/publish-first-app). There is no automatic submission, signing of standalone downloads or deployment.
4. Check listing images from this same commit. Check branding, upload only representative views and discard test artifacts when review is complete. Never include credentials, client documents or server source in a public artifact.

Run the [project checks](desktop.md) and Windows App Certification Kit. On a clean Windows 11 x64 machine test installation, Start menu and taskbar branding, connection import and rejection, first-run tour, replay, Croatian, report creation, saving, sign-in, cancellation, restart, upgrade and uninstall. Verify encrypted settings survive an update. Save hashes and results without secrets.

## 5. Prepare disclosures and reviewer access

See the [listing and certification notes](store-listing.md) and [support site and reporting procedure](store-support.md).

- Publish a public HTTPS privacy policy and support page. Cover local settings, selected files and folders, prompts, outputs, data sent to the dedicated server and AI provider, retention, deletion, security and contact options. Check actual behavior against these statements. Review consent before transferring personal information to outside services. See [Store policy 10.5](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies-and-code-of-conduct#105-personal-information).
- Disclose live AI authoring in both Store metadata and Partner Center. Before submission, verify content safeguards and provide an accessible way to report inappropriate output to the developer. Assign someone to review and act on reports. Avoid automatically including client files in reports. See [Store policy 11.16](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies-and-code-of-conduct#1116-live-generative-ai-content).
- Prepare an isolated, internet-reachable review server with temporary access and fictional inputs. Provide a secure way to obtain its connection file. Arrange authorized test access for AI features without sharing personal ChatGPT credentials. If reviewers cannot exercise an advertised feature, resolve access before submission. Keep the environment available through review and retests, then revoke access and remove test data.

## 6. Complete the submission

Open the reserved app and [start a new submission](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/create-app-submission).

1. **Pricing and availability.** Choose [Croatia](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/market-selection) and other intended Store markets. Confirm the client’s Store region. Select [Free](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/price-and-availability). Disclose any separate server or subscription costs.
2. **Visibility.** Select **Public audience** and the discoverable listing. Explain the required separate server before download, keep connection credentials private and provide a way to ask for access. Microsoft prevents switching to a private audience after public submission. Review [visibility choices](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/visibility-options) before submitting.
3. **Properties and age ratings.** Select the appropriate productivity category, supply support and privacy URLs, declare requirements and complete the [age-rating questionnaire](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/age-ratings) based on actual functionality.
4. **Packages.** Upload the MSIX, review identity, version and supported-device checks and resolve every validation error. Give the requested justification for restricted capabilities.
5. **Store listings.** Prepare English and Croatian descriptions explaining the dedicated server requirement, optional AI account, human review and supported document workflows. Review the four Windows captures with fictional data covering Welcome, Workflows, run setup and authoring. Use [desktop PNG screenshots](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/screenshots-and-images) at least 1366 × 768. Remove identifying details.
6. **Submission options.** Select manual publication for the pilot. In [Notes for certification](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/manage-submission-options), give reviewers the isolated access instructions, test inputs, expected output and support contact. Have someone else follow those steps from a clean profile first.

### Suggested reviewer journey

Open **Configure connection** and import the supplied review file. Finish or skip the walkthrough. Run the weekly report with the supplied workbook, Word template and specified report date. Save the result and compare it with the supplied expected values. In **Settings**, check the test account and replay the tour. In **Authoring**, request a change using the synthetic inputs, test it against a known example and inspect the comparison. Include the precise sample names, date and expected values in the private certification notes.

## 7. Publish and verify the Store build

After owner approval, choose **Submit to the Store**. Microsoft allows up to **three business days** for [MSIX certification](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-certification-process). Account checks and resubmissions add time. A manual hold waits for **Publish now**. Once publication proceeds, Microsoft reports an average of around 15 minutes for listing visibility, varying by location.

Check **In the Store**, then verify installation with an ordinary Store account and confirm an unconfigured installation cannot access a client server. Repeat the Windows journey and verify the delivered signature and version. Keep server authorization separate from Store membership. For updates, retain the previous working source and compatible server release, test the Store upgrade and prepare a higher-version corrective package if rollback is needed. Record the [release evidence](integration.md) and obtain explicit approval before publishing.
