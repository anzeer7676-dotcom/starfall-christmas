import type { PointerState } from './types';

interface PointerCallbacks {
  onClick(ndcX: number, ndcY: number): void;
}

export class PointerController {
  readonly state: PointerState = {
    x: 0,
    y: 0,
    viewYaw: 0,
    viewPitch: 0,
    dragDeltaX: 0,
    dragDeltaY: 0,
    dragging: false,
  };

  private readonly element: HTMLElement;
  private readonly callbacks: PointerCallbacks;
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private lastX = 0;
  private lastY = 0;
  private targetYaw = 0;
  private targetPitch = 0;

  constructor(element: HTMLElement, callbacks: PointerCallbacks) {
    this.element = element;
    this.callbacks = callbacks;
    element.addEventListener('pointerdown', this.handlePointerDown);
    element.addEventListener('pointermove', this.handlePointerMove);
    element.addEventListener('pointerup', this.handlePointerUp);
    element.addEventListener('pointercancel', this.handlePointerCancel);
    element.addEventListener('pointerleave', this.handlePointerLeave);
  }

  update(dt: number): void {
    if (!this.state.dragging) {
      this.targetYaw *= Math.exp(-dt * 2.1);
      this.targetPitch *= Math.exp(-dt * 2.4);
    }
    const smoothing = 1 - Math.exp(-dt * 10);
    this.state.viewYaw += (this.targetYaw - this.state.viewYaw) * smoothing;
    this.state.viewPitch += (this.targetPitch - this.state.viewPitch) * smoothing;
    this.state.dragDeltaX *= Math.exp(-dt * 12);
    this.state.dragDeltaY *= Math.exp(-dt * 12);
  }

  resetView(): void {
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  dispose(): void {
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    this.element.removeEventListener('pointermove', this.handlePointerMove);
    this.element.removeEventListener('pointerup', this.handlePointerUp);
    this.element.removeEventListener('pointercancel', this.handlePointerCancel);
    this.element.removeEventListener('pointerleave', this.handlePointerLeave);
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.pointerId !== null) return;
    this.pointerId = event.pointerId;
    this.element.setPointerCapture(event.pointerId);
    this.state.dragging = true;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.startTime = performance.now();
    this.updateFromClient(event.clientX, event.clientY);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.updateFromClient(event.clientX, event.clientY);
    if (this.pointerId !== event.pointerId || !this.state.dragging) return;

    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.targetYaw = Math.max(-0.17, Math.min(0.17, this.targetYaw + dx * 0.0022));
    this.targetPitch = Math.max(-0.1, Math.min(0.1, this.targetPitch + dy * 0.0016));
    this.state.dragDeltaX += dx / Math.max(1, innerWidth);
    this.state.dragDeltaY += dy / Math.max(1, innerHeight);
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.pointerId !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - this.startX, event.clientY - this.startY);
    const duration = performance.now() - this.startTime;
    this.state.dragging = false;
    this.pointerId = null;
    if (this.element.hasPointerCapture(event.pointerId)) {
      this.element.releasePointerCapture(event.pointerId);
    }
    this.updateFromClient(event.clientX, event.clientY);
    if (moved < 7 && duration < 650) {
      this.callbacks.onClick(this.state.x, this.state.y);
    }
  };

  private readonly handlePointerCancel = (event: PointerEvent): void => {
    if (this.pointerId !== event.pointerId) return;
    this.state.dragging = false;
    this.pointerId = null;
  };

  private readonly handlePointerLeave = (): void => {
    if (this.state.dragging) return;
    this.state.x *= 0.4;
    this.state.y *= 0.4;
  };

  private updateFromClient(clientX: number, clientY: number): void {
    const rect = this.element.getBoundingClientRect();
    this.state.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.state.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
  }
}
