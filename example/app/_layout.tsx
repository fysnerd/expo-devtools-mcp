/**
 * Example root layout with DevToolsProvider
 *
 * This shows the minimal setup needed to enable expo-devtools-mcp
 * in your Expo Router app.
 */

import { Stack } from 'expo-router';
import { DevToolsProvider } from 'expo-devtools-client';

export default function RootLayout() {
  return (
    <DevToolsProvider
      // For physical devices, set your computer's IP address:
      // host="192.168.1.100"
      port={19876}
    >
      <Stack>
        <Stack.Screen name="index" options={{ title: 'Home' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      </Stack>
    </DevToolsProvider>
  );
}
