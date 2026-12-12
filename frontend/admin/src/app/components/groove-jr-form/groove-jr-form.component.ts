import { Component, input, output } from '@angular/core';
import { GrooveJrContent } from '../../models/data-models';
import { ContentEditorComponent } from '../content-editor/content-editor.component';
import { EditorState } from '../content-editor/editor-state';

@Component({
  selector: 'app-groove-jr-form',
  imports: [ContentEditorComponent],
  templateUrl: './groove-jr-form.component.html',
})
export class GrooveJrFormComponent {
  readonly heading = input('Groove Jr Content');
  readonly state = input(new EditorState());
  readonly contentData = input<GrooveJrContent | undefined>();
  readonly submitForm = output<GrooveJrContent>();
  readonly cancel = output<void>();
}
