/**
 * Only the five weights the type scale uses. Import per weight: the packages' root index
 * would bundle all 18 weights of each family.
 */
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight/600SemiBold';
import { InterTight_700Bold } from '@expo-google-fonts/inter-tight/700Bold';

import { fonts } from './typography';

export const fontAssets = {
  [fonts.headBold]: InterTight_700Bold,
  [fonts.headSemi]: InterTight_600SemiBold,
  [fonts.body]: Inter_400Regular,
  [fonts.bodyMedium]: Inter_500Medium,
  [fonts.bodySemi]: Inter_600SemiBold,
};
