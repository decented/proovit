import type { StageInspection } from '@world/stage/types'
import type { MinigameHost } from '../contract'
import { mgButton } from './icon-label'

/** Inspect the same live pieces. A modal keeps a counting tap from moving one. */
export function attachCloseUp(host: MinigameHost, inspection: StageInspection, shell: HTMLElement,
  controls: HTMLElement, canOpen: () => boolean, onOpen: () => void, onClose: () => void) {
  const dialog = document.createElement('dialog')
  dialog.className = 'mg-close-up'
  dialog.setAttribute('aria-label', host.t('minigame.inspect.open'))
  const toolbar = document.createElement('div')
  toolbar.className = 'mg-inspect-controls'
  const select = document.createElement('select')
  select.setAttribute('aria-label', host.t('minigame.inspect.choose'))
  const tray = shell.querySelector<HTMLElement>('.mg-tray')!
  const scene = tray.querySelector('[data-mg-scene]')
  function refreshTargets() { scene?.dispatchEvent(new Event('benchviewchange')) }
  function fitWorkSurface() {
    const area = shell.getBoundingClientRect()
    const free = tray.getBoundingClientRect()
    const top = dialog.open ? toolbar.getBoundingClientRect().bottom : free.top
    inspection.setWorkInsets(Math.max(0, top - area.top), dialog.open ? 8 : Math.max(0, area.bottom - free.bottom))
  }
  const observer = new ResizeObserver(() => { fitWorkSurface(); refreshTargets() })
  observer.observe(tray)
  observer.observe(shell)
  select.onchange = () => inspection.lookCloser(select.value)
  const back = mgButton(host, 'minigame.inspect.back', {onPress: () => dialog.close()})
  toolbar.append(select, back)
  dialog.append(toolbar)
  shell.append(dialog)
  const opener = mgButton(host, 'minigame.inspect.open', {quiet:true, onPress() {
    if (!canOpen()) return
    const targets = inspection.closeUpTargets()
    if (!targets.length) return
    select.replaceChildren()
    for (const target of targets) {
      const text = target.name ? host.t('minigame.inspect.namedBowl', {name:target.name})
        : host.t('minigame.inspect.' + target.kind, {n:target.number ?? 1})
      select.add(new Option(text, target.id))
    }
    const contents = host.stage?.snapshot().contents
    const filled = targets.find(target => contents?.[target.id]?.length)
    select.value = filled?.id ?? targets[0]!.id
    shell.classList.add('mg-inspecting')
    dialog.showModal()
    fitWorkSurface()
    inspection.lookCloser(select.value)
    onOpen()
    select.focus()
  }})
  controls.append(opener)
  fitWorkSurface()
  dialog.onclose = () => {
    shell.classList.remove('mg-inspecting')
    fitWorkSurface()
    inspection.lookCloser(null)
    refreshTargets()
    onClose()
    opener.focus({preventScroll:true})
  }
  return () => {
    observer.disconnect()
    dialog.onclose = null
    shell.classList.remove('mg-inspecting')
    if (dialog.open) {
      inspection.lookCloser(null)
      dialog.close()
    }
  }
}
