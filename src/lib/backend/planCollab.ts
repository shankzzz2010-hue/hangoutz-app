import type { PlanRole, PlanStatus } from './types';

/**
 * Who may edit a plan's itinerary. Mirrors can_edit_plan() in migration 20261224000002; the
 * database is what decides, this only chooses which buttons to show.
 */
export function canEditPlan(
  role: PlanRole,
  participantsCanEdit: boolean,
  status: PlanStatus,
): boolean {
  if (status === 'cancelled') return false;
  return (
    role === 'creator' || role === 'collaborator' || (role === 'participant' && participantsCanEdit)
  );
}

export const ROLE_LABEL: Record<PlanRole, string> = {
  creator: 'Organiser',
  collaborator: 'Can edit',
  participant: 'Going along',
  viewer: 'Can view',
};
