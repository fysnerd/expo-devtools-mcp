# Contributing to expo-devtools-mcp

Thanks for your interest in contributing!

## Development Setup

1. Clone the repo:
```bash
git clone https://github.com/fysnerd/expo-devtools-mcp.git
cd expo-devtools-mcp
```

2. Install dependencies:
```bash
npm install
```

3. Build the packages:
```bash
npm run build
```

## Project Structure

```
expo-devtools-mcp/
├── packages/
│   ├── mcp-server/     # MCP server (runs on computer)
│   │   └── src/
│   │       ├── index.ts    # Entry point
│   │       ├── server.ts   # MCP tools
│   │       └── client.ts   # WebSocket server
│   └── client/         # React Native client (runs in app)
│       └── src/
│           ├── index.ts
│           ├── DevToolsProvider.tsx
│           ├── types.ts
│           ├── logCapture.ts
│           └── elementRegistry.ts
├── example/            # Example Expo app
└── README.md
```

## Making Changes

1. Create a feature branch:
```bash
git checkout -b feature/my-feature
```

2. Make your changes

3. Test locally:
   - Link the MCP server: `cd packages/mcp-server && npm link`
   - Test with your Expo app

4. Submit a PR

## Code Style

- Use TypeScript
- Follow existing code patterns
- Add JSDoc comments for public APIs
- Keep it simple

## Reporting Issues

Please include:
- Expo SDK version
- Platform (iOS/Android)
- Steps to reproduce
- Error messages/logs

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
