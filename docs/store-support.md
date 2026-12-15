# Prepare the support site and handle reports

## Build and review the pages

Run from the desktop repository with its locked dependencies installed.

```sh
node release/build.mjs
node --test release/*.test.mjs
node release/check-pages.mjs
```

Open `dist/site/index.html` to inspect the marked draft. The last command requires Playwright Chromium. It checks both languages, offline navigation, asset sizes, responsive layout, keyboard access and axe. The public pages use a dedicated static template because they must work without the application or JavaScript.

For a local preview with the configured contact, put the first three variables below in an ignored `.env.store` file. Run `node --env-file=.env.store release/build.mjs --preview-contact` and then `node release/check-pages.mjs`. The output stays marked as a draft. The desktop preview can use the same file with `node --env-file=.env.store scripts/build-desktop.mjs`. Set the three matching public variables separately in the protected Store environment before release.

For an approved build, set the following **public** values outside Git and run `node release/build.mjs --publish-ready` in a clean checkout. Use the same contact settings for the Store build. The generator inserts plain text only. Never supply secrets, private server information or client names.

| Variable                          | Value                                                                  |
| --------------------------------- | ---------------------------------------------------------------------- |
| AI_INSPECT_SUPPORT_EMAIL          | Monitored developer mailbox for technical, content and privacy reports |
| AI_INSPECT_PRIVACY_URL            | Public HTTPS location of privacy.html used in the desktop app          |
| AI_INSPECT_PUBLISHER_DISPLAY_NAME | Approved public publisher                                              |
| AI_INSPECT_PRIVACY_EN             | Reviewed deployment-specific privacy paragraphs in English             |
| AI_INSPECT_PRIVACY_HR             | Equivalent reviewed paragraphs in Croatian                             |

The public build writes `dist/public-site`. A successful build validates format only. Obtain owner and privacy review before hosting. The paragraphs must identify the controller and contacts, any applicable DPO, processing purposes and legal grounds, service providers, locations, transfers and safeguards, account data handling, support email and hosting log retention, backups, archived evidence, deletion and rights procedures. Record the effective date. Verify the processor agreements, AI data controls, consent flows and actual retention enforcement against the deployed services. Resolve discrepancies before sending personal data. See [Store policy 10.5](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies#105-personal-information) and [GDPR Articles 13 and 14](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/).

## Hosting handoff

After approval, host only index.html, hr.html, privacy.html, privatnost.html, site.css and logo.png from the approved build. Keep them together on public HTTPS without authentication, injected analytics, cookies, directory listings or upload handlers. Never publish the parent dist directory. Provide index.html as Support and privacy.html as the privacy URL. Configure the host to send the following headers.

```http
Content-Security-Policy: default-src 'none'; script-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cache-Control: no-cache
```

Verify both public URLs and their Croatian alternatives from a signed-out device. Test contact delivery and replies, keyboard navigation, zoom and a screen reader. Compare the app's Help and privacy dialog against the hosted contact and disclosures. Record approval and the last working site privately. Restore that approved site if publishing breaks access.

## Report handling

Assign a primary and backup person to the monitored mailbox before submission. Check normal and spam queues. Accept English and Croatian reports, including those with no suggested subject. The Report response dialog displays a mailbox and subject. Users choose what to send through their mail application.

1. Acknowledge receipt. Assign a case number and record the time, app version, language, category and owner in a restricted tracker. Avoid copying message bodies or attachments into tickets. Never ask for client files, private conversations, credentials or codes.
2. Escalate suspected exposure of personal information or credentials immediately to the privacy and security contacts. Restrict access, coordinate containment and follow the incident procedure. Escalate harmful content promptly to the responsible operator and restrict affected functionality when warranted.
3. Reproduce with fictional data. Assess the output against [Store policy 11.16](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies#1116-live-generative-ai-content). Record the finding, decision, remediation and a synthetic regression test. Review safeguards across messages, generated files and repairs. Reporting alone cannot prevent harmful output.
4. Inform the reporter of the outcome, verify the fix on the affected release and document closure. Apply the approved retention schedule to correspondence and supporting evidence. Review recurring categories with the release owner.

Before submitting, run a synthetic report through the monitored channel with permission, verify the handling process and complete the [reviewer walkthrough](store-listing.md). Keep certification access and contact details outside the public source tree.
