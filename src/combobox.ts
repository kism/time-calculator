// A text box with a filtered dropdown list under it, styled like the box; a datalist's popup can't be styled.
// Options are [value, label?]; the label (an abbreviation's offset) is shown dim beside the value and is searched too

let lists = 0

export function combobox(input: HTMLInputElement, options: [value: string, label?: string][]): void {
  const list = document.createElement('ul')
  list.id = `listbox-${++lists}`
  list.setAttribute('role', 'listbox')
  list.hidden = true
  input.after(list)
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-controls', list.id)
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-expanded', 'false')

  let shown: HTMLLIElement[] = []
  let active = -1

  function setActive(index: number): void {
    shown[active]?.removeAttribute('aria-selected')
    active = index
    const li = shown[index]
    if (!li) {
      input.removeAttribute('aria-activedescendant')
      return
    }
    li.setAttribute('aria-selected', 'true')
    input.setAttribute('aria-activedescendant', li.id)
    li.scrollIntoView({ block: 'nearest' })
  }

  // ponytail: rebuilds the whole list (~470 items) per keystroke, fast enough; virtualise if the list grows a lot
  function open(): void {
    const query = input.value.trim().toLowerCase()
    shown = options
      .filter(([value, label]) => `${value} ${label ?? ''}`.toLowerCase().includes(query))
      .map(([value, label], i) => {
        const li = document.createElement('li')
        li.id = `${list.id}-${i}`
        li.setAttribute('role', 'option')
        li.dataset.value = value
        li.append(value)
        if (label) li.append(Object.assign(document.createElement('small'), { textContent: label }))
        return li
      })
    list.replaceChildren(...shown)
    active = -1
    input.removeAttribute('aria-activedescendant')
    list.hidden = !shown.length
    input.setAttribute('aria-expanded', String(!list.hidden))
  }

  function close(): void {
    list.hidden = true
    input.setAttribute('aria-expanded', 'false')
    input.removeAttribute('aria-activedescendant')
  }

  // Picking fires a synthetic input event, so listeners see it like typing; the list ignores untrusted ones
  function pick(li: HTMLLIElement): void {
    input.value = li.dataset.value ?? ''
    close()
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  input.addEventListener('click', open)
  input.addEventListener('input', (e) => {
    if (e.isTrusted) open()
  })
  input.addEventListener('blur', close)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (list.hidden) open()
      setActive(Math.max(0, Math.min(shown.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))))
    } else if (e.key === 'Enter' && !list.hidden) {
      // With nothing highlighted, Enter takes the first match of what's typed
      const li = shown[active] ?? (input.value.trim() ? shown[0] : undefined)
      if (li) pick(li)
    } else if (e.key === 'Escape') close()
  })
  // mousedown would blur the box (closing the list) before the click lands
  list.addEventListener('mousedown', (e) => e.preventDefault())
  list.addEventListener('click', (e) => {
    const li = (e.target as Element).closest('li')
    if (li) pick(li)
  })
}
