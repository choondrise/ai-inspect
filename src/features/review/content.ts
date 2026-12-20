import { z } from 'zod';
import { layoutOptions, type Layouts, type Screen as BaseScreen } from '../workflows/model';

import { animationOptions } from './waitOptions';
import {
  approvedRail,
  railPreset,
  type WaitScreen,
  type RailSettings,
} from '../../shared/railSettings';
import { approvedLayouts } from '../workflows/model';
export type Screen = BaseScreen | WaitScreen;
type Choices = Layouts & Pick<RailSettings, WaitScreen>;
export type Decision = keyof Choices;

export const screens: Record<Screen, { title: string; caption: string; decision?: Decision }> = {
  visual: {
    title: 'Select and instruct',
    caption:
      'Select a field, link a source across tabs and add an instruction. All files are fictional.',
  },
  visualBusy: {
    title: 'Processing files',
    caption: 'Watch a simulated run or cancel to revise the instructions.',
  },
  visualReview: {
    title: 'Verify documents',
    caption: 'Compare the example outputs with their originals and approve before downloading.',
  },
  replyWait: {
    title: 'Chat response',
    caption: 'Choose an animation to see the next chat update.',
    decision: 'replyWait',
  },
  setupWait: {
    title: 'Preparing trial',
    caption:
      'Choose +1 min to see a simulated retry. Scroll back through earlier updates or collapse the history.',
    decision: 'setupWait',
  },
  reviewWait: {
    title: 'Checking results',
    caption:
      'Hollow dots show planned steps. Jump to +1 min to see the simulated comparison and its history.',
    decision: 'reviewWait',
  },
  welcome: {
    title: 'Welcome',
    caption: 'Connect to a simulated server to start the guided tour. No credentials are needed.',
    decision: 'welcome',
  },
  tour: {
    title: 'Guided tour',
    caption: 'Compare the two guide styles at any step. Skip to explore on your own.',
    decision: 'tour',
  },
  settings: {
    title: 'App settings',
    caption: 'Review connection and account controls, replay the tour and find app details.',
    decision: 'settings',
  },
  catalog: {
    title: 'Workflow catalog',
    caption: 'Find and launch a published automation.',
    decision: 'catalog',
  },
  setup: {
    title: 'Run setup',
    caption: 'Choose the inputs and confirm the report date.',
    decision: 'setup',
  },
  result: {
    title: 'Report result',
    caption: 'Download the generated files for review in your document tools.',
  },
  chat: {
    title: 'Authoring chat',
    caption: 'Refine the rules, attach examples, and try the workflow.',
    decision: 'author',
  },
  trial: {
    title: 'Trial & publication',
    caption: 'Choose test inputs and a reference, then compare and approve the workflow.',
  },
};

export const decisions = {
  reviewWait: { label: 'Review animation', options: animationOptions },
  setupWait: { label: 'Setup animation', options: animationOptions },
  replyWait: { label: 'Chat animation', options: animationOptions },
  welcome: {
    label: 'Welcome layout',
    options: [
      { value: 'split', label: 'Split view' },
      { value: 'center', label: 'Centered' },
    ],
  },
  tour: {
    label: 'Tour style',
    options: [
      { value: 'light', label: 'Light card' },
      { value: 'dark', label: 'Dark card' },
    ],
  },
  settings: {
    label: 'Settings layout',
    options: [
      { value: 'cards', label: 'Cards' },
      { value: 'rows', label: 'Rows' },
    ],
  },
  catalog: {
    label: 'Catalog layout',
    options: [
      { value: 'list', label: 'Searchable list' },
      { value: 'tiles', label: 'Compact tiles' },
    ],
  },
  setup: {
    label: 'Run setup',
    options: [
      { value: 'single', label: 'Single screen' },
      { value: 'guided', label: 'Guided steps' },
    ],
  },
  author: {
    label: 'Authoring layout',
    options: [
      { value: 'review', label: 'Dedicated review' },
      { value: 'side', label: 'Live trial panel' },
    ],
  },
} as const satisfies {
  [K in Decision]: { label: string; options: readonly { value: Choices[K]; label: string }[] };
};

export const defaults: Choices = {
  ...approvedLayouts,
  ...approvedRail,
};
export const savedChoices = z.strictObject({
  welcome: layoutOptions.welcome.exactOptional(),
  tour: layoutOptions.tour.exactOptional(),
  settings: layoutOptions.settings.exactOptional(),
  catalog: layoutOptions.catalog.exactOptional(),
  setup: layoutOptions.setup.exactOptional(),
  author: layoutOptions.author.exactOptional(),
  reviewWait: railPreset.exactOptional(),
  setupWait: railPreset.exactOptional(),
  replyWait: railPreset.exactOptional(),
});
export type Picks = z.infer<typeof savedChoices>;

