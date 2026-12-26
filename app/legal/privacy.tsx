import { LegalScreen } from '@/features/legal/LegalScreen';
import { LEGAL_UPDATED, PRIVACY } from '@/features/legal/text';

export default function Privacy() {
  return <LegalScreen title="Privacy Policy" updated={LEGAL_UPDATED} sections={PRIVACY} />;
}
