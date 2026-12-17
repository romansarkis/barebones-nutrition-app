import { LabeledInput } from '@/components/LabeledInput';
import { StepButton } from '@/components/StepButton';
import { Colors } from '@/constants/theme';
import { useEntries } from '@/context/EntriesContext';
import { lookupBarcode, type FoodInfo } from '@/utils/openFoodFacts';
import { estimatePlate, totalOf, type PlateEstimate } from '@/utils/plateEstimate';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat, type ImageResult } from 'expo-image-manipulator';
import { useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Button, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

// The four corners of the barcode aim box: each one is a short L made from two borders
const CORNERS = [
  { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 12 },
  { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 12 },
  { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 12 },
  { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 12 },
];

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
  const [mode, setMode] = useState<'barcode' | 'plate'>('barcode');
  const cameraRef = useRef<CameraView>(null);
  const [photo, setPhoto] = useState<ImageResult | null>(null);
  const [taking, setTaking] = useState(false);
  const [description, setDescription] = useState('');
  const [estimate, setEstimate] = useState<PlateEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [banner] = useState(() => new Animated.Value(0));
  const [sweep] = useState(() => new Animated.Value(0)); // 0 = scan line at the bottom, 1 = at the top

  const pinch = usePinchGesture({
      runOnJS: true,
      onActivate: () => { startZoom.current = zoom; },
      onUpdate: (e) => {
          const next = startZoom.current + (e.scale - 1) * 0.3;
          setZoom(Math.min(1, Math.max(0, next)));
      },
  });

  // Scan line moves up the frozen frame once; skipped if the iPhone's Reduce Motion setting is on
  async function sweepUp() {
    sweep.setValue(0);
    if (await AccessibilityInfo.isReduceMotionEnabled()) return;
    Animated.timing(sweep, { toValue: 1, duration: 700, useNativeDriver: false }).start();
  }

  async function handleScan(data: string) {
    setCode(data);
    setLoading(true);
    cameraRef.current?.pausePreview(); // freeze the frame the barcode was found in
    sweepUp();
    const [result] = await Promise.all([
      lookupBarcode(data).catch(() => null),
      new Promise((done) => setTimeout(done, 700)), // keep "Looking it up…" up for at least 0.7 s so it doesn't flicker
    ]);
    setFood(result);
    setLoading(false);
  }

  async function takePhoto() {
    setTaking(true);
    setError(null);
      try {
          const shot = await cameraRef.current?.takePictureAsync();
          if (!shot) return;
          const image = await ImageManipulator.manipulate(shot.uri).resize({ width: 1024 }).renderAsync();
          const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
          setPhoto(small);
      } catch (err) {
          console.log('Photo failed:', err);
      } finally {
          setTaking(false);
      }
  }

  async function handleEstimate() {
    if (!photo?.base64) return;
    setEstimating(true);
    setError(null);
    try {
      const result = await estimatePlate(photo.base64, description);
      setEstimate(result);
      setName(result.dish || description.trim());
      setAdded(false);
      setServings(1);
    } catch (err) {
      console.log('Estimate failed:', err);
      const message = err instanceof Error ? err.message : 'Something went wrong. Try again.';
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      setEstimating(false);
    }
  }

  function switchMode(next: 'barcode' | 'plate') {
    setMode(next);
    cameraRef.current?.resumePreview(); // unfreeze the camera if a barcode froze it
    setCode(null);
    setFood(null);
    setPhoto(null);
    setEstimate(null);
    setAdded(false);
    setServings(1);
  }

  function showAdded() {
    setAdded(true);
    AccessibilityInfo.announceForAccessibility("Added to today's log");
    Animated.sequence([
      Animated.timing(banner, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.delay(1500),
      Animated.timing(banner, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => setAdded(false));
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
    showAdded();
  }

  function handleAddPlate() {
    if (!estimate) return;
    const total = totalOf(estimate.foods);
    const base = name.trim() || estimate.foods.map((f) => f.name).join(', ');
    const label = servings === 1 ? base : `${base} (x${servings})`;
    const times = (n: number) => Math.round(n * servings);
    addEntry(label, times(total.calories), times(total.protein), times(total.carbs), times(total.fat));
    showAdded();
  }

  const total = totalOf(estimate?.foods ?? []);
  // What the label at the top of the camera says
  const hint =
    mode === 'plate' ? (photo ? '' : 'Fit your whole plate in the frame')
    : code ? 'Barcode found' : 'Point the camera at a food barcode';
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
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={{ flex: 1 }}>
          <GestureDetector gesture={pinch}>
            <CameraView
              ref={cameraRef}
              style={{ flex: 1 }}
              zoom={zoom}
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
              onBarcodeScanned={mode === 'barcode' && !code ? ({ data }) => handleScan(data) : undefined}
            />
          </GestureDetector>
          {(loading || estimating) && (
            <View style={styles.dim} pointerEvents="none">
              {estimating && <ActivityIndicator size="large" color="white" />}
              {loading && (
                <Animated.View style={[styles.sweep, {
                  top: sweep.interpolate({ inputRange: [0, 1], outputRange: ['100%', '0%'] }),
                  opacity: sweep.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 1, 1, 0] }),
                }]} />
              )}
              <Text style={styles.dimText}>{loading ? 'Looking it up…' : 'Analyzing your plate…'}</Text>
            </View>
          )}
          <View style={styles.overlay} pointerEvents="none">
            {hint !== '' && <Text style={styles.hint}>{hint}</Text>}
            {mode === 'barcode' && (
              <View style={styles.aim}>
                {CORNERS.map((corner, i) => (
                  <View key={i} style={[styles.corner, corner, code !== null && styles.cornerLocked]} />
                ))}
              </View>
            )}
          </View>
        </View>
        <View style={styles.modeRow}>
          <Button title="Barcode" onPress={() => switchMode('barcode')} disabled={mode === 'barcode'} />
          <Button title="Plate" onPress={() => switchMode('plate')} disabled={mode === 'plate'} />
        </View>
        {mode === 'plate' && (
          <ScrollView style={styles.resultScroll} contentContainerStyle={styles.result} keyboardShouldPersistTaps="handled">
            {photo ? (
              <>
                <Image source={{ uri: photo.uri }} style={styles.thumb} />
                {/* image dimensions and file size debug line */}
                {/* <Text>{photo.width} × {photo.height}, {Math.round((photo.base64?.length ?? 0) / 1024)} KB as base64</Text> */}
                <LabeledInput
                  label="What is it? (optional)"
                  containerStyle={styles.field}
                  style={styles.input}
                  placeholder="e.g. salmon, mashed potatoes, broccolini"
                  value={description}
                  onChangeText={setDescription}
                  returnKeyType="done"
                />
                <Button title={estimating ? 'Estimating…' : 'Estimate'} onPress={handleEstimate} disabled={estimating} />
                {error && <Text style={styles.error}>{error}</Text>}
                {estimate && (
                  <>
                    {estimate.foods.map((f, i) => (
                      <View key={i}>
                        <Text>{f.name}, about {f.grams} g ({f.portion})</Text>
                        <Text>{f.calories} kcal · {f.protein} g protein · {f.carbs} g carbs · {f.fat} g fat</Text>
                      </View>
                    ))}
                    <Text style={styles.code}>Estimated total: {total.calories} kcal</Text>
                    <Text>{total.protein} g protein · {total.carbs} g carbs · {total.fat} g fat</Text>
                    <LabeledInput
                      label="Log as"
                      containerStyle={styles.field}
                      style={styles.input}
                      placeholder="Name for your log"
                      value={name}
                      onChangeText={setName}
                      editable={!added}
                    />
                    <View style={styles.row}>
                      <StepButton symbol="−" label="Fewer plates" onPress={() => setServings((s) => Math.max(0.5, s - 0.5))} disabled={added} />
                      <Text>{servings} {servings === 1 ? 'plate' : 'plates'}</Text>
                      <StepButton symbol="+" label="More plates" onPress={() => setServings((s) => s + 0.5)} disabled={added} />
                    </View>
                    <Button title={added ? 'Added ✓' : 'Add to today'} onPress={handleAddPlate} disabled={added} />
                  </>
                )}
                <Button title="Retake" onPress={() => { setPhoto(null); setEstimate(null); setAdded(false); setServings(1); setDescription(''); }} />              
              </>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Take photo" style={[styles.shutter, taking && styles.dimmed]} onPress={takePhoto} disabled={taking} />
            )}
          </ScrollView>
        )}
        {mode === 'barcode' && code && !loading && (
          <View style={styles.result}>
            {food ? (
              <>
                <Text style={styles.code}>{food.name}</Text>
                <Text>
                  Per {food.servingSize}: {food.calories} kcal · {food.protein} g protein · {food.carbs} g carbs · {food.fat} g fat
                </Text>
                <View style={styles.row}>
                  <StepButton symbol="−" label="Fewer servings" onPress={() => setServings((s) => Math.max(0.5, s - 0.5))} disabled={added} />
                    <Text>{servings} {servings === 1 ? 'serving' : 'servings'}</Text>
                  <StepButton symbol="+" label="More servings" onPress={() => setServings((s) => s + 0.5)} disabled={added} />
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
            <Button title="Scan again" onPress={() => { cameraRef.current?.resumePreview(); setCode(null); setFood(null); setAdded(false); setServings(1); }} />
          </View>
        )}
        <Animated.View
          pointerEvents="none"
          style={[styles.banner, { opacity: banner, transform: [{ translateY: banner.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }]}
        >
          <Text style={styles.bannerText}>{"Added to today's log ✓"}</Text>
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  result: { padding: 16, gap: 8, alignItems: 'center', backgroundColor: 'white' },
  code: { fontSize: 18, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modeRow: { flexDirection: 'row', justifyContent: 'center', gap: 24, backgroundColor: 'white' },
  shutter: { width: 64, height: 64, borderRadius: 32, borderWidth: 4, borderColor: Colors.scarlet, backgroundColor: 'white' },
  thumb: { width: 120, height: 160, borderRadius: 8 },
  dimmed: { opacity: 0.4 },
  input: { alignSelf: 'stretch', borderWidth: 1, borderColor: Colors.grayLight, borderRadius: 8, padding: 10 },
  banner: { position: 'absolute', top: 8, left: 16, right: 16, padding: 12, borderRadius: 12, backgroundColor: Colors.textPrimary, alignItems: 'center' },
  bannerText: { color: 'white', fontSize: 16, fontWeight: '600' },
  resultScroll: { flexGrow: 0, maxHeight: '65%', backgroundColor: 'white' },
  error: { color: Colors.scarlet, textAlign: 'center' },
  field: { alignSelf: 'stretch' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  hint: { position: 'absolute', top: 16, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.6)', color: 'white', fontSize: 15, fontWeight: '600' },
  aim: { width: 260, height: 150 },
  corner: { position: 'absolute', width: 32, height: 32, borderColor: 'white' },
  cornerLocked: { borderColor: Colors.scarlet },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', gap: 12 },
  sweep: { position: 'absolute', left: 0, right: 0, height: 3, backgroundColor: 'white', shadowColor: 'white', shadowOpacity: 0.9, shadowRadius: 8 },
  dimText: { color: 'white', fontSize: 16, fontWeight: '600' },
});