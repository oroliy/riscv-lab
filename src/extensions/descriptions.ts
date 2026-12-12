// Common instruction families use the same operation across widths and operand forms.
const bit: Record<string, [string, string]> = {
  ANDN: ['按位与非', 'rs1 & ~rs2'],
  ORN: ['按位或非', 'rs1 | ~rs2'],
  XNOR: ['按位同或', '~(rs1 ^ rs2)'],
  CLZ: ['数前导零', 'clz(rs1)'],
  CTZ: ['数尾随零', 'ctz(rs1)'],
  CPOP: ['统计置位数', 'popcount(rs1)'],
  MAX: ['有符号最大值', 'max(rs1, rs2)'],
  MAXU: ['无符号最大值', 'maxᵤ(rs1, rs2)'],
  MIN: ['有符号最小值', 'min(rs1, rs2)'],
  MINU: ['无符号最小值', 'minᵤ(rs1, rs2)'],
  'SEXT.B': ['字节符号扩展', 'sext(rs1[7:0])'],
  'SEXT.H': ['半字符号扩展', 'sext(rs1[15:0])'],
  'ZEXT.H': ['半字零扩展', 'zext(rs1[15:0])'],
  'ORC.B': ['逐字节或合并', '非零字节变成 0xFF'],
  ROL: ['循环左移', 'rol(rs1, rs2)'],
  ROR: ['循环右移', 'ror(rs1, rs2)'],
  RORI: ['立即数循环右移', 'ror(rs1, shamt)'],
  REV8: ['反转字节顺序', 'reverseBytes(rs1)'],
  BREV8: ['逐字节位反转', 'reverseBitsInBytes(rs1)'],
  CLMUL: ['无进位乘法低位', 'clmul(rs1, rs2)[XLEN−1:0]'],
  CLMULH: ['无进位乘法高位', 'clmul(rs1, rs2)[2×XLEN−1:XLEN]'],
  CLMULR: ['反向无进位乘法', 'clmul(rs1, rs2)[2×XLEN−2:XLEN−1]'],
  BCLR: ['单比特清零', 'rs1 & ~(1 << i)'],
  BSET: ['单比特置位', 'rs1 | (1 << i)'],
  BINV: ['单比特取反', 'rs1 ^ (1 << i)'],
  BEXT: ['提取单比特', '(rs1 >> i) & 1'],
  'CZERO.EQZ': ['等于零则清零', 'rs2 = 0 ? 0 : rs1'],
  'CZERO.NEZ': ['非零则清零', 'rs2 ≠ 0 ? 0 : rs1'],
  PACK: ['拼接两个低半部', 'concat(lowHalf(rs2),lowHalf(rs1))'],
  PACKH: ['拼接低字节', '(rs2[7:0] << 8) | rs1[7:0]'],
  ZIP: ['高低半部位交织', 'interleave(rs1)'],
  UNZIP: ['按奇偶位解交织', 'deinterleave(rs1)'],
  XPERM4: ['按半字节索引置换', 'xperm4(rs1, rs2)'],
  XPERM8: ['按字节索引置换', 'xperm8(rs1, rs2)'],
  'ADD.UW': ['无符号字加法', 'zext(rs1[31:0]) + rs2'],
  'SLLI.UW': ['无符号字逻辑左移', 'zext(rs1[31:0]) << shamt'],
}
const floatOps: Record<string, [string, string]> = {
  FADD: ['加法', 'fs1 + fs2'],
  FSUB: ['减法', 'fs1 − fs2'],
  FMUL: ['乘法', 'fs1 × fs2'],
  FDIV: ['除法', 'fs1 / fs2'],
  FSQRT: ['平方根', '√fs1'],
  FMADD: ['融合乘加', 'fs1 × fs2 + fs3'],
  FMSUB: ['融合乘减', 'fs1 × fs2 − fs3'],
  FNMSUB: ['融合负乘加', '−fs1 × fs2 + fs3'],
  FNMADD: ['融合负乘减', '−fs1 × fs2 − fs3'],
  FSGNJ: ['复制符号', 'copysign(fs1,fs2)'],
  FSGNJN: ['复制相反符号', 'copysign(fs1,−fs2)'],
  FSGNJX: ['符号异或', '|fs1| 与两符号的异或'],
  FMIN: ['最小值', 'minNumber(fs1,fs2)'],
  FMAX: ['最大值', 'maxNumber(fs1,fs2)'],
  FMINM: ['传播 NaN 的最小值', 'minimum(fs1,fs2)'],
  FMAXM: ['传播 NaN 的最大值', 'maximum(fs1,fs2)'],
  FEQ: ['相等比较', 'fs1 = fs2'],
  FLT: ['小于比较', 'fs1 < fs2'],
  FLE: ['小于等于比较', 'fs1 ≤ fs2'],
  FLTQ: ['静默小于比较', 'fs1 < fs2'],
  FLEQ: ['静默小于等于比较', 'fs1 ≤ fs2'],
  FCLASS: ['分类', 'classify(fs1)'],
  FROUND: ['舍入至整数值', 'round(fs1)'],
  FROUNDNX: ['舍入并报告不精确', 'round(fs1)'],
  FLI: ['加载常数', '常数表[index]'],
  FCVTMOD: ['截断并取低 32 位', 'sext(trunc(fs1)[31:0])'],
  FMVH: ['移出高半部', 'highHalf(fs1)'],
  FMVP: ['拼接整数寄存器对', 'concat(rs2,rs1)'],
}
const types: Record<string, string> = {
  H: '半精度',
  S: '单精度',
  D: '双精度',
  Q: '四倍精度',
  BF16: 'BF16',
  W: '有符号字',
  WU: '无符号字',
  L: '有符号双字',
  LU: '无符号双字',
  X: '整数',
}
const atomic: Record<string, string> = {
  LR: '保留加载',
  SC: '条件存储',
  AMOSWAP: '原子交换',
  AMOADD: '原子加法',
  AMOXOR: '原子异或',
  AMOAND: '原子按位与',
  AMOOR: '原子按位或',
  AMOMIN: '原子有符号最小值',
  AMOMAX: '原子有符号最大值',
  AMOMINU: '原子无符号最小值',
  AMOMAXU: '原子无符号最大值',
  AMOCAS: '原子比较交换',
}
const special: Record<string, string> = {
  'FENCE.I': '使后续取指观察到本核此前的指令内存写入',
  'FENCE.TSO': '按 TSO 规则约束读写顺序，允许普通写与后续普通读重排',
  PAUSE: '提示处理器暂缓执行，降低自旋等待的资源开销',
  'CBO.CLEAN': '将缓存块的脏数据写回',
  'CBO.FLUSH': '清理缓存块并使其无效',
  'CBO.INVAL': '使缓存块无效',
  'CBO.ZERO': '将目标缓存块清零',
  'PREFETCH.I': '预取将要执行的指令',
  'PREFETCH.R': '预取将要读取的数据',
  'PREFETCH.W': '预取将要写入的数据',
  'NTL.P1': '提示下一次访问不复用私有一级缓存',
  'NTL.PALL': '提示下一次访问不复用私有缓存',
  'NTL.S1': '提示下一次访问不复用至第一级共享缓存的各层',
  'NTL.ALL': '提示下一次访问不复用所有缓存层',
  'WRS.NTO': '等待保留集失效，无短超时',
  'WRS.STO': '等待保留集失效或短超时',
  MRET: '从机器模式陷阱返回',
  SRET: '从监管模式陷阱返回',
  WFI: '等待中断',
  'SFENCE.VMA': '同步页表写入和后续地址转换',
  'HFENCE.VVMA': '同步 VS 阶段地址转换',
  'HFENCE.GVMA': '同步 G 阶段地址转换',
  'SINVAL.VMA': '使指定地址转换缓存项失效',
  'HINVAL.VVMA': '使 VS 阶段地址转换失效',
  'HINVAL.GVMA': '使 G 阶段地址转换失效',
  'SFENCE.W.INVAL': '在转换失效前同步写操作',
  'SFENCE.INVAL.IR': '在转换失效后同步隐式读取',
  LD: '加载 64 位双字',
  SD: '存储 64 位双字',
  LWU: '加载字并零扩展到 64 位',
  ADDIW: '字立即数加法',
  SLLIW: '字立即数逻辑左移',
  SRLIW: '字立即数逻辑右移',
  SRAIW: '字立即数算术右移',
  ADDW: '字加法',
  SUBW: '字减法',
  SLLW: '字逻辑左移',
  SRLW: '字逻辑右移',
  SRAW: '字算术右移',
  MULW: '字乘法',
  DIVW: '有符号字除法',
  DIVUW: '无符号字除法',
  REMW: '有符号字求余',
  REMUW: '无符号字求余',
}
const vector: Record<string, string> = {
  ADD: '加法',
  SUB: '减法',
  RSUB: '反向减法',
  MIN: '最小值',
  MAX: '最大值',
  MINU: '无符号最小值',
  MAXU: '无符号最大值',
  AND: '按位与',
  OR: '按位或',
  XOR: '按位异或',
  ANDN: '按位与非',
  DIV: '除法',
  DIVU: '无符号除法',
  REM: '求余',
  REMU: '无符号求余',
  MUL: '乘法',
  MULHU: '无符号乘法高位',
  MULHSU: '混合乘法高位',
  MULH: '有符号乘法高位',
  SLL: '逻辑左移',
  SRL: '逻辑右移',
  SRA: '算术右移',
  ROL: '循环左移',
  ROR: '循环右移',
  RGATHER: '索引收集',
  RGATHEREI16: '16 位索引收集',
  SLIDEUP: '向上滑动',
  SLIDEDOWN: '向下滑动',
  SLIDE1UP: '上移一位并插入',
  SLIDE1DOWN: '下移一位并插入',
  ADC: '带进位加法',
  MADC: '加法输出进位掩码',
  SBC: '带借位减法',
  MSBC: '减法输出借位掩码',
  MERGE: '掩码合并',
  MV: '移动或广播',
  MSEQ: '相等比较',
  MSNE: '不等比较',
  MSLT: '小于比较',
  MSLTU: '无符号小于比较',
  MSLE: '小于等于比较',
  MSLEU: '无符号小于等于比较',
  MSGT: '大于比较',
  MSGTU: '无符号大于比较',
  SADDU: '无符号饱和加法',
  SADD: '饱和加法',
  SSUBU: '无符号饱和减法',
  SSUB: '饱和减法',
  SMUL: '定点饱和乘法',
  SSRL: '带舍入逻辑右移',
  SSRA: '带舍入算术右移',
  NSRL: '窄化逻辑右移',
  NSRA: '窄化算术右移',
  NCLIPU: '无符号窄化裁剪',
  NCLIP: '窄化裁剪',
  WREDSUMU: '无符号加宽归约和',
  WREDSUM: '加宽归约和',
  REDSUM: '求和归约',
  REDAND: '与归约',
  REDOR: '或归约',
  REDXOR: '异或归约',
  REDMIN: '最小值归约',
  REDMAX: '最大值归约',
  REDMINU: '无符号最小值归约',
  REDMAXU: '无符号最大值归约',
  AADDU: '无符号平均加法',
  AADD: '平均加法',
  ASUBU: '无符号平均减法',
  ASUB: '平均减法',
  ZEXT: '零扩展',
  SEXT: '符号扩展',
  COMPRESS: '按掩码压缩元素',
  MANDN: '掩码与非',
  MAND: '掩码与',
  MOR: '掩码或',
  MXOR: '掩码异或',
  MORN: '掩码或反值',
  MNAND: '掩码与后取反',
  MNOR: '掩码或后取反',
  MXNOR: '掩码同或',
  MSBF: '首个置位之前置位',
  MSOF: '仅保留首个置位',
  MSIF: '首个置位及之前置位',
  IOTA: '掩码前缀计数',
  ID: '生成元素索引',
  CPOP: '统计置位数',
  FIRST: '首个置位索引',
  MADD: '乘加并覆盖被乘数',
  NMSUB: '负乘加并覆盖被乘数',
  MACC: '乘加累积',
  NMSAC: '负乘加累积',
  WADDU: '无符号加宽加法',
  WADD: '加宽加法',
  WSUBU: '无符号加宽减法',
  WSUB: '加宽减法',
  WMULU: '无符号加宽乘法',
  WMULSU: '混合加宽乘法',
  WMUL: '加宽乘法',
  WMACCU: '无符号加宽乘累加',
  WMACC: '加宽乘累加',
  WMACCSU: '有符号与无符号加宽乘累加',
  WMACCUS: '无符号与有符号加宽乘累加',
  BREV: '逐元素位反转',
  BREV8: '逐字节位反转',
  REV8: '字节序反转',
  CLZ: '数前导零',
  CTZ: '数尾随零',
  WSLL: '加宽逻辑左移',
  CLMUL: '无进位乘法低位',
  CLMULH: '无进位乘法高位',
  MFNE: '浮点不等比较',
  MFEQ: '浮点相等比较',
  MFLT: '浮点小于比较',
  MFLE: '浮点小于等于比较',
  MFGT: '浮点大于比较',
  MFGE: '浮点大于等于比较',
  FREDUSUM: '浮点无序求和归约',
  FREDOSUM: '浮点有序求和归约',
  FREDMIN: '浮点最小值归约',
  FREDMAX: '浮点最大值归约',
  FWREDUSUM: '浮点加宽无序求和归约',
  FWREDOSUM: '浮点加宽有序求和归约',
  FRSQRT7: '浮点平方根倒数估算',
  FREC7: '浮点倒数估算',
  FRDIV: '浮点反向除法',
  FWMACCBF16: 'BF16 加宽融合乘累加',
  GMUL: 'GHASH 域乘法',
  GHSH: 'GHASH 加乘',
  AESDF: 'AES 解密末轮',
  AESDM: 'AES 解密中间轮',
  AESEF: 'AES 加密末轮',
  AESEM: 'AES 加密中间轮',
  AESZ: 'AES 初始轮密钥加',
  AESKF1: 'AES-128 密钥扩展',
  AESKF2: 'AES-256 密钥扩展',
  SHA2MS: 'SHA-2 消息扩展',
  SHA2CH: 'SHA-2 高半压缩',
  SHA2CL: 'SHA-2 低半压缩',
  SM4K: 'SM4 密钥扩展',
  SM4R: 'SM4 轮变换',
  SM3C: 'SM3 消息压缩',
  SM3ME: 'SM3 消息扩展',
}
const ops: Record<string, string> = {
  ADD: '+',
  SUB: '−',
  MUL: '×',
  DIV: '÷',
  AND: '&',
  OR: '|',
  XOR: '^',
  SLL: '<<',
  SRL: '>>>',
  SRA: '>>',
  MSEQ: '=',
  MSNE: '≠',
  MSLT: '<',
  MSLE: '≤',
  MSGT: '>',
}
function describeVector(name: string, keys: string[], ext: string) {
  const [root] = name.split('.')
  const group = ext.startsWith('Zvk') ? '密码' : '向量'
  if (root.startsWith('VSET'))
    return {
      title: '设置向量长度和类型',
      op: 'rd ← vl ← select(AVL,VLMAX)',
      group,
      detail: '设置元素宽度 SEW、寄存器组倍数 LMUL、尾部和掩码策略。实际处理的元素数写入 vl 和 rd。',
    }
  if (keys.includes('mem')) {
    const load = root[1] === 'L',
      stride = keys.includes('rs2'),
      index = keys.includes('vs2'),
      whole = /[1248]R/.test(root)
    const width = root.match(/(?:8|16|32|64)(?=FF|$)/)?.[0]
    const title =
      (whole
        ? '整组寄存器'
        : index
          ? root[2] === 'O'
            ? '有序索引'
            : '无序索引'
          : stride
            ? '固定步长'
            : width
              ? '单位步长'
              : '掩码') +
      (load ? '加载' : '存储') +
      (width && !whole ? ' ' + width + ' 位' : '') +
      (root.endsWith('FF') ? '（首故障）' : '')
    const addr = 'M[rs1 + ' + (index ? 'vs2[i]' : stride ? 'i × rs2' : 'i × 元素字节数') + ']'
    return {
      group,
      title,
      op:
        whole || !width
          ? load
            ? 'vd ← M[rs1…]'
            : 'M[rs1…] ← vs3'
          : load
            ? 'vd[i] ← ' + addr
            : addr + ' ← vs3[i]',
      detail:
        title +
        '。' +
        (index
          ? '位宽指定索引元素宽度，索引以字节为单位。'
          : whole
            ? '按编码指定的寄存器数量传输，不受 vl 限制。'
            : root.endsWith('FF')
              ? '非首元素发生同步异常时可以缩短 vl。'
              : '按有效元素访问内存。'),
    }
  }
  const key = root.slice(1)
  const fkey = key.slice(1)
  const fp = key.startsWith('F')
  let title =
    vector[key] ||
    (fp && (floatOps[key] || vector[fkey]) ? '浮点' + (floatOps[key]?.[0] || vector[fkey]) : '')
  if (/^F[WN]?CVT/.test(key))
    title =
      (key[1] === 'W' ? '加宽' : key[1] === 'N' ? '窄化' : '') +
      (key.endsWith('BF16') ? 'BF16 ' : '') +
      '浮点格式转换'
  if (/^MV\dR/.test(key)) title = '复制 ' + key[2] + ' 个向量寄存器'
  if (!title && fp && /M(ACC|ADD|SAC|SUB)/.test(key))
    title =
      '浮点' +
      (key.includes('W') ? '加宽' : '') +
      (key.includes('N') ? '负' : '') +
      (key.includes('AC') ? '融合乘累加' : '融合乘加') +
      (key.includes('S') ? '减项' : '')
  if (!title) throw Error('缺少向量语义 ' + name)
  const src = keys
    .slice(1)
    .filter((k) => k !== 'vm')
    .map((k) => (k.startsWith('vs') ? k + '[i]' : k.endsWith('5') ? 'imm' : k))
  const isMask = /^MS(EQ|NE|LTU?|LEU?|GTU?)$/.test(key)
  const symbol = ops[fp ? fkey : key]
  const dest = isMask ? 'vd.bit[i]' : keys[0] + (keys[0] === 'vd' && !key.includes('RED') ? '[i]' : '')
  const op =
    dest +
    ' ← ' +
    (symbol && src.length === 2 ? src.join(' ' + symbol + ' ') : title + '(' + src.join(', ') + ')')
  const detail =
    (isMask
      ? '比较结果按位打包到 vd 中，第 i 位为 1 表示元素 i 满足条件。'
      : key.includes('RED')
        ? '从 vs1[0] 开始归约 vs2 的有效元素，结果写入 vd[0]。'
        : keys.includes('rs1')
          ? '使用整数标量 rs1。'
          : keys.includes('fs1')
            ? '使用浮点标量 fs1。'
            : keys.includes('simm5')
              ? '立即数为有符号 5 位数。'
              : keys.includes('zimm5')
                ? '使用 5 位无符号立即数。'
                : keys.includes('vs1')
                  ? '操作数来自向量寄存器组。'
                  : '操作数按指令指定的元素或寄存器组组织。') +
    (keys.includes('vm')
      ? '附加 v0.t 时只更新掩码为 1 的有效元素，其余位置依照掩码与尾部策略处理。'
      : keys.includes('v0')
        ? 'v0 提供进位、借位或选择掩码。'
        : '')
  return { group, title, op, detail }
}
export function describe(name: string, ext: string, keys: string[]) {
  const [root, t, u] = name.split('.')
  const entry = (group: string, title: string, op: string, detail: string) => ({ group, title, op, detail })
  if (name.startsWith('V')) return describeVector(name, keys, ext)
  if (atomic[root]) {
    const title =
      atomic[root] +
      ' · ' +
      ({ B: '字节', H: '半字', W: '字', D: '双字', Q: '四字' } as Record<string, string>)[t]
    const op =
      root === 'LR'
        ? 'rd ← M[rs1]，建立保留'
        : root === 'SC'
          ? '成功时 M[rs1] ← rs2，rd ← 0'
          : root === 'AMOCAS'
            ? '若旧值 = rd 则写 rs2，rd ← 旧值'
            : 'rd ← 旧值，M[rs1] ← ' + atomic[root].slice(2) + '(旧值,rs2)'
    return entry(
      '原子',
      title,
      op,
      (root === 'SC'
        ? '保留有效才能存储，失败时 rd 非零。'
        : root === 'LR'
          ? '读取内存并标记保留集，与 SC 配合使用。'
          : '对同一地址完成不可分割的读、修改与写入。') + '后缀 .aq 表示获取，.rl 表示释放，.aqrl 兼具两者。',
    )
  }
  if (ext === 'Zicsr') {
    const k = name[4],
      src = name.endsWith('I') ? 'uimm' : 'rs1'
    return entry(
      '系统',
      'CSR ' +
        (k === 'W' ? '读写' : k === 'S' ? '读并置位' : '读并清位') +
        (src === 'uimm' ? '（立即数）' : ''),
      'rd ← 旧值，CSR ← ' + (k === 'W' ? '' : k === 'S' ? '旧值 | ' : '旧值 & ~') + src,
      '原子访问 12 位地址指定的控制状态寄存器。' +
        (k === 'W' ? 'rd 为 x0 时不读旧值。' : '源寄存器为 x0 或立即数为零时不写入。'),
    )
  }
  if (ext === 'Zicntr') {
    const kind = name.includes('CYCLE') ? '周期数' : name.includes('TIME') ? '时间计数' : '已退休指令数'
    return entry(
      '系统',
      '读取' + kind + (name.endsWith('H') ? '高位' : ''),
      'rd ← ' + name.slice(2).toLowerCase(),
      'CSRRS 的别名，无需修改计数器。教学模型中每周期推进一个时间单位。',
    )
  }
  if (ext.startsWith('Zb') || ext === 'Zicond') {
    const word = name.endsWith('W') && !name.endsWith('.UW'),
      shift = name.match(/^SH(\d)ADD/)
    const b = bit[name] || bit[name.slice(0, -1)]
    const title = shift ? '左移 ' + shift[1] + ' 位后相加' : (word ? '字' : '') + b[0]
    const exp = shift
      ? '(' + (name.endsWith('UW') ? 'zext(rs1[31:0])' : 'rs1') + ' << ' + shift[1] + ') + rs2'
      : b[1]
    return entry(
      '位操作',
      title,
      'rd ← ' + exp,
      title +
        '。' +
        (ext === 'Zbs'
          ? '位索引 i 取自' + (name.endsWith('I') ? '立即数。' : 'rs2 的低 log₂(XLEN) 位。')
          : word
            ? '操作低 32 位，结果符号扩展到 64 位。'
            : ext === 'Zbc'
              ? '将二进制位视作多项式系数，部分积用异或合并。'
              : name.startsWith('XPERM')
                ? 'rs2 提供索引，越界位置写零。'
                : '结果写入整数寄存器 rd。'),
    )
  }
  if (['F', 'D', 'Q', 'Zfh', 'Zfa', 'Zfbfmin'].includes(ext)) {
    const precision = types[t] || (root.endsWith('W') ? '单精度' : types[root.slice(-1)])
    if (/^F[LS][HWDQ]$/.test(root)) {
      const load = name[1] === 'L'
      return entry(
        '浮点',
        precision + '浮点' + (load ? '加载' : '存储'),
        load ? 'fd ← M[rs1 + imm]' : 'M[rs1 + imm] ← fs2',
        '基址来自整数寄存器，偏移量为有符号 12 位字节数。直接传输浮点位模式。',
      )
    }
    if (root === 'FCVT' || root === 'FMV') {
      const src = keys[1]
      const title = root === 'FCVT' ? types[u] + '转' + types[t] : '按位传送 ' + u + ' → ' + t
      return entry(
        '浮点',
        title,
        keys[0] + ' ← ' + (root === 'FCVT' ? 'convert_' + t + '(' + src + ')' : src),
        root === 'FCVT'
          ? '数值类型转换。需要舍入时可指定 rm，默认使用动态舍入模式。'
          : '直接复制位模式，不进行数值类型转换。',
      )
    }
    if (!floatOps[root]) throw Error(name)
    const [action, op] = floatOps[root]
    return entry(
      '浮点',
      precision + action,
      keys[0] + ' ← ' + op,
      precision +
        '浮点' +
        action +
        '。' +
        (keys.includes('rm')
          ? 'rm 可选 rne、rtz、rdn、rup、rmm 或 dyn。'
          : root === 'FCLASS'
            ? '输出一个 10 位独热编码，区分正负无穷、正规数、次正规数、零及两种 NaN。'
            : root === 'FLI'
              ? '从架构定义的 32 个常数中选择一个。'
              : '结果写入' + (keys[0] === 'rd' ? '整数' : '浮点') + '寄存器。'),
    )
  }
  if (ext.startsWith('Zk')) {
    const title = name.startsWith('AES')
      ? 'AES ' +
        (name.includes('KS')
          ? '密钥扩展'
          : name.includes('IM')
            ? '逆列混合'
            : name.includes('D')
              ? '解密轮'
              : '加密轮')
      : name.startsWith('SHA')
        ? 'SHA-' + name.slice(3, 6) + ' ' + name.slice(6)
        : name.startsWith('SM3')
          ? 'SM3 置换 ' + name.slice(3)
          : name.endsWith('KS')
            ? 'SM4 密钥扩展'
            : 'SM4 轮变换'
    return entry(
      '密码',
      title,
      'rd ← ' + name + '(' + keys.slice(1).join(', ') + ')',
      title +
        '。' +
        (keys.includes('bs')
          ? 'bs 取 0–3，指定 rs2 中参与变换的字节。'
          : '使用整数寄存器执行标准密码算法中的局部变换。'),
    )
  }
  if (/^H(LV|SV)/.test(name))
    return entry(
      '特权',
      '虚拟机' + (root === 'HSV' ? '存储' : '加载') + ' · ' + t,
      root === 'HSV' ? 'M[rs1] ← rs2' : 'rd ← M[rs1]',
      '按虚拟化地址转换和权限访问客户机内存。',
    )
  const title = special[name]
  if (!title) throw Error('缺少指令语义 ' + name)
  if (ext.startsWith('RV64'))
    return entry(
      'RV64',
      title,
      title + ' → ' + (name === 'SD' ? '内存' : 'rd'),
      title + '。' + (name.endsWith('W') ? '字运算的结果符号扩展到 64 位。' : '适用于 64 位整数架构。'),
    )
  return entry(
    ['特权', 'Svinval', 'H'].includes(ext) ? '特权' : '系统',
    title.split('，')[0],
    title,
    title + '。',
  )
}
