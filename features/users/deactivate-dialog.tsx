'use client';

import { useState, type FormEvent } from 'react';
import type { DeactivateUserDto, UserResponse } from '../../lib/api/generated/types.gen';
import { Button } from '../../components/button';
import { Input } from '../../components/form-controls';
import { Dialog } from '../../components/overlay';
import { Feedback } from '../../components/page-surface';

type Translate = (key: string, values?: Record<string, string | number>) => string;
type ReassignmentCandidate = { id: string; name: string };

export function DeactivateDialog({ person, t, onCancel, onConfirm, pending, candidates = [], problem = '' }: { person: UserResponse; t: Translate; onCancel: () => void; onConfirm: (input: DeactivateUserDto) => void; pending: boolean; candidates?: ReassignmentCandidate[]; problem?: string }) {
  const [reportsTo, setReportsTo] = useState('');
  const [teamsTo, setTeamsTo] = useState('');
  const candidateIds = new Set(candidates.filter((candidate) => candidate.id !== person.id).map((candidate) => candidate.id));
  const reportCandidateValid = !reportsTo.trim() || candidateIds.has(reportsTo.trim());
  const teamCandidateValid = !teamsTo.trim() || candidateIds.has(teamsTo.trim());
  const invalid = t('chooseActiveCandidate');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !reportCandidateValid || !teamCandidateValid) return;
    const input: DeactivateUserDto = {};
    if (reportsTo.trim()) input.reassignReportsTo = reportsTo.trim() as unknown as DeactivateUserDto['reassignReportsTo'];
    if (teamsTo.trim()) input.reassignTeamsTo = teamsTo.trim() as unknown as DeactivateUserDto['reassignTeamsTo'];
    onConfirm(input);
  }

  return (
    <Dialog titleId="deactivate-title" onClose={onCancel} pending={pending} backdropClassName="z-[60]">
      <form onSubmit={submit}>
        <h2 id="deactivate-title" className="font-display text-section font-semibold">{t('deactivateTitle', { name: person.name })}</h2>
        <p className="mt-2 text-sm text-ink-muted">{t('deactivateHint', { name: person.name })}</p>
        {problem && <Feedback tone="error" className="mt-3">{problem}</Feedback>}
        <div className="mt-4">
          <Input id="deactivate-reports" label={t('reassignReportsTo')} list="reassignment-candidates" value={reportsTo} onChange={(event) => setReportsTo(event.target.value)} error={reportCandidateValid ? undefined : invalid} />
        </div>
        <div className="mt-4">
          <Input id="deactivate-teams" label={t('reassignTeamsTo')} list="reassignment-candidates" value={teamsTo} onChange={(event) => setTeamsTo(event.target.value)} error={teamCandidateValid ? undefined : invalid} hint={t('reassignmentHint')} />
        </div>
        <datalist id="reassignment-candidates">{candidates.filter((candidate) => candidate.id !== person.id).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</datalist>
        <div className="mt-6 flex justify-end gap-2">
          <Button onClick={onCancel} disabled={pending}>{t('cancel')}</Button>
          <Button type="submit" variant="danger" pending={pending} disabled={!reportCandidateValid || !teamCandidateValid}>{t('deactivate')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
