import { useEntries } from '@/context/EntriesContext';
import { lookupBarcode, type FoodInfo } from '@/utils/openFoodFacts';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState<string | null>(null);
  const [food, setFood] = useState<FoodInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const { addEntry } = useEntries();
  const [added, setAdded] = useState(false);
  const [servings, setServings] = useState(1);
  const [zoom, setZoom] = useState(0);
  const startZoom = useRef(0);

  const pinch = usePinchGesture({
      runOnJS: true,
      onActivate: () => { startZoom.current = zoom; },
      onUpdate: (e) => {
          const next = startZoom.current + (e.scale - 1) * 0.3;
          setZoom(Math.min(1, Math.max(0, next)));
      },
  });

  async function handleScan(data: string) {
    setCode(data);
    setLoading(true);
    const result = await lookupBarcode(data).catch(() => null);
    setFood(result);
    setLoading(false);
  }

  function handleAdd() {
    if (!food) return;
    const label = servings === 1 ? food.name : `${food.name} (x${servings})`;
    const times = (n: number) => Math.round(n * servings);
    addEntry(
        label,
        times(food.calories),
        times(food.protein),
        times(food.carbs),
        times(food.fat),
    );    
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
      <GestureDetector gesture={pinch}>
        <CameraView
          style={{ flex: 1 }}
          zoom={zoom}
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
          onBarcodeScanned={code ? undefined : ({ data }) => handleScan(data)}      
        />
      </GestureDetector>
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
              <View style={styles.row}>
                <Button title="−" onPress={() => setServings((s) => Math.max(0.5, s - 0.5))} disabled={added} />
                  <Text>{servings} {servings === 1 ? 'serving' : 'servings'}</Text>
                <Button title="+" onPress={() => setServings((s) => s + 0.5)} disabled={added} />
              </View>
              <Button
                title={added ? 'Added ✓' : 'Add to today'}
                onPress={handleAdd}
                disabled={added}
              />
            </>
          ) : (
            <Text>Not found in Open Food Facts ({code})</Text>
          )}
          <Button title="Scan again" onPress={() => { setCode(null); setFood(null); setAdded(false); setServings(1); }} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  result: { padding: 16, gap: 8, alignItems: 'center', backgroundColor: 'white' },
  code: { fontSize: 18, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});