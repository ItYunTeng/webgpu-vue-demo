// src/composables/useWebGPU.ts
import { ref, onMounted, onUnmounted } from 'vue'
import { WebGPUCompute } from '../utils/WebGPUCompute'

export function useWebGPU(getCanvas: () => HTMLCanvasElement | null) {
  const particleCount = ref(1000) // 绑定滑块：可见粒子数
  const isComputing = ref(false)
  const fps = ref(0) // 实时帧率
  const error = ref<string | null>(null) // 初始化失败原因（画布上直接可见）
  const computeEngine = new WebGPUCompute()
  let animationFrameId = 0
  let lastTime = 0
  let frameCounter = 0
  let fpsTimer = 0
  let resizeObserver: ResizeObserver | null = null

  const loop = (now: number) => {
    if (!isComputing.value) return
    // 真实帧间隔（上限 0.1s，防止切后台回来时步长跳变）
    const dt = lastTime > 0 ? Math.min((now - lastTime) / 1000, 0.1) : 0.016
    lastTime = now

    // 每帧：GPU 并行结算 + 渲染，滑块数据实时传入
    computeEngine.frame(dt, particleCount.value)

    // 每 500ms 统计一次 FPS
    frameCounter++
    if (now - fpsTimer >= 500) {
      fps.value = Math.round((frameCounter * 1000) / (now - fpsTimer))
      frameCounter = 0
      fpsTimer = now
    }
    animationFrameId = requestAnimationFrame(loop)
  }

  onMounted(async () => {
    const canvas = getCanvas()
    if (!canvas) return
    try {
      await computeEngine.init(canvas)
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err)
      console.error('[WebGPU] 初始化失败:', error.value)
      return
    }
    resizeObserver = new ResizeObserver(() => computeEngine.resize())
    resizeObserver.observe(canvas)
    isComputing.value = true
    lastTime = 0
    fpsTimer = performance.now()
    loop(performance.now())
  })

  onUnmounted(() => {
    isComputing.value = false
    cancelAnimationFrame(animationFrameId)
    resizeObserver?.disconnect()
    resizeObserver = null
    computeEngine.destroy()
  })

  return { particleCount, isComputing, fps, error }
}
