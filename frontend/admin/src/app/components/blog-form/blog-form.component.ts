import { Component, input, output, inject } from '@angular/core';
import { BlogPost } from '../../models/data-models';
import { ContentEditorComponent } from '../content-editor/content-editor.component';
import { EditorState } from '../content-editor/editor-state';
import { BlogService } from '../../services/blog.service';

@Component({
  selector: 'app-blog-form',
  imports: [ContentEditorComponent],
  templateUrl: './blog-form.component.html',
})
export class BlogFormComponent {
  readonly heading = input('Blog Post');
  readonly state = input(new EditorState());
  readonly post = input<BlogPost | undefined>();
  readonly submitForm = output<BlogPost>();
  readonly cancel = output<void>();
  private readonly blogService = inject(BlogService);
  readonly getTags = this.blogService.getTags.bind(this.blogService);
}
