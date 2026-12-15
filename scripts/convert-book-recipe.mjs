import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const title = process.argv[2];
if (!title) throw new Error('Usage: node scripts/test-book-recipe.mjs "<recipe title>"');

// Read the book; Windows files can end lines with \r\n, so make them all \n
const book = readFileSync('../recipe-books/made-over-dishes.txt', 'utf8').replaceAll('\r\n', '\n');

// The title sits on its own line; the recipe runs until the next double blank line
const start = book.indexOf('\n' + title + '\n');
if (start === -1) throw new Error(`No recipe titled "${title}"`);
const recipeText = book.slice(start + title.length + 2).split('\n\n\n')[0].trim();
console.log(recipeText);

const BOOK_PROMPT =
`You turn a recipe from an 1898 cookbook into a modern recipe for a food-logging app.
Reply with JSON only, in this shape:
{"title": string, "servings": number, "ingredients": [{"name": string, "book": string, "amount": number, "unit": string, "grams": number, "calories": number, "protein": number, "carbs": number, "fat": number}], "steps": [string]}
Keep the same dish. "book" quotes the book's own words for that ingredient's amount (like "one tablespoonful"), or "" if the book gives none.
Convert the book's amounts exactly; only estimate amounts the book leaves out. Old measures: a gill is 1/2 cup, a saltspoonful is 1/4 tsp, a pint is 2 cups, a quart is 4 cups.
The book never says how many it serves, so pick a sensible number for the amounts it gives. Leftover cooked meat or vegetables count as ingredients.
Amounts and nutrition are for the WHOLE recipe, not one serving. protein, carbs and fat are grams. Use modern US measures.
amount is a number like 0.5 or 2. unit is a short word like "cup" or "tbsp", or "" for whole items like eggs.
Give oven temperatures in °F instead of "quick" or "moderate" oven. Leave out optional extras.
Keep it to 8 steps or fewer, one short sentence each. Don't mention a number of servings, people or bowls in the steps.`;

process.loadEnvFile('.env.local');
const CHAT_URL = process.env.EXPO_PUBLIC_CHAT_URL;
const PASSWORD = process.env.EXPO_PUBLIC_CHAT_PASSWORD;
const auth = 'Basic ' + Buffer.from(`gail:${PASSWORD}`).toString('base64');

const res = await fetch(`${CHAT_URL}/api/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: auth },
  body: JSON.stringify({
    model: 'gpt-4.1',
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: BOOK_PROMPT },
      { role: 'user', content: `${title}\n\n${recipeText}` },
    ],
  }),
});

console.log('\nstatus:', res.status);
if (!res.ok) {
  console.log(await res.text());
  process.exit(1);
}
const data = await res.json();
const recipe = JSON.parse(data.choices[0].message.content);
console.log(JSON.stringify(recipe, null, 2));
const kcal = recipe.ingredients.reduce((sum, ing) => sum + ing.calories, 0);
console.log(`${recipe.servings} servings, about ${Math.round(kcal / recipe.servings)} kcal each`);

// Save it for the app: add it to the list, replacing an older version of the same recipe
const OUT = 'data/book-recipes.json';
const saved = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const entry = { ...recipe, source: { title, book: 'Made-Over Dishes', author: 'S. T. Rorer', year: 1898 } };
const list = [...saved.filter((r) => r.source.title !== title), entry];
mkdirSync('data', { recursive: true });
writeFileSync(OUT, JSON.stringify(list, null, 2) + '\n');
console.log(`saved to ${OUT} (${list.length} recipes)`);