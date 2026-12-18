import type { AudioPromptService } from '@core/ports'
import type { Batch, Goods } from '@core/economy/produce'
import { t } from '@content/strings'
import { feel } from '@tuning/index'
import { button, h, iconLabel, overlay } from './dom'

interface Options {
  audio: AudioPromptService
  kind: Goods
  batch: Batch
  price: string
  onPack(): Batch
  onSell(): void
  onBack(): void
}

/** Each pair belongs to one animal. One tap fills one bottle or rolls one ball. */
export function createPacking(opts: Options) {
  const { audio, kind, price } = opts
  const { root, body } = overlay({ titleKey: 'goods.' + kind, audio, onExit: opts.onBack })
  const groups = h('div', 'la-crates')
  const note = h('p')
  note.setAttribute('role', 'status')
  const pack = button({ key:'goods.pack.' + kind, audio, kind:'primary', onPress: () => {
    draw(opts.onPack())
    if (pack.hidden) sell.focus()
  } })
  const sell = button({ key:'goods.sell', audio, kind:'primary', onPress:opts.onSell })
  body.append(iconLabel({ key:'goods.hint.' + kind, audio, tag:'p', slots:{ price } }), groups, note, pack, sell)

  function draw(batch: Batch) {
    groups.replaceChildren()
    const units = feel.produce[kind].units
    for (let i = 0; i < batch.quantity; i += units) {
      const pair = h('div')
      for (let j = 0; j < units; j++) {
        const piece = h('span', 'la-' + kind)
        piece.classList.toggle('packed', i + j < batch.packed)
        piece.setAttribute('aria-hidden', 'true')
        pair.append(piece)
      }
      groups.append(pair)
    }
    pack.hidden = batch.packed === batch.quantity
    sell.hidden = !pack.hidden
    note.textContent = t('goods.progress', { count:batch.packed, total:batch.quantity })
  }
  draw(opts.batch)
  return { el:root, destroy: () => root.remove() }
}
