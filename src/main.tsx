import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Binary, BookOpen, CircleHelp, Cpu, Moon, Sun, Workflow } from 'lucide-react'
import { Pipeline } from './Pipeline'
import { Converter, InstructionDialog, Reference, Registers } from './Reference'
import { Modal } from './shared'
import { parseProgram, presets, simulate } from './cpu'
import { assemble, decode, type Inst } from './isa'
import './style.css'

const tabs = [
  { id: 'pipeline', title: '流水线模拟', Icon: Workflow },
  { id: 'instructions', title: '指令速查', Icon: BookOpen },
  { id: 'codec', title: '指令编解码', Icon: Binary },
  { id: 'registers', title: '寄存器表', Icon: Cpu },
]
const current = () => tabs.find((t) => t.id === location.hash.slice(1)) || tabs[0]
function Guide({ close }: { close: () => void }) {
  return (
    <Modal title="使用指南" close={close}>
      <div className="guide">
        <h3>从第 5 个周期开始</h3>
        <p>
          初始示例停在五级流水线同时工作的时刻。点击重置回到周期 1，再点击播放。也可以拖动进度条或按 ← →
          单步查看。点击芯片或时序色块可查看该阶段做了什么。
        </p>
        <h3>对比数据前递与停顿</h3>
        <p>
          前递把尚未写回的结果直接送到执行级。图中回指 EX 的箭头标明前递的寄存器。选择“加载后使用”，观察 LW 在
          MEM 结束时才有数据，紧随的 ADD 仍需等待一拍。关闭前递后，译码要等到写回周期才能读取新值。分支在 EX
          判定，跳转时冲刷 IF 和 ID。
        </p>
        <h3>快捷输入</h3>
        <p>
          在「编辑指令」里点按指令按钮，可在当前行下方插入示例。选中整行再点按即可替换。切换到「寄存器」或「立即数」，在「替换位置」选中要改的参数。编辑区支持撤销、重做和清空，点击「应用并重置」后程序才会生效。
        </p>
        <h3>编辑程序</h3>
        <p>
          在指令速查中选择「仅看可模拟」，可查看流水线支持的扩展。压缩指令占 2
          字节，可以和普通指令混排。支持标签与 NOP、MV、NOT、NEG、J、JR、RET、BEQZ、BNEZ 和 12
          位有符号立即数的 LI。单条模拟会替换当前程序。程序起始 PC 为 0，分支偏移以字节计。
        </p>
        <h3>扩展与寄存器</h3>
        <p>
          在示例菜单中选择原子读改写、浮点乘加或向量逐元素加法。寄存器表可切换整数、浮点、向量与
          CSR。浮点寄存器 fN 初始为单精度 N，向量各元素初始为零。
        </p>
        <p>
          流水线采用单核模型，原子指令演示内存更新与保留集，不模拟多核同步。浮点运算默认就近舍入、偶数优先，不记录异常标志。向量采用
          e32、m1，VLEN 为 128 位，默认 vl = 4。使用 v0.t 时按 v0 的低位筛选元素，未选中和超出 vl
          的位置保留原值。CSR 可访问 mscratch、sscratch 和基础只读计数器。
        </p>
        <p>部分扩展和 RV64 专属指令只提供速查与编解码。在详情页可查看支持范围。</p>
        <h3>模型假设</h3>
        <p>
          这是单发射、顺序执行的教学模型。每级一拍，乘除法也占一拍。指令与数据存储分离，寄存器先写后读，存储指令的数据在
          EX 采样。xN 初值为 4 × N，小端内存地址 0、4、8、16、20、40、44 的初始字值依次为
          42、24、12、100、64、123、128，其余为 0。
        </p>
        <p>
          未建模缓存、特权级和异常处理。数据允许非对齐访问。ECALL、EBREAK 或无效跳转将停止取指。单次演示最多
          160 周期。
        </p>
        <a
          href="https://docs.riscv.org/reference/isa/unpriv/unpriv-index.html"
          target="_blank"
          rel="noreferrer"
        >
          RISC-V 非特权指令集规范 ↗
        </a>{' '}
        ·{' '}
        <a href="./third-party.txt" target="_blank" rel="noreferrer">
          第三方许可 ↗
        </a>
      </div>
    </Modal>
  )
}
// Only branch and jump labels need resolution when leaving the program.
// Other instructions may share a word with a different mnemonic (ORI / PREFETCH.I).
function standalone(inst: Inst) {
  const { fmt } = (inst.expanded ?? inst).d
  return fmt === 'B' || fmt === 'J' ? decode(inst.word) : inst
}
function App() {
  const [tab, select] = useState(current)
  const [source, update] = useState(presets[0].code)
  const [index, seek] = useState(4)
  const [on, toggle] = useState(true)
  const [dark, theme] = useState(() => {
    try {
      return localStorage.getItem('theme') === 'dark'
    } catch {
      return false
    }
  })
  const [info, show] = useState<Inst | null>(null)
  const [input, setInput] = useState(() => assemble('ADD x1, x2, x3'))
  const [guide, help] = useState(false)
  const sim = useMemo(() => simulate(parseProgram(source), on), [source, on])
  const cycle = Math.min(index, sim.frames.length - 1)
  const change = (id: string) => {
    location.hash = id
  }
  useEffect(() => {
    const route = () => {
      select(current())
      show(null)
      help(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [])
  useEffect(() => {
    document.title = tab.title + ' · RISC-V Lab'
  }, [tab])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light')
    } catch {
      /* Storage is optional. */
    }
  }, [dark])
  const edit = (s: string) => {
    update(s)
    seek(0)
  }
  const run = (inst: Inst) => {
    edit(standalone(inst).text)
    change('pipeline')
    show(null)
    window.scrollTo(0, 0)
  }
  return (
    <>
      <header>
        <div className="shell topbar">
          <a href="#pipeline" className="logo">
            <img src="./logo.svg" alt="" />
            <strong>
              RISC-V <span>Lab</span>
            </strong>
          </a>
          <nav>
            {tabs.map(({ id, Icon, title }) => (
              <a key={id} href={'#' + id} aria-current={tab.id === id ? 'page' : undefined}>
                <Icon />
                {title}
              </a>
            ))}
          </nav>
          <div className="tools">
            <button className="icon" title="使用指南" aria-label="使用指南" onClick={() => help(true)}>
              <CircleHelp />
            </button>
            <button
              className="icon"
              title={dark ? '切换浅色' : '切换深色'}
              aria-label="切换主题"
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <span className="divider" />
            <a
              className="icon"
              title="GitHub 仓库"
              aria-label="GitHub 仓库"
              href="https://github.com/oroliy/riscv-lab"
              rel="noreferrer"
              target="_blank"
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                <path d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.1.79-.25.79-.56v-2.16c-3.23.7-3.91-1.37-3.91-1.37-.53-1.34-1.3-1.7-1.3-1.7-1.05-.72.08-.71.08-.71 1.16.08 1.78 1.19 1.78 1.19 1.04 1.78 2.72 1.27 3.39.97.1-.75.4-1.27.74-1.56-2.58-.29-5.29-1.29-5.29-5.73 0-1.27.45-2.3 1.19-3.12-.12-.29-.51-1.47.11-3.08 0 0 .98-.32 3.2 1.19a11 11 0 0 1 5.8 0c2.22-1.51 3.2-1.19 3.2-1.19.62 1.61.23 2.79.11 3.08a4.5 4.5 0 0 1 1.2 3.12c0 4.46-2.72 5.43-5.31 5.72.42.36.79 1.07.79 2.16v3.19c0 .31.22.67.8.56A11.6 11.6 0 0 0 12 .7Z" />
              </svg>
            </a>
          </div>
        </div>
      </header>
      <main className="shell">
        {tab.id === 'pipeline' ? (
          <Pipeline
            code={source}
            edit={edit}
            sim={sim}
            index={cycle}
            seek={seek}
            helpOpen={guide}
            forwarding={on}
            setForwarding={(v) => {
              toggle(v)
              seek(Math.min(cycle, simulate(parseProgram(source), v).frames.length - 1))
            }}
            showInst={show}
            openRegs={() => change('registers')}
            guide={() => help(true)}
          />
        ) : tab.id === 'instructions' ? (
          <Reference showInst={show} />
        ) : tab.id === 'codec' ? (
          <Converter init={input} run={run} />
        ) : (
          <Registers
            frame={sim.frames[cycle]}
            previous={sim.frames[cycle - 1]}
            index={cycle}
            back={() => change('pipeline')}
          />
        )}
      </main>
      {info && (
        <InstructionDialog
          inst={info}
          close={() => show(null)}
          run={() => run(info)}
          convert={() => {
            setInput(standalone(info))
            show(null)
            change('codec')
          }}
        />
      )}
      {guide && <Guide close={() => help(false)} />}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
