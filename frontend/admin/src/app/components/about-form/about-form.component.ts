import { Component, input, output } from '@angular/core';
import { AboutContent } from '../../models/data-models';
import { ContentEditorComponent } from '../content-editor/content-editor.component';
import { EditorState } from '../content-editor/editor-state';

@Component({
  selector: 'app-about-form',
  imports: [ContentEditorComponent],
  templateUrl: './about-form.component.html',
})
export class AboutFormComponent {
  readonly heading = input('About Content');
  readonly state = input(new EditorState());
  readonly contentData = input<AboutContent | undefined>();
  readonly submitForm = output<AboutContent>();
  readonly cancel = output<void>();
}
