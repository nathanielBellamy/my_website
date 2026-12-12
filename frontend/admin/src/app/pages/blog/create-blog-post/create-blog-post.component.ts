import { EditorState } from '../../../components/content-editor/editor-state';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { BlogFormComponent } from '../../../components/blog-form/blog-form.component';
import { BlogService } from '../../../services/blog.service';
import { BlogPost } from '../../../models/data-models';

@Component({
  selector: 'app-create-blog-post',
  standalone: true,
  imports: [BlogFormComponent],
  templateUrl: './create-blog-post.component.html',
  styleUrl: './create-blog-post.component.css',
})
export class CreateBlogPostComponent {
  private readonly blogService = inject(BlogService);
  readonly state = new EditorState();
  private readonly router = inject(Router);

  createPost(post: BlogPost) {
    return this.state.save(() => this.blogService.createBlogPost(post), () => this.goBack());
  }

  async goBack() {
    await this.router.navigate(['/blog']);
  }
}
