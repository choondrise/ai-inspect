import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clipboard,
  Columns3,
  LayoutGrid,
  Maximize,
  Maximize2,
  Minimize2,
  Monitor,
} from 'lucide-react';
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

import {
  decisions,
  defaults,
  groups,
  savedChoices,
  screens,
  type Decision,
  type Picks,
} from '../features/review/content';
import { PreviewViewport } from '../features/review/PreviewViewport';
import { BusinessRules, Questions } from '../features/review/ReferencePages';
import { WaitPreview } from '../features/review/WaitPreview';

import {
  currentChoices,
  waitTimes,
  captions,
  type TimeChoice,
} from '../features/review/waitOptions';
import type { Screen } from '../features/review/content';
import type { Scenario } from '../features/workflows/model';
import { Workspace } from '../features/workflows/Workspace';
import { BrandLogo } from '../shared/BrandLogo';
import { Button, ReviewBoundary, Segmented } from '../shared/ui';

const tabs = [
  { id: 'designs', label: 'Designs', icon: LayoutGrid },
  { id: 'rules', label: 'Business rules', icon: BookOpen },
  { id: 'questions', label: 'Questions', icon: CircleHelp },
] as const;
type Tab = (typeof tabs)[number]['id'];

const sizes = [
  { value: 'compact', label: 'Compact', width: 900, height: 640 },
  { value: 'laptop', label: 'Laptop', width: 1280, height: 800 },
  { value: 'desktop', label: 'Desktop', width: 1600, height: 1000 },
] as const;
type Size = (typeof sizes)[number]['value'];

const scenarioOptions: { value: Scenario; label: string }[] = [
  { value: 'example', label: 'Example' },
  { value: 'empty', label: 'Empty' },
  { value: 'issue', label: 'Issue' },
];

const storageKey = 'ai-inspect-design-review-v2';

const decisionKeys = savedChoices.keyof().options;
const shortcuts = groups.map((group) => ({ value: group.screens[0], label: group.shortcut }));

