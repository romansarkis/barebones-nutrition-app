import { LabeledInput } from '@/components/LabeledInput';
import { StepButton } from '@/components/StepButton';
import { Colors } from '@/constants/theme';
import { useEntries } from '@/context/EntriesContext';
import bookRecipes from '@/data/book-recipes.json';
import { ingredientLine, listIngredients, perServing, scaleIngredient, scaleRecipe, stepAmount, suggestRecipe, type Recipe } from '@/utils/recipe';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Any'];

export default function RecipeScreen() {
  const [ingredients, setIngredients] = useState('');
  const [servings, setServings] = useState(2);
  const [recipe, setRecipe] = useState<Recipe | null>(null); // the model's recipe, never changed
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { addEntry } = useEntries();
  const [eaten, setEaten] = useState(1); // servings the user ate, separate from how many the recipe makes
  const [reading, setReading] = useState(false); // true while the model looks at a fridge photo
  const [showSteps, setShowSteps] = useState(false); // steps start collapsed so the recipe card stays short
  const [found, setFound] = useState<string[]>([]); // ingredients from fridge photos or typing, each one removable
  const [tweaks, setTweaks] = useState<Record<number, number>>({}); // ingredient number → times the recipe's amount you used (1 = as written)
  const [editing, setEditing] = useState<number | null>(null); // which ingredient's − / + is open
  const [meal, setMeal] = useState('Any'); // which meal the suggestion is for

  const scaled = recipe ? scaleRecipe(recipe, servings) : null; // re-scaled from the original every render
  const shown = scaled && { ...scaled, ingredients: scaled.ingredients.map((ing, i) => scaleIngredient(ing, tweaks[i] ?? 1)) }; // plus your amount changes
  const per = shown ? perServing(shown) : null;

  const busy = loading || reading;
  const allIngredients = [...found, ingredients.trim()].filter(Boolean).join(', '); // photo list + typed text
  const canSuggest = !busy && allIngredients !== '';

  async function handleSuggest() {
    setLoading(true);
    setError(null);
    try {
      setRecipe(await suggestRecipe(allIngredients, servings, meal));
      setEaten(1);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Try again.';
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      setLoading(false);
    }
  }

  // Show a cookbook recipe in the card, starting at the book's own batch size
  function handlePickBook(bookRecipe: Recipe) {
    setRecipe(bookRecipe);
    setServings(bookRecipe.servings);
    setEaten(1);
    setError(null);
  }

  // Take or choose a photo of your fridge, then add what the model sees to the removable list
  async function handlePhoto(useCamera: boolean) {
    setError(null);
    if (useCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      setError('Camera access is off. You can turn it on in Settings.');
      return;
    }
    const picked = useCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: 'images' })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images' });
    if (picked.canceled) return;
    setReading(true);
    try {
      const image = await ImageManipulator.manipulate(picked.assets[0].uri).resize({ width: 1024 }).renderAsync();
      const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
      const items = await listIngredients(small.base64 ?? '');
      if (items.length === 0) throw new Error("Couldn't spot any ingredients. Try another photo or type them in.");
      setFound((old) => [...new Set([...old, ...items])]); // a second photo adds to the list, no repeats
      AccessibilityInfo.announceForAccessibility('Ingredients added from your photo');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Try again.';
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      setReading(false);
    }
  }

  // Return key: turn what was typed into chips (commas split it), then clear the box for the next one
  function handleAddTyped() {
    const typed = ingredients.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
    setFound((old) => [...new Set([...old, ...typed])]);
    setIngredients('');
  }

  // One tap of − / + on ingredient i: step the amount you see, then save it as times the recipe's amount
  function changeAmount(i: number, direction: 1 | -1) {
    if (!scaled) return;
    const { amount, unit } = scaled.ingredients[i]; // the recipe's amount at this many servings
    if (amount === 0) return; // can't divide by 0
    setTweaks((t) => ({ ...t, [i]: stepAmount(amount * (t[i] ?? 1), unit, direction) / amount }));
  }

  function handleLog() {
    if (!shown || !per) return;
    const label = eaten === 1 ? shown.title : `${shown.title} (x${eaten})`;
    const times = (n: number) => Math.round(n * eaten);
    addEntry(label, times(per.calories), times(per.protein), times(per.carbs), times(per.fat));
    AccessibilityInfo.announceForAccessibility("Added to today's log");
    router.back();
  }

  // One servings stepper: above Suggest until there's a recipe, then in the card next to the amounts it changes
  const servingsStepper = (
    <View style={styles.row}>
      <StepButton symbol="−" label="Fewer servings" onPress={() => setServings((s) => Math.max(1, s - 1))} disabled={loading || servings <= 1} />
      <Text style={styles.count}>{servings}</Text>
      <StepButton symbol="+" label="More servings" onPress={() => setServings((s) => s + 1)} disabled={loading} />
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
      {!shown && (
        <>
          <LabeledInput label="Add ingredients you have" placeholder="e.g. chicken, rice, broccoli" style={styles.input} value={ingredients} onChangeText={setIngredients} returnKeyType="done" submitBehavior="submit" onSubmitEditing={handleAddTyped} />

          <Text style={styles.label}>Or add ingredients from a photo of your fridge or pantry</Text>
          <View style={styles.chips}>
            <TouchableOpacity style={[styles.chip, busy && styles.dimmed]} onPress={() => handlePhoto(true)} disabled={busy} accessibilityRole="button">
              <Text style={styles.chipText}>Take a photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.chip, busy && styles.dimmed]} onPress={() => handlePhoto(false)} disabled={busy} accessibilityRole="button">
              <Text style={styles.chipText}>Choose a photo</Text>
            </TouchableOpacity>
          </View>
          {reading && <Text style={styles.note}>Looking at your photo…</Text>}

          {found.length > 0 && (
            <>
              <Text style={styles.label}>Your ingredients (tap one to remove it)</Text>
              <View style={styles.chips}>
                {found.map((item) => (
                  <TouchableOpacity key={item} style={styles.foundChip} onPress={() => setFound((old) => old.filter((x) => x !== item))} accessibilityRole="button" accessibilityLabel={`Remove ${item}`}>
                    <Text style={styles.foundChipText}>{item} ✕</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <Text style={styles.label}>Cooking for how many people?</Text>
          {servingsStepper}

          <Text style={styles.label}>Which meal is it for?</Text>
          <View style={styles.chips}>
            {MEALS.map((m) => (
              <TouchableOpacity key={m} style={[styles.chip, meal === m && styles.chipSelected]} onPress={() => setMeal(m)} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: meal === m }}>
                <Text style={[styles.chipText, meal === m && styles.chipTextSelected]}>{m}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={[styles.button, !canSuggest && styles.dimmed]} onPress={handleSuggest} disabled={!canSuggest} accessibilityRole="button">
            <Text style={styles.buttonText}>{loading ? 'Thinking…' : 'Suggest a recipe'}</Text>
          </TouchableOpacity>
          {error && <Text style={styles.error}>{error}</Text>}

          <Text style={styles.label}>Or pick one from a cookbook</Text>
          <View style={styles.chips}>
            {bookRecipes.map((r) => (
              <TouchableOpacity key={r.source.title} style={styles.chip} onPress={() => handlePickBook(r)} disabled={busy} accessibilityRole="button">
                <Text style={styles.chipText}>{r.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      {shown && per && (
        <View style={styles.card}>
          <TouchableOpacity style={styles.back} onPress={() => { setRecipe(null); setShowSteps(false); setTweaks({}); setEditing(null); }} accessibilityRole="button">
            <Text style={styles.backText}>‹ Pick a different recipe</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{shown.title}</Text>
          {shown.source && <Text style={styles.note}>From {shown.source.book} ({shown.source.author}, {shown.source.year})</Text>}
          <Text style={styles.macros}>Per serving: {Math.round(per.calories)} kcal</Text>
          <Text style={styles.macroLine}>{Math.round(per.protein)} g protein · {Math.round(per.carbs)} g carbs · {Math.round(per.fat)} g fat</Text>
          <Text style={styles.note}>Nutrition is an estimate.</Text>

          <Text style={styles.heading}>Ingredients</Text>
          <Text style={styles.label}>Servings this makes (changes the amounts)</Text>
          {servingsStepper}
          <Text style={styles.note}>Tap an ingredient to change how much you used.</Text>
          {shown.ingredients.map((ing, i) => (
            <View key={i}>
              <TouchableOpacity style={styles.ingredientRow} onPress={() => setEditing(editing === i ? null : i)} accessibilityRole="button" accessibilityHint="Changes how much of this you used">
                <Text style={[styles.item, tweaks[i] === 0 && styles.unused]}>• {ingredientLine(ing)}</Text>              
              </TouchableOpacity>
              {editing === i && (
                <View style={styles.row}>
                  <StepButton symbol="−" label={`Less ${ing.name}`} onPress={() => changeAmount(i, -1)} disabled={(tweaks[i] ?? 1) <= 0} />
                  <StepButton symbol="+" label={`More ${ing.name}`} onPress={() => changeAmount(i, 1)} disabled={false} />
                </View>
              )}
            </View>
          ))}

          <TouchableOpacity style={styles.stepsToggle} onPress={() => setShowSteps((open) => !open)} accessibilityRole="button" accessibilityState={{ expanded: showSteps }}>
            <Text style={styles.heading}>Steps ({shown.steps.length}) {showSteps ? '▾' : '▸'}</Text>
          </TouchableOpacity>
          {showSteps && shown.steps.map((step, i) => (
            <Text key={i} style={styles.item}>{i + 1}. {step}</Text>
          ))}

          <Text style={styles.label}>How many servings did you eat?</Text>
          <View style={styles.row}>
            <StepButton symbol="−" label="Fewer servings eaten" onPress={() => setEaten((e) => Math.max(0.5, e - 0.5))} disabled={eaten <= 0.5} />
            <Text style={styles.count}>{eaten}</Text>
            <StepButton symbol="+" label="More servings eaten" onPress={() => setEaten((e) => e + 0.5)} disabled={false} />
          </View>

          <TouchableOpacity style={styles.button} onPress={handleLog} accessibilityRole="button">
            <Text style={styles.buttonText}>
              Log {eaten} {eaten === 1 ? 'serving' : 'servings'} · {Math.round(per.calories * eaten)} kcal
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'white' },
  container: { padding: 16, gap: 12 },
  input: { borderWidth: 1, borderColor: Colors.gray, borderRadius: 8, padding: 10, fontSize: 16, minHeight: 44, backgroundColor: 'white' },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  count: { fontSize: 20, fontWeight: '600', minWidth: 24, textAlign: 'center' },
  button: { backgroundColor: Colors.scarlet, borderRadius: 8, padding: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  dimmed: { opacity: 0.4 },
  error: { color: Colors.scarlet, fontSize: 15 },
  card: { borderRadius: 12, padding: 16, gap: 6, backgroundColor: 'white' },
  title: { fontSize: 20, fontWeight: '700' },
  macros: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  macroLine: { fontSize: 15, fontVariant: ['tabular-nums'] },
  note: { fontSize: 13, color: Colors.textSecondary },
  heading: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  item: { fontSize: 15, lineHeight: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, borderColor: Colors.scarlet, borderRadius: 20, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' },
  chipText: { color: Colors.scarlet, fontSize: 15, fontWeight: '600' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: Colors.scarlet, fontSize: 16, fontWeight: '600' },
  stepsToggle: { minHeight: 44, justifyContent: 'center' },
  chipSelected: { backgroundColor: Colors.scarlet },
  chipTextSelected: { color: 'white' },
  ingredientRow: { minHeight: 44, justifyContent: 'center' },
  unused: { color: Colors.gray, textDecorationLine: 'line-through' },
  foundChip: { backgroundColor: Colors.scarletTint, borderRadius: 20, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' },
  foundChipText: { color: Colors.textPrimary, fontSize: 15 },
});