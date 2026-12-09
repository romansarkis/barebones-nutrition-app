const USER_AGENT = 'GAILNutritionApp/0.1 (sarkis.19@osu.edu)';

export type FoodInfo = {
  name: string;
  servingSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export async function lookupBarcode(code: string): Promise<FoodInfo | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,serving_size,nutriments`;
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) return null;
  const data = await res.json();
  if (data.status !== 1) return null;

  const n = data.product.nutriments ?? {};
  const per = n['energy-kcal_serving'] !== undefined ? '_serving' : '_100g';
  return {
    name: data.product.product_name || 'Unknown product',
    servingSize: per === '_serving' ? (data.product.serving_size ?? '1 serving') : '100 g',
    calories: Math.round(n[`energy-kcal${per}`] ?? 0),
    protein: Math.round(n[`proteins${per}`] ?? 0),
    carbs: Math.round(n[`carbohydrates${per}`] ?? 0),
    fat: Math.round(n[`fat${per}`] ?? 0),
  };
}