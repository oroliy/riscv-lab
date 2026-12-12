import test from 'node:test'
import assert from 'node:assert/strict'
import { all, assemble, decode, example, fields, lengthOf, machineHex } from '../src/isa.ts'
import { parseProgram, simulate, read } from '../src/cpu.ts'
import { runnable, unsupported } from '../src/extensions/execute.ts'
import { memberships } from '../src/extensions/catalog.ts'
import { floatValue } from '../src/extensions/float.ts'

const last = (s: string) => simulate(parseProgram(s)).frames.at(-1)!
test('extension encodings, aliases and bit layouts', () => {
  for (const [text, expected] of Object.entries({
    'C.ADDI x8,1': '0405',
    'C.JAL -42': '3FD9',
    'C.EBREAK': '9002',
    'FENCE.I': '0000100F',
    'csrr a0, mstatus': '30002573',
    'lr.w.aq a0,(a1)': '1405A52F',
    'clz x1,x2': '60011093',
    'fadd.s ft1,ft2,ft3': '003170D3',
    'fcvt.d.s f1,f2': '420100D3',
    'vadd.vv v8,v16,v24,v0.t': '010C0457',
    'vadd.vv v8,v16,v24': '030C0457',
    'VROR.VI v8,v4,63': '564FB457',
    'vsetvli t1,t2,e32,m1,ta,ma': '0D03F357',
    'amocas.q x2,x4,(x6)': '2843412F',
  })) {
    assert.equal(machineHex(assemble(text)), '0x' + expected, text)
    assert.equal(machineHex(decode(parseInt(expected, 16))), '0x' + expected)
  }
  for (const d of all) {
    const inst = assemble(example(d))
    assert.equal(
      fields(inst)
        .map((f) => f.bin)
        .join('').length,
      8 * lengthOf(d),
      d.name,
    )
    for (const f of fields(inst))
      if (f.name.startsWith('funct')) assert.equal(f.name, 'funct' + f.width, d.name)
    assert.equal(unsupported(inst) === '', runnable(d), d.name)
    if (runnable(d)) assert.equal(simulate([inst]).frames.at(-1)!.completed, 1, d.name)
  }
})
test('common subsets share canonical entries without duplicating mnemonics', () => {
  const subset = (ext: string) => all.filter((d) => memberships(d).includes(ext)).map((d) => d.name)
  assert.deepEqual(subset('Zbkc'), ['CLMUL', 'CLMULH'])
  assert.deepEqual(subset('Zmmul'), ['MUL', 'MULH', 'MULHSU', 'MULHU', 'MULW'])
  for (const [name, n] of Object.entries({ Zca: 27, Zcf: 4, Zcd: 4, Zaamo: 18, Zalrsc: 4, Zvkb: 9, Zkne: 6 }))
    assert.equal(subset(name).length, n, name)
  assert.equal(all.filter(runnable).length, 328)
})
test('16-bit encodings remain lossless across every accepted register and immediate', () => {
  let count = 0
  for (let n = 0; n <= 65535; n++) {
    if ((n & 3) === 3) continue
    let i
    try {
      i = decode(n, 16)
    } catch {
      continue
    }
    assert.equal(assemble(i.text).word, n)
    count++
  }
  assert.equal(count, 45845)
})
test('compressed control flow counts bytes and link address, including mixed sizes', () => {
  const a = simulate(parseProgram('c.jal target\naddi x4,x0,1\ntarget: c.li x9,7\nadd a0,x9,ra'))
  assert.equal(a.rows[0].inst.imm, 6)
  assert.equal(a.frames.at(-1)!.regs[1], 2)
  assert.equal(a.frames.at(-1)!.regs[10], 9)
  assert.equal(a.frames.at(-1)!.regs[4], 16)
  assert.equal(last('C.LI x8,4\nC.ADDI x8,1\nC.MUL x8,x8').regs[8], 25)
})
test('atomic read-modify-write and reservation invalidation', () => {
  const a = last('amoadd.w.aqrl x1,x2,(x0)\nlr.w t0,(x0)\nsc.w t1,x3,(x0)')
  assert.equal(a.regs[1], 42)
  assert.equal(a.regs[5], 50)
  assert.equal(a.regs[6], 0)
  assert.equal(read(a.memory, 0), 12)
  const b = last('lr.w x1,(x0)\nsb x2,2(x0)\nsc.w x3,x4,(x0)')
  assert.equal(b.regs[3], 1)
  assert.equal(read(b.memory, 0), 0x8002a)
  assert.equal(last('li a1,-1\namoswap.b a2,a1,(zero)\namoadd.b a0,zero,(zero)').regs[10], -1)
})
test('bit operations and dependencies', () => {
  const a = last(
    'li t0, -2\nclz a0,t0\nctz a1,t0\ncpop a2,t0\nczero.nez a3,t0,a1\nbseti a4,x0,31\nbexti a5,a4,31\nsh2add a6,a5,a1\nclmul a7,a6,a6',
  )
  assert.deepEqual(a.regs.slice(10, 18), [0, 1, 31, 0, -2147483648, 1, 5, 17])
  assert.equal(last('zip a0, a1\nunzip a0,a0').regs[10], 44)
})
test('FP loads, stores, rounding, NaN boxing and f0 dependencies', () => {
  const a = last('fcvt.d.w f0,x2\nfadd.d f1,f0,f0\nfsd f1,0(x0)\nfld f2,0(x0)\nfcvt.w.d x10,f2')
  assert.equal(a.regs[10], 16)
  assert.equal(floatValue(a.floats[2]), 16)
  const b = last('fdiv.s f0,f3,f2\nfcvt.w.s x3,f0,rtz\nfcvt.w.s x4,f0,rne\nfmv.x.w x5,f0')
  assert.deepEqual(b.regs.slice(3, 6), [1, 2, 0x3fc00000])
  assert.equal(last('li x1,-1\nfmv.w.x f0,x1\nfclass.s x2,f0').regs[2], 512)
})
test('vector length, load-use, arithmetic and bounded stores', () => {
  const a = simulate(
    parseProgram('vsetivli a0,3,e32,m1,ta,ma\nvle32.v v1,(x0)\nvadd.vi v2,v1,-2\nvse32.v v2,(x4)'),
  )
  assert.equal(a.stalls, 1)
  assert.deepEqual(a.frames.at(-1)!.vectors[2], [40, 22, 10, 0])
  assert.equal(read(a.frames.at(-1)!.memory, 20), 22)
  assert.equal(a.frames.at(-1)!.regs[10], 3)
})
test('unsupported instructions do not silently execute, invalid operand ranges are rejected', () => {
  for (const s of [
    'c.lw x1,4(x8)',
    'c.addi x0,1',
    'c.lwsp x2,3(sp)',
    'c.addi16sp sp,12',
    'c.j 3',
    'vadd.vi v1,v2,16',
    'vadd.vx v0,v2,v3',
    'fadd.d x1,f1,f2',
    'amoor.w x2,x1,4(x0)',
    'FADD.S f1,f2,f3,bad',
    'CSRRSI a0,mscratch,32',
    'AES32ESI x1,x2,x3,4',
    'vsetivli t1,4,e17,m1,ta,ma',
  ])
    assert.throws(() => assemble(s), s)
  for (const s of [
    'vadd.vv v0,v1,v2,v0.t',
    'vsetivli a0,4,e16,m1,ta,ma',
    'MRET',
    'AES32ESI x1,x2,x3,1',
    'CSRW cycle, x2',
    'LD x1,0(x0)',
    'FADD.H f1,f2,f3',
  ])
    assert.throws(() => parseProgram(s), s)
  assert.throws(() => decode(0x405, 32))
  assert.throws(() => decode(3, 16))
})