function readPicks(): Picks {
  try {
    const saved = localStorage.getItem(storageKey);
    const raw = saved ?? localStorage.getItem('ai-inspect-design-review-v1');
    if (!raw || raw.length > 1024) return {};
    const parsed = savedChoices.safeParse(currentChoices(JSON.parse(raw), saved === null));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

function clampRail(width: number) {
  return Math.max(220, Math.min(360, width));
}

export function App() {
  const [tab, setTab] = useState<Tab>('designs');
  const [screen, setScreen] = useState<Screen>('welcome');
  const [scenario, setScenario] = useState<Scenario>('example');
  const [time, setTime] = useState<TimeChoice>('start');
  const [replay, setReplay] = useState(0);

  const waiting = screen === 'replyWait' || screen === 'setupWait' || screen === 'reviewWait';
  const [picks, setPicks] = useState<Picks>(readPicks);
  const [draft, setDraft] = useState<Picks>({});
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [size, setSize] = useState<Size>('laptop');
  const [view, setView] = useState<'fit' | 'real'>('fit');
  const [railWidth, setRailWidth] = useState(260);
  const [copyStatus, setCopyStatus] = useState('');
  const [copyFallback, setCopyFallback] = useState('');
  const tabsRef = useRef<HTMLDivElement>(null);
  const resizeStart = useRef({ x: 0, width: 260 });
  const drag = useRef(false);

  const active = screens[screen];
  const activeGroup = groups.find((group) => group.screens.includes(screen));
  const dimensions = sizes.find((preset) => preset.value === size) ?? sizes[1];
  const layouts = { ...defaults, ...picks, ...draft };
  const rail = layouts;
  const reviewedCount = Object.keys(picks).length;

  function openPreview(next: Screen) {
    setScreen(next);
    setTab('designs');
  }

  function storePicks(next: Picks) {
    setPicks(next);
    setCopyFallback('');
    setCopyStatus('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setCopyStatus('Choices are available for this session.');
    }
  }

  function reviewDecision(decision: Decision) {
    storePicks({ ...picks, [decision]: layouts[decision] });
  }

  function reopenDecision(decision: Decision) {
    const next = { ...picks };
    delete next[decision];
    setDraft({ ...draft, [decision]: layouts[decision] });
    storePicks(next);
  }

  async function copyChoices() {
    const lines = decisionKeys.map((id) => {
      const current = decisions[id].options.find((option) => option.value === picks[id]);
      return `- ${decisions[id].label}: ${current?.label ?? 'Undecided'}`;
    });

    const text = ['AI Inspect · Design choices', ...lines].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopyFallback('');
      setCopyStatus('Choices copied.');
    } catch {
      setCopyFallback(text);
      setCopyStatus('Select the text below to copy your choices.');
    }
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (current + tabs.length - 1) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1;
    const target = tabs[next];
    if (!target) return;
    event.preventDefault();
    setTab(target.id);
    tabsRef.current?.querySelector<HTMLButtonElement>(`#tab-${target.id}`)?.focus();
  }

  function beginResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    drag.current = true;
    resizeStart.current = { x: event.clientX, width: railWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  return (
    <>
      <a className="skip" href="#preview-main">
        Skip to review content
      </a>
      <header className="topbar" hidden={expanded}>
        <div className="brand">
          <BrandLogo />
          <span>
            <strong>AI Inspect</strong>
            <small>Design review</small>
          </span>
        </div>
        <div role="tablist" aria-label="Review sections" className="top-tabs" ref={tabsRef}>
          {tabs.map(({ id, label, icon: Icon }, index) => (
            <button
              key={id}
              id={`tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              onKeyDown={(event) => handleTabKey(event, index)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <span className="offline">
          <span className="status-dot" /> Offline prototype
        </span>
      </header>
      <main id="preview-main" tabIndex={-1}>
        <section
          id="panel-designs"
          role="tabpanel"
          aria-labelledby="tab-designs"
          hidden={tab !== 'designs'}
          className="review-grid"
          data-expanded={expanded}
          style={{ '--rail': `${railWidth}px` } as CSSProperties}
        >
          <aside className="review-rail">
            <div className="rail-controls">
              <h2>Preview controls</h2>
              <Segmented
                label="Preview section"
                options={shortcuts}
                value={activeGroup?.screens[0] ?? screen}
                onChange={setScreen}
              />
              {waiting ? (
                <>
                  <Segmented
                    label="Simulated elapsed time"
                    options={waitTimes}
                    value={time}
                    onChange={(value) => {
                      setTime(value);
                      setReplay((n) => n + 1);
                    }}
                  />
                </>
              ) : (
                <Segmented
                  label="Preview state"
                  options={scenarioOptions}
                  value={scenario}
                  onChange={setScenario}
                />
              )}
            </div>
            <nav className="screen-nav" aria-label="Preview screens">
              {groups.map((group, index) => {
                const open = !collapsed.includes(group.label);
                return (
                  <div key={group.label}>
                    <button
                      className="group-toggle"
                      type="button"
                      aria-expanded={open}
                      aria-controls={`screen-group-${index}`}
                      onClick={() =>
                        setCollapsed((current) =>
                          open
                            ? [...current, group.label]
                            : current.filter((name) => name !== group.label),
                        )
                      }
                    >
                      {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      {group.label}
                    </button>
                    <ul id={`screen-group-${index}`} hidden={!open}>
                      {group.screens.map((id) => {
                        const item = screens[id];
                        const decided = item.decision && picks[item.decision];
                        return (
                          <li key={id}>
                            <button
                              type="button"
                              className="screen-button"
                              aria-current={screen === id ? 'page' : undefined}
                              onClick={() => setScreen(id)}
                            >
                              <span>{item.title}</span>
                              {decided && <Check size={15} aria-label="Decision recorded" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </nav>
            <div className="rail-summary">
              <div>
                <strong>
                  {reviewedCount} of {decisionKeys.length} decisions recorded
                </strong>
                <progress
                  value={reviewedCount}
                  max={decisionKeys.length}
                  aria-label="Design choices recorded"
                />
              </div>
              <Button
                onClick={() => {
                  void copyChoices();
                }}
              >
                <Clipboard size={15} /> Copy choices
              </Button>
              {copyStatus && (
                <p className="hint" role="status">
                  {copyStatus}
                </p>
              )}
              {copyFallback && (
                <textarea
                  aria-label="Design choices to copy"
                  readOnly
                  value={copyFallback}
                  onFocus={(event) => event.target.select()}
                />
              )}
            </div>
          </aside>
          <div
            className="rail-grip"
            role="separator"
            aria-label="Resize preview navigation"
            aria-orientation="vertical"
            aria-valuemin={220}
            aria-valuemax={360}
            aria-valuenow={railWidth}
            tabIndex={0}
            onPointerDown={beginResize}
            onPointerMove={(event) => {
              if (drag.current)
                setRailWidth(
                  clampRail(resizeStart.current.width + event.clientX - resizeStart.current.x),
                );
            }}
            onPointerUp={() => {
              drag.current = false;
            }}
            onLostPointerCapture={() => {
              drag.current = false;
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                setRailWidth((width) => clampRail(width + (event.key === 'ArrowLeft' ? -12 : 12)));
              }
            }}
          />
          <div className="design-content">
            <header className="design-heading">
              <div>
                <div className="screen-path">
                  <Monitor size={15} /> Desktop preview <ChevronRight size={13} />{' '}
                  {activeGroup?.label}
                </div>
                <h1>{active.title}</h1>
                <p>{waiting ? captions[layouts[screen]] : active.caption}</p>
              </div>
              <button type="button" className="text-button related" onClick={() => setTab('rules')}>
                Business rules <ArrowUpRight size={15} />
              </button>
            </header>
            <div className="preview-toolbar">
              <div className="toolbar-group">
                <Maximize size={16} />
                <Segmented
                  label="View scale"
                  options={[
                    { value: 'fit', label: 'Fit' },
                    { value: 'real', label: 'Real size' },
                  ]}
                  value={view}
                  onChange={setView}
                />
              </div>
              <div className="toolbar-group">
                <Columns3 size={16} />
                <Segmented label="Window size" options={sizes} value={size} onChange={setSize} />
              </div>
              <span className="hint preset-width">
                {dimensions.width} × {dimensions.height} px
              </span>
              <Button className="expand-preview" onClick={() => setExpanded(!expanded)}>
                {expanded ? (
                  <>
                    <Minimize2 size={16} />
                    Return to review
                  </>
                ) : (
                  <>
                    <Maximize2 size={16} />
                    Expand preview
                  </>
                )}
              </Button>
            </div>
            {active.decision && (
              <div className="decision-strip">
                <span className="decision-label">{decisions[active.decision].label}</span>
                <Segmented
                  label={decisions[active.decision].label}
                  options={decisions[active.decision].options}
                  value={layouts[active.decision]}
                  onChange={(value) => {
                    const decision = active.decision;
                    if (!decision) return;
                    if (waiting) {
                      setTime('start');
                      setReplay((n) => n + 1);
                    }
                    if (layouts[decision] === value) return;
                    if (picks[decision]) reopenDecision(decision);
                    setDraft((current) => ({ ...current, [decision]: value }));
                  }}
                />
                {waiting && (
                  <Button tone="quiet" onClick={() => setReplay((n) => n + 1)}>
                    Replay
                  </Button>
                )}
                {picks[active.decision] ? (
                  <Button
                    tone="quiet"
                    onClick={() => {
                      if (active.decision) reopenDecision(active.decision);
                    }}
                  >
                    <Check size={15} /> Recorded · Reopen
                  </Button>
                ) : (
                  <Button
                    onClick={() => {
                      if (active.decision) reviewDecision(active.decision);
                    }}
                  >
                    Record choice
                  </Button>
                )}
              </div>
            )}
            <PreviewViewport dimensions={dimensions} view={view}>
              <ReviewBoundary>
                <Workspace
                  key={scenario}
                  screen={waiting ? (screen === 'replyWait' ? 'chat' : 'trial') : screen}
                  rail={rail}
                  content={
                    waiting
                      ? (open) => (
                          <WaitPreview
                            key={screen + time + replay}
                            screen={screen}
                            settings={rail}
                            time={time}
                            open={() => open(screen)}
                          />
                        )
                      : undefined
                  }
                  layouts={layouts}
                  scenario={scenario}
                  onNavigate={setScreen}
                />
              </ReviewBoundary>
            </PreviewViewport>
          </div>
        </section>
        <section
          id="panel-rules"
          role="tabpanel"
          aria-labelledby="tab-rules"
          hidden={tab !== 'rules'}
        >
          <BusinessRules onPreview={openPreview} />
        </section>
        <section
          id="panel-questions"
          role="tabpanel"
          aria-labelledby="tab-questions"
          hidden={tab !== 'questions'}
        >
          <Questions />
        </section>
      </main>
    </>
  );
}
