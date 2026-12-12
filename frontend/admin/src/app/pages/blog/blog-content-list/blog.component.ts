import { Component, inject } from '@angular/core';
import { ContentListComponent } from '../../../components/content-list/content-list.component';
import { BlogService } from '../../../services/blog.service';

@Component({
  selector: 'app-blog',
  imports: [ContentListComponent],
  templateUrl: './blog.component.html',
})
export class BlogComponent {
  private readonly service = inject(BlogService);
  readonly fetchPage = this.service.getAllBlogPosts.bind(this.service);
  readonly remove = this.service.deleteBlogPost.bind(this.service);
  readonly getTags = this.service.getTags.bind(this.service);
}
