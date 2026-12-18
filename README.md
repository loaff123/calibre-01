# CALIBRE 01 · WebGL studio

<a id="english"></a>

**[Launch live demo · 在线体验](https://loaff123.github.io/calibre-01/)** · [简体中文](#zh-cn)

A hand-wound, 28,800 vph flyback chronograph built with Three.js 0.182.0, React 19, TypeScript and Vite 8. Every wheel, link, jewel, marking, light, surface texture and sound is generated locally. The 3D scene uses one perspective camera and a continuous physical assembly that can be viewed from either side.

[![Steel and obsidian in the studio](screenshots/studio-hero.png)](https://loaff123.github.io/calibre-01/)

## Run locally

Requires Node.js 22+ and pnpm 12. From the project directory:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite. Use a hardware-accelerated browser with WebGL 2 and `EXT_color_buffer_float`. If graphics are unavailable, the instrument controls remain accessible while the viewer offers a retry. Restoring the context rebuilds the scene and preserves the instrument and selected settings.

## Explore the movement

- Press **L** and **1** to watch a balance oscillation at 0.05×. The ruby pallets unlock alternating teeth. Use **3** for real time.
- Press **F**. The eight-pillar column wheel sits at the upper left of the exhibition back. Press **T** to index it, **R** for flyback, then **T** to stop.
- Press **K** to expose the train beneath the hands. Press **W** and follow the spring into the middle of the barrel. The two sliders independently control dial transparency and axial separation.
- Press **E** to separate the seven assemblies. Drag to orbit, right-drag to pan and scroll or pinch to zoom. Double-click a component to focus. Hover over exposed parts for identification. The instrument drawer shows more detail.
- Press **D** to read the tachymeter. Stop a one-kilometre run at 15 seconds and the centre lance points to **240 km/h** at three o'clock. The angle for a scale value `T` is `6 × 3600 / T` degrees clockwise from noon.

Choose Steel / Obsidian, Silver / Bauhaus or Rose Gold / Midnight in the header. All three accept the articulated bracelet, stitched leather or head-only configuration. Sound is opt-in. The operating system's reduced-motion preference disables idle drift and shortens camera transitions.

| Control | Action |
| --- | --- |
| Upper pusher · **Space** or **T** | Start or stop the chronograph |
| Lower pusher · **R** | Reset when stopped, fly back when running |
| Crown · **C** | Cycle through winding, quick date and time setting |
| Drag the crown vertically or scroll over it | Turn one or more detents |
| **W** | Seat the crown and wind one detent |
| **S**, **D**, **L**, **F**, **E** | Studio, Dial, Escapement, Caseback, Explode |
| **K** | Toggle the dial cutaway |
| **1** through **5** | 0.05×, 0.25×, 1×, 60×, 3600× |
| **N**, **M**, **H** | Night lume, sound, clean view |
| **?**, **Esc** | Show shortcuts, dismiss a panel, exit clean view or return to Studio |
| Arrow keys, **+** and **−** with the watch focused | Orbit and zoom |

Open the live readout for the timegrapher and keyboard-accessible pushers and crown. **↑** and **↓** turn the selected crown position when a position button has focus. Position 0 adds 1.8 hours per detent up to 48 hours. Position 1 changes the 31-day ring in either direction. Correct short months manually. Position 2 brakes the balance and advances or reverses time in five-minute steps. Crossing midnight also moves the date.

**Pause** freezes simulated time. **Sync time** restores local time and date, seats the crown, resumes the watch and adds 12 hours of reserve if empty. It retains the selected speed.

## How it works

[The engine](src/engine/) supplies the gear centres, angles, impulse timing, calendar, reserve and chronograph state. The 72/12, 60/8, 64/8 and 96/6 meshes step one barrel revolution every six hours up to 960 escape-wheel turns per hour. Fifteen teeth and two beats per tooth yield 28,800 beats per hour. The fourth arbor drives running seconds and the horizontal clutch. [One instrument clock](src/instrument.ts) drives the model, readouts and [Web Audio](src/audio/watchAudio.ts).

[The model](src/studio/model.ts) maps each engine centre to `(x, -y, z)` with the dial facing +Z. Its seven axial groups carry the rear ring, chronograph and bridges, going train and escapement, case and strap, dial and calendar, handset, and bezel with crystal. The [springs](src/studio/springs.ts) update their vertex buffers in place. A numerical arc-length constraint keeps the mainspring ribbon at the same length as the number of wraps changes.

[The studio](src/studio/lightbox.ts) uses a 32° lens, a procedural half-float PMREM atlas, 2048² directional shadows, multisampled HDR, GTAO, bloom and ACES output. Three r182 redirects the deprecated soft-shadow constant to filtered PCF, so the renderer selects PCF directly. The light tent specialises the pinned PMREM sampler at its fixed normal incidence to avoid an ANGLE shader warning. Check that guarded substitution when upgrading Three. The crystal combines a curved dielectric surface, Fresnel highlights and thin-film colour with a clear optical path. It omits screen-space refraction blur.

Two instances of a local [worker](src/studio/grain.worker.ts) prepare the exterior and movement textures in parallel with scene construction. During WebGL startup the browser shows a labelled preview captured from the same procedural scene. It selects the wide or tall WebP according to the viewport and removes the preview on the first live frame. The controls appear just after the initial image to reduce first-frame compositing cost. A 300 ms timeout lets startup continue if image decoding stalls.

The visible case, dial, handset, crystal and bracelet take priority. The reverse engraving and hidden movement are built over the following frames. An early cutaway or flip finishes the remaining work before showing it, with every wheel set to the current engine phase. The leather geometry is built on first selection and reused. Under sustained load the renderer can lower its internal resolution and suspend GTAO. The browser checks require GTAO to be active on every gallery image.

### Simulation limits

The engine caps frame intervals at 50 ms to avoid jumps after stalls or background tabs. Use Sync time after a long interruption. At 60× and 3600×, the exposed wheels follow a 2.5 Hz oscillator so the gear motion stays readable. At 3600× the seconds sweep is illustrative. Use the numerical timer, or stop the chronograph for the measured interval. The mechanical model is kinematic. Sampled clearances and spring lengths do not establish manufacturing tolerances or physical forces.

## Verification

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm build
pnpm verify:browser
```

The last command uses installed Chrome through Playwright, starts a private HTTP server at a temporary port under `/calibre-01/`, and closes it on exit. It checks hardware WebGL, choices made during loading, controls, a full orbit, responsive layouts, axe-core, graphics recovery, all 12 texture uploads, calendar rollover, depletion and winding. The gallery uses a controlled clock starting at 10:08:36 on 18 August. The 15-second check advances 300 frames of 50 ms and measures the blue hand in the rendered pixels. Startup and frame-rate samples use native browser timing.

The [ten PNGs](screenshots/) are desktop and mobile browser captures. Detailed results go to `.verification/v2/report.json`. For focused runs, pass `--gallery`, `--controls`, `--clock` or `--startup` to `node scripts/verify-browser.mjs`. To refresh the two loading frames after changing Studio, build once, run `node scripts/verify-browser.mjs --opening`, then rebuild.

Vite uses `base: './'` for relative asset and worker paths. Serve the contents of `dist/` over HTTP at the root or a repository subpath. The [Pages workflow](.github/workflows/deploy.yml) runs a frozen install, tests and a production build before deployment on a push to main or manual dispatch.

---

<a id="zh-cn"></a>

## 简体中文 · CALIBRE 01 机械计时表

**[在线体验](https://loaff123.github.io/calibre-01/)** · [返回英文说明](#english)

这是一枚手动上链的飞返计时表，振频为每小时 28,800 次。项目使用 Three.js 0.182.0、React 19、TypeScript 和 Vite 8，在本地生成齿轮、表链节、宝石、刻度、灯光、表面纹理和声音。表盘与表背属于同一套三维装配，使用同一台透视相机即可观察正反两面。

### 本地运行

需要 Node.js 22 或更高版本和 pnpm 12。在项目目录执行以下命令。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

打开 Vite 输出的网址。建议使用已开启硬件加速、支持 WebGL 2 和 `EXT_color_buffer_float` 的浏览器。图形功能不可用时，仪表控件仍可操作，视图也会提供重试入口。WebGL 上下文恢复后，程序会重建场景，保留机芯状态与已选设置。

### 观察机芯

- 依次按 **L**、**1**，以 0.05 倍速观察摆轮振荡。擒纵叉上的两块红宝石叉瓦会交替释放擒纵轮齿。按 **3** 恢复实时速度。
- 按 **F** 翻至透底表背，在左上方找到八柱导柱轮。按 **T** 启动计时，观察导柱轮转过一格。按 **R** 飞返，再按 **T** 停止计时。
- 按 **K** 透视表盘，查看指针下的传动轮系。按 **W** 上链，沿发条观察到发条盒中心。两个滑块分别调节表盘透明度和组件的轴向间距。
- 按 **E** 将机芯和外壳沿轴向分成七组。拖动旋转，右键拖动平移，滚轮或双指捏合缩放。双击部件对焦，悬停在露出的零件上查看名称，展开仪表面板可查看详情。
- 按 **D** 查看测速圈。假设走完一公里用时 15 秒，此时停止计时，中央长针应指向三点钟方向的 **240 km/h**。测速刻度值 `T` 对应从十二点顺时针旋转 `6 × 3600 / T` 度。

在顶部选择 Steel / Obsidian（精钢与黑曜石）、Silver / Bauhaus（银色与包豪斯）或 Rose Gold / Midnight（玫瑰金与午夜蓝）。三款都可搭配活动金属表链、缝线皮表带，或只展示表头。声音默认关闭。开启系统的减少动态效果偏好后，相机会停止闲时漂移，视角过渡也会缩短。

| 控件 | 操作 |
| --- | --- |
| 上按钮 · **空格** 或 **T** | 启动或停止计时 |
| 下按钮 · **R** | 停止时归零，计时中飞返 |
| 表冠 · **C** | 在上链、快调日期和校时三个位置间循环切换 |
| 上下拖动表冠，或将鼠标移到表冠上滚动 | 转动一个或多个刻度 |
| **W** | 按回表冠并上链一格 |
| **S**、**D**、**L**、**F**、**E** | 依次对应影棚、表盘、擒纵、表背和分解视图 |
| **K** | 开关表盘透视 |
| **1** 至 **5** | 依次切换到 0.05、0.25、1、60、3600 倍速 |
| **N**、**M**、**H** | 分别切换夜光、声音和纯净视图 |
| **?**、**Esc** | 问号显示快捷键。Esc 关闭面板、退出纯净视图或返回影棚 |
| 腕表获得焦点时按方向键、**+** 和 **−** | 旋转和缩放 |

展开实时读数面板可以查看校表仪，也可以用键盘操作计时按钮与表冠。当表冠位置按钮获得焦点时，用 **↑** 和 **↓** 转动表冠。

- **0 档**　每格增加 1.8 小时动力储备，最多 48 小时。
- **1 档**　双向快调 31 天的日期环。遇到不足 31 天的月份，请手动校正。
- **2 档**　摆轮停转，每格向前或向后调 5 分钟。跨越午夜时日期同步变化。

**Pause** 暂停模拟时间。**Sync time** 恢复本地时间和日期，按回表冠并恢复走时。若动力已经耗尽，同步时会补充 12 小时动力，所选速度保持不变。

### 工作原理

[模拟引擎](src/engine/) 提供各轮中心坐标、转角、冲量时序、日历、动力储备和计时状态。发条盒每六小时转一圈，通过齿数比分别为 72/12、60/8、64/8、96/6 的四级啮合，带动擒纵轮每小时转 960 圈。擒纵轮有 15 个齿，每齿对应两次振动，合计每小时 28,800 次。四轮轴驱动常走秒针和水平离合机构。[统一的机芯时钟](src/instrument.ts) 同时驱动模型、读数与 [Web Audio 音效](src/audio/watchAudio.ts)。

[三维模型](src/studio/model.ts) 把引擎中的中心坐标映射为 `(x, -y, z)`，表盘朝向 +Z。七组轴向组件分别为后盖环、计时机构与夹板、走时轮系与擒纵机构、表壳与表带、表盘与日历、指针组、表圈与表镜。[弹簧模型](src/studio/springs.ts) 在原有顶点缓冲区中更新几何形状。数值弧长约束使发条在卷绕圈数变化时仍保持长度不变。

[影棚渲染](src/studio/lightbox.ts) 使用 32° 镜头、程序生成的半精度浮点 PMREM 图集、2048×2048 方向光阴影、多重采样 HDR、GTAO、辉光和 ACES 输出。Three.js r182 会将已弃用的软阴影常量重定向到带滤波的 PCF，因此这里直接选用 PCF。柔光棚对固定版本的 PMREM 采样器做了有条件的替换，针对固定的法向入射条件进行处理，以避免 ANGLE 着色器警告。升级 Three.js 时请复核这处替换。表镜把弯曲的介电质表面、菲涅耳高光与薄膜色彩结合起来，保持透视清晰，未使用屏幕空间折射模糊。

构建场景时，两个本地 [Web Worker](src/studio/grain.worker.ts) 并行生成外观和机芯纹理。WebGL 启动期间，浏览器先显示带标识的预览图。它来自同一程序生成的场景，按视口方向选择横版或竖版 WebP，在第一帧实时画面出现时移除。为降低首帧合成开销，控件会紧随首图显示。若图像解码停滞，启动过程会在 300 毫秒后继续。

程序优先构建可见的表壳、表盘、指针、表镜与金属表链，随后几帧再补齐背面刻字和隐藏的机芯。若用户提前透视或翻转，程序会先完成剩余部分，使各轮与机芯当前相位一致。皮表带的几何体在首次选用时构建，后续复用。若高负载持续，渲染器可降低内部分辨率并暂停 GTAO。浏览器验证要求图册中每张图片都启用 GTAO。

#### 模拟边界

引擎将每帧的模拟时间步长限制为 50 毫秒，避免卡顿或切到后台后突然跳时。长时间中断后请使用 **Sync time** 校时。60 倍和 3600 倍速下，外露轮系按 2.5 Hz 的振荡器运动，便于观察。3600 倍速下的秒针轨迹仅作示意，需要读取计时间隔时，请查看数字计时器或先停止计时。机械模型采用运动学模拟，采样得到的间隙和弹簧长度不能用于确定制造公差或实际受力。

### 验证与部署

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm build
pnpm verify:browser
```

最后一条命令使用 Playwright 启动已安装的 Chrome，并在临时端口以 `/calibre-01/` 为子路径运行本地 HTTP 服务，退出时关闭。验证覆盖硬件 WebGL、加载时的选项变更、控件、整圈旋转、响应式布局、axe-core 无障碍检查、图形恢复、全部 12 张纹理上传、日历进位、动力耗尽与上链。

图册使用受控时钟，从 8 月 18 日 10:08:36 开始。15 秒计时测试按每帧 50 毫秒推进 300 帧，再从渲染像素中测量蓝色指针的位置。启动和帧率采样均使用浏览器原生计时。

[十张 PNG](screenshots/) 为桌面和移动端浏览器截图。详细报告写入 `.verification/v2/report.json`。如需单项验证，可给 `node scripts/verify-browser.mjs` 添加 `--gallery`、`--controls`、`--clock` 或 `--startup`。修改影棚后如需更新两张启动预览图，先构建一次，运行 `node scripts/verify-browser.mjs --opening`，再重新构建。

Vite 通过 `base: './'` 让资源和 Worker 使用相对路径。可将 `dist/` 中的内容通过 HTTP 托管在站点根目录或仓库子路径。[Pages 工作流](.github/workflows/deploy.yml) 在推送到 main 分支或手动触发时，按锁文件安装依赖、运行测试并完成生产构建，然后部署。
