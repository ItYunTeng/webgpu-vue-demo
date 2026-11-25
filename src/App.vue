<script setup lang="ts">
import LLMChat from './views/LLMChat.vue'
</script>

<template>
  <div class="app-container">
    <h1>WebGPU + Vue 3 Demo</h1>
    <LLMChat />
  </div>
</template>

<style scoped>
.app-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
}
</style>
