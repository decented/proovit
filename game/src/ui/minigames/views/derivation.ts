import { denominationLabel, gbp } from '@content/currencies'
import { feel } from '@tuning/index'
import type { MinigameModule } from '../contract'
import { DerivationModel, type StampRow } from '../models/derivation'
import { attachCommitFlow } from '../shared/commit-flow'
import { iconLabel } from '../shared/icon-label'
import { createMinigameShell } from '../shared/overlay-shell'
import { applyScene } from '../shared/scene-art'

const p = feel.palette

function ensureStyles(): void {
  if (document.getElementById('derive-style')) return
  const style = document.createElement('style')
  style.id = 'derive-style'
  style.textContent = `
    /* One vertical scroll on short screens, never a second narrow scroller
       between a fixed keypad and the commit button. */
    .mg-shell.derive-shell { overflow-y:auto; }
    .derive-shell > * { flex-shrink:0; }
    .derive-shell .mg-tray { display:flex; flex:1 0 auto; padding:0; overflow:hidden; }
    .derive-shell [data-mg-scene], .derive-desk { display:flex; flex:1; min-width:0; }
    .derive-shell .mg-answer input { min-width:6ch; }
    .derive-desk { padding:14px 10px; }
    .derive-move svg { transform:rotate(-90deg); }
    .derive-board {
      display:flex; flex-wrap:wrap; align-items:center; justify-content:center;
      width:min(710px,100%); margin:auto; gap:10px 24px; padding:16px;
      border-radius:16px; background:${p.uiPanel}; color:${p.uiInk};
      box-shadow:0 0 0 5px ${p.woodDark},0 6px 0 5px ${p.barnRoof},0 10px 22px #0003;
    }
    .derive-chart { flex:1 1 280px; min-width:0; text-align:center; }
    .derive-chart svg { display:block; margin:0 auto; width:100%; max-height:clamp(132px,36vh,285px); }
    .derive-title { font-weight:bold; color:${p.barnRoof}; text-align:center; margin:0 0 5px; }
    .derive-dashboard { flex:1 1 205px; min-width:0; max-width:320px; text-align:center; }
    .derive-guide { margin:0 auto 10px; line-height:1.25; }
    .derive-readout { display:flex; flex-wrap:wrap; justify-content:space-evenly; gap:8px; }
    .derive-readout b { display:block; padding:3px; font-size:1.4em; }
    .derive-actions { display:flex; flex-wrap:wrap; justify-content:center; gap:10px; margin-top:8px; }
    .derive-actions .mg-btn { padding:6px 12px; min-height:48px; }
    .derive-coins { display:flex; flex-wrap:wrap; gap:4px; justify-content:center; padding:10px;
      min-height:70px; max-height:28vh; overflow:auto; border-radius:20px; background:${p.uiPanelEdge}; box-shadow:inset 0 3px 5px #0002; }
    .derive-coins span { display:grid; place-items:center; min-width:46px; height:46px; padding-inline:4px;
      border-radius:50%; font-size: .9em; background:${p.straw}; font-weight:700; border:3px double ${p.woodDark}; }
    @media(min-width:651px) and (max-width:920px) {
      .derive-shell .mg-top { flex-wrap:wrap; }
      .derive-shell .mg-prompt { order:-1; flex:1 1 100%; }
      .derive-shell .mg-top > .mg-btn { flex:1; min-height:48px; }
    }
    @media(max-width:720px), (max-height:540px) {
      .mg-shell.derive-shell { padding:8px; }
      .derive-shell .mg-top > .mg-btn { white-space:normal; line-height:1.2; }
      .derive-shell .mg-prompt { font-size:.9em; }
      .derive-shell .mg-bottom { gap:6px; }
      .derive-shell .mg-bottom .mg-btn { min-height:48px; line-height:1.2; font-size:.9em; padding:6px; }
      .derive-board { padding:8px; gap:6px 14px; }
      .derive-chart svg { max-height:clamp(126px,22vh,185px); }
      .derive-dashboard { font-size:.9em; }
      .derive-actions .mg-btn { padding:2px 8px; }
      .derive-title { display:none; }
      .derive-readout b { padding:0; }
      .derive-guide { margin-bottom:5px; }
    }
    @media(max-width:480px) {
      .derive-shell .mg-top > .mg-btn svg, .derive-shell .mg-bottom svg,
      .derive-actions .mg-btn svg, .derive-shell .mg-bottom .mg-spacer { display:none; }
      .derive-shell .mg-bottom .mg-btn { flex:1; }
      .derive-actions { gap:6px; }
      .derive-actions .mg-btn { padding:2px 6px; }
      .derive-shell .mg-answer label { flex:1; min-width:150px; }
      .derive-chart svg { max-height:clamp(115px,18vh,160px); }
    }
    @media(max-height:460px) and (min-width:651px) {
      .derive-shell .mg-top { flex-wrap:nowrap; }
      .derive-shell .mg-top > .mg-btn { flex:0 0 auto; padding:4px; font-size:.8em; }
      .derive-shell .mg-top > .mg-btn svg, .derive-actions .mg-btn svg { display:none; }
      .derive-shell .mg-prompt { order:0; flex:1; padding:4px 8px; line-height:1.25; }
      .derive-shell .mg-prompt .mg-btn { width:48px; min-width:48px; padding:0; }
      .derive-shell .mg-prompt .mg-btn .mg-iconlabel > span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
      .derive-desk { padding:8px; }
      .derive-shell .mg-answer { padding-block:3px; }
      .derive-board { padding-block:4px; }
      .derive-chart { flex-basis:205px; }
      .derive-dashboard { flex-basis:360px; max-width:420px; line-height:1.25; }
      .derive-actions { gap:6px; margin-top:4px; }
    }
    @media(max-height:640px) and (max-width:480px) {
      .derive-shell .mg-prompt { font-size:.84em; }
      .derive-shell .mg-prompt > .mg-iconlabel svg { display:none; }
      .derive-shell .mg-answer-hint { display:none; }
      .derive-coins { min-height:50px; padding:3px; }
      .derive-desk { padding:8px; }
      .derive-board { padding:5px; gap:4px; }
    }
  `
  document.head.appendChild(style)
}

