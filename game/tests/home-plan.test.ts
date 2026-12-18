/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { chickDef, duckDef, guineaPigDef } from '@content/animals'
import { gbp } from '@content/currencies'
import { t } from '@content/strings'
import { createHomePlan } from '@ui/overlays/homePlan'
import { landmarks, meadows, planFarm, siteChoices, starterLayout } from '@world/layout'

const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() }
const farm = planFarm(['goat', 'chicken'])
const press = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!.click()

afterEach(() => {
  document.body.replaceChildren()
  vi.clearAllMocks()
})

describe('choosing a home', () => {
  it('keeps the selected meadow in both the preview and the finished legacy farm', () => {
    const species = ['goat', 'chicken', 'sheep', 'donkey']
    const items = [{ itemId: 'dec-bench', instanceId: 'bench', x: -23, z: 5, rot: 0 }]
    const old = planFarm(species, { sheep: 'brook', donkey: 'hill' }, undefined, items)
    const onChoose = vi.fn()
    const { el } = createHomePlan({ audio, farm: old, def: guineaPigDef, formatMoney: gbp.format,
      reserved: { 'guinea-pig': 'green' }, onChoose })
    document.body.append(el)
    const expected = meadows.find(m => m.id === 'green')!
    const preview = el.querySelector('rect.preview')!
    const centerX = Number(preview.getAttribute('x')) + Number(preview.getAttribute('width')) / 2
    expect(centerX).toBe(expected.x)
    press('.la-btn--primary')
    expect(onChoose).toHaveBeenCalledWith('green')
    const placed = planFarm([...species, 'guinea-pig'], { ...old.sites, 'guinea-pig': 'green' }, undefined, items)
    expect(placed.bySpecies.get('guinea-pig')!.center).toEqual({ x: expected.x, z: expected.z })
  })

  it('still shows a pond and a usable choice when an old reservation conflicts with the hen house', () => {
    const old = planFarm(['goat', 'chicken'], {}, {
      version: 1, homes: {}, paths: [{ from: { x: 7, z: 1 }, to: { x: 16, z: 2 } }],
    })
    const onChoose = vi.fn()
    const { el } = createHomePlan({ audio, farm: old, def: duckDef, formatMoney: gbp.format,
      reserved: { rabbit: 'orchard', duck: 'green' }, onChoose })
    document.body.append(el)
    expect(el.querySelector('rect.pond.preview')).toBeTruthy()
    expect(el.querySelector('.la-plan-pin[aria-pressed="true"]')).toBeTruthy()
    press('.la-btn--primary')
    expect(onChoose).toHaveBeenCalledWith('brook')
  })

  it('centres the chick plan on the moved hen house and keeps both choices in view', () => {
    const layout = starterLayout()
    layout.homes.chicken = { x: 15, z: -10 }
    const moved = planFarm(['goat', 'chicken'], {}, layout)
    const { el } = createHomePlan({ audio, farm: moved, def: chickDef, formatMoney: gbp.format, onChoose: vi.fn() })
    const box = el.querySelector('.la-plan-map > svg')!.getAttribute('viewBox')!.split(' ').map(Number)
    expect(box).toEqual([7, -20, 22, 22])
    const pins = el.querySelectorAll<HTMLElement>('.la-plan-pin')
    expect(pins).toHaveLength(2)
    for (const pin of pins) {
      for (const v of [pin.style.left, pin.style.top]) {
        expect(parseFloat(v)).toBeGreaterThan(0)
        expect(parseFloat(v)).toBeLessThan(100)
      }
    }
  })

  it('previews the full pond bank, entrance and wallet price without committing a purchase', () => {
    const onChoose = vi.fn(), onBack = vi.fn()
    const { el } = createHomePlan({ audio, farm, def: duckDef, formatMoney: gbp.format, onChoose, onBack })
    document.body.append(el)
    const price = gbp.format(duckDef.unlockRequirements!.priceMinor)
    expect(el.textContent).toContain(t('plan.price', { price }))
    expect(audio.attachHoldToHear).toHaveBeenCalledWith(expect.any(HTMLElement), 'plan.price', { price })
    const options = siteChoices('duck', farm.sites)
    for (const [i, id] of options.entries()) {
      const home = planFarm([...farm.bySpecies.keys(), 'duck'], { duck: id }).pond!
      const pins = el.querySelectorAll<HTMLButtonElement>('.la-plan-pin')
      const labels = el.querySelectorAll<HTMLButtonElement>('.la-plan-choices button')
      const control = i % 2 ? labels[i]! : pins[i]!
      control.click()
      expect(pins[i]!.getAttribute('aria-pressed')).toBe('true')
      expect(labels[i]!.getAttribute('aria-pressed')).toBe('true')
      const bank = el.querySelector('rect.pond.preview')!
      expect(Number(bank.getAttribute('width'))).toBe(2 * landmarks.expansionPlotRadius)
      expect(Number(bank.getAttribute('x'))).toBe(home.center.x - landmarks.expansionPlotRadius)
      expect(el.querySelector('.entrance')!.getAttribute('transform')).toContain(`translate(${home.gate.x} ${home.gate.z})`)
      const side = home.gate.x < home.center.x ? 'left' : 'right'
      expect(el.querySelector('[role=status]')!.textContent).toContain(t('plan.entrance.' + side))
    }
    press('.la-overlay__exit')
    expect(onBack).toHaveBeenCalledOnce()
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('retains the reserved spot and lets a keeper use the suggestion on a free arrival', () => {
    const onChoose = vi.fn()
    const { el } = createHomePlan({ audio, farm, def: chickDef, formatMoney: gbp.format, reserved: { chick: 'far' }, onChoose })
    document.body.append(el)
    expect(el.textContent).toContain(t('plan.free'))
    expect(el.querySelector('[role=status]')!.textContent).toContain(t('plan.site.far'))
    press('.la-btn--primary')
    expect(onChoose).toHaveBeenCalledWith('far')
    press('.la-overlay__exit')
    expect(onChoose).toHaveBeenLastCalledWith('near')
  })
})
