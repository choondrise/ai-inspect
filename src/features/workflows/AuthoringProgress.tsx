import { Check } from 'lucide-react';
const authoringSteps = ['Authoring', 'Trial setup', 'Review trial', 'Publish'] as const;

export function AuthoringProgress({ current }: { current: (typeof authoringSteps)[number] }) {
  const active = authoringSteps.indexOf(current);
  return (
    <ol className="authoring-progress" aria-label="Workflow creation progress">
      {authoringSteps.map((step, index) => (
        <li
          key={step}
          aria-current={index === active ? 'step' : undefined}
          aria-disabled={index > active || undefined}
        >
          <span className="progress-dot" aria-hidden="true">
            {index < active && <Check size={12} strokeWidth={3} />}
          </span>
          {index < active && <span className="sr-only">Completed </span>}
          {step === 'Publish' && index === active ? 'Published' : step}
        </li>
      ))}
    </ol>
  );
}