/** Filled blue discs are already on Pip's chart. A new stamp has both a
 * different colour and a tick, so children can separate the two by shape. */
function chart(rows: readonly StampRow[]): string {
  const width = rows[0]!.columns * 24
  const height = rows.length * 24
  const strips = rows.map(({ fixed, added, columns }, i) => {
    const marks = Array.from({ length: columns }, (_, j) => {
      const centre = j * 24 + 12
      if (j < fixed) return `<circle cx="${centre}" cy="12" r="8" fill="${p.enamelTrim}"/>`
      if (j >= fixed + added) return `<circle cx="${centre}" cy="12" r="8" stroke="${p.scoopMetalDark}" stroke-dasharray="2 2" fill="none"/>`
      return `<g transform="translate(${centre} 12)"><rect x="-9" y="-9" width="18" height="18" rx="5" fill="${p.carrotLeafDark}"/><path d="M-5 0l3 3 7-7" fill="none" stroke="${p.uiPanel}" stroke-linecap="round" stroke-width="2.5"/></g>`
    }).join('')
    return `<g transform="translate(0 ${i*24})"><rect width="${width}" height="23" fill="${i%2 ? p.enamel : p.skyHorizon}" rx="4"/>${marks}</g>`
  })
  return `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">${strips.join('')}</svg>`
}

function panel(name: string): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'derive-' + name
  return el
}

