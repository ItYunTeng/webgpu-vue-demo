// src/utils/WebGPUCompute.ts
import computeShaderCode from '../shaders/compute.wgsl?raw'
import renderShaderCode from '../shaders/render.wgsl?raw'

/** 最大粒子数（缓冲区容量，也是每帧的模拟范围） */
export const MAX_PARTICLES = 10000
/**
 * 每粒子浮点数：pos(2) + vel(2) + age + maxAge + seed + pad(1) = 8
 * 必须与 WGSL Particle 结构体大小一致：vec2f 按 8 字节对齐，
 * 结构体实际占 32 字节（28 → 对齐到 8 的倍数），JS 端也按 32 字节打包
 */
const PARTICLE_FLOATS = 8

/** 每帧（结算 + 渲染）的统计信息 */
export interface FrameStats {
  /** 累计帧号 */
  frame: number
  /** 当前可见粒子数 */
  visible: number
}

export class WebGPUCompute {
  private device!: GPUDevice
  private context!: GPUCanvasContext
  private format!: GPUTextureFormat
  private canvas!: HTMLCanvasElement

  private computePipeline!: GPUComputePipeline
  private renderPipeline!: GPURenderPipeline
  private computeBindGroup!: GPUBindGroup
  private renderBindGroup!: GPUBindGroup

  private particleBuffer!: GPUBuffer
  private uniformBuffer!: GPUBuffer
  private uniformData = new Float32Array(4)

  private frameCount = 0
  private time = 0

  /** 累计结算帧数 */
  get dispatchCount(): number {
    return this.frameCount
  }

  async init(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    if (!navigator.gpu) {
      throw new Error(
        '浏览器未暴露 WebGPU（navigator.gpu 不存在）。请用最新版 Chrome/Edge 打开本页面；Safari 需 18+ 且仅限 Apple Silicon。'
      )
    }
    const adapter = await navigator.gpu.requestAdapter()
    if (!adapter) throw new Error('WebGPU 不可用：无法获取 GPU adapter，请检查系统/浏览器是否已启用硬件加速。')
    this.device = await adapter.requestDevice()

    const context = canvas.getContext('webgpu')
    if (!context) throw new Error('Failed to get WebGPU canvas context')
    this.context = context
    // 新版规范：getPreferredCanvasFormat 位于 GPU 单例（navigator.gpu）上；
    // 旧版浏览器实现在 GPUAdapter 上，做个兼容回退，避免画布初始化失败
    const legacyAdapter = adapter as {
      getPreferredCanvasFormat?: () => GPUTextureFormat
    }
    this.format =
      typeof navigator.gpu.getPreferredCanvasFormat === 'function'
        ? navigator.gpu.getPreferredCanvasFormat()
        : (legacyAdapter.getPreferredCanvasFormat?.() ?? 'bgra8unorm')

    // 1. 初始化粒子数据（错开初始寿命，避免齐生齐灭）
    const particleData = new Float32Array(MAX_PARTICLES * PARTICLE_FLOATS)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const j = i * PARTICLE_FLOATS
      const maxAge = 3 + Math.random() * 4
      particleData[j + 0] = Math.random() * 2 - 1 // pos.x
      particleData[j + 1] = Math.random() * 2 - 1 // pos.y
      particleData[j + 2] = (Math.random() - 0.5) * 0.4 // vel.x
      particleData[j + 3] = (Math.random() - 0.5) * 0.4 // vel.y
      particleData[j + 4] = Math.random() * maxAge // age
      particleData[j + 5] = maxAge // maxAge
      particleData[j + 6] = Math.random() // seed
      particleData[j + 7] = 0 // pad：对齐填充，保持 32 字节步进
    }
    this.particleBuffer = this.device.createBuffer({
      size: particleData.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    })
    this.device.queue.writeBuffer(this.particleBuffer, 0, particleData)

    // 2. Uniform Buffer: deltaTime / visibleCount / time / totalCount
    this.uniformBuffer = this.device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    })

    // 3. 计算管线（每帧并行结算粒子状态）
    const computeModule = this.device.createShaderModule({ code: computeShaderCode })
    this.computePipeline = this.device.createComputePipeline({
      layout: 'auto',
      compute: { module: computeModule, entryPoint: 'main' }
    })
    this.computeBindGroup = this.device.createBindGroup({
      layout: this.computePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.particleBuffer } },
        { binding: 1, resource: { buffer: this.uniformBuffer } }
      ]
    })

    // 4. 渲染管线（实例化柔光四边形 + 加法混合发光）
    const renderModule = this.device.createShaderModule({ code: renderShaderCode })
    this.renderPipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: renderModule, entryPoint: 'vs_main' },
      fragment: {
        module: renderModule,
        entryPoint: 'fs_main',
        targets: [
          {
            format: this.format,
            blend: {
              color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
              alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }
            },
            // GPUColorWriteFlags: RED(1) | GREEN(2) | BLUE(4) | ALPHA(8) = ALL
            writeMask: 15
          }
        ]
      },
      primitive: { topology: 'triangle-list' }
    })
    this.renderBindGroup = this.device.createBindGroup({
      layout: this.renderPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.particleBuffer } },
        { binding: 1, resource: { buffer: this.uniformBuffer } }
      ]
    })

    // 5. 配置画布上下文（新版规范 GPUCanvasConfiguration 只有 device + format，alphaMode 已移除）
    this.resize()
    this.context.configure({
      device: this.device,
      format: this.format
    })
  }

  /** 画布物理尺寸跟随 CSS 尺寸（dpr 限制 <= 2） */
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr))
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr))
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
  }

  /** 每帧：GPU 并行结算粒子 + 渲染一帧画面 */
  frame(deltaTime: number, visibleCount: number): FrameStats {
    if (!this.device) return { frame: this.frameCount, visible: visibleCount }

    this.time += deltaTime
    this.uniformData[0] = deltaTime
    this.uniformData[1] = visibleCount
    this.uniformData[2] = this.time
    this.uniformData[3] = MAX_PARTICLES
    this.device.queue.writeBuffer(this.uniformBuffer, 0, this.uniformData)

    const encoder = this.device.createCommandEncoder()

    // 1) 计算：全部 MAX_PARTICLES 并行结算
    const computePass = encoder.beginComputePass()
    computePass.setPipeline(this.computePipeline)
    computePass.setBindGroup(0, this.computeBindGroup)
    computePass.dispatchWorkgroups(Math.ceil(MAX_PARTICLES / 64))
    computePass.end()

    // 2) 渲染：只画前 visibleCount 个粒子（滑块窗口）
    const view = this.context.getCurrentTexture().createView()
    const renderPass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view,
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0.027, g: 0.039, b: 0.078, a: 1.0 } // 深空底色
        }
      ]
    })
    renderPass.setPipeline(this.renderPipeline)
    renderPass.setBindGroup(0, this.renderBindGroup)
    renderPass.draw(6, visibleCount) // 每粒子 6 顶点(2 三角形)，实例化绘制
    renderPass.end()

    this.device.queue.submit([encoder.finish()])
    this.frameCount++
    return { frame: this.frameCount, visible: visibleCount }
  }

  destroy() {
    this.device?.destroy()
  }
}
