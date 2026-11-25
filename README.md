这是一份为你量身定制的完整 `README.md` 文档。你可以直接将其复制到你的 Vue 3 + Vite 项目根目录下，它包含了项目简介、环境要求、依赖安装、目录结构、运行步骤以及针对 Mac M3 芯片的性能优化建议。

---

# 🚀 WebGPU AI & Compute Demo (Vue 3 + Vite)

这是一个基于 **Vue 3、Vite、WebGPU 和 Transformers.js** 构建的现代化前端工程化项目。本项目将底层的 **WebGPU 并行计算（Compute Shader）** 与上层的 **浏览器端 AI 大模型推理** 完美结合，实现了完全在浏览器本地运行的 AI 原生交互体验。

## ✨ 核心特性

* **端侧 AI 推理** ：借助 Transformers.js，GB 级大模型完全在浏览器本地完成推理，实现离线可用、零成本部署、数据不出浏览器。
* **WebGPU 并行计算** ：利用 Compute Shader 实现大规模粒子系统的物理模拟，将 GPU 从“绘图专用芯片”转变为“通用并行处理器”。
* **双线程架构** ：主线程负责 Vue UI 渲染，Web Worker 负责模型加载与推理，互不阻塞，保证丝滑交互。
* **工程化最佳实践** ：
  * 使用 Vue 3 Composables (`useWebGPU`, `useLLM`) 彻底解耦底层逻辑与 UI 层。
  * 通过 Vite 的 `?raw` 后缀独立导入和维护 WGSL 着色器文件，告别冗长的 JS 模板字符串。

## 🛠️ 环境要求

在运行本项目前，请确保你的开发环境满足以下条件：

1. **Node.js** ：建议 v18 及以上版本。
2. **浏览器支持** ：
   * **Mac 用户** ：推荐使用最新版 Chrome、Edge 或 Safari (17.4+)。Mac M1/M2/M3 芯片对 WebGPU 有极佳的硬件加速支持。
   * **Windows 用户** ：推荐使用最新版 Chrome 或 Edge (113+)。
3. **硬件要求** ：建议设备拥有 16GB 及以上内存，以确保流畅加载 4-bit 量化大模型。

## 📦 安装与运行

### 1. 安装依赖

```bash
# 安装核心依赖
npm install @huggingface/transformers

# 安装 WebGPU TypeScript 类型声明 (开发依赖)
npm install @webgpu/types --save-dev
```

### 2. 配置 TypeScript (可选但推荐)

在 `tsconfig.json` 的 `compilerOptions` 中添加 WebGPU 类型支持，以获得完整的类型提示：

```json
{
  "compilerOptions": {
    "types": ["@webgpu/types"]
  }
}
```

### 3. 启动开发服务器

```bash
npm run dev
```

打开浏览器访问终端输出的本地地址（通常是 `http://localhost:5173`）。

## 📁 项目目录结构

```text
src/
├── shaders/
│   └── compute.wgsl           # 独立的 WGSL 着色器文件 (粒子系统物理计算)
├── workers/
│   └── llm.worker.js          # Web Worker：负责 AI 模型加载与流式推理
├── utils/
│   └── WebGPUCompute.ts       # 工具类：封装底层 WebGPU 管线与 Buffer 管理
├── composables/
│   ├── useWebGPU.ts           # 组合式函数：管理 WebGPU 渲染状态与响应式数据
│   └── useLLM.js              # 组合式函数：管理 AI 推理状态与 Worker 通信
├── views/
│   └── WebGPUDemo.vue         # 视图层：整合 UI、滑块控制与 AI 聊天
```

## 💡 核心架构解析

### 1. 主线程 ↔ Worker 线程通信

大模型下载（GB 级文件）和推理（持续占用 GPU）都是长耗时操作。本项目通过 Web Worker 开辟独立线程，通过 `postMessage` 与主线程通信。Worker 内部下载模型、执行推理，主线程专注 UI 渲染和用户交互。

### 2. 响应式数据与 GPU Buffer 绑定

在 `useWebGPU.ts` 中，我们将 Vue 的 `ref` 响应式数据（如滑块控制的粒子数量）与 WebGPU 的 Uniform Buffer 进行了绑定。每当 UI 数据变化，底层会自动通过 `device.queue.writeBuffer` 将新数据同步至 GPU 显存，触发下一次 Compute Shader 计算。

