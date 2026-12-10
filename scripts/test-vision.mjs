import { readFileSync } from 'node:fs';

process.loadEnvFile('.env.local');
const CHAT_URL = process.env.EXPO_PUBLIC_CHAT_URL;
const PASSWORD = process.env.EXPO_PUBLIC_CHAT_PASSWORD;

const imagePath = process.argv[2];
if (!imagePath) throw new Error('Usage: node scripts/test-vision.mjs <image.jpg>');
const base64 = readFileSync(imagePath).toString('base64');
console.log(`image: ${imagePath}, ${Math.round(base64.length / 1024)} KB as base64`);

const auth = 'Basic ' + Buffer.from(`gail:${PASSWORD}`).toString('base64');
const prompt = 'Estimate the calories in this meal for a nutrition app. List each food you see with a rough portion and calories, then the total calories and grams of protein, carbs and fat. If you see more than one plate, say how many and give the numbers for ONE plate. These are estimates.';

const res = await fetch(`${CHAT_URL}/api/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: auth },
  body: JSON.stringify({
    model: 'gpt-4.1',
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
      ],
    }],
  }),
});
console.log('status:', res.status);
if (!res.ok) {
  console.log(await res.text());
  process.exit(1);
}
const data = await res.json();
console.log(data.choices?.[0]?.message?.content ?? data);