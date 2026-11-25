// src/composables/useLLM.js
import { ref, onMounted, onUnmounted } from 'vue';

export function useLLM() {
  const status = ref('未加载');
  /** @type {import('vue').Ref<{ role: string; content: string }[]>} */
  const messages = ref([]);
  const isGenerating = ref(false);
  let worker = null;

  onMounted(() => {
    worker = new Worker(new URL('../workers/llm.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { type, data } = e.data;
      if (type === 'STATUS') status.value = data;
      if (type === 'TOKEN') {
        const lastMsg = messages.value[messages.value.length - 1];
        if (lastMsg?.role === 'assistant') lastMsg.content += data;
      }
      if (type === 'DONE') isGenerating.value = false;
    };
  });

  onUnmounted(() => worker?.terminate());

  const loadModel = () => worker.postMessage({ type: 'LOAD_MODEL' });
  const sendMessage = (prompt) => {
    if (!prompt || isGenerating.value) return;
    messages.value.push({ role: 'user', content: prompt });
    messages.value.push({ role: 'assistant', content: '' });
    isGenerating.value = true;
    worker.postMessage({ type: 'GENERATE', data: { prompt } });
  };

  return { status, messages, isGenerating, loadModel, sendMessage };
}