### 3. WGSL 着色器独立导入

在 `WebGPUCompute.ts` 中，我们使用了 Vite 特有的 `?raw` 后缀来导入着色器文件：

```typescript
import computeShaderCode from '../shaders/compute.wgsl?raw';
```

这种方式让 Vite 直接读取文件内容并作为字符串返回，打破了传统模块导入的限制，使着色器代码可以独立维护并享受 IDE 的语法高亮。

## ⚡ Mac M3 芯片专属优化建议

如果你使用的是搭载 M3 芯片的 Mac 设备，可以通过以下方式进一步压榨硬件性能：

1. **精度选择** ：在 `llm.worker.js` 中，`dtype: 'q4'` 是最稳妥的选择。如果你的 M3 内存较大（如 24GB+），可以尝试改为 `dtype: 'q4f16'`，在 M3 上能进一步利用硬件加速，提升推理速度。
2. **发热控制** ：如果长时间推理发现 M3 风扇狂转，可以在 `generator` 的参数中降低 `max_new_tokens`（如从 200 降到 100），或者在 UI 上增加一个“停止生成”的按钮，通过 `worker.terminate()` 强制中断计算。
3. **工作组大小调优** ：在 `compute.wgsl` 中，`@workgroup_size(64)` 是大多数 GPU 的通用选择。在 M3 芯片上，你可以尝试将其调整为 `128` 或 `256`，观察粒子系统的计算帧率是否有进一步提升。

## 📝 注意事项

* **首次加载较慢** ：首次点击“加载模型”时，浏览器会从 HuggingFace CDN 下载约 1~2GB 的模型权重文件，请耐心等待。下载完成后会缓存在浏览器中，后续刷新即可秒加载。
* **跨域问题** ：确保你的开发服务器或生产环境配置了正确的跨域策略，以便 Worker 能够顺利下载模型文件。

---

你可以直接将上述 Markdown 内容保存为 `README.md` 文件。如果需要补充特定的部署脚本或 CI/CD 配置，随时告诉我！

运行与 Mac M3 专属优化建议
启动项目：运行 npm run dev，打开页面后点击“初始化/加载模型”。首次运行会触发跨域请求去 HuggingFace CDN 下载模型权重（约 1~2 GB），下载完成后会缓存在浏览器中，后续刷新即可秒加载。
M3 芯片性能调优：
精度选择：在 llm.worker.js 中，dtype: 'q4' 是最稳妥的选择。如果你的 M3 内存较大（如 24GB+），可以尝试改为 dtype: 'q4f16'，在 M3 上能进一步利用硬件加速，提升推理速度。
发热控制：如果长时间推理发现 M3 风扇狂转，可以在 generator 的参数中降低 max_new_tokens（如从 200 降到 100），或者在 UI 上增加一个“停止生成”的按钮，通过 worker.terminate() 强制中断计算。
环境检测降级：生产环境中，务必在 Vue 挂载前检测 navigator.gpu 是否可用。如果不可用，可以在 pipeline 的配置中将 device: 'webgpu' 降级为 device: 'wasm'（使用 CPU 运行，虽然慢但能保证可用性）。


### 工程化避坑指南

1. **Vite 的 Worker 语法** **：在 Vite 中实例化 Worker 时，必须使用 **`new Worker(new URL('...', import.meta.url), { type: 'module' })` 的语法，Vite 才能正确打包 Worker 文件及其内部的 `import` 依赖**5**。
2. **跨域与缓存** **：首次运行会触发跨域请求去 HuggingFace CDN 下载模型权重（通常几百 MB 到几 GB 不等）。下载完成后，模型会缓存在浏览器的 Cache API / IndexedDB 中，后续刷新页面即可秒加载，且支持离线使用**1**2**。
3. **环境检测降级** **：生产环境中，务必在 Vue 挂载前检测 **`navigator.gpu` 是否可用。如果不可用，可以在 `pipeline` 的配置中将 `device: 'webgpu'` 降级为 `device: 'wasm'`（使用 CPU 运行，虽然慢但能保证可用性）
