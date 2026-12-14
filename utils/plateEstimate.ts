const CHAT_URL = process.env.EXPO_PUBLIC_CHAT_URL;
const CHAT_PASSWORD = process.env.EXPO_PUBLIC_CHAT_PASSWORD;

export type PlateFood = { name: string; portion: string; grams: number; calories: number; protein: number; carbs: number; fat: number };
// Any food-like thing with these four numbers (a plate food, a recipe ingredient, ...)
export type Macros = { calories: number; protein: number; carbs: number; fat: number };
export type PlateEstimate = { dish: string; plates: number; foods: PlateFood[] };

const PLATE_PROMPT = 
`You estimate nutrition from a meal photo for a food-logging app.
Reply with JSON only, in this shape:
{"dish": string, "plates": number, "foods": [{"name": string, "portion": string, "grams": number, "calories": number, "protein": number, "carbs": number, "fat": number}]}
protein, carbs and fat are grams. Use whole numbers.
dish is a short name for the meal, 2 to 5 words, like "Chicken stir-fry". grams is each food's estimated weight.
If there is more than one plate, list the foods for ONE plate. Include drinks you can see.
Count butter or oil when the dish is usually cooked with it.
If the user describes the meal, trust their description over what you see.`;

export function friendlyMessage(status: number, body: string): string {
  if (status === 401) return 'The app could not sign in to the estimate service.';
  if (status === 413) return 'That photo is too large. Try taking it again.';
  if (status === 400 && body.includes('content_filter')) return 'This photo could not be analyzed. Try a different photo.';
  if (status >= 500) return 'The estimate service is having trouble. Try again in a minute.';
  return `Something went wrong (error ${status}). Try again.`;
}

export async function estimatePlate(base64: string, description: string): Promise<PlateEstimate> {
  const auth = 'Basic ' + btoa(`gail:${CHAT_PASSWORD}`);
  const note = description.trim() ? `The user says this is: ${description.trim()}` : 'The user gave no description.';
  const res = await fetch(`${CHAT_URL}/api/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify({
      model: 'gpt-4.1',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PLATE_PROMPT },
        { role: 'user', content: [
          { type: 'text', text: note },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
        ] },
      ],
    }),
  }).catch(() => { throw new Error("Can't reach the estimate service. Check your internet connection."); });
  if (!res.ok) throw new Error(friendlyMessage(res.status, await res.text()));
  const data = await res.json();
  try {
    return JSON.parse(data.choices[0].message.content);
  } catch {
    throw new Error("Couldn't read the estimate. Try again.");
  }
}

export function totalOf(foods: Macros[]) {
  return foods.reduce(
    (sum, f) => ({ calories: sum.calories + f.calories, protein: sum.protein + f.protein, carbs: sum.carbs + f.carbs, fat: sum.fat + f.fat }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}