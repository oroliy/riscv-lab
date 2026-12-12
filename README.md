# RISC-V Lab

[在线模拟](https://riscv-lab.liygfg.workers.dev/) · [指令速查](https://riscv-lab.liygfg.workers.dev/#instructions) · [指令编解码](https://riscv-lab.liygfg.workers.dev/#codec) · [寄存器表](https://riscv-lab.liygfg.workers.dev/#registers)

用五级流水线观察一条 RISC-V 指令从取指到写回的过程。汇编、解码和模拟都在浏览器中运行，程序内容无需发送到服务器。

![向量掩码筛选的第 6 周期，VLE32.V 的加载结果前递到 VMSGT.VI](docs/pipeline.png)

## 指令速查与编解码

收录 **875 个指令条目**，包括部分标准别名，每个条目都有中文说明、汇编示例和编码字段图。支持 16 位和 32 位机器码。输入 `Zbb`、`Zmmul`、`FMADD.S` 或「掩码」可按扩展、助记符和中文关键词检索。共享编码的指令只列一次，例如 `CLMUL` 可以通过 Zbc 和 Zbkc 找到。

开启「仅看可模拟」可查看 **328 个**有可执行示例的条目。流水线采用 RV32 教学模型，各扩展的覆盖范围如下。

| 类别 | 速查和编解码涵盖的指令 | 流水线支持 |
| --- | --- | --- |
| 基础、乘除、压缩 | RV32I、M、RV32C、Zcb，部分 RV64I/M 专属指令 | RV32I/M、RV32C、Zcb，支持 16/32 位混排和标签跳转 |
| 原子访存 | A、Zabha、Zacas、Zawrs | LR.W、SC.W、字/半字/字节 AMO 和比较交换 |
| 位操作与条件运算 | Zba、Zbb、Zbc、Zbs、Zbkb、Zbkx、Zicond | 对应的 RV32 运算 |
| 浮点 | F、D、Q、Zfh、Zfa、Zfbfmin | RV32 的 F、D 算术、转换、访存和融合乘加 |
| 向量 | V、Zvbb、Zvbc、Zvfbfmin、Zvfbfwma | 部分整数运算、比较、掩码、位操作、长度配置和连续 32 位访存 |
| 系统、提示与缓存 | Zicsr、Zicntr、Zifencei、Ztso、Zihintpause、Zihintntl、Zicbom、Zicboz、Zicbop | 部分 CSR 和计数器，屏障和提示按单核顺序模型处理 |
| 密码与特权 | 标量和向量 AES、SHA、SM3、SM4、GHASH，部分特权指令、H、Svinval | 提供编解码和速查 |

选取的指令覆盖常用标准扩展的一部分。共享 RV32/RV64 编码时优先按 RV32 解读，压缩指令按 RV32C 解读。向量编解码暂未覆盖多字段分段访存。具体操作数超出模拟范围时，编解码页或程序编辑器会显示原因。

## 快捷输入

在「流水线模拟 → 编辑指令」中，点按 ADD、LW、VADD.VV 等按钮即可插入带参数的示例。在空行直接填入，在已有指令下方新增，选中完整行时替换。切换到「寄存器」或「立即数」，可在「替换位置」点选目标。比如插入 LW 后，可分别修改 `a0`、`8` 和 `sp`。寄存器支持整数、ABI 名称、浮点和向量四组按键。

编辑区提供清空、撤销和重做。按 Ctrl/⌘+Z 撤销，按 Ctrl/⌘+Shift+Z 重做。点击「应用并重置」才会载入程序。「指令编解码」页的汇编输入区也提供相同的快捷按钮，点按指令即可替换当前示例并刷新编码。

## 试一试

示例菜单提供 12 组程序。点击周期数字可以跳转，点击时序图的色块查看该阶段操作，点击左侧指令查看对应机器码。寄存器表随所选周期更新。

1. **向量掩码筛选**。开启前递并进入第 6 周期。VMSGT.VI 把 `[42, 24, 12, 0]` 与 15 比较，v0 的低四位变为 `0011`。执行完毕后打开「寄存器状态 → 向量 v」，v2 为 `[43, 25, 0, 0]`。试着把比较值改为 10。
2. **压缩指令混排**。分别点击 C.LI 和 ADD 的取指阶段，查看 PC 按 2 或 4 字节递增的过程。C.BNEZ 跳回 loop，最后 x9 为 6。
3. **原子读改写**。在 LR.W 和 SC.W 之间插入 `SW zero, 0(zero)`。外加的存储使地址保留失效，SC.W 向 t3 写入失败标志 1。
4. **基础指令流**。按 ← 回到周期 4。SUB 需要上一条 ADD 算出的 x1。点击 EX 查看前递值，再关闭数据前递，比较总周期数从 10 变成 16 的原因。
5. **加载后使用**。开启前递。到周期 4，LW 正在读内存，ADD 还不能执行，EX 留出一个气泡。到周期 5，前递路径把 x1 的值 42 送入 EX。
6. **分支与冲刷**。在周期 4，BEQ 比较两份相同的 x1，下一周期从 target 取指。时序图中被划掉的两行不会写回寄存器。

## 模型约定

- 编辑器接受 1 到 32 条指令，支持整数和浮点 ABI 名称、标签、十六进制、二进制、十进制立即数和行注释。可使用 NOP、MV、NOT、NEG、J、JR、RET、BEQZ、BNEZ、常用 CSR 别名及能展开为单条 ADDI 的 LI。
- 单发射顺序执行，IF / ID / EX / MEM / WB 各一拍，乘除、浮点和向量运算也只占一拍 EX。寄存器同周期先写后读，存储数据在 EX 采样。分支默认顺序取指，在 EX 决定是否冲刷。
- PC 从 0 起，偏移按字节计，xN 初始为 4 × N。指令与数据存储分离。小端内存允许非对齐读写。地址 0、4、8、16、20、40、44 分别预置字值 42、24、12、100、64、123、128，其他位置为 0。
- fN 初始为单精度 N，使用 64 位寄存器和 NaN 装箱。动态舍入采用 RNE，转整数支持其他舍入模式。未模拟浮点异常标志。
- 向量寄存器初始全零，VLEN = 128，SEW = 32，LMUL = 1，默认 vl = 4。v0.t 使用 v0 的最低若干位，未选中和超出 vl 的元素保留原值。
- 编解码识别 460 个 CSR 名称。模拟支持 mscratch、sscratch、cycle、time、instret 及三个计数器的高半部。time 按模拟周期推进。未模拟多核同步、缓存、特权级或异常处理。ECALL、EBREAK 和无效跳转停止取指。每次计算最多 160 周期。

## 本地运行

使用 Node.js 24 和 npm。

```sh
npm ci
npm run dev
```

访问 http://localhost:3000/ 。代码入口见 [指令定义与编解码](src/isa.ts)、[扩展模块](src/extensions/) 和 [逐周期模拟器](src/cpu.ts)。

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

如已有 /usr/bin/chromium，可以跳过浏览器安装。浏览器测试默认启动本地开发服务器，也可以通过 BASE_URL 测试部署后的站点。

## 编码来源与复核

参考 [RISC-V 非特权架构规范](https://docs.riscv.org/reference/isa/unpriv/unpriv-index.html)、[特权架构规范](https://docs.riscv.org/reference/isa/priv/priv-index.html) 和 [寄存器调用约定](https://riscv-non-isa.github.io/riscv-elf-psabi-doc/)。扩展指令编码掩码和 CSR 名称来自 [riscv/riscv-opcodes](https://github.com/riscv/riscv-opcodes/tree/a97ddb2afb310d34f681ef0e41845a4130b5decb)。生成文件已随仓库提交，日常构建无需 Python 或网络下载指令数据。

可用 Python 3.9+ 从固定版本重新生成。下列最后一步为独立校验，使用 GNU binutils 2.44 的 riscv64-unknown-elf-as 和 objcopy 逐条汇编示例。工具前缀可通过 CROSS_COMPILE 指定。

```sh
git clone https://github.com/riscv/riscv-opcodes.git ../riscv-opcodes
git -C ../riscv-opcodes checkout a97ddb2afb310d34f681ef0e41845a4130b5decb
python3 scripts/import-opcodes.py ../riscv-opcodes
npm run test:gnu
```

## 发布

Cloudflare Workers Builds 监听本仓库 main 分支，运行 `npm test && npm run build`，通过后执行 `npm run deploy`，将 dist 目录作为静态资源发布到 riscv-lab。部署凭据由 Cloudflare 管理。运行时配置见 [cloudflare.config.ts](cloudflare.config.ts)。

前端使用 React、TypeScript、Vite、Lucide、Inter 和 JetBrains Mono。[第三方许可](public/third-party.txt)
