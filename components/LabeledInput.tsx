import { Colors } from '@/constants/theme';
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

type Props = TextInputProps & { label: string; containerStyle?: StyleProp<ViewStyle> };

export function LabeledInput({ label, containerStyle, ...inputProps }: Props) {
  return (
    <View style={containerStyle}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={Colors.gray} {...inputProps} />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginBottom: 4 },
});