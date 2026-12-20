import { z } from 'zod';

export type Screen =
  | 'welcome'
  | 'tour'
  | 'settings'
  | 'catalog'
  | 'setup'
  | 'result'
  | 'chat'
  | 'trial'
  | 'visual'
  | 'visualBusy'
  | 'visualReview';
export type Scenario = 'example' | 'empty' | 'issue';
export const layoutOptions = {
  welcome: z.enum(['split', 'center']),
  tour: z.enum(['light', 'dark']),
  settings: z.enum(['cards', 'rows']),
  catalog: z.enum(['list', 'tiles']),
  setup: z.enum(['single', 'guided']),
  author: z.enum(['review', 'side']),
};
export type Layouts = { [K in keyof typeof layoutOptions]: z.infer<(typeof layoutOptions)[K]> };

export const approvedLayouts: Layouts = {
  welcome: 'split',
  tour: 'light',
  settings: 'rows',
  catalog: 'list',
  setup: 'guided',
  author: 'review',
};

export const outputFormats = {
  'inspection-report': 'Word',
  'site-register': 'Text',
  'follow-up-summary': 'Text',
  'batch-extract': 'Text',
  'handover-note': 'Text',
} as const;
export type OutputKind = keyof typeof outputFormats;

const inputRole = z.enum(['workbook', 'template', 'notes', 'area-a', 'area-b', 'area-c', 'area-d']);
export type InputRole = z.infer<typeof inputRole>;

export const workflowDetails = z.object({
  name: z.string().trim().min(1, 'Enter a workflow name.').max(80, 'Use 80 characters or fewer.'),
  description: z.string().trim().min(1, 'Enter a description.'),
  icon: z.enum(['Document', 'Layers', 'Spreadsheet', 'Checklist', 'Folder', 'Images']),
  iconColor: z.enum(['Blue', 'Red', 'Green', 'Yellow', 'Orange', 'Purple']),
});
export type WorkflowDetails = z.infer<typeof workflowDetails>;

export type Workflow = {
  id: string;
  name: string;
  description: string;
  icon?: WorkflowDetails['icon'];
  iconColor?: WorkflowDetails['iconColor'];
  source: 'Built-in' | 'Published';
  version: string;
  type: 'report' | 'text';
  inputs: string;
  inputRoles: readonly InputRole[];
  outputs: readonly OutputKind[];
};

export const workflows: Workflow[] = [
  {
    id: 'inspection',
    name: 'Weekly inspection report',
    description: 'Update last week’s Word report with the current progress workbook.',
    source: 'Built-in',
    version: '1.0',
    type: 'report',
    inputs: 'Excel + Word',
    inputRoles: ['workbook', 'template'],
    outputs: ['inspection-report'],
  },
  {
    id: 'site-notes',
    name: 'Site notes register',
    description: 'Turn plain-text site notes into a consistent, dated register.',
    source: 'Published',
    version: '1.1',
    type: 'text',
    inputs: 'Text',
    inputRoles: ['notes'],
    outputs: ['site-register'],
  },
  {
    id: 'site-notes-pack',
    name: 'Site notes review pack',
    description: 'Create a register and a follow-up summary from a single notes file.',
    source: 'Published',
    version: '1.0',
    type: 'text',
    inputs: 'Text',
    inputRoles: ['notes'],
    outputs: ['site-register', 'follow-up-summary'],
  },
  {
    id: 'inspection-pack',
    name: 'Inspection review pack',
    description: 'Create a Word report and a separate follow-up summary.',
    source: 'Published',
    version: '1.0',
    type: 'report',
    inputs: 'Excel + Word',
    inputRoles: ['workbook', 'template'],
    outputs: ['inspection-report', 'follow-up-summary'],
  },
  {
    id: 'documentation-batch',
    name: 'Site documentation batch',
    description: 'Review a large batch with seven source files and 48 individual extracts.',
    source: 'Published',
    version: '1.0',
    type: 'report',
    inputs: '7 files',
    inputRoles: ['workbook', 'template', 'notes', 'area-a', 'area-b', 'area-c', 'area-d'],
    outputs: Array.from({ length: 48 }, () => 'batch-extract'),
  },
];

export const refreshedWorkflow: Workflow = {
  id: 'daily-handover',
  name: 'Daily handover note',
  description: 'Prepare a short handover note from the latest site notes.',
  source: 'Published',
  version: '1.0',
  type: 'text',
  inputs: 'Text',
  inputRoles: ['notes'],
  outputs: ['handover-note'],
};

function areaFiles(area: string) {
  return {
    label: `Area ${area} notes`,
    options: [{ name: `Area ${area} notes.txt`, modified: '27 Nov 2026 · 08:30' }],
  };
}

export const demoInputs = {
  workbook: {
    label: 'Excel workbook',
    options: [
      { name: 'Weekly progress.xlsx', modified: '27 Nov 2026 · 09:24' },
      { name: 'Previous progress.xlsx', modified: '20 Nov 2026 · 10:12' },
    ],
  },
  template: {
    label: 'Word template',
    options: [
      { name: 'Inspection template.docx', modified: '20 Nov 2026 · 15:06' },
      { name: 'Earlier inspection.docx', modified: '13 Nov 2026 · 14:32' },
    ],
  },
  notes: {
    label: 'Site notes',
    options: [{ name: 'Site notes.txt', modified: '27 Nov 2026 · 08:42' }],
  },
  'area-a': areaFiles('A'),
  'area-b': areaFiles('B'),
  'area-c': areaFiles('C'),
  'area-d': areaFiles('D'),
} as const;

export const setupSchema = z.object({
  files: z.partialRecord(inputRole, z.string()),
  date: z.iso.date('Enter a valid report date.'),
});

export type Setup = z.infer<typeof setupSchema>;

export const exampleSetup: Setup = {
  files: Object.fromEntries(
    Object.entries(demoInputs).map(([role, input]) => [role, input.options[0]?.name ?? '']),
  ),
  date: '2026-11-27',
};

export const emptySetup: Setup = {
  files: {},
  date: '',
};

export type Check = {
  evidence?: import('./comparison').Evidence | undefined;
  label: string;
  detail: string;
  passed: boolean;
  critical: boolean;
};

export function trialChecks(issue: boolean, checkTables: boolean): Check[] {
  const checks = [
    {
      label: 'Required columns',
      detail: 'All expected fields are present.',
      passed: true,
      critical: true,
    },
    {
      label: 'Source values',
      ...(issue
        ? {
            evidence: {
              match: false,
              differences: ['Body / T1 R4 C2 / P1'],
              details: [
                {
                  location: 'Body / T1 R4 C2 / P1',
                  expected: 'Progress 75%',
                  generated: 'Progress 50%',
                },
              ],
            },
          }
        : {}),
      detail: issue
        ? 'One required progress value differs from the reference.'
        : 'All progress values match the reference.',
      passed: !issue,
      critical: true,
    },
    {
      label: 'Record metadata',
      detail: 'Date and record number match the reference.',
      passed: true,
      critical: true,
    },
    {
      label: 'Table structure',
      detail: 'Table rows and headings match the reference.',
      passed: true,
      critical: false,
    },
  ];
  return checkTables ? checks : checks.filter((check) => check.label !== 'Table structure');
}
