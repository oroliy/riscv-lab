import {
  mulDiv,
  maskCompare,
  bitResult,
  atomicResult,
  csrResult,
  regName,
  unsupported,
  vectorResult,
} from './extensions/execute.ts'
import { box32, floatBits, floatResult, floatValue } from './extensions/float.ts'
import { assemble, hex, lengthOf, machineHex, type Inst } from './isa.ts'
export const stages = [
  {
    id: 'IF',
    label: '取指',
    name: 'Instruction Fetch',
    desc: '根据程序计数器 PC 从指令存储器读取指令。顺序取指时，压缩指令使 PC 增加 2，普通指令使 PC 增加 4。',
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
  {
    title: '压缩指令混排',
    code: `C.LI x8, 3
C.LI x9, 0
loop: ADD x9, x9, x8
C.ADDI x8, -1
C.BNEZ x8, loop
C.SWSP x9, 0(sp)`,
  },
  {
    title: '原子读改写',
    code: `ADDI t0, zero, 1
AMOADD.W.AQRL t1, t0, (zero)
LR.W t2, (zero)
ADD t2, t2, t0
SC.W t3, t2, (zero)
LW a0, 0(zero)`,
  },
  {
    title: '位操作与条件清零',
    code: `BSETI t0, zero, 12
RORI t1, t0, 4
SH2ADD t2, t1, t0
CPOP a0, t2
CZERO.EQZ a1, t2, a0`,
  },
  {
    title: '浮点乘加',
    code: `FCVT.S.W f1, x2
FCVT.S.W f2, x3
FMADD.S f3, f1, f2, f1
FSW f3, 4(zero)
FLW f4, 4(zero)
FCVT.W.S a0, f4, rtz`,
  },
  {
    title: '向量逐元素加法',
    code: `VSETIVLI t0, 4, e32, m1, ta, ma
VLE32.V v1, (zero)
VMV.V.I v2, 3
VADD.VV v3, v1, v2
VSE32.V v3, (x4)
LW a0, 16(zero)`,
  },
  {
    title: '向量掩码筛选',
    code: `VSETIVLI t0, 4, e32, m1, tu, mu
VLE32.V v1, (zero)
VMSGT.VI v0, v1, 15
VADD.VI v2, v1, 1, v0.t
VSE32.V v2, (x4), v0.t
LW a0, 16(zero)`,
  },
  {
    title: 'CSR 读写',
    code: `CSRRWI t0, mscratch, 5
CSRRSI t1, mscratch, 8
CSRR a0, mscratch
RDCYCLE a1
RDINSTRET a2`,
  },
]
export function parseProgram(src: string) {
  const labels = new Map<string, number>()
  let pc = 0
  const lines: { line: string; index: number; pc: number }[] = []
  src.split('\n').forEach((s, i) => {
    let line = s.split(/#|;|\/\//)[0].trim()
    const label = /^([a-zA-Z_.$][\w.$]*):/.exec(line)
    if (label) {
      const key = label[1].toLowerCase()
      if (labels.has(key)) throw Error('第 ' + (i + 1) + ' 行 · 重复标签 ' + key)
      labels.set(key, pc)
      line = line.slice(label[0].length).trim()
    }
    if (line) {
      lines.push({ line, index: i + 1, pc })
      pc += /^c\./i.test(line) ? 2 : 4
    }
  })
  if (!lines.length || lines.length > 32) throw Error('请输入 1 到 32 条指令')
  return lines.map(({ line, index, pc }) => {
    try {
      const inst = assemble(line, pc, labels)
      const error = unsupported(inst)
      if (error) throw Error(error)
      return inst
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
    case 'MULH':
    case 'MULHU':
    case 'MULHSU':
    case 'DIV':
    case 'DIVU':
    case 'REM':
    case 'REMU':
      return mulDiv(d.name, a, b)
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
  fp?: bigint
  vec?: number[]
  lanes?: number
  mask?: number
  expected?: number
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
  floats: bigint[]
  vectors: number[][]
  vl: number
  csr: Map<number, number>
  memory: Memory
  stall: string
  redirect: string
  forward: Forward[]
  completed: number
  bubble: boolean
  holds: boolean
}
function execution(i: Inst) {
  return i.expanded || i
}
function late(i: Inst) {
  return [3, 7, 47].includes(execution(i).d.opcode)
}
function describeResult(row: Row) {
  if (row.vec) return '[' + row.vec.join(', ') + ']'
  if (row.fp !== undefined) return String(floatValue(row.fp))
  return row.value + '（' + hex(row.value) + '）'
}
function needsPrevious(i: Inst, vl: number) {
  return i.rd >= 64 && (vl < 4 || i.extra?.vm === 0 || maskCompare(i.d))
}
function sources(i: Inst, vl: number) {
  const ins = execution(i)
  const ids = [ins.a, ins.b]
  if (ins.extra?.fs3 != null) ids.push(ins.extra.fs3 + 32)
  if (ins.extra?.vm === 0) ids.push(64)
  if (needsPrevious(ins, vl) || ins.d.ext === 'Zacas') ids.push(ins.rd)
  return ids
}
export function simulate(program: Inst[], forwarding = true) {
  const rows: Row[] = [],
    frames: Frame[] = []
  const regs = Array.from({ length: 32 }, (_, i) => i * 4)
  const floats = Array.from({ length: 32 }, (_, n) => floatBits(n, true))
  const vectors = Array.from({ length: 32 }, () => [0, 0, 0, 0])
  let vl = 4,
    reserved: number | undefined
  const csr = new Map<number, number>()
  const mem: Memory = new Map()
  const byPC = new Map<number, Inst>()
  let end = 0
  for (const inst of program) {
    const error = unsupported(inst)
    if (error) throw Error(error)
    byPC.set(end, inst)
    end += lengthOf(inst.d)
  }
  function write(addr: number, value: number, size: number) {
    if (reserved != null && ((addr - reserved) >>> 0 < 4 || (reserved - addr) >>> 0 < size))
      reserved = undefined
    store(mem, addr, value, size)
  }
  ;[42, 24, 12, 0, 100, 64, 0, 0, 0, 0, 123, 128].forEach((val, i) => store(mem, i * 4, val, 4))
  let pc = 0,
    completed = 0,
    stop = '',
    count = 0
  function fetch() {
    const inst = byPC.get(pc)
    if (!inst) return -1
    const ix = rows.push({ inst, pc, value: 0, addr: 0, data: 0 }) - 1
    pc += lengthOf(inst.d)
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
      if (rd >= 64) vectors[rd - 64] = w.vec!
      else if (rd >= 32) floats[rd - 32] = w.fp!
      else if (rd) regs[rd] = w.value
      notes[4] = rd ? '写入 ' + regName(rd) + ' = ' + describeResult(w) + '。' : '本条指令不写回寄存器。'
      completed++
    }
    if (m) {
      const { opcode, f3 = 0, name, fmt } = execution(m.inst).d
      const size = 1 << (f3 % 4)
      if (opcode === 3) {
        m.value = read(mem, m.addr, size, f3 >= 4)
        notes[3] = '从 ' + hex(m.addr) + ' 读取 ' + size + ' 字节，得到 ' + m.value + '。'
      } else if (opcode === 35) {
        write(m.addr, m.data, size)
        notes[3] = '将 ' + m.data + ' 的低 ' + size * 8 + ' 位写入 ' + hex(m.addr) + '。'
      } else if (opcode === 47) {
        const bytes = 1 << ((m.inst.word >>> 12) & 3)
        m.value = read(mem, m.addr, bytes)
        if (name === 'LR.W') {
          reserved = m.addr
          notes[3] = '读取 ' + m.value + '，保留地址 ' + hex(m.addr) + '。'
        } else if (name === 'SC.W') {
          m.value = +(reserved !== m.addr)
          if (!m.value) write(m.addr, m.data, 4)
          reserved = undefined
          notes[3] = m.value ? '保留已失效，存储失败。' : '保留有效，写入 ' + m.data + '。'
        } else if (name.startsWith('AMOCAS.')) {
          const shift = 32 - bytes * 8
          const equal = m.value === (m.expected! << shift) >> shift
          if (equal) write(m.addr, m.data, bytes)
          notes[3] =
            '比较并交换 · 原值为 ' +
            m.value +
            (equal ? '，匹配，写入 ' + read(mem, m.addr, bytes) : '，不匹配，保留原值') +
            '。'
        } else {
          const value = atomicResult(name, m.value, m.data, bytes)
          write(m.addr, value, bytes)
          notes[3] =
            '原子操作 · ' +
            hex(m.addr) +
            ' 原值为 ' +
            m.value +
            '，写入后为 ' +
            read(mem, m.addr, bytes) +
            '。'
        }
      } else if (opcode === 7 || opcode === 39) {
        const load = opcode === 7
        if (fmt === 'V') {
          const data = m.vec!.slice()
          for (let n = 0; n < m.lanes!; n++) {
            if (!(m.mask! & (1 << n))) continue
            if (load) data[n] = read(mem, m.addr + 4 * n)
            else write(m.addr + 4 * n, data[n], 4)
          }
          m.vec = data
        } else {
          const single = name.endsWith('W')
          if (load)
            m.fp = single
              ? box32(read(mem, m.addr))
              : BigInt(read(mem, m.addr) >>> 0) | (BigInt(read(mem, m.addr + 4) >>> 0) << 32n)
          else {
            write(m.addr, Number(m.fp! & 0xffffffffn), 4)
            if (!single) write(m.addr + 4, Number(m.fp! >> 32n), 4)
          }
        }
        notes[3] = (load ? '加载' : '存储') + ' · ' + hex(m.addr) + ' · ' + describeResult(m)
      } else notes[3] = m.inst.rd ? '无需访存，传递结果 ' + describeResult(m) + '。' : '无需访问数据存储器。'
    }
    if (f)
      notes[0] =
        'PC = ' + hex(f.pc) + '，取出 ' + lengthOf(f.inst.d) * 8 + ' 位指令 ' + machineHex(f.inst) + '。'
    if (d) notes[1] = d.inst.d.fmt + ' 型指令 · ' + d.inst.d.title + '。' + d.inst.d.op
    if (e) {
      const inst = execution(e.inst)
      const { d: def, a, b, imm } = inst
      function bypass(reg: number) {
        if (reg && forwarding) {
          const from = m?.inst.rd === reg ? m : w?.inst.rd === reg ? w : null
          if (from) {
            const desc =
              (from === m ? 'EX/MEM' : 'MEM/WB') + ' → EX · ' + regName(reg) + ' = ' + describeResult(from)
            if (!forward.some((f) => f.reg === reg))
              forward.push({ from: from === m ? 3 : 4, reg, detail: desc })
            return from
          }
        }
      }
      const operand = (id: number) => (id < 32 ? (bypass(id)?.value ?? regs[id]) : 0)
      const fp = (id: number) => (id >= 32 && id < 64 ? (bypass(id)?.fp ?? floats[id - 32]) : 0n)
      const vec = (id: number) => (id >= 64 ? (bypass(id)?.vec ?? vectors[id - 64]) : [0, 0, 0, 0])
      const x = operand(a),
        y = operand(b)
      // A packed bit in v0 controls each lane. Retain inactive elements,
      // a permitted deterministic execution of both agnostic policies.
      const mask = inst.extra?.vm === 0 ? vec(64)[0] : -1
      e.value = alu(inst, x, y, e.pc)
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
      if (opcode === 3 || opcode === 35 || opcode === 47 || opcode === 7 || opcode === 39) {
        if (def.ext === 'Zacas') e.expected = operand(inst.rd)
        if (opcode === 7 || opcode === 39) {
          if (fmt === 'V') {
            e.lanes = vl
            e.mask = mask
            e.vec = opcode === 39 ? vec(b) : needsPrevious(inst, vl) ? vec(inst.rd) : [0, 0, 0, 0]
          } else if (opcode === 39) e.fp = fp(b)
        }
        notes[2] = '有效地址 = ' + x + ' + (' + imm + ') = ' + hex(e.addr) + '。'
      } else if (def.ext === 'Zicsr' || def.ext === 'Zicntr') {
        const result = csrResult(inst, x, frames.length + 1, completed, csr)
        e.value = result.value
        notes[2] = result.info
      } else if (def.group === '位操作') {
        e.value = bitResult(inst, x, y)
        notes[2] = def.title + '，结果为 ' + describeResult(e) + '。'
      } else if (def.group === '浮点') {
        const z = inst.extra?.fs3
        const value = floatResult(inst, fp(a), fp(b), z == null ? 0n : fp(z + 32), x)
        if (typeof value === 'bigint') e.fp = value
        else e.value = value
        notes[2] = def.title + '，结果为 ' + describeResult(e) + '。'
      } else if (fmt === 'V') {
        if (name.startsWith('VSET')) {
          const avl = inst.extra?.zimm5 ?? (a ? x >>> 0 : inst.rd ? 4 : vl)
          e.value = vl = Math.min(avl, 4)
          notes[2] = 'VLEN = 128，SEW = 32，LMUL = 1，得到 vl = ' + vl + '。'
        } else {
          const prev = needsPrevious(inst, vl) ? vec(inst.rd) : [0, 0, 0, 0]
          const rhs = a >= 64 ? vec(a) : Array(4).fill(inst.extra?.simm5 ?? inst.extra?.zimm5 ?? x)
          e.vec = vectorResult(inst, vec(b), rhs, vl, mask, prev)
          notes[2] =
            def.title +
            '，vl = ' +
            vl +
            (inst.extra?.vm === 0 ? '，v0 低四位为 ' + (mask & 15).toString(2).padStart(4, '0') : '') +
            '，结果为 ' +
            describeResult(e) +
            '。'
        }
      } else if (def.ext.startsWith('Zihint')) notes[2] = def.detail
      else if (fmt === 'B' || name === 'JAL' || name === 'JALR') {
        if (fmt !== 'B') e.value = e.pc + lengthOf(e.inst.d)
        const jump =
          fmt !== 'B' ||
          [x === y, x !== y, false, false, x < y, x >= y, x >>> 0 < y >>> 0, x >>> 0 >= y >>> 0][def.f3!]
        const target = name === 'JALR' ? (e.addr & ~1) >>> 0 : (e.pc + imm) >>> 0
        if (jump) {
          pc = target
          redirect = '跳转至 ' + hex(pc) + '，清除顺序取入的后续指令。'
          if (pc !== end && !byPC.has(pc)) {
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
          sources(d.inst, vl).includes(prev.inst.rd) &&
          (!forwarding || (prev === e && late(e.inst))),
      )
      if (dep) {
        stall = forwarding
          ? '加载结果 ' + regName(dep.inst.rd) + ' 要到访存结束才可用，暂停 1 个周期。'
          : '等待 ' + regName(dep.inst.rd) + ' 写回，暂停取指和译码。'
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
      floats: [...floats],
      vectors: [...vectors],
      vl,
      csr: new Map(csr),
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
      if (redirect || stall || fi >= 0 || di >= 0 || ei >= 0 || mi >= 0 || byPC.has(pc))
        stop = '演示上限为 160 周期，已暂停。请检查循环条件。'
      break
    }
    slots = redirect ? [fetch(), -1, -1, ei, mi] : stall ? [fi, di, -1, ei, mi] : [fetch(), fi, di, ei, mi]
  }
  return { rows, frames, stop, stalls: count }
}
export type Simulation = ReturnType<typeof simulate>
