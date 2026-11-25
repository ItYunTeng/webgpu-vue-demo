<template>
  <div class="dashboard">
    <!-- 左侧：WebGPU 并行计算控制区 -->
    <div class="panel compute-panel">
      <h3>🚀 WebGPU 并行计算 (粒子系统)</h3>
      <div class="control-group">
        <label>粒子数量: {{ particleCount }}</label>
        <input type="range" v-model.number="particleCount" min="100" max="10000" step="100" />
      </div>
      <!-- 粒子渲染画布：WebGPU 每帧并行结算 + 实时渲染 -->
      <div class="canvas-wrap">
        <canvas ref="canvasRef" class="particle-canvas"></canvas>
        <!-- 初始化失败时直接在画布上显示原因（如浏览器不支持 WebGPU），避免"黑屏无提示" -->
        <div v-if="gpuError" class="gpu-error">⚠️ {{ gpuError }}</div>
        <div v-else class="stats-hud">
          <span>粒子 {{ particleCount }}</span>
          <span>{{ fps }} FPS</span>
          <span class="dot" :class="isComputing ? 'on' : 'off'"></span>
          <span>{{ isComputing ? 'RUNNING' : 'PAUSED' }}</span>
        </div>
      </div>

      <p class="tip">💡 拖动滑块增减粒子；粒子走完全生命周期会淡出消失并重生，位置/寿命全部由 GPU Compute Shader 并行结算。</p>
    </div>

    <!-- 右侧：AI 推理聊天区 -->
    <div class="panel ai-panel">
      <h3>🤖 浏览器本地 AI (Transformers.js)</h3>
      <div class="status-bar">
        <span>模型状态: {{ status }}</span>
        <button @click="loadModel" :disabled="status !== '未加载'">加载模型</button>
      </div>

      <div class="chat-box">
        <div v-for="(msg, i) in messages" :key="i" :class="['msg', msg.role]">
          <strong>{{ msg.role === 'user' ? '我' : 'AI' }}:</strong> {{ msg.content }}
        </div>
      </div>

      <div class="input-area">
        <input v-model="inputText" @keyup.enter="handleSend" placeholder="输入问题..." :disabled="isGenerating" />
        <button @click="handleSend" :disabled="isGenerating || !inputText">发送</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useWebGPU } from '../composables/useWebGPU'
import { useLLM } from '../composables/useLLM'

// 画布元素（模板 ref 绑定）
const canvasRef = ref<HTMLCanvasElement | null>(null)
// 引入 WebGPU 组合式函数（传入画布 getter，挂载时取到 canvas 再初始化）
const { particleCount, isComputing, fps, error: gpuError } = useWebGPU(() => canvasRef.value)

// 引入 AI 组合式函数
const { status, messages, isGenerating, loadModel, sendMessage } = useLLM()
const inputText = ref('')

const handleSend = () => {
  sendMessage(inputText.value)
  inputText.value = ''
}
</script>

<style scoped>
.dashboard {
  display: flex;
  gap: 20px;
  padding: 20px;
  font-family: sans-serif;
}
.panel {
  flex: 1;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 20px;
  background: #fff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}
.control-group {
  margin: 15px 0;
}
input[type='range'] {
  width: 100%;
}
.tip {
  font-size: 12px;
  color: #666;
}
.canvas-wrap {
  position: relative;
  width: 100%;
  height: 340px;
  margin: 10px 0;
  border-radius: 8px;
  overflow: hidden;
  background: #070a14;
  border: 1px solid #1c2742;
}
.particle-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.gpu-error {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  text-align: center;
  font-size: 13px;
  line-height: 1.6;
  color: #ffb4b4;
  background: #170f14;
}
.stats-hud {
  position: absolute;
  top: 10px;
  left: 12px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 12px;
  border-radius: 6px;
  background: rgba(8, 12, 24, 0.55);
  backdrop-filter: blur(4px);
  font-family: 'Courier New', Consolas, monospace;
  font-size: 12px;
  color: #8fd3ff;
  pointer-events: none;
}
.stats-hud .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.stats-hud .dot.on {
  background: #37e08d;
  box-shadow: 0 0 8px #37e08d;
}
.stats-hud .dot.off {
  background: #666;
}
.status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.chat-box {
  height: 300px;
  overflow-y: auto;
  border: 1px solid #ddd;
  padding: 10px;
  margin-bottom: 10px;
  background: #f9f9f9;
}
.msg {
  margin-bottom: 8px;
}
.msg.user {
  color: #007bff;
}
.msg.assistant {
  color: #28a745;
}
.input-area {
  display: flex;
  gap: 10px;
}
input {
  flex: 1;
  padding: 8px;
}
button {
  padding: 8px 16px;
  cursor: pointer;
}
</style>
