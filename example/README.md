# Example Expo App with DevTools

This is a minimal example showing how to integrate `expo-devtools-client` into your Expo app.

## Setup

```bash
# Create a new Expo app
npx create-expo-app my-app
cd my-app

# Install dependencies
npx expo install expo-devtools-client expo-file-system react-native-view-shot

# Copy the example _layout.tsx to your app directory
```

## Usage

1. Wrap your root layout with `DevToolsProvider`:

```tsx
// app/_layout.tsx
import { Stack } from 'expo-router';
import { DevToolsProvider } from 'expo-devtools-client';

export default function RootLayout() {
  return (
    <DevToolsProvider
      host="YOUR_COMPUTER_IP"  // e.g., "192.168.1.100"
      port={19876}
    >
      <Stack />
    </DevToolsProvider>
  );
}
```

2. Start the MCP server (in Claude Code config or via npx)

3. Run your Expo app:
```bash
npx expo start
```

4. Open Claude Code and use commands like:
- "take a screenshot"
- "show me the logs"
- "navigate to /settings"
