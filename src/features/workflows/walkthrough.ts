import type { Locale } from '../../shared/localization';
import { demoName } from './demoLabels';
import type { TrialConfiguration } from './TrialSetup';
import { exampleSetup } from './model';

export type Scene =
  | 'catalog'
  | 'setup'
  | 'confirm'
  | 'running'
  | 'result'
  | 'batch'
  | 'chat'
  | 'reply'
  | 'trial'
  | 'review'
  | 'settings';

function step<T extends string>(scene: Scene, target: string, title: T, body: string) {
  return { scene, target, title, body };
}

export const walkthrough = [
  step(
    'catalog',
    '[data-tour="workflows"]',
    'Your workflow library',
    'Start here to turn documents into reports. We’ll use sample files throughout this tour, so you can explore without changing your work.',
  ),
  step(
    'catalog',
    '.sidebar-heading',
    'Make room for documents',
    'Collapse the sidebar for a wider workspace. Drag its right edge to resize it, or use the arrow keys on the divider.',
  ),
  step(
    'catalog',
    '.search',
    'Find a workflow',
    'Type part of a name to narrow the list. The count beside the search box tells you how many workflows match.',
  ),
  step(
    'catalog',
    '.catalog-actions .button-icon',
    'Check for updates',
    'Refresh the list when someone adds a workflow to your server. You can stay on this screen while it updates.',
  ),
  step(
    'catalog',
    '.workflow:first-child .workflow-description',
    'Check what you’ll need',
    'Each workflow lists its source and files. This weekly report combines an Excel workbook with a previous Word report.',
  ),
  step(
    'catalog',
    '.workflow-actions button:first-child',
    'Make it easy to recognize',
    'Use the pencil to change the name, description, icon or color. Save changes keeps the automation itself intact.',
  ),
  step(
    'catalog',
    '.workflow-actions button:last-child',
    'Open the weekly report',
    'Run opens setup so you can check the files and date before anything is processed.',
  ),
  step(
    'setup',
    '.setup-form .segments',
    'Choose how to find files',
    'Pick files individually or use a saved folder for recurring work. The workflow remembers your choice when you come back.',
  ),
  step(
    'setup',
    '.folder-choice',
    'Reuse a folder',
    'Choose a shared folder or set one beside each input. Find latest files suggests the newest match from each folder for you to review.',
  ),
  step(
    'setup',
    '.file-list',
    'Confirm the source documents',
    'Use the workbook with the new figures and the Word file whose layout you want to keep. Replace either suggestion here.',
  ),
  step(
    'confirm',
    '.stacked-label',
    'Set the report date',
    'Enter the date to print in the document. It can be earlier than the date in the template.',
  ),
  step(
    'confirm',
    '.setup-actions button[type="submit"]',
    'Start processing',
    'Run workflow confirms your selections and sends the chosen files to your server.',
  ),
  step(
    'running',
    '.result-state button',
    'Stop a run',
    'Use the red square to cancel processing if you picked the wrong files. Return to setup to make corrections and start again.',
  ),
  step(
    'result',
    '.file-result',
    'Save and review your report',
    'The desktop app remembers the last folder you saved to for this workflow. Confirm the location and review the document before sharing.',
  ),
  step(
    'batch',
    '.result-tools button',
    'Save a complete set',
    'Save all lets you choose a destination for all results. You can also save individual files below.',
  ),
  step(
    'catalog',
    '.catalog-actions button:last-child',
    'Build your own workflow',
    'New workflow opens a fresh conversation. Describe a task you repeat so the assistant can help turn it into a reusable workflow.',
  ),
  step(
    'chat',
    '[data-tour="authoring"]',
    'Return to authoring',
    'Open Authoring to resume your current draft. You can keep running existing workflows without setting up ChatGPT.',
  ),
  step(
    'chat',
    '.chat-actions button:first-child',
    'Start a separate idea',
    'New chat gives you a blank conversation. Your unfinished work stays in History for this session.',
  ),
  step(
    'chat',
    '.history-toggle',
    'Revisit unfinished work',
    'Open History to resume a draft. Use the three dots beside its name to rename or delete it before you close the app.',
  ),
  step(
    'chat',
    '.authoring-progress',
    'Follow your progress',
    'The highlighted step shows where you are. You can refine the instructions before testing or publishing.',
  ),
  step(
    'chat',
    '.composer-input',
    'Describe the rules',
    'Say which values to update and what to leave alone. Press Enter to send or Shift+Enter for another line.',
  ),
  step(
    'chat',
    '.composer button:first-child',
    'Give the assistant examples',
    'Attach sample documents to show the input and the result you expect. Remove an attachment before sending if you change your mind.',
  ),
  step(
    'chat',
    '.composer button[type="submit"]',
    'Send a message',
    'Send your request to the assistant. It may ask a question or answer with text alone.',
  ),
  step(
    'reply',
    '.composer-row button:last-child',
    'Interrupt a reply',
    'Stop the assistant if you need to correct an instruction. You can continue in the same conversation.',
  ),
  step(
    'chat',
    '.assistant-file',
    'Check an example',
    'Download the example and open it in your usual editor. Tell the assistant what to change until the result looks right.',
  ),
  step(
    'chat',
    '.chat-actions button:last-child',
    'Prepare a trial',
    'Set up trial builds the automation and proposes checks. This can take a little time.',
  ),
  step(
    'trial',
    '.trial-layout section:first-of-type',
    'Test with fresh inputs',
    'Choose a different set of source files to check that the rules work on more than one example. You can add files from several folders.',
  ),
  step(
    'trial',
    '.trial-layout section:nth-of-type(2) .trial-actions',
    'Choose the correct result',
    'Upload approved outputs or use assistant examples you have reviewed. Save the examples first if you need to inspect them.',
  ),
  step(
    'trial',
    '.trial-pairs',
    'Match each output',
    'Pair every generated file with its expected result. The trial compares each pair separately.',
  ),
  step(
    'trial',
    '.trial-validation',
    'Check the rules',
    'Choose what to compare with your reference. Open the workflow rules to see what runs automatically or refine them in chat.',
  ),
  step(
    'trial',
    '.trial-footer > .form-actions',
    'Run a trial',
    'Test the workflow on these files without publishing it. The app generates the outputs and checks them against your references.',
  ),
  step(
    'review',
    '.result-tools',
    'Inspect the actual files',
    'Save the trial output and review it in your document editor. Passing automatic checks alone cannot guarantee a correct report.',
  ),
  step(
    'review',
    '.checks li:first-child',
    'Investigate mismatches',
    'Review each check and its result. If something is wrong, return to chat with the specific correction.',
  ),
  step(
    'review',
    '.trial-footer > .form-actions',
    'Publish when ready',
    'Approve the reviewed workflow to make it available in the catalog. This tour leaves your catalog unchanged.',
  ),
  step(
    'settings',
    '.settings-nav',
    'Your preferences',
    'Settings stays at the bottom of the sidebar so you can find it from any workspace.',
  ),
  step(
    'settings',
    '[data-tour="server"]',
    'Check the connection',
    'Check server availability here if workflows stop loading.',
  ),
  step(
    'settings',
    '[data-tour="account"]',
    'Connect ChatGPT',
    'Check the account on your server and sign in to create workflows. Running a saved workflow does not require this step.',
  ),
  step(
    'settings',
    '[data-tour="language"]',
    'Choose your language',
    'Switch between English and Croatian. The walkthrough follows the language you choose here.',
  ),
  step(
    'settings',
    '[data-tour="about"]',
    'Find your version',
    'Use the version number when asking for help so support can identify your build.',
  ),
  step(
    'settings',
    '[data-tour="replay"]',
    'You’re ready to go',
    'Replay this walkthrough here whenever you need a reminder. Finish takes you to your workflows.',
  ),
];

export function tourReport(locale: Locale) {
  return demoName('Inspection report - ' + exampleSetup.date + '.docx', locale);
}
export function tourTrial(locale: Locale): TrialConfiguration {
  const output = tourReport(locale);
  return {
    testFiles: [
      { id: 1, name: demoName('Week 2 progress.xlsx', locale) },
      { id: 2, name: demoName('Week 1 report.docx', locale) },
    ],
    referenceFiles: [{ id: 3, name: demoName('Approved report.docx', locale) }],
    references: [{ output, name: demoName('Approved report.docx', locale), fileId: 3 }],
  };
}
