// src/workers/llm.worker.js
import { pipeline, TextStreamer } from '@huggingface/transformers';

let generator = null;

self.onmessage = async (e) => {
  const { type, data } = e.data;

  if (type === 'LOAD_MODEL') {
    try {
      self.postMessage({ type: 'STATUS', data: '正在加载 AI 模型...' });
      generator = await pipeline('text-generation', 'onnx-community/Qwen3-1.7B-ONNX', { 
        device: 'webgpu', dtype: 'q4' 
      });
      self.postMessage({ type: 'STATUS', data: 'AI 模型就绪' });
    } catch (error) {
      self.postMessage({ type: 'ERROR', data: error.message });
    }
  }

  if (type === 'GENERATE' && generator) {
    try {
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        callback_function: (text) => self.postMessage({ type: 'TOKEN', data: text })
      });
      await generator([{ role: "user", content: data.prompt }], { max_new_tokens: 200, streamer });
      self.postMessage({ type: 'DONE' });
    } catch (error) {
      self.postMessage({ type: 'ERROR', data: error.message });
    }
  }
};
