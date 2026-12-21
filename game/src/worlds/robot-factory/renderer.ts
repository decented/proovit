import { WebGLRenderer } from 'three';

// One context for the visible activity. Machines without WebGL keep the
// equivalent controls and can still open their existing projects.
export function factoryRenderer() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!context) throw new Error('WebGL 2 unavailable');
  return new WebGLRenderer({ canvas, context, antialias: true });
}
