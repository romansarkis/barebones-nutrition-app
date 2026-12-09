import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ScanScreen() {
    const [permission, requestPermission] = useCameraPermissions();
    const [code, setCode] = useState<string | null>(null);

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
        onBarcodeScanned={code ? undefined : ({ data }) => setCode(data)}
      />
      {code && (
        <View style={styles.result}>
          <Text style={styles.code}>Barcode: {code}</Text>
          <Button title="Scan again" onPress={() => setCode(null)} />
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