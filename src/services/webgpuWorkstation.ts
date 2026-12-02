import { CreateMLCEngine, MLCEngine } from '@mlc-ai/web-llm';
import { ChatMessageInput } from './workstationTypes';

let activeEngine: MLCEngine | null = null;
let loadedModelId: string | null = null;

export function isWebGPUSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return 'gpu' in navigator;
}

export async function loadBrowserWorkstationModel(
  webllmModelId: string,
  onProgress: (progress: number, text: string) => void,
): Promise<void> {
  if (!isWebGPUSupported()) {
    throw new Error(
      'WebGPU is not available in this browser. Connect an Ollama/vLLM workstation or use Chrome/Edge with WebGPU enabled.',
    );
  }

  if (activeEngine && loadedModelId === webllmModelId) {
    onProgress(100, 'Model ready on WebGPU');
    return;
  }

  if (activeEngine) {
    await activeEngine.unload();
    activeEngine = null;
    loadedModelId = null;
  }

  const engine = await CreateMLCEngine(webllmModelId, {
    initProgressCallback: (report) => {
      const pct = Math.round((report.progress || 0) * 100);
      onProgress(pct, report.text || 'Initializing WebGPU model...');
    },
  });

  activeEngine = engine;
  loadedModelId = webllmModelId;
  onProgress(100, 'Model ready on WebGPU');
}

export async function unloadBrowserWorkstationModel(): Promise<void> {
  if (activeEngine) {
    await activeEngine.unload();
    activeEngine = null;
    loadedModelId = null;
  }
}

export async function generateBrowserWorkstationReply(
  webllmModelId: string,
  systemInstruction: string,
  messages: ChatMessageInput[],
  onProgress?: (progress: number, text: string) => void,
): Promise<string> {
  if (!activeEngine || loadedModelId !== webllmModelId) {
    await loadBrowserWorkstationModel(
      webllmModelId,
      onProgress || (() => undefined),
    );
  }

  if (!activeEngine) {
    throw new Error('Browser GPU engine failed to initialize.');
  }

  const completion = await activeEngine.chat.completions.create({
    messages: [
      { role: 'system', content: systemInstruction },
      ...messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ],
    temperature: 0.2,
    max_tokens: 1024,
  });

  const content = completion.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('Browser GPU model returned an empty response.');
  }
  return content;
}
