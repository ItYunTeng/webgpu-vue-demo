// 定义粒子数据结构：7 个有效 f32 + 1 个对齐填充 = 32 字节
// 注意：WGSL 中 vec2f 按 8 字节对齐，struct 总大小必须对齐到 8 的倍数，
// 所以必须显式声明 pad，与 JS 端每粒子 8 个 float（32 字节）严格一致，
// 否则 GPU 按 32 字节步进读取 28 字节步进写入的数据 → 全部错位 + 越界 → 黑屏
struct Particle {
    pos: vec2f,
    vel: vec2f,
    age: f32,
    maxAge: f32,
    seed: f32,
    pad: f32, // 对齐填充，JS 端写 0
};

// 绑定存储缓冲区
@group(0) @binding(0) var<storage, read_write> particles: array<Particle>;

// 统一缓冲区：deltaTime / 可见粒子数(滑块) / 全局时间 / 模拟总数
struct Uniforms {
    deltaTime: f32,
    visibleCount: f32,
    time: f32,
    totalCount: f32,
};
@group(0) @binding(1) var<uniform> uniforms: Uniforms;

// 廉价的确定性随机
fn hash(n: f32) -> f32 {
    return fract(sin(n) * 43758.5453123);
}

// 计算着色器入口
// @workgroup_size(64) 表示每个工作组有 64 个线程并行执行
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) global_id: vec3u) {
    let index = global_id.x;

    // 边界检查：只处理模拟范围内的粒子
    if (index >= u32(uniforms.totalCount)) {
        return;
    }

    var p = particles[index];
    let t = uniforms.time;

    // 生命周期推进
    p.age += uniforms.deltaTime;

    if (p.age >= p.maxAge) {
        // 该粒子"计算完成"：淡出后在此重生（新位置/新速度/新寿命）
        let angle = hash(f32(index) * 1.3 + t) * 6.2831853;
        let radius = sqrt(hash(f32(index) * 2.1 + t));
        p.pos = vec2f(cos(angle), sin(angle)) * radius;
        let va = hash(f32(index) * 3.7 + t) * 6.2831853;
        let vs = 0.05 + hash(f32(index) * 4.9 + t) * 0.25;
        p.vel = vec2f(cos(va), sin(va)) * vs;
        p.age = 0.0;
        p.maxAge = 3.0 + hash(f32(index) * 5.3 + t) * 4.0;
    } else {
        // 柔和飘动：基础速度 + 缓慢波浪扰动（每粒子相位不同）
        let wobble = vec2f(
            sin(t * 0.7 + p.seed * 6.2831853),
            cos(t * 0.5 + p.seed * 6.2831853)
        ) * 0.06;
        p.pos += (p.vel + wobble) * uniforms.deltaTime;

        // 边界反弹（-1 ~ 1）
        if (p.pos.x > 1.0) {
            p.pos.x = 2.0 - p.pos.x;
            p.vel.x = -abs(p.vel.x);
        } else if (p.pos.x < -1.0) {
            p.pos.x = -2.0 - p.pos.x;
            p.vel.x = abs(p.vel.x);
        }
        if (p.pos.y > 1.0) {
            p.pos.y = 2.0 - p.pos.y;
            p.vel.y = -abs(p.vel.y);
        } else if (p.pos.y < -1.0) {
            p.pos.y = -2.0 - p.pos.y;
            p.vel.y = abs(p.vel.y);
        }
    }

    particles[index] = p;
}
