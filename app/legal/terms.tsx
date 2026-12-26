import { LegalScreen } from '@/features/legal/LegalScreen';
import { LEGAL_UPDATED, TERMS } from '@/features/legal/text';

export default function Terms() {
  return <LegalScreen title="Terms of Use" updated={LEGAL_UPDATED} sections={TERMS} />;
}
