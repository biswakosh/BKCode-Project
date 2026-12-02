import {
  Conversation,
  ModelOption,
  Project,
  ProviderOption,
  RepositoryOption,
  SuggestedPromptItem,
  WorkspaceOption,
} from '../types/chat';

export const OPEN_SOURCE_PROVIDERS: ProviderOption[] = [
  { id: 'auto', label: 'Auto', hint: 'Ollama first, then cloud free tiers' },
  { id: 'ollama', label: 'Ollama', hint: 'Local open-weight runner' },
  { id: 'openrouter', label: 'OpenRouter', hint: 'Free :free cloud endpoints' },
  { id: 'groq', label: 'Groq', hint: 'Fast open-weight inference' },
  { id: 'huggingface', label: 'Hugging Face', hint: 'HF Inference Router' },
  { id: 'custom', label: 'LM Studio / vLLM', hint: 'Custom OpenAI-compatible URL' },
];

export const MODEL_OPTIONS: ModelOption[] = [
  // Built-in Browser GPU Workstation (WebGPU via WebLLM — zero API key, zero server RAM)
  {
    id: 'ws-browser-qwen-1.5b',
    label: 'Qwen 2.5 Coder 1.5B (GPU)',
    description: 'Runs locally in your browser GPU via WebGPU',
    category: 'workstation-browser',
    isOpenSource: true,
    paramsLabel: '1.5B · WebGPU',
    webllmModelId: 'Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC',
  },
  {
    id: 'ws-browser-qwen-3b',
    label: 'Qwen 2.5 Coder 3B (GPU)',
    description: 'Runs locally in your browser GPU via WebGPU',
    category: 'workstation-browser',
    isOpenSource: true,
    paramsLabel: '3B · WebGPU',
    webllmModelId: 'Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC',
  },
  {
    id: 'ws-browser-deepseek-1.5b',
    label: 'DeepSeek R1 1.5B (GPU)',
    description: 'Runs locally in your browser GPU via WebGPU',
    category: 'workstation-browser',
    isOpenSource: true,
    paramsLabel: '1.5B · WebGPU',
    webllmModelId: 'DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC',
  },
  {
    id: 'ws-browser-llama-3b',
    label: 'Llama 3.2 3B (GPU)',
    description: 'Runs locally in your browser GPU via WebGPU',
    category: 'workstation-browser',
    isOpenSource: true,
    paramsLabel: '3B · WebGPU',
    webllmModelId: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
  },
  {
    id: 'qwen-2.5-coder-32b',
    label: 'Qwen 2.5 Coder 32B',
    description: 'Code generation, TypeScript & refactoring',
    category: 'open-source',
    isOpenSource: true,
    paramsLabel: '32B · Apache 2.0',
    ollamaModel: 'qwen2.5-coder:32b',
    openRouterModel: 'qwen/qwen-2.5-coder-32b-instruct:free',
    groqModel: 'qwen-qwq-32b',
    huggingFaceModel: 'Qwen/Qwen2.5-Coder-32B-Instruct',
  },
  {
    id: 'deepseek-r1',
    label: 'DeepSeek R1',
    description: 'Step-by-step reasoning & root-cause debugging',
    category: 'open-source',
    isOpenSource: true,
    paramsLabel: '671B MoE · MIT',
    ollamaModel: 'deepseek-r1:latest',
    openRouterModel: 'deepseek/deepseek-r1:free',
    groqModel: 'deepseek-r1-distill-llama-70b',
    huggingFaceModel: 'deepseek-ai/DeepSeek-R1',
  },
  {
    id: 'deepseek-v3',
    label: 'DeepSeek V3',
    description: 'Full-stack architecture & multi-file edits',
    category: 'open-source',
    isOpenSource: true,
    paramsLabel: '685B MoE · MIT',
    ollamaModel: 'deepseek-v3:latest',
    openRouterModel: 'deepseek/deepseek-chat-v3-0324:free',
    groqModel: 'deepseek-r1-distill-llama-70b',
    huggingFaceModel: 'deepseek-ai/DeepSeek-V3',
  },
  {
    id: 'llama-3.3-70b',
    label: 'Llama 3.3 70B',
    description: 'Balanced engineering, docs & SQL queries',
    category: 'open-source',
    isOpenSource: true,
    paramsLabel: '70B · Open Weights',
    ollamaModel: 'llama3.3:70b',
    openRouterModel: 'meta-llama/llama-3.3-70b-instruct:free',
    groqModel: 'llama-3.3-70b-versatile',
    huggingFaceModel: 'meta-llama/Llama-3.3-70B-Instruct',
  },
  {
    id: 'devstral-small',
    label: 'Devstral / Codestral',
    description: 'Agentic repo edits, tests & boilerplate',
    category: 'open-source',
    isOpenSource: true,
    paramsLabel: '24B · Apache 2.0',
    ollamaModel: 'devstral:latest',
    openRouterModel: 'mistralai/devstral-small:free',
    groqModel: 'llama-3.3-70b-versatile',
    huggingFaceModel: 'mistralai/Devstral-Small-2505',
  },
  {
    id: 'starcoder2-15b',
    label: 'StarCoder2 15B',
    description: 'Lightweight polyglot code synthesis',
    category: 'open-source',
    isOpenSource: true,
    paramsLabel: '15B · BigCode Open',
    ollamaModel: 'starcoder2:15b',
    openRouterModel: 'qwen/qwen-2.5-coder-32b-instruct:free',
    groqModel: 'llama-3.3-70b-versatile',
    huggingFaceModel: 'bigcode/starcoder2-15b-instruct-v0.1',
  },
  {
    id: 'gpt-6',
    label: 'GPT-6',
    description: 'Fast everyday coding',
    category: 'standard',
    isOpenSource: false,
  },
  {
    id: 'gpt-6-medium',
    label: 'GPT-6 Medium',
    description: 'Balanced reasoning & speed',
    category: 'standard',
    isOpenSource: false,
  },
  {
    id: 'gpt-6-high',
    label: 'GPT-6 High',
    description: 'Deep architecture & debugging',
    category: 'standard',
    isOpenSource: false,
  },
  {
    id: 'gpt-6-extra-high',
    label: 'GPT-6 Extra High',
    description: 'Maximum reasoning depth',
    category: 'standard',
    isOpenSource: false,
  },
];

export const WORKSPACE_OPTIONS: WorkspaceOption[] = [
  { id: 'ws-bkcode', name: 'BKCode' },
];

export const REPOSITORY_OPTIONS: RepositoryOption[] = [
  { id: 'repo-monorepo', name: 'monorepo', branch: 'main' },
];

export const INITIAL_PROJECTS: Project[] = [];

export const SUGGESTED_PROMPTS: SuggestedPromptItem[] = [
  {
    id: 'prompt-website',
    title: 'Create a modern website.',
    prompt: 'Create a modern responsive developer product website with React, TypeScript, and Tailwind CSS.',
    icon: 'globe',
  },
  {
    id: 'prompt-debug',
    title: 'Debug and improve existing code.',
    prompt: 'Audit the active TypeScript module for race conditions, edge cases, and unnecessary re-renders, then produce a clean fix.',
    icon: 'terminal',
  },
  {
    id: 'prompt-scratch',
    title: 'Build an application from scratch.',
    prompt: 'Architect and scaffold a modular full-stack TypeScript application from scratch with clean folder structure and typed API endpoints.',
    icon: 'layers',
  },
];

export const INITIAL_CONVERSATIONS: Conversation[] = [];
