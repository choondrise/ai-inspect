import { useState } from 'react';
import { responseFor, type Question, type Reply, type ResponseChoice } from './questions';
import type { Picked } from './selection';
import type { InstructionForm } from './SourceText';

export function useQuestionPages(
  questions: Question[],
  form: InstructionForm,
  sources: Picked[],
  setSources: (sources: Picked[]) => void,
) {
  const [index, setIndex] = useState(0);
  const [replies, setReplies] = useState<Partial<Record<number, Reply>>>({});
  const [choice, choose] = useState<ResponseChoice>();
  const current = questions[index];
  const reply: Reply = {
    choice: current?.options.length ? choice : 'manual',
    text: form.watch('text'),
    sources,
  };
  const answers = questions.map((item, i) => responseFor(item, i === index ? reply : replies[i]));
  const completed = answers.filter(Boolean).length;
  function navigate(next: number) {
    if (!questions[next]) return;
    setReplies({ ...replies, [index]: reply });
    const previous = replies[next];
    choose(previous?.choice);
    form.reset({ text: previous?.text ?? '' });
    setSources(previous?.sources ?? []);
    setIndex(next);
  }
  function reset() {
    setReplies({});
    setIndex(0);
    choose(undefined);
  }
  return { index, current, choice, choose, navigate, reset, completed, answers, replies };
}
