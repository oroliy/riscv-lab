import test from 'node:test'
import assert from 'node:assert/strict'
import { all, assemble, decode, example, fields, hex, syntax } from '../src/isa.ts'
import { parseProgram, presets, read, simulate } from '../src/cpu.ts'

test('each instruction example round-trips and covers every field once', () => {
  assert.equal(all.length, 875)
  assert.equal(new Set(all.map((d) => d.name)).size, all.length)
  for (const d of all) {
    const inst = assemble(example(d))
    assert.equal(decode(inst.word).d.name, d.name)
    assert.equal(assemble(decode(inst.word).text).word, inst.word)
    assert.equal(
      parseInt(
        fields(inst)
          .map((f) => f.bin)
          .join(''),
        2,
      ),
      inst.word,
      syntax(d),
    )
  }
})
test('known encodings, sign extension, ABI names and FENCE masks', () => {
  for (const [line, s] of Object.entries({
    'add ra, sp, gp': '003100B3',
    'addi sp, sp, -16': 'FF010113',
    'srai x1, x2, 31': '41F15093',
    'sw ra, 12(sp)': '00112623',
    'lw a0, -4(s0)': 'FFC42503',
    'beq x1, x2, -8': 'FE208CE3',
    'jal x0, -4': 'FFDFF06F',
    'lui x1, 0xabcde': 'ABCDE0B7',
    'mul x1, x2, x3': '023100B3',
    fence: '0FF0000F',
    'fence r,w': '0210000F',
    ecall: '00000073',
    ebreak: '00100073',
  })) {
    assert.equal(hex(assemble(line).word), '0x' + s, line)
    assert.equal(decode(parseInt(s, 16)).word, parseInt(s, 16))
  }
  for (const [prefix, width] of [
    ['BGE a0,a1,', 13],
    ['JAL t0,', 21],
    ['LW t1,', 12],
    ['SW a0,', 12],
  ] as const) {
    for (const offset of [-(2 ** (width - 1)), -256, -2, 0, 2, 254, 2 ** (width - 1) - 2]) {
      const inst = assemble(prefix + offset + (width === 12 ? '(t2)' : ''))
      assert.equal(decode(inst.word).imm, offset)
    }
  }
})
test('malformed operands and unknown opcodes are rejected', () => {
  for (const s of [
    'ADD x32,x0,x0',
    'ADD x0,,x1',
    'ADDI x1,x0,2048',
    'SLLI x0,x1,-1',
    'JAL zero,3',
    'BLT x2,x1,missing',
    'NOP x4',
    'FENCE x, y',
    'LI t0,0x1000',
  ])
    assert.throws(() => assemble(s), s)
  assert.throws(() => parseProgram('a: nop\na: j a'))
  assert.throws(() => decode(0xffffffff))
})
const run = (s: string, on = true) => simulate(parseProgram(s), on)
test('all twelve examples have identical final state with and without bypassing', () => {
  for (const [i, p] of presets.entries()) {
    const a = run(p.code),
      b = run(p.code, false)
    assert.equal(a.frames.length, [10, 9, 11, 10, 20, 20, 11, 9, 11, 10, 11, 9][i])
    assert.equal(b.frames.length, [16, 17, 15, 14, 28, 28, 16, 17, 16, 14, 16, 9][i])
    assert.deepEqual(a.frames.at(-1)?.regs, b.frames.at(-1)?.regs)
    assert.deepEqual(a.frames.at(-1)?.memory, b.frames.at(-1)?.memory)
    for (const bank of ['floats', 'vectors', 'csr'] as const)
      assert.deepEqual(a.frames.at(-1)?.[bank], b.frames.at(-1)?.[bank])
    assert.equal(a.frames.at(-1)?.regs[0], 0)
  }
})
test('load-use inserts one bubble even with forwarding and preserves x0', () => {
  const sim = run('lw t0,0(zero)\nadd a0,t0,t0\nadd zero,a0,a0\nsw a0,8(zero)')
  assert.equal(sim.stalls, 1)
  assert.ok(sim.frames[2].stall)
  assert.ok(sim.frames[3].bubble)
  assert.equal(sim.frames[4].forward.length, 1)
  assert.equal(sim.frames.at(-1)!.regs[0], 0)
  assert.equal(read(sim.frames.at(-1)!.memory, 8), 84)
})
test('branches and JALR squash all wrong-path effects, including stores', () => {
  const sim = run(
    'JAL x1, target\nsw x0,0(x0)\nADD x2,x0,x0\ntarget: JALR x3, 17(x1)\nSW x0,0(x0)\nADDI a0,x0,9',
  )
  const last = sim.frames.at(-1)!
  assert.equal(read(last.memory, 0), 42)
  assert.equal(last.regs[1], 4)
  assert.equal(last.regs[2], 8)
  assert.equal(last.regs[3], 16)
  assert.equal(last.regs[10], 9)
  assert.equal(last.completed, 3)
  assert.equal(read(run(presets[4].code).frames.at(-1)!.memory, 8), 6)
  assert.equal(run('loop: j loop').frames.length, 160)
})
test('little endian, sign and zero extension, wraparound, division and high products', () => {
  const last = run(`li a0,-1
 sb a0,1(zero)
 lb t0,1(zero)
 lbu t1,1(zero)
 lh t2,0(zero)
 lhu t3,0(zero)
 divu x11,t1,x0
 rem x12,t2,x0
 mulhu x13,a0,a0
 lui x14,0x80000
 div x15,x14,a0
 mulhsu x16,t0,t1
 add x17,x14,x14`).frames.at(-1)!
  assert.deepEqual(
    [5, 6, 7, 28, 11, 12, 13, 15, 16, 17].map((n) => last.regs[n]),
    [-1, 255, -214, 65322, -1, -214, -2, -2147483648, -1, 0],
  )
})
