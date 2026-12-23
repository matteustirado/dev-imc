import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveRole } from '../utils/rbac';
import { PeopleDashboard } from '../components/people/PeopleDashboard';

export function People({ unitId }) {
  const { user } = useAuth();
  const role = resolveEffectiveRole(user);
  if (!['ADMIN', 'DEVELOPER'].includes(role)) return null;
  return <PeopleDashboard key={String(user.id)+":"+String(unitId)} unitId={unitId} role={role}/>;
}
