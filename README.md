# C-RAG: Contextual RAG for VS Code

**C-RAG** is a VS Code extension that provides a fully integrated RAG (Retrieval-Augmented Generation) service for semantic code search and AI-assisted development.

## Features

- 🔍 **Semantic Code Search** - Ask natural language questions about your codebase
- 🤖 **Built-in MCP Server** - Expose RAG tools to Cline, Continue, and other AI tools
- 💻 **CPU Embeddings** - Built-in `all-MiniLM-L6-v2` model, no GPU required
- ⚡ **Fast/Precise Profiles** - Choose between quick iteration or production-quality indexing
- 📊 **Output Logging** - Dedicated output channel for debugging and monitoring

## Installation

### Development

```bash
# Clone and install
cd c-rag
npm install
cd webview && npm install && npm run build
cd ..

# Compile extension
npm run compile

# Open in VS Code and press F5 to run
code .
```

### From VSIX

```bash
npm run package
code --install-extension c-rag-0.1.0.vsix
```

## Usage

1. Open a workspace in VS Code
2. Click the C-RAG icon in the activity bar (left sidebar)
3. Click "New" to index your codebase
4. Ask questions in the input box

## Configuration

### VS Code Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `c-rag.mcp.port` | `3847` | Port for MCP HTTP/SSE server |
| `c-rag.mcp.autoStart` | `true` | Auto-start MCP server on activation |
| `c-rag.embeddings.provider` | `builtin` | Embedding provider (`builtin`, `onnx`, `http`, `ollama`) |
| `c-rag.indexing.profile` | `FAST` | Indexing profile (`FAST`, `PRECISE`, `CUSTOM`) |
| `c-rag.logging.level` | `info` | Log level (`debug`, `info`, `warn`, `error`) |

### Workspace Configuration

Create `.c-rag/config.yaml` in your workspace:

```yaml
indexing:
  profile: FAST
  include:
    - "**/*.ts"
    - "**/*.py"
    - "**/*.md"
  exclude:
    - "**/node_modules/**"
    - "**/.git/**"
    - "**/dist/**"
```

## Indexing Profiles

| Profile | Best For | Indexing Speed | Search Quality |
|---------|----------|----------------|----------------|
| ⚡ **FAST** | Quick iteration, large repos | ~2 min/1K files | 85% recall |
| 🎯 **PRECISE** | Production, complex queries | ~10 min/1K files | 95% recall |

## MCP Server Integration

C-RAG exposes an MCP server on port 3847 for integration with AI tools.

### Cline Configuration

Add to your Cline MCP settings (`cline_mcp_settings.json`):

```json
{
  "mcpServers": {
    "c-rag": {
      "url": "http://localhost:3847/mcp",
      "type": "streamableHttp"
    }
  }
}
```

### Available Tools

- `search_knowledge` - Semantic search across indexed code
- `get_search_results` - Retrieve full results for a search
- `index_status` - Check indexing progress
- `rebuild_index` - Trigger re-indexing

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    C-RAG Extension                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────┐    ┌──────────────────┐    ┌─────────────┐│
│  │  Sidebar Panel  │    │   MCP Server     │    │   Output    ││
│  │  (React/Vite)   │    │  (HTTP/SSE)      │    │   Channel   ││
│  └────────┬────────┘    └────────┬─────────┘    └─────────────┘│
│           │                      │                               │
│           └──────────┬───────────┘                               │
│                      ▼                                           │
│           ┌──────────────────────┐                               │
│           │     RAG Engine       │                               │
│           │  (LanceDB + CPU)     │                               │
│           └──────────────────────┘                               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Development

### Project Structure

```
c-rag/
├── src/                    # Extension TypeScript source
│   ├── extension.ts        # Entry point
│   ├── providers/          # Webview provider
│   └── utils/              # Utilities
├── webview/                # React sidebar UI
│   ├── src/
│   │   ├── App.tsx
│   │   └── components/
│   └── dist/               # Built webview
├── out/                    # Compiled extension
├── media/                  # Icons and assets
└── models/                 # ONNX models (bundled)
```

### Commands

```bash
# Watch extension changes
npm run watch

# Watch webview changes
cd webview && npm run dev

# Full build
npm run vscode:prepublish
```

## License

MIT
