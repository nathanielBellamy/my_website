import { EditorState } from '../../../components/content-editor/editor-state';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BlogFormComponent } from '../../../components/blog-form/blog-form.component';
import { BlogService } from '../../../services/blog.service';
import { BlogPost } from '../../../models/data-models';

@Component({
  selector: 'app-edit-blog-post',
  standalone: true,
  imports: [BlogFormComponent],
  templateUrl: './edit-blog-post.component.html',
  styleUrl: './edit-blog-post.component.css',
})
export class EditBlogPostComponent implements OnInit {
  private readonly blogService = inject(BlogService);
  private readonly route = inject(ActivatedRoute);
  readonly state = new EditorState();
  private readonly router = inject(Router);

  blogPost = signal<BlogPost | undefined>(undefined);

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.blogService.getBlogPostById(id).then((post) => {
        this.blogPost.set(post);
      }).catch(() => this.state.loadError.set(true));
    }
  }

  updatePost(post: BlogPost) {
    return this.state.save(() => this.blogService.updateBlogPost(post), () => this.goBack());
  }

  async goBack() {
    await this.router.navigate(['/blog']);
  }
}
