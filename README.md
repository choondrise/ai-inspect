# AI Inspect

AI Inspect includes an [Electron development build](docs/desktop.md) for inspection reports, saved workflows, authoring and reviewed publication. The independent offline design review uses simulated operations.

Run `npm run desktop:welcome` to [test first launch](docs/desktop.md#first-launch-and-settings) with a disposable profile. Your regular desktop settings stay separate.

See the [Microsoft Store publishing guide](docs/microsoft-store.md) for publisher registration, MSIX preparation and certification.

## Design review

Run `npm run build` to generate the single file from source. Open `AI Inspect - Design Review.html` directly from disk. Choose **Expand preview** for a larger view, then **Connect to demo server** to start the walkthrough. Skip or finish to open Workflows. Use **Settings → Replay walkthrough** to repeat it. **Issue** simulates a failed first connection with a retry.

Choose **English** or **Hrvatski** on Welcome or in Settings. All 40 walkthrough steps use that language, including replay.

Use **Return to review** to compare the Welcome, Guided tour and App settings alternatives. Record a choice for each and use **Copy choices** to share the decisions.

The review shell contains Designs, Business rules, and Questions. The embedded desktop screens use fictional files and simulated state. The exported Word example is a synthetic document generated in the browser.

The window presets set both width and height. **Fit** shows the entire window at its original proportions. **Real size** shows it at 100%, with scrolling when it exceeds the preview area.

Run **Site documentation batch** to try seven inputs and 48 outputs. In the workflow catalog, **Refresh workflows** reveals **Daily handover note** as a simulated new arrival.

Runs with multiple outputs offer **Save all**, which downloads the complete result as one ZIP file. You can also save each output individually.

Save opens a prompt inside the app window. Choose location opens the native destination picker when your browser supports it. In other browsers, the save prompt offers a download link you can right-click and save to a folder of your choice.

The results screen lists downloadable files. Open saved files in Word, Excel, or another document tool for content review.

File icons use green for Excel, the app’s blue for Word, red for PDF, light gray for text, and orange for images.

Sending a chat message places its attachments above that message and clears them from the composer. User messages appear on the right, and assistant messages appear on the left. Assistant files appear below the reply as individual downloads for up to three files or as one ZIP for larger batches. Ask the demo assistant for a batch to see the ZIP. Publishing resets the chat.

The composer stays at the bottom, and **Set up trial** is in the authoring header. Use **Enter** to send or **Shift+Enter** for a new line. While a reply is in progress, three dots animate and a red square replaces Send. Stop cancels the turn. Send returns when the turn ends.

Preparation starts when you select **Set up trial**. You can leave authoring while the assistant works. Use **Refine checks in chat** and try “Skip the table structure check” to simulate a revision. Critical mismatches require a separate confirmation to publish.

Trial setup takes its own test inputs and a reference for each generated output. Add and remove files across picker visits. Uploaded references with unique matching filenames pair automatically, and each pairing can be edited. Save assistant examples downloads the chat examples. Use examples for unmatched outputs fills the remaining pairs. Review offers a separate download of simulated trial outputs. The HTML simulates the comparison and displays the inputs, output-to-reference pairs, and automatic checks.

## Source and build

The prototype uses React, Vite, and TypeScript. Reusable desktop screens and the review-only shell live in separate modules under `src/`. A build step inlines Vite’s assets into one HTML file, adds a hash-based content security policy, and disables network connections in the artifact.

Use Node.js 22.22.1 and install the locked dependencies with `npm ci --ignore-scripts`. No environment variables or VPS credentials are needed. For the smoke test, install the Playwright browser with `npx playwright install chromium`.

| Command             | Purpose                                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run fast`      | Check formatting, types, lint, dependency boundaries, cycles, and workflow unit and integration tests.               |
| `npm run slow`      | Rebuild, run golden smoke cases, then exercise the development server and built user journeys with Chromium and axe. |
| `npm run dev`       | Preview the source through Vite.                                                                                     |
| `npm run typecheck` | Check the TypeScript source.                                                                                         |
| `npm run lint`      | Check source and hooks with ESLint.                                                                                  |
| `npm run build`     | Rebuild the standalone HTML from source.                                                                             |
| `npm run smoke`     | Run the [golden cases](tests/golden/review-cases.json) against the generated file with HTTP blocked.                 |

The HTML is delivered locally for visual review. See [current project context](docs/current-context.md) and [agent instructions](AGENTS.md) for scope and development rules.

The golden cases use the prototype’s Example, Empty, and Issue starting states. The two review-pack cases check one input with multiple outputs and multiple inputs with multiple outputs. Each case opens a fresh browser context, controls the demo timers, and checks independently specified outputs. To keep machine-readable results with the HTML candidate’s SHA-256, run `AI_INSPECT_GOLDEN_REPORT=/tmp/ai-inspect-golden.json npm run smoke` in Bash. The cases exercise the offline prototype and synthetic downloads.

## Verification scope

The browser journeys cover BR-01 through BR-07 in the review UI, including catalog refresh, all sample workflows, file and date validation, external saves, authoring, critical overrides and publication. The additional suite scans ten representative screens with axe. The 70% coverage floor applies to the workflow logic modules exercised by the Node tests. Browser coverage is tracked by scenario.

The review build uses synthetic documents and a scripted assistant. Electron IPC and desktop report generation have separate tests. The server source and client-specific evidence stay in the private repository.