test('compare-and-swap reads rd before writeback and handles subwords', () => {
  const src = `li x5,42
 amocas.w x5,x2,(zero)
 amocas.w x5,x3,(zero)
 li x6,-248
 amocas.b.aq x6,x4,(zero)
 lw a0,0(zero)`
  for (const bypass of [false, true]) {
    const frame = simulate(parseProgram(src), bypass).frames.at(-1)!
    assert.equal(frame.regs[5], 8)
    assert.equal(frame.regs[6], 8)
    assert.equal(frame.regs[10], 16)
  }
})
test('packed masks forward to ALU, loads and stores while preserving inactive lanes', () => {
  const src = `vle32.v v1,(zero)
 vmsgt.vi v0,v1,15
 vmv.v.i v2,5
 vadd.vi v2,v1,1,v0.t
 vse32.v v2,(x4),v0.t
 vmv.v.i v3,-1
 vle32.v v3,(zero),v0.t
 vdivu.vv v4,v3,v1
 vmulh.vv v5,v3,v2
 vcpop.v v6,v3`
  for (const bypass of [false, true]) {
    const f = simulate(parseProgram(src), bypass).frames.at(-1)!
    assert.deepEqual(f.vectors[0], [3, 0, 0, 0])
    assert.deepEqual(f.vectors[2], [43, 25, 5, 5])
    assert.deepEqual(f.vectors[3], [42, 24, -1, -1])
    assert.deepEqual(f.vectors[4], [1, 1, 357913941, -1])
    assert.deepEqual(f.vectors[5], [0, 0, -1, -1])
    assert.deepEqual(f.vectors[6], [3, 2, 32, 32])
    assert.equal(read(f.memory, 16), 43)
    assert.equal(read(f.memory, 24), 0)
  }
})
