import { useEffect, useState, type FormEvent } from 'react';
import type { DeactivateUserDto, UserResponse } from '../../lib/api/generated/types.gen';
import { Button } from '../../components/button';

type Translate = (key: string, values?: Record<string, string | number>) => string;
type ReassignmentCandidate = { id: string; name: string };

export function DeactivateDialog({ person, t, onCancel, onConfirm, pending, candidates = [] }: { person: UserResponse; t: Translate; onCancel: () => void; onConfirm: (input: DeactivateUserDto) => void; pending: boolean; candidates?: ReassignmentCandidate[] }) {
  const [reportsTo, setReportsTo] = useState('');
  const [teamsTo, setTeamsTo] = useState('');
  const candidateIds = new Set(candidates.filter((candidate) => candidate.id !== person.id).map((candidate) => candidate.id));
  const reportCandidateValid = !reportsTo.trim() || candidateIds.has(reportsTo.trim());
  const teamCandidateValid = !teamsTo.trim() || candidateIds.has(teamsTo.trim());
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) { if (event.key === 'Escape') onCancel(); }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: DeactivateUserDto = {};
    if (reportsTo.trim()) {
      if (!candidateIds.has(reportsTo.trim())) return;
      input.reassignReportsTo = reportsTo.trim() as unknown as DeactivateUserDto['reassignReportsTo'];
    }
    if (teamsTo.trim()) {
      if (!candidateIds.has(teamsTo.trim())) return;
      input.reassignTeamsTo = teamsTo.trim() as unknown as DeactivateUserDto['reassignTeamsTo'];
    }
    onConfirm(input);
  }
  return <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/50 p-4"><form role="dialog" aria-modal="true" aria-labelledby="deactivate-title" onSubmit={submit} className="w-full max-w-lg border border-rule bg-paper p-5 sm:p-7">
    <h2 id="deactivate-title" className="font-display text-section font-semibold">{t('deactivateTitle', { name: person.name })}</h2><p className="mt-2 text-sm text-ink-muted">{t('deactivateHint', { name: person.name })}</p>
    <label className="mt-4 block text-sm font-semibold">{t('reassignReportsTo')}<input list="reassignment-candidates" value={reportsTo} onChange={(event) => setReportsTo(event.target.value)} aria-invalid={!reportCandidateValid} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
    {!reportCandidateValid && <p role="alert" className="mt-1 text-sm text-flagged">{t('chooseActiveCandidate')}</p>}
    <label className="mt-4 block text-sm font-semibold">{t('reassignTeamsTo')}<input list="reassignment-candidates" value={teamsTo} onChange={(event) => setTeamsTo(event.target.value)} aria-invalid={!teamCandidateValid} className="mt-1 h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>
    {!teamCandidateValid && <p role="alert" className="mt-1 text-sm text-flagged">{t('chooseActiveCandidate')}</p>}
    <datalist id="reassignment-candidates">{candidates.filter((candidate) => candidate.id !== person.id).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</datalist>
    <p className="mt-2 text-xs text-ink-muted">{t('reassignmentHint')}</p>
    <div className="mt-6 flex justify-end gap-2"><Button onClick={onCancel}>{t('cancel')}</Button><Button type="submit" variant="danger" disabled={pending || !reportCandidateValid || !teamCandidateValid}>{t('deactivate')}</Button></div>
  </form></div>;
}
