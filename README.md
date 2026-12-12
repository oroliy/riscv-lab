# RISC-V Lab

[在线模拟](https://riscv-lab.liygfg.workers.dev/) · [指令速查](https://riscv-lab.liygfg.workers.dev/#instructions) · [指令编解码](https://riscv-lab.liygfg.workers.dev/#codec) · [寄存器表](https://riscv-lab.liygfg.workers.dev/#registers)

用五级流水线观察一条 RISC-V 指令从取指到写回的过程。汇编、解码和模拟在浏览器中完成，程序内容无需发送到服务器。

![基础指令流第 5 周期，五个阶段同时工作](docs/pipeline.png)

## 三个小实验

1. 选择「基础指令流」，按 ← 回到周期 4。SUB 需要上一条 ADD 算出的 x1。点击 EX 查看前递值，再关闭数据前递，比较总周期数从 10 变成 16 的原因。
2. 选择「加载后使用」并开启前递。到周期 4，LW 正在读内存，ADD 还不能执行，EX 留出一个气泡。到周期 5，前递路径把 x1 的值 42 送入 EX。
3. 选择「分支与冲刷」。在周期 4，BEQ 比较两份相同的 x1，下一周期从 target 取指。查看时序图，被划掉的两行不会写回寄存器。

点击时序图中的指令可查看汇编语法、语义、机器码和各字段。点击周期数字跳转，点击色块查看当时的操作。寄存器表随所选周期更新。

## 范围与约定

- 覆盖 RV32I 的 40 条基础指令和 M 扩展的 8 条乘除指令。参考 [RISC-V 非特权架构规范](https://docs.riscv.org/reference/isa/unpriv/unpriv-index.html) 与 [寄存器调用约定](https://riscv-non-isa.github.io/riscv-elf-psabi-doc/)。
- 编辑器接受 1 到 32 条指令，支持 x0–x31、ABI 名称、标签、十六进制、二进制、十进制立即数和行注释。支持 NOP、MV、NOT、NEG、J、JR、RET、BEQZ、BNEZ 及可展开为单条 ADDI 的 LI。
- 单发射顺序执行，IF / ID / EX / MEM / WB 各一拍，乘除法简化为单拍 EX。寄存器同周期先写后读，存储数据在 EX 采样。分支默认顺序取指，在 EX 决定是否冲刷。指令与数据存储分离。
- PC 从 0 起，偏移按字节计，xN 初始为 4 × N。小端内存允许非对齐读写。地址 0、4、8、16、20、40、44 分别预置字值 42、24、12、100、64、123、128，其他位置为 0。
- 用于教学，未模拟缓存、特权级或异常处理。ECALL、EBREAK 和无效跳转停止取指。为避免无限循环，每次计算最多 160 周期。

## 本地运行

使用 Node.js 24 和 npm。

```sh
npm ci
npm run dev
```

访问 http://localhost:3000/ 。修改指令时，可从 [指令定义与编解码](src/isa.ts) 和 [逐周期模拟器](src/cpu.ts) 开始。

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

如已有 /usr/bin/chromium，可以跳过浏览器安装。浏览器测试默认启动本地开发服务器，也可以通过 BASE_URL 测试部署后的站点。

## 发布

Cloudflare Workers Builds 监听本仓库 main 分支，运行 `npm test && npm run build`，通过后执行 `npm run deploy`，将 dist 目录作为静态资源发布到 riscv-lab。部署凭据由 Cloudflare 管理。运行时配置见 [cloudflare.config.ts](cloudflare.config.ts)。

前端使用 React、TypeScript、Vite、Lucide、Inter 和 JetBrains Mono。[第三方许可](public/third-party.txt)
