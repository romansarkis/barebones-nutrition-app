import { Colors } from '@/constants/theme';
import { Pressable, StyleSheet, Text } from 'react-native';

export function StepButton({ symbol, label, onPress, disabled }: { symbol: string; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.stepper, pressed && styles.pressed, disabled && styles.dimmed]}
    >
      <Text style={styles.stepperText}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.scarletTint },
  stepperText: { fontSize: 24, fontWeight: '600', color: Colors.scarlet },
  pressed: { opacity: 0.6 },
  dimmed: { opacity: 0.4 },
});