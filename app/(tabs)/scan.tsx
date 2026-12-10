import { useEntries } from '@/context/EntriesContext';
import { lookupBarcode, type FoodInfo } from '@/utils/openFoodFacts';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState<string | null>(null);
  const [food, setFood] = useState<FoodInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const { addEntry } = useEntries();
  const [added, setAdded] = useState(false);

  async function handleScan(data: string) {
    setCode(data);
    setLoading(true);
    const result = await lookupBarcode(data).catch(() => null);
    setFood(result);
    setLoading(false);
  }

  function handleAdd() {
    if (!food) return;
    addEntry(food.name, food.calories, food.protein, food.carbs, food.fat);
    setAdded(true);
  }

  if (!permission) return null;

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center}>
      <Text>We need your camera to scan food barcodes.</Text>
      <Button title="Allow camera" onPress={requestPermission} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <CameraView
        style={{ flex: 1 }}
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={code ? undefined : ({ data }) => handleScan(data)}      
      />
      {code && (
        <View style={styles.result}>
                    {loading ? (
            <Text>Looking up {code}…</Text>
          ) : food ? (
            <>
              <Text style={styles.code}>{food.name}</Text>
              <Text>
                Per {food.servingSize}: {food.calories} kcal · {food.protein} g protein · {food.carbs} g carbs · {food.fat} g fat
              </Text>
              <Button
                title={added ? 'Added ✓' : 'Add to today'}
                onPress={handleAdd}
                disabled={added}
              />
            </>
          ) : (
            <Text>Not found in Open Food Facts ({code})</Text>
          )}
          <Button title="Scan again" onPress={() => { setCode(null); setFood(null); setAdded(false); }} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  result: { padding: 16, gap: 8, alignItems: 'center', backgroundColor: 'white' },
  code: { fontSize: 18, fontWeight: '600' },
});