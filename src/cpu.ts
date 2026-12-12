import { assemble, hex, type Inst } from './isa.ts'
export const stages = [
  {
    id: 'IF',
    label: '取指',
    name: 'Instruction Fetch',
    desc: '根据程序计数器 PC 从指令存储器读取 32 位机器码。默认顺序取下一条指令，PC 增加 4。',
  },
  {
    id: 'ID',
    label: '译码',
    name: 'Instruction Decode',
    desc: '拆分指令字段，读取源寄存器并生成控制信号。若数据尚未就绪，暂停取指和译码。',
  },
  {
    id: 'EX',
    label: '执行',
    name: 'Execute',
    desc: '运算单元执行算术与逻辑操作，或计算访存地址、判断分支并生成跳转目标。',
  },
  {
    id: 'MEM',
    label: '访存',
    name: 'Memory Access',
    desc: '加载指令从数据存储器读取数据，存储指令向内存写入数据。其他指令将执行结果传递到下一级。',
  },
  {
    id: 'WB',
    label: '写回',
    name: 'Write Back',
    desc: '将运算或加载的结果写入目的寄存器。x0 恒为 0，写入 x0 的数据会被丢弃。',
  },
]
export const presets = [
  {
    title: '基础指令流',
    code: `ADD x1, x2, x3
SUB x4, x1, x3
AND x6, x2, x7
OR x8, x6, x9
LW x10, 0(x8)
SW x4, 4(x8)`,
  },
  {
    title: '数据冒险',
    code: `ADDI x1, x0, 5
ADD x2, x1, x1
SUB x3, x2, x1
XOR x4, x3, x2
ADD x5, x3, x4`,
  },
  {
    title: '加载后使用',
    code: `LW x1, 0(x0)
ADD x2, x1, x3
SW x2, 4(x0)
LW x4, 4(x0)
SUB x5, x4, x1`,
  },
  {
    title: '分支与冲刷',
    code: `ADDI x1, x0, 2
BEQ x1, x1, target
SUB x2, x3, x4
OR x5, x1, x2
target:
ADD x6, x1, x1
SW x6, 4(x0)`,
  },
  {
    title: '循环累加',
    code: `ADDI t0, zero, 3
ADDI a0, zero, 0
loop: ADD a0, a0, t0
ADDI t0, t0, -1
BNE t0, zero, loop
SW a0, 8(zero)`,
  },
]
export function parseProgram(src: string) {
  const labels = new Map<string, number>()
  const lines: { line: string; index: number }[] = []
  src.split('\n').forEach((s, i) => {
    let line = s.split(/#|;|\/\//)[0].trim()
    const label = /^([a-zA-Z_.$][\w.$]*):/.exec(line)
    if (label) {
      const key = label[1].toLowerCase()
      if (labels.has(key)) throw Error('第 ' + (i + 1) + ' 行 · 重复标签 ' + key)
      labels.set(key, lines.length * 4)
      line = line.slice(label[0].length).trim()
    }
    if (line) lines.push({ line, index: i + 1 })
  })
  if (!lines.length || lines.length > 32) throw Error('请输入 1 到 32 条指令')
  return lines.map(({ line, index }, i) => {
    try {
      return assemble(line, i * 4, labels)
    } catch (e) {
      throw Error('第 ' + index + ' 行 · ' + (e as Error).message)
    }
  })
}
export function alu(inst: Inst, a: number, b: number, pc: number) {
  const { imm, d } = inst
  const v = d.opcode === 19 ? imm : b,
    u = a >>> 0,
    w = v >>> 0
  switch (d.name) {
    case 'ADD':
    case 'ADDI':
      return (a + v) | 0
    case 'SUB':
      return (a - v) | 0
    case 'AND':
    case 'ANDI':
      return a & v
    case 'OR':
    case 'ORI':
      return a | v
    case 'XOR':
    case 'XORI':
      return a ^ v
    case 'SLL':
    case 'SLLI':
      return a << v
    case 'SRL':
    case 'SRLI':
      return (a >>> v) | 0
    case 'SRA':
    case 'SRAI':
      return a >> v
    case 'SLT':
    case 'SLTI':
      return +(a < v)
    case 'SLTU':
    case 'SLTIU':
      return +(u < w)
    case 'LUI':
      return imm << 12
    case 'AUIPC':
      return (pc + (imm << 12)) | 0
    case 'JAL':
    case 'JALR':
      return pc + 4
    case 'MUL':
      return Math.imul(a, b)
    case 'MULH':
      return Number((BigInt(a) * BigInt(b)) >> 32n)
    case 'MULHSU':
      return Number((BigInt(a) * BigInt(w)) >> 32n)
    case 'MULHU':
      return Number((BigInt(u) * BigInt(w)) >> 32n) | 0
    case 'DIV':
      return b === 0 ? -1 : (a / b) | 0
    case 'DIVU':
      return b === 0 ? -1 : (u / w) | 0
    case 'REM':
      return b === 0 ? a : (a % b) | 0
    case 'REMU':
      return b === 0 ? a : (u % w) | 0
    default:
      return 0
  }
}
type Memory = Map<number, number>
function store(mem: Memory, addr: number, n: number, size: number) {
  for (let i = 0; i < size; i++) mem.set((addr + i) >>> 0, (n >>> (i * 8)) & 255)
}
export function read(mem: Memory, addr: number, size = 4, unsigned = false) {
  let n = 0
  for (let i = 0; i < size; i++) n |= (mem.get((addr + i) >>> 0) || 0) << (8 * i)
  const shift = 32 - size * 8
  return unsigned ? n : (n << shift) >> shift
}
export interface Row {
  inst: Inst
  pc: number
  value: number
  addr: number
  data: number
  flushed?: boolean
}
interface Forward {
  from: 3 | 4
  reg: number
  detail: string
}
export interface Frame {
  slots: number[]
  notes: string[]
  regs: number[]
  memory: Memory
  stall: string
  redirect: string
  forward: Forward[]
  completed: number
  bubble: boolean
  holds: boolean
}
export function simulate(program: Inst[], forwarding = true) {
  const rows: Row[] = [],
    frames: Frame[] = []
  const regs = Array.from({ length: 32 }, (_, i) => i * 4)
  const mem: Memory = new Map()
  ;[42, 24, 12, 0, 100, 64, 0, 0, 0, 0, 123, 128].forEach((val, i) => store(mem, i * 4, val, 4))
  let pc = 0,
    completed = 0,
    stop = '',
    count = 0
  function fetch() {
    if (!program[pc / 4]) return -1
    const ix = rows.push({ inst: program[pc / 4], pc, value: 0, addr: 0, data: 0 }) - 1
    pc += 4
    return ix
  }
  let slots = [fetch(), -1, -1, -1, -1]
  // Stages are evaluated backwards so WB is visible to ID in the same cycle.
  // Operands consumed in EX use the most recent older result before retirement.
  while (slots.some((n) => n >= 0) && frames.length < 160) {
    const [f, d, e, m, w] = slots.map((n) => rows[n])
    const notes = Array(5).fill('本周期该阶段空闲。')
    let stall = '',
      redirect = ''
    const forward: Forward[] = []
    if (w) {
      const { rd } = w.inst
      if (rd) regs[rd] = w.value
      notes[4] = rd
        ? '写入 x' + rd + ' = ' + w.value + '（' + hex(w.value) + '）。'
        : '本条指令不改变通用寄存器。'
      completed++
    }
    if (m) {
      const { opcode, f3 = 0 } = m.inst.d
      const size = 1 << (f3 % 4)
      if (opcode === 3) {
        m.value = read(mem, m.addr, size, f3 >= 4)
        notes[3] = '从 ' + hex(m.addr) + ' 读取 ' + size + ' 字节，得到 ' + m.value + '。'
      } else if (opcode === 35) {
        store(mem, m.addr, m.data, size)
        notes[3] = '将 ' + m.data + ' 的低 ' + size * 8 + ' 位写入 ' + hex(m.addr) + '。'
      } else notes[3] = m.inst.rd ? '无需访存，传递结果 ' + m.value + '。' : '无需访问数据存储器。'
    }
    if (f) notes[0] = 'PC = ' + hex(f.pc) + '，取出机器码 ' + hex(f.inst.word) + '。'
    if (d) notes[1] = d.inst.d.fmt + ' 型指令 · ' + d.inst.d.title + '。' + d.inst.d.op
    if (e) {
      const { d: def, a, b, imm } = e.inst
      function operand(reg: number) {
        if (reg && forwarding) {
          const from = m?.inst.rd === reg ? m : w?.inst.rd === reg ? w : null
          if (from) {
            const desc = (from === m ? 'EX/MEM' : 'MEM/WB') + ' → EX · x' + reg + ' = ' + from.value
            if (!forward.some((f) => f.reg === reg))
              forward.push({ from: from === m ? 3 : 4, reg, detail: desc })
            return from.value
          }
        }
        return regs[reg]
      }
      const x = operand(a),
        y = operand(b)
      e.value = alu(e.inst, x, y, e.pc)
      const { fmt, name, opcode } = def
      e.addr = (x + imm) >>> 0
      e.data = y
      const operation = def.op
        .replace('rs2[4:0]', String(y & 31))
        .replace('rs1', String(x))
        .replace('rs2', String(y))
        .replace('imm20', String(imm))
        .replace('imm', String(imm))
        .replace('shamt', String(imm))
        .replace('PC', String(e.pc))
        .replace('rd ← ', '')
      if (opcode === 3 || opcode === 35)
        notes[2] = '有效地址 = ' + x + ' + (' + imm + ') = ' + hex(e.addr) + '。'
      else if (fmt === 'B' || name === 'JAL' || name === 'JALR') {
        const jump =
          fmt !== 'B' ||
          [x === y, x !== y, false, false, x < y, x >= y, x >>> 0 < y >>> 0, x >>> 0 >= y >>> 0][def.f3!]
        const target = name === 'JALR' ? (e.addr & ~1) >>> 0 : (e.pc + imm) >>> 0
        if (jump) {
          pc = target
          redirect = '跳转至 ' + hex(pc) + '，清除顺序取入的后续指令。'
          if (pc % 4 || pc > program.length * 4) {
            pc = -1
            stop = '目标地址未对齐或超出程序，停止取指。'
          }
        }
        notes[2] =
          (fmt === 'B' ? operation.split(':')[0].slice(3) + '，' : '') +
          (jump ? redirect : '分支条件不成立，继续顺序执行。')
      } else if (opcode === 115) {
        pc = -1
        stop = '遇到 ' + name + '，停止取指。'
        notes[2] = redirect = stop
      } else
        notes[2] =
          opcode === 15
            ? '顺序访存，无待完成的访存请求。'
            : operation + '，结果为 ' + e.value + '（' + hex(e.value) + '）。'
    }
    if (redirect) {
      if (f) {
        f.flushed = true
        notes[0] = '控制流改变，取消本条指令。'
      }
      if (d) {
        d.flushed = true
        notes[1] = '控制流改变，取消本条指令。'
      }
    } else if (d) {
      const dep = [e, m].find(
        (prev) =>
          prev?.inst.rd &&
          [d.inst.a, d.inst.b].includes(prev.inst.rd) &&
          (!forwarding || (prev === e && e.inst.d.opcode === 3)),
      )
      if (dep) {
        stall = forwarding
          ? '加载结果 x' + dep.inst.rd + ' 要到访存结束才可用，暂停 1 个周期。'
          : '等待 x' + dep.inst.rd + ' 写回，暂停取指和译码。'
        notes[1] = stall
        count++
      }
    }
    const holds = !!frames.at(-1)?.stall
    if (holds) notes[2] = '上周期发生数据冒险，本周期执行级插入气泡。'
    frames.push({
      slots,
      notes,
      regs: [...regs],
      memory: new Map(mem),
      stall,
      forward,
      redirect,
      completed,
      bubble: holds,
      holds,
    })
    const [fi, di, ei, mi] = slots
    if (frames.length === 160) {
      if (redirect || stall || fi >= 0 || di >= 0 || ei >= 0 || mi >= 0 || program[pc / 4])
        stop = '演示上限为 160 周期，已暂停。请检查循环条件。'
      break
    }
    slots = redirect ? [fetch(), -1, -1, ei, mi] : stall ? [fi, di, -1, ei, mi] : [fetch(), fi, di, ei, mi]
  }
  return { rows, frames, stop, stalls: count }
}
export type Simulation = ReturnType<typeof simulate>
