import { LabeledInput } from '@/components/LabeledInput';
import { StepButton } from '@/components/StepButton';
import { Colors } from '@/constants/theme';
import { useEntries } from '@/context/EntriesContext';
import { perServing, scaleRecipe, suggestRecipe, type Recipe } from '@/utils/recipe';
import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function RecipeScreen() {
  const [ingredients, setIngredients] = useState('');
  const [servings, setServings] = useState(2);
  const [recipe, setRecipe] = useState<Recipe | null>(null); // the model's recipe, never changed
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addEntry } = useEntries();

  const shown = recipe ? scaleRecipe(recipe, servings) : null; // re-scaled from the original every render
  const per = shown ? perServing(shown) : null;

  const canSuggest = !loading && ingredients.trim() !== '';

  async function handleSuggest() {
    setLoading(true);
    setError(null);
    try {
      setRecipe(await suggestRecipe(ingredients, servings));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Try again.';
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      setLoading(false);
    }
  }

  function handleLog() {
    if (!shown || !per) return;
    addEntry(shown.title, Math.round(per.calories), Math.round(per.protein), Math.round(per.carbs), Math.round(per.fat));
    AccessibilityInfo.announceForAccessibility("Added 1 serving to today's log");
    router.back();
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
      <LabeledInput label="What ingredients do you have?" placeholder="e.g. chicken, rice, broccoli" style={styles.input} value={ingredients} onChangeText={setIngredients} multiline />

      <Text style={styles.label}>Servings</Text>
      <View style={styles.row}>
        <StepButton symbol="−" label="Fewer servings" onPress={() => setServings((s) => Math.max(1, s - 1))} disabled={loading || servings <= 1} />
        <Text style={styles.count}>{servings}</Text>
        <StepButton symbol="+" label="More servings" onPress={() => setServings((s) => s + 1)} disabled={loading} />
      </View>

      <TouchableOpacity style={[styles.button, !canSuggest && styles.dimmed]} onPress={handleSuggest} disabled={!canSuggest} accessibilityRole="button">
        <Text style={styles.buttonText}>{loading ? 'Thinking…' : 'Suggest a recipe'}</Text>
      </TouchableOpacity>
      {error && <Text style={styles.error}>{error}</Text>}

      {shown && per && (
        <View style={styles.card}>
          <Text style={styles.title}>{shown.title}</Text>
          <Text style={styles.macros}>
            Per serving: {Math.round(per.calories)} kcal · {Math.round(per.protein)} g protein · {Math.round(per.carbs)} g carbs · {Math.round(per.fat)} g fat
          </Text>
          <Text style={styles.note}>Nutrition is an estimate.</Text>

          <Text style={styles.heading}>Ingredients ({shown.servings} servings)</Text>
          {shown.ingredients.map((ing, i) => (
            <Text key={i} style={styles.item}>• {Number(ing.amount.toFixed(2))} {ing.unit} {ing.name}</Text>
          ))}

          <Text style={styles.heading}>Steps</Text>
          {shown.steps.map((step, i) => (
            <Text key={i} style={styles.item}>{i + 1}. {step}</Text>
          ))}

          <TouchableOpacity style={styles.button} onPress={handleLog} accessibilityRole="button">
            <Text style={styles.buttonText}>Log 1 serving</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'white' },
  container: { padding: 16, gap: 12 },
  input: { borderWidth: 1, borderColor: Colors.gray, borderRadius: 8, padding: 10, fontSize: 16, minHeight: 60, backgroundColor: 'white' },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  count: { fontSize: 20, fontWeight: '600', minWidth: 24, textAlign: 'center' },
  button: { backgroundColor: Colors.scarlet, borderRadius: 8, padding: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  dimmed: { opacity: 0.4 },
  error: { color: Colors.scarlet, fontSize: 15 },
  card: { borderRadius: 12, padding: 16, gap: 6, backgroundColor: 'white' },
  title: { fontSize: 20, fontWeight: '700' },
  macros: { fontSize: 15, fontWeight: '600' },
  note: { fontSize: 13, color: Colors.textSecondary },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  item: { fontSize: 15, lineHeight: 22 },
});