export const derivationMinigame: MinigameModule = {
  id: 'derivation',
  mount(task, host, cb, saved) {
    ensureStyles()
    const currency = host.answerCurrency ?? gbp
    const model = new DerivationModel(task, currency.denominationsMinor, saved)
    const { kind } = model
    const money = kind === 'count-up'
    const shell = createMinigameShell({
      task, host, cb,
      commitKey: money ? 'derive.return' : 'derive.finish',
      promptKey: task.promptTextKey, promptSlots: task.promptSlots,
      ...(kind === 'bridge-ten' && { questionKey: 'derive.remaining' }),
    })
    const v = task.variables
    const guideKey = 'derive.' + kind + '.guide'
    const slots = task.promptSlots
    const coinFace = (value: number) => currency.code === 'SATS' && value === 1
      ? host.t('derive.oneSat') : denominationLabel(currency, value)
    const desk = panel('desk')
    shell.scene.closest('.mg-shell')?.classList.add('derive-shell')
    applyScene(desk, 'barn')
    const board = panel('board')
    const paper = panel('chart')
    const title = panel('title')
    title.append(iconLabel(host, money ? 'derive.money' : 'derive.chart'))
    const picture = panel(money ? 'coins' : 'stamps')
    picture.setAttribute('aria-hidden', 'true')
    paper.append(title, picture)
    const dashboard = panel('dashboard')
    const guide = panel('guide')
    guide.append(iconLabel(host, guideKey, slots))
    const readout = panel('readout')
    readout.setAttribute('role', 'status')
    readout.setAttribute('aria-atomic', 'true')
    const controls = panel('actions')
    let resolving = false
    const actions = model.actions.map(delta => {
      const key = money ? 'derive.coin' : delta < 0 ? 'derive.remove' : kind === 'bridge-ten' ? 'derive.move'
        : kind === 'tens' || v.perGroup ? 'derive.strip' : 'derive.stamp'
      const button = document.createElement('button')
      button.type = 'button'
      button.className = key === 'derive.move' ? 'mg-btn derive-move' : 'mg-btn'
      button.append(iconLabel(host, key, money ? { amount: coinFace(delta) } : undefined))
      button.addEventListener('click', event => {
        if (resolving || !model.move(delta)) return
        shell.interaction.noteMode(event.detail === 0 ? 'keyboard' : 'tapToPlace')
        shell.markActivity()
        render()
      })
      controls.append(button)
      return { button, delta }
    })
    dashboard.append(guide, readout, controls)
    board.append(paper, dashboard)
    desk.append(board)
    shell.scene.append(desk)

    function metric(key: string, value: number): HTMLElement {
      const el = document.createElement('span')
      const numeral = document.createElement('b')
      numeral.textContent = !money ? String(value) : currency.code === 'SATS' ? coinFace(value) : currency.format(value)
      el.append(host.t(key), numeral)
      return el
    }

    function render(): void {
      const rows = model.rows()
      const moves = model.serialize().moves
      if (money) {
        picture.replaceChildren(...moves.map(value => {
          const coin = document.createElement('span')
          coin.textContent = coinFace(value)
          return coin
        }))
      } else picture.innerHTML = chart(rows)
      const key = money ? 'derive.money' : kind === 'bridge-ten' ? 'derive.nextRow'
        : kind === 'tens' ? 'derive.newMarks' : 'derive.total'
      readout.replaceChildren(metric(key, model.amount))
      if (money) readout.prepend(metric('derive.reached', v.price! + model.progress))
      if (rows.length === 10) readout.prepend(metric('derive.strips', rows.filter(r => r.fixed || r.added).length))
      if (rows.length === 2) {
        const i = kind === 'bridge-ten' ? 0 : 1
        readout.prepend(metric(i === 0 ? 'derive.firstRow' : 'derive.row', rows[i]!.fixed + rows[i]!.added))
      }
      for (const { button, delta } of actions) button.disabled = resolving || !model.canMove(delta)
      shell.setCommitEnabled(!resolving && moves.length > 0)
    }

    shell.onUndo(() => {
      if (!model.undo()) return
      shell.noteUndo()
      render()
    })
    shell.setSerializer(() => model.serialize())
    let completedByHand = false
    attachCommitFlow({
      shell, host,
      classify: () => {
        const result = model.classifyCommit()
        completedByHand = result.correct && model.usedStrategy
        return result
      },
      onIncorrectFirst: () => shell.promptCaption(guideKey, slots),
      bridge: () => null,
      finishAfterManual: () => true,
      *complete() {
        resolving = true
        // A large stack of wrong coins should never mean watching a long
        // rewind after giving a correct spoken or typed answer.
        if (model.amount > task.canonicalAnswer && money) model.demonstrate()
        while (model.step()) {
          render()
          if (!host.reducedMotion) yield
        }
        render()
        guide.replaceChildren(iconLabel(host, 'derive.explain.' + kind, {
          ...v, ...slots,
          ...(kind === 'tens' && { extra: v.missing! / 10 }),
          ...(kind === 'distribute' && { extra: v.total! - v.anchor! }),
          ...(money && { change: currency.format(v.change!) }),
        }))
      },
      extras: () => ({
        strategyObservations: completedByHand ? [task.intent.atomId] : [],
        undoCount: model.serialize().undoCount,
      }),
    })
    render()
    return {
      feedback: {
        highlight: () => picture.classList.add('mg-highlight'),
        prompt: (key, values) => shell.promptCaption(key, values),
        async demonstrateStep() {
          if (!resolving && model.step()) { render(); shell.markActivity() }
        },
        async demonstrateAll() {
          if (resolving) return
          model.demonstrate()
          render()
          shell.setWorkedSolutionShown()
        },
        setScaffolds: profile => shell.applyScaffolds(profile),
        restoreState: () => render(),
      },
      pause: () => shell.pause(), resume: () => shell.resume(),
      destroy() { desk.remove(); shell.destroy() },
      serialize: () => model.serialize(),
    }
  },
}
