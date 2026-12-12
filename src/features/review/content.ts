import type { Layouts, Screen } from '../workflows/model';

export type Decision = keyof Layouts;

export const screens: Record<Screen, { title: string; caption: string; decision?: Decision }> = {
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
} as const;

export const defaults: Layouts = { catalog: 'list', setup: 'single', author: 'review' };
export type Picks = Partial<Layouts>;

export const groups: { label: string; screens: Screen[] }[] = [
  { label: 'Run workflows', screens: ['catalog', 'setup', 'result'] },
  { label: 'Author workflows', screens: ['chat', 'trial'] },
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
    rule: 'Show progress while generating trial outputs and checking references. In review, show each check and let the client return to trial setup with inputs and reference pairs intact. Download trial outputs separately from chat examples. A critical mismatch requires an explicit override to publish. The client can approve their own workflow. Published deterministic versions run without the model.',
    screen: 'trial',
  },
  {
    id: 'BR-07',
    title: 'Pilot scope',
    rule: 'The first report covers Excel and Word. Keep real documents outside Git. Scheduling is deferred.',
    screen: 'setup',
  },
];

export const questions = [
  {
    id: 'Q-01',
    priority: 'High',
    question: 'Which language should the client-facing app use?',
    owner: 'Client',
    impact: 'Sets labels, errors, date formatting, and the language used by the assistant.',
    default: 'English in this preview. Confirm the release language before implementation.',
  },
  {
    id: 'Q-02',
    priority: 'Normal',
    question: 'Where should a report be saved by default?',
    owner: 'Client',
    impact: 'Determines how many steps each reviewed report takes to file.',
    default: 'Prompt for the output location each time.',
  },
];
