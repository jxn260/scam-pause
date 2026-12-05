import { Button, Card, Choice, Page, Pill, Section, ConfirmButton } from '../../components/ui';
import { competencies, competencyName, defaultStories } from '../../content';
import { useStories } from '../../hooks';
import { storyCoverage } from '../../lib/activities';
import { addXp } from '../../lib/progress';
import { useSaved, useStore } from '../../store';
import { clearSession } from '../../lib/progress';
import type { CompetencyId, StarStory } from '../../types';

const FIELDS = [
  ['situation', 'Situation', 'Context in 1 to 2 sentences: where, when, what was at stake.'],
  ['task', 'Task', 'What you specifically owned.'],
  ['action', 'Action', 'What YOU did, step by step. Use "I", not "we".'],
  ['result', 'Result', 'Numbers, what changed, and what you learned.'],
] as const;

function Editor({ story, onSave, onCancel, onDelete }: { story: StarStory; onSave: (s: StarStory) => void; onCancel: () => void; onDelete?: () => void }) {
  // Unsaved edits autosave as a draft, so closing the app mid-edit loses nothing
  const [s, setS] = useSaved(`stories:draft:${story.id}`, story);
  const hasPlaceholder = /\[edit[^\]]*\]/i.test(Object.values(s).join(' '));
  return (
    <Card>
      <input value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} className="mb-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 font-semibold" placeholder="Story title" />
      {FIELDS.map(([k, label, hint]) => (
        <div key={k} className="mb-3">
          <label className="text-sm font-semibold text-slate-700">{label}</label>
          <div className="text-xs text-slate-500">{hint}</div>
          <textarea rows={k === 'action' ? 6 : 3} value={s[k]} onChange={(e) => setS({ ...s, [k]: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-[15px]" />
        </div>
      ))}
      {hasPlaceholder && <div className="mb-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">This story still has "[edit: …]" placeholders. Replace them with your real details.</div>}
      <div className="text-sm font-semibold text-slate-700">Maps to competencies</div>
      <div className="mt-1.5 grid grid-cols-1 gap-1.5">
        {competencies.filter((c) => c.id !== 'interview').map((c) => (
          <Choice key={c.id} label={c.name} selected={s.competencies.includes(c.id)} onClick={() => setS({ ...s, competencies: s.competencies.includes(c.id) ? s.competencies.filter((x) => x !== c.id) : [...s.competencies, c.id] })} />
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        {onDelete && <Button variant="danger" onClick={onDelete}>Delete</Button>}
        <Button variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
        <Button className="flex-1" onClick={() => onSave(s)}>Save</Button>
      </div>
    </Card>
  );
}

export default function StoryBuilder() {
  const { update } = useStore();
  const stories = useStories();
  const [editing, setEditing] = useSaved<string | null>('stories:editing', null);
  const all = competencies.map((c) => c.id).filter((c) => c !== 'interview') as CompetencyId[];
  const cov = storyCoverage(stories, all);
  const save = (list: StarStory[]) => update((p, day) => addXp(clearSession({ ...p, stories: list }, 'stories:draft:'), 5, day));
  const close = () => {
    update((p) => clearSession(p, 'stories:draft:'));
    setEditing(null);
  };

  if (editing) {
    const existing = stories.find((s) => s.id === editing);
    const blank: StarStory = { id: editing, title: '', situation: '', task: '', action: '', result: '', competencies: [], source: 'New' };
    return (
      <Page title={existing ? 'Edit story' : 'New story'} back="/interview/stories">
        <Editor
          key={editing}
          story={existing ?? blank}
          onCancel={close}
          onDelete={existing ? () => { save(stories.filter((s) => s.id !== editing)); close(); } : undefined}
          onSave={(s) => { save(existing ? stories.map((x) => (x.id === s.id ? s : x)) : [...stories, s]); close(); }}
        />
      </Page>
    );
  }

  return (
    <Page title="STAR stories" back="/interview">
      <Section title="Coverage of job competencies">
        <div className="space-y-1.5">
          {all.map((c) => {
            const n = stories.filter((s) => s.competencies.includes(c)).length;
            return (
              <div key={c} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm shadow-sm">
                <span>{competencyName(c)}</span>
                {n ? <Pill tone="emerald">{n} {n === 1 ? 'story' : 'stories'}</Pill> : <Pill tone="rose">No story yet</Pill>}
              </div>
            );
          })}
        </div>
        {cov.missing.length > 0 && <p className="mt-2 text-xs text-slate-500">For gaps (like EV charging), prepare a "how I'd ramp up" answer and a transferable story: for example, Samuels site visits for property ownership.</p>}
      </Section>
      <Section title="Your stories" right={<button className="text-sm text-brand-700" onClick={() => setEditing(`s-${Date.now()}`)}>+ New</button>}>
        <div className="space-y-2">
          {stories.map((s) => (
            <Card key={s.id} onClick={() => setEditing(s.id)} className="!p-3">
              <div className="font-medium">{s.title}</div>
              <div className="text-xs text-slate-500">{s.source}</div>
              <p className="mt-1 line-clamp-2 text-sm text-slate-600">{s.result}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">{s.competencies.map((c) => <Pill key={c} tone="brand">{competencyName(c)}</Pill>)}</div>
            </Card>
          ))}
        </div>
      </Section>
      <ConfirmButton className="w-full" confirmText="Tap again to overwrite your edits" onConfirm={() => update((p) => ({ ...p, stories: defaultStories }))}>Reset to original drafts</ConfirmButton>
    </Page>
  );
}
