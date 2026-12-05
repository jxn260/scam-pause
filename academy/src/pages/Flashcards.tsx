import { useMemo } from 'react';
import { Button, Card, Markdown, Page, Pill, Stat } from '../components/ui';
import { competencyName, flashcards } from '../content';
import { dueCards, mastery, reviewCard } from '../lib/flashcards';
import { addXp, today } from '../lib/progress';
import { useSaved, useStore } from '../store';

export default function Flashcards() {
  const { progress, update } = useStore();
  const [tag, setTag] = useSaved<'all' | 'term' | 'metric' | 'formula' | 'spanish'>('cards:tag', 'all');
  const day = today();
  const pool = flashcards.filter((c) => tag === 'all' || c.tag === tag);
  // Freeze the session queue when it starts so reviewed cards don't reshuffle mid-session
  const [session, setSession] = useSaved<string[] | null>('cards:session', null);
  const [i, setI] = useSaved('cards:i', 0);
  const [flipped, setFlipped] = useSaved('cards:flipped', false);
  const due = useMemo(() => dueCards(pool, progress.cards, day, 20), [pool, progress.cards, day]);
  const m = Math.round(mastery(flashcards.map((c) => c.id), progress.cards) * 100);

  if (session) {
    const card = flashcards.find((c) => c.id === session[i]);
    if (!card)
      return (
        <Page title="Flashcards" back="/more">
          <Card className="text-center">
            <div className="text-3xl">✅</div>
            <div className="mt-1 font-semibold">Session done</div>
            <p className="text-sm text-slate-600">Cards you knew come back in a few days. Missed ones return tomorrow.</p>
          </Card>
          <Button className="mt-4 w-full" onClick={() => { setSession(null); setI(0); }}>Back</Button>
        </Page>
      );
    const answer = (knew: boolean) => {
      update((p, d) => addXp({ ...p, cards: { ...p.cards, [card.id]: reviewCard(p.cards[card.id], knew, d) } }, 2, d));
      setFlipped(false);
      setI(i + 1);
    };
    return (
      <Page title={`Card ${i + 1} of ${session.length}`} back="/more">
        <button onClick={() => setFlipped(!flipped)} className="block min-h-72 w-full rounded-3xl border border-slate-200 bg-white p-6 text-left shadow-sm">
          <div className="mb-2 flex gap-1.5"><Pill>{card.tag}</Pill><Pill tone="brand">{competencyName(card.competency)}</Pill></div>
          <div className="text-xl font-semibold">{card.front}</div>
          {flipped ? <div className="mt-4 border-t border-slate-100 pt-4"><Markdown text={card.back} /></div> : <div className="mt-8 text-center text-sm text-slate-400">Tap to flip</div>}
        </button>
        {flipped && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => answer(false)}>Didn't know</Button>
            <Button onClick={() => answer(true)}>Knew it</Button>
          </div>
        )}
      </Page>
    );
  }

  return (
    <Page title="Flashcards" back="/more">
      <div className="mb-3 grid grid-cols-3 gap-2">
        <Stat label="Cards" value={flashcards.length} />
        <Stat label="Due now" value={dueCards(flashcards, progress.cards, day, 999).length} />
        <Stat label="Mastery" value={`${m}%`} />
      </div>
      <div className="-mx-4 mb-3 flex gap-1 overflow-x-auto px-4 pb-1">
        {(['all', 'term', 'metric', 'formula', 'spanish'] as const).map((t) => (
          <button key={t} onClick={() => setTag(t)} className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm capitalize ${tag === t ? 'bg-slate-800 text-white' : 'bg-white ring-1 ring-slate-200'}`}>{t}</button>
        ))}
      </div>
      <p className="mb-3 text-sm text-slate-600">Spaced repetition (Leitner boxes): a card you know moves up a box and comes back after 2, 4, 8, then 16 days. A miss sends it back to tomorrow.</p>
      <Button className="w-full" disabled={!due.length} onClick={() => { setSession(due.map((c) => c.id)); setI(0); setFlipped(false); }}>
        {due.length ? `Review ${due.length} cards` : 'Nothing due. Come back tomorrow'}
      </Button>
    </Page>
  );
}
