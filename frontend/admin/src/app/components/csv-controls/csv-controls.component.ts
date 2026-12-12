import { finalize } from 'rxjs';
import { Component, input, inject, output, signal } from '@angular/core';
import { CsvService } from '../../services/csv.service';

@Component({
  selector: 'app-csv-controls',
  templateUrl: './csv-controls.component.html'
})
export class CsvControlsComponent {
  entity = input.required<string>();
  readonly imported = output<void>();
  readonly busy = signal(false);
  readonly message = signal('');
  private readonly csvService = inject(CsvService);

  onExport() {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('Exporting…');
    this.csvService.exportCsv(this.entity()).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (response) => {
        const blob = response.body;
        this.message.set(blob ? '' : 'Export failed.');
        if (blob) {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${this.entity()}.csv`;
          a.click();
          window.URL.revokeObjectURL(url);
        }
      },
      error: () => this.message.set('Export failed.')
    });
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || this.busy()) return;
    input.value = '';
    this.busy.set(true);
    this.message.set('Importing…');
    this.csvService.importCsv(this.entity(), file).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        this.message.set('Import successful.');
        this.imported.emit();
      },
      error: () => this.message.set('Import failed. Check the CSV and try again.'),
    });
  }
}
