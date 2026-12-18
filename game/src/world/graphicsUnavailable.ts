/** Distinguish an unavailable graphics context from a failed save or scene. */
export class GraphicsUnavailable extends Error {
  constructor(cause?: unknown) {
    super('Could not start WebGL 2', { cause })
    this.name = 'GraphicsUnavailable'
  }
}
