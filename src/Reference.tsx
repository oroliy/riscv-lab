import { useState } from 'react'
import {
  ArrowRight,
  Binary,
  BookOpen,
  ChevronRight,
  CircleX,
  Layers3,
  CodeXml,
  Cpu,
  Search,
  X,
} from 'lucide-react'
import type { Frame } from './cpu'
import { runnable, unsupported } from './extensions/execute'
import { memberships } from './extensions/catalog'
import { floatValue } from './extensions/float'
import { fpAbi } from './operands'
import {
  abi,
  all,
  lengthOf,
  machineHex,
  type Def,
  assemble,
  bits,
  decode,
  example,
  fields,
  hex,
  roles,
  syntax,
  type Inst,
} from './isa'
import { QuickInput, useQuickEdit } from './QuickInput'
import { template } from './shortcuts'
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
        {memberships(d)
          .filter((e) => !['G', 'B', 'Zk', 'Zkn', 'Zks', 'Zvkn', 'Zvks'].includes(e))
          .map((e) => (
            <span key={e} className="badge">
              {e}
            </span>
          ))}
        <span className="badge">{d.fmt} 型</span>
        <span className="badge">{lengthOf(d) * 8} bit</span>
        {d.rv64 && <span className="badge">RV64</span>}
      </div>
      <p>{d.detail}</p>
      <div className="formula">
        <code>{syntax(d)}</code>
        <code>{d.op}</code>
      </div>
      <div className="detail-line">
        <Assembly text={inst.text} />
        <div>
          <code>{machineHex(inst)}</code>
          <CopyButton text={machineHex(inst)} />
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
      {unsupported(inst) && <p className="muted">{unsupported(inst)}</p>}
      <div className="buttons">
        <button disabled={!!unsupported(inst)} onClick={run}>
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
const families = [
  '全部',
  'I 基础',
  'M 乘除',
  'A 原子',
  'F / D 浮点',
  'C 压缩',
  'B 位操作',
  'V 向量',
  '密码',
  '系统',
  '特权',
  'RV64',
]

