# Current project context

The current scope is a source-built review prototype for a new Electron client. The design review is a prerequisite for implementing the live app or changing the VPS.

The original [AI Inspect logo](../assets/branding/ai-inspect-logo.png) is the source asset for the review header, desktop preview title bar, and browser tab. When packaging Electron, derive the platform icons from this PNG and use them for the installed app and its shortcuts. Verify the icon in the Windows taskbar and installed shortcuts, and in the macOS Dock if macOS ships. [Electron Forge icon guidance](https://www.electronforge.io/guides/create-and-add-icons)

The existing client VPS has an authenticated document API, a private runner, a saved workflow catalog, and a Word report generator. The HTML uses simulated operations and fictional documents. The business rules and open design choices are in its Business rules and Questions sections.

The first live workflow will use Run workflow to submit the displayed Excel workbook, Word template, and editable report date. The report generator must read template metadata from the document, accept arbitrary input basenames and any valid report date, and preserve images for manual review. Scheduling is deferred.

## Golden verification

The ten [golden cases](../tests/golden/review-cases.json) exercise the Example, Empty, and Issue views of the built HTML. The baseline exposed two prototype defects: a new workflow selection relabelled the previous result, and an empty authoring session could open a publishable trial. The fixes keep the result tied to its run and require a completed authoring response and trial for new drafts.

The review now uses two-dimensional window presets. Fit preserves each window’s proportions within the preview area, and Real size supports scrolling on both axes. The golden suite checks exact dimensions, fit proportions, and footer placement.

After an unsuccessful attempt to continue, required controls show a red border and an error message. Each border clears as soon as its value is valid. This covers workflow files, saved folders, dates, chat messages, trial inputs and each unmatched output reference.

Run setup remembers the input method and saved folder per workflow during the current preview session. Run workflow submits the displayed inputs, and a ready result can be saved directly. The golden suite checks those return trips and actions. Input and output files use vertical lists, and the suite verifies that a validation message under one input does not resize its neighbor.

The setup action bar stays above the app footer while the fields scroll. Two synthetic review-pack workflows cover one input with multiple outputs and multiple inputs with multiple outputs. Each output has its own Save action. Save all downloads a ZIP when there are multiple outputs. Golden checks compare ZIP entries with individual downloads and verify all 48 entries in the batch archive. The existing weekly inspection workflow produces one Word file. The results screen lists the generated files for download and leaves document inspection to the external tools. The golden suite checks that the result has no inline preview.

The Site documentation batch demonstrates seven inputs and 48 downloadable outputs. The catalog toolbar places search, the workflow count, the icon-only refresh control, and New workflow on one row. Refresh has a native tooltip and reveals a simulated new workflow while preserving the active search. The golden cases verify both scroll regions, first and last batch downloads, and repeat refresh without duplicate entries.

Inputs, outputs, and attachments use distinct file icons. Excel is green, Word uses the existing app blue, PDF is red, text is off-white, and images are orange. The golden suite checks all five icon colors and their contrast.

Save and Save all ask for a destination through the browser’s native picker when available. The fallback shows a link for the browser’s Save Link As action. The golden suite verifies fallback downloads and exercises native cancellation, write failure, retry, and ZIP output with a controlled file-picker stub. Chromium exposes the picker from the local file URL.

The authoring composer starts at one line, expands down as the draft wraps, and scrolls internally for long drafts. The paperclip, message field, and icon-only Send share one composer box. The paperclip, Send, and Stop have native tooltips and accessible labels. The chat text box shows its focus outline for keyboard navigation. The golden suite checks pointer and keyboard focus, the file chooser, and composer alignment as the message grows.

Sending a message moves the queued attachments above that message and clears the composer’s attachment list. User bubbles align right with a person avatar. Assistant bubbles align left. Both wrap long text within the conversation. The golden suite covers attachment ownership across turns, alignment, and wrapping. Three dots indicate an active assistant turn and stay static with reduced motion. The indicator clears when the response arrives or the turn stops.

The composer stays pinned at the bottom of the authoring window. Set up trial is in the authoring header, and the transcript has a subtle top fade. Enter sends, Shift+Enter inserts a newline, and the transcript shows a drafting status with animated dots until the reply arrives. The transcript then scrolls to the bottom. The golden suite verifies the layout, shortcuts, and reply scrolling in the compact preview.

Both authoring layouts show four progress dots for Authoring, Trial setup, Review trial, and Publish. The current step has a blue ring, earlier steps have checkmarks, and future steps are disabled. Trial setup stays current during preparation and comparison until results are ready.

Set up trial starts preparation only on request, then opens a form with test inputs separate from chat attachments. Test files and references can be added over several picker visits and removed individually. Each generated output has a reference pair. Unique exact filename matches pair automatically, and reviewers can edit individual pairs or approve the assistant’s examples together. Generate and compare outputs shows separate generation and reference-checking stages. The trial continues across navigation. Cancel trial and the back action from Review trial restore the submitted setup. Review displays color-coded, read-only file chips for the inputs and reference pairs. Critical failures require explicit override confirmation. The review download contains synthetic trial results, separate from the assistant examples. The assistant can keep working during navigation. Chat refinement simulates skipping or restoring the table structure check. Drafts are session-only. Cross-session storage is undecided. In the live app, deterministic code will run the approved comparisons without an agent call during comparison.

Assistant files appear below the reply with the same color-coded icons used for other files. Up to three appear individually, and larger sets appear as a single ZIP with a neutral archive icon. Only the download button on the right of each file box opens the save prompt. Publishing clears the chat, composer draft, and pending attachments. Golden verification covers the icons, click targets, individual and ZIP downloads, reference pairing, and the chat reset.

The browser suite also verifies developer startup, every business-rule link, the refreshed workflow, repeated publication and trial downloads after chat reset. See the [verification commands](../README.md#verification-scope). The built artifact digest is recorded by the golden suite and CI for each candidate.
