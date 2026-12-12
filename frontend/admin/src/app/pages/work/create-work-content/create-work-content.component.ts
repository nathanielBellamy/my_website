import { EditorState } from '../../../components/content-editor/editor-state';
import { Component, inject } from '@angular/core';
import { WorkService } from '../../../services/work.service';
import { Router } from '@angular/router';
import { WorkContent } from '../../../models/data-models';
import { WorkFormComponent } from '../../../components/work-form/work-form.component';

@Component({
  selector: 'app-create-work-content',
  standalone: true,
  imports: [WorkFormComponent],
  templateUrl: './create-work-content.component.html',
  styleUrl: './create-work-content.component.css',
})
export class CreateWorkContentComponent {
  private readonly workService = inject(WorkService);
  readonly state = new EditorState();
  private readonly router = inject(Router);

  createContent(content: WorkContent) {
    return this.state.save(() => this.workService.createWorkContent(content), () => this.goBack());
  }

  goBack() {
    this.router.navigate(['/work']);
  }
}
