import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  BookOpen,
  ChartNoAxesGantt,
  Check,
  CircleHelp,
  Clock3,
  Cpu,
  Gauge,
  Layers3,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SquarePen,
  Zap,
} from 'lucide-react'
import { regName } from './extensions/execute'
import { hex, type Inst } from './isa'
import { parseProgram, presets, read, stages, type Simulation } from './cpu'
import { QuickInput, useQuickEdit } from './QuickInput'
import { Chip } from './Chip'
import { Assembly, Dropdown, Modal } from './shared'

interface Props {
  sim: Simulation
  code: string
  edit: (s: string) => void
  index: number
  seek: (index: number) => void
  helpOpen: boolean
  forwarding: boolean
  setForwarding: (on: boolean) => void
  showInst: (inst: Inst) => void
  openRegs: () => void
  guide: () => void
}
function Editor({ code, edit, close }: { code: string; edit: (s: string) => void; close: () => void }) {
  const { value: draft, input, actions, shortcuts } = useQuickEdit<HTMLTextAreaElement>(code)
  let error = '',
    n = 0
  try {
    n = parseProgram(draft).length
  } catch (e) {
    error = (e as Error).message
  }
  return (
    <Modal title="编辑指令" close={close}>
      <div className="program-input">
        <div className="edit-bar">
          <span>每行一条，可加 # 注释</span>
          {actions}
        </div>
        <textarea
          {...input}
          aria-label="汇编程序"
          spellCheck="false"
          autoCapitalize="none"
          autoCorrect="off"
          placeholder="输入汇编指令，或点按下方的快捷按钮"
        />
        <div className="edit-status" role="status">
          {!draft.trim() ? (
            <span>请输入至少一条指令</span>
          ) : error ? (
            <span className="error">{error}</span>
          ) : (
            <span className="ok">
              <Check />
              语法检查通过
            </span>
          )}
          <span>{error && draft.trim() ? '最多 32 条' : n + ' / 32 条'}</span>
        </div>
        <QuickInput {...shortcuts} multiline />
      </div>
      <div className="buttons">
        <button onClick={close}>取消</button>
        <button
          className="primary"
          disabled={!!error}
          onClick={() => {
            edit(draft.trim())
            close()
          }}
        >
          应用并重置
        </button>
      </div>
    </Modal>
  )
}
function Timing({
  sim,
  index,
  seek,
  showInst,
  choose,
  expanded = false,
}: {
  sim: Simulation
  index: number
  seek: (i: number) => void
  showInst: Props['showInst']
  choose: (col: number, stage: number) => void
  expanded?: boolean
}) {
  const { rows, frames } = sim
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const col = el.querySelector('thead .current') as HTMLElement
    const leading = (el.querySelector('th') as HTMLElement).offsetWidth
    if (
      col.offsetLeft < el.scrollLeft + leading + 1 ||
      col.offsetLeft + col.offsetWidth > el.scrollLeft + el.clientWidth
    )
      el.scrollLeft = col.offsetLeft - (el.clientWidth + leading - col.offsetWidth) * 0.5
    const activeRow = el.querySelector('td.current .block')?.parentElement
    if (
      activeRow &&
      (activeRow.offsetTop < el.scrollTop + 42 || activeRow.offsetTop + 46 > el.scrollTop + el.clientHeight)
    )
      el.scrollTop = activeRow.offsetTop - 55
  }, [index, sim])
  return (
    <div className={'table-wrap' + (expanded ? ' expanded' : '')} ref={box}>
      <table className={rows.some((r) => r.inst.text.length > 19) ? 'timing long-program' : 'timing'}>
        <thead>
          <tr>
            <th>
              <div>
                指令 <span>/</span> 周期
              </div>
            </th>
            {frames.map((_, c) => (
              <th key={c} className={c === index ? 'current' : ''}>
                <button onClick={() => seek(c)} title={'跳至周期 ' + (c + 1)}>
                  {c + 1}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ inst, flushed }, r) => (
            <tr key={r}>
              <th className={flushed ? 'flushed' : ''}>
                <button
                  title={(flushed ? '已冲刷 · ' : '') + inst.text + ' · 查看指令详情'}
                  onClick={() => showInst(inst)}
                >
                  <span>{String(r + 1).padStart(2, '0')}</span>
                  <Assembly text={inst.text} />
                </button>
              </th>
              {frames.map((frame, c) => {
                const stage = frame.slots.indexOf(r)
                const held = frame.holds && stage < 2,
                  killed = !!frame.redirect && stage < 2
                const label = stage === -1 ? '' : killed ? '冲刷' : held ? '停顿' : stages[stage].id
                return (
                  <td
                    key={c}
                    onClick={() => seek(c)}
                    className={(c === index ? 'current ' : '') + (c > index ? 'future' : '')}
                  >
                    {stage !== -1 && (
                      <button
                        data-stage={stage}
                        className={'block ' + (killed ? 'killed' : held ? 'held' : '')}
                        onClick={(ev) => {
                          ev.stopPropagation()
                          choose(c, stage)
                        }}
                        title={'周期 ' + (c + 1) + ' · ' + stages[stage].label + ' · ' + frame.notes[stage]}
                      >
                        {label}
                      </button>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function StageInfo({
  sim,
  index,
  stage,
  close,
  showInst,
}: {
  sim: Simulation
  index: number
  stage: number
  close: () => void
  showInst: Props['showInst']
}) {
  const frame = sim.frames[index],
    row = sim.rows[frame.slots[stage]],
    s = stages[stage]
  return (
    <Modal close={close} title={'周期 ' + (index + 1) + ' · ' + s.id + ' ' + s.label}>
      <div className="detail-hero" data-stage={stage}>
        <Chip stage={stage} />
        <div>
          <h3>{s.name}</h3>
          <p>{s.desc}</p>
        </div>
      </div>
      {row && (
        <div className="detail-line">
          <Assembly text={row.inst.text} />
          <code>PC {hex(row.pc)}</code>
        </div>
      )}
      <p className="explain">{frame.notes[stage]}</p>
      {stage === 2 &&
        frame.forward.map((x) => (
          <div key={x.reg} className="ok">
            <Zap size={16} />
            数据前递 <code>{x.detail}</code>
          </div>
        ))}
      {row && (
        <div className="buttons">
          <button className="primary" onClick={() => showInst(row.inst)}>
            <BookOpen />
            指令详情
            <ArrowRight />
          </button>
        </div>
      )}
    </Modal>
  )
}
function Status({ sim, index, openRegs }: { sim: Simulation; index: number; openRegs: () => void }) {
  const f = sim.frames[index]
  const mem = sim.rows[f.slots[3]]
  const address = mem && [3, 35, 7, 39, 47].includes((mem.inst.expanded || mem.inst).d.opcode) ? mem.addr : 0
  return (
    <section className="panel status">
      <div className="heading">
        <h2>
          <Cpu />
          周期解读
        </h2>
        <button className="link" onClick={openRegs}>
          寄存器状态
          <ArrowRight size={16} />
        </button>
      </div>
      <div className="status-body">
        <div>
          {f.stall && <p className="warning">数据冒险 · {f.stall}</p>}
          {f.redirect && <p className="warning">控制冒险 · {f.redirect}</p>}
          {f.forward.map((x) => (
            <div className="ok" key={x.reg}>
              <ArrowRightLeft size={16} />
              数据前递 <code>{x.detail}</code>
            </div>
          ))}
          {f.notes.map((x, n) =>
            f.slots[n] >= 0 || (n === 2 && f.bubble) ? (
              <p key={n} data-stage={n}>
                <b>{stages[n].id}</b>
                {x}
              </p>
            ) : null,
          )}
          {index === sim.frames.length - 1 && sim.stop && <p className="warning">{sim.stop}</p>}
        </div>
        <div className="metrics">
          <div>
            <span>已完成指令</span>
            <strong>{f.completed}</strong>
          </div>
          <div>
            <span>总停顿周期</span>
            <strong>{sim.stalls}</strong>
          </div>
          <div>
            <span>总冲刷指令</span>
            <strong>{sim.rows.filter((r) => r.flushed).length}</strong>
          </div>
          <div>
            <span>内存 M[{hex(address)}]</span>
            <strong>{read(f.memory, address)}</strong>
          </div>
        </div>
      </div>
    </section>
  )
}
export function Pipeline({
  sim,
  code,
  edit,
  index,
  seek,
  helpOpen,
  forwarding,
  setForwarding,
  showInst,
  openRegs,
  guide,
}: Props) {
  const [running, play] = useState(false),
    [speed, setSpeed] = useState('1×')
  const [dialog, setDialog] = useState<number | 'editor' | 'chart' | null>(null)
  const total = sim.frames.length,
    frame = sim.frames[index]
  const preset = presets.find((p) => p.code === code)
  const go = (n: number) => {
    play(false)
    seek(Math.max(0, Math.min(n, total - 1)))
  }
  function toggle() {
    if (index === total - 1) seek(0)
    play(!running)
  }
  function open(id: typeof dialog) {
    play(false)
    setDialog(id)
  }
  useEffect(() => {
    if (!running || helpOpen) return
    if (index === total - 1) {
      play(false)
      return
    }
    const timer = setTimeout(() => seek(index + 1), 1000 / parseFloat(speed))
    return () => clearTimeout(timer)
  }, [running, index, total, speed, seek, helpOpen])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        document.querySelector('dialog[open],.menu') ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement
      )
        return
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        toggle()
      }
      if (e.key === 'ArrowLeft') go(index - 1)
      if (e.key === 'ArrowRight') go(index + 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const inspect = (inst: Inst) => {
    open(null)
    showInst(inst)
  }
  const timing = {
    sim,
    index,
    seek: go,
    showInst: inspect,
    choose: (col: number, stage: number) => {
      go(col)
      open(stage)
    },
  }
  const close = () => open(null)
  const action = (title: string, element: ReactNode, onClick: () => void, disabled = false) => (
    <button className="icon control" onClick={onClick} disabled={disabled} title={title} aria-label={title}>
      {element}
    </button>
  )
  return (
    <>
      <div className="page-heading">
        <h1>
          五级流水线模拟器
          <span className="badge">
            RV32 · {Array.from(new Set(sim.rows.map((r) => r.inst.d.ext))).join(' / ')}
          </span>
        </h1>
        <div className="actions">
          <Dropdown
            label="示例程序"
            icon={<Layers3 />}
            values={presets.map((p) => p.title)}
            selected={preset?.title || '自定义程序'}
            set={(s) => {
              play(false)
              edit(presets.find((p) => p.title === s)!.code)
            }}
          />
          <button onClick={() => open('editor')}>
            <SquarePen />
            编辑指令
          </button>
        </div>
      </div>
      <section className="panel simulator" aria-label="流水线视图">
        <div className={'stages' + (running ? ' running' : '')}>
          {stages.map(({ id, label }, stage) => {
            const row = sim.rows[frame.slots[stage]]
            const inactive = !row
            const signal = frame.forward.find((f) => f.from === stage)
            const state =
              stage === 2 && frame.bubble
                ? '气泡'
                : stage < 2 && frame.redirect && row
                  ? '冲刷'
                  : stage < 2 && frame.holds && row
                    ? '停顿'
                    : ''
            return (
              <button
                data-stage={stage}
                key={id}
                className={'stage' + (inactive ? ' idle' : '')}
                title={label + ' · ' + frame.notes[stage]}
                onClick={() => open(stage)}
              >
                {signal && (
                  <span
                    className={'bypass from-' + stage + (frame.forward.length > 1 ? ' double' : '')}
                    title={signal.detail}
                  >
                    <b>前递 {regName(signal.reg)}</b>
                  </span>
                )}
                <div className="stage-label">
                  <b>{id}</b>
                  {label}
                </div>
                <Chip stage={stage} />
                <div
                  className={
                    'ins' + (state ? ' special' : '') + (row && row.inst.text.length > 22 ? ' long-line' : '')
                  }
                  key={row ? frame.slots[stage] : -1}
                >
                  {state && <small>{state}</small>}
                  {row ? <Assembly text={row.inst.text} /> : !state ? '空闲' : null}
                </div>
                {stage !== 4 && (
                  <span
                    className={
                      'connector' + (!row || (stage < 2 && (frame.stall || frame.redirect)) ? ' stopped' : '')
                    }
                  >
                    <i />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="controls">
          <div className="transport">
            <button className="primary run" onClick={toggle}>
              {running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              {running ? '暂停' : index === total - 1 ? '重播' : '播放'}
            </button>
            {action('上一周期', <SkipBack />, () => go(index - 1), !index)}
            {action('下一周期', <SkipForward />, () => go(index + 1), index === total - 1)}
            {action('重置', <RotateCcw />, () => go(0))}
            <span className="divider" />
            <Dropdown
              label="播放速度"
              compact
              values={['0.25×', '0.5×', '1×', '1.5×', '2×', '4×']}
              selected={speed}
              icon={<Gauge />}
              set={setSpeed}
            />
          </div>
          <div className="progress">
            <span>
              <Clock3 />
              周期 <b>{index + 1}</b>
              <span>/</span>
              <code>{total}</code>
            </span>
            <input
              aria-label="当前周期"
              style={{ '--value': (100 * index) / (total - 1) + '%' } as CSSProperties}
              type="range"
              min="1"
              max={total}
              value={index + 1}
              onChange={(e) => go(+e.target.value - 1)}
            />
          </div>
          <div className="forward">
            <span className="divider" />
            <button
              className="hint"
              title="了解数据前递"
              onClick={() => {
                play(false)
                guide()
              }}
            >
              数据前递 <CircleHelp size={15} />
            </button>
            <button
              className="switch"
              role="switch"
              aria-label="数据前递"
              aria-checked={forwarding}
              onClick={() => {
                play(false)
                setForwarding(!forwarding)
              }}
            />
          </div>
        </div>
      </section>
      <section className="panel chart">
        <div className="heading">
          <h2>
            <ChartNoAxesGantt />
            流水线时序图
          </h2>
          <div className="legend">
            {stages.map((s, i) => (
              <span key={i} data-stage={i}>
                <i />
                {s.id}
              </span>
            ))}
            <span className="divider" />
            {action('放大时序图', <Maximize2 />, () => open('chart'))}
          </div>
        </div>
        <Timing {...timing} />
      </section>
      <Status sim={sim} index={index} openRegs={openRegs} />
      {dialog === 'editor' && <Editor code={code} edit={edit} close={close} />}
      {dialog === 'chart' && (
        <Modal wide title="流水线时序图" close={close}>
          <Timing {...timing} expanded />
        </Modal>
      )}
      {typeof dialog === 'number' && (
        <StageInfo index={index} sim={sim} stage={dialog} close={close} showInst={inspect} />
      )}
    </>
  )
}
