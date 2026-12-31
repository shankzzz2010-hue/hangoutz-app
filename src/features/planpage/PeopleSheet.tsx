import { StyleSheet, View } from 'react-native';

import { BottomSheet, PillButton } from '@/components';
import { space } from '@/theme';

import { Who } from './Who';

/** Who is coming and from where, the same form on every map. */
export function PeopleSheet(props: {
  visible: boolean;
  onClose: () => void;
  /** Their own start is known already, from "Near me". */
  ownKnown: boolean;
}) {
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} title="Who’s coming">
      <View style={styles.sheet}>
        <Who own={!props.ownKnown} />
        <PillButton variant="signal" label="Show the middle" onPress={props.onClose} />
      </View>
    </BottomSheet>
  );
}
const styles = StyleSheet.create({ sheet: { gap: space.md, paddingBottom: space.md } });
