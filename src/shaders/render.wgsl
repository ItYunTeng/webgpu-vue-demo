// 渲染着色器：把 compute 结算好的粒子画成发光的柔光点
// 粒子结构与 compute.wgsl 保持一致（只读，含对齐填充 pad，共 32 字节）
struct Particle {
    pos: vec2f,
    vel: vec2f,
    age: f32,
    maxAge: f32,
    seed: f32,
    pad: f32, // 对齐填充，与 compute.wgsl / JS 端布局一致
};
@group(0) @binding(0) var<storage, read> particles: array<Particle>;

struct Uniforms {
    deltaTime: f32,
    visibleCount: f32,
    time: f32,
    totalCount: f32,
};
@group(0) @binding(1) var<uniform> uniforms: Uniforms;

struct VSOut {
    @builtin(position) pos: vec4f,
    @location(0) color: vec4f,
    @location(1) uv: vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
    // 默认裁剪到屏幕外
    var out: VSOut;
    out.pos = vec4f(0.0, 0.0, 2.0, 1.0);
    out.color = vec4f(0.0, 0.0, 0.0, 0.0);
    out.uv = vec2f(0.0, 0.0);

    // 只渲染前 visibleCount 个粒子（滑块窗口）
    if (iid >= u32(uniforms.visibleCount)) {
        return out;
    }

    let p = particles[iid];

    // 无顶点缓冲：4 角四边形拆成两个三角形（6 个顶点）
    let corners = array<vec2f, 6>(
        vec2f(-0.5, -0.5),
        vec2f(0.5, -0.5),
        vec2f(-0.5, 0.5),
        vec2f(-0.5, 0.5),
        vec2f(0.5, -0.5),
        vec2f(0.5, 0.5)
    );
    let corner = corners[vid];

    // 生命周期 0..1
    let life = clamp(p.age / max(p.maxAge, 0.001), 0.0, 1.0);
    // 前 15% 淡入，最后 30% 淡出（"计算过的粒子消失"）
    let fadeIn = clamp(p.age / max(p.maxAge * 0.15, 0.001), 0.0, 1.0);
    let fadeOut = clamp((1.0 - life) / 0.3, 0.0, 1.0);
    let alpha = fadeIn * fadeOut;

    // 颜色随 seed 渐变：青 -> 蓝紫 -> 品红
    let c1 = vec3f(0.30, 0.85, 1.00);
    let c2 = vec3f(0.45, 0.45, 1.00);
    let c3 = vec3f(0.95, 0.35, 0.85);
    var color: vec3f;
    if (p.seed < 0.5) {
        color = mix(c1, c2, p.seed * 2.0);
    } else {
        color = mix(c2, c3, (p.seed - 0.5) * 2.0);
    }

    // NDC 尺寸（随亮度轻微呼吸）
    let ndcSize = (0.010 + p.seed * 0.022) * (0.6 + 0.4 * alpha);

    out.pos = vec4f(p.pos + corner * ndcSize, 0.0, 1.0);
    out.uv = corner * 2.0;
    out.color = vec4f(color, alpha);
    return out;
}

struct FSIn {
    @location(0) color: vec4f,
    @location(1) uv: vec2f,
};

@fragment
fn fs_main(in: FSIn) -> @location(0) vec4f {
    // 径向柔光：中心高亮 + 外围光晕（配合加法混合产生发光感）
    let d = length(in.uv);
    if (d > 1.0) {
        discard;
    }
    let glow = exp(-d * d * 3.5);
    let core = exp(-d * d * 10.0);
    let intensity = glow * 0.6 + core * 1.3;
    return vec4f(in.color.rgb * (in.color.a * intensity), 0.0);
}