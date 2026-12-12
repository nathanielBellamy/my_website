import { signal } from '@angular/core';

export class EditorState {
  readonly saving = signal(false);
  readonly saveError = signal(false);
  readonly loadError = signal(false);

  async save(action: () => Promise<unknown>, onSuccess: () => void) {
    if (this.saving()) return;
    this.saving.set(true);
    this.saveError.set(false);
    try {
      await action();
      onSuccess();
    } catch {
      this.saveError.set(true);
    } finally {
      this.saving.set(false);
    }
  }
}