function family(d: Def) {
  if (d.ext === 'I') return 'I 基础'
  if (d.ext === 'M') return 'M 乘除'
  if (d.ext === 'Zawrs') return 'A 原子'
  return families.find((s) => s.endsWith(d.group)) || d.group
}
const searchable = all.map((d) => {
  const groups = memberships(d)
  return {
    d,
    groups,
    fields: [
      d.name,
      d.title,
      d.group,
      d.op,
      syntax(d),
      ...groups,
      bits(d.opcode, d.fmt === 'C' ? 2 : 7),
      d.rv64 ? 'rv64' : '',
      d.ext.length === 1 && !d.rv64 ? 'RV32' + d.ext : '',
    ]
      .join(' ')
      .toLowerCase(),
  }
})
const extensionNames = Array.from(new Set(searchable.flatMap((x) => x.groups))).sort()
export function Reference({ showInst }: { showInst: (i: Inst) => void }) {
  const [key, search] = useState(''),
    [group, setGroup] = useState('全部'),
    [fmt, setFmt] = useState('全部格式'),
    [extension, filter] = useState('全部扩展'),
    [only, restrict] = useState(false)
  const [limit, more] = useState(50)
  const q = key.trim().toLowerCase(),
    exact = extensionNames.find((e) => e.toLowerCase() === q)
  const list = searchable
    .filter(
      ({ d, fields, groups }) =>
        (!only || runnable(d)) &&
        (fmt === '全部格式' || fmt === d.fmt + ' 型') &&
        (extension === '全部扩展' || groups.includes(extension)) &&
        (group === '全部' || family(d) === group || (group === 'RV64' && d.rv64)) &&
        (exact ? groups.includes(exact) : fields.includes(q)),
    )
    .map((x) => x.d)
  function reset() {
    setGroup('全部')
    filter('全部扩展')
    setFmt('全部格式')
    restrict(false)
    search('')
    more(50)
  }
  return (
    <>
      <div className="page-heading library-title">
        <h1>
          指令速查<span className="badge">{list.length} 条</span>
        </h1>
        <label className="only">
          <button
            className="switch"
            aria-checked={only}
            role="switch"
            aria-label="仅看可模拟"
            onClick={() => {
              restrict(!only)
              more(50)
            }}
          />
          仅看可模拟
        </label>
      </div>
      <section className="panel reference">
        <div className="search-bar">
          <div className="search">
            <Search />
            <input
              aria-label="搜索指令"
              placeholder="搜索指令、扩展名、中文名称或操作码"
              value={key}
              onChange={(e) => {
                search(e.target.value)
                more(50)
              }}
            />
            {key && (
              <button className="icon" onClick={() => search('')} aria-label="清空搜索">
                <X />
              </button>
            )}
          </div>
          <Dropdown
            label="指令扩展"
            selected={extension}
            values={['全部扩展', ...extensionNames]}
            icon={<Layers3 />}
            set={(s) => {
              filter(s)
              setGroup('全部')
              more(50)
            }}
          />
          <Dropdown
            label="指令格式"
            selected={fmt}
            values={['全部格式', ...['R', 'I', 'S', 'B', 'U', 'J', 'R4', 'C', 'V'].map((x) => x + ' 型')]}
            set={(s) => {
              setFmt(s)
              more(50)
            }}
          />
        </div>
        <div className="filters">
          {families.map((g) => (
            <button
              key={g}
              aria-pressed={group === g && extension === '全部扩展'}
              onClick={() => {
                filter('全部扩展')
                setGroup(g)
                more(50)
              }}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="ref-row col-label">
          <span>指令</span>
          <span>名称</span>
          <span>扩展</span>
          <span>格式</span>
          <span>汇编语法</span>
          <span>操作</span>
          <span />
        </div>
        {list.slice(0, limit).map((d) => (
          <button className="ref-row" key={d.name} onClick={() => showInst(assemble(example(d)))}>
            <code>{d.name}</code>
            <span>
              {d.title}
              {d.rv64 && !d.ext.startsWith('RV64') && <small>RV64</small>}
            </span>
            <code className="tag">{d.ext}</code>
            <span data-stage={['R', 'I', 'S', 'B', 'U', 'J', 'R4', 'C', 'V'].indexOf(d.fmt) % 6}>
              <i>{d.fmt}</i>
            </span>
            <code>{syntax(d)}</code>
            <code>{d.op}</code>
            <ChevronRight />
          </button>
        ))}
        {limit < list.length && (
          <div className="load-more">
            <button onClick={() => more(limit + 100)}>
              显示更多指令（{limit} / {list.length}）
            </button>
          </div>
        )}
        {!list.length && (
          <div className="empty">
            <CircleX />
            没有匹配的指令<button onClick={reset}>清除筛选</button>
          </div>
        )}
      </section>
    </>
  )
}
export function Converter({ init, run }: { init: Inst; run: (inst: Inst) => void }) {
  const [machine, mode] = useState(false)
  const { value, input, actions, shortcuts, replace, reset } = useQuickEdit<HTMLInputElement>(init.text)
  let inst: Inst | undefined,
    error = ''
  try {
    const s = value.trim().replace(/[\s_]/g, '')
    if (!machine) inst = assemble(value)
    else if (/^(0b)?([01]{16}|[01]{32})$/i.test(s)) {
      const val = s.replace(/^0b/i, '')
      inst = decode(parseInt(val, 2), val.length as 16 | 32)
    } else if (/^(0x)?([0-9a-f]{4}|[0-9a-f]{8})$/i.test(s))
      inst = decode(parseInt(s, 16), s.replace(/^0x/i, '').length === 4 ? 16 : 32)
    else throw Error('请输入 4 或 8 位十六进制数字，或 16 或 32 位二进制数字')
  } catch (e) {
    error = (e as Error).message
  }
  function select(next: boolean) {
    if (next === machine) return
    mode(next)
    reset(next ? machineHex(inst || init) : decode((inst || init).word).text)
  }
  return (
    <>
      <div className="page-heading">
        <h1>
          指令编解码<span className="badge">16 / 32 bit</span>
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
          <div className="edit-bar">
            <label htmlFor="codec-input">{machine ? '输入机器码（十六进制或二进制）' : '输入汇编指令'}</label>
            {actions}
          </div>
          <input
            id="codec-input"
            {...input}
            autoCapitalize="none"
            autoCorrect="off"
            className="code-input"
            spellCheck="false"
            placeholder={machine ? '0x003100B3' : 'ADD x1, x2, x3'}
          />
          {machine ? (
            <div className="samples">
              示例{' '}
              {['ADD', 'LW', 'C.ADDI', 'AMOADD.W', 'FADD.S', 'VADD.VV', 'CSRRS'].map((name) => {
                const s = machineHex(assemble(template(name)))
                return (
                  <button key={s} title={template(name)} onClick={() => replace(s)}>
                    {s}
                  </button>
                )
              })}
            </div>
          ) : (
            <QuickInput {...shortcuts} />
          )}
          {error && value.trim() && <p className="error">{error}</p>}
          {inst && (
            <>
              <div className="results">
                {[
                  [machine ? '汇编' : '十六进制', machine ? inst.text : machineHex(inst)],
                  ['二进制', bits(inst.word, lengthOf(inst.d) * 8)],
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
                    <span className="badge">
                      {inst.d.ext} · {inst.d.fmt} 型
                    </span>
                  </h2>
                  <p>{inst.d.detail}</p>
                  <code>{inst.d.op}</code>
                </div>
                {unsupported(inst) ? (
                  <span className="muted">{unsupported(inst)}</span>
                ) : (
                  <button className="primary" onClick={() => run(inst)}>
                    <Cpu />
                    单条模拟
                    <ArrowRight />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}
const banks = ['整数 x', '浮点 f', '向量 v', '控制状态 CSR']
export function Registers({
  frame,
  index,
  previous,
  back,
}: {
  frame: Frame
  index: number
  previous?: Frame
  back: () => void
}) {
  const [format, set] = useState('十六进制')
  const [bank, select] = useState(0)
  function number(n: number) {
    return format === '十六进制' ? hex(n) : format === '无符号十进制' ? n >>> 0 : n
  }
  const csrs = [
    ['mscratch', 0x340, '机器模式暂存', frame.csr.get(0x340) ?? 0],
    ['sscratch', 0x140, '监管模式暂存', frame.csr.get(0x140) ?? 0],
    ['cycle', 0xc00, '时钟周期', index + 1],
    ['time', 0xc01, '模拟时间', index + 1],
    ['instret', 0xc02, '已完成指令', frame.completed],
    ['cycleh', 0xc80, '时钟周期高位', 0],
    ['timeh', 0xc81, '模拟时间高位', 0],
    ['instreth', 0xc82, '已完成指令高位', 0],
  ] as const
  const rows =
    bank === 3
      ? csrs.map(([name, n, role, value]) => [
          name,
          '0x' + n.toString(16),
          role,
          number(value),
          !!previous &&
            (n < 0xc00
              ? (previous.csr.get(n) ?? 0) !== value
              : n === 0xc02
                ? previous.completed !== value
                : n < 0xc02),
        ])
      : frame.regs.map((x, i) => {
          if (bank === 1) {
            const bits = frame.floats[i]
            return [
              'f' + i,
              fpAbi[i],
              (bits >> 32n === 0xffffffffn ? '单' : '双') + '精度',
              format === '十六进制'
                ? '0x' + bits.toString(16).toUpperCase().padStart(16, '0')
                : String(floatValue(bits)),
              !!previous && bits !== previous.floats[i],
            ]
          }
          if (bank === 2)
            return [
              'v' + i,
              '',
              'vl = ' + frame.vl,
              '[' + frame.vectors[i].map(number).join(', ') + ']',
              !!previous && frame.vectors[i].some((v, n) => previous.vectors[i][n] !== v),
            ]
          return ['x' + i, abi[i], roles[i], number(x), !!previous && x !== previous.regs[i]]
        })
  return (
    <>
      <div className="page-heading">
        <h1>
          寄存器表<span className="badge">周期 {index + 1}</span>
        </h1>
        <div className="actions">
          <Dropdown
            values={bank === 1 ? ['浮点数', '十六进制'] : ['十六进制', '有符号十进制', '无符号十进制']}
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
          <div className="bank-tabs">
            {banks.map((title, i) => (
              <button
                key={title}
                aria-pressed={bank === i}
                onClick={() => {
                  select(i)
                  set(['十六进制', '浮点数', '有符号十进制', '十六进制'][i])
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <span className="muted">高亮表示本周期值发生变化</span>
        </div>
        <div className={'reg-grid bank' + bank}>
          {(bank > 1 ? [0] : [0, 16]).map((start) => (
            <div key={start}>
              <div className="reg-row col-label">
                <span>{bank === 3 ? '名称' : '编号'}</span>
                <span>{bank === 2 ? '' : bank === 3 ? '地址' : 'ABI'}</span>
                <span>{bank === 2 ? '有效长度' : bank === 1 ? '格式' : '用途'}</span>
                <span>值</span>
              </div>
              {rows.slice(start, start + (bank > 1 ? 32 : 16)).map(([id, alias, role, value, hot]) => (
                <div key={String(id)} className={'reg-row ' + (hot ? 'changed' : '')}>
                  <code>{id}</code>
                  <code>{alias}</code>
                  <span>{role}</span>
                  <code>{value}</code>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
