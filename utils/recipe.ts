import { friendlyMessage, totalOf } from '@/utils/plateEstimate';

const CHAT_URL = process.env.EXPO_PUBLIC_CHAT_URL;
const CHAT_PASSWORD = process.env.EXPO_PUBLIC_CHAT_PASSWORD;
const RECIPE_PROMPT =
`You suggest one simple recipe for a food-logging app.
Reply with JSON only, in this shape:
{"title": string, "servings": number, "ingredients": [{"name": string, "amount": number, "unit": string, "grams": number, "calories": number, "protein": number, "carbs": number, "fat": number}], "steps": [string]}
Amounts and nutrition are for the WHOLE recipe, not one serving. protein, carbs and fat are grams.
amount is a number like 0.5 or 2. unit is a short word like "cup" or "tbsp", or "" for whole items like eggs.
Use mostly the ingredients the user has. You may add common pantry items like oil, salt and spices, and count their calories.
Keep it to 8 steps or fewer, one short sentence each. Don't mention a number of servings, people or bowls in the steps.`;

// One ingredient: how much to use, plus its nutrition for that amount
export type RecipeIngredient = { name: string; amount: number; unit: string; grams: number; calories: number; protein: number; carbs: number; fat: number };
// A whole recipe: ingredient amounts and nutrition are for ALL servings together
export type Recipe = { title: string; servings: number; ingredients: RecipeIngredient[]; steps: string[] };

// Make the recipe for a different number of servings: every number grows or shrinks by the same factor
export function scaleRecipe(recipe: Recipe, newServings: number): Recipe {
  const factor = newServings / recipe.servings;
  return {
    ...recipe,
    servings: newServings,
    ingredients: recipe.ingredients.map((ing) => ({
      ...ing,
      amount: ing.amount * factor,
      grams: ing.grams * factor,
      calories: ing.calories * factor,
      protein: ing.protein * factor,
      carbs: ing.carbs * factor,
      fat: ing.fat * factor,
    })),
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

// Ask the model for one recipe, then make sure it's for the number of servings the user picked
export async function suggestRecipe(ingredients: string, servings: number): Promise<Recipe> {
  const auth = 'Basic ' + btoa(`gail:${CHAT_PASSWORD}`);
  const res = await fetch(`${CHAT_URL}/api/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify({
      model: 'gpt-4.1',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: RECIPE_PROMPT },
        { role: 'user', content: `Ingredients I have: ${ingredients.trim()}. Make it for ${servings} servings.` },
      ],
    }),
  }).catch(() => { throw new Error("Can't reach the recipe service. Check your internet connection."); });
  if (!res.ok) throw new Error(friendlyMessage(res.status, await res.text()));
  const data = await res.json();
  try {
    const recipe: Recipe = JSON.parse(data.choices[0].message.content);
    if (!recipe.servings) throw new Error('No servings in the reply');
    return scaleRecipe(recipe, servings);
  } catch {
    throw new Error("Couldn't read the recipe. Try again.");
  }
}