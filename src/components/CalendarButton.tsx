import { addToCalendar, CALENDAR_SAVED_MESSAGE } from '@/lib/calendar';

import { CalendarPlus } from './icons';
import { PillButton, type PillSize, type PillVariant } from './PillButton';
import { errorMessage } from './QueryState';
import { useToast } from './Toast';

type Props = {
  title: string;
  /** ISO start time. Without one the button is disabled: there is nothing to add yet. */
  startsAt: string | null;
  location?: string | null;
  notes?: string;
  variant?: PillVariant;
  size?: PillSize;
  onAdded?: () => void;
};

/**
 * Adds a listing to the device calendar (add-only permission). No Google account needed
 * (spec 9.3). The OS dialog lets people pick Google Calendar if it is on the phone.
 */
export function CalendarButton({
  title,
  startsAt,
  location,
  notes,
  variant = 'ink',
  size = 'md',
  onAdded,
}: Props) {
  const toast = useToast();
  return (
    <PillButton
      label="Add to calendar"
      variant={variant}
      size={size}
      iconLeft={CalendarPlus}
      disabled={!startsAt}
      accessibilityHint={startsAt ? undefined : 'Available once a date is set'}
      onPress={() =>
        void addToCalendar({ title, start: new Date(startsAt!), location: location ?? '', notes })
          .then((r) => {
            if (r === 'saved') {
              toast(CALENDAR_SAVED_MESSAGE);
              onAdded?.();
            }
          })
          .catch((e: unknown) => toast(errorMessage(e)))
      }
    />
  );
}
