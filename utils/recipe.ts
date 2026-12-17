import { friendlyMessage, totalOf } from '@/utils/plateEstimate';

const CHAT_URL = process.env.EXPO_PUBLIC_CHAT_URL;
const CHAT_PASSWORD = process.env.EXPO_PUBLIC_CHAT_PASSWORD;
const RECIPE_PROMPT =
`You suggest one simple recipe for a food-logging app.
Reply with JSON only, in this shape:
{"title": string, "servings": number, "ingredients": [{"name": string, "amount": number, "unit": string, "grams": number, "calories": number, "protein": number, "carbs": number, "fat": number}], "steps": [string]}
Amounts and nutrition are for the WHOLE recipe, not one serving. protein, carbs and fat are grams.
amount is a number like 0.5 or 2. unit is a short word like "cup" or "tbsp", or "" for whole items like eggs.
Pick a few of the user's ingredients that go well together in one dish a home cook would actually make; you don't have to use them all. You may add common pantry items like oil, salt and spices, and count their calories.
Keep it to 8 steps or fewer, one short sentence each. Don't mention a number of servings, people or bowls in the steps.`;

// Strict mode: the model can only reply in exactly this shape (every field required, no extras)
const NUMBER = { type: 'number' };
const RECIPE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'servings', 'ingredients', 'steps'],
  properties: {
    title: { type: 'string' },
    servings: NUMBER,
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'amount', 'unit', 'grams', 'calories', 'protein', 'carbs', 'fat'],
        properties: { name: { type: 'string' }, amount: NUMBER, unit: { type: 'string' }, grams: NUMBER, calories: NUMBER, protein: NUMBER, carbs: NUMBER, fat: NUMBER },
      },
    },
    steps: { type: 'array', items: { type: 'string' } },
  },
};

// One ingredient: how much to use, plus its nutrition for that amount
export type RecipeIngredient = { name: string; amount: number; unit: string; grams: number; calories: number; protein: number; carbs: number; fat: number };
// A whole recipe: ingredient amounts and nutrition are for ALL servings together
export type Recipe = { title: string; servings: number; ingredients: RecipeIngredient[]; steps: string[]; source?: RecipeSource };
// Where a book recipe came from, shown as a citation
export type RecipeSource = { title: string; book: string; author: string; year: number };

// Make the recipe for a different number of servings: every number grows or shrinks by the same factor
export function scaleRecipe(recipe: Recipe, newServings: number): Recipe {
  const factor = newServings / recipe.servings;
  return {
    ...recipe,
    servings: newServings,
    ingredients: recipe.ingredients.map((ing) => scaleIngredient(ing, factor)),
  };
}

// One ingredient times a factor: the amount and every nutrition number change together
export function scaleIngredient(ing: RecipeIngredient, factor: number): RecipeIngredient {
  return {
    ...ing,
    amount: ing.amount * factor,
    grams: ing.grams * factor,
    calories: ing.calories * factor,
    protein: ing.protein * factor,
    carbs: ing.carbs * factor,
    fat: ing.fat * factor,
  };
}

// Nutrition for ONE serving: add up every ingredient, then divide by the number of servings
export function perServing(recipe: Recipe) {
  const total = totalOf(recipe.ingredients);
  return {
    calories: total.calories / recipe.servings,
    protein: total.protein / recipe.servings,
    carbs: total.carbs / recipe.servings,
    fat: total.fat / recipe.servings,
  };
}

const FRACTIONS: [number, string][] = [[1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾']];

// Show an amount the way a cookbook would: 0.13 → "⅛", 1.5 → "1½"; grams and ml as whole numbers
export function formatAmount(amount: number, unit: string): string {
  if (unit === 'g' || unit === 'ml') return String(Math.round(amount));
  const whole = Math.floor(amount);
  const rest = amount - whole;
  if (whole > 0 && rest < 0.04) return String(whole);
  if (rest > 0.96) return String(whole + 1);
  const match = FRACTIONS.find(([value]) => Math.abs(rest - value) < 0.04);
  if (!match) return String(Number(amount.toFixed(2)));
  return whole === 0 ? match[1] : `${whole}${match[1]}`;
}

// The model's JSON can come back in any shape (types are erased), so check an ingredient before doing math with it
function isGoodIngredient(ing: RecipeIngredient): boolean {
  const numbers = [ing.amount, ing.grams, ing.calories, ing.protein, ing.carbs, ing.fat];
  return typeof ing.name === 'string' && ing.name !== '' && numbers.every(Number.isFinite);
}

// Ask the model for one recipe, then make sure it's for the number of servings the user picked
export async function suggestRecipe(ingredients: string, servings: number, meal = 'Any'): Promise<Recipe> {
  const mealLine = meal === 'Any' ? '' : ` It's for ${meal.toLowerCase()}.`;
  const auth = 'Basic ' + btoa(`gail:${CHAT_PASSWORD}`);
  const res = await fetch(`${CHAT_URL}/api/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify({
      model: 'gpt-4.1',
      response_format: { type: 'json_schema', json_schema: { name: 'recipe', strict: true, schema: RECIPE_SCHEMA } },
      messages: [
        { role: 'system', content: RECIPE_PROMPT },
        { role: 'user', content: `Ingredients I have: ${ingredients.trim()}. Make it for ${servings} servings.${mealLine}` },
      ],
    }),
  }).catch(() => { throw new Error("Can't reach the recipe service. Check your internet connection."); });
  if (!res.ok) throw new Error(friendlyMessage(res.status, await res.text()));
  const data = await res.json();
  try {
    const recipe: Recipe = JSON.parse(data.choices[0].message.content);
    if (!recipe.servings) throw new Error('No servings in the reply');
    if (!Array.isArray(recipe.ingredients) || !recipe.ingredients.every(isGoodIngredient)) {
      console.warn('Recipe reply had a broken ingredient:', data.choices[0].message.content); // shows in the Expo terminal
      throw new Error('Broken ingredient in the reply');
    }
    return scaleRecipe(recipe, servings);
  } catch {
    throw new Error("Couldn't read the recipe. Try again.");
  }
}

const FRIDGE_PROMPT =
`You list the cooking ingredients you can see in a photo of a fridge, pantry or counter, for a recipe app.
Reply with JSON only, in this shape: {"ingredients": [string]}
Use short everyday names like "eggs", "spinach" or "cheddar cheese". Leave out drinks and anything you can't identify.
If you can't see any food, reply {"ingredients": []}.`;

// Look at a photo of a fridge or pantry and list the ingredients the model can see
export async function listIngredients(base64: string): Promise<string[]> {
  const auth = 'Basic ' + btoa(`gail:${CHAT_PASSWORD}`);
  const res = await fetch(`${CHAT_URL}/api/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify({
      model: 'gpt-4.1',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: FRIDGE_PROMPT },
        { role: 'user', content: [
          { type: 'text', text: 'What ingredients can you see?' },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
        ] },
      ],
    }),
  }).catch(() => { throw new Error("Can't reach the recipe service. Check your internet connection."); });
  if (!res.ok) throw new Error(friendlyMessage(res.status, await res.text()));
  const data = await res.json();
  try {
    const list = JSON.parse(data.choices[0].message.content).ingredients;
    if (!Array.isArray(list)) throw new Error('No ingredients list in the reply');
    return list;
  } catch {
    throw new Error("Couldn't read the photo. Try again.");
  }
}