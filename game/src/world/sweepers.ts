import type { Group } from 'three'
import type { GameDayState, PlacedItem } from '@core/types'
import type { DropSite, ScrapId } from '@core/session/paths'
import { crosses, distance } from './layoutGeometry'
import type { Pt, ObstacleCircle } from './layout'

const radius = 6
const waitSeconds = 12
const speed = 1.8
type Job = { id: ScrapId; site: DropSite; progress: number; returning: boolean }

/** A sweeper leaves its parking spot, collects one scrap and reverses back.
 * The saved layout is always the parking spot, even during a trip. */
export class Sweepers {
  private waiting = new Map<ScrapId, { site: DropSite; age: number }>()
  private jobs = new Map<string, Job>()

  scatter(ids: readonly ScrapId[], sites: GameDayState['pathSites']) {
    for (const id of this.waiting.keys()) if (!ids.includes(id)) this.waiting.delete(id)
    for (const id of ids) {
      const site = sites?.[id]
      if (site && this.waiting.get(id)?.site !== site) this.waiting.set(id, { site, age: 0 })
    }
  }

  reset() {
    this.waiting.clear()
    this.jobs.clear()
  }

  update(dt: number, robots: readonly PlacedItem[], refs: ReadonlyMap<string, Group>,
    scenery: readonly ObstacleCircle[], reduced: boolean, collect: (id: ScrapId) => void) {
    if (!robots.length) return
    for (const piece of this.waiting.values()) piece.age += dt
    for (const home of robots) {
      const mesh = refs.get(home.instanceId)
      if (!mesh) continue
      let job = this.jobs.get(home.instanceId)
      if (!job) {
        for (const [id, { site, age }] of this.waiting) {
          if (age < waitSeconds || distance(home, site) > radius) continue
          if ([...this.jobs.values()].some(j => j.id === id)) continue
          if (scenery.some(o => (o.x !== home.x || o.z !== home.z) && crosses(home, site, o, .4))) continue
          job = { id, site, progress: 0, returning: false }
          this.jobs.set(home.instanceId, job)
          break
        }
      }
      if (!job) continue
      const { id, site } = job
      // The keeper may pick it up on the way.
      if (this.waiting.get(id)?.site !== site) job.returning = true
      const step = speed * dt / Math.max(.1, distance(home, site))
      job.progress = Math.max(0, Math.min(1, job.progress + (job.returning ? -step : step)))
      if (!reduced) {
        mesh.rotation.y = Math.atan2(site.x - home.x, site.z - home.z)
        mesh.position.x = home.x + job.progress * (site.x - home.x)
        mesh.position.z = home.z + job.progress * (site.z - home.z)
      }
      if (job.progress === 1) {
        job.returning = true
        this.waiting.delete(id)
        collect(id)
      } else if (job.progress === 0) {
        mesh.rotation.y = home.rot
        mesh.position.set(home.x, 0, home.z)
        this.jobs.delete(home.instanceId)
      }
    }
  }
}