export const groups: { label: string; shortcut: string; screens: [Screen, ...Screen[]] }[] = [
  { label: 'Getting started', shortcut: 'Start', screens: ['welcome', 'tour', 'settings'] },
  { label: 'Run workflows', shortcut: 'Run', screens: ['catalog', 'setup', 'result'] },
  { label: 'Author workflows', shortcut: 'Author', screens: ['chat', 'trial'] },
  {
    label: 'Visual processing',
    shortcut: 'Visual',
    screens: ['visual', 'visualBusy', 'visualReview'],
  },
  {
    label: 'Waiting feedback',
    shortcut: 'Wait',
    screens: ['replyWait', 'setupWait', 'reviewWait'],
  },
];

export const rules: { id: string; title: string; rule: string; screen: Screen }[] = [
  {
    id: 'BR-01',
    title: 'Workflow catalog',
    rule: 'The desktop app fetches available workflows from the client’s dedicated server. Refresh workflows checks for new additions. Installer-provided and client-published workflows appear in the same catalog. Use the pencil beside Run to edit the name, description, icon and icon color. Save changes updates the catalog without changing the automation.',
    screen: 'catalog',
  },
  {
    id: 'BR-02',
    title: 'Confirm the inputs',
    rule: 'Choose the workbook and template manually, or confirm the most recently modified matching files from a saved local folder. Each suggestion can be replaced. The workflow remembers the input method and folder when you return to setup.',
    screen: 'setup',
  },
  {
    id: 'BR-03',
    title: 'Report date and template',
    rule: 'Run workflow submits the selected files and the editable report date. Earlier, equal, and later dates are valid. The workflow reads and increments the record number from the Word template. Input basenames carry no business meaning.',
    screen: 'setup',
  },
  {
    id: 'BR-04',
    title: 'Review Word output',
    rule: 'Produce one Word file with updated Excel data. Show the generated file for download. Review the saved file in Word and update any template images manually before use.',
    screen: 'result',
  },
  {
    id: 'BR-05',
    title: 'Author through chat',
    rule: 'The connected AI account runs on the server. You can leave authoring while the assistant responds. Set up trial starts preparation of the workflow and checks. Refine checks through chat. Users can send follow-ups, attach supported documents, and stop the active turn. New chat and New workflow start fresh. History saves unfinished conversations automatically during this preview session. Resume, rename or delete drafts there. Publishing clears only the published draft.',
    screen: 'chat',
  },
  {
    id: 'BR-06',
    title: 'Compare and publish',
    rule: 'Trial validation keeps automatic workflow rules collapsed. Expand them to review input requirements, business rules and outputs. Refine them in chat. Choose separate reference checks or exact bytes without changing the workflow rules. Show progress while generating trial outputs and checking references. In review, show each check and let the client return to trial setup with inputs and reference pairs intact. Download trial outputs separately from chat examples. A critical mismatch requires an explicit override to publish. The client can approve their own workflow. Published deterministic versions run without the model.',
    screen: 'trial',
  },
  {
    id: 'BR-07',
    title: 'Pilot scope',
    rule: 'The first report covers Excel and Word. Keep real documents outside Git. Scheduling is deferred.',
    screen: 'setup',
  },
  {
    id: 'BR-08',
    title: 'First connection',
    rule: 'The welcome screen simulates a connection to a dedicated server. Select Issue to try a failed connection and retry. Existing workflows can run without ChatGPT sign-in.',
    screen: 'welcome',
  },
  {
    id: 'BR-09',
    title: 'Guided tour',
    rule: 'Start the tour after the first successful connection. Highlight one control or section at a time and explain when to use it. Keep Skip in the lower right on every step. Operators can replay the tour from Settings.',
    screen: 'tour',
  },
  {
    id: 'BR-10',
    title: 'Settings and app details',
    rule: 'Keep Settings at the bottom of the sidebar. Group language, server and ChatGPT controls there with the tour, version and Code Inspect attribution. Removing the footer frees space for documents and chat.',
    screen: 'settings',
  },
];

export const questions = [
  {
    id: 'Q-01',
    priority: 'High',
    question: 'Should each computer need its own invitation when short codes launch?',
    owner: 'Service owner',
    impact: 'Determines how clients connect a second computer and how to revoke a lost device.',
    default:
      'Issue a separate single-use code per computer. Each unused code expires after one week.',
  },
  {
    id: 'Q-02',
    priority: 'Normal',
    question: 'If someone closes the app during the tour, where should they return?',
    owner: 'Client',
    impact: 'A returning operator may want to get straight to work.',
    default: 'Open Workflows and keep the full tour available in Settings.',
  },
];
