import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Eraser, Keyboard, Redo2, Undo2 } from 'lucide-react'
import { abi, defs } from './isa'
import { fpAbi } from './operands'
import {
  atEnd,
  insertOperand,
  insertTemplate,
  operandOptions,
  targetOperand,
  template,
  templates,
  type Edit,
} from './shortcuts'

type Field = HTMLTextAreaElement | HTMLInputElement
type Shortcut = 'instruction' | 'operand'

// Programmatic replacements don't enter the browser's undo stack. Keep the
// text and selection together so undo works across both typing and shortcuts.
export function useQuickEdit<T extends Field>(initial: string) {
  const ref = useRef<T>(null)
  const [edit, setEdit] = useState(() => atEnd(initial))
  const past = useRef<Edit[]>([]),
    future = useRef<Edit[]>([])
  const restore = useRef(false)
  function read() {
    const el = ref.current!
    return { text: el.value, start: el.selectionStart!, end: el.selectionEnd! }
  }
  useLayoutEffect(() => {
    const el = ref.current!
    if (!restore.current) return
    restore.current = false
    if (!window.matchMedia('(pointer: coarse)').matches) el.focus({ preventScroll: true })
    el.setSelectionRange(edit.start, edit.end)
    if (el instanceof HTMLTextAreaElement && !edit.text.slice(edit.end).includes('\n'))
      el.scrollTop = el.scrollHeight
  }, [edit])
  useLayoutEffect(() => {
    const el = ref.current!
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  function update(next: Edit, typed = false) {
    const before = typed ? edit : read()
    if (before.text !== next.text) {
      past.current.push(before)
      if (past.current.length > 100) past.current.shift()
      future.current = []
    }
    restore.current = !typed
    setEdit(next)
  }
  function history(redo = false) {
    const next = (redo ? future : past).current.pop()
    if (!next) return
    const destination = redo ? past : future
    destination.current.push(read())
    restore.current = true
    setEdit(next)
  }
  function onKeyDown(e: KeyboardEvent<T>) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.nativeEvent.isComposing) return
    const key = e.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    e.preventDefault()
    history(e.shiftKey || key === 'y')
  }
  function insert(kind: Shortcut, text: string) {
    const before = read()
    update(
      kind === 'instruction'
        ? insertTemplate(before, text, ref.current instanceof HTMLTextAreaElement)
        : insertOperand(before, text),
    )
  }
  function reset(text: string) {
    past.current = []
    future.current = []
    setEdit(atEnd(text))
  }
  return {
    value: edit.text,
    input: {
      ref,
      value: edit.text,
      onKeyDown,
      onChange: () => update(read(), true),
      onSelect: () => {
        const next = read()
        if (next.text === edit.text && (next.start !== edit.start || next.end !== edit.end)) setEdit(next)
      },
    },
    reset,
    replace: (text: string) => update(atEnd(text)),
    shortcuts: {
      insert,
      edit,
      selectRange: (start: number, end: number) => update({ text: edit.text, start, end }),
    },
    actions: (
      <div className="edit-actions">
        <button
          aria-label="撤销"
          title="撤销 (Ctrl / ⌘ Z)"
          disabled={!past.current.length}
          onClick={() => history()}
        >
          <Undo2 />
        </button>
        <button
          aria-label="重做"
          title="重做 (Ctrl / ⌘ Shift Z)"
          disabled={!future.current.length}
          onClick={() => history(true)}
        >
          <Redo2 />
        </button>
        <span />
        <button disabled={!edit.text} onClick={() => update(atEnd(''))}>
          <Eraser />
          清空
        </button>
      </div>
    ),
  }
}

type Group = keyof typeof templates | '寄存器' | '立即数'
const groups: Group[] = [...(Object.keys(templates) as (keyof typeof templates)[]), '寄存器', '立即数']
const banks = ['整数 x', 'ABI', '浮点 f', '向量 v']
const immediates = ['-16', '-8', '-4', '-1', '0', '1', '2', '4', '8', '12', '16', '32']

export function QuickInput({
  insert,
  edit,
  selectRange,
  multiline = false,
}: {
  insert: (kind: Shortcut, text: string) => void
  edit: Edit
  selectRange: (start: number, end: number) => void
  multiline?: boolean
}) {
  const [group, choose] = useState<Group>('常用')
  const [bank, switchBank] = useState(0)
  const [preview, show] = useState('')
  const registers = group === '寄存器'
  const operand = registers || group === '立即数'
  const options = operand ? operandOptions(edit, registers) : []
  const target = operand ? targetOperand(edit, registers) : edit
  const keys = registers
    ? bank === 1
      ? abi
      : Array.from({ length: 32 }, (_, n) => ['x', '', 'f', 'v'][bank] + n)
    : group === '立即数'
      ? immediates
      : templates[group].split(' ')
  function select(g: Group) {
    if (g === '寄存器' || g === '立即数') {
      const { start, end } = targetOperand(edit, g === '寄存器')
      selectRange(start, end)
      const s = edit.text.slice(start, end).toLowerCase()
      if (abi.includes(s) || s === 'fp') switchBank(1)
      else if (fpAbi.includes(s)) switchBank(2)
      else if (/^[xfv]\d+$/.test(s)) switchBank(s[0] === 'f' ? 2 : s[0] === 'v' ? 3 : 0)
    }
    show('')
    choose(g)
  }
  return (
    <div className="quick" role="group" aria-label="快捷输入">
      <div className="quick-nav">
        <strong>
          <Keyboard />
          快捷输入
        </strong>
        <div className="quick-groups">
          {groups.map((g) => (
            <button key={g} aria-pressed={group === g} onClick={() => select(g)}>
              {g}
            </button>
          ))}
        </div>
      </div>
      {registers && (
        <div className="quick-banks">
          {banks.map((b, i) => (
            <button key={b} aria-pressed={bank === i} onClick={() => switchBank(i)}>
              {b}
            </button>
          ))}
        </div>
      )}
      <div className={'quick-keys' + (registers ? ' reg-keys' : group === '扩展' ? ' ext-keys' : '')}>
        {keys.map((key) => {
          const text = operand ? key : template(key)
          const desc = registers
            ? bank === 1
              ? 'x' + abi.indexOf(key)
              : bank === 0
                ? abi[Number(key.slice(1))]
                : key
            : operand
              ? key
              : text
          const title = defs[key] ? desc + ' · ' + defs[key].title : desc
          return (
            <button
              key={key}
              title={title}
              onMouseEnter={() => show(title)}
              onMouseLeave={() => show('')}
              onFocus={() => show(title)}
              onBlur={() => show('')}
              onClick={() => insert(operand ? 'operand' : 'instruction', text)}
            >
              {key}
            </button>
          )
        })}
      </div>
      {options.length > 0 ? (
        <div className="quick-targets">
          <span>替换位置</span>
          {options.map(({ start, end }, index) => {
            const label = edit.text.slice(start, end)
            return (
              <button
                key={start}
                aria-label={'选择第 ' + (index + 1) + ' 个' + group + ' ' + label}
                aria-pressed={target.start === start && target.end === end}
                onClick={() => selectRange(start, end)}
              >
                {label}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="quick-help">
          {operand ? (
            '点按即可填入光标所在位置。'
          ) : preview ? (
            <code>{preview}</code>
          ) : multiline ? (
            '在当前行下方插入指令，选中整行可替换。'
          ) : (
            '点按填入完整示例，可继续修改操作数。'
          )}
        </div>
      )}
    </div>
  )
}
