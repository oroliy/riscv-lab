import { useState } from 'react'
import { ArrowRight, Binary, BookOpen, ChevronRight, CircleX, CodeXml, Cpu, Search, X } from 'lucide-react'
import { abi, all, assemble, bits, decode, example, fields, hex, roles, syntax, type Inst } from './isa'
import { Assembly, CopyButton, Dropdown, Modal } from './shared'

function FieldView({ inst }: { inst: Inst }) {
  return (
    <div className="fields">
      {fields(inst).map(({ name, width, hi, lo, bin }) => (
        <div
          key={hi}
          style={{ flexGrow: width + 2 }}
          data-stage={
            name === 'opcode'
              ? 0
              : name === 'rd'
                ? 4
                : name === 'rs1'
                  ? 1
                  : name === 'rs2'
                    ? 2
                    : name.startsWith('funct')
                      ? 5
                      : 3
          }
        >
          <small>{hi === lo ? hi : hi + ' – ' + lo}</small>
          <div>
            <b>{name}</b>
            <code>{bin}</code>
          </div>
        </div>
      ))}
    </div>
  )
}
function InstInfo({ inst }: { inst: Inst }) {
  const { d } = inst
  return (
    <>
      <div className="ref-intro">
        <h2>
          <code>{d.name}</code>
          {d.title}
        </h2>
        <span className="badge">{d.group === '乘除' ? 'RV32M' : 'RV32I'}</span>
        <span className="badge">{d.fmt} 型</span>
      </div>
      <p>{d.detail}</p>
      <div className="formula">
        <code>{syntax(d)}</code>
        <code>{d.op}</code>
      </div>
      <div className="detail-line">
        <Assembly text={inst.text} />
        <div>
          <code>{hex(inst.word)}</code>
          <CopyButton text={hex(inst.word)} />
        </div>
      </div>
      <FieldView inst={inst} />
    </>
  )
}
export function InstructionDialog({
  inst,
  close,
  convert,
  run,
}: {
  inst: Inst
  close: () => void
  convert: () => void
  run: () => void
}) {
  return (
    <Modal title="指令详情" close={close}>
      <InstInfo inst={inst} />
      <div className="buttons">
        <button onClick={run}>
          <Cpu />
          单条模拟
        </button>
        <button className="primary" onClick={convert}>
          <Binary />
          查看编解码
        </button>
      </div>
    </Modal>
  )
}
export function Reference({ showInst }: { showInst: (i: Inst) => void }) {
  const [key, search] = useState(''),
    [group, setGroup] = useState('全部'),
    [fmt, setFmt] = useState('全部格式')
  const list = all.filter(
    (d) =>
      (fmt === '全部格式' || fmt === d.fmt + ' 型') &&
      (group === '全部' || d.group === group) &&
      [
        d.name,
        d.title,
        d.group,
        d.op,
        syntax(d),
        d.group === '乘除' ? 'RV32M' : 'RV32I',
        bits(d.opcode, 7),
      ].some((v) => v.toLowerCase().includes(key.trim().toLowerCase())),
  )
  return (
    <>
      <div className="page-heading">
        <h1>
          指令速查<span className="badge">RV32IM</span>
        </h1>
        <span className="muted">共 {list.length} 条指令</span>
      </div>
      <section className="panel reference">
        <div className="search-bar">
          <div className="search">
            <Search />
            <input
              aria-label="搜索指令"
              placeholder="搜索助记符、中文名称或操作码"
              value={key}
              onChange={(e) => search(e.target.value)}
            />
            {key && (
              <button className="icon" onClick={() => search('')} aria-label="清空搜索">
                <X />
              </button>
            )}
          </div>
          <Dropdown
            selected={fmt}
            label="指令格式"
            set={setFmt}
            values={['全部格式', ...'RISBUJ'.split('').map((x) => x + ' 型')]}
          />
        </div>
        <div className="filters">
          {['全部', ...new Set(all.map((d) => d.group))].map((g) => (
            <button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        <div className="ref-row col-label">
          <span>指令</span>
          <span>名称</span>
          <span>格式</span>
          <span>汇编语法</span>
          <span>操作</span>
          <span />
        </div>
        {list.map((d) => (
          <button className="ref-row" key={d.name} onClick={() => showInst(assemble(example(d)))}>
            <code>{d.name}</code>
            <span>{d.title}</span>
            <span data-stage={'RISBUJ'.indexOf(d.fmt)}>
              <i>{d.fmt}</i>
            </span>
            <code>{syntax(d)}</code>
            <code>{d.op}</code>
            <ChevronRight />
          </button>
        ))}
        {!list.length && (
          <div className="empty">
            <CircleX />
            没有匹配的指令
            <button
              onClick={() => {
                search('')
                setGroup('全部')
                setFmt('全部格式')
              }}
            >
              清除筛选
            </button>
          </div>
        )}
      </section>
    </>
  )
}
export function Converter({ init, run }: { init: Inst; run: (inst: Inst) => void }) {
  const [machine, mode] = useState(false)
  const [value, change] = useState(init.text)
  let inst: Inst | undefined,
    error = ''
  try {
    const s = value.trim().replace(/[\s_]/g, '')
    if (!machine) inst = assemble(value)
    else if (/^(0b)?[01]{32}$/i.test(s)) inst = decode(parseInt(s.replace(/^0b/i, ''), 2))
    else if (/^(0x)?[0-9a-f]{8}$/i.test(s)) inst = decode(parseInt(s, 16))
    else throw Error('需要 8 位十六进制或 32 位二进制数字')
  } catch (e) {
    error = (e as Error).message
  }
  function select(next: boolean) {
    if (next === machine) return
    mode(next)
    change(next ? hex((inst || init).word) : decode((inst || init).word).text)
  }
  return (
    <>
      <div className="page-heading">
        <h1>
          指令编解码<span className="badge">32 bit</span>
        </h1>
      </div>
      <section className="panel converter">
        <div className="tabs">
          <button aria-pressed={!machine} onClick={() => select(false)}>
            <CodeXml />
            汇编转机器码
          </button>
          <button aria-pressed={machine} onClick={() => select(true)}>
            <Binary />
            机器码转汇编
          </button>
        </div>
        <div className="convert-body">
          <label>
            {machine ? '输入机器码（十六进制或二进制）' : '输入汇编指令（RV32IM）'}
            <input
              className="code-input"
              spellCheck="false"
              value={value}
              onChange={(e) => change(e.target.value)}
              placeholder={machine ? '0x003100B3' : 'ADD x1, x2, x3'}
            />
          </label>
          <div className="samples">
            示例{' '}
            {['ADD x1, x2, x3', 'LW a0, 8(sp)', 'BEQ x1, x2, -8', 'MUL x5, x6, x7'].map((line) => {
              const s = machine ? hex(assemble(line).word) : line
              return (
                <button key={s} onClick={() => change(s)}>
                  {s}
                </button>
              )
            })}
          </div>
          {error && <p className="error">{error}</p>}
          {inst && (
            <>
              <div className="results">
                {[
                  [machine ? '汇编' : '十六进制', machine ? inst.text : hex(inst.word)],
                  ['二进制', bits(inst.word)],
                ].map(([title, t]) => (
                  <div key={title}>
                    <small>{title}</small>
                    <div>
                      <code>{t}</code>
                      <CopyButton text={t} />
                    </div>
                  </div>
                ))}
              </div>
              <h2>
                <Binary />
                指令字段
              </h2>
              <FieldView inst={inst} />
              <div className="summary">
                <div>
                  <h2>
                    <BookOpen />
                    {inst.d.name} · {inst.d.title}
                    <span className="badge">{inst.d.fmt} 型</span>
                  </h2>
                  <p>{inst.d.detail}</p>
                  <code>{inst.d.op}</code>
                </div>
                <button className="primary" onClick={() => run(inst)}>
                  <Cpu />
                  单条模拟
                  <ArrowRight />
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}
export function Registers({
  regs,
  index,
  previous,
  back,
}: {
  regs: number[]
  index: number
  previous?: number[]
  back: () => void
}) {
  const [format, set] = useState('十六进制')
  return (
    <>
      <div className="page-heading">
        <h1>
          寄存器表<span className="badge">周期 {index + 1}</span>
        </h1>
        <div className="actions">
          <Dropdown
            values={['十六进制', '有符号十进制', '无符号十进制']}
            label="显示格式"
            set={set}
            selected={format}
          />
          <button onClick={back}>
            返回模拟器
            <ArrowRight />
          </button>
        </div>
      </div>
      <section className="panel registers">
        <div className="heading">
          <h2>
            <Cpu />
            通用寄存器
          </h2>
          <span className="muted">高亮表示本周期值发生变化</span>
        </div>
        <div className="reg-grid">
          {[0, 16].map((start) => (
            <div key={start}>
              <div className="reg-row col-label">
                <span>编号</span>
                <span>ABI</span>
                <span>用途</span>
                <span>值</span>
              </div>
              {regs.slice(start, start + 16).map((x, k) => {
                const i = start + k
                return (
                  <div key={i} className={'reg-row ' + (previous && x !== previous[i] ? 'changed' : '')}>
                    <code>x{i}</code>
                    <code>{abi[i]}</code>
                    <span>{roles[i]}</span>
                    <code>{format === '十六进制' ? hex(x) : format === '无符号十进制' ? x >>> 0 : x}</code>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
