import { Platform } from 'react-native';

import { Images, PillButton } from '@/components';
import { openExternalUrl } from '@/lib/share';

/** Google's picture results for a place or event, with safe search on. */
export const picturesUrl = (name: string, where?: string | null) =>
  `https://www.google.com/search?udm=2&safe=active&q=${encodeURIComponent(
    [name.replace(/^SAMPLE · /, ''), /singapore/i.test(where ?? '') ? null : where, 'Singapore']
      .filter(Boolean)
      .join(' '),
  )}`;

/**
 * Google does not let its pictures be shown inside another site, so they open in a small window on
 * top (a new tab on a phone). Only a link: nothing of Google's is read or kept.
 */
export function GooglePictures(props: { name: string; where?: string | null; size?: 'sm' | 'md' }) {
  const url = picturesUrl(props.name, props.where);
  return (
    <PillButton
      size={props.size ?? 'sm'}
      variant="ghost"
      iconLeft={Images}
      label="Google pictures"
      accessibilityLabel={`Google pictures of ${props.name}, opens in a new window`}
      onPress={() => {
        if (Platform.OS === 'web')
          window.open(url, '_blank', 'popup,noopener,noreferrer,width=520,height=780');
        else openExternalUrl(url);
      }}
    />
  );
}
