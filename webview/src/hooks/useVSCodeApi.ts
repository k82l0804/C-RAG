/**
 * Hook to access the VS Code webview API
 */

interface VSCodeApi {
    postMessage(message: any): void;
    getState(): any;
    setState(state: any): void;
}

declare function acquireVsCodeApi(): VSCodeApi;

let vscodeApi: VSCodeApi | null = null;

export function useVSCodeApi(): VSCodeApi {
    if (!vscodeApi) {
        try {
            vscodeApi = acquireVsCodeApi();
        } catch {
            // Fallback for development outside VS Code
            vscodeApi = {
                postMessage: (message) => {
                    console.log('[DEV] postMessage:', message);
                },
                getState: () => ({}),
                setState: (state) => {
                    console.log('[DEV] setState:', state);
                }
            };
        }
    }
    return vscodeApi;
}
