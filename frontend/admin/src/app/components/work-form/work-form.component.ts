import { Component, input, output } from '@angular/core';
import { WorkContent } from '../../models/data-models';
import { ContentEditorComponent } from '../content-editor/content-editor.component';
import { EditorState } from '../content-editor/editor-state';

@Component({
  selector: 'app-work-form',
  imports: [ContentEditorComponent],
  templateUrl: './work-form.component.html',
})
export class WorkFormComponent {
  readonly heading = input('Work Content');
  readonly state = input(new EditorState());
  readonly contentData = input<WorkContent | undefined>();
  readonly submitForm = output<WorkContent>();
  readonly cancel = output<void>();
}
