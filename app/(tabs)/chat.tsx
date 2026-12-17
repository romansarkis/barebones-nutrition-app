import { KeyboardAvoidingView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

const CHAT_URL = process.env.EXPO_PUBLIC_CHAT_URL;
const CHAT_PASSWORD = process.env.EXPO_PUBLIC_CHAT_PASSWORD;

export default function ChatScreen() {
  if (!CHAT_URL || !CHAT_PASSWORD) {
    return <Text>{"Chat isn't set up: check .env.local and restart Expo."}</Text>;
  }

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            <WebView
                source={{ uri: CHAT_URL }}
                basicAuthCredential={{ username: 'gail', password: CHAT_PASSWORD }}
                bounces={false}
                scrollEnabled={false}
            />
        </KeyboardAvoidingView>
    </SafeAreaView>
  );
